import { OfficialLogo } from '../official-logo';

/** Logo com o nome do app embaixo, usado nos apps de equipe e na entrada geral. */
export function StudentBrand({ subtitle = 'Aulas de kitesurf', onPhoto = false }: { subtitle?: string; onPhoto?: boolean }) {
  const roleLabel = subtitle.toLowerCase() === 'aulas de kitesurf' ? null : subtitle;
  return (
    <span className="inline-flex min-w-0 flex-col items-start gap-1">
      <OfficialLogo compact />
      {roleLabel ? (
        <span className={`pl-1 text-[10px] font-semibold uppercase tracking-[.08em] ${onPhoto ? 'text-white/90' : 'text-label'}`}>
          {roleLabel}
        </span>
      ) : null}
    </span>
  );
}
