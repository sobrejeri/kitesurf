import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isVentoPagarmeProject } from '../src/lib/pagarme-project.ts';
import { reconcileOneVentoReceivable } from '../src/lib/pagarme-receivable.ts';

const sandbox = 'abcdefghij1234567890';
const live = 'qadkqjfmmnxvovyyhqxw';
const turiva = 'poqiioyadddbuxcohwjy';
const host = (x) => `https://${x}.supabase.co`;
test('separa Supabase do checkout: sandbox isolado, live só no VentoKite, nunca Turiva', () => {
  assert.equal(isVentoPagarmeProject('sandbox', host(sandbox), sandbox), true);
  assert.equal(isVentoPagarmeProject('live', host(live), live), true);
  for (const [mode, url, ref] of [
    ['sandbox', host(live), live], ['live', host(sandbox), sandbox],
    ['sandbox', host(turiva), turiva], ['live', host(turiva), turiva],
    ['sandbox', host(sandbox) + '.example.com', sandbox],
    ['sandbox', host(sandbox) + '/api', sandbox],
    ['sandbox', host(sandbox), undefined],
    ['off', host(sandbox), sandbox],
  ]) assert.equal(isVentoPagarmeProject(mode, url, ref), false);
});

const reference = 'a1b2c3d4-0000-4000-a123-000000000001';
const orderId = 'or_Example1';
const chargeId = 'ch_Example1';
const recipient = 're_VentoFixture';
function fixture(method = 'credit_card', amounts = [5001, 5000], statuses = ['paid','waiting_funds']) {
  const amount = 10001;
  const n = method === 'pix' ? 1 : 2;
  const slot = { reference, order_id: orderId, charge_id: chargeId, method, amount_cents: amount, installments: n };
  const order = { id: orderId, code: reference, amount, status: 'paid', currency: 'BRL',
    charges: [{ id: chargeId, status: 'paid', currency: 'BRL', amount, paid_amount: amount, payment_method: method,
      last_transaction: { installments: n }, paid_at: '2026-12-05T11:01:00Z' }] };
  const payables = { data: amounts.map((value, i) => ({ id: i+1, amount: value, status: statuses[i],
    type: 'credit', charge_id: chargeId, recipient_id: recipient })) };
  const calls = [];
  const get = async path => {
    calls.push(path);
    return path.startsWith('/orders/') ? structuredClone(order) : structuredClone(payables);
  };
  return { slot, order, payables, calls, get, run: () => reconcileOneVentoReceivable(slot, recipient, get) };
}
test('2x: checks capture and both credits for the VentoKite recipient, no recipient filtering', async () => {
  const f = fixture();
  assert.deepEqual(await f.run(), { state: 'verified', amount_cents: 10001, installments: 2, provider_balance: 'pending' });
  assert.deepEqual(f.calls, ['/orders/or_Example1', '/payables?charge_id=ch_Example1&size=100']);
});
test('Pix: released at Pagar.me is not a bank transfer', async () => {
  assert.deepEqual(await fixture('pix', [10001], ['paid']).run(),
    { state: 'verified', amount_cents: 10001, installments: 1, provider_balance: 'released' });
});
test('confirmed payment may not yet have created all payables', async () => {
  for (const amounts of [[], [5001]]) assert.deepEqual(await fixture('credit_card', amounts).run(), { state: 'awaiting_receivable' });
});
test('refuse wrong amounts, duplicated entries, reversal, mismatch and other recipients', async () => {
  for (const change of [
    x => x.order.code = 'a1b2c3d4-0000-4000-a123-000000000002',
    x => x.slot.charge_id = 'ch_Other',
    x => x.slot.installments = 1,
    x => x.payables.data[0].amount = 6000,
    x => x.payables.data[0].type = 'refund',
    x => x.payables.data[0].recipient_id = 're_Other',
    x => x.payables.data[0].charge_id = 'ch_Other',
    x => x.payables.data[1].id = x.payables.data[0].id,
    x => x.payables.paging = { next: 'extra-page' },
  ]) {
    const f = fixture(); change(f);
    assert.deepEqual(await f.run(), { state: 'review' });
  }
});
test('provider failures are sanitized and malformed identifiers are rejected before network', async () => {
  const f = fixture();
  const r = await reconcileOneVentoReceivable(f.slot, recipient, async () => { throw Error('no raw gateway payload'); });
  assert.deepEqual(r, { state: 'unavailable' });
  f.slot.order_id = 'or_/unknown';
  assert.deepEqual(await f.run(), { state: 'review' });
  assert.equal(f.calls.length, 0);
});
