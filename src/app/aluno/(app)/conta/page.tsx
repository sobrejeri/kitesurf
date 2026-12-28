import type { Metadata } from 'next';
import Link from 'next/link';

import { signOut } from '@/app/actions/auth';
import { uploadStudentAvatar } from '@/app/actions/student';
import { Icon } from '@/components/icon';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { ProfileEditor } from '@/components/student/profile-editor';
import { KiteLevelEditor } from '@/components/student/kite-level-editor';
import { getStudentKiteLevel } from '@/lib/student-kite-level';
import { KITE_LEVEL_BADGES } from '@/lib/kite-steps';
import { ProfilePhotoPicker } from '@/components/profile-photo-picker';
import { StudentPageTitle } from '@/components/student/page-title';
import { ButtonLink } from '@/components/ui';
import { requireRole } from '@/lib/auth';
import { listBookingsForStudent } from '@/lib/data';
import { formatDateLong, formatMinutes } from '@/lib/format';
import {businessCoreEnabled} from '@/lib/business/core-feature';

export const metadata: Metadata = { title: 'Meu perfil' };

export default async function AccountPage() {
  const viewer = await requireRole(['student'], '/aluno/conta');
  const supabase = await createSupabaseServerClient();
  const [bookings, avatarRecord] = await Promise.all([
    listBookingsForStudent(viewer.id),
    supabase.from('student_private_profiles')
      .select('avatar_path')
      .eq('id', viewer.id)
      .maybeSingle<{ avatar_path: string | null }>(),
  ]);
  const avatarReady = !avatarRecord.error;
  const kiteLevel = await getStudentKiteLevel(viewer.id);
  let avatarUrl: string | null = null;
  if (avatarRecord.data?.avatar_path) {
    try {
      const { data, error } = await supabase.storage.from('vento-student-avatars')
        .createSignedUrl(avatarRecord.data.avatar_path, 60 * 60);
      if (error) console.warn('[student-profile] Could not retrieve avatar', { message: error.message });
      avatarUrl = data?.signedUrl ?? null;
    } catch (error) {
      console.error('[student-profile] Error while loading avatar', error);
    }
  }
  const completedMeetings = bookings.flatMap(booking=>
    booking.booking_meetings.filter(meeting=>meeting.status==='done'));
  const totalRecordedMinutes = completedMeetings.reduce((total,meeting)=>total+meeting.done_minutes,0);
  const history = bookings
    .flatMap((booking) => booking.booking_meetings.filter((m) => m.status === 'done'))
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
    .slice(0, 3);

  return (
    <>
      <StudentPageTitle title="Meu perfil" subtitle="Seus dados, seu nível e o registro das suas horas." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-8">
        <section aria-label="Seus dados" className="self-start rounded-card border border-line bg-surface p-5 sm:p-7">
          <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
            <ProfilePhotoPicker
              action={uploadStudentAvatar}
              photoUrl={avatarUrl}
              name={viewer.fullName || 'Aluno'}
              accent="lime"
              enabled={avatarReady}
            />
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-[24px] leading-tight text-ink">{viewer.fullName?.trim() || 'Aluno'}</h2>
              <p className="mt-1 text-[16px] text-muted">{KITE_LEVEL_BADGES[kiteLevel.effective].label}{kiteLevel.assessed ? ', avaliado pelo instrutor' : ', nível informado por você'}</p>
            </div>
          </div>
          <div className="mt-5"><ProfileEditor fullName={viewer.fullName} language={viewer.language} /></div>
          <KiteLevelEditor reported={kiteLevel.reported} assessed={kiteLevel.assessed}
            ready={kiteLevel.ready} />
          <dl className="mt-6 divide-y divide-line border-y border-line text-[16px]">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 py-4">
              <dt className="text-muted">E-mail</dt>
              <dd className="min-w-0 break-all font-medium text-ink">{viewer.email}</dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 py-4">
              <dt className="text-muted">Idioma das aulas</dt>
              <dd className="font-medium text-ink">{viewer.language}</dd>
            </div>
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            {businessCoreEnabled()?<ButtonLink href="/aluno/empresa" variant="ghost">Empresas</ButtonLink>:null}
            <ButtonLink href="/aluno/recuperar" variant="ghost">Redefinir senha por e-mail</ButtonLink>
            <form action={signOut}>
              <button type="submit" className="press flex min-h-12 items-center gap-2 rounded-full px-5 text-[15px] font-semibold text-danger hover:bg-danger-soft md:min-h-[45px]">
                <Icon name="logout" /> Sair da conta
              </button>
            </form>
          </div>
        </section>

        <div className="grid content-start gap-6">
          <section aria-labelledby="hours-title" className="rounded-card border border-line bg-surface p-5 sm:p-7">
            <h2 id="hours-title" className="text-[20px]">Seu tempo no mar</h2>
            <p className="aluno-number mt-3 text-[44px] font-bold leading-none text-ink">{formatMinutes(totalRecordedMinutes)}</p>
            <p className="mt-2 text-[15px] text-muted">
              {completedMeetings.length === 1 ? 'em 1 encontro registrado' : `em ${completedMeetings.length} encontros registrados`}
            </p>
            {history.length === 0 ? (
              <p className="mt-5 border-t border-line pt-5 text-[15px] text-muted">Os registros aparecem aqui quando o instrutor fecha cada aula.</p>
            ) : (
              <ul className="mt-5 divide-y divide-line border-t border-line text-[16px]">
                {history.map((meeting) => (
                  <li key={meeting.id} className="flex items-center justify-between gap-4 py-3.5">
                    <span className="text-label">{formatDateLong(meeting.starts_at)}</span>
                    <strong className="tabular font-bold text-ink">{formatMinutes(meeting.done_minutes)}</strong>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/aluno/evolucao" className="mt-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-brand hover:underline">
              Ver minha evolução <Icon name="chevron" className="!h-4 !w-4" />
            </Link>
          </section>
          <section aria-labelledby="help-title" className="rounded-card bg-brand-soft p-5 sm:p-7">
            <h2 id="help-title" className="text-[20px]">Precisa de ajuda?</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-label">Conversas, imprevistos e regras das aulas ficam na central. Suas horas continuam vinculadas à reserva e ao instrutor contratado.</p>
            <Link href="/aluno/central" className="mt-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-brand hover:underline">
              Abrir central de aulas <Icon name="chevron" className="!h-4 !w-4" />
            </Link>
          </section>
        </div>
      </div>
    </>
  );
}
