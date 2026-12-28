import Link from 'next/link';

import { Icon } from '@/components/icon';
import { ButtonLink, DateTile } from '@/components/ui';
import { businessPublicStoreEnabled } from '@/lib/business/public-store-feature';
import type { StudentBooking } from '@/lib/data';
import { formatDay, formatLessonWhen, formatMinutes, formatMonthTag, formatTime, formatWeekdayDate } from '@/lib/format';
import { KITE_LEVEL_BADGES } from '@/lib/kite-steps';
import { studentHomeSummary } from '@/lib/student-home';
import type { StudentKiteLevel } from '@/lib/student-kite-level';
import { startsIn } from '@/lib/student-lesson-groups';
import { lessonEvolutionHref } from '@/lib/student-lesson-links';
import { StudentInstructorPhoto } from './instructor-photo';
import { StudentPageTitle } from './page-title';

/**
 * Início de quem já reservou: a próxima aula em destaque, as horas da reserva,
 * o nível e o que vem depois. Uma estrutura só; do celular para o PC ela apenas
 * abre em colunas. Tudo sai dos registros do próprio aluno.
 */
export function HomeDashboard({
  bookings,
  level,
  firstName,
  instructorPhotoUrl = null,
}: {
  bookings: StudentBooking[];
  level: StudentKiteLevel | null;
  firstName?: string;
  instructorPhotoUrl?: string | null;
}) {
  const now = Date.now();
  const summary = studentHomeSummary(bookings, now);
  const { current, booking } = summary;
  const running = current?.meeting.status === 'in_progress';
  const upcoming = current ? summary.upcoming.some((item) => item.meeting.id === current.meeting.id) : false;
  const agenda = summary.upcoming.filter((item) => item.meeting.id !== current?.meeting.id);
  const greeting = `Olá, ${firstName || 'aluno'}`;
  const lead = running ? 'Sua aula está acontecendo agora.'
    : current && upcoming ? `Sua próxima aula é ${formatLessonWhen(current.meeting.starts_at, now)}.`
      : 'Você não tem aula marcada. Que tal escolher um novo dia?';

  return (
    <>
      <StudentPageTitle title={greeting} subtitle={lead} />

      {summary.pending.map((pending) => (
        <Link key={pending.id} href={'/aluno/reserva/' + pending.id} role="status"
          className="mb-4 flex min-h-14 items-center gap-3 rounded-card bg-warning-soft px-5 py-3.5 text-[15px] text-warning">
          <span className="min-w-0 flex-1"><strong className="font-bold">Confirme sua aula.</strong> A reserva {pending.code} espera por você.</span>
          <span className="flex shrink-0 items-center gap-1 font-bold">Revisar <Icon name="arrow" className="!h-4 !w-4" /></span>
        </Link>
      ))}

      {/* Um cartão só: a foto é o fundo do lado direito, sem ocupar altura. */}
      {current ? (
        <section aria-labelledby="next-lesson-title" className="relative isolate overflow-hidden rounded-card bg-aluno-bar p-4 text-white md:p-6">
          <img src="/images/vento-ocean-hero.webp" alt="" width={1440} height={810} fetchPriority="high"
            className="absolute inset-y-0 right-0 -z-10 h-full w-[62%] object-cover object-[52%_72%] opacity-40 [mask-image:linear-gradient(to_right,transparent,#000_75%)] md:w-1/2 md:opacity-100" />
          <h2 id="next-lesson-title" className="text-[15px] font-bold text-aluno-lime">
            {running ? 'Aula em andamento' : upcoming ? 'Sua próxima aula' : 'Encontro aguardando registro'}
            {upcoming && startsIn(current.meeting.starts_at, now) ? `, ${startsIn(current.meeting.starts_at, now)}` : ''}
          </h2>
          <div className="mt-2.5 flex items-center gap-3.5">
            <span className="aluno-number text-[52px] font-bold leading-[.85] md:text-[60px]" aria-hidden="true">{formatDay(current.meeting.starts_at)}</span>
            <span className="min-w-0 text-[15px] leading-snug">
              <span className="sr-only">{formatWeekdayDate(current.meeting.starts_at)}, </span>
              <span aria-hidden="true" className="block text-[#d3e5ea]">{formatWeekdayDate(current.meeting.starts_at).replace(/, \d+ de /, ', ')}</span>
              <strong className="tabular block text-[18px] font-bold md:text-[20px]">{formatTime(current.meeting.starts_at)}, {formatMinutes(current.meeting.minutes)}</strong>
              <span className="block truncate text-[#d3e5ea]">{current.booking.beach?.name ?? 'Praia da reserva'}</span>
            </span>
          </div>
          <p className="mt-3 flex items-center gap-2.5 text-[15px]">
            <StudentInstructorPhoto name={current.booking.instructor?.full_name ?? 'Instrutor'} url={instructorPhotoUrl} size={28} />
            <span className="min-w-0 truncate">{current.booking.instructor?.full_name ?? 'Instrutor a confirmar'}</span>
          </p>
          <div className="mt-3.5 flex gap-2.5">
            <ButtonLink href={running ? lessonEvolutionHref(current.booking.id, current.meeting.id) : '/aluno/reserva/' + current.booking.id}
              className="flex-1 whitespace-nowrap px-5 !min-h-11 md:flex-none">
              {running ? 'Acompanhar aula' : 'Ver detalhes'}
            </ButtonLink>
            <Link href={'/aluno/atendimento/' + current.booking.id}
              className="press inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/45 bg-aluno-bar/60 px-4 text-[15px] font-semibold text-white hover:bg-aluno-bar focus-visible:outline-2 focus-visible:outline-aluno-lime">
              <Icon name="chat" /> Conversar
            </Link>
          </div>
        </section>
      ) : (
        <section className="relative isolate overflow-hidden rounded-card bg-aluno-bar p-4 text-white md:p-6">
          <img src="/images/vento-ocean-hero.webp" alt="" width={1440} height={810}
            className="absolute inset-y-0 right-0 -z-10 h-full w-[62%] object-cover object-[52%_72%] opacity-40 [mask-image:linear-gradient(to_right,transparent,#000_75%)] md:w-1/2 md:opacity-100" />
          <h2 className="text-[22px] leading-tight md:text-[26px]">O mar espera por você</h2>
          <p className="mt-1 max-w-[34ch] text-[15px] text-[#d3e5ea]">Escolha um novo dia para continuar sua jornada.</p>
          <ButtonLink href="/aluno/reservar" className="mt-3.5 px-5 !min-h-11">Agendar aula</ButtonLink>
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:mt-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-8">
        <section aria-labelledby="agenda-title" className="order-2 lg:order-1">
          <div className="flex items-center justify-between gap-3">
            <h2 id="agenda-title" className="text-[20px]">Depois disso</h2>
            <Link href="/aluno/aulas" className="flex min-h-11 items-center gap-1 text-[15px] font-semibold text-brand hover:underline">Minhas aulas <Icon name="chevron" className="!h-4 !w-4" /></Link>
          </div>
          {agenda.length ? (
            <ul className="mt-2 divide-y divide-line rounded-card border border-line bg-surface">
              {agenda.slice(0, 4).map(({ booking: item, meeting }) => (
                <li key={meeting.id}>
                  <Link href={'/aluno/reserva/' + item.id} className="flex items-center gap-4 px-4 py-3.5 hover:bg-brand-wash">
                    <DateTile day={formatDay(meeting.starts_at)} month={formatMonthTag(meeting.starts_at)} />
                    <span className="min-w-0 flex-1">
                      <strong className="tabular block text-[16px] font-bold text-ink">{formatTime(meeting.starts_at)}, {formatMinutes(meeting.minutes)}</strong>
                      <span className="block truncate text-[15px] text-muted">{item.beach?.name ?? 'Sua praia'}, {item.instructor?.full_name ?? 'instrutor a confirmar'}</span>
                    </span>
                    <Icon name="chevron" className="text-faint" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 rounded-card border border-line bg-surface px-5 py-5 text-[15px] text-muted">Nenhum outro encontro marcado por enquanto.</p>
          )}
          {summary.unrecorded.length ? (
            <Link href="/aluno/aulas?aba=anteriores" className="mt-3 flex min-h-12 items-center gap-3 rounded-card bg-brand-soft px-5 py-3 text-[15px] text-label">
              <Icon name="clock" className="text-brand" />
              <span className="min-w-0 flex-1">{summary.unrecorded.length === 1 ? 'Um encontro que já passou aguarda' : `${summary.unrecorded.length} encontros que já passaram aguardam`} o registro do instrutor.</span>
              <Icon name="chevron" className="!h-4 !w-4 text-brand" />
            </Link>
          ) : null}
        </section>

        <section aria-labelledby="progress-title" className="order-1 lg:order-2">
          <h2 id="progress-title" className="flex min-h-11 items-center text-[20px]">Seu progresso</h2>
          <div className="mt-2 divide-y divide-line rounded-card border border-line bg-surface">
            <Link href={booking ? '/aluno/evolucao?reserva=' + booking.id + '#detalhes-reserva' : '/aluno/evolucao'} className="block p-5 hover:bg-brand-wash">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-[15px] text-muted">Horas desta reserva</span>
                <span className="tabular text-[15px] text-muted"><strong className="aluno-number text-[24px] font-bold text-ink">{formatMinutes(summary.recordedMinutes)}</strong> de {formatMinutes(summary.totalMinutes)}</span>
              </span>
              <span role="progressbar" aria-label={booking ? 'Horas registradas na reserva ' + booking.code : 'Horas registradas'}
                aria-valuenow={summary.percent} aria-valuemin={0} aria-valuemax={100}
                className="mt-3 block h-2.5 overflow-hidden rounded-full bg-track">
                <span className="block h-full rounded-full bg-brand-bar" style={{ width: summary.percent + '%' }} />
              </span>
            </Link>
            <Link href="/aluno/evolucao" className="flex items-center gap-3 p-5 hover:bg-brand-wash">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] text-muted">Seu nível</span>
                <strong className="block text-[18px] font-bold text-ink">{level?.assessed ? KITE_LEVEL_BADGES[level.assessed].label : 'Em avaliação'}</strong>
                <span className="block text-[14px] text-muted">{level?.assessed ? 'Avaliado pelo instrutor' : 'Seu instrutor avalia ao longo das aulas'}</span>
              </span>
              <Icon name="chevron" className="text-faint" />
            </Link>
          </div>
        </section>
      </div>

      {/* A loja pública é opt-in por flag: com ela desligada a rota responde 404, então o atalho nem aparece. */}
      {businessPublicStoreEnabled() ? (
        <section aria-labelledby="stores-title" className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-6">
          <h2 id="stores-title" className="text-[18px]">Escolas parceiras</h2>
          <Link href="/escola" className="flex min-h-11 items-center text-[15px] font-semibold text-brand hover:underline">Ver escolas</Link>
          <Link href="/aluno/pedidos" className="flex min-h-11 items-center text-[15px] font-semibold text-brand hover:underline">Meus pedidos</Link>
        </section>
      ) : null}
    </>
  );
}
