/** Only the disposable GitHub Actions Supabase stack; no external auth/data. */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { totp } from './totp.mjs';

const localUrl = 'http://127.0.0.1:54321';
function requireThat(check, step) { if (!check) throw new Error(step); }

async function main() {
  requireThat(process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_ENV, 'not a disposable CI job');
  const parsed = JSON.parse(execFileSync('supabase', ['status','-o','json'], {encoding:'utf8', stdio:['ignore','pipe','ignore']}));
  requireThat(parsed.API_URL === localUrl && parsed.ANON_KEY && parsed.SERVICE_ROLE_KEY, 'local auth configuration unavailable');
  const clientConfig = {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const provisioner = createClient(localUrl, parsed.SERVICE_ROLE_KEY, clientConfig);
  const env = [
    ['NEXT_PUBLIC_SUPABASE_URL',localUrl], ['NEXT_PUBLIC_SUPABASE_ANON_KEY',parsed.ANON_KEY],
    ['NEXT_PUBLIC_SITE_URL','http://127.0.0.1:3000'],
  ];
  for (const [prefix, role] of [['STUDENT','student'],['INSTRUCTOR','instructor'],['AFFILIATE','partner'],['ADMIN','student']]) {
    const email = 'qa-' + prefix.toLowerCase() + '@example.com';
    const password = 'Qa1!' + randomBytes(24).toString('base64url');
    console.log('::add-mask::' + password);
    const { data, error } = await provisioner.auth.admin.createUser({
      email,password,email_confirm:true,user_metadata:{role,full_name:'Vento QA ' + prefix,kite_level:'first_time'},
    });
    requireThat(!error && /^[0-9a-f-]{36}$/i.test(data.user?.id ?? ''), 'local account seed failed: ' + prefix);
    env.push(['E2E_'+prefix+'_EMAIL',email],['E2E_'+prefix+'_PASSWORD',password]);
    if(prefix !== 'ADMIN') continue;
    const command = "update public.profiles set role='admin' where id='" + data.user.id + "'::uuid returning id;";
    const changed = execFileSync('docker',['exec','supabase_db_vento-auth-ci','psql','-w','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-Atq','-c',command],{encoding:'utf8',stdio:['ignore','pipe','ignore']});
    requireThat(changed.trim()===data.user.id,'local admin profile was not set');
    const session = createClient(localUrl, parsed.ANON_KEY, clientConfig);
    const login = await session.auth.signInWithPassword({email,password});
    requireThat(!login.error && login.data.session, 'admin enrollment login failed');
    const enrolled = await session.auth.mfa.enroll({factorType:'totp',issuer:'VentoKite QA'});
    const secret = enrolled.data?.totp?.secret;
    requireThat(!enrolled.error && /^[A-Z2-7]+=*$/i.test(secret ?? ''), 'TOTP enrollment failed');
    console.log('::add-mask::' + secret);
    const code=totp(secret);
    console.log('::add-mask::' + code);
    const checked=await session.auth.mfa.challengeAndVerify({factorId:enrolled.data.id,code});
    requireThat(!checked.error,'TOTP verification failed');
    await session.auth.signOut({scope:'local'});
    env.push(['E2E_ADMIN_TOTP_SECRET',secret]);
  }
  appendFileSync(process.env.GITHUB_ENV,env.map(([key,val])=>key+'='+val).join('\n')+'\n');
  console.log('Four fictional auth profiles ready; admin MFA enrolled.');
}
main().catch((err)=>{
  console.error('Disposable auth preparation failed.');
  // Only allow fixed, generated step labels to reach public CI logs.
  const allowed = /^(not a disposable CI job|local auth configuration unavailable|local account seed failed: (STUDENT|INSTRUCTOR|AFFILIATE|ADMIN)|local admin profile was not set|admin enrollment login failed|TOTP (enrollment|verification) failed)$/;
  if (allowed.test(err?.message ?? '')) console.error(err.message);
  process.exitCode=1;
});
