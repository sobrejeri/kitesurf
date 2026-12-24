'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { visibleRefresh } from '@/lib/visible-refresh';

function subscribe(listener: () => void) {
  window.addEventListener('offline', listener);
  window.addEventListener('online', listener);
  return () => {
    window.removeEventListener('offline', listener);
    window.removeEventListener('online', listener);
  };
}

export function InboxRefresh() {
  const offline = useSyncExternalStore(subscribe, () => navigator.onLine === false, () => false);
  const router = useRouter();
  useEffect(() => visibleRefresh(async () => { router.refresh(); }, 30000, false), [router]);
  return offline ? (
    <p role="status" className="rounded-xl bg-brand-wash px-4 py-3 text-sm text-ink">
      Sem conexão. Os avisos podem estar desatualizados. Vamos atualizar a lista quando a internet voltar.
    </p>
  ) : null;
}
