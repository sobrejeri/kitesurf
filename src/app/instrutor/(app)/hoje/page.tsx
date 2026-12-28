import type { Metadata } from 'next';

import { InstructorOperationsView, type OpsOffer } from '@/components/instructor/operations-view';
import { requireRole } from '@/lib/auth';
import { getOwnInstructor, listBookingsForInstructor, listQueue } from '@/lib/data';
import { LEVEL_LABELS, type LessonLevel } from '@/lib/data-labels';
import { lessonState, type OpsLesson } from '@/lib/instructor-operations';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Operações' };
export const dynamic = 'force-dynamic';

interface OfferRow {
  id: string;
  expires_at: string;
  request: { beach_id: string; level: LessonLevel; total_hours: number; meetings: { starts_at: string; hours: number }[]; with_transport: boolean } | null;
}

export default async function InstructorOperationsPage() {
  const viewer = await requireRole(['instructor'], '/instrutor/hoje');
  const db = await createSupabaseServerClient();
  const nowMs = Date.now();
  const [me, bookings, queue, offersResult, beaches] = await Promise.all([
    getOwnInstructor(viewer.id),
    listBookingsForInstructor(viewer.id),
    listQueue(),
    // Mesma consulta e mesma regra de acesso (RLS) da tela de solicitações: só as ofertas do próprio instrutor, ainda abertas.
    db.from('instructor_offers')
      .select('id,expires_at,request:instructor_requests!instructor_offers_request_id_fkey(beach_id,level,total_hours,meetings,with_transport)')
      .eq('instructor_id', viewer.id).eq('status', 'offered').gt('expires_at', new Date(nowMs).toISOString())
      .order('created_at', { ascending: true }).returns<OfferRow[]>(),
    db.from('beaches').select('id,name').returns<{ id: string; name: string }[]>(),
  ]);

  const beachName = new Map((beaches.data ?? []).map((b) => [b.id, b.name]));
  const offers: OpsOffer[] = (offersResult.error ? [] : offersResult.data ?? []).flatMap((row) => {
    if (!row.request) return [];
    const first = [...row.request.meetings].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
    return [{
      id: row.id, expiresAt: row.expires_at, beach: beachName.get(row.request.beach_id) ?? 'Praia',
      level: LEVEL_LABELS[row.request.level] ?? '', hours: row.request.total_hours, firstStart: first?.starts_at ?? null,
      transport: row.request.with_transport,
    }];
  });

  const lessons: OpsLesson[] = bookings
    .filter((b) => b.status === 'confirmed' || b.status === 'completed' || b.status === 'awaiting_payment')
    .flatMap((b) => b.booking_meetings.filter((m) => m.status !== 'cancelled').map((m) => ({
      id: m.id, bookingId: b.id, code: b.code, student: b.student?.full_name ?? 'Aluno', startsAt: m.starts_at, minutes: m.minutes,
      meetingStatus: m.status, bookingStatus: b.status, beach: b.beach?.name ?? '—', isTest: b.is_test,
      state: lessonState({ meetingStatus: m.status, bookingStatus: b.status, startsAt: m.starts_at }, nowMs),
    })));

  const confirmed = bookings.filter((b) => b.status === 'confirmed' || b.status === 'completed');
  const doneMinutes = confirmed.flatMap((b) => b.booking_meetings).reduce((sum, m) => sum + (m.status === 'done' ? m.done_minutes : 0), 0);
  // O líquido congelado de cada reserva real confirmada, somado só para exibir.
  const expectedNetCents = confirmed.filter((b) => !b.is_test).reduce((sum, b) => sum + b.instructor_net_cents, 0);

  return (
    <InstructorOperationsView
      serverNow={nowMs}
      offers={offers}
      lessons={lessons}
      expectedNetCents={expectedNetCents}
      doneMinutes={doneMinutes}
      approved={me?.status === 'approved'}
      queuePosition={queue.findIndex((row) => row.id === viewer.id) + 1}
      queueSize={queue.length}
    />
  );
}
