import type { Metadata } from 'next';

import { AdminTitle, Panel } from '@/components/admin/kit';
import { Icon } from '@/components/icon';
import { Badge, Note } from '@/components/ui';
import { requireRole } from '@/lib/auth';
import { SITE_URL } from '@/lib/env';
import { mercadoPagoLiveReadiness } from '@/lib/mercadopago-server';

export const metadata: Metadata = { title: 'Recebimentos' };
export const dynamic = 'force-dynamic';

const STEPS: readonly { title: string; body: string }[] = [
  { title: 'Crie a aplicação no Mercado Pago', body: 'No painel de desenvolvedores, crie uma aplicação de Checkout Pro na conta que vai receber e ative as credenciais de produção.' },
  { title: 'Cadastre o webhook', body: 'Em Notificações, marque “Pagamentos” e use o endereço abaixo. Copie a assinatura secreta que o Mercado Pago mostra.' },
  { title: 'Preencha as credenciais no servidor', body: 'No Render, em variáveis de ambiente (nunca no código nem no chat): Access Token, número da conta e assinatura secreta.' },
  { title: 'Ligue com a chave de ativação', body: 'Só depois de conferir tudo, defina VENTO_MP_MODE=live e VENTO_MP_LIVE_ENABLED=true. Sem as duas, nada é cobrado.' },
];

export default async function ReceivingPage() {
  await requireRole(['admin'], '/admin/recebimentos');
  const readiness = mercadoPagoLiveReadiness();
  const done = readiness.items.filter((i) => i.ok).length;
  const webhook = `${SITE_URL}/api/mercadopago/webhook`;
  return (
    <>
      <AdminTitle title="Recebimentos" subtitle="Pix e cartão de crédito pelo Mercado Pago. O dinheiro das aulas cai na conta cadastrada." />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <Panel
          title="Credenciais"
          action={<Badge tone={readiness.ready ? 'success' : 'warning'}>{readiness.ready ? 'Pronto para receber' : `${done} de ${readiness.items.length} prontos`}</Badge>}
        >
          <ul className="divide-y divide-line">
            {readiness.items.map((item) => (
              <li key={item.key} className="flex items-start gap-3 py-3">
                <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${item.ok ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'}`}>
                  <Icon name={item.ok ? 'check' : 'clock'} className="!h-3.5 !w-3.5" />
                </span>
                <span className="min-w-0 flex-1 text-[14px] leading-snug text-ink">{item.label}</span>
                <span className="shrink-0 text-[12px] font-medium text-muted">{item.ok ? 'ok' : 'pendente'}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] leading-snug text-muted">
            Este painel só mostra se cada item está preenchido e válido. Os valores nunca aparecem aqui.
          </p>
        </Panel>

        <div className="space-y-4">
          <Panel title="Endereço do webhook">
            <p className="break-all rounded-[12px] border border-line bg-sand px-3 py-2.5 font-mono text-[12.5px] text-ink">{webhook}</p>
            <p className="mt-2 text-[12px] leading-snug text-muted">Cadastre este endereço em Notificações, evento “Pagamentos”.</p>
          </Panel>
          <Panel title="Como funciona">
            <ul className="space-y-2 text-[13px] leading-snug text-ink">
              <li>Pix e cartão de crédito. Boleto e débito ficam de fora.</li>
              <li>O valor vem da reserva e nunca da tela.</li>
              <li>A reserva só é confirmada depois que o Mercado Pago aprova e o valor confere.</li>
              <li>Pagamento fora do prazo ou de reserva cancelada fica separado para tratamento manual.</li>
            </ul>
          </Panel>
        </div>
      </div>

      <Panel title="Passo a passo para ligar" className="mt-4">
        <ol className="grid gap-3 sm:grid-cols-2">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3 rounded-[14px] border border-line bg-sand/50 p-3.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-[13px] font-bold text-white">{index + 1}</span>
              <span className="min-w-0">
                <strong className="block text-[14px] text-ink">{step.title}</strong>
                <span className="mt-0.5 block text-[13px] leading-snug text-muted">{step.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </Panel>

      <Note className="mt-4" tone="warning" title="Antes de receber de verdade">
        Teste primeiro no ambiente de testes do Mercado Pago, com a conta de teste. Estorno de um pagamento é feito no painel do Mercado Pago.
      </Note>
    </>
  );
}
