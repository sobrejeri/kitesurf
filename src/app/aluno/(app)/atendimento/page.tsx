import type { Metadata } from 'next';
import Link from 'next/link';

import { StudentInstructorPhoto } from '@/components/student/instructor-photo';
import { StudentEmpty, StudentPageTitle } from '@/components/student/page-title';
import { requireRole } from '@/lib/auth';
import { listBookingsForStudent } from '@/lib/data';
import { formatRelativeStamp } from '@/lib/format';
import { getStudentBookingInstructorAvatar } from '@/lib/student-booking-avatar';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Minhas conversas' };

interface LastMessage { sender_id: string; body: string; created_at: string }

/**
 * Conversations as a messenger inbox: one row per confirmed booking with its
 * instructor's photo, the latest message and when it arrived. Each read runs
 * as the student, so RLS limits it to their own bookings.
 */
export default async function ConversationsPage() {
  const viewer = await requireRole(['student']);
  const bookings = await listBookingsForStudent(viewer.id);
  const conversations = bookings.filter(b => (b.status === 'confirmed' || b.status === 'completed') && b.instructor_id);
  const db = await createSupabaseServerClient();
  const rows = await Promise.all(conversations.map(async (booking) => {
    const [last, photo] = await Promise.all([
      db.from('booking_messages').select('sender_id,body,created_at').eq('booking_id', booking.id)
        .order('created_at', { ascending: false }).limit(1).maybeSingle<LastMessage>(),
      getStudentBookingInstructorAvatar(booking.id),
    ]);
    return { booking, last: last.error ? null : last.data, photo };
  }));
  // Most recent conversation first, like any messenger.
  rows.sort((a, b) => (b.last?.created_at ?? b.booking.created_at).localeCompare(a.last?.created_at ?? a.booking.created_at));
  const now = Date.now();

  return (
    <div className="mx-auto max-w-3xl">
      <StudentPageTitle title="Conversas" subtitle="Fale com os instrutores das suas reservas confirmadas." />
      {rows.length === 0 ? (
        <StudentEmpty title="Nenhuma conversa ainda">O chat com o instrutor é liberado quando a aula é confirmada.</StudentEmpty>
      ) : (
        <ul aria-label="Conversas" className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          {rows.map(({ booking, last, photo }) => {
            const name = booking.instructor?.full_name ?? 'Seu instrutor';
            const preview = last ? `${last.sender_id === viewer.id ? 'Você: ' : ''}${last.body}` : 'Nenhuma mensagem ainda. Diga olá!';
            return (
              <li key={booking.id}>
                <Link href={`/aluno/atendimento/${booking.id}`} className="flex items-center gap-4 px-4 py-4 hover:bg-brand-wash sm:px-5">
                  <StudentInstructorPhoto name={name} url={photo} size={52}/>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-3">
                      <strong className="min-w-0 flex-1 truncate text-[17px] font-bold text-ink">{name}</strong>
                      {last ? <time dateTime={last.created_at} className="shrink-0 text-[14px] text-muted">{formatRelativeStamp(last.created_at, now)}</time> : null}
                    </span>
                    <span className="mt-0.5 block truncate text-[15px] text-label">{preview}</span>
                    <span className="mt-0.5 block truncate text-[14px] text-muted">{booking.beach?.name ?? 'Praia'}, reserva {booking.code}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
