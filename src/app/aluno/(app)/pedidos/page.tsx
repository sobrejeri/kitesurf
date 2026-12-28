import type { Metadata } from 'next';
import Link from 'next/link';

import { StudentEmpty, StudentPageTitle } from '@/components/student/page-title';
import { ButtonLink } from '@/components/ui';
import { requireRole } from '@/lib/auth';
import { brl, statusLabel } from '@/lib/public-store';
import { readMyOrders } from '@/lib/public-store-server';

export const metadata: Metadata = { title: 'Meus pedidos', referrer: 'no-referrer' };
export const dynamic = 'force-dynamic';

/** Pedidos feitos nas lojas das escolas, estando logado. my_orders já filtra pelo próprio aluno no banco. */
export default async function MyOrdersPage() {
  await requireRole(['student'], '/aluno/pedidos');
  const orders = await readMyOrders();
  return (
    <div className="mx-auto max-w-3xl">
      <StudentPageTitle title="Meus pedidos" subtitle="Pedidos feitos com a sua conta nas lojas das escolas. Pedidos sem conta ficam só no link recebido." />
      {orders.length === 0 ? (
        <StudentEmpty title="Você ainda não fez pedidos" action={<ButtonLink href="/escola" className="px-7">Ver escolas</ButtonLink>}>
          Aulas, produtos e aluguel das escolas parceiras aparecem aqui depois da compra.
        </StudentEmpty>
      ) : (
        <>
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {orders.map((o) => (
              <li key={o.number}>
                <Link href={`/escola/pedido/${encodeURIComponent(o.number)}`} className="flex items-center gap-4 px-5 py-4 hover:bg-brand-wash">
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-[17px] font-bold text-ink">{o.store_name}</strong>
                    <span className="block text-[15px] text-muted">{o.number}, {new Date(o.created_at).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' })}</span>
                    <span className="block text-[15px] text-label">{statusLabel(o.status)}</span>
                  </span>
                  <strong className="aluno-number shrink-0 text-[18px] font-bold text-ink">{brl(o.total_cents)}</strong>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/escola" className="mt-4 inline-flex min-h-11 items-center text-[15px] font-semibold text-brand hover:underline">Ver escolas</Link>
        </>
      )}
    </div>
  );
}
