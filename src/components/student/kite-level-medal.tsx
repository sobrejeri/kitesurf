import type { LessonLevel } from '@/lib/data-labels';
import { KITE_LEVEL_BADGES } from '@/lib/kite-steps';

const TONES: Readonly<Record<LessonLevel, string>> = {
  first_time: 'bg-brand-soft text-brand',
  returning: 'bg-quiet-soft text-label',
  improving: 'bg-warning-soft text-warning',
};

/** Nível da reserva, com Prata e Ouro nos níveis que têm medalha. */
export function KiteLevelMedal({ level, assessed = false }: { level: LessonLevel; assessed?: boolean }) {
  const badge = KITE_LEVEL_BADGES[level];
  return (
    <span className={'inline-flex items-center rounded-full px-3 py-1 text-[14px] font-semibold ' + TONES[level]}
      title={assessed ? 'Nível avaliado por instrutor após aula' : 'Nível informado pelo aluno'}>
      {badge.label}{badge.metal ? `, ${badge.metal}` : ''}{assessed ? ', avaliado' : ''}
    </span>
  );
}
