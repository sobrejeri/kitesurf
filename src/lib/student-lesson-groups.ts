// Funções de dia próprias (sem importar outro módulo da lib), para este arquivo poder ser testado sozinho.
const FORTALEZA_MS = 3 * 3600_000;
const fortalezaDay = (value: string | number): string => new Date((typeof value === 'number' ? value : Date.parse(value)) - FORTALEZA_MS).toISOString().slice(0, 10);
const shiftDay = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const monthTitle = (day: string): { month: string; year: number } => { const [y = 0, m = 1] = day.split('-').map(Number); return { month: MONTHS[m - 1] ?? '', year: y }; };

/**
 * Agrupamento de "Minhas aulas" do aluno: Hoje, Amanhã, Esta semana e Depois para as próximas; um grupo por mês
 * para as anteriores. Dias no fuso de Fortaleza. Só organiza a exibição; não muda nenhum estado de aula.
 */
export type LessonBucket = 'today' | 'tomorrow' | 'week' | 'later' | 'past';

export interface GroupableLesson { startsAt: string; past: boolean }
export interface LessonGroup<T> { key: string; label: string; items: T[] }

const BUCKET_LABEL: Readonly<Record<Exclude<LessonBucket, 'past'>, string>> = {
  today: 'Hoje', tomorrow: 'Amanhã', week: 'Esta semana', later: 'Depois',
};

export function bucketOf(lesson: GroupableLesson, nowMs: number): LessonBucket {
  if (lesson.past) return 'past';
  const today = fortalezaDay(nowMs);
  const day = fortalezaDay(lesson.startsAt);
  if (day <= today) return 'today'; // aula atrasada ou em andamento continua em "Hoje"
  if (day === shiftDay(today, 1)) return 'tomorrow';
  if (day <= shiftDay(today, 7)) return 'week';
  return 'later';
}

/** Mantém a ordem recebida (as aulas já vêm ordenadas) e só agrupa. */
export function groupLessons<T extends GroupableLesson>(lessons: readonly T[], nowMs: number): LessonGroup<T>[] {
  const groups: LessonGroup<T>[] = [];
  for (const lesson of lessons) {
    const bucket = bucketOf(lesson, nowMs);
    let key: string; let label: string;
    if (bucket === 'past') {
      const month = fortalezaDay(lesson.startsAt).slice(0, 7);
      const title = monthTitle(`${month}-01`);
      key = `past:${month}`; label = `${title.month} de ${title.year}`;
    } else { key = bucket; label = BUCKET_LABEL[bucket]; }
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(lesson);
    else groups.push({ key, label, items: [lesson] });
  }
  return groups;
}

/** "em 35min", "em 2h 10min" para as próximas 24h; null fora disso ou para aula que já começou. */
export function startsIn(startsAt: string, nowMs: number): string | null {
  const diff = Date.parse(startsAt) - nowMs;
  if (!Number.isFinite(diff) || diff <= 0 || diff > 24 * 3600_000) return null;
  const minutes = Math.ceil(diff / 60_000);
  if (minutes < 60) return `em ${minutes}min`;
  const h = Math.floor(minutes / 60); const m = minutes % 60;
  return m === 0 ? `em ${h}h` : `em ${h}h ${m}min`;
}

/** Quando todas as aulas visíveis têm o mesmo instrutor, o nome aparece uma vez e não em cada cartão. */
export function singleInstructor(lessons: readonly { instructorName: string }[]): string | null {
  const names = new Set(lessons.map((l) => l.instructorName));
  return names.size === 1 ? [...names][0] ?? null : null;
}
