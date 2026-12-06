import assert from 'node:assert/strict';
import { test } from 'node:test';
import { preflightVentoSandbox, inspectVentoSandbox } from '../src/lib/pagarme-sandbox-preflight.ts';

const good = {
  VENTO_PAGARME_MODE:'sandbox',VENTO_PAGARME_LIVE_ENABLED:'false',
  VENTO_PAGARME_SUPABASE_PROJECT_REF:'abcdefghij1234567890',
  NEXT_PUBLIC_SUPABASE_URL:'https://abcdefghij1234567890.supabase.co',
  NEXT_PUBLIC_SITE_URL:'https://vento-qa.example.test',
  NEXT_PUBLIC_SUPABASE_ANON_KEY:'not-a-secret-000000000000',
  SUPABASE_SERVICE_ROLE_KEY:'test-role-fixture-00000000000000',
  PAGARME_SECRET_KEY:'sk_test_FixtureOnly',PAGARME_WEBHOOK_TOKEN:'synthetic_test_value_0123456789012345',
  VENTO_PAGARME_RECIPIENT_ID:'re_Fixture',
};
const spies = (database, ok = true) => {
  const calls = [];
  return { calls, database: async () => { calls.push('db'); return database; },
    recipient: async () => { calls.push('recipient_get'); return ok; } };
};
test('missing or mismatched checkout setup never touches Supabase or Pagar.me', async () => {
  for (const env of [{},
    {...good, VENTO_PAGARME_MODE:'live'},
    {...good, VENTO_PAGARME_LIVE_ENABLED:'true'},
    {...good, PAGARME_SECRET_KEY:'sk_liveFixture'},
    {...good, NEXT_PUBLIC_SITE_URL:'https://vento-kitesurf.onrender.com'},
    {...good, NEXT_PUBLIC_SITE_URL:'https://api.turivabrasil.com'},
    {...good, NEXT_PUBLIC_SITE_URL:'https://127.0.0.1'},
    {...good, NEXT_PUBLIC_SUPABASE_URL:'https://qadkqjfmmnxvovyyhqxw.supabase.co',
      VENTO_PAGARME_SUPABASE_PROJECT_REF:'qadkqjfmmnxvovyyhqxw'},
    {...good, SUPABASE_SERVICE_ROLE_KEY:good.NEXT_PUBLIC_SUPABASE_ANON_KEY},
  ]) {
    const io = spies({ gate:false, schema:true });
    const out = await preflightVentoSandbox(env, io);
    assert.equal(out.state, 'configuration_required');
    assert.deepEqual(io.calls, []);
    for(const name of ['PAGARME_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY','PAGARME_WEBHOOK_TOKEN']){
      if(env[name]) assert.ok(!JSON.stringify(out).includes(env[name]));
    }
  }
});
test('schema missing or gate incorrect does not even read the gateway', async () => {
  for (const db of [{gate:true,schema:true},{gate:false,schema:false},{gate:undefined,schema:true}]) {
    const io=spies(db);
    assert.deepEqual(await preflightVentoSandbox(good,io),{state:'database_not_ready'});
    assert.deepEqual(io.calls,['db']);
  }
});
test('sandbox readiness verifies the configured recipient but does not authorize real payment', async () => {
  assert.deepEqual(inspectVentoSandbox(good), {readyForReadOnlyProbe:true,missing:[],invalid:[]});
  let io=spies({gate:false,schema:true});
  assert.deepEqual(await preflightVentoSandbox(good,io),{state:'ready_for_official_sandbox_test'});
  assert.deepEqual(io.calls,['db','recipient_get']);
  io=spies({gate:false,schema:true},false);
  assert.deepEqual(await preflightVentoSandbox(good,io),{state:'recipient_not_verified'});
});
