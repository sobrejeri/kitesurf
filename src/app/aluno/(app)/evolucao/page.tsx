import type { Metadata } from 'next';
import Link from 'next/link';

import { Icon, type IconName } from '@/components/icon';
import { KiteLevelMedal } from '@/components/student/kite-level-medal';
import { KiteModelo3Header } from '@/components/student/modelo3-header';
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
import { formatDateLong, formatMinutes, formatTime } from '@/lib/format';
import { KITE_CURRICULA, KITE_LEVEL_BADGES, kiteStageStatus } from '@/lib/kite-steps';
import { VALIDATION_WITHOUT_CHECKOUT } from '@/lib/booking-mode';

export const metadata: Metadata = { title: 'Minha evolução' };

function ProgressStatus({ label }: { label: string }) {
  const colors = label === 'Concluída'
    ? 'bg-[#124c3b] text-[#8bf3cb]'
    : label === 'Em aula'
      ? 'bg-[#58391d] text-[#ffc989]'
      : label === 'Em andamento'
        ? 'bg-[#113e52] text-[#81e4f3]'
        : label === 'Cancelada'
          ? 'bg-[#472735] text-[#ffb0be]'
          : 'bg-[#27374c] text-[#cbd8ed]';
  return (
    <span className={'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ' + colors}>
      {VALIDATION_WITHOUT_CHECKOUT && label === 'Aguardando pagamento' ? 'Aguardando confirmação' : label}
    </span>
  );
}

function ReservationMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[15px] border border-line bg-surface p-3">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="tabular mt-1 text-[21px] font-bold text-ink">{value}</p>
    </div>
  );
}

function JourneyMetric({ icon, label, value, sub, href }: {
  icon: IconName; label: string; value: string; sub: string; href: string;
}) {
  return (
    <Link href={href} className="press relative flex flex-col rounded-[18px] border border-line bg-surface p-4">
      <span className="flex items-center gap-2 text-[12px] leading-tight text-muted">
        <Icon name={icon} className="!h-5 !w-5 shrink-0 text-brand" />{label}
      </span>
      <span className="tabular mt-1.5 text-[24px] font-extrabold leading-none text-ink">{value}</span>
      <span className="mt-1.5 pr-9 text-[11px] leading-snug text-muted">{sub}</span>
      <span className="absolute bottom-3 right-3 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-brand">
        <Icon name="arrow" className="!h-4 !w-4" />
      </span>
    </Link>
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
  const curriculum = KITE_CURRICULA[curriculumLevel];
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
    <div className="kite-modelo3 kite-modelo3--evolution">
      <KiteModelo3Header />
      <header className="vento-pc-desktop-only vento-pc-banner vento-pc-evolution-banner"
        style={{backgroundImage:"linear-gradient(90deg,#00233eea 2%,#00364d9c 47%,transparent),url('/images/kite-lesson.webp')"}}>
        <span className="vento-pc-overline">SEU APRENDIZADO</span>
        <h1>Minha <em>Evolução</em></h1>
        <p>Acompanhe suas conquistas e seus próximos passos no kitesurf.</p>
      </header>
      {bookings.length === 0 ? (
        <section className="rounded-[22px] border border-line bg-surface p-5">
          <p className="text-[13px] text-muted">Você ainda não possui reservas.</p>
          <Link href="/aluno/reservar"
            className="mt-3 inline-block text-[13px] font-bold text-brand underline">
            Agendar minha primeira aula
          </Link>
        </section>
      ) : (
        <>
          {/* Seu tempo no mar — sem caixa e sem imagem de fundo */}
          <section className="kite-m3-progress-header px-1 pt-1 pb-2">
            <div className="flex items-center gap-3">
              <h2 className="flex items-center gap-2.5 text-[17px] font-bold text-ink">
                <Icon name="waves" className="!h-6 !w-6 text-brand" />Seu tempo no mar
              </h2>
            </div>
            <div className="relative mt-1 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="flex items-center gap-2">
                  <Icon name="clock" className="!h-6 !w-6 shrink-0 text-brand" />
                  <span className="tabular text-[30px] font-extrabold leading-none text-ink">{formatMinutes(totalDone)}</span>
                </p>
                <p className="mt-1 text-[12px] text-muted">de {formatMinutes(totalContracted)} realizados</p>
              </div>
              <div className="relative h-[84px] w-[84px] shrink-0" role="progressbar"
                aria-label="Percentual de horas realizadas"
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={journeyPercent}>
                <svg viewBox="0 0 92 92" className="h-full w-full -rotate-90" aria-hidden="true">
                  <circle cx="46" cy="46" r="40" fill="none" stroke="var(--color-track)" strokeWidth="9" />
                  <circle cx="46" cy="46" r="40" fill="none" stroke="var(--color-brand)" strokeWidth="9"
                    strokeLinecap="round" strokeDasharray={2 * Math.PI * 40}
                    strokeDashoffset={2 * Math.PI * 40 * (1 - journeyPercent / 100)} />
                </svg>
                <div className="absolute inset-0 grid place-content-center text-center">
                  <span className="tabular text-[19px] font-extrabold leading-none text-ink">{journeyPercent}%</span>
                  <span className="mt-0.5 text-[9px] leading-tight text-muted">das horas<br />realizadas</span>
                </div>
              </div>
            </div>
            <div className="relative mt-1.5 h-2 w-full overflow-hidden rounded-full bg-track" role="progressbar"
              aria-label="Progresso das horas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={journeyPercent}>
              <span className="block h-full rounded-full bg-brand" style={{ width: `${journeyPercent}%` }} />
            </div>
            <p className="relative mt-1.5 text-[12px] text-muted">{levelLabel}. Soma de todas as suas reservas confirmadas.</p>
          </section>

          {/* Cartões de horas — totais agregados */}
          <section className="vento-pc-evolution-metrics mt-3 grid grid-cols-2 gap-3">
            <JourneyMetric icon="calendar" label="Horas contratadas" value={formatMinutes(totalContracted)} sub="Reservas confirmadas" href="/aluno/aulas" />
            <JourneyMetric icon="chart" label="Horas realizadas" value={formatMinutes(totalDone)} sub="Aulas registradas" href="/aluno/aulas?aba=anteriores" />
            <JourneyMetric icon="calendar" label="Horas agendadas" value={formatMinutes(totalScheduled)} sub="Próximos encontros" href="/aluno/aulas" />
            <JourneyMetric icon="wallet" label="Saldo disponível" value={formatMinutes(totalBalance)} sub={totalBalance ? "Consultar reposição" : "Ver minhas aulas"} href={balanceTarget} />
          </section>

          <div className="vento-pc-evolution-columns">
          {/* Seu caminho no kite — currículo agregado com linha do tempo */}
          <section className="kite-m3-journey-section relative mt-5 overflow-hidden rounded-[22px] border border-line bg-surface p-4">
            <img src="/images/prea-coast.webp" alt="" aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 h-full w-[52%] object-cover opacity-20"
              style={{ objectPosition: '72% 45%', WebkitMaskImage: 'linear-gradient(to left, #000, transparent)', maskImage: 'linear-gradient(to left, #000, transparent)' }} />
            <div className="relative flex items-start gap-3">
              <Icon name="flag" className="!h-6 !w-6 shrink-0 text-brand" />
              <div>
                <h2 className="text-[18px] font-bold text-ink">Seu caminho no kite</h2>
                <p className="mt-1 text-[12px] text-muted">
                  {KITE_LEVEL_BADGES[curriculumLevel].detail}. As etapas que você vai trabalhar com seu instrutor.
                </p>
              </div>
            </div>
            <ol className="relative mt-4 grid gap-3">
              {curriculum.map((step, i) => {
                const state = kiteStageStatus(curriculumSkills, step.id);
                const last = i === curriculum.length - 1;
                return (
                  <li key={step.id} className="relative flex items-start gap-3">
                    {!last ? (
                      <span aria-hidden="true" className={'absolute left-[17px] top-9 -bottom-3 w-[2px] rounded-full '
                        + (state === 'mastered' ? 'bg-[#159c84]' : 'bg-line')} />
                    ) : null}
                    <span className={
                      'relative z-[1] grid h-9 w-9 shrink-0 place-items-center rounded-full text-[13px] font-bold ' +
                      (state === 'mastered' ? 'bg-[#159c84] text-white'
                        : state === 'practiced' ? 'bg-brand text-white'
                        : 'bg-sand text-label')
                    }>
                      {state === 'mastered' ? <Icon name="check" className="!h-4 !w-4" /> : step.id}
                    </span>
                    <span className="min-w-0">
                      <strong className="block text-[14px] font-semibold text-ink">{step.title}</strong>
                      <span className="mt-0.5 block text-[12px] text-muted">{step.description}</span>
                      <span className="mt-1 block text-[11px] font-bold text-brand">
                        {state === 'mastered' ? 'Concluída'
                          : state === 'practiced' ? 'Em desenvolvimento'
                          : 'Ainda não trabalhada'}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
            {!journeySkillsRes.ready ? (
              <p className="mt-3 text-[12px] text-muted">O detalhamento das habilidades não está disponível no momento.</p>
            ) : null}
          </section>

          {/* Histórico de aulas */}
          <section className="mt-5 rounded-[22px] border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[18px] font-bold text-ink">Histórico de aulas</h2>
              <Link href="/aluno/aulas" className="flex min-h-11 items-center gap-1.5 text-[12px] font-semibold text-brand">
                Minhas aulas <Icon name="arrow" className="!h-4 !w-4" />
              </Link>
            </div>
            {doneEncounters.length === 0 ? (
              <p className="mt-3 text-[13px] text-muted">
                Suas aulas realizadas aparecerão aqui à medida que o instrutor registrar os encontros.
              </p>
            ) : (
              <ul className="mt-4 grid gap-2">
                {doneEncounters.map(({ booking: b, meeting: m }) => {
                  const open = selected?.id === b.id;
                  const steps = skillsByMeeting.get(m.id) ?? 0;
                  return (
                    <li key={m.id}>
                      <Link
                        href={open ? '/aluno/evolucao' : `/aluno/evolucao?reserva=${b.id}#detalhes-reserva`}
                        aria-current={open ? 'page' : undefined}
                        className={'press flex items-center gap-3 rounded-[16px] border p-3 transition-colors '
                          + (open ? 'border-[#00e3ee] bg-[#07516c]' : 'border-line bg-surface')}>
                        <span className="grid h-11 w-12 shrink-0 place-items-center rounded-[12px] border border-line bg-brand-tint text-center leading-none">
                          <strong className="text-[16px] font-extrabold text-brand">
                            {new Date(m.starts_at).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit' })}
                          </strong>
                          <span className="mt-0.5 text-[9px] font-bold uppercase text-muted">
                            {new Date(m.starts_at).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza', month: 'short' }).replace('.', '')}
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <strong className="block truncate text-[13px] font-bold text-ink">
                            {b.beach?.name ?? 'Sua praia'} · {formatMinutes(m.done_minutes + (m.previous_done_minutes ?? 0))}
                          </strong>
                          <span className="mt-0.5 block text-[11px] text-muted">
                            {formatDateLong(m.starts_at)} · {b.code}{steps ? ` · ${steps} etapa(s)` : ''}
                          </span>
                        </span>
                        <span className="shrink-0 text-[12px] font-semibold text-brand">
                          {open ? 'Fechar' : 'Ver'} <span aria-hidden="true">›</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          </div>
          {/* Detalhe da reserva selecionada */}
          {selected ? (
            <section id="detalhes-reserva"
              className="mt-5 scroll-mt-5 rounded-[20px] border border-[#12809a] bg-[#053954] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-brand">
                  Detalhes da reserva
                </p>
                <Link href="/aluno/evolucao"
                  className="text-[13px] font-semibold text-brand underline">
                  Fechar detalhes
                </Link>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <h2 className="break-all text-[20px] font-extrabold text-ink">{selected.code}</h2>
                <ProgressStatus label={evolutionBookingStatus(selected)} />
              </div>
              <p className="mt-2 text-[13px] text-muted">
                {selected.beach?.name ?? 'Praia'} · {KITE_LEVEL_BADGES[selected.level].label}
                {selected.instructor?.full_name
                  ? ` · Instrutor: ${selected.instructor.full_name}` : ''}
              </p>

              {selected.status === 'awaiting_payment' ? (
                <p className="mt-4 rounded-[14px] border border-line p-3 text-[13px] text-label">
                  {VALIDATION_WITHOUT_CHECKOUT
                    ? 'Confirme sua aula na reserva para começar a validação sem cobrança.'
                    : 'Esta reserva está aguardando pagamento. A evolução começará após a confirmação.'}
                </p>
              ) : null}
              {selected.status === 'cancelled' ? (
                <p className="mt-4 rounded-[14px] border border-line p-3 text-[13px] text-label">
                  Reserva cancelada. Eventuais aulas já registradas continuam no histórico.
                </p>
              ) : null}

              <div className="mt-4 grid grid-cols-2 gap-2">
                <ReservationMetric label="Horas contratadas" value={formatMinutes(contracted)} />
                <ReservationMetric label="Horas realizadas" value={formatMinutes(doneMinutes)} />
                <ReservationMetric label="Horas agendadas" value={formatMinutes(scheduledMinutes)} />
                <ReservationMetric label="Saldo desta reserva" value={formatMinutes(balance)} />
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-ink">Horas realizadas</p>
                  <span className="tabular text-[14px] font-extrabold text-brand">{percentHours}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-track"
                  role="progressbar" aria-label="Horas realizadas na reserva selecionada"
                  aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentHours}>
                  <span className="block h-full rounded-full bg-brand"
                    style={{ width: `${percentHours}%` }} />
                </div>
              </div>

              {assessment ? (
                <div className="mt-4 rounded-[16px] border border-line bg-brand-tint p-3">
                  <p className="text-[13px] font-bold text-ink">
                    Avaliação final do instrutor: {KITE_LEVEL_BADGES[assessment.assessed_level].label}
                    {KITE_LEVEL_BADGES[assessment.assessed_level].metal ? ` · ${KITE_LEVEL_BADGES[assessment.assessed_level].metal}` : ''}
                  </p>
                  <p className="mt-1 text-[12px] text-muted">
                    Registrada após a conclusão da reserva. Não é uma certificação externa.
                  </p>
                </div>
              ) : null}

              <div className="mt-5 border-t border-line pt-4">
                <h3 className="flex items-center gap-2 text-[17px] font-bold text-ink">
                  <Icon name="calendar" className="!h-5 !w-5 text-brand" />
                  Encontros · {sortedMeetings.length}
                </h3>
                {sortedMeetings.length === 0 ? (
                  <p className="mt-2 text-[13px] text-muted">
                    Os encontros aparecerão quando forem agendados.
                  </p>
                ) : (
                  <ol className="mt-3 grid gap-2">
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
                          className={'scroll-mt-28 rounded-[14px] border border-line bg-surface p-3 ' +
                            (params.encontro === meeting.id ? 'ring-2 ring-brand' : '')}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong className="text-[13px] font-bold text-ink">
                              Encontro {meeting.position}
                            </strong>
                            <span className="text-[11px] font-semibold text-brand">{status}</span>
                          </div>
                          <p className="mt-1 text-[12px] text-muted">
                            {formatDateLong(meeting.starts_at)} às {formatTime(meeting.starts_at)}
                            {' · '}{formatMinutes(meeting.planned_minutes ?? meeting.minutes)} previstas
                          </p>
                          {meeting.note ? (
                            <p className="mt-2 whitespace-pre-line text-[13px] text-label">
                              <strong>Registro do instrutor: </strong>{meeting.note}
                            </p>
                          ) : null}
                          {done ? (
                            <>
                              <p className="mt-1 text-[12px] font-semibold text-ink">
                                {formatMinutes(meeting.done_minutes + (meeting.previous_done_minutes ?? 0))} realizadas
                              </p>
                              {practiced.length ? (
                                <ul className="mt-2 grid gap-1">
                                  {practiced.map((skill) => {
                                    const step = KITE_CURRICULA[selected.level].find(
                                      (candidate) => candidate.id === skill.step_number);
                                    return step ? (
                                      <li key={skill.step_number} className="text-[12px] text-label">
                                        {step.title} · {skill.result === 'mastered'
                                          ? 'Concluída' : 'Praticada'}
                                      </li>
                                    ) : null;
                                  })}
                                </ul>
                              ) : (
                                <p className="mt-2 text-[12px] text-muted">
                                  {skills.ready ? 'Nenhuma etapa individual registrada.'
                                    : 'O detalhamento das habilidades não está disponível.'}
                                </p>
                              )}
                            </>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              {selected.status !== 'cancelled' && selected.status !== 'awaiting_payment' ? (
                <div className="mt-5 border-t border-line pt-4">
                  <div className="flex items-start gap-3">
                    <Icon name="flag" className="!h-6 !w-6 shrink-0 text-brand" />
                    <div>
                      <h3 className="text-[18px] font-bold text-ink">Etapas desta reserva</h3>
                      <div className="mt-2">
                        <KiteLevelMedal level={selected.level}
                          assessed={assessment?.assessed_level === selected.level}/>
                      </div>
                      <p className="mt-2 text-[12px] text-muted">
                        {KITE_LEVEL_BADGES[selected.level].detail}.
                        As habilidades abaixo pertencem somente a esta reserva.
                      </p>
                    </div>
                  </div>
                  <ol className="mt-4 grid gap-3">
                    {KITE_CURRICULA[selected.level].map((step) => {
                      const state = kiteStageStatus(pathSkills, step.id);
                      return (
                        <li key={step.id} className="flex items-start gap-3">
                          <span className={
                            'grid h-9 w-9 shrink-0 place-items-center rounded-full text-[13px] font-bold ' +
                            (state === 'mastered' ? 'bg-[#159c84] text-white'
                              : state === 'practiced' ? 'bg-brand text-white'
                              : 'bg-sand text-label')
                          }>
                            {state === 'mastered' ? <Icon name="check" className="!h-4 !w-4"/> : step.id}
                          </span>
                          <span className="min-w-0">
                            <strong className="block text-[14px] font-semibold text-ink">
                              {step.title}
                            </strong>
                            <span className="mt-0.5 block text-[12px] text-muted">
                              {step.description}
                            </span>
                            <span className="mt-1 block text-[11px] font-bold text-brand">
                              {state === 'mastered' ? 'Concluída'
                                : state === 'practiced' ? 'Em desenvolvimento'
                                : finished ? 'Não registrada nesta reserva' : 'Ainda não trabalhada'}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ) : null}

              <div className="mt-5 border-t border-line pt-3">
                <Link href={`/aluno/reserva/${selected.id}`}
                  className="text-[13px] font-semibold text-brand underline">
                  {balance > 0 ? 'Consultar reposição do saldo' : 'Consultar reserva e instrutor'}
                </Link>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
