export type PagarmeMode = 'sandbox' | 'live';
export const CHECKOUT_REFERENCE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ORDER_ID = /^or_[A-Za-z0-9]{4,80}$/;
const LINK_ID = /^pl_[A-Za-z0-9]{4,80}$/;
const CHARGE_ID = /^ch_[A-Za-z0-9]{4,80}$/;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

export function pagarmeLink(value: unknown) {
  const { id, url } = record(value);
  if (typeof id !== 'string' || !LINK_ID.test(id) || typeof url !== 'string') return null;
  try {
    const target = new URL(url);
    if (target.origin !== 'https://payment-link.pagar.me' || target.username || target.password
      || target.pathname !== '/' + id || target.search || target.hash) return null;
    return { id, url: target.href };
  } catch { return null; }
}

export function checkoutPayload(reference: string, cents: number, expiresAt: string, maxInstallments: number) {
  if (!CHECKOUT_REFERENCE.test(reference) || !Number.isSafeInteger(cents) || cents < 1
    || cents > 2147483647 || !Number.isFinite(Date.parse(expiresAt))
    || !Number.isInteger(maxInstallments) || maxInstallments < 1 || maxInstallments > 12) {
    throw new Error('Invalid checkout quote');
  }
  const installments = Math.min(maxInstallments, Math.max(1, Math.floor(cents / 1000)));
  return {
    type: 'order',
    name: 'VentoKite · Aula de kitesurf',
    order_code: reference,
    expires_at: new Date(expiresAt).toISOString(),
    max_sessions: 1,
    max_paid_sessions: 1,
    payment_settings: {
      accepted_payment_methods: ['credit_card', 'pix'],
      credit_card_settings: {
        operation_type: 'auth_and_capture',
        installments: Array.from({ length: installments }, (_, i) => ({ number: i + 1, total: cents })),
      },
      pix_settings: { expires_in: 60 },
    },
    cart_settings: { items: [{ amount: cents, name: 'Aula de kitesurf', default_quantity: 1 }] },
  };
}

export function webhookOrderId(payload: unknown) {
  const event = record(payload);
  const id = record(event.data).id;
  return event.type === 'order.paid' && typeof id === 'string' && ORDER_ID.test(id) ? id : null;
}

// Use only the authenticated GET /orders response, never fields from a delivery.
export function verifiedPagarmeReceipt(value: unknown, requestedOrder: string) {
  const order = record(value);
  const { id, code, amount } = order;
  if (id !== requestedOrder || !ORDER_ID.test(requestedOrder) || order.status !== 'paid'
    || order.currency !== 'BRL' || typeof code !== 'string' || !CHECKOUT_REFERENCE.test(code)
    || typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 1
    || !Array.isArray(order.charges)) return null;
  const paid = order.charges.map(record).filter(c => c.status === 'paid');
  if (paid.length !== 1) return null;
  const charge = record(paid[0]);
  const { id: chargeId, payment_method: method, paid_at: paidAt } = charge;
  if (typeof chargeId !== 'string' || !CHARGE_ID.test(chargeId) || charge.currency !== 'BRL'
    || charge.amount !== amount || charge.paid_amount !== amount || (method !== 'pix' && method !== 'credit_card')
    || typeof paidAt !== 'string' || !Number.isFinite(Date.parse(paidAt))) return null;
  const installments = method === 'pix' ? 1 : record(charge.last_transaction).installments;
  if (typeof installments !== 'number' || !Number.isInteger(installments) || installments < 1 || installments > 12) return null;
  return { reference: code, amount, method, chargeId, paidAt: new Date(paidAt).toISOString(), installments };
}
