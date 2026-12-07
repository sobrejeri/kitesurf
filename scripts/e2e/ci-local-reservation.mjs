/** Authenticated API acceptance, only for this disposable Supabase runner. */
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { totp } from './totp.mjs';

const base='http://127.0.0.1:54321';
const env=process.env;
const allowedUUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
class TestFailure extends Error {}
const ensure=(test,step)=>{if(!test)throw new TestFailure(step);};
function take(result,step) {
  if(result.error) {
    const code=/^[a-z0-9_]{2,45}$/i.test(result.error.code??'')?result.error.code:'unknown';
    throw new TestFailure(step+' ('+code+')');
  }
  return result.data;
}
const rpc=async (client,name,args={})=>take(await client.rpc(name,args),name);
const single=async (client,table,cols,key,value)=>take(await client.from(table).select(cols).eq(key,value).single(),'read '+table);
function qUUID(value) {ensure(allowedUUID.test(value??''),'expected exact fixture UUID');return "'"+value+"'::uuid";}
function localSql(statement) {
  try {return execFileSync('docker',['exec','supabase_db_vento-auth-ci','psql','-w','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-Atq','-c',statement],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}
  catch { throw new TestFailure('fixture-only SQL failed'); }
}

async function login(role) {
  const loginEmail='qa-'+role.toLowerCase()+'@example.com';
  ensure(env['E2E_'+role+'_EMAIL']===loginEmail,'fixture account expected');
  const client=createClient(base,env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const data=take(await client.auth.signInWithPassword({email:loginEmail,password:env['E2E_'+role+'_PASSWORD']}),'sign in '+role);
  ensure(data.session && allowedUUID.test(data.user?.id??''),'valid test login expected');
  if(role==='ADMIN'){
    const factors=take(await client.auth.mfa.listFactors(),'read enrolled TOTP');
    ensure(factors.totp.length===1,'one admin factor expected');
    const code=totp(env.E2E_ADMIN_TOTP_SECRET);
    console.log('::add-mask::'+code);
    take(await client.auth.mfa.challengeAndVerify({factorId:factors.totp[0].id,code}),'verify admin TOTP');
  }
  return {client,id:data.user.id};
}
function starts(dayOffset) {
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const stamp=new Date(Date.parse(day+'T13:00:00Z')+dayOffset*86400000);
  return stamp.toISOString();
}

async function main() {
  ensure(env.GITHUB_ACTIONS==='true' && env.NEXT_PUBLIC_SUPABASE_URL===base &&
    env.VENTO_PAGARME_MODE==='off' && env.VENTO_PAGARME_LIVE_ENABLED==='false' &&
    env.E2E_CI_RESERVATION==='disposable-only' && !env.PAGARME_SECRET_KEY,'isolated checkout-off runner required');
  ensure(localSql('select count(*) from public.bookings;')==='0','fresh empty booking table required');
  const student=await login('STUDENT'), instructor=await login('INSTRUCTOR'),
    affiliate=await login('AFFILIATE'),admin=await login('ADMIN');
  const s=student.client,i=instructor.client,a=admin.client,p=affiliate.client;
  const {id:beach}=await single(s,'beaches','id','slug','prea');
  take(await i.from('instructors').update({languages:['Português'],years_experience:4}).eq('id',instructor.id),'set test instructor languages');
  await rpc(i,'set_my_beaches',{p_beach_ids:[beach]});
  await rpc(i,'set_my_tax_id',{p_number:'52998224725'}); // Reuses public isolated fixture from 10_rules.test.sql.
  await rpc(i,'save_my_schedule',{p_days:[0,1,2,3,4,5,6],p_opens_at:'08:00',p_closes_at:'18:00',p_buffer_minutes:0});
  localSql("insert into public.instructor_documents(instructor_id,kind,storage_path,original_name,status) select "
    +qUUID(instructor.id)+",kind,"+qUUID(instructor.id)+"::text||'/'||gen_random_uuid()::text||'.pdf',kind||'.pdf','approved' from (values ('identity'),('certification')) p(kind);");
  await rpc(a,'set_instructor_status',{p_instructor_id:instructor.id,p_status:'approved',p_reason:'QA isolado'});
  console.log('PASS: instructor approved by authenticated admin with MFA.');

  const partnerId=await rpc(p,'register_partner',{p_name:'Pousada QA',p_beach_id:beach});
  await rpc(p,'update_my_partner_profile',{p_name:'Pousada QA',p_beach_id:beach,p_responsible_name:'Equipe QA',
    p_phone:'(88) 99999-0000',p_city:'Jijoca de Jericoacoara',p_address:'Rua QA, 1',p_instagram:''});
  await rpc(p,'set_my_tax_id',{p_number:'11222333000181'}); // Local test fixture only.
  await rpc(a,'set_partner_status',{p_partner_id:partnerId,p_status:'approved',p_reason:'QA isolado'});
  const partner=await single(p,'partners','code','id',partnerId);
  ensure(typeof partner.code==='string' && partner.code.length>0,'affiliate link code required');
  const before=await rpc(p,'partner_summary');

  const first=starts(45), second=starts(47), moved=starts(46);
  const req=await rpc(s,'create_instructor_request_with_preference',{p_beach_id:beach,p_level:'first_time',p_language:'Português',
    p_meetings:[{starts_at:first,hours:2},{starts_at:second,hours:2}],p_partner_code:partner.code,
    p_with_transport:false,p_preferred_instructor_id:null});
  ensure(allowedUUID.test(req??''),'request UUID missing');
  const offer=await single(i,'instructor_offers','id,instructor_id,status','request_id',req);
  ensure(offer.instructor_id===instructor.id && offer.status==='offered','offer not delivered to the expected instructor');
  const book=await rpc(i,'accept_instructor_offer',{p_offer_id:offer.id});
  ensure((await single(s,'instructor_requests','booking_id,status','id',req)).booking_id===book,'request not bound to the reservation');
  const cols='status,total_hours,total_cents,is_test,instructor_id,student_id,partner_id,presence_code';
  const frozen=await single(s,'bookings',cols,'id',book);
  ensure(frozen.status==='awaiting_payment' && frozen.total_hours===4 && frozen.instructor_id===instructor.id &&
    frozen.student_id===student.id && frozen.partner_id===partnerId,'unexpected booking before confirmation');
  await rpc(s,'confirm_validation_lesson',{p_booking_id:book});
  await rpc(s,'confirm_validation_lesson',{p_booking_id:book});
  const reserved=await single(s,'bookings',cols,'id',book);
  ensure(reserved.status==='confirmed' && reserved.is_test===true && /^\d{4}$/.test(reserved.presence_code),'no-charge confirmation not proven');
  console.log('PASS: linked 4h request accepted and test-confirmed without checkout.');

  const meetings=()=>s.from('booking_meetings').select('id,position,minutes,starts_at,status,done_minutes').eq('booking_id',book).order('position');
  const initial=take(await meetings(),'read original meetings');
  ensure(initial.length===2 && initial.every(m=>m.minutes===120),'two 120-minute meetings required');
  const change=await rpc(s,'request_meeting_change',{p_meeting_id:initial[0].id,p_new_start:moved,p_reason:'Reagendamento QA'});
  ensure(allowedUUID.test(change??''),'change request UUID required');
  const beforeMove=take(await meetings(),'read meeting before consent');
  ensure(Date.parse(beforeMove[0].starts_at)===Date.parse(first),'original date changed before consent');
  await rpc(i,'respond_meeting_change',{p_request_id:change,p_accept:true});
  const afterMove=take(await meetings(),'read meeting after consent');
  ensure(Date.parse(afterMove[0].starts_at)===Date.parse(moved)&&Date.parse(afterMove[1].starts_at)===Date.parse(second),'wrong meeting or date after consent');
  console.log('PASS: actual authenticated rescheduling preserves the original until instructor consent.');

  // Simulate dates passing only for the accepted fictional meetings. No
  // booking state, payment, attendance, skills or balance is set by fixture SQL.
  localSql("update public.booking_meetings set starts_at=now()-interval '5 hours'+make_interval(hours=>2*(position-1)) where booking_id="+qUUID(book)+" and id in ("+qUUID(initial[0].id)+","+qUUID(initial[1].id)+");");
  const pin=reserved.presence_code;
  console.log('::add-mask::'+pin);
  const start=id=>rpc(i,'start_ordered_meeting',{p_meeting_id:id,p_presence_code:pin});
  const record=(id,mins,step)=>rpc(i,'record_meeting_with_skills',{p_meeting_id:id,p_done_minutes:mins,p_practiced_steps:[step],p_mastered_steps:[step+1]});
  await start(initial[0].id);await record(initial[0].id,110,1);
  await start(initial[1].id);await record(initial[1].id,115,3);
  ensure(await rpc(s,'booking_balance_minutes',{p_booking_id:book})===15,'wrong remaining minutes after two meetings');
  const progress=take(await s.from('meeting_skill_progress').select('meeting_id').in('meeting_id',initial.map(m=>m.id)),'read student skill progress');
  ensure(progress.length===4,'four skill entries must be visible to the student');

  const makeup=await rpc(s,'request_balance_meeting',{p_booking_id:book,p_starts_at:starts(51),p_minutes:15});
  await rpc(i,'respond_balance_meeting',{p_request_id:makeup,p_accept:true});
  const all=take(await meetings(),'read accepted make-up');
  ensure(all.length===3 && all[2].minutes===15 && all[2].id!==all[0].id && all[2].id!==all[1].id,'make-up not created as a distinct 15-minute meeting');
  localSql("update public.booking_meetings set starts_at=now()-interval '10 minutes' where booking_id="+qUUID(book)+" and id="+qUUID(all[2].id)+";");
  await start(all[2].id);await record(all[2].id,15,5);
  const done=await single(a,'bookings',cols,'id',book);
  ensure(done.status==='completed' && done.total_cents===frozen.total_cents && done.is_test &&
    await rpc(s,'booking_balance_minutes',{p_booking_id:book})===0,'final completion, amount or balance incorrect');
  const after=await rpc(p,'partner_summary');
  ensure(JSON.stringify(before)===JSON.stringify(after),'registered test must not create affiliate earnings');
  ensure(localSql("select (select count(*) from public.vento_pagarme_checkouts where booking_id="+qUUID(book)+")+(select count(*) from public.test_payment_attempts where booking_id="+qUUID(book)+");")==='0','journey must not generate any checkout or payment attempt');
  console.log('PASS: 4h authenticated reservation journey, rescheduling, attendance, 15-minute make-up, no charges or affiliate earnings.');
}
main().catch(err=>{console.error(err instanceof TestFailure?err.message:'Unexpected failure in the disposable reservation test.');process.exitCode=1;});
