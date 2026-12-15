import assert from 'node:assert/strict';
import { checkStaging, verifyStagingDatabase } from './check-vento-hml-bootstrap.mjs';

const db='https://abcdefghijklmnopqrst.supabase.co', site='https://vento-kite-v1-homolog.onrender.com';
const good={NEXT_PUBLIC_SUPABASE_URL:db,VENTO_MP_TEST_SUPABASE_URL:db,NEXT_PUBLIC_SITE_URL:site,VENTO_MP_TEST_ORIGIN:site,
  NEXT_PUBLIC_SUPABASE_ANON_KEY:'sb_publishable_fixture_not_a_real_key',RENDER_EXTERNAL_URL:site,
  VENTO_MP_MODE:'off',VENTO_MP_OAUTH_ENABLED:'false'};
for(const k of ['PUSH_SUBSCRIPTIONS','BUSINESS_CORE','BUSINESS_PAYMENTS','BUSINESS_RECEIPTS','BUSINESS_PUBLIC_STORE'])
  good['NEXT_PUBLIC_VENTO_'+k+'_ENABLED']='false';
assert.deepEqual(checkStaging(good),[]);
const prodDb='https://qadkqjfmmnxvovyyhqxw.supabase.co', prodSite='https://vento-kitesurf.onrender.com';
const inheritedProd={...good,NEXT_PUBLIC_SUPABASE_URL:prodDb,VENTO_MP_TEST_SUPABASE_URL:prodDb};
const prodOrigin={...good,NEXT_PUBLIC_SITE_URL:prodSite,VENTO_MP_TEST_ORIGIN:prodSite,RENDER_EXTERNAL_URL:prodSite};
const jwt=payload=>['fixture',Buffer.from(JSON.stringify(payload)).toString('base64url'),'fixture'].join('.');
assert.deepEqual(checkStaging({...good,NEXT_PUBLIC_SUPABASE_ANON_KEY:jwt({role:'anon',ref:'abcdefghijklmnopqrst'})}),[]);
for(const fixture of [inheritedProd,prodOrigin,{...good,RENDER_EXTERNAL_URL:'https://outro.onrender.com'},
  {...good,NEXT_PUBLIC_SUPABASE_ANON_KEY:jwt({role:'service_role',ref:'abcdefghijklmnopqrst'})},
  {...good,VENTO_MP_MODE:'sandbox'},{...good,VENTO_MP_MODE:'live'},{...good,VENTO_MP_OAUTH_ENABLED:'true'},
  {...good,VENTO_MP_CLIENT_SECRET:'fixture-secret'},{...good,SUPABASE_SERVICE_ROLE_KEY:'fixture-service-role'},
  {...good,NEXT_PUBLIC_VENTO_PUSH_SUBSCRIPTIONS_ENABLED:'true'}]) assert.ok(checkStaging(fixture).length);
console.log('VentoKite: homologação inicial aceita ambiente isolado e rejeita produção e credenciais herdadas.');

const ready={...good,VENTO_HML_PHASE:'authorize',VENTO_MP_OAUTH_ENABLED:'true',VENTO_MP_CLIENT_ID:'10001',
  VENTO_MP_TEST_COLLECTOR_ID:'10002',VENTO_MP_CLIENT_SECRET:'only_a_test_fixture_secret',
  VENTO_MP_OAUTH_ENCRYPTION_KEY:'ab'.repeat(32),SUPABASE_SERVICE_ROLE_KEY:'sb_secret_only_a_test_fixture_key'};
assert.deepEqual(checkStaging(ready),[]);
for(const fixture of [{...ready,VENTO_MP_WEBHOOK_SECRET:'fixture_webhook'},{...ready,VENTO_MP_MODE:'sandbox'},
  {...ready,SUPABASE_SERVICE_ROLE_KEY:jwt({role:'service_role',ref:'qadkqjfmmnxvovyyhqxw'})}])
  assert.ok(checkStaging(fixture).length);
const fake=async (url,opts)=>{
  assert.equal(new URL(url).origin,db);
  assert.equal(opts.redirect,'error');
  if(url.endsWith('/auth/v1/health')) {assert.equal(opts.headers.apikey,ready.NEXT_PUBLIC_SUPABASE_ANON_KEY);return {ok:true};}
  assert.equal(opts.method,'HEAD');
  assert.match(url,/limit=0$/);
  assert.equal(opts.headers.Authorization,undefined);
  return opts.headers.apikey===ready.SUPABASE_SERVICE_ROLE_KEY ? {ok:true,status:200} : {ok:false,status:403};
};
assert.equal(await verifyStagingDatabase(ready,fake),true);
assert.equal(await verifyStagingDatabase(ready,async ()=>({ok:true,status:200})),false);
let publicChecks=0;
assert.equal(await verifyStagingDatabase(good,async (url,opts)=>{
  publicChecks++;
  assert.equal(url,db+'/auth/v1/health');
  assert.equal(opts.headers.apikey,good.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  assert.equal(opts.headers.Authorization,undefined);
  assert.equal(opts.redirect,'error');
  return {ok:true,status:200};
}),true);
assert.equal(publicChecks,1);
assert.equal(await verifyStagingDatabase(good,async ()=>({ok:false,status:401})),false);
assert.equal(await verifyStagingDatabase(good,async ()=>{throw Error('rede indisponível');}),false);
assert.equal(await verifyStagingDatabase(inheritedProd,async ()=>{publicChecks++;return {ok:true};}),false);
assert.equal(publicChecks,1,'configuração de produção não faz requisição');
console.log('VentoKite: autorização de teste isolada não habilita checkout; a tabela permanece inacessível à chave pública.');
