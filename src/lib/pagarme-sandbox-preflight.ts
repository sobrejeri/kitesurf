import { isVentoPagarmeProject } from './pagarme-project.ts';
import { PAGARME_RECIPIENT_ID } from './pagarme-receivable.ts';

type Env = Readonly<Record<string,string|undefined>>;
const unsafeHosts = new Set(['vento-kitesurf.onrender.com','www.turivabrasil.com','turivabrasil.com','localhost']);
function isolatedCallbackOrigin(raw: string | undefined) {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash
      && u.pathname === '/' && !u.port && !unsafeHosts.has(u.hostname)
      && !u.hostname.endsWith('.turivabrasil.com') && /[a-z]/i.test(u.hostname) && u.hostname.includes('.');
  } catch {
    return false;
  }
}

export function inspectVentoSandbox(env: Env) {
  const missing: string[] = [];
  const invalid: string[] = [];
  const add = (name: string, ok: (v: string) => boolean) => {
    const v = env[name];
    if (!v) missing.push(name);
    else if (!ok(v)) invalid.push(name);
  };
  add('VENTO_PAGARME_MODE', x => x === 'sandbox');
  if (env.VENTO_PAGARME_LIVE_ENABLED !== 'false') invalid.push('VENTO_PAGARME_LIVE_ENABLED');
  add('NEXT_PUBLIC_SUPABASE_URL', x => isVentoPagarmeProject('sandbox', x, env.VENTO_PAGARME_SUPABASE_PROJECT_REF));
  add('VENTO_PAGARME_SUPABASE_PROJECT_REF', x => /^[a-z0-9]{20}$/.test(x));
  add('NEXT_PUBLIC_SITE_URL', isolatedCallbackOrigin);
  add('NEXT_PUBLIC_SUPABASE_ANON_KEY', x => x.length >= 24);
  add('SUPABASE_SERVICE_ROLE_KEY', x => x.length >= 24 && x !== env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  add('PAGARME_SECRET_KEY', x => /^sk_test_[A-Za-z0-9]+$/.test(x));
  add('PAGARME_WEBHOOK_TOKEN', x => /^[A-Za-z0-9_-]{32,128}$/.test(x));
  add('VENTO_PAGARME_RECIPIENT_ID', x => PAGARME_RECIPIENT_ID.test(x));
  if (env.VENTO_PAGARME_MAX_INSTALLMENTS && !/^(?:[1-9]|1[0-2])$/.test(env.VENTO_PAGARME_MAX_INSTALLMENTS))
    invalid.push('VENTO_PAGARME_MAX_INSTALLMENTS');
  return { readyForReadOnlyProbe: missing.length === 0 && invalid.length === 0, missing, invalid };
}

export async function preflightVentoSandbox(
  env: Env,
  read: { database: () => Promise<{ gate: boolean; schema: boolean }>; recipient: () => Promise<boolean> },
) {
  const checks = inspectVentoSandbox(env);
  if (!checks.readyForReadOnlyProbe) return { state: 'configuration_required', ...checks };
  try {
    const db = await read.database();
    if (db.gate !== false || !db.schema) return { state: 'database_not_ready' };
    return { state: await read.recipient() ? 'ready_for_official_sandbox_test' : 'recipient_not_verified' };
  } catch {
    return { state: 'read_only_check_unavailable' };
  }
}
