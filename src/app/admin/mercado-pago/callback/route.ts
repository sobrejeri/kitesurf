import { type NextRequest,NextResponse } from 'next/server';
import { getViewer } from '@/lib/auth';
import { mercadoPagoOAuthConfig,paymentDb } from '@/lib/mercadopago-server';
import { exchangeMercadoPagoOAuth,isOAuthNonce,MP_OAUTH_COOKIE,MP_OAUTH_PATH,oauthDigest,openOAuth,sealOAuth } from '@/lib/mercadopago-oauth';

export const runtime='nodejs';
export async function GET(request:NextRequest) {
  const cfg=mercadoPagoOAuthConfig();
  if(!cfg || request.nextUrl.origin!==cfg.origin) return new Response(null,{status:404});
  const viewer=await getViewer();
  if(viewer?.role!=='admin' || !viewer.secondFactor) return new Response(null,{status:403});
  const params=request.nextUrl.searchParams;
  const state=params.get('state'), code=params.get('code');
  const binding=request.cookies.get(MP_OAUTH_COOKIE)?.value;
  if(params.getAll('state').length!==1 || params.getAll('code').length>1 ||
    !isOAuthNonce(state) || !isOAuthNonce(binding)) return new Response(null,{status:400});
  const db=paymentDb(cfg), stateHash=oauthDigest(state);
  const reply=(outcome:string)=>{
    const res=NextResponse.redirect(cfg.origin+MP_OAUTH_PATH+'?conexao='+outcome,303);
    res.cookies.set(MP_OAUTH_COOKIE,'',{secure:true,httpOnly:true,sameSite:'lax',path:'/',maxAge:0});
    res.headers.set('Cache-Control','no-store');res.headers.set('Referrer-Policy','no-referrer');
    return res;
  };
  try {
    const {data,error}=await db.from('vento_mp_sandbox_challenges').delete()
      .eq('admin_id',viewer.id).eq('state_hash',stateHash).eq('browser_hash',oauthDigest(binding))
      .gt('expires_at',new Date().toISOString()).select('verifier_cipher').maybeSingle();
    if(error || !data || !code || params.has('error')) return reply('nao-concluida');
    const verifier=openOAuth(data.verifier_cipher,cfg.key,'pkce:'+viewer.id+':'+stateHash);
    const grant=await exchangeMercadoPagoOAuth({
      clientId:cfg.clientId,clientSecret:cfg.clientSecret,collector:cfg.collector,
      callback:cfg.origin+MP_OAUTH_PATH+'/callback',code,verifier,
    });
    const {error:saveError}=await db.from('vento_mp_sandbox_credential').upsert({
      collector_id:cfg.collector,access_cipher:sealOAuth(grant.token,cfg.key,'access:'+cfg.collector),
      expires_at:grant.expiresAt,authorized_by:viewer.id,authorized_at:new Date().toISOString(),
    },{onConflict:'collector_id'});
    return reply(saveError?'nao-concluida':'concluida');
  } catch { return reply('nao-concluida'); }
}
