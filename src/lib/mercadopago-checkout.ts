import { createHmac, timingSafeEqual } from 'node:crypto';

export const SANDBOX_MAX_INSTALLMENTS = 12;
export const CHECKOUT_REFERENCE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MP_ID = /^[1-9][0-9]{0,18}$/;
export const MP_PREF = /^[A-Za-z0-9_-]{8,100}$/;
const record = (v:unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string,unknown>;
const cents = (v:unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0
  && Math.round(v * 100) / 100 === v ? Math.round(v * 100) : null;

export function sandboxLink(value: unknown) {
  const {id, sandbox_init_point: url} = record(value);
  if (typeof id !== 'string' || !MP_PREF.test(id) || typeof url !== 'string') return null;
  try {
    const target = new URL(url);
    if (target.origin !== 'https://sandbox.mercadopago.com.br' || target.username || target.password
      || target.pathname !== '/checkout/v1/redirect' || target.hash
      || target.searchParams.getAll('pref_id').length !== 1 || target.searchParams.get('pref_id') !== id) return null;
    return {id,url:target.href};
  } catch { return null; }
}

/** Link do Checkout Pro de PRODUÇÃO: só o domínio e o caminho oficiais, com o pref_id da própria preferência. */
export function liveLink(value: unknown) {
  const {id, init_point: url} = record(value);
  if (typeof id !== 'string' || !MP_PREF.test(id) || typeof url !== 'string') return null;
  try {
    const target = new URL(url);
    if (target.origin !== 'https://www.mercadopago.com.br' || target.username || target.password
      || target.pathname !== '/checkout/v1/redirect' || target.hash
      || target.searchParams.getAll('pref_id').length !== 1 || target.searchParams.get('pref_id') !== id) return null;
    return {id,url:target.href};
  } catch { return null; }
}

export interface PayloadOptions {
  /** Parcelas máximas no crédito (1 a 12). */
  maxInstallments?: number;
  /** Volta do comprador após pagar: página da própria reserva, no mesmo site. */
  backUrl?: string;
}

export function checkoutPayload(reference: string, amount: number, expires: string, origin: string, now = Date.now(), options: PayloadOptions = {}) {
  const max = options.maxInstallments ?? SANDBOX_MAX_INSTALLMENTS;
  if (!Number.isInteger(max) || max < 1 || max > SANDBOX_MAX_INSTALLMENTS) throw Error('Invalid installments');
  let back: string | null = null;
  if (options.backUrl !== undefined) {
    const u = new URL(options.backUrl);
    if (u.protocol !== 'https:' || u.origin !== origin || u.username || u.password || u.hash) throw Error('Invalid return address');
    back = u.href;
  }
  const end = Date.parse(expires);
  if (!CHECKOUT_REFERENCE.test(reference) || !Number.isSafeInteger(amount) || amount < 1
    || amount > 2147483647 || !Number.isFinite(end) || end <= now) throw Error('Invalid payment snapshot');
  return {
    external_reference: reference,
    expires: true, expiration_date_from:new Date(now).toISOString(),expiration_date_to:new Date(end).toISOString(),
    notification_url:origin + '/api/mercadopago/webhook?source_news=webhooks',
    items:[{id:reference,title:'VentoKite · Aula de kitesurf',currency_id:'BRL',quantity:1,unit_price:amount/100}],
    ...(back ? {back_urls:{success:back,pending:back,failure:back},auto_return:'approved',statement_descriptor:'VENTOKITE'} : {}),
    payment_methods:{
      installments:max, default_installments:1,
      excluded_payment_types:['ticket','atm','debit_card','prepaid_card','account_money','digital_currency','consumer_credits','deferred_debit'].map(id=>({id})),
    },
  };
}

export function signedPaymentId(raw: string, signature: string | null, requestId: string | null, secret: string) {
  const params = new URL(raw).searchParams;
  const ids = params.getAll('data.id');
  const id = ids[0];
  if (ids.length !== 1 || !id || !MP_ID.test(id) || !requestId || !/^[A-Za-z0-9_-]{1,150}$/.test(requestId) || !signature) return null;
  const m = /^ts=(\d{10,13}),\s*v1=([a-f0-9]{64})$/i.exec(signature.trim());
  if (!m?.[1] || !m[2]) return null;
  const expected = createHmac('sha256', secret).update('id:'+id+';request-id:'+requestId+';ts:'+m[1]+';').digest();
  return timingSafeEqual(expected,Buffer.from(m[2],'hex')) ? id : null;
}

export interface ReceiptOptions {
  /** true: pagamento de produção (live_mode verdadeiro). Padrão: sandbox (live_mode falso). */
  live?: boolean;
  /** Parcelas máximas aceitas no crédito. */
  maxInstallments?: number;
}

export function verifiedReceipt(value: unknown, orderValue: unknown, paymentId:string, collector:string, options: ReceiptOptions = {}) {
  const live = options.live === true, maxInstallments = options.maxInstallments ?? SANDBOX_MAX_INSTALLMENTS;
  const p = record(value), order = record(orderValue), parent = record(p.order);
  const reference = p.external_reference;
  const installments = p.installments ?? (p.payment_method_id === 'pix' ? 1 : null);
  if (typeof installments !== 'number' || !Number.isInteger(installments) || installments < 1 || installments > maxInstallments) return null;
  const method=p.payment_method_id==='pix' && p.payment_type_id==='bank_transfer' && installments===1 ? 'pix'
    : p.payment_type_id==='credit_card' && typeof p.payment_method_id==='string' && p.payment_method_id.trim()!=='' && p.payment_method_id!=='pix' ? 'credit_card' : null;
  const amount=cents(p.transaction_amount);
  const paidAt=typeof p.date_approved==='string' ? Date.parse(p.date_approved) : NaN;
  if (p.live_mode !== live || p.status !== 'approved' || String(p.id) !== paymentId || !MP_ID.test(paymentId)
    || String(p.collector_id) !== collector || String(record(order.collector).id) !== collector
    || p.currency_id !== 'BRL' || typeof reference !== 'string' || !CHECKOUT_REFERENCE.test(reference)
    || order.external_reference !== reference || !MP_ID.test(String(order.id)) || String(parent.id)!==String(order.id)
    || typeof order.preference_id !== 'string' || !MP_PREF.test(order.preference_id)
    || !Array.isArray(order.payments) || !order.payments.map(record).some(row=>String(row.id)===paymentId)
    || !method || !amount || amount > 2147483647 || p.transaction_amount_refunded !== 0 || !Number.isFinite(paidAt)) return null;
  return {reference, amount, method, paidAt:new Date(paidAt).toISOString(), installments, paymentId, preferenceId:order.preference_id};
}
