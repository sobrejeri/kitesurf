import { pathToFileURL } from 'node:url';

const deniedProjects = new Set(['qadkqjfmmnxvovyyhqxw','poqiioyadddbuxcohwjy']);
const deniedSites = new Set(['vento-kitesurf.onrender.com','turivabrasil.com','www.turivabrasil.com','giro-jeri-api.onrender.com']);
const off = ['NEXT_PUBLIC_VENTO_PUSH_SUBSCRIPTIONS_ENABLED','NEXT_PUBLIC_VENTO_BUSINESS_CORE_ENABLED',
  'NEXT_PUBLIC_VENTO_BUSINESS_PAYMENTS_ENABLED','NEXT_PUBLIC_VENTO_BUSINESS_RECEIPTS_ENABLED',
  'NEXT_PUBLIC_VENTO_BUSINESS_PUBLIC_STORE_ENABLED'];

function httpsOrigin(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && u.origin === value && !u.port && !u.username && !u.password ? u : null;
  } catch { return null; }
}

export function checkStaging(env) {
  const errors = [];
  const db = httpsOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  const ref = db?.hostname.match(/^([a-z0-9]{20})\.supabase\.co$/)?.[1];
  if (!ref || deniedProjects.has(ref) || db.origin !== env.VENTO_MP_TEST_SUPABASE_URL) errors.push('banco separado e confirmado');
  const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  if (!/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(anon)) {
    try {
      const pieces = anon.split('.');
      const claims = JSON.parse(Buffer.from(pieces[1] ?? '', 'base64url').toString('utf8'));
      if (pieces.length !== 3 || claims.role !== 'anon' || claims.ref !== ref) throw Error();
    } catch { errors.push('chave pública do banco de homologação'); }
  }
  const site = httpsOrigin(env.NEXT_PUBLIC_SITE_URL);
  if (!site || deniedSites.has(site.hostname) || site.origin !== env.VENTO_MP_TEST_ORIGIN ||
     (env.RENDER_EXTERNAL_URL && env.RENDER_EXTERNAL_URL !== site.origin)) errors.push('origem HTTPS separada e confirmada');
  for (const name of off) if (env[name] !== 'false') errors.push(name + ' deve estar desligado');
  const mode=env.VENTO_MP_MODE, oauth=env.VENTO_MP_OAUTH_ENABLED;
  if (mode !== 'off' || oauth !== 'false') errors.push('configuração inicial sem autorização de conta nem emissão de checkout');
  for (const name of ['VENTO_MP_CLIENT_ID','VENTO_MP_CLIENT_SECRET','VENTO_MP_OAUTH_ENCRYPTION_KEY','VENTO_MP_TEST_COLLECTOR_ID',
    'VENTO_MP_WEBHOOK_SECRET','SUPABASE_SERVICE_ROLE_KEY']) if (env[name]) errors.push(name + ' deve estar ausente na primeira publicação');
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = checkStaging(process.env);
  if (errors.length) {
    console.error('Homologação não iniciada:', errors.join('; '));
    process.exitCode = 1;
  } else console.log('Homologação inicial: banco e origem separados, pagamentos e notificações desligados.');
}
