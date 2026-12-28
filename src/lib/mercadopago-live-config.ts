/**
 * Recebimento real pelo Mercado Pago (Pix e cartão de crédito): configuração por credenciais.
 *
 * Tudo vem de variáveis de ambiente do SERVIDOR e fica DESLIGADO por padrão. O modo só liga quando:
 *   VENTO_MP_MODE=live  E  VENTO_MP_LIVE_ENABLED=true  E  todas as credenciais abaixo estão preenchidas e válidas.
 * Qualquer item ausente ou malformado desliga o recebimento (falha fechada) e a aplicação continua no
 * fluxo atual, sem cobrança. Esta função nunca devolve valores de credenciais para a tela: a prontidão
 * (`liveReadiness`) só expõe se cada item está ok.
 *
 * Credenciais (todas só no servidor, nunca NEXT_PUBLIC_*):
 *   VENTO_MP_ACCESS_TOKEN      Access Token de PRODUÇÃO da conta que recebe (começa com APP_USR-)
 *   VENTO_MP_COLLECTOR_ID      número da conta que recebe (o mesmo dono do Access Token)
 *   VENTO_MP_WEBHOOK_SECRET    assinatura secreta do webhook, do painel de Notificações do Mercado Pago
 *   SUPABASE_SERVICE_ROLE_KEY  já usado pelo checkout de teste, só no servidor
 * Opcional:
 *   VENTO_MP_LIVE_MAX_INSTALLMENTS  parcelas máximas no crédito, de 1 a 12 (padrão 1, à vista)
 */
/** Mesmo formato de id do Mercado Pago usado em mercadopago-checkout.ts (sem importar, para o módulo ser testável sozinho). */
const MP_ID = /^[1-9][0-9]{0,18}$/;

export type LiveEnv = Readonly<Record<string, string | undefined>>;
export interface LiveContext { supabaseUrl?: string; siteUrl: string }

export const LIVE_TOKEN = /^APP_USR-[A-Za-z0-9_-]{20,1024}$/;
export const LIVE_SECRET = /^[\x21-\x7e]{16,256}$/;
export const LIVE_DEFAULT_INSTALLMENTS = 1;

function httpsOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password || u.hostname === 'localhost') return null;
    return u.origin;
  } catch { return null; }
}

function installments(value: string | undefined): number | null {
  if (value === undefined || value === '') return LIVE_DEFAULT_INSTALLMENTS;
  return /^(?:[1-9]|1[0-2])$/.test(value) ? Number(value) : null;
}

export interface LiveReadinessItem { key: string; label: string; ok: boolean }
export interface LiveReadiness { ready: boolean; items: LiveReadinessItem[] }

/** O que falta para ligar. Só booleanos: nenhuma credencial sai daqui. */
export function liveReadiness(env: LiveEnv, ctx: LiveContext): LiveReadiness {
  const items: LiveReadinessItem[] = [
    { key: 'mode', label: 'Modo de recebimento ativado no servidor (VENTO_MP_MODE=live)', ok: env.VENTO_MP_MODE === 'live' },
    { key: 'switch', label: 'Chave de ativação explícita (VENTO_MP_LIVE_ENABLED=true)', ok: env.VENTO_MP_LIVE_ENABLED === 'true' },
    { key: 'token', label: 'Access Token de produção (VENTO_MP_ACCESS_TOKEN)', ok: LIVE_TOKEN.test(env.VENTO_MP_ACCESS_TOKEN ?? '') },
    { key: 'collector', label: 'Número da conta que recebe (VENTO_MP_COLLECTOR_ID)', ok: MP_ID.test(env.VENTO_MP_COLLECTOR_ID ?? '') },
    { key: 'secret', label: 'Assinatura secreta do webhook (VENTO_MP_WEBHOOK_SECRET)', ok: LIVE_SECRET.test(env.VENTO_MP_WEBHOOK_SECRET ?? '') },
    { key: 'service', label: 'Chave de servidor do banco (SUPABASE_SERVICE_ROLE_KEY)', ok: Boolean(env.SUPABASE_SERVICE_ROLE_KEY) },
    { key: 'database', label: 'Banco configurado com endereço seguro (https)', ok: httpsOrigin(ctx.supabaseUrl) !== null },
    { key: 'origin', label: 'Endereço público do site com https (NEXT_PUBLIC_SITE_URL)', ok: httpsOrigin(ctx.siteUrl) !== null },
    { key: 'installments', label: 'Parcelas máximas válidas (1 a 12)', ok: installments(env.VENTO_MP_LIVE_MAX_INSTALLMENTS) !== null },
  ];
  return { ready: items.every((i) => i.ok), items };
}

export interface LiveConfig {
  token: string; secret: string; collector: string; serviceKey: string;
  url: string; origin: string; maxInstallments: number;
}

/** A configuração completa, ou null se qualquer item faltar. */
export function liveConfig(env: LiveEnv, ctx: LiveContext): LiveConfig | null {
  if (!liveReadiness(env, ctx).ready) return null;
  const origin = httpsOrigin(ctx.siteUrl);
  const url = httpsOrigin(ctx.supabaseUrl);
  const max = installments(env.VENTO_MP_LIVE_MAX_INSTALLMENTS);
  if (!origin || !url || max === null) return null;
  return {
    token: env.VENTO_MP_ACCESS_TOKEN as string, secret: env.VENTO_MP_WEBHOOK_SECRET as string,
    collector: env.VENTO_MP_COLLECTOR_ID as string, serviceKey: env.SUPABASE_SERVICE_ROLE_KEY as string,
    url, origin, maxInstallments: max,
  };
}
