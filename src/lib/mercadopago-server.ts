import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { SITE_URL, supabaseConfig } from './env';
import { MP_ID } from './mercadopago-checkout';

import { liveConfig, liveReadiness } from './mercadopago-live-config';
import { openOAuth } from './mercadopago-oauth';

/* eslint-disable no-restricted-syntax -- backend-only checkout configuration */
export function mercadoPagoOAuthConfig() {
  const clientId=process.env.VENTO_MP_CLIENT_ID;
  const clientSecret=process.env.VENTO_MP_CLIENT_SECRET;
  const encryption=process.env.VENTO_MP_OAUTH_ENCRYPTION_KEY;
  const collector=process.env.VENTO_MP_TEST_COLLECTOR_ID;
  const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url=process.env.VENTO_MP_TEST_SUPABASE_URL;
  const origin=process.env.VENTO_MP_TEST_ORIGIN;
  const mode=process.env.VENTO_MP_MODE ?? 'off';
  if((mode!=='off' && mode!=='sandbox') || process.env.VENTO_MP_OAUTH_ENABLED!=='true' || !clientId || !MP_ID.test(clientId) ||
    !clientSecret || !/^[A-Za-z0-9_-]{12,256}$/.test(clientSecret) ||
    !encryption || !/^[0-9a-fA-F]{64}$/.test(encryption) || !collector || !MP_ID.test(collector) ||
    !serviceKey || !supabaseConfig || !url || url!==supabaseConfig.url ||
    url.includes('qadkqjfmmnxvovyyhqxw') || url.includes('poqiioyadddbuxcohwjy') || !origin) return null;
  try {
    const dbUrl=new URL(url), u=new URL(origin);
    if(dbUrl.protocol!=='https:' || dbUrl.origin!==url || u.protocol!=='https:' || u.origin!==origin || u.hostname==='vento-kitesurf.onrender.com') return null;
  } catch {return null;}
  return {clientId,clientSecret,key:Buffer.from(encryption,'hex'),collector,serviceKey,url,origin};
}

export async function mercadoPagoSettings() {
  if(process.env.VENTO_MP_MODE!=='sandbox') return null;
  const secret=process.env.VENTO_MP_WEBHOOK_SECRET;
  const cfg=mercadoPagoOAuthConfig();
  if(!cfg || !secret || secret.length<16) return null;
  try {
    const {data,error}=await paymentDb(cfg).from('vento_mp_sandbox_credential')
      .select('access_cipher,expires_at').eq('collector_id',cfg.collector).gt('expires_at',new Date(Date.now()+5000).toISOString()).maybeSingle();
    if(error || !data) return null;
    const token=openOAuth(data.access_cipher,cfg.key,'access:'+cfg.collector);
    if(!/^TEST-[A-Za-z0-9_-]{12,1024}$/.test(token)) return null;
    return {mode:'sandbox' as const,token,secret,collector:cfg.collector,serviceKey:cfg.serviceKey,origin:cfg.origin,url:cfg.url,maxInstallments:12};
  } catch { return null; }
}

/**
 * Recebimento real (Pix e crédito). Só existe com VENTO_MP_MODE=live, a chave VENTO_MP_LIVE_ENABLED=true e
 * todas as credenciais válidas (ver mercadopago-live-config.ts). Antes de devolver, confere que o Access Token
 * pertence à conta recebedora configurada: token de uma conta e número de outra desliga o recebimento.
 */
let liveVerified: { key: string; ok: boolean; until: number } | null = null;
export async function mercadoPagoLiveSettings() {
  const cfg = liveConfig(process.env, { supabaseUrl: supabaseConfig?.url, siteUrl: SITE_URL });
  if (!cfg) return null;
  const key = cfg.collector + ':' + cfg.token.slice(-8);
  if (!liveVerified || liveVerified.key !== key || liveVerified.until < Date.now()) {
    let ok = false;
    try {
      const me = await mercadoPagoCall({ token: cfg.token }, '/users/me') as { id?: unknown };
      ok = String(me?.id) === cfg.collector;
    } catch { ok = false; }
    liveVerified = { key, ok, until: Date.now() + (ok ? 10 * 60_000 : 30_000) };
  }
  return liveVerified.ok ? { mode: 'live' as const, ...cfg } : null;
}

/** Quais credenciais faltam, só como sim ou não, para o painel do admin. */
export function mercadoPagoLiveReadiness() {
  return liveReadiness(process.env, { supabaseUrl: supabaseConfig?.url, siteUrl: SITE_URL });
}

/** O modo que este servidor usa: recebimento real se configurado, senão o checkout de teste, senão nenhum. */
export async function mercadoPagoActive() {
  return (await mercadoPagoLiveSettings()) ?? (await mercadoPagoSettings());
}
/* eslint-enable no-restricted-syntax */

export type MercadoPagoSandboxSettings=NonNullable<Awaited<ReturnType<typeof mercadoPagoSettings>>>;
export type MercadoPagoLiveSettings=NonNullable<Awaited<ReturnType<typeof mercadoPagoLiveSettings>>>;
export type MercadoPagoSettings=MercadoPagoSandboxSettings|MercadoPagoLiveSettings;
export const paymentDb = (settings:{url:string;serviceKey:string}) => createClient(settings.url,settings.serviceKey,
  {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});

export async function mercadoPagoCall(settings:{token:string},path:string,body?:object) {
  if (body ? path!=='/checkout/preferences' : !/^\/(?:(?:v1\/payments|merchant_orders)\/[1-9]\d{0,18}|users\/me)$/.test(path))
    throw Error('Invalid Mercado Pago endpoint');
  const response=await fetch('https://api.mercadopago.com'+path,{
    method:body?'POST':'GET', body:body?JSON.stringify(body):undefined,
    headers:{Authorization:'Bearer '+settings.token,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},
    redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
  });
  if(!response.ok) throw Error('Mercado Pago request not confirmed');
  return response.json() as Promise<unknown>;
}
