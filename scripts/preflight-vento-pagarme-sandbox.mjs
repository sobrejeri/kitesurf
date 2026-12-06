// Server-only operator entry point. Read the isolated gate/schema and one
// recipient via GET; no test payment, link, database change or secrets in output.
import { createClient } from '@supabase/supabase-js';
import { preflightVentoSandbox } from '../src/lib/pagarme-sandbox-preflight.ts';

const env = process.env;
const result = await preflightVentoSandbox(env, {
  async database() {
    const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const g = await db.from('vento_checkout_gate').select('live_enabled').eq('singleton', true).maybeSingle();
    if (g.error || g.data?.live_enabled !== false) return { gate: g.data?.live_enabled, schema: false };
    const s = await db.from('vento_pagarme_checkouts').select('reference,order_id,amount_cents,mode', { head: true }).limit(1);
    return { gate: false, schema: !s.error };
  },
  async recipient() {
    const id = env.VENTO_PAGARME_RECIPIENT_ID;
    const response = await fetch('https://api.pagar.me/core/v5/recipients/' + encodeURIComponent(id), {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(9000),
      headers: { Authorization: 'Basic ' + Buffer.from(env.PAGARME_SECRET_KEY + ':').toString('base64'), Accept: 'application/json' },
    });
    if (!response.ok) return false;
    const data = await response.json();
    return data?.id === id && data?.status === 'active';
  },
});
console.log(JSON.stringify(result, null, 2));
if (result.state !== 'ready_for_official_sandbox_test') process.exitCode = 2;
