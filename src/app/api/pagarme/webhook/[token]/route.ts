import { ORDER_ID, verifiedPagarmeReceipt, webhookOrderId } from '@/lib/pagarme-checkout';
import { pagarmeCall, pagarmeSettings, paymentDb, tokenMatches } from '@/lib/pagarme-server';

export const runtime = 'nodejs';

async function readDelivery(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > 65_536) {
      void reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const settings = pagarmeSettings();
  if (!settings || !tokenMatches((await params).token, settings.webhookToken)) return new Response(null, { status: 404 });
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return new Response(null, { status: 415 });
  let payload: unknown;
  try { payload = await readDelivery(request); } catch { return new Response(null, { status: 400 }); }
  if (payload === null) return new Response(null, { status: 400 });
  const order = webhookOrderId(payload);
  if (!order || !ORDER_ID.test(order)) return new Response(null, { status: 204 });
  try {
    const receipt = verifiedPagarmeReceipt(await pagarmeCall(settings, `/orders/${order}`), order);
    if (!receipt) return new Response(null, { status: 422 });
    const { data, error } = await paymentDb(settings).rpc('vento_settle_pagarme_checkout', {
      p_reference: receipt.reference, p_mode: settings.mode, p_order: order, p_charge: receipt.chargeId,
      p_amount: receipt.amount, p_method: receipt.method, p_installments: receipt.installments, p_paid_at: receipt.paidAt,
    });
    if (error) return new Response(null, { status: 503 });
    if (data === 'unknown') return new Response(null, { status: 204 }); // other applications on the same merchant account
    if (data !== 'paid' && data !== 'review') return new Response(null, { status: 409 });
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
