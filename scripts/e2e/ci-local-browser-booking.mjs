// CI-only browser actions: the local Next app and the disposable Supabase must both be present.
import {execFileSync} from 'node:child_process';
import {runPriorityScenario,fortalezaLocal} from './cenario-4h.mjs';
import {createWriteEvidence} from './write-evidence.mjs';

const env=process.env;
const required=()=>env.GITHUB_ACTIONS==='true' && env.E2E_CI_BROWSER_BOOKING==='disposable-only' &&
  env.E2E_WRITE==='sim' && env.E2E_CONFIRM_NO_CHARGE==='sim' &&
  env.E2E_BASE_URL==='http://127.0.0.1:3000' && env.E2E_ALLOWED_HOSTS==='127.0.0.1' &&
  env.NEXT_PUBLIC_SUPABASE_URL==='http://127.0.0.1:54321' &&
  env.VENTO_PAGARME_MODE==='off' && env.VENTO_PAGARME_LIVE_ENABLED==='false' && !env.PAGARME_SECRET_KEY &&
  env.E2E_STUDENT_EMAIL==='qa-student@example.com' && env.E2E_INSTRUCTOR_EMAIL==='qa-instructor@example.com' &&
  !env.E2E_RESUME_CHECKPOINT;

function sql(query){
 return execFileSync('docker',['exec','supabase_db_vento-auth-ci','psql','-w','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-Atq','-c',query],
   {encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
}
function requireStep(ok,label){if(!ok)throw Error(label);}
function localSchedule(offset,hour){
 const ymd=fortalezaLocal(Date.now()+offset*86400000).slice(0,10);
 return ymd+'T'+hour+':00';
}
async function main(){
 requireStep(required(),'isolated checkout-off browser fixture required');
 requireStep(sql('select count(*) from bookings where is_test and status=\'completed\';')==='1','API rehearsal fixture must be complete before browser test');
 requireStep(sql('select count(*) from bookings;')==='1','only the API rehearsal fixture may exist before browser test');
 const before=sql('select count(*) from vento_pagarme_checkouts;')+':'+sql('select count(*) from test_payment_attempts;');
 requireStep(before==='0:0','no previously created payments expected');
 const {BASE,WRITE,login,browser,record,shot,results,VIEWPORTS}=await import('./common.mjs');
 const sessions={};
 try {
   for(const profile of ['aluno','instrutor']){
     const result=await login(profile,VIEWPORTS.pc);
     requireStep(!result.error,'real local browser login failed: '+profile);
     sessions[profile]=result;
   }
   await runPriorityScenario({sessions,browser,BASE,WRITE,env:{...env,E2E_M1:localSchedule(8,'10'),E2E_M2:localSchedule(10,'10'),E2E_BEACH:'Preá'},
     record,shot,evidence:createWriteEvidence()});
   for(const id of ['P1','P2','P3'])requireStep(results.find(x=>x.id===id)?.status==='PASS','missing browser proof: '+id);
   requireStep(sql('select count(*) from bookings;')==='2','exactly one browser booking expected');
   requireStep(sql(`select count(*) from bookings b where b.is_test and b.status='confirmed' and b.total_hours=4
     and b.presence_code is not null and (select count(*) from booking_meetings m where m.booking_id=b.id and m.minutes=120)=2;`)==='1',
     'browser booking must be test-only and confirmed with two 120-minute meetings');
   const after=sql('select count(*) from vento_pagarme_checkouts;')+':'+sql('select count(*) from test_payment_attempts;');
   requireStep(after===before,'must not open checkout or create any payment attempt');
   console.log('PASS: real browser request, instructor acceptance, two 2h meetings, no checkout or payment.');
 } finally {
   await Promise.allSettled(Object.values(sessions).map(s=>s.context.close()));
   await browser.close();
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

