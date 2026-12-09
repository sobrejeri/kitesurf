import { requireRole } from '@/lib/auth';
import { mercadoPagoOAuthConfig,paymentDb } from '@/lib/mercadopago-server';
import { MP_OAUTH_PATH } from '@/lib/mercadopago-oauth';

export default async function MercadoPagoAdmin({searchParams}:{searchParams:Promise<{conexao?:string}>}) {
  await requireRole(['admin'],MP_OAUTH_PATH);
  const cfg=mercadoPagoOAuthConfig();
  const state=await searchParams;
  const {data,error}=cfg ? await paymentDb(cfg).from('vento_mp_sandbox_credential').select('expires_at')
    .eq('collector_id',cfg.collector).gt('expires_at',new Date().toISOString()).maybeSingle() : {data:null,error:null};
  return (
    <main className="mx-auto max-w-lg space-y-4 p-6">
      <p>Administração · Homologação do VentoKite</p>
      <h1 className="text-2xl font-bold">Conectar Mercado Pago</h1>
      <p>Autorizar uma conta de teste não ativa cobranças reais, parcelamento nem repasses.</p>
      {state.conexao==='nao-concluida' ? <p role="status">A conexão não foi concluída. Use a conta de teste configurada no servidor.</p> : null}
      <p>{!cfg ? 'Aguardando configuração do ambiente de homologação.' : error ? 'Não foi possível verificar o vínculo.' :
        data ? 'Conta de teste conectada.' : 'Conta de teste ainda não conectada.'}</p>
      {cfg && !error ? <form method="post" action={MP_OAUTH_PATH+'/start'}>
        <button type="submit" className="min-h-11 rounded-lg bg-brand px-4 font-semibold text-white">
          {data?'Reconectar conta de teste':'Autorizar no Mercado Pago'}
        </button>
      </form> : null}
    </main>
  );
}
