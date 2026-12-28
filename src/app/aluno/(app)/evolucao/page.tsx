import type { Metadata } from 'next';
import Link from 'next/link';

import { Icon } from '@/components/icon';
import { KiteLevelMedal } from '@/components/student/kite-level-medal';
import { StudentEmpty, StudentPageTitle } from '@/components/student/page-title';
import { Badge, ButtonLink, DateTile, type BadgeTone } from '@/components/ui';
import { requireRole } from '@/lib/auth';
import { listBookingsForStudent } from '@/lib/data';
import {
  bookingIsFinished,
  bookingBalanceMinutes,
  deliveredPercent,
  evolutionBookingStatus,
  selectedStudentBooking,
} from '@/lib/booking-cycle';
import { mayStartLesson } from '@/lib/instructor-lesson-tabs';
import { getStudentKiteLevel } from '@/lib/student-kite-level';
import { getBookingLevelAssessments } from '@/lib/booking-level-assessments';
import { getMeetingKiteSkills } from '@/lib/meeting-skills';
import { formatDateLong, formatDay, formatMinutes, formatMonthTag, formatTime } from '@/lib/format';
import { KITE_CURRICULA, KITE_LEVEL_BADGES, kiteStageStatus } from '@/lib/kite-steps';
import { VALIDATION_WITHOUT_CHECKOUT } from '@/lib/booking-mode';
import type { LessonLevel } from '@/lib/data-labels';

export const metadata: Metadata = { title: 'Minha evolução' };

function ProgressStatus({ label }: { label: string }) {
  const tone: BadgeTone = label === 'Concluída' ? 'success'
    : label === 'Em aula' ? 'warning'
      : label === 'Em andamento' ? 'brand'
        : label === 'Cancelada' ? 'danger' : 'quiet';
  return <Badge tone={tone}>{VALIDATION_WITHOUT_CHECKOUT && label === 'Aguardando pagamento' ? 'Aguardando confirmação' : label}</Badge>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[15px] text-muted">{label}</dt>
      <dd className="aluno-number mt-0.5 text-[24px] font-bold leading-tight text-ink">{value}</dd>
    </div>
  );
}

function HoursBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
      className="h-3 w-full overflow-hidden rounded-full bg-track">
      <span className="block h-full rounded-full bg-brand-bar" style={{ width: `${percent}%` }} />
    </div>
  );
}

/** As etapas do nível em ordem: a trilha é uma sequência real, então os números ficam. */
function Stages({ level, stateOf, pendingLabel }: {
  level: LessonLevel;
  stateOf: (stepId: number) => ReturnType<typeof kiteStageStatus>;
  pendingLabel: string;
}) {
  const steps = KITE_CURRICULA[level];
  return (
    <ol className="mt-5">
      {steps.map((step, i) => {
        const state = stateOf(step.id);
        return (
          <li key={step.id} className="relative flex gap-4 pb-5 last:pb-0">
            {i < steps.length - 1 ? (
              <span aria-hidden="true" className={'absolute bottom-0 left-[17px] top-9 w-[2px] ' + (state === 'mastered' ? 'bg-success' : 'bg-line')} />
            ) : null}
            <span className={'tabular grid h-9 w-9 shrink-0 place-items-center rounded-full text-[15px] font-bold '
              + (state === 'mastered' ? 'bg-success text-white' : state === 'practiced' ? 'bg-brand text-white' : 'bg-track text-label')}>
              {state === 'mastered' ? <Icon name="check" className="!h-4 !w-4" /> : step.id}
            </span>
            <span className="min-w-0 pt-1">
              <strong className="block text-[16px] font-bold leading-snug text-ink">{step.title}</strong>
              <span className="mt-0.5 block text-[15px] leading-relaxed text-muted">{step.description}</span>
              {state === 'mastered' || state === 'practiced' ? (
                <span className={'mt-1 block text-[14px] font-semibold ' + (state === 'mastered' ? 'text-success' : 'text-brand')}>
                  {state === 'mastered' ? 'Concluída' : 'Em desenvolvimento'}
                </span>
              ) : <span className="sr-only">{pendingLabel}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default async function ProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ reserva?: string; encontro?: string }>;
}) {
  const viewer = await requireRole(['student'], '/aluno/evolucao');
  const [bookings, kiteLevel, params] = await Promise.all([
    listBookingsForStudent(viewer.id),
    getStudentKiteLevel(viewer.id),
    searchParams,
  ]);

  // Never select a reservation automatically; the id must belong to the
  // RLS-scoped list. Opening a lesson from the history expands it below.
  const selected = selectedStudentBooking(bookings, params.reserva);
  const finished = selected ? bookingIsFinished(selected) : false;

  // ---- Aggregate journey across confirmed and completed bookings ----
  const liveBookings = bookings.filter((b) => b.status === 'confirmed' || b.status === 'completed');
  const doneEncounters = liveBookings
    .flatMap((b) => b.booking_meetings
      .filter((m) => m.status === 'done')
      .map((m) => ({ booking: b, meeting: m })))
    .sort((a, b) => b.meeting.starts_at.localeCompare(a.meeting.starts_at));
  const totalContracted = liveBookings.reduce((sum, b) => sum + b.total_hours * 60, 0);
  const totalDone = liveBookings.reduce((sum, b) =>
    sum + b.booking_meetings.reduce((t, m) => t + (m.previous_done_minutes ?? 0) + (m.status === 'done' ? m.done_minutes : 0), 0), 0);
  const journeyPercent = deliveredPercent(totalDone, totalContracted);
  const totalScheduled = liveBookings.reduce((sum, b) =>
    sum + b.booking_meetings.reduce((t, m) =>
      t + ((m.status === 'scheduled' || m.status === 'in_progress') ? (m.interruption_state === 'awaiting_resume' ? 0 : m.minutes) : 0), 0), 0);
  const withBalance = liveBookings.filter((b) => b.status === 'confirmed' && bookingBalanceMinutes(b) > 0);
  const totalBalance = withBalance.reduce((sum, b) => sum + bookingBalanceMinutes(b), 0);
  const balanceTarget = withBalance.length === 1 && withBalance[0]
    ? `/aluno/reserva/${withBalance[0].id}` : '/aluno/aulas';
  const curriculumLevel = kiteLevel.effective;
  // Aggregate skills only from meetings taught at the student's current level,
  // so step numbers map to the same curriculum.
  const levelDoneMeetingIds = new Set(
    liveBookings.filter((b) => b.level === curriculumLevel)
      .flatMap((b) => b.booking_meetings.filter((m) => m.status === 'done').map((m) => m.id)),
  );

  // Detailed queries: journey skills (all done meetings) plus the opened booking.
  const [journeySkillsRes, skills, reviews] = await Promise.all([
    getMeetingKiteSkills(doneEncounters.map((e) => e.meeting.id)),
    selected
      ? getMeetingKiteSkills(selected.booking_meetings.map((meeting) => meeting.id))
      : Promise.resolve({ ready: true, rows: [] }),
    getBookingLevelAssessments(selected && finished ? [selected.id] : []),
  ]);
  const curriculumSkills = journeySkillsRes.rows.filter((s) => levelDoneMeetingIds.has(s.meeting_id));
  const skillsByMeeting = new Map<string, number>();
  for (const row of journeySkillsRes.rows) {
    skillsByMeeting.set(row.meeting_id, (skillsByMeeting.get(row.meeting_id) ?? 0) + 1);
  }

  const assessment = selected ? reviews.assessments.get(selected.id) : undefined;
  const registeredSkills = skills.rows;
  const doneIds = new Set(
    selected?.booking_meetings
      .filter((meeting) => meeting.status === 'done')
      .map((meeting) => meeting.id) ?? [],
  );
  const pathSkills = registeredSkills.filter((skill) => doneIds.has(skill.meeting_id));
  const sortedMeetings = selected
    ? [...selected.booking_meetings].sort((a, b) =>
        a.starts_at.localeCompare(b.starts_at) || a.position - b.position)
    : [];
  const contracted = selected ? selected.total_hours * 60 : 0;
  const doneMinutes = selected
    ? selected.booking_meetings.reduce((sum, meeting) =>
        sum + (meeting.previous_done_minutes ?? 0) + (meeting.status === 'done' ? meeting.done_minutes : 0), 0)
    : 0;
  const scheduledMinutes = selected
    ? selected.booking_meetings.reduce((sum, meeting) =>
        sum + (meeting.status === 'scheduled' || meeting.status === 'in_progress'
          ? (meeting.interruption_state === 'awaiting_resume' ? 0 : meeting.minutes) : 0), 0)
    : 0;
  const balance = selected?.status === 'confirmed' ? bookingBalanceMinutes(selected) : 0;
  const percentHours = deliveredPercent(doneMinutes, contracted);
  const now = Date.now();

  const levelLabel = kiteLevel.assessed
    ? KITE_LEVEL_BADGES[kiteLevel.assessed].label
    : `${KITE_LEVEL_BADGES[kiteLevel.effective].label} (informado)`;

  return (
    <>
      <StudentPageTitle title="Minha evolução" subtitle={`Nível ${levelLabel}.`} />
      {bookings.length === 0 ? (
        <StudentEmpty title="Sua evolução começa na primeira aula" action={<ButtonLink href="/aluno/reservar" className="px-7">Agendar primeira aula</ButtonLink>}>
          Você ainda não possui reservas. As horas e as etapas aparecem aqui conforme o instrutor registra cada encontro.
        </StudentEmpty>
      ) : (
        <>
          <section aria-labelledby="hours-title" className="rounded-card border border-line bg-surface p-4 sm:p-6">
            <h2 id="hours-title" className="text-[17px]">Seu tempo no mar</h2>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
              <p className="flex flex-wrap items-baseline gap-x-2.5">
                <span className="aluno-number text-[46px] font-bold leading-none text-ink">{formatMinutes(totalDone)}</span>
                <span className="text-[16px] text-muted">de {formatMinutes(totalContracted)} contratadas</span>
              </p>
              <dl className="flex gap-x-8">
                <Metric label="Agendadas" value={formatMinutes(totalScheduled)} />
                <Metric label="Saldo disponível" value={formatMinutes(totalBalance)} />
              </dl>
            </div>
            <div className="mt-4"><HoursBar percent={journeyPercent} label="Percentual de horas realizadas" /></div>
            {totalBalance ? (
              <Link href={balanceTarget} className="-mb-2 mt-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-brand hover:underline">
                Consultar reposição <Icon name="chevron" className="!h-4 !w-4" />
              </Link>
            ) : null}
          </section>

          {/* Detalhe da reserva escolhida no histórico */}
          {selected ? (
            <section id="detalhes-reserva" aria-labelledby="selected-title"
              className="mt-5 scroll-mt-24 rounded-card border border-brand-focus bg-surface p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  <h2 id="selected-title" className="break-all text-[24px]">Reserva {selected.code}</h2>
                  <ProgressStatus label={evolutionBookingStatus(selected)} />
                </div>
                <Link href="/aluno/evolucao" className="inline-flex min-h-11 items-center text-[15px] font-semibold text-brand hover:underline">
                  Fechar detalhes
                </Link>
              </div>
              <p className="mt-1 text-[16px] text-muted">
                {selected.beach?.name ?? 'Praia'}
                {selected.instructor?.full_name ? `, com ${selected.instructor.full_name}` : ''}
              </p>

              {selected.status === 'awaiting_payment' ? (
                <p className="mt-4 rounded-note bg-warning-soft px-4 py-3 text-[15px] text-warning">
                  {VALIDATION_WITHOUT_CHECKOUT
                    ? 'Confirme sua aula na reserva para começar a validação sem cobrança.'
                    : 'Esta reserva está aguardando pagamento. A evolução começará após a confirmação.'}
                </p>
              ) : null}
              {selected.status === 'cancelled' ? (
                <p className="mt-4 rounded-note bg-quiet-soft px-4 py-3 text-[15px] text-label">
                  Reserva cancelada. Eventuais aulas já registradas continuam no histórico.
                </p>
              ) : null}

              <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                <Metric label="Contratadas" value={formatMinutes(contracted)} />
                <Metric label="Realizadas" value={formatMinutes(doneMinutes)} />
                <Metric label="Agendadas" value={formatMinutes(scheduledMinutes)} />
                <Metric label="Saldo desta reserva" value={formatMinutes(balance)} />
              </dl>
              <div className="mt-5"><HoursBar percent={percentHours} label="Horas realizadas na reserva selecionada" /></div>

              {assessment ? (
                <div className="mt-6 rounded-note bg-success-soft px-4 py-3.5">
                  <p className="text-[16px] font-bold text-success">
                    Avaliação final do instrutor: {KITE_LEVEL_BADGES[assessment.assessed_level].label}
                    {KITE_LEVEL_BADGES[assessment.assessed_level].metal ? `, ${KITE_LEVEL_BADGES[assessment.assessed_level].metal}` : ''}
                  </p>
                  <p className="mt-1 text-[15px] text-label">
                    Registrada após a conclusão da reserva. Não é uma certificação externa.
                  </p>
                </div>
              ) : null}

              <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:gap-10">
                <section aria-labelledby="meetings-title">
                  <h3 id="meetings-title" className="text-[20px]">Encontros</h3>
                  {sortedMeetings.length === 0 ? (
                    <p className="mt-2 text-[15px] text-muted">Os encontros aparecerão quando forem agendados.</p>
                  ) : (
                    <ol className="mt-3 divide-y divide-line">
                      {sortedMeetings.map((meeting) => {
                        const done = meeting.status === 'done';
                        const practiced = registeredSkills.filter(
                          (entry) => entry.meeting_id === meeting.id);
                        const canStart = mayStartLesson({ booking: selected, meeting }, now);
                        const status = meeting.interruption_state === 'awaiting_resume' ? 'Interrompida · combinar continuidade'
                          : done ? 'Concluído'
                          : meeting.status === 'in_progress' ? 'Em aula'
                          : meeting.status === 'cancelled' ? 'Cancelado'
                          : finished ? 'Encerrado'
                          : canStart ? 'Disponível'
                          : meeting.status === 'scheduled' ? 'Agendado' : 'Pendente';
                        return (
                          <li key={meeting.id} id={`encontro-${meeting.id}`}
                            className={'scroll-mt-28 py-4 text-[15px] ' +
                              (params.encontro === meeting.id ? '-mx-4 rounded-note bg-brand-soft px-4' : '')}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <strong className="text-[16px] font-bold text-ink">
                                {formatDateLong(meeting.starts_at)}, {formatTime(meeting.starts_at)}
                              </strong>
                              <Badge tone={done ? 'success' : meeting.status === 'cancelled' || finished ? 'quiet' : 'brand'}>{status}</Badge>
                            </div>
                            <p className="mt-1 text-muted">
                              Encontro {meeting.position}, {formatMinutes(meeting.planned_minutes ?? meeting.minutes)} previstas
                              {done ? <>, <strong className="font-semibold text-ink">{formatMinutes(meeting.done_minutes + (meeting.previous_done_minutes ?? 0))} realizadas</strong></> : null}
                            </p>
                            {meeting.note ? (
                              <p className="mt-2 whitespace-pre-line text-label">
                                <strong>Registro do instrutor: </strong>{meeting.note}
                              </p>
                            ) : null}
                            {done && practiced.length ? (
                              <ul className="mt-2 grid gap-1">
                                {practiced.map((skill) => {
                                  const step = KITE_CURRICULA[selected.level].find(
                                    (candidate) => candidate.id === skill.step_number);
                                  return step ? (
                                    <li key={skill.step_number} className="flex gap-2 text-label">
                                      <Icon name="check" className="mt-0.5 !h-4 !w-4 text-success" />
                                      {step.title}, {skill.result === 'mastered' ? 'concluída' : 'praticada'}
                                    </li>
                                  ) : null;
                                })}
                              </ul>
                            ) : done ? (
                              <p className="mt-2 text-muted">
                                {skills.ready ? 'Nenhuma etapa individual registrada.'
                                  : 'O detalhamento das habilidades não está disponível.'}
                              </p>
                            ) : null}
                          </li>
                        );
                      })}
                    </ol>
                  )}
                  <Link href={`/aluno/reserva/${selected.id}`}
                    className="mt-2 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-brand hover:underline">
                    {balance > 0 ? 'Consultar reposição do saldo' : 'Consultar reserva e instrutor'} <Icon name="chevron" className="!h-4 !w-4" />
                  </Link>
                </section>

                {selected.status !== 'cancelled' && selected.status !== 'awaiting_payment' ? (
                  <section aria-labelledby="booking-stages-title">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 id="booking-stages-title" className="text-[20px]">Etapas desta reserva</h3>
                      <KiteLevelMedal level={selected.level} assessed={assessment?.assessed_level === selected.level}/>
                    </div>
                    <p className="mt-1.5 text-[15px] text-muted">
                      As habilidades abaixo pertencem somente a esta reserva.
                    </p>
                    <Stages level={selected.level} stateOf={(id) => kiteStageStatus(pathSkills, id)}
                      pendingLabel={finished ? 'Não registrada nesta reserva' : 'Ainda não trabalhada'} />
                  </section>
                ) : null}
              </div>
            </section>
          ) : null}

          <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <section aria-labelledby="path-title">
              <h2 id="path-title" className="flex min-h-11 items-center text-[22px]">Seu caminho no kite</h2>
              <p className="text-[16px] text-muted">
                {KITE_LEVEL_BADGES[curriculumLevel].detail}. As etapas que você trabalha com seu instrutor.
              </p>
              <Stages level={curriculumLevel} stateOf={(id) => kiteStageStatus(curriculumSkills, id)} pendingLabel="Ainda não trabalhada" />
              {!journeySkillsRes.ready ? (
                <p className="mt-4 text-[15px] text-muted">O detalhamento das habilidades não está disponível no momento.</p>
              ) : null}
            </section>

            <section aria-labelledby="history-title">
              <div className="flex items-center justify-between gap-3">
                <h2 id="history-title" className="text-[22px]">Aulas registradas</h2>
                <Link href="/aluno/aulas?aba=anteriores" className="flex min-h-11 items-center text-[15px] font-semibold text-brand hover:underline">Ver todas</Link>
              </div>
              {doneEncounters.length === 0 ? (
                <p className="mt-3 text-[16px] leading-relaxed text-muted">
                  Suas aulas realizadas aparecerão aqui à medida que o instrutor registrar os encontros.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
                  {doneEncounters.map(({ booking: b, meeting: m }) => {
                    const open = selected?.id === b.id;
                    const steps = skillsByMeeting.get(m.id) ?? 0;
                    return (
                      <li key={m.id}>
                        <Link
                          href={open ? '/aluno/evolucao' : `/aluno/evolucao?reserva=${b.id}#detalhes-reserva`}
                          aria-current={open ? 'page' : undefined}
                          className={'flex items-center gap-4 px-4 py-3.5 ' + (open ? 'bg-brand-soft' : 'hover:bg-brand-wash')}>
                          <DateTile day={formatDay(m.starts_at)} month={formatMonthTag(m.starts_at)} />
                          <span className="min-w-0 flex-1">
                            <strong className="block truncate text-[16px] font-bold text-ink">
                              {formatMinutes(m.done_minutes + (m.previous_done_minutes ?? 0))} em {b.beach?.name ?? 'sua praia'}
                            </strong>
                            <span className="block text-[15px] text-muted">
                              {b.code}{steps ? `, ${steps === 1 ? '1 etapa' : `${steps} etapas`}` : ''}
                            </span>
                          </span>
                          <span className="shrink-0 text-[15px] font-semibold text-brand">{open ? 'Fechar' : 'Ver'}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
