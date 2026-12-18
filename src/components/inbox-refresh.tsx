'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { visibleRefresh } from '@/lib/visible-refresh';

export function InboxRefresh() {
  const router = useRouter();
  useEffect(() => visibleRefresh(async () => { router.refresh(); }, 30000, false), [router]);
  return null;
}
