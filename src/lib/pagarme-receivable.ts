import { CHECKOUT_REFERENCE, ORDER_ID, verifiedPagarmeReceipt } from './pagarme-checkout.ts';

export const PAGARME_RECIPIENT_ID = /^re_[A-Za-z0-9]{4,80}$/;

type Slot = {
  reference: string; order_id: string; charge_id: string;
  amount_cents: number; installments: number; method: string;
};
type JsonObject = Record<string, unknown>;
const obj = (x: unknown): JsonObject => x !== null && typeof x === 'object' && !Array.isArray(x) ? x as JsonObject : {};

export async function reconcileOneVentoReceivable(
  slot: Slot,
  recipient: string,
  get: (path: string) => Promise<unknown>,
) {
  if (!ORDER_ID.test(slot.order_id) || !PAGARME_RECIPIENT_ID.test(recipient)
    || !CHECKOUT_REFERENCE.test(slot.reference) || !Number.isSafeInteger(slot.amount_cents)
    || slot.amount_cents < 1) return { state: 'review' } as const;
  try {
    const payment = verifiedPagarmeReceipt(await get(`/orders/${slot.order_id}`), slot.order_id);
    if (!payment || slot.reference !== payment.reference || slot.charge_id !== payment.chargeId
      || slot.amount_cents !== payment.amount || slot.method !== payment.method
      || slot.installments !== payment.installments) return { state: 'review' } as const;

    const page = obj(await get('/payables?' + new URLSearchParams({ charge_id: payment.chargeId, size: '100' })));
    if (!Array.isArray(page.data)) return { state: 'unavailable' } as const;
    if (page.data.length === 0) return { state: 'awaiting_receivable' } as const;
    const paging = obj(page.paging);
    if (paging.next || paging.next_cursor || paging.forward_cursor || page.data.length > payment.installments)
      return { state: 'review' } as const;

    const seen = new Set<string>();
    let cents = 0, available = 0;
    for (const raw of page.data) {
      const x = obj(raw);
      const id = (typeof x.id === 'number' && Number.isSafeInteger(x.id)) || typeof x.id === 'string' ? String(x.id) : '';
      if (!id || seen.has(id) || x.type !== 'credit' || x.charge_id !== payment.chargeId
        || x.recipient_id !== recipient || typeof x.amount !== 'number' || !Number.isSafeInteger(x.amount)
        || x.amount <= 0 || !['waiting_funds','prepaid','paid'].includes(String(x.status))) return { state: 'review' } as const;
      seen.add(id);
      cents += x.amount;
      if (x.status === 'paid') available++;
    }
    if (cents > payment.amount) return { state: 'review' } as const;
    if (seen.size < payment.installments) return { state: 'awaiting_receivable' } as const;
    if (cents !== payment.amount) return { state: 'review' } as const;
    return {
      state: 'verified', amount_cents: cents, installments: payment.installments,
      provider_balance: available === seen.size ? 'released' : 'pending',
    } as const;
  } catch {
    return { state: 'unavailable' } as const;
  }
}
