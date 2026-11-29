import './escola.css';
import { businessPublicStoreEnabled } from '@/lib/business/public-store-feature';

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Escolas de kitesurf',
  description: 'Aulas, produtos e aluguel das escolas de kitesurf parceiras.',
  referrer: 'no-referrer', // o link do pedido carrega um token: nunca vaza por Referer
};

export default function EscolaLayout({ children }: { children: React.ReactNode }) {
  if (!businessPublicStoreEnabled()) return <main className="escola"><div className="wrap"><h1>Lojas das escolas</h1><p>Estamos preparando este espaço. As lojas ainda não estão disponíveis.</p></div></main>;
  return <main className="escola"><div className="wrap">{children}</div></main>;
}
