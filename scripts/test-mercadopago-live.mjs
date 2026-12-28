import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { checkoutPayload, liveLink, sandboxLink, verifiedReceipt } from '../src/lib/mercadopago-checkout.ts';
import { liveConfig, liveReadiness } from '../src/lib/mercadopago-live-config.ts';

// Recebimento real pelo Mercado Pago: configuração por credenciais (falha fechada), link, preferência e recibo.
const ctx = { supabaseUrl: 'https://project.supabase.co', siteUrl: 'https://vento.example.com' };
const TOKEN = 'APP_USR-' + 'a1B2c3D4e5F6g7H8i9J0'.repeat(2);
const good = {
  VENTO_MP_MODE: 'live', VENTO_MP_LIVE_ENABLED: 'true', VENTO_MP_ACCESS_TOKEN: TOKEN, VENTO_MP_COLLECTOR_ID: '123456789',
  VENTO_MP_WEBHOOK_SECRET: 'webhook-secret-0123456789', SUPABASE_SERVICE_ROLE_KEY: 'service-key-placeholder',
};

// 1. Com tudo certo liga; com qualquer item faltando ou inválido, desliga (nada é cobrado).
const ok = liveConfig(good, ctx);
assert.ok(ok, 'all credentials present: ready');
assert.equal(ok.maxInstallments, 1, 'default is a vista');
assert.equal(ok.origin, 'https://vento.example.com');
assert.equal(liveReadiness(good, ctx).ready, true);
const without = (key) => ({ ...good, [key]: undefined });
for (const key of ['VENTO_MP_MODE', 'VENTO_MP_LIVE_ENABLED', 'VENTO_MP_ACCESS_TOKEN', 'VENTO_MP_COLLECTOR_ID', 'VENTO_MP_WEBHOOK_SECRET', 'SUPABASE_SERVICE_ROLE_KEY']) {
  assert.equal(liveConfig(without(key), ctx), null, `missing ${key} turns it off`);
  assert.equal(liveReadiness(without(key), ctx).ready, false);
}
assert.equal(liveConfig({ ...good, VENTO_MP_MODE: 'sandbox' }, ctx), null, 'sandbox mode is not live');
assert.equal(liveConfig({ ...good, VENTO_MP_MODE: 'off' }, ctx), null);
assert.equal(liveConfig({ ...good, VENTO_MP_LIVE_ENABLED: 'yes' }, ctx), null, 'the switch is exactly "true"');
assert.equal(liveConfig({ ...good, VENTO_MP_LIVE_ENABLED: 'false' }, ctx), null);
assert.equal(liveConfig({ ...good, VENTO_MP_ACCESS_TOKEN: 'TEST-' + 'a'.repeat(30) }, ctx), null, 'a sandbox token is refused in live');
assert.equal(liveConfig({ ...good, VENTO_MP_ACCESS_TOKEN: 'APP_USR-short' }, ctx), null);
assert.equal(liveConfig({ ...good, VENTO_MP_COLLECTOR_ID: '0123' }, ctx), null);
assert.equal(liveConfig({ ...good, VENTO_MP_COLLECTOR_ID: 'abc' }, ctx), null);
assert.equal(liveConfig({ ...good, VENTO_MP_WEBHOOK_SECRET: 'short' }, ctx), null);
assert.equal(liveConfig({ ...good, VENTO_MP_WEBHOOK_SECRET: 'has space in secret value' }, ctx), null);
assert.equal(liveConfig(good, { ...ctx, siteUrl: 'http://vento.example.com' }), null, 'site must be https');
assert.equal(liveConfig(good, { ...ctx, siteUrl: 'https://localhost:3000' }), null, 'never localhost');
assert.equal(liveConfig(good, { ...ctx, supabaseUrl: undefined }), null);
assert.equal(liveConfig(good, { ...ctx, supabaseUrl: 'http://project.supabase.co' }), null);
assert.equal(liveConfig(good, { ...ctx, siteUrl: 'https://user:pass@vento.example.com' }), null, 'no credentials in the address');

// Parcelas: padrão 1; de 1 a 12; qualquer outro valor desliga.
assert.equal(liveConfig({ ...good, VENTO_MP_LIVE_MAX_INSTALLMENTS: '12' }, ctx).maxInstallments, 12);
assert.equal(liveConfig({ ...good, VENTO_MP_LIVE_MAX_INSTALLMENTS: '6' }, ctx).maxInstallments, 6);
assert.equal(liveConfig({ ...good, VENTO_MP_LIVE_MAX_INSTALLMENTS: '' }, ctx).maxInstallments, 1);
for (const bad of ['0', '13', '1.5', '-1', 'abc', '01']) assert.equal(liveConfig({ ...good, VENTO_MP_LIVE_MAX_INSTALLMENTS: bad }, ctx), null, `installments ${bad}`);

// A prontidão nunca expõe valores de credenciais.
const shown = JSON.stringify(liveReadiness(good, ctx));
for (const secret of [TOKEN, good.VENTO_MP_WEBHOOK_SECRET, good.SUPABASE_SERVICE_ROLE_KEY, good.VENTO_MP_COLLECTOR_ID]) assert.ok(!shown.includes(secret), 'no credential value in the readiness');
assert.ok(liveReadiness({}, ctx).items.every((i) => typeof i.ok === 'boolean' && typeof i.label === 'string' && Object.keys(i).length === 3));

// 2. Link de produção: só o domínio e o caminho oficiais, com o pref_id da própria preferência.
const pref = 'abc-123456-live-pref';
const url = 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=' + pref;
assert.equal(liveLink({ id: pref, init_point: url }).url, url);
assert.equal(liveLink({ id: pref, sandbox_init_point: url }), null, 'only init_point counts in live');
assert.equal(liveLink({ id: pref, init_point: url.replace('www.', 'sandbox.') }), null, 'the sandbox host is not a live link');
assert.equal(liveLink({ id: pref, init_point: 'https://evil.example.com/checkout/v1/redirect?pref_id=' + pref }), null);
assert.equal(liveLink({ id: pref, init_point: url + '&pref_id=other' }), null, 'one pref_id only');
assert.equal(liveLink({ id: pref, init_point: url.replace('pref_id=' + pref, 'pref_id=another-preference') }), null, 'the pref_id is the preference');
assert.equal(liveLink({ id: pref, init_point: url + '#x' }), null);
assert.equal(liveLink({ id: pref, init_point: url.replace('https://', 'https://user:pw@') }), null);
assert.equal(liveLink({ id: 'a', init_point: url }), null);
assert.equal(sandboxLink({ id: pref, sandbox_init_point: url }), null, 'a live link is never a sandbox link');

// 3. Preferência: valor em reais a partir de centavos inteiros, vencimento, parcelas, retorno no próprio site.
const ref = '00000000-0000-4000-8000-000000000009';
const now = Date.now(), end = new Date(now + 9 * 60_000).toISOString();
const origin = 'https://vento.example.com';
const back = origin + '/aluno/reserva/' + ref;
const p = checkoutPayload(ref, 26000, end, origin, now, { maxInstallments: 1, backUrl: back });
assert.equal(p.items[0].unit_price, 260);
assert.equal(p.payment_methods.installments, 1);
assert.equal(p.payment_methods.default_installments, 1);
assert.deepEqual(p.back_urls, { success: back, pending: back, failure: back });
assert.equal(p.auto_return, 'approved');
assert.equal(p.statement_descriptor, 'VENTOKITE');
assert.ok(p.statement_descriptor.length <= 16);
assert.equal(p.expires, true);
const excluded = p.payment_methods.excluded_payment_types.map((t) => t.id);
for (const type of ['ticket', 'atm', 'debit_card', 'prepaid_card', 'account_money', 'digital_currency', 'consumer_credits', 'deferred_debit']) assert.ok(excluded.includes(type), `excludes ${type}`);
assert.ok(!excluded.includes('credit_card') && !excluded.includes('bank_transfer'), 'credit card and Pix stay available');
assert.equal(checkoutPayload(ref, 26000, end, origin, now, { maxInstallments: 12 }).payment_methods.installments, 12);
assert.ok(!('back_urls' in checkoutPayload(ref, 26000, end, origin, now)), 'sandbox payload has no return address');
assert.throws(() => checkoutPayload(ref, 26000, end, origin, now, { maxInstallments: 13 }));
assert.throws(() => checkoutPayload(ref, 26000, end, origin, now, { maxInstallments: 0 }));
assert.throws(() => checkoutPayload(ref, 26000, end, origin, now, { backUrl: 'https://evil.example.com/aluno/reserva/' + ref }), 'return only to the same site');
assert.throws(() => checkoutPayload(ref, 26000, end, origin, now, { backUrl: 'http://vento.example.com/x' }));
assert.throws(() => checkoutPayload(ref, 0, end, origin, now));
assert.throws(() => checkoutPayload(ref, 26000, new Date(now - 1000).toISOString(), origin, now), 'already expired');

// 4. Recibo: produção exige live_mode verdadeiro e respeita o limite de parcelas configurado.
const id = '987654321', collector = '123456789';
const base = { id, collector_id: 123456789, live_mode: true, order: { id: '555' }, external_reference: ref, status: 'approved',
  currency_id: 'BRL', transaction_amount: 260, transaction_amount_refunded: 0, date_approved: end };
const order = { id: '555', external_reference: ref, collector: { id: 123456789 }, preference_id: pref, payments: [{ id }] };
const pix = { ...base, payment_type_id: 'bank_transfer', payment_method_id: 'pix' };
const card = (n) => ({ ...base, payment_type_id: 'credit_card', payment_method_id: 'visa', installments: n });
const live = (max) => ({ live: true, maxInstallments: max });
const r = verifiedReceipt(pix, order, id, collector, live(1));
assert.deepEqual([r.method, r.amount, r.installments, r.reference, r.preferenceId], ['pix', 26000, 1, ref, pref]);
assert.equal(verifiedReceipt(card(1), order, id, collector, live(1)).method, 'credit_card');
assert.equal(verifiedReceipt(card(2), order, id, collector, live(1)), null, '2x above the configured limit');
assert.equal(verifiedReceipt(card(6), order, id, collector, live(6)).installments, 6);
assert.equal(verifiedReceipt(card(7), order, id, collector, live(6)), null);
assert.equal(verifiedReceipt(pix, order, id, collector), null, 'a live payment is refused by the sandbox verifier');
assert.equal(verifiedReceipt({ ...pix, live_mode: false }, order, id, collector, live(1)), null, 'a sandbox payment is refused in live');
assert.ok(verifiedReceipt({ ...pix, live_mode: false }, order, id, collector), 'sandbox verifier still accepts a sandbox payment');
assert.equal(verifiedReceipt({ ...pix, status: 'pending' }, order, id, collector, live(1)), null);
assert.equal(verifiedReceipt({ ...pix, status: 'refunded' }, order, id, collector, live(1)), null);
assert.equal(verifiedReceipt({ ...pix, transaction_amount_refunded: 10 }, order, id, collector, live(1)), null, 'partially refunded');
assert.equal(verifiedReceipt({ ...pix, currency_id: 'USD' }, order, id, collector, live(1)), null);
assert.equal(verifiedReceipt({ ...pix, collector_id: 999 }, order, id, collector, live(1)), null, 'another receiving account');
assert.equal(verifiedReceipt(pix, { ...order, collector: { id: 999 } }, id, collector, live(1)), null);
assert.equal(verifiedReceipt({ ...pix, external_reference: 'x' }, order, id, collector, live(1)), null);
assert.equal(verifiedReceipt(pix, { ...order, external_reference: '00000000-0000-4000-8000-0000000000ff' }, id, collector, live(1)), null, 'order of another reservation');
assert.equal(verifiedReceipt(pix, { ...order, payments: [{ id: '1' }] }, id, collector, live(1)), null, 'payment not in the order');
assert.equal(verifiedReceipt({ ...pix, transaction_amount: 260.005 }, order, id, collector, live(1)), null, 'fractions of a cent');
assert.equal(verifiedReceipt({ ...pix, payment_type_id: 'ticket', payment_method_id: 'bolbradesco' }, order, id, collector, live(1)), null, 'boleto is not accepted');
assert.equal(verifiedReceipt({ ...pix, payment_type_id: 'debit_card', payment_method_id: 'debvisa' }, order, id, collector, live(1)), null, 'debit is not accepted');
assert.equal(verifiedReceipt({ ...pix, installments: 3 }, order, id, collector, live(6)), null, 'Pix is never installments');

// 5. Fiação: modo real só pelos dois lados do servidor, sem chave de serviço no cliente.
const read = (p) => readFileSync(p, 'utf8');
const action = read('src/app/actions/mercadopago.ts');
const webhook = read('src/app/api/mercadopago/webhook/route.ts');
const server = read('src/lib/mercadopago-server.ts');
const page = read('src/app/aluno/(app)/reserva/[id]/page.tsx');
const admin = read('src/app/admin/(app)/recebimentos/page.tsx');
assert.ok(/vento_claim_mercadopago_live_checkout/.test(action) && /vento_settle_mercadopago_live_checkout/.test(webhook), 'live RPCs are wired');
assert.ok(!/p_amount\s*:\s*(?:form|input|viewer)/.test(action) && !/formData|form\.get\('(?:amount|total|price)/.test(action), 'the amount never comes from the browser');
assert.ok(/form\.get\('bookingId'\)/.test(action) && !/form\.get\('(?!bookingId)/.test(action), 'the action reads only the booking id');
assert.ok(/requireRole\(\['student'\]\)/.test(action), 'only a student opens a checkout');
assert.ok(/requireRole\(\['admin'\]/.test(admin), 'the receipts panel is admin only');
assert.ok(/liveCheckout = Boolean\(mercadoPagoLive && !booking\.is_test\)/.test(page), 'the live button needs credentials and a real booking');
assert.ok(/redirect:\s*'error'/.test(server) && /Invalid Mercado Pago endpoint/.test(server), 'API calls keep the endpoint allowlist and refuse redirects');
assert.ok(/users\\\/me/.test(server) && /String\(me\?\.id\) === cfg\.collector/.test(server), 'the token must belong to the configured receiving account');
for (const [name, text] of Object.entries({ action, webhook, page, admin })) assert.ok(!/NEXT_PUBLIC_[A-Z_]*(?:TOKEN|SECRET|SERVICE)/.test(text), `${name}: no secret in public variables`);
assert.ok(!/(?:ACCESS_TOKEN|WEBHOOK_SECRET)/.test(page + admin.replace(/label: '[^']*'/g, '')), 'pages never read credential values');
assert.ok(!/NEXT_PUBLIC_[A-Z_]*(?:MP_|MERCADO)/.test(read('.env.example').split('\n').filter((l) => l.startsWith('NEXT_PUBLIC')).join('\n')), 'no public Mercado Pago variable');
assert.ok(/VENTO_MP_LIVE_ENABLED=false/.test(read('.env.example')) && /VENTO_MP_MODE=off/.test(read('.env.example')), 'off by default');

console.log('PASS: Mercado Pago live receipts (credential-gated config, link, preference, receipt and wiring)');
