import Link from 'next/link';

import { Icon } from '@/components/icon';

/**
 * Título de uma tela do aluno, igual no celular e no PC: nome da tela, uma linha
 * de contexto e, quando houver, uma ação. No celular o "voltar" das telas de
 * detalhe fica na barra do app; no PC ele aparece aqui.
 */
export function StudentPageTitle({
  title,
  subtitle,
  action,
  backHref,
  backLabel = 'Voltar',
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <header className="mb-6 lg:mb-8">
      {backHref ? (
        <Link href={backHref} className="mb-3 hidden min-h-11 items-center gap-1.5 text-[15px] font-semibold text-brand hover:underline lg:inline-flex">
          <Icon name="back" className="!h-4 !w-4" /> {backLabel}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="break-words text-[30px] leading-[1.1] text-ink lg:text-[38px]">{title}</h1>
          {subtitle ? <p className="mt-2 max-w-[60ch] text-[16px] leading-relaxed text-muted">{subtitle}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </header>
  );
}

/** Estado vazio: o que falta e o próximo passo. */
export function StudentEmpty({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-surface px-6 py-10 text-center">
      <p className="text-[18px] font-bold text-ink">{title}</p>
      <p className="mx-auto mt-2 max-w-[44ch] text-[15px] leading-relaxed text-muted">{children}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}
