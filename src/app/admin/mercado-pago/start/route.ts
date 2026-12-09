import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/auth';
import { mercadoPagoOAuthConfig,paymentDb } from '@/lib/mercadopago-server';
import { beginMercadoPagoOAuth,MP_OAUTH_COOKIE,MP_OAUTH_PATH,MP_OAUTH_TTL,sealOAuth } from '@/lib/mercadopago-oauth';

export const runtime='nodejs';
export async function POST(request:Request) {
  const cfg=mercadoPagoOAuthConfig();
  if(!cfg || request.headers.get('origin')!==cfg.origin) return new Response(null,{status:404});
  const viewer=await getViewer();
  if(viewer?.role!=='admin' || !viewer.secondFactor) return new Response(null,{status:403});
  const start=beginMercadoPagoOAuth(cfg.clientId,cfg.origin+MP_OAUTH_PATH+'/callback');
  const {error}=await paymentDb(cfg).from('vento_mp_sandbox_challenges').upsert({
    admin_id:viewer.id,state_hash:start.stateHash,browser_hash:start.bindingHash,
    verifier_cipher:sealOAuth(start.verifier,cfg.key,'pkce:'+viewer.id+':'+start.stateHash),
    expires_at:new Date(Date.now()+MP_OAUTH_TTL*1000).toISOString(),
  },{onConflict:'admin_id'});
  if(error) return new Response('Não foi possível iniciar a conexão de teste.',{status:503});
  const res=NextResponse.redirect(start.url,303);
  res.cookies.set(MP_OAUTH_COOKIE,start.binding,{secure:true,httpOnly:true,sameSite:'lax',path:'/',maxAge:MP_OAUTH_TTL});
  res.headers.set('Cache-Control','no-store');
  res.headers.set('Referrer-Policy','no-referrer');
  return res;
}
