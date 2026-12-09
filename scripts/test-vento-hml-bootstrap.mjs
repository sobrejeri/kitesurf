import assert from 'node:assert/strict';
import { checkStaging } from './check-vento-hml-bootstrap.mjs';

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
