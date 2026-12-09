import { createCipheriv,createDecipheriv,createHash,randomBytes } from 'node:crypto';

const opaque = (v:unknown): v is string => typeof v==='string' && /^[A-Za-z0-9_-]{1,1024}$/.test(v);
const hash=(v:string)=>createHash('sha256').update(v).digest('base64url');
export const MP_OAUTH_COOKIE='__Host-vento-mp-oauth';
export const MP_OAUTH_PATH='/admin/mercado-pago';
export const MP_OAUTH_TTL=300;
export const oauthDigest=hash;
export const isOAuthNonce=(v:unknown):v is string=>typeof v==='string' && /^[A-Za-z0-9_-]{43}$/.test(v);

export function beginMercadoPagoOAuth(clientId:string, callback:string) {
  const state=randomBytes(32).toString('base64url');
  const binding=randomBytes(32).toString('base64url');
  const verifier=randomBytes(32).toString('base64url');
  const url=new URL('https://auth.mercadopago.com/authorization');
  url.search=new URLSearchParams({client_id:clientId,platform_id:'mp',response_type:'code',
    redirect_uri:callback,state,code_challenge_method:'S256',code_challenge:hash(verifier)}).toString();
  return {url:url.href,stateHash:hash(state),binding,bindingHash:hash(binding),verifier};
}

const aad=(purpose:string)=>Buffer.from('vento/v1/mercadopago/oauth/sandbox/'+purpose);
export function sealOAuth(value:string,key:Buffer,purpose:string) {
  const iv=randomBytes(12);
  const c=createCipheriv('aes-256-gcm',key,iv);
  c.setAAD(aad(purpose));
  const body=Buffer.concat([c.update(value,'utf8'),c.final()]);
  return Buffer.concat([iv,c.getAuthTag(),body]).toString('base64url');
}
export function openOAuth(sealed:string,key:Buffer,purpose:string) {
  if (!opaque(sealed) && !/^[A-Za-z0-9_-]{1,2000}$/.test(sealed)) throw Error('Invalid encrypted value');
  const data=Buffer.from(sealed,'base64url');
  if(data.length<=28) throw Error('Invalid encrypted value');
  const d=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
  d.setAAD(aad(purpose));
  d.setAuthTag(data.subarray(12,28));
  return Buffer.concat([d.update(data.subarray(28)),d.final()]).toString('utf8');
}

export async function exchangeMercadoPagoOAuth(args:{clientId:string;clientSecret:string;callback:string;collector:string;
  code:string;verifier:string}, fetcher:typeof fetch=fetch, now=Date.now()) {
  if(!opaque(args.code) || !isOAuthNonce(args.verifier)) throw Error('Invalid authorization code');
  const response=await fetcher('https://api.mercadopago.com/oauth/token',{
    method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
    headers:{Accept:'application/json','Content-Type':'application/json'},
    body:JSON.stringify({client_id:args.clientId,client_secret:args.clientSecret,redirect_uri:args.callback,
      grant_type:'authorization_code',code:args.code,code_verifier:args.verifier,test_token:'true'}),
  });
  if(!response.ok) throw Error('OAuth rejected');
  const g=await response.json() as { user_id?:unknown; live_mode?:unknown; token_type?:unknown; access_token?:unknown; expires_in?:unknown; scope?:unknown };
  const scopes=typeof g.scope==='string' ? g.scope.split(/\s+/) : [];
  if(String(g.user_id)!==args.collector || g.live_mode!==false || g.token_type!=='bearer' ||
    typeof g.access_token!=='string' || !/^TEST-[A-Za-z0-9_-]{12,1024}$/.test(g.access_token) ||
    typeof g.expires_in!=='number' || !Number.isSafeInteger(g.expires_in) || g.expires_in<60 || g.expires_in>31_536_000 ||
    !scopes.includes('read') || !scopes.includes('write')) throw Error('Expected only the designated test merchant');
  return {token:g.access_token,expiresAt:new Date(now+g.expires_in*1000).toISOString()};
}
