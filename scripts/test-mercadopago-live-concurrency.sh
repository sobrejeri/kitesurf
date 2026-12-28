#!/usr/bin/env bash
# Mercado Pago, recebimento real, sob concorrência real (duas conexões), só em banco descartável (scripts/test-db.sh).
#   A) O webhook chega DUAS vezes ao mesmo tempo para o mesmo pagamento: a reserva é confirmada UMA vez, uma auditoria,
#      o instrutor anda UMA posição na fila; a segunda entrega espera o lock e responde 'paid' (idempotente).
#   B) O pagamento chega no mesmo instante em que a vaga é cancelada: nunca confirma uma reserva cancelada, o dinheiro
#      recebido fica em 'review' com o motivo, sem erro e sem deadlock.
# Sincronização por estado (pg_stat_activity), nunca por sleep cego: a sessão 1 segura os locks até a sessão 2 ser vista esperando.
set -euo pipefail
: "${PG_TEST_SOCKET:?}"; : "${PG_TEST_PORT:?}"
PSQL=(psql -X -h "$PG_TEST_SOCKET" -p "$PG_TEST_PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -Atq)
scratch="$(mktemp -d)"
cleanup() {
  jobs -p | xargs -r kill 2>/dev/null || true
  "${PSQL[@]}" -c "delete from public.vento_mercadopago_checkouts where booking_id in (select id from public.bookings where code like 'MP-RACE-%');
    delete from public.bookings where code like 'MP-RACE-%';" >/dev/null 2>&1 || true
  rm -rf "$scratch"
}
trap cleanup EXIT
fail() { echo "FAIL: $*" >&2; for f in "$scratch"/*; do [ -s "$f" ] && { echo "--- $(basename "$f"):" >&2; head -c 600 "$f" >&2; }; done; exit 1; }

wait_for() { # wait_for "<sql returning a number>" <expected> "<what>"
  local i
  for i in $(seq 1 200); do
    [ "$("${PSQL[@]}" -c "$1")" = "$2" ] && return 0
    sleep 0.1
  done
  fail "timeout waiting for: $3"
}

# Reserva real aguardando pagamento + tentativa live pendente. Imprime "booking|reference|amount".
prepare() {
  local row bid sid total ref
  row="$("${PSQL[@]}" -F '|' <<SQL
with t as (select * from public.bookings where instructor_id is not null and not is_test and code not like 'MP-RACE-%' order by code limit 1)
insert into public.bookings(code,student_id,instructor_id,price_version_id,beach_id,level,language,total_hours,hourly_rate_cents,total_cents,
  partner_cents,platform_cents,instructor_net_cents,presence_code,is_test,status)
select '$1',student_id,instructor_id,price_version_id,beach_id,level,language,1,hourly_rate_cents,hourly_rate_cents,0,0,hourly_rate_cents,'1234',false,'awaiting_payment' from t
returning id,student_id,total_cents;
SQL
)"
  IFS='|' read -r bid sid total <<<"$row"
  ref="$("${PSQL[@]}" -c "select (public.vento_claim_mercadopago_live_checkout('$bid','$sid',1)->>'reference')")"
  "${PSQL[@]}" -c "update public.vento_mercadopago_checkouts set status='pending', link_id='race-pref-$1' where reference='$ref'" >/dev/null
  echo "$bid|$ref|$total"
}

settle_sql() { echo "select public.vento_settle_mercadopago_live_checkout('$1','race-pref-$2','$3',$4,'pix',1,clock_timestamp());"; }
holder() { "${PSQL[@]}" -c "select pg_advisory_lock(7001); select pg_sleep(120);" >/dev/null 2>&1 & HOLD=$!; wait_for "select count(*) from pg_locks where locktype='advisory' and objid=7001 and granted" 1 "advisory holder"; }
release() { kill "$HOLD" 2>/dev/null || true; wait "$HOLD" 2>/dev/null || true; }

# ---------------------------------------------------------------- A) entrega duplicada do webhook
IFS='|' read -r BID REF AMT <<<"$(prepare MP-RACE-A)"
[[ "$BID" =~ ^[0-9a-f-]{36}$ ]] || fail "could not prepare scenario A"
INSTR="$("${PSQL[@]}" -c "select instructor_id from public.bookings where id='$BID'")"
Q0="$("${PSQL[@]}" -c "select queue_position from public.instructors where id='$INSTR'")"
holder
"${PSQL[@]}" -c "begin; /*S1A*/ $(settle_sql "$REF" MP-RACE-A 424242 "$AMT") select pg_advisory_xact_lock(7001); commit;" >"$scratch/a1" 2>"$scratch/a1.err" &
P1=$!
wait_for "select count(*) from pg_stat_activity where pid<>pg_backend_pid() and query like '%/*S1A*/%' and wait_event='advisory'" 1 "A: session 1 holding the booking locks"
"${PSQL[@]}" -c "/*S2A*/ $(settle_sql "$REF" MP-RACE-A 424242 "$AMT")" >"$scratch/a2" 2>"$scratch/a2.err" &
P2=$!
wait_for "select count(*) from pg_stat_activity where pid<>pg_backend_pid() and query like '%/*S2A*/%' and wait_event_type='Lock'" 1 "A: session 2 waiting for the lock"
release
wait "$P1" || fail "A: session 1 failed: $(cat "$scratch/a1.err")"
wait "$P2" || fail "A: session 2 failed: $(cat "$scratch/a2.err")"
grep -q '^paid$' "$scratch/a1" || fail "A: first delivery should be paid, got: $(cat "$scratch/a1")"
grep -q '^paid$' "$scratch/a2" || fail "A: second delivery should be paid (idempotent), got: $(cat "$scratch/a2")"
[ "$("${PSQL[@]}" -c "select status from public.bookings where id='$BID'")" = confirmed ] || fail "A: booking not confirmed"
[ "$("${PSQL[@]}" -c "select count(*) from public.audit_logs where action='booking.payment_confirmed' and entity_id='$BID'")" = 1 ] || fail "A: expected exactly one audit row"
Q1="$("${PSQL[@]}" -c "select queue_position from public.instructors where id='$INSTR'")"
[ "$Q1" -gt "${Q0:-0}" ] || fail "A: the instructor did not move to the end of the queue"
[ "$Q1" = "$("${PSQL[@]}" -c "select last_value from public.instructor_queue_seq")" ] || fail "A: the queue moved more than once (position $Q1)"
[ "$("${PSQL[@]}" -c "select count(*) from public.vento_mercadopago_checkouts where booking_id='$BID' and status='paid' and charge_id='424242'")" = 1 ] || fail "A: checkout not paid exactly once"
echo "PASS: duplicate webhook delivery in parallel confirms the booking once (one audit row, one queue move)"

# ---------------------------------------------------------------- B) pagamento x cancelamento da vaga
IFS='|' read -r BID2 REF2 AMT2 <<<"$(prepare MP-RACE-B)"
[[ "$BID2" =~ ^[0-9a-f-]{36}$ ]] || fail "could not prepare scenario B"
Q2="$("${PSQL[@]}" -c "select queue_position from public.instructors where id='$INSTR'")"
holder
"${PSQL[@]}" -c "begin; /*S1B*/ update public.bookings set status='cancelled' where id='$BID2'; select pg_advisory_xact_lock(7001); commit;" >"$scratch/b1" 2>"$scratch/b1.err" &
P1=$!
wait_for "select count(*) from pg_stat_activity where pid<>pg_backend_pid() and query like '%/*S1B*/%' and wait_event='advisory'" 1 "B: session 1 holding the booking lock"
"${PSQL[@]}" -c "/*S2B*/ $(settle_sql "$REF2" MP-RACE-B 515151 "$AMT2")" >"$scratch/b2" 2>"$scratch/b2.err" &
P2=$!
wait_for "select count(*) from pg_stat_activity where pid<>pg_backend_pid() and query like '%/*S2B*/%' and wait_event_type='Lock'" 1 "B: session 2 waiting for the booking lock"
release
wait "$P1" || fail "B: cancel failed: $(cat "$scratch/b1.err")"
wait "$P2" || fail "B: settle failed (money received must never error): $(cat "$scratch/b2.err")"
grep -q '^review$' "$scratch/b2" || fail "B: a payment after the cancellation must be 'review', got: $(cat "$scratch/b2")"
[ "$("${PSQL[@]}" -c "select status from public.bookings where id='$BID2'")" = cancelled ] || fail "B: a cancelled booking must stay cancelled"
[ "$("${PSQL[@]}" -c "select review_reason from public.vento_mercadopago_checkouts where booking_id='$BID2'")" = booking_not_awaiting_payment ] || fail "B: review reason not recorded"
[ "$("${PSQL[@]}" -c "select queue_position from public.instructors where id='$INSTR'")" = "$Q2" ] || fail "B: the queue must not move on review"
[ "$("${PSQL[@]}" -c "select count(*) from public.audit_logs where action='booking.payment_confirmed' and entity_id='$BID2'")" = 0 ] || fail "B: no confirmation audit for a cancelled booking"
echo "PASS: payment racing the hold cancellation never confirms a cancelled booking and never errors (review, reason recorded)"
