import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { checkoutPayload,sandboxLink,signedPaymentId,verifiedReceipt } from '../src/lib/mercadopago-checkout.ts';

const ref='00000000-0000-4000-8000-000000000001';
const pref='12345-test-ref';
const now=Date.now(), end=new Date(now+120000).toISOString();
const preference=checkoutPayload(ref,12345,end,'https://isolated.invalid',now);
assert.equal(preference.items[0].unit_price,123.45);
assert.equal(preference.payment_methods.installments,1);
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
for(const wrong of [{...pix,live_mode:true},{...pix,collector_id:789},{...pix,status:'pending'},
  {...card,installments:2},{...card,transaction_amount_refunded:1},{...card,payment_type_id:'debit_card'}]) {
  assert.equal(verifiedReceipt(wrong,order,id,'456'),null);
}
assert.equal(verifiedReceipt(card,{...order,payments:[]},id,'456'),null);
console.log('Mercado Pago: preferência 1x, link sandbox, assinatura e conciliação validados com fixtures.');
