import type { Metadata } from 'next';

import { NotificationInbox } from '@/components/notification-inbox';

export const metadata: Metadata = { title: 'Notificações' };

export default function NoticesPage() {
  return <div className="max-w-3xl"><NotificationInbox area="aluno" /></div>;
}
