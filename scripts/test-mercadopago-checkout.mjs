import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { checkoutPayload,sandboxLink,signedPaymentId,verifiedReceipt } from '../src/lib/mercadopago-checkout.ts';

const ref='00000000-0000-4000-8000-000000000001';
const pref='12345-test-ref';
const now=Date.now(), end=new Date(now+120000).toISOString();
const preference=checkoutPayload(ref,12345,end,'https://isolated.invalid',now);
assert.equal(preference.items[0].unit_price,123.45);
assert.equal(preference.payment_methods.installments,12);
assert.equal(preference.payment_methods.default_installments,1);
assert.match(preference.notification_url,/^https:\/\/isolated.invalid\/api\/mercadopago\/webhook/);
assert.throws(()=>checkoutPayload(ref,12345,end,'https://isolated.invalid',now+120000));
const url='https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id='+pref;
assert.equal(sandboxLink({id:pref,sandbox_init_point:url}).url,url);
assert.equal(sandboxLink({id:pref,init_point:url}),null);
assert.equal(sandboxLink({id:pref,sandbox_init_point:url+'&pref_id=other'}),null);
assert.equal(sandboxLink({id:pref,sandbox_init_point:url.replace('sandbox.','www.')}),null);
const ts='1760300000123', id='1234', key='fixture-key', req='fake-request';
const sig='ts='+ts+',v1='+createHmac('sha256',key).update('id:'+id+';request-id:'+req+';ts:'+ts+';').digest('hex');
const webhook='https://isolated.invalid/?data.id='+id;
assert.equal(signedPaymentId(webhook,sig,req,key),id);
assert.equal(signedPaymentId(webhook+'&data.id=9999',sig,req,key),null);
assert.equal(signedPaymentId(webhook,sig,req,'wrong'),null);
const base={id,collector_id:456,live_mode:false,order:{id:'122'},external_reference:ref,status:'approved',
  currency_id:'BRL',transaction_amount:123.45,transaction_amount_refunded:0,date_approved:end};
const order={id:'122',external_reference:ref,collector:{id:456},preference_id:pref,payments:[{id}]};
const pix={...base,payment_type_id:'bank_transfer',payment_method_id:'pix'};
const card={...base,payment_type_id:'credit_card',payment_method_id:'visa',installments:1};
assert.equal(verifiedReceipt(pix,order,id,'456').method,'pix');
assert.equal(verifiedReceipt(card,order,id,'456').method,'credit_card');
for (const installments of [1,2,6,12]) {
  assert.equal(verifiedReceipt({...card,installments},order,id,'456').installments,installments);
}
assert.equal(verifiedReceipt({...card,transaction_amount:0.29},order,id,'456').amount,29);
for(const wrong of [{...card,payment_method_id:undefined},{...card,payment_method_id:' '},
  {...pix,transaction_amount:123.451},{...pix,installments:2},{...card,installments:0},{...card,installments:2.5},{...card,installments:'2'},{...pix,live_mode:true},{...pix,collector_id:789},{...pix,status:'pending'},
  {...card,installments:13},{...card,transaction_amount_refunded:1},{...card,payment_type_id:'debit_card'}]) {
  assert.equal(verifiedReceipt(wrong,order,id,'456'),null);
}
assert.equal(verifiedReceipt(card,{...order,payments:[]},id,'456'),null);
console.log('Mercado Pago: Pix e crédito 1–12x, link sandbox, assinatura e conciliação validados com fixtures.');

const {beginMercadoPagoOAuth,oauthDigest,sealOAuth,openOAuth,exchangeMercadoPagoOAuth}=await import('../src/lib/mercadopago-oauth.ts');
const callback='https://isolated.invalid/admin/mercado-pago/callback';
const auth=beginMercadoPagoOAuth('10001',callback), target=new URL(auth.url);
assert.equal(target.origin,'https://auth.mercadopago.com');
assert.equal(target.searchParams.get('code_challenge'),oauthDigest(auth.verifier));
assert.equal(oauthDigest(target.searchParams.get('state')),auth.stateHash);
assert.notEqual(auth.bindingHash,auth.stateHash);
const enc=Buffer.alloc(32,17);
const sealed=sealOAuth('TEST-fixture-12345678',enc,'access:456');
assert.equal(openOAuth(sealed,enc,'access:456'),'TEST-fixture-12345678');
assert.throws(()=>openOAuth(sealed,enc,'access:789'));
assert.throws(()=>openOAuth(sealed,Buffer.alloc(32,18),'access:456'));
const args={clientId:'10001',clientSecret:'fixture-secret',collector:'456',callback,code:'TG-abc',verifier:auth.verifier};
const grant={user_id:456,live_mode:false,access_token:'TEST-fixture-12345678',token_type:'bearer',expires_in:3600,scope:'read write'};
const mocked=async (url,options)=>{
  assert.equal(url,'https://api.mercadopago.com/oauth/token');
  assert.equal(options.redirect,'error');
  assert.equal(JSON.parse(options.body).test_token,'true');
  return new Response(JSON.stringify(grant));
};
assert.equal((await exchangeMercadoPagoOAuth(args,mocked,now)).expiresAt,new Date(now+3600000).toISOString());
for(const patch of [{live_mode:true},{user_id:789},{access_token:'APP_USR-fixture1234'},{scope:'read'},{expires_in:0}])
  await assert.rejects(exchangeMercadoPagoOAuth(args,async()=>new Response(JSON.stringify({...grant,...patch}))));
console.log('OAuth: PKCE, criptografia e rejeição de conta ou modo incorretos passaram com fixtures.');

const {readFile}=await import('node:fs/promises');
const source=(path)=>readFile(new URL('../'+path,import.meta.url),'utf8');
const adminSettings=await source('src/app/admin/(app)/configuracoes/page.tsx');
const adminServer=await source('src/lib/mercadopago-server.ts');
assert.match(adminSettings,/await requireRole\(\['admin'\]/);
assert.match(adminSettings,/Boolean\(mercadoPagoOAuthConfig\(\)\)/);
assert.match(adminSettings,/canConnectTestAccount && entry.label/);
assert.match(adminSettings,/Conectar Mercado Pago \(teste\)', href: MP_OAUTH_PATH/);
assert.match(adminServer,/mode!=='off' && mode!=='sandbox'/);
assert.match(adminServer,/dbUrl\.protocol!=='https:'/);
console.log('Admin: atalho de autorização restrito à homologação configurada.');

// Run the actual webhook handler. Provider reads and settlement are isolated.
const {default:compiler}=await import('typescript');
const {runInNewContext}=await import('node:vm');
const handler={};
const route=compiler.transpileModule(await source('src/app/api/mercadopago/webhook/route.ts'),{
  compilerOptions:{module:compiler.ModuleKind.CommonJS,target:compiler.ScriptTarget.ES2022},
}).outputText;
const checkout=await import('../src/lib/mercadopago-checkout.ts');
const settings={mode:'sandbox',secret:key,collector:'456',maxInstallments:12};
const liveSettings={mode:'live',secret:key,collector:'456',maxInstallments:1};
let current=settings;
let enabled=true, payment=pix, merchant=order, settlement={data:'paid'}, providerDown=false;
const reads=[], writes=[];
const gateway={
  mercadoPagoActive:async()=>enabled?current:null,
  mercadoPagoCall:async(_,path)=>{
    reads.push(path);
    if(providerDown)throw Error('offline');
    if(path==='/v1/payments/'+id)return payment;
    if(path==='/merchant_orders/122')return merchant;
    throw Error('Unexpected provider request');
  },
  paymentDb:()=>({rpc:async(name,params)=>{
    writes.push([name,{...params}]);
    return settlement;
  }}),
};
runInNewContext(route,{exports:handler,Response,require(name){
  if(name==='@/lib/mercadopago-server')return gateway;
  if(name==='@/lib/mercadopago-checkout')return checkout;
  throw Error('Unexpected import '+name);
}});
async function deliver(signature=sig) {
  reads.length=writes.length=0;
  const response=await handler.POST(new Request(webhook,{method:'POST',
    headers:{'x-signature':signature,'x-request-id':req}}));
  return response.status;
}
enabled=false;
assert.equal(await deliver(),404);
assert.equal(reads.length+writes.length,0);
enabled=true;
assert.equal(await deliver('invalid'),401);
assert.equal(reads.length+writes.length,0);
for(const patch of [{live_mode:true},{collector_id:789},{status:'pending'},{status:'rejected'}]){
  payment={...pix,...patch};
  assert.equal(await deliver(),204);
  assert.deepEqual(reads,['/v1/payments/'+id]);
  assert.equal(writes.length,0);
}
payment=pix;
merchant={...order,payments:[]};
assert.equal(await deliver(),422);
assert.equal(writes.length,0);
merchant=order;
providerDown=true;
assert.equal(await deliver(),503);
assert.equal(writes.length,0);
providerDown=false;
for(const fixture of [pix,card,{...card,installments:6},{...card,installments:12}]){
  payment=fixture;
  for(let attempt=0;attempt<2;attempt++){
    assert.equal(await deliver(),204);
    assert.deepEqual(reads,['/v1/payments/'+id,'/merchant_orders/122']);
    assert.deepEqual(writes,[['vento_settle_mercadopago_checkout',{
      p_reference:ref,p_mode:'sandbox',p_order:pref,p_charge:id,p_amount:12345,
      p_method:fixture===pix?'pix':'credit_card',p_installments:fixture.installments??1,p_paid_at:end,
    }]]);
  }
}
for(const [data,status] of [['unknown',204],['review',204],['conflict',409]]){
  settlement={data};
  assert.equal(await deliver(),status);
}
settlement={error:{code:'offline'}};
assert.equal(await deliver(),503);
// Recebimento real: mesmo caminho validado, mas só pagamento de produção, limite de parcelas configurado e RPC própria.
current=liveSettings; settlement={data:'paid'};
const livePix={...pix,live_mode:true}, liveCard=(n)=>({...card,live_mode:true,installments:n});
for(const patch of [{live_mode:false},{collector_id:789},{status:'pending'}]){
  payment={...livePix,...patch};
  assert.equal(await deliver(),204);
  assert.deepEqual(reads,['/v1/payments/'+id]);
  assert.equal(writes.length,0,'live ignores a sandbox payment and anything not approved');
}
payment=liveCard(2);
assert.equal(await deliver(),422,'2x above the configured live limit');
assert.equal(writes.length,0);
for(const fixture of [livePix,liveCard(1)]){
  payment=fixture;
  assert.equal(await deliver(),204);
  assert.deepEqual(writes,[['vento_settle_mercadopago_live_checkout',{
    p_reference:ref,p_order:pref,p_charge:id,p_amount:12345,
    p_method:fixture===livePix?'pix':'credit_card',p_installments:fixture.installments??1,p_paid_at:end,
  }]]);
}
for(const [data,status] of [['review',204],['conflict',409]]){
  settlement={data};
  assert.equal(await deliver(),status);
}
current=settings;
console.log('PASS: sandbox and live webhook routing, Pix, credit, repeat delivery, rejection and retries without external calls.');
