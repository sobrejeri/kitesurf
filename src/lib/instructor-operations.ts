/**
 * Tela "Operações" do Instrutor: regras puras (sem React) para o calendário da semana, o estado de cada aula e os filtros.
 * Datas no fuso de Fortaleza (UTC-3, sem horário de verão). Durações em minutos.
 */
export type LessonState = 'overdue' | 'soon' | 'awaiting_payment' | 'ok' | 'done';
export type OpsFilter = 'all' | 'active' | 'overdue' | 'done';

export interface OpsLesson {
  id: string;
  bookingId: string;
  code: string;
  student: string;
  startsAt: string;
  minutes: number;
  meetingStatus: string;
  bookingStatus: string;
  beach: string;
  isTest: boolean;
  state: LessonState;
}

const FORTALEZA_MS = 3 * 3600_000;
const DAY_MS = 86400_000;
const SOON_MS = 24 * 3600_000;

/** Dia civil de Fortaleza (AAAA-MM-DD) de um instante. */
export function fortalezaDay(value: string | number | Date): string {
  const ms = typeof value === 'number' ? value : new Date(value).getTime();
  return new Date(ms - FORTALEZA_MS).toISOString().slice(0, 10);
}

const dayToUtc = (day: string): number => Date.parse(`${day}T00:00:00Z`);

export function shiftDay(day: string, days: number): string {
  return new Date(dayToUtc(day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Os 7 dias da semana (domingo a sábado) que contém o dia. */
export function weekOf(day: string): string[] {
  const dow = new Date(dayToUtc(day)).getUTCDay();
  const start = shiftDay(day, -dow);
  return Array.from({ length: 7 }, (_, i) => shiftDay(start, i));
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const WEEKDAYS_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'] as const;
const WEEKDAYS_LONG = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const parts = (day: string) => { const [y = 0, m = 1, d = 1] = day.split('-').map(Number); return { y, m: m - 1, d }; };

export function weekdayIndex(day: string): number { return new Date(dayToUtc(day)).getUTCDay(); }
export function dayNumber(day: string): number { return parts(day).d; }

/** "Dezembro 2026" para o título do calendário. */
export function monthTitle(day: string): { month: string; year: number } {
  const { y, m } = parts(day);
  const name = MONTHS[m] ?? '';
  return { month: name.charAt(0).toUpperCase() + name.slice(1), year: y };
}

/** "27 dez – 2 jan" */
export function weekRange(days: readonly string[]): string {
  const a = parts(days[0] ?? ''), b = parts(days[days.length - 1] ?? '');
  return `${a.d} ${MONTHS_SHORT[a.m] ?? ''} – ${b.d} ${MONTHS_SHORT[b.m] ?? ''}`;
}

/** "Hoje, 28 de dezembro" ou "Terça, 29 de dezembro". */
export function dayHeading(day: string, today: string): string {
  const { d, m } = parts(day);
  const name = day === today ? 'Hoje' : day === shiftDay(today, 1) ? 'Amanhã' : WEEKDAYS_LONG[weekdayIndex(day)] ?? '';
  return `${name}, ${d} de ${MONTHS[m] ?? ''}`;
}

/** Estado da aula para a cor do ponto e o filtro. Aula concluída ou cancelada nunca é "vencida". */
export function lessonState(input: { meetingStatus: string; bookingStatus: string; startsAt: string }, nowMs: number): LessonState {
  if (input.bookingStatus === 'awaiting_payment') return 'awaiting_payment';
  if (input.meetingStatus === 'done' || input.bookingStatus === 'completed') return 'done';
  if (input.meetingStatus === 'in_progress') return 'soon';
  const start = Date.parse(input.startsAt);
  if (!Number.isFinite(start)) return 'ok';
  if (start < nowMs) return 'overdue';
  if (start - nowMs <= SOON_MS) return 'soon';
  return 'ok';
}

/** Ordem de gravidade para o ponto do dia na semana: o pior estado do dia. */
const SEVERITY: Readonly<Record<LessonState, number>> = { overdue: 4, soon: 3, awaiting_payment: 2, ok: 1, done: 0 };
export function worstState(states: readonly LessonState[]): LessonState | null {
  let worst: LessonState | null = null;
  for (const s of states) if (worst === null || SEVERITY[s] > SEVERITY[worst]) worst = s;
  return worst;
}

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function matchesFilter(lesson: OpsLesson, filter: OpsFilter): boolean {
  switch (filter) {
    case 'all': return true;
    case 'active': return lesson.state !== 'done' && lesson.state !== 'overdue';
    case 'overdue': return lesson.state === 'overdue';
    case 'done': return lesson.state === 'done';
  }
}

export function matchesQuery(lesson: OpsLesson, query: string): boolean {
  const q = fold(query);
  return q === '' || fold(lesson.student).includes(q) || fold(lesson.code).includes(q) || fold(lesson.beach).includes(q);
}

export function countByFilter(lessons: readonly OpsLesson[]): Record<OpsFilter, number> {
  return {
    all: lessons.length,
    active: lessons.filter((l) => matchesFilter(l, 'active')).length,
    overdue: lessons.filter((l) => matchesFilter(l, 'overdue')).length,
    done: lessons.filter((l) => matchesFilter(l, 'done')).length,
  };
}

export function lessonsOnDay(lessons: readonly OpsLesson[], day: string): OpsLesson[] {
  return lessons.filter((l) => fortalezaDay(l.startsAt) === day).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

/** Tempo restante para responder a uma oferta, "mm:ss"; "0:00" se já venceu. */
export function countdown(expiresAt: string, nowMs: number): string {
  const left = Math.max(0, Math.floor((Date.parse(expiresAt) - nowMs) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}
