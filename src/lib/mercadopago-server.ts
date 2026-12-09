import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { supabaseConfig } from './env';
import { MP_ID } from './mercadopago-checkout';

/* eslint-disable no-restricted-syntax -- backend-only checkout configuration */
export function mercadoPagoSettings() {
  if (process.env.VENTO_MP_MODE !== 'sandbox') return null;
  const token=process.env.VENTO_MP_TEST_ACCESS_TOKEN;
  const secret=process.env.VENTO_MP_WEBHOOK_SECRET;
  const collector=process.env.VENTO_MP_TEST_COLLECTOR_ID;
  const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const isolatedDatabase=process.env.VENTO_MP_TEST_SUPABASE_URL;
  const origin=process.env.VENTO_MP_TEST_ORIGIN;
  if (!token || !/^TEST-[A-Za-z0-9_-]{12,1024}$/.test(token) || !secret || secret.length<16
    || !collector || !MP_ID.test(collector) || !serviceKey || !supabaseConfig
    || !isolatedDatabase || isolatedDatabase !== supabaseConfig.url
    || isolatedDatabase.includes('qadkqjfmmnxvovyyhqxw') || !origin) return null;
  try { const u=new URL(origin);
    if (u.protocol!=='https:' || u.origin!==origin || u.hostname==='vento-kitesurf.onrender.com') return null;
  } catch {return null;}
  return {token,secret,collector,serviceKey,origin,url:isolatedDatabase};
}
/* eslint-enable no-restricted-syntax */

export type MercadoPagoSettings=NonNullable<ReturnType<typeof mercadoPagoSettings>>;
export const paymentDb = (settings:MercadoPagoSettings) => createClient(settings.url,settings.serviceKey,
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
