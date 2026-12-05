import assert from 'node:assert/strict';
import { checkoutPayload, pagarmeLink, verifiedPagarmeReceipt, webhookOrderId } from '../src/lib/pagarme-checkout.ts';

const reference = 'a1b2c3d4-0000-4000-a123-000000000001';
const expiry = '2027-01-01T12:00:00.000Z';
const q = checkoutPayload(reference, 24990, expiry, 3);
assert.equal(q.order_code, reference);
assert.equal(q.type, 'order');
assert.equal(q.expires_at, expiry);
assert.equal(q.max_paid_sessions, 1);
assert.equal(q.max_sessions, 1);
assert.deepEqual(q.payment_settings.accepted_payment_methods, ['credit_card', 'pix']);
assert.deepEqual(q.payment_settings.credit_card_settings.installments,
  [{number:1,total:24990},{number:2,total:24990},{number:3,total:24990}]);
assert.equal(q.payment_settings.pix_settings.expires_in, 60);
assert.equal(q.cart_settings.items[0].amount, 24990);
assert.equal(checkoutPayload(reference, 1500, expiry, 12).payment_settings.credit_card_settings.installments.length, 1);
for (const bad of [0, -1, 1.1, NaN, Infinity, 2147483648]) assert.throws(() => checkoutPayload(reference, bad, expiry, 3));
assert.throws(() => checkoutPayload(reference, 24990, expiry, 13));

const url = 'https://payment-link.pagar.me/pl_Abcdef01';
assert.deepEqual(pagarmeLink({ id:'pl_Abcdef01', url }), { id:'pl_Abcdef01', url });
for (const bad of [url.replace('https:','http:'), url.replace('/pl_', '.example/pl_'), url+'?x=1', url+'#x',
  url.replace('pl_Abcdef01','pl_Other01'), url.replace('https://','https://user:pass@')]) {
  assert.equal(pagarmeLink({id:'pl_Abcdef01', url:bad}), null);
}
const id = 'or_Example1';
const paidAt = '2026-12-05T11:00:01Z';
const charge = { id:'ch_Example1', status:'paid', currency:'BRL', amount:24990, paid_amount:24990,
  paid_at:paidAt, payment_method:'credit_card', last_transaction:{installments:3} };
const order = { id, code:reference, amount:24990, currency:'BRL', status:'paid', charges:[charge] };
assert.equal(webhookOrderId({type:'order.paid',data:{id,code:'ignored',amount:1}}),id);
assert.equal(webhookOrderId({type:'order.payment_failed',data:{id}}),null);
assert.equal(webhookOrderId({type:'order.paid',data:{id:'or_x/../fake'}}),null);
assert.equal(verifiedPagarmeReceipt(order,id)?.installments,3);
assert.equal(verifiedPagarmeReceipt({...order,charges:[{...charge,payment_method:'pix'}]},id)?.installments,1);
assert.equal(verifiedPagarmeReceipt({...order,charges:[{...charge,last_transaction:{installments:1}}]},id)?.installments,1);
for (const bad of [
  {...order, status:'pending'}, {...order, currency:'USD'}, {...order, code:'unknown'},
  {...order, charges:[charge,charge]}, {...order, charges:[{...charge,paid_amount:1}]},
  {...order, charges:[{...charge,currency:'USD'}]}, {...order, charges:[{...charge,payment_method:'boleto'}]},
  {...order, charges:[{...charge,last_transaction:{installments:13}}]},
  {...order, charges:[{...charge,paid_at:'no-date'}]},
]) assert.equal(verifiedPagarmeReceipt(bad,id),null);
assert.equal(verifiedPagarmeReceipt(order,'or_Another'),null);
console.log('PASS: Pagar.me checkout payload, centavos, installments, safe redirect and canonical receipt validation');
