import type { Metadata } from 'next';
import Link from 'next/link';

import { BookingChat } from '@/components/booking-chat';
import { Icon } from '@/components/icon';

export const metadata: Metadata = { title: 'Conversa da reserva' };
export default async function ConversationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ antes?: string; mensagem?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return (
    <>
      <h1 className="sr-only">Conversa da reserva</h1>
      <Link href="/aluno/atendimento" className="mb-3 hidden min-h-11 items-center gap-1.5 text-[15px] font-semibold text-brand hover:underline lg:inline-flex">
        <Icon name="back" className="!h-4 !w-4" /> Conversas
      </Link>
      <BookingChat bookingId={id} area="aluno" before={{at:query.antes,id:query.mensagem}} />
    </>
  );
}
