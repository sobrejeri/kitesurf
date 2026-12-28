'use client';

import { useEffect } from 'react';

import { Button } from '@/components/ui';

/**
 * Keeps navigation usable if a student-only API request fails.
 * The server logs include the PostgREST error code for diagnosis.
 */
export default function StudentAreaError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[student-area] Unable to render', error);
  }, [error]);

  return (
    <section role="alert" className="max-w-xl rounded-card border border-line bg-surface p-6 sm:p-8">
      <h1 className="text-[26px] leading-tight text-ink">Não foi possível carregar esta tela</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-muted">
        Ocorreu um problema ao buscar suas informações. Suas reservas não foram alteradas.
      </p>
      <Button onClick={reset} className="mt-6 px-7">Tentar novamente</Button>
    </section>
  );
}
