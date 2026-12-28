'use server';

import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { CHECKOUT_REFERENCE, checkoutPayload, liveLink, sandboxLink } from '@/lib/mercadopago-checkout';
import { mercadoPagoActive, mercadoPagoCall, paymentDb } from '@/lib/mercadopago-server';

/**
 * Abre o checkout do Mercado Pago (Pix e crédito) da reserva do próprio aluno. Nos dois modos o valor vem do banco
 * (valor congelado da reserva) e existe no máximo UMA tentativa por reserva. Sem credenciais válidas no servidor,
 * devolve "indisponível" e nada é criado nem cobrado.
 */
export async function openMercadoPagoCheckout(_prev: { error?: string; ok?: string }, form: FormData) {
  const viewer = await requireRole(['student']);
  const booking = form.get('bookingId');
  const settings = await mercadoPagoActive();
  const unavailable = { error: 'O pagamento seguro não está disponível para esta reserva.' };
  if (viewer.role !== 'student' || !settings
    || typeof booking !== 'string' || !CHECKOUT_REFERENCE.test(booking)) return unavailable;

  const mode = settings.mode;
  const safeLink = (value: { id: string; url: string }) => mode === 'live'
    ? liveLink({ init_point: value.url, id: value.id }) : sandboxLink({ sandbox_init_point: value.url, id: value.id });

  const db = paymentDb(settings);
  const { data: claim, error } = mode === 'live'
    ? await db.rpc('vento_claim_mercadopago_live_checkout', { p_booking: booking, p_student: viewer.id, p_max: settings.maxInstallments })
    : await db.rpc('vento_claim_mercadopago_checkout', { p_booking: booking, p_student: viewer.id, p_mode: 'sandbox', p_max: settings.maxInstallments });
  if (error || !claim) return unavailable;
  if (claim.claimed !== true) {
    const existing = typeof claim.url === 'string' ? claim.url : '';
    const safe = safeLink({ url: existing, id: typeof claim.link_id === 'string' ? claim.link_id : '' });
    if (safe) redirect(safe.url);
    if (claim.status === 'paid') return { ok: 'Pagamento já registrado. Atualize esta página para conferir a reserva.' };
    return { error: 'Já existe uma tentativa para esta reserva. Se não conseguir abri-la, procure o atendimento antes de tentar pagar de novo.' };
  }

  let target: string;
  try {
    const payload = checkoutPayload(claim.reference, claim.amount, claim.expires_at, settings.origin, Date.now(), {
      maxInstallments: settings.maxInstallments,
      ...(mode === 'live' ? { backUrl: `${settings.origin}/aluno/reserva/${booking}` } : {}),
    });
    const created = await mercadoPagoCall(settings, '/checkout/preferences', payload) as { id?: string; init_point?: string; sandbox_init_point?: string };
    const link = mode === 'live' ? liveLink(created) : sandboxLink(created);
    if (!link) throw new Error('Invalid payment link');
    const { data, error: updateError } = await db.from('vento_mercadopago_checkouts')
      .update({ link_id: link.id, checkout_url: link.url, status: 'pending' })
      .eq('reference', claim.reference).eq('mode', mode).eq('status', 'creating').select('reference').maybeSingle();
    if (updateError || !data) throw new Error('Checkout not persisted');
    target = link.url;
  } catch {
    // A timeout may have created a link at the PSP. Never send another POST for this booking.
    await db.from('vento_mercadopago_checkouts').update({ status: 'review', review_reason: 'link_creation_unverified' })
      .eq('reference', claim.reference).eq('mode', mode).eq('status', 'creating');
    return { error: 'Não foi possível abrir o pagamento. Fale com o atendimento antes de tentar novamente.' };
  }
  redirect(target);
}
