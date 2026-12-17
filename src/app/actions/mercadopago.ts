'use server';

import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { SANDBOX_MAX_INSTALLMENTS, CHECKOUT_REFERENCE, checkoutPayload, sandboxLink } from '@/lib/mercadopago-checkout';
import { mercadoPagoCall, mercadoPagoSettings, paymentDb } from '@/lib/mercadopago-server';

export async function openMercadoPagoCheckout(_prev: { error?: string; ok?: string }, form: FormData) {
  const viewer = await requireRole(['student']);
  const booking = form.get('bookingId');
  const settings = await mercadoPagoSettings();
  const unavailable = { error: 'O pagamento seguro não está disponível para esta reserva.' };
  if (viewer.role !== 'student' || !settings
    || typeof booking !== 'string' || !CHECKOUT_REFERENCE.test(booking)) return unavailable;

  const db = paymentDb(settings);
  const { data: claim, error } = await db.rpc('vento_claim_mercadopago_checkout', {
    p_booking: booking, p_student: viewer.id, p_mode: 'sandbox', p_max: SANDBOX_MAX_INSTALLMENTS,
  });
  if (error || !claim) return unavailable;
  if (claim.claimed !== true) {
    const existing = typeof claim.url === 'string' ? claim.url : '';
    const safe = sandboxLink({ sandbox_init_point: existing, id: typeof claim.link_id === 'string' ? claim.link_id : '' });
    if (safe) redirect(safe.url);
    if (claim.status === 'paid') return { ok: 'Pagamento já registrado. Atualize esta página para conferir a reserva.' };
    return { error: 'Já existe uma tentativa para esta reserva. Se não conseguir abri-la, procure o atendimento antes de tentar pagar de novo.' };
  }

  let target: string;
  try {
    const payload = checkoutPayload(claim.reference, claim.amount, claim.expires_at, settings.origin);
    const link = sandboxLink(await mercadoPagoCall(settings, '/checkout/preferences', payload));
    if (!link) throw new Error('Invalid payment link');
    const { data, error: updateError } = await db.from('vento_mercadopago_checkouts')
      .update({ link_id: link.id, checkout_url: link.url, status: 'pending' })
      .eq('reference', claim.reference).eq('mode', 'sandbox').eq('status', 'creating').select('reference').maybeSingle();
    if (updateError || !data) throw new Error('Checkout not persisted');
    target = link.url;
  } catch {
    // A timeout may have created a link at the PSP. Never send another POST for this booking.
    await db.from('vento_mercadopago_checkouts').update({ status:'review',review_reason:'link_creation_unverified' })
      .eq('reference', claim.reference).eq('mode', 'sandbox').eq('status','creating');
    return { error: 'Não foi possível abrir o pagamento. Fale com o atendimento antes de tentar novamente.' };
  }
  redirect(target);
}
