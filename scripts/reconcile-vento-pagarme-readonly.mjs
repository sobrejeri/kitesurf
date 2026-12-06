// Operations only. One existing VentoKite order; no charge, webhook, write or retry.
import { createClient } from '@supabase/supabase-js';
import { CHECKOUT_REFERENCE } from '../src/lib/pagarme-checkout.ts';
import { isVentoPagarmeProject } from '../src/lib/pagarme-project.ts';
import { PAGARME_RECIPIENT_ID, reconcileOneVentoReceivable } from '../src/lib/pagarme-receivable.ts';

const env = process.env;
const mode = env.VENTO_PAGARME_MODE;
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const ref = process.argv[2] ?? '';
const recipient = env.VENTO_PAGARME_RECIPIENT_ID ?? '';
const key = env.PAGARME_SECRET_KEY ?? '';
function emit(result) { console.log(JSON.stringify(result)); }
if ((mode !== 'sandbox' && mode !== 'live') || !CHECKOUT_REFERENCE.test(ref)
  || !isVentoPagarmeProject(mode, url, env.VENTO_PAGARME_SUPABASE_PROJECT_REF)
  || !env.SUPABASE_SERVICE_ROLE_KEY || !PAGARME_RECIPIENT_ID.test(recipient)
  || !(mode === 'sandbox' ? /^sk_test_[A-Za-z0-9]+$/ : /^sk_[A-Za-z0-9]+$/).test(key)) {
  emit({ state: 'configuration_required' });
  process.exitCode = 2;
} else {
  try {
    const db = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await db.from('vento_pagarme_checkouts')
      .select('reference,order_id,charge_id,amount_cents,method,installments')
      .eq('reference', ref).eq('mode', mode).maybeSingle();
    if (error) emit({ state: 'unavailable' });
    else if (!data?.order_id) emit({ state: 'no_bound_order' });
    else emit(await reconcileOneVentoReceivable(data, recipient, async path => {
      const r = await fetch('https://api.pagar.me/core/v5' + path, {
        method: 'GET', redirect: 'error', signal: AbortSignal.timeout(9000),
        headers: { Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64'), Accept: 'application/json' },
      });
      if (!r.ok) throw Error('read unavailable');
      return r.json();
    }));
  } catch {
    emit({ state: 'unavailable' });
  }
}
