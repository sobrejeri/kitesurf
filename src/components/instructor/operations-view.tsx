'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Icon } from '@/components/icon';
import { formatMinutes, formatMoney } from '@/lib/format';
import {
  WEEKDAYS_SHORT, countByFilter, countdown, dayHeading, dayNumber, fortalezaDay, lessonState, lessonsOnDay, matchesFilter, matchesQuery,
  monthTitle, shiftDay, weekOf, weekRange, weekdayIndex, worstState,
  type LessonState, type OpsFilter, type OpsLesson,
} from '@/lib/instructor-operations';

export interface OpsOffer {
  id: string;
  expiresAt: string;
  beach: string;
  level: string;
  hours: number;
  firstStart: string | null;
  transport: boolean;
}

export interface OperationsProps {
  serverNow: number;
  offers: OpsOffer[];
  lessons: OpsLesson[];
  expectedNetCents: number;
  doneMinutes: number;
  approved: boolean;
  queuePosition: number;
  queueSize: number;
}

const STATE_DOT: Readonly<Record<LessonState, string>> = {
  overdue: 'bg-[#ef4444]', soon: 'bg-[#f59e0b]', awaiting_payment: 'bg-[#0ea5e9]', ok: 'bg-[#10b981]', done: 'bg-[#94a3b8]',
};
const STATE_LABEL: Readonly<Record<LessonState, string>> = {
  overdue: 'Vencida', soon: 'Atenção (24h)', awaiting_payment: 'Aguardando pagamento', ok: 'Em dia', done: 'Concluída',
};
const FILTERS: readonly { key: OpsFilter; label: string }[] = [
  { key: 'all', label: 'Todas' }, { key: 'active', label: 'Ativas' }, { key: 'overdue', label: 'Vencidas' }, { key: 'done', label: 'Concluídas' },
];

const timeOf = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const dayLabelOf = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(iso));

function lessonHref(l: OpsLesson): string {
  const aba = l.meetingStatus === 'in_progress' ? 'andamento' : l.meetingStatus === 'done' ? 'concluidas' : 'proximas';
  return `/instrutor/aula?aba=${aba}&aula=${l.id}#detalhes-aula`;
}

/** Uma consulta só: o relógio da página, que também alimenta o tempo das ofertas. */
function useNow(initial: number): number {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function Offers({ offers, now }: { offers: OpsOffer[]; now: number }) {
  const rail = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const live = offers.filter((o) => Date.parse(o.expiresAt) > now);
  const count = live.length;
  const go = (to: number) => {
    const el = rail.current;
    if (!el || count === 0) return;
    const next = Math.min(count - 1, Math.max(0, to));
    const card = el.children[next] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    setIndex(next);
  };
  if (count === 0) {
    return (
      <section aria-label="Solicitações" className="rounded-[20px] border border-line bg-surface p-4">
        <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[.1em] text-muted">
          <span className="h-2.5 w-2.5 rounded-full bg-[#94a3b8]" aria-hidden="true" /> Nenhuma solicitação nova
        </p>
        <p className="mt-1.5 text-[14px] leading-snug text-label">Quando for a sua vez na fila, o pedido aparece aqui com o tempo para responder.</p>
        <Link href="/instrutor/disponibilidade" className="mt-2 inline-flex min-h-11 items-center gap-1 text-[14px] font-semibold text-brand">
          Revisar dias e turnos <Icon name="chevron" className="!h-4 !w-4" />
        </Link>
      </section>
    );
  }
  return (
    <section aria-label="Novas solicitações">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h2 className="flex min-w-0 items-center gap-2 text-[13px] font-bold uppercase tracking-[.06em] text-ink">
          <span className="h-3 w-3 shrink-0 rounded-full bg-brand ring-4 ring-brand-soft" aria-hidden="true" />
          <span className="truncate">{count} {count === 1 ? 'nova solicitação' : 'novas solicitações'}</span>
        </h2>
        {count > 1 ? (
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="tabular mr-1 text-[13px] font-semibold text-label" aria-live="polite">{index + 1} / {count}</span>
            <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Solicitação anterior"
              className="press grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-label disabled:opacity-40">
              <Icon name="chevron" className="!h-4 !w-4 rotate-180" />
            </button>
            <button type="button" onClick={() => go(index + 1)} disabled={index >= count - 1} aria-label="Próxima solicitação"
              className="press grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-ink disabled:opacity-40">
              <Icon name="chevron" className="!h-4 !w-4" />
            </button>
          </span>
        ) : null}
      </div>
      <div ref={rail} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0"
        onScroll={(e) => {
          const el = e.currentTarget; const first = el.children[0] as HTMLElement | undefined;
          if (first) setIndex(Math.min(count - 1, Math.round(el.scrollLeft / (first.offsetWidth + 12))));
        }}>
        {live.map((offer) => (
          <article key={offer.id} className="relative min-w-[88%] snap-start overflow-hidden rounded-[22px] bg-gradient-to-br from-[#3b78ff] to-[#1d4fd7] p-4 text-white shadow-card sm:min-w-[26rem]">
            <p className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[.08em] text-white/85">
              <Icon name="clock" className="!h-4 !w-4" /> Responda em <span className="tabular">{countdown(offer.expiresAt, now)}</span>
            </p>
            <h3 className="mt-2 break-words text-[22px] font-bold leading-tight">{offer.beach}</h3>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-white/90">
              {offer.firstStart ? <span className="inline-flex items-center gap-1.5"><Icon name="calendar" className="!h-4 !w-4" />{dayLabelOf(offer.firstStart)} · {timeOf(offer.firstStart)}</span> : null}
              <span className="inline-flex items-center gap-1.5"><Icon name="users" className="!h-4 !w-4" />{formatMinutes(offer.hours * 60)} · {offer.level}</span>
              {offer.transport ? <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11.5px] font-semibold">Com transporte</span> : null}
            </p>
            <div className="mt-4 flex justify-end">
              <Link href="/instrutor/solicitacao" className="press inline-flex min-h-12 items-center gap-2 rounded-[16px] bg-white px-5 text-[16px] font-bold text-[#1d4fd7]">
                Responder <Icon name="chevron" className="!h-4 !w-4" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function Summary({ p, todayCount, next }: { p: OperationsProps; todayCount: number; next: OpsLesson | undefined }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => { try { setHidden(localStorage.getItem('vento-ops-hide-money') === '1'); } catch { /* sem armazenamento */ } }, []);
  const toggle = () => setHidden((v) => { const n = !v; try { localStorage.setItem('vento-ops-hide-money', n ? '1' : '0'); } catch { /* ok */ } return n; });
  const actions = [
    { href: '/instrutor/agenda', label: 'Agenda', icon: 'calendar' as const },
    { href: '/instrutor/disponibilidade', label: 'Horários', icon: 'clock' as const },
    { href: '/instrutor/atendimento', label: 'Conversas', icon: 'chat' as const },
    { href: '/instrutor/financeiro', label: 'Ganhos', icon: 'wallet' as const },
  ];
  return (
    <section aria-label="Resumo" className="vk-chrome rounded-[26px] p-3.5 shadow-card">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[20px] bg-[#16223a] p-3.5">
          <p className="flex items-center justify-between gap-1 text-[12.5px] text-[#9fb0c9]">
            <span className="min-w-0">A receber · confirmadas</span>
            <button type="button" onClick={toggle} aria-pressed={hidden} aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'}
              className="press -m-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-[11px] font-bold text-[#c8d2e2]">{hidden ? 'Ver' : 'Ocultar'}</button>
          </p>
          <p className="tabular mt-1 text-[24px] font-bold leading-none text-white sm:text-[26px] lg:text-[22px] xl:text-[24px]">{hidden ? 'R$ ••••' : formatMoney(p.expectedNetCents)}</p>
          <p className="mt-2 text-[12.5px] leading-snug text-[#9fb0c9]">{formatMinutes(p.doneMinutes)} dadas até agora</p>
        </div>
        <div className="rounded-[20px] bg-[#16223a] p-3.5">
          <p className="text-[12.5px] text-[#9fb0c9]">Aulas hoje</p>
          <p className="tabular mt-1 text-[26px] font-bold leading-none text-white">{todayCount}</p>
          <p className="mt-2 text-[12.5px] leading-snug text-[#9fb0c9]">
            {next ? <>Próxima às <strong className="font-semibold text-white">{timeOf(next.startsAt)}</strong></> : todayCount === 0 ? 'nada para hoje' : 'todas registradas'}
          </p>
        </div>
      </div>
      <ul className="mt-2.5 grid grid-cols-4 gap-2.5">
        {actions.map((a) => (
          <li key={a.href}>
            <Link href={a.href} className="press flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[18px] bg-[#16223a] px-1 py-3 text-center text-[13px] font-semibold text-white">
              <Icon name={a.icon} className="!h-6 !w-6 text-[#cfd9ea]" />
              <span className="leading-tight">{a.label}</span>
            </Link>
          </li>
        ))}
      </ul>
      {p.approved && p.queueSize > 0 ? (
        <p className="mt-2.5 px-1 text-center text-[12px] text-[#9fb0c9]">Sua posição na fila: <strong className="text-white">{p.queuePosition > 0 ? `${p.queuePosition}º de ${p.queueSize}` : 'fora da fila agora'}</strong></p>
      ) : null}
    </section>
  );
}

function WeekCalendar({ lessons, selected, onSelect, today, anchor, onAnchor }: {
  lessons: readonly OpsLesson[]; selected: string; onSelect: (d: string) => void; today: string; anchor: string; onAnchor: (d: string) => void;
}) {
  const days = weekOf(anchor);
  const { month, year } = monthTitle(days[3] as string);
  return (
    <div className="vk-chrome rounded-[24px] p-3">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Semana anterior" onClick={() => onAnchor(shiftDay(anchor, -7))} className="press grid h-11 w-11 place-items-center rounded-full text-white">
          <Icon name="chevron" className="!h-5 !w-5 rotate-180" />
        </button>
        <div className="text-center">
          <p className="text-[19px] font-bold leading-tight text-white">{month} <span className="font-medium text-[#9fb0c9]">{year}</span></p>
          <p className="text-[12.5px] text-[#9fb0c9]">{weekRange(days)}</p>
        </div>
        <button type="button" aria-label="Próxima semana" onClick={() => onAnchor(shiftDay(anchor, 7))} className="press grid h-11 w-11 place-items-center rounded-full text-white">
          <Icon name="chevron" className="!h-5 !w-5" />
        </button>
      </div>
      <ul className="mt-2.5 grid grid-cols-7 gap-1.5">
        {days.map((day) => {
          const on = lessonsOnDay(lessons, day);
          const worst = worstState(on.map((l) => l.state));
          const isSel = day === selected;
          return (
            <li key={day}>
              <button type="button" onClick={() => onSelect(day)} aria-pressed={isSel}
                aria-label={`${dayHeading(day, today)}, ${on.length} ${on.length === 1 ? 'aula' : 'aulas'}`}
                className={`press relative flex min-h-[64px] w-full flex-col items-center justify-center gap-0.5 rounded-[16px] ${isSel ? 'bg-brand text-white' : 'bg-[#16223a] text-white'} ${day === today && !isSel ? 'ring-1 ring-[#5b9bff]' : ''}`}>
                <span className={`text-[10.5px] font-semibold tracking-wide ${isSel ? 'text-white/90' : 'text-[#9fb0c9]'}`}>{WEEKDAYS_SHORT[weekdayIndex(day)]}</span>
                <span className="tabular text-[20px] font-bold leading-none">{dayNumber(day)}</span>
                <span className={`mt-0.5 h-1.5 w-1.5 rounded-full ${worst ? STATE_DOT[worst] : 'bg-transparent'}`} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <Link href="/instrutor/agenda" className="mt-2 flex min-h-11 items-center justify-center gap-1 border-t border-[#1c2942] pt-1 text-[14px] font-semibold text-[#6fb2ff]">
        Ver o mês inteiro <Icon name="chevron" className="!h-4 !w-4 rotate-90" />
      </Link>
    </div>
  );
}

function LessonRow({ l, withDay }: { l: OpsLesson; withDay?: boolean }) {
  return (
    <li>
      <Link href={lessonHref(l)} className="press flex min-h-[64px] items-center gap-3 rounded-[16px] border border-line bg-surface px-3.5 py-2.5">
        <span className="grid w-[3.1rem] shrink-0 text-center leading-tight">
          <strong className="tabular text-[16px] text-ink">{timeOf(l.startsAt)}</strong>
          <span className="text-[11px] text-muted">{withDay ? dayLabelOf(l.startsAt) : formatMinutes(l.minutes)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-[15px] text-ink">{l.student}</strong>
          <span className="block truncate text-[12.5px] text-muted">{l.beach} · {l.code}{l.isTest ? ' · aula teste' : ''}{withDay ? ` · ${formatMinutes(l.minutes)}` : ''}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[11.5px] font-semibold text-label">
          <span className={`h-2 w-2 rounded-full ${STATE_DOT[l.state]}`} aria-hidden="true" />{STATE_LABEL[l.state]}
        </span>
      </Link>
    </li>
  );
}

export function InstructorOperationsView(p: OperationsProps) {
  const now = useNow(p.serverNow);
  const today = fortalezaDay(now);
  const [mode, setMode] = useState<'calendar' | 'list'>('calendar');
  const [filter, setFilter] = useState<OpsFilter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(today);
  const [anchor, setAnchor] = useState(today);

  // O estado de cada aula depende da hora: recalcula com o relógio (a cada minuto basta).
  const minute = Math.floor(now / 60_000);
  const lessons = useMemo(() => p.lessons.map((l) => ({ ...l, state: lessonState(l, minute * 60_000) })), [p.lessons, minute]);
  const counts = useMemo(() => countByFilter(lessons), [lessons]);
  const visible = useMemo(() => lessons.filter((l) => matchesFilter(l, filter) && matchesQuery(l, query)), [lessons, filter, query]);
  const todayLessons = lessons.filter((l) => fortalezaDay(l.startsAt) === today);
  const nextToday = todayLessons.filter((l) => l.state !== 'done' && Date.parse(l.startsAt) >= now).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  const nextAny = lessons.filter((l) => l.state !== 'done' && Date.parse(l.startsAt) >= now).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  const overdue = counts.overdue;
  const dayLessons = lessonsOnDay(visible, selected);
  const listDays = [...new Set(visible.map((l) => fortalezaDay(l.startsAt)))].sort();

  return (
    <div className="vk-ops grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-5">
      <h1 className="sr-only">Operações</h1>
      <Link href="/instrutor/aula?aba=proximas" className="press flex min-h-[52px] lg:col-span-2 items-center justify-between gap-3 rounded-[20px] border border-line bg-surface px-4 py-3 text-[15px] font-semibold text-ink">
        <span className="min-w-0 truncate">{overdue > 0 ? `Aulas para registrar · ${overdue} ${overdue === 1 ? 'vencida' : 'vencidas'}` : 'Tudo registrado · nenhuma aula vencida'}</span>
        <Icon name="chevron" className="!h-4 !w-4 shrink-0 text-muted" />
      </Link>

      <div className="min-w-0 lg:col-start-1"><Offers offers={p.offers} now={now} /></div>

      <div className="min-w-0 lg:col-start-2 lg:row-span-3 lg:row-start-2 lg:self-start">
        <Summary p={p} todayCount={todayLessons.length} next={nextToday} />
      </div>

      <p className="flex items-center gap-3 rounded-[20px] border border-line bg-surface px-4 py-3.5 text-[14.5px] text-label lg:col-start-1">
        <Icon name="clock" className="!h-5 !w-5 shrink-0 text-muted" />
        <span className="min-w-0">
          {nextAny
            ? <>Próxima aula: <strong className="text-ink">{nextAny.student}</strong> · {dayLabelOf(nextAny.startsAt)} · {timeOf(nextAny.startsAt)}</>
            : 'Nenhuma aula marcada daqui para frente.'}
        </span>
      </p>

      <section aria-labelledby="ops-aulas" className="min-w-0 rounded-[26px] border border-line bg-surface p-3.5 shadow-card sm:p-5 lg:col-start-1">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <h2 id="ops-aulas" className="text-[24px] font-bold leading-none tracking-[-0.5px] text-ink">Aulas</h2>
            <span className="tabular rounded-full bg-sand px-3 py-1.5 text-[13px] font-semibold text-muted">{counts.all} {counts.all === 1 ? 'aula' : 'aulas'}</span>
          </div>
          <div role="group" aria-label="Modo de exibição" className="flex rounded-full bg-sand p-1">
            {([['calendar', 'Calendário'], ['list', 'Lista']] as const).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}
                className={`press min-h-11 rounded-full px-4 text-[14px] font-semibold ${mode === key ? 'bg-surface text-ink shadow-card' : 'text-muted'}`}>{label}</button>
            ))}
          </div>
        </div>

        <label className="relative mt-3 block">
          <span className="sr-only">Buscar aluno, código ou praia</span>
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 !h-5 !w-5 -translate-y-1/2 text-muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} type="search" inputMode="search" placeholder="Buscar aluno ou código…"
            className="min-h-12 w-full rounded-[16px] border border-line-input bg-surface pl-11 pr-3 text-[16px] text-ink placeholder:text-muted" />
        </label>

        <div role="group" aria-label="Filtrar aulas" className="-mx-1 mt-2.5 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {FILTERS.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
              className={`press inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-[14.5px] font-semibold ${filter === key ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-label'}`}>
              {label}
              <span className="tabular rounded-full bg-sand px-2 py-0.5 text-[12px] text-muted">{counts[key]}</span>
            </button>
          ))}
        </div>

        {mode === 'calendar' ? (
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3">
            <WeekCalendar lessons={visible} selected={selected} onSelect={setSelected} today={today} anchor={anchor} onAnchor={setAnchor} />
            <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[12.5px] text-label" aria-label="Legenda">
              {(Object.keys(STATE_LABEL) as LessonState[]).map((s) => (
                <li key={s} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${STATE_DOT[s]}`} aria-hidden="true" />{STATE_LABEL[s]}</li>
              ))}
            </ul>
            <div className="flex items-center gap-3 rounded-[20px] border border-line bg-surface p-3.5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand"><Icon name="calendar" className="!h-6 !w-6" /></span>
              <span className="min-w-0">
                <strong className="block text-[17px] text-ink">{dayHeading(selected, today)}</strong>
                <span className="text-[13px] text-muted">{dayLessons.length} {dayLessons.length === 1 ? 'aula' : 'aulas'}</span>
              </span>
            </div>
            {dayLessons.length ? (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">{dayLessons.map((l) => <LessonRow key={`${l.id}`} l={l} />)}</ul>
            ) : (
              <div className="grid place-items-center gap-2 rounded-[20px] border border-line bg-surface px-4 py-9 text-center">
                <Icon name="calendar" className="!h-10 !w-10 text-faint" />
                <p className="text-[15px] text-muted">{query || filter !== 'all' ? 'Nenhuma aula com esse filtro neste dia.' : 'Nenhuma aula neste dia.'}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4">
            {listDays.length === 0 ? (
              <div className="grid place-items-center gap-2 rounded-[20px] border border-line bg-surface px-4 py-9 text-center">
                <Icon name="calendar" className="!h-10 !w-10 text-faint" />
                <p className="text-[15px] text-muted">{query || filter !== 'all' ? 'Nenhuma aula com esse filtro.' : 'Você ainda não tem aulas.'}</p>
              </div>
            ) : listDays.map((day) => (
              <div key={day}>
                <h3 className="mb-1.5 px-1 text-[13px] font-bold uppercase tracking-[.06em] text-muted">{dayHeading(day, today)}</h3>
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">{lessonsOnDay(visible, day).map((l) => <LessonRow key={l.id} l={l} withDay />)}</ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
