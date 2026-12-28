import type { Metadata } from 'next';
import Link from 'next/link';

import { LessonSearch } from '@/components/student/lesson-search';
import { HomeDashboard } from '@/components/student/home-dashboard';
import { listBookingsForStudent, type StudentBooking } from '@/lib/data';
import { getViewer } from '@/lib/auth';
import { getQuoteTable, listActiveBeaches, type Beach, type QuoteRow } from '@/lib/data';
import { lessonDate } from '@/lib/dates';
import { getStudentKiteLevel } from '@/lib/student-kite-level';
import { studentHomeSummary } from '@/lib/student-home';
import { getStudentBookingInstructorAvatar } from '@/lib/student-booking-avatar';
import { supabaseConfig } from '@/lib/env';
import { businessPublicStoreEnabled } from '@/lib/business/public-store-feature';

export const metadata: Metadata = { title: 'Início' };

async function loadQuotes(): Promise<QuoteRow[]> {
  if (!supabaseConfig) return [];
  try {
    return await getQuoteTable();
  } catch {
    // The page still works without prices; the quote line says so.
    return [];
  }
}

async function loadBeaches(): Promise<Beach[]> {
  if (!supabaseConfig) return [];
  try {
    return await listActiveBeaches();
  } catch {
    return [];
  }
}

export default async function StudentHomePage() {
  const [quotes, beaches, viewer] = await Promise.all([loadQuotes(), loadBeaches(), getViewer()]);
  const firstName = viewer?.fullName.split(' ')[0];
  const kiteLevel = viewer?.role === 'student' ? await getStudentKiteLevel(viewer.id) : null;
  let bookings:StudentBooking[]=[];
  let historyUnavailable=false;
  if(viewer?.role==='student'){
    try{bookings=await listBookingsForStudent(viewer.id);}catch{historyUnavailable=true;}
  }
  const returning=bookings.length>0;
  // Real instructor photo for the next-lesson card (initials fallback in the component).
  const homeCurrentBookingId = returning ? (studentHomeSummary(bookings).current?.booking.id ?? null) : null;
  const instructorPhotoUrl = homeCurrentBookingId ? await getStudentBookingInstructorAvatar(homeCurrentBookingId) : null;

  return (
    <>
      {historyUnavailable ? (
        <p role="status" className="mb-6 rounded-card bg-warning-soft px-5 py-4 text-[15px] text-warning">Não foi possível carregar suas aulas agora. <a className="font-bold underline" href="/aluno/inicio">Tentar novamente</a></p>
      ) : null}
      {returning ? (
        <HomeDashboard bookings={bookings} level={kiteLevel} firstName={firstName} instructorPhotoUrl={instructorPhotoUrl} />
      ) : (
        // Primeiro acesso, sem reserva: uma foto da aula, a promessa e a busca.
        <>
          <section aria-labelledby="welcome-title" className="mb-5 overflow-hidden rounded-card bg-aluno-bar text-white md:grid md:grid-cols-2 lg:mb-6">
            <img src="/images/kite-lesson.webp" alt="Instrutor e aluna na areia, controlando o kite" width={1254} height={1254} fetchPriority="high"
              className="h-36 w-full object-cover object-[50%_40%] md:order-2 md:h-[230px]" />
            <div className="flex flex-col justify-center p-4 md:p-7">
              <h1 id="welcome-title" className="text-[26px] leading-[1.08] md:text-[34px]">Seu próximo bordo começa aqui</h1>
              <p className="mt-2 max-w-[40ch] text-[15px] leading-relaxed text-[#c4dbe1] md:text-[16px]">
                Aulas particulares de kitesurf em Preá e Jericoacoara, no seu ritmo e com equipamento incluso.
              </p>
            </div>
          </section>
          <LessonSearch defaultDate={lessonDate(1)} quotes={quotes} beaches={beaches}
            studentLevel={kiteLevel?.effective ?? 'first_time'} />
          {businessPublicStoreEnabled() ? (
            <Link href="/escola" className="mt-6 inline-flex min-h-11 items-center text-[15px] font-semibold text-brand hover:underline">
              Ver escolas de kitesurf parceiras
            </Link>
          ) : null}
        </>
      )}
    </>
  );
}
