import Link from 'next/link';

import { OfficialLogo } from '../official-logo';

/**
 * Entrada do app do aluno (login, cadastro e senha). Uma estrutura só: no celular,
 * a foto vira uma faixa sob o logo; no PC, ocupa metade da tela ao lado do formulário.
 */
export function StudentAuthFrame({ title, lead, children, footer }: {
  title: string;
  lead?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div data-app="aluno" className="theme-aluno min-h-dvh bg-canvas text-ink lg:grid lg:grid-cols-2">
      <div className="pt-safe relative bg-aluno-bar lg:sticky lg:top-0 lg:h-dvh">
        <div className="relative z-10 px-5 py-2.5 lg:px-10 lg:py-8">
          <Link href="/aluno/inicio" aria-label="VentoKite — início" className="inline-flex min-h-11 items-center rounded-[8px]"><OfficialLogo compact /></Link>
        </div>
        <img src="/images/kite-lesson.webp" alt="" width={1254} height={1254}
          className="h-28 w-full object-cover object-[50%_38%] sm:h-40 lg:absolute lg:inset-x-0 lg:bottom-0 lg:h-[calc(100%-118px)]" />
      </div>
      <main className="pb-safe mx-auto flex w-full max-w-[460px] flex-col px-5 pt-6 lg:justify-center lg:py-12">
        <h1 className="text-[32px] leading-[1.08] lg:text-[38px]">{title}</h1>
        {lead ? <p className="mt-2 text-[16px] leading-relaxed text-muted">{lead}</p> : null}
        <div className="mt-5">{children}</div>
        {footer}
        <p className="pb-6 pt-10 text-[14px] text-muted">Vento, aulas de kitesurf em Preá e Jericoacoara</p>
      </main>
    </div>
  );
}
