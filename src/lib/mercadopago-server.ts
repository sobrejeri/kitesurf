import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { supabaseConfig } from './env';
import { MP_ID } from './mercadopago-checkout';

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
    return {token,secret,collector:cfg.collector,serviceKey:cfg.serviceKey,origin:cfg.origin,url:cfg.url};
  } catch { return null; }
}
/* eslint-enable no-restricted-syntax */

export type MercadoPagoSettings=NonNullable<Awaited<ReturnType<typeof mercadoPagoSettings>>>;
export const paymentDb = (settings:{url:string;serviceKey:string}) => createClient(settings.url,settings.serviceKey,
  {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});

export async function mercadoPagoCall(settings:MercadoPagoSettings,path:string,body?:object) {
  if (body ? path!=='/checkout/preferences' : !/^\/(?:v1\/payments|merchant_orders)\/[1-9]\d{0,18}$/.test(path))
    throw Error('Invalid Mercado Pago endpoint');
  const response=await fetch('https://api.mercadopago.com'+path,{
    method:body?'POST':'GET', body:body?JSON.stringify(body):undefined,
    headers:{Authorization:'Bearer '+settings.token,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},
    redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
  });
  if(!response.ok) throw Error('Mercado Pago request not confirmed');
  return response.json() as Promise<unknown>;
}
