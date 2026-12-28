import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { confirmValidationLesson } from '@/app/actions/booking';
import { openMercadoPagoCheckout } from '@/app/actions/mercadopago';
import { mercadoPagoLiveSettings, mercadoPagoSettings } from '@/lib/mercadopago-server';
import { VALIDATION_WITHOUT_CHECKOUT } from '@/lib/booking-mode';
import { rateInstructor } from '@/app/actions/ratings';
import { ActionForm } from '@/components/action-form';
import { Icon } from '@/components/icon';
import { StudentPageTitle } from '@/components/student/page-title';
import { StudentInstructorPhoto } from '@/components/student/instructor-photo';
import { MeetingQR } from '@/components/student/meeting-qr';
import { Badge, ButtonLink, Card, DateTile, Note, ProgressBar } from '@/components/ui';
import { requireRole } from '@/lib/auth';
import { BOOKING_STATUS_LABELS, LEVEL_LABELS, MEETING_STATUS_LABELS, getBookingForViewer, learningBalance, type Booking } from '@/lib/data';
import { formatDateLong, formatDay, formatMinutes, formatMoney, formatMonthTag, formatTime } from '@/lib/format';
import { getStudentBookingInstructorAvatar } from '@/lib/student-booking-avatar';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { listMeetingChanges } from '@/lib/meeting-changes';
import { MeetingChangePanel } from '@/components/meeting-change-panel';
import { bookingBalanceMinutes } from '@/lib/booking-cycle';
import { listBalanceRequests } from '@/lib/balance-requests';
import { BalanceMeetingPanel } from '@/components/balance-meeting-panel';
import { InterruptionNotice } from '@/components/student/interruption-notice';
import { interruptionFlowEnabled, isAwaitingResume } from '@/lib/meeting-interruption';
import { lessonNeedsInstructorRecord } from '@/lib/student-lesson-links';

export const metadata: Metadata = { title: 'Sua reserva' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Reservation actions share a full-width, thumb-friendly button style on mobile.
// Keep the Vento UI kit's pill shape; only the primary chat action is filled.
const reservationActionClass =
  'w-full min-w-0 !min-h-12 !px-4 !py-3 text-center !text-[15px] !font-semibold leading-snug';

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireRole(['student'], `/aluno/reserva/${id}`);
  if (!UUID.test(id)) notFound();
  // Scoped to the viewer: someone else's booking id is a 404, not a page.
  const booking = await getBookingForViewer(id, viewer);
  if (!booking || booking.student_id !== viewer.id) notFound();

  const db = await createSupabaseServerClient();
  const { data: pointRecord } = await db.from('bookings')
    .select('meeting_point:meeting_points!bookings_meeting_point_id_fkey(title,details,latitude,longitude)')
    .eq('id',booking.id).eq('student_id',viewer.id)
    .maybeSingle<{
      meeting_point: {title:string;details:string;latitude:number;longitude:number}|null
    }>();
  const meetingPoint = pointRecord?.meeting_point ?? null;
  const changeRequests = await listMeetingChanges(booking.id);
  const {data:reassignmentState} = await db.from('booking_reassignments')
    .select('status').eq('booking_id',booking.id)
    .order('created_at',{ascending:false}).limit(1).maybeSingle<{status:string}>();

  const rated = booking.status === 'completed' ? await db.from('instructor_ratings')
    .select('stars,comment').eq('booking_id',booking.id).eq('student_id',viewer.id)
    .maybeSingle<{stars:number;comment:string}>() : null;
  const awaiting = booking.status === 'awaiting_payment';
  const [mercadoPago, mercadoPagoLive] = await Promise.all([mercadoPagoSettings(), mercadoPagoLiveSettings()]);
  const testCheckout = Boolean(mercadoPago && booking.is_test);
  // Recebimento real: só aparece com as credenciais válidas no servidor e só para reserva real. Sem elas, nada muda.
  const liveCheckout = Boolean(mercadoPagoLive && !booking.is_test);
  const liveInstallments = mercadoPagoLive?.maxInstallments ?? 1;
  const validationOnly = VALIDATION_WITHOUT_CHECKOUT && !testCheckout && !liveCheckout;
  const balance = learningBalance([{ ...booking, status: awaiting ? 'confirmed' : booking.status }]);
  // Paid-but-unrecorded minutes the student may reschedule as a make-up lesson.
  // #93: com a interrupção ligada não há pedido de reposição nem "saldo de horas": a continuidade é combinada pelo chat.
  const interruptionFlow = interruptionFlowEnabled();
  const hasContinuation = booking.booking_meetings.some(m => m.interruption_state === 'awaiting_resume' || m.interruption_state === 'resume_scheduled');
  const balanceMinutes = !hasContinuation && booking.status === 'confirmed' && booking.instructor_id !== null
    ? bookingBalanceMinutes(booking) : 0;
  const balanceRequests = balanceMinutes > 0
    ? await listBalanceRequests(booking.id)
    : { ready: true as const, rows: [] };
  const cearaLocal = (ms: number) => new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Fortaleza', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(ms)).replace(' ', 'T');
  // Earliest selectable just past the 72h floor so the picker never offers a time the RPC rejects.
  const balanceMinStart = cearaLocal(Date.now() + 73 * 60 * 60 * 1000);
  const balanceMaxStart = cearaLocal(Date.now() + 60 * 24 * 60 * 60 * 1000);
  const donePercent = balance.contracted ? Math.round((balance.done / balance.contracted) * 100) : 0;
  const reservedPercent = balance.contracted ? Math.round((balance.scheduled / balance.contracted) * 100) : 0;
  const instructorName = booking.instructor?.full_name ?? 'Instrutor a confirmar';
  const now = Date.now();
  const hasOverdueUnrecordedMeeting = booking.status === 'confirmed'
    && booking.booking_meetings.some(m => !isAwaitingResume(m) && lessonNeedsInstructorRecord(m.status, m.starts_at, m.minutes, now));
  const pendingMeetings=booking.booking_meetings.filter(m=>m.status==='scheduled' && !isAwaitingResume(m));
  const nextMeeting=pendingMeetings[0];
  const avatarUrl = booking.instructor_id
    ? await getStudentBookingInstructorAvatar(booking.id)
    : null;

  // Do not announce cancelled/completed bookings as "confirmed".
  const heroCopy = booking.status==='confirmed' && booking.instructor_id===null
    ? {title:'Buscando novo instrutor.',
        lead:'Seus encontros, valores e código de reserva foram preservados. Você receberá uma notificação quando outro profissional aceitar.'}
    : booking.status === 'awaiting_payment'
    ? {
      title: validationOnly ? 'Confirme sua aula, sem cobrança.' : 'Falta só confirmar o pagamento.',
      lead: validationOnly ? 'O instrutor aceitou. Confirme para testar a aula, o chat e sua evolução.' : 'Confira os dados da reserva e conclua a etapa de pagamento para garantir a aula.',
    }
    : booking.status === 'cancelled'
      ? {
        title: booking.is_test ? 'Aula teste cancelada.' : 'Sua reserva foi cancelada.',
        lead: 'Esta reserva não está mais ativa. Consulte os detalhes e as regras de cancelamento.',
      }
      : booking.status === 'completed'
        ? {
          title: booking.is_test ? 'Aula teste concluída.' : 'Sua aula foi concluída.',
          lead: 'Confira os registros e acompanhe sua evolução no kite.',
        }
        : {
          title: booking.is_test ? 'Sua aula teste está agendada.' : 'Sua aula está confirmada.',
          lead: booking.is_test
            ? 'Esta aula é uma simulação sem cobrança. Confira os detalhes e o horário combinado.'
            : 'Tudo organizado. Confira os detalhes e encontre seu instrutor.',
        };

  const needsRecord = (meeting: (typeof booking.booking_meetings)[number]) => booking.status === 'confirmed'
    && lessonNeedsInstructorRecord(meeting.status, meeting.starts_at, meeting.minutes, now);
  const statusTone = ({ awaiting_payment: 'warning', confirmed: 'success', completed: 'brand', cancelled: 'danger' } as const)[booking.status];
  const showPresenceCode = booking.status === 'confirmed' && Boolean(booking.instructor_id) && Boolean(nextMeeting);

  return (
    <>
      <StudentPageTitle title={heroCopy.title} subtitle={heroCopy.lead} backHref="/aluno/aulas" backLabel="Minhas aulas" />

      {/* No celular: o que resolver agora (pagar, mostrar o código ou avaliar), depois os encontros e os detalhes. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-8">
        <div className="grid content-start gap-6 empty:hidden lg:col-start-2 lg:row-start-1">
          {booking.status === 'completed' ? (
            <Card>
              <h2 className="text-[20px] text-ink">Avalie seu instrutor</h2>
              <p className="mt-1 text-[15px] text-muted">Sua experiência ajuda a melhorar o Vento.</p>
              {rated?.error ? (
                <Note tone="warning" className="mt-4">As avaliações precisam ser ativadas no Supabase.</Note>
              ) : rated?.data ? (
                <div className="mt-4">
                  <p className="text-[24px] text-sun">{'★'.repeat(rated.data.stars)}{'☆'.repeat(5-rated.data.stars)}</p>
                  <p className="mt-2 text-[15px] text-muted">Sua avaliação já foi enviada. Obrigado!</p>
                </div>
              ) : (
              <ActionForm action={rateInstructor} submitLabel="Enviar avaliação" className="mt-4 grid gap-3">
                <input type="hidden" name="bookingId" value={booking.id}/>
                <label htmlFor="rating-stars" className="text-[15px] font-semibold text-ink">Sua nota</label>
                <select id="rating-stars" name="stars" defaultValue="5" required
                  className="min-h-12 rounded-input border border-line-input bg-surface px-3 text-[16px] text-ink">
                  <option value="5">★★★★★ — Excelente</option>
                  <option value="4">★★★★☆ — Muito bom</option>
                  <option value="3">★★★☆☆ — Bom</option>
                  <option value="2">★★☆☆☆ — Regular</option>
                  <option value="1">★☆☆☆☆ — Ruim</option>
                </select>
                <label htmlFor="rating-comment" className="text-[15px] font-semibold text-ink">Comentário (opcional)</label>
                <textarea id="rating-comment" name="comment" maxLength={500} rows={3}
                  className="w-full rounded-input border border-line-input bg-surface p-3 text-[16px] text-ink"
                  placeholder="Como foi sua aula?"/>
              </ActionForm>
              )}
            </Card>
          ) : null}
          {awaiting ? (
          <Card>
            <h2 className="text-[20px]">{validationOnly ? 'Confirme sua aula' : 'Pagamento'}</h2>
            <p className="aluno-number mt-2 text-[40px] font-bold leading-tight text-ink">{formatMoney(booking.total_cents)}</p>
            <p className="mt-1 text-[15px] text-muted">
              {validationOnly ? 'Valores de referência. Nesta fase não há checkout nem cobrança.'
                : booking.is_test ? 'Demonstração sem cobrança, sem comissão e sem repasse.' : 'Pagamento pendente.'}
            </p>
            {awaiting && testCheckout ? (
              <section className="mt-5 border-t border-line pt-5">
                <p className="mb-2 text-[16px] font-semibold leading-snug text-ink">Mercado Pago · Pix ou cartão de crédito à vista ou parcelado. Confira as parcelas e os juros antes de confirmar.</p>
                <p className="mb-3 text-[15px] leading-relaxed text-muted">Ambiente de teste. Não use dados reais de pagamento.</p>
                <ActionForm action={openMercadoPagoCheckout} submitLabel="Abrir checkout de teste" wideSubmit>
                  <input type="hidden" name="bookingId" value={booking.id} />
                </ActionForm>
              </section>
            ) : awaiting && liveCheckout ? (
              <section className="mt-5 border-t border-line pt-5">
                <p className="mb-2 text-[16px] font-semibold leading-snug text-ink">Pague com Pix ou cartão de crédito{liveInstallments > 1 ? `, em até ${liveInstallments}x` : ' à vista'}.</p>
                <p className="mb-3 text-[15px] leading-relaxed text-muted">Você paga no ambiente seguro do Mercado Pago. O link vale por poucos minutos para segurar o seu horário e a aula é confirmada assim que o pagamento é aprovado.</p>
                <ActionForm action={openMercadoPagoCheckout} submitLabel="Pagar com Pix ou cartão" wideSubmit>
                  <input type="hidden" name="bookingId" value={booking.id} />
                </ActionForm>
              </section>
            ) : awaiting && validationOnly ? (
              <ActionForm action={confirmValidationLesson} submitLabel="Confirmar aula sem cobrança" className="mt-5 border-t border-line pt-5" wideSubmit>
                <input type="hidden" name="bookingId" value={booking.id} />
              </ActionForm>
            ) : awaiting ? (
              <p className="mt-4 text-[15px] text-muted">O checkout ainda não está disponível.</p>
            ) : null}
          </Card>
          ) : null}
          {showPresenceCode && nextMeeting ? (
            <Card>
              <h2 className="text-center text-[20px]">Mostre ao instrutor</h2>
              <p className="mb-4 mt-1 text-center text-[15px] text-muted">
                Encontro de {formatDateLong(nextMeeting.starts_at)}, {formatTime(nextMeeting.starts_at)}
              </p>
              <MeetingQR meetingId={nextMeeting.id} presenceCode={booking.presence_code} />
              {pendingMeetings.length>1 ? <details className="mt-4 border-t border-line pt-2">
                <summary className="flex min-h-11 cursor-pointer items-center justify-center text-[15px] font-semibold text-brand">
                  {pendingMeetings.length === 2 ? 'Código do outro encontro' : `Códigos dos outros ${pendingMeetings.length-1} encontros`}
                </summary>
                {pendingMeetings.slice(1).map(meeting=><div key={meeting.id} className="mt-4 border-t border-line pt-5">
                  <p className="mb-4 text-center text-[15px] text-muted">{formatDateLong(meeting.starts_at)}, {formatTime(meeting.starts_at)}</p>
                  <MeetingQR meetingId={meeting.id} presenceCode={booking.presence_code}/>
                </div>)}
              </details>:null}
            </Card>
          ) : null}
        </div>

        <div className="grid min-w-0 content-start gap-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[16px] text-muted">Reserva <strong className="font-bold text-ink">{booking.code}</strong></p>
              <span className="flex flex-wrap gap-2">
                <Badge tone={statusTone}>{validationOnly && awaiting ? 'Aguardando sua confirmação' : BOOKING_STATUS_LABELS[booking.status]}</Badge>
                {booking.is_test ? <Badge tone="quiet">Aula teste, sem cobrança</Badge> : null}
              </span>
            </div>
            <div className="mt-5 flex items-center gap-4">
              <StudentInstructorPhoto name={instructorName} url={avatarUrl} size={64} />
              <div className="min-w-0">
                <h2 className="break-words text-[22px] leading-tight">{instructorName}</h2>
                <p className="mt-0.5 text-[15px] text-muted">Seu instrutor, aula em {booking.language.toLowerCase()}</p>
              </div>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-line pt-5">
              {([
                ['Praia', booking.beach?.name ?? 'Não definida'],
                ['Duração total', formatMinutes(booking.total_hours * 60)],
                ['Nível', LEVEL_LABELS[booking.level]],
                ['Equipamentos', 'Inclusos na aula'],
              ] as const).map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-[15px] text-muted">{label}</dt>
                  <dd className="mt-0.5 break-words text-[17px] font-bold leading-snug text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            {booking.status==='confirmed' && booking.instructor_id===null ? (
              <Note tone="warning" className="mt-5">
                {reassignmentState?.status==='unfilled'
                  ? 'Ainda não encontramos instrutor disponível. A equipe precisa verificar a fila; sua reserva não foi cancelada.'
                  : 'Buscando outro instrutor na fila. Sua reserva permanece confirmada, mas os encontros só poderão acontecer após uma nova atribuição.'}
              </Note>
            ) : null}
            {!awaiting && meetingPoint ? (
              <div className="mt-6 border-t border-line pt-5">
                <h3 className="text-[15px] !font-normal text-muted">Ponto de encontro</h3>
                <p className="mt-0.5 text-[17px] font-bold text-ink">{meetingPoint.title}</p>
                {meetingPoint.details ? <p className="mt-0.5 text-[15px] text-muted">{meetingPoint.details}</p> : null}
                <a href={`https://www.google.com/maps?q=${meetingPoint.latitude},${meetingPoint.longitude}`}
                  target="_blank" rel="noopener noreferrer"
                  className="press mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-line-ghost px-5 text-[15px] font-semibold text-brand hover:bg-brand-wash">
                  <Icon name="pin" /> Abrir no mapa
                </a>
              </div>
            ) : null}
          </Card>

          <Card>
            <h2 className="text-[20px]">Encontros</h2>
            {hasOverdueUnrecordedMeeting ? (
              <Note tone="warning" className="mt-3">
                Há encontro(s) com horário passado ainda aguardando registro do instrutor.
                A reserva continua confirmada; as horas só entram como realizadas após o registro da aula.
              </Note>
            ) : null}
            <ul className="mt-2 divide-y divide-line">
              {booking.booking_meetings.map((meeting) => (
                <li key={meeting.id} className="py-4 last:pb-0">
                  <div className="flex items-center gap-4">
                    <DateTile day={formatDay(meeting.starts_at)} month={formatMonthTag(meeting.starts_at)} />
                    <span className="min-w-0 flex-1">
                      <strong className="tabular block text-[17px] font-bold text-ink">{formatTime(meeting.starts_at)}, {formatMinutes(meeting.minutes)}</strong>
                      {meeting.status === 'done' ? <span className="block text-[15px] text-muted">{formatMinutes(meeting.done_minutes + (meeting.previous_done_minutes ?? 0))} realizados</span> : null}
                    </span>
                    <Badge tone={meeting.status === 'done' ? 'quiet' : isAwaitingResume(meeting) || needsRecord(meeting) ? 'warning' : 'brand'}>
                      {isAwaitingResume(meeting) ? 'Interrompida' : needsRecord(meeting) ? 'Aguardando registro' : MEETING_STATUS_LABELS[meeting.status]}
                    </Badge>
                  </div>
                  {interruptionFlow && meeting.interruption_state ? (
                    <InterruptionNotice
                      state={meeting.interruption_state} plannedMinutes={meeting.planned_minutes}
                      previousDone={meeting.previous_done_minutes} remaining={meeting.remaining_minutes}
                      startsAt={meeting.starts_at} chatHref={`/aluno/atendimento/${booking.id}`}
                    />
                  ) : null}
                  {booking.status==='confirmed' && booking.instructor_id!==null && meeting.status==='scheduled' && !meeting.interruption_state ? (
                    <MeetingChangePanel
                      bookingId={booking.id} meeting={meeting}
                      viewerId={viewer.id}
                      viewerRole="student" bookingStatus={booking.status}
                      changes={changeRequests}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
            <p className="mt-5 border-t border-line pt-4 text-[15px] leading-relaxed text-muted">
              Chegue com 15 minutos de antecedência. Use protetor solar e roupa adequada.
            </p>
          </Card>

            <nav aria-label="Ações da reserva" className="mt-5 grid w-full gap-2.5">
              {!awaiting && booking.status !== 'cancelled' ? (
                <ButtonLink
                  href={`/aluno/atendimento/${booking.id}`}
                  icon="chat"
                  className={reservationActionClass}
                >
                  Conversar com meu instrutor
                </ButtonLink>
              ) : null}
              {booking.status === 'completed' && booking.instructor_id ? (
                <ButtonLink
                  href={`/aluno/reservar?instrutor=${booking.instructor_id}&praia=${booking.beach_id}&nivel=${booking.level}&idioma=${encodeURIComponent(booking.language)}&horas=${booking.total_hours}`}
                  variant="ghost"
                  icon="refresh"
                  className={reservationActionClass}
                >
                  Contratar este instrutor novamente
                </ButtonLink>
              ) : null}
              <Link
                href="/aluno/ocorrencias"
                className="mx-auto inline-flex min-h-11 items-center justify-center px-2 py-2 text-center text-[15px] font-medium leading-snug text-brand underline underline-offset-4 focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Registrar imprevisto ou ausência
              </Link>
            </nav>
        </div>

        <div className="grid content-start gap-6 lg:col-start-2 lg:row-start-2">
          {awaiting ? null : (
            <Card>
              <h2 className="text-[20px]">Pagamento</h2>
              <PaymentLines booking={booking} />
              <p className="mt-3 text-[15px] text-muted">
                {validationOnly || booking.is_test
                  ? 'Aula de teste, sem cobrança. Os valores são de referência.'
                  : booking.status==='cancelled' ? 'Reserva cancelada.' : 'Reserva confirmada.'}
              </p>
            </Card>
          )}
          {awaiting ? <Card><h2 className="text-[20px]">Valores da reserva</h2><PaymentLines booking={booking} /></Card> : null}
          <Card>
            <h2 className="text-[20px]">Suas horas</h2>
            <p className="mt-2 text-[15px] text-muted"><strong className="aluno-number text-[28px] font-bold text-ink">{formatMinutes(balance.done)}</strong> de {formatMinutes(balance.contracted)} realizadas</p>
            <div className="mt-3">
              <ProgressBar donePercent={donePercent} reservedPercent={reservedPercent} />
            </div>
            <p className="mt-3 text-[15px] text-muted">
              {formatMinutes(balance.scheduled)} agendadas, {formatMinutes(balance.available)} disponíveis
            </p>
            <Link href={`/aluno/evolucao?reserva=${booking.id}#detalhes-reserva`} className="mt-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-brand hover:underline">
              Acompanhar minha evolução <Icon name="chevron" className="!h-4 !w-4" />
            </Link>
          </Card>

          {hasContinuation ? null : (
            <BalanceMeetingPanel
              bookingId={booking.id}
              balanceMinutes={balanceMinutes}
              requests={balanceRequests}
              minStart={balanceMinStart}
              maxStart={balanceMaxStart}
            />
          )}
        </div>
      </div>
    </>
  );
}

/** Os valores vêm prontos e congelados da reserva; aqui só são listados. */
function PaymentLines({ booking }: { booking: Pick<Booking, 'total_hours' | 'hourly_rate_cents' | 'with_transport' | 'transport_hourly_cents' | 'transport_cents' | 'total_cents'> }) {
  return (
    <dl className="tabular mt-3 grid gap-2.5 text-[15px]">
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-muted">Aulas, {booking.total_hours}h de {formatMoney(booking.hourly_rate_cents)}</dt>
        <dd className="shrink-0 font-semibold text-ink">{formatMoney(booking.hourly_rate_cents*booking.total_hours)}</dd>
      </div>
      {booking.with_transport ? (
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-muted">Transporte de apoio, {booking.total_hours}h de {formatMoney(booking.transport_hourly_cents)}</dt>
          <dd className="shrink-0 font-semibold text-ink">{formatMoney(booking.transport_cents)}</dd>
        </div>
      ) : null}
      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3 text-[17px]">
        <dt className="font-semibold text-ink">Total da reserva</dt>
        <dd className="shrink-0 font-bold text-ink">{formatMoney(booking.total_cents)}</dd>
      </div>
    </dl>
  );
}
