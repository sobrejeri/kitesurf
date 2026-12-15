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

function legacyRole(key, role, ref) {
  try {
    const parts = key?.split('.') ?? [];
    const claims = JSON.parse(Buffer.from(parts[1] ?? '', 'base64url').toString('utf8'));
    return parts.length === 3 && claims.role === role && claims.ref === ref;
  } catch { return false; }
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
  const phase=env.VENTO_HML_PHASE ?? 'bootstrap';
  if (env.VENTO_MP_MODE !== 'off') errors.push('emissão de checkout deve estar desligada');
  if (env.VENTO_MP_WEBHOOK_SECRET) errors.push('notificação de pagamento deve estar desligada');
  const keys=['VENTO_MP_CLIENT_ID','VENTO_MP_CLIENT_SECRET','VENTO_MP_OAUTH_ENCRYPTION_KEY','VENTO_MP_TEST_COLLECTOR_ID','SUPABASE_SERVICE_ROLE_KEY'];
  if (phase === 'bootstrap') {
    if (env.VENTO_MP_OAUTH_ENABLED !== 'false') errors.push('autorização da conta deve estar desligada');
    for (const name of keys) if (env[name]) errors.push(name + ' deve estar ausente na primeira publicação');
  } else if (phase === 'authorize') {
    if (env.VENTO_MP_OAUTH_ENABLED !== 'true') errors.push('autorização de teste deve estar ligada nesta etapa');
    if (!/^[1-9][0-9]{0,18}$/.test(env.VENTO_MP_CLIENT_ID ?? '')) errors.push('identificador da aplicação de teste');
    if (!/^[1-9][0-9]{0,18}$/.test(env.VENTO_MP_TEST_COLLECTOR_ID ?? '')) errors.push('identificador do recebedor de teste');
    if (!/^[A-Za-z0-9_-]{12,256}$/.test(env.VENTO_MP_CLIENT_SECRET ?? '')) errors.push('segredo da aplicação de teste');
    if (!/^[a-fA-F0-9]{64}$/.test(env.VENTO_MP_OAUTH_ENCRYPTION_KEY ?? '')) errors.push('chave de criptografia de teste');
    const backend = env.SUPABASE_SERVICE_ROLE_KEY ?? '';
    if (!/^sb_secret_[A-Za-z0-9_-]{16,}$/.test(backend) && !legacyRole(backend,'service_role',ref))
      errors.push('chave de servidor do projeto de teste');
  } else errors.push('fase de homologação desconhecida');
  return errors;
}

// Verify opaque keys against the expected project and test-table schema, without reading any row.
export async function verifyStagingDatabase(env, fetcher=fetch) {
  if (checkStaging(env).length) return false;
  const root=env.VENTO_MP_TEST_SUPABASE_URL;
  const backend=env.SUPABASE_SERVICE_ROLE_KEY, publicKey=env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const route=root+'/rest/v1/vento_mp_sandbox_credential?select=collector_id&limit=0';
  const headers=key=>({apikey:key,...(key.startsWith('sb_')?{}:{Authorization:'Bearer '+key})});
  try {
    const auth=await fetcher(root+'/auth/v1/health',{headers:headers(publicKey),redirect:'error',signal:AbortSignal.timeout(7000)});
    if (!auth.ok) return false;
    if (env.VENTO_HML_PHASE !== 'authorize') return true;
    const [db,publicRead]=await Promise.all([
      fetcher(route,{method:'HEAD',headers:headers(backend),redirect:'error',signal:AbortSignal.timeout(7000)}),
      fetcher(route,{method:'HEAD',headers:headers(publicKey),redirect:'error',signal:AbortSignal.timeout(7000)}),
    ]);
    return db.ok && [401,403,404].includes(publicRead.status);
  } catch { return false; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = checkStaging(process.env);
  if (!errors.length && process.argv.includes('--verify-db') && !await verifyStagingDatabase(process.env))
    errors.push('banco de teste, migrações ou isolamento não confirmados');
  if (errors.length) {
    console.error('Homologação não iniciada:', errors.join('; '));
    process.exitCode = 1;
  } else console.log('Homologação: alvo isolado; checkout e notificações desligados.');
}
