'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Icon } from '../icon';
import { Badge, ButtonLink, DateTile } from '../ui';
import { StudentInstructorPhoto } from './instructor-photo';
import { StudentEmpty } from './page-title';
import { groupLessons, singleInstructor, startsIn } from '@/lib/student-lesson-groups';

export interface LessonCard {
  bookingId: string;
  meetingId: string;
  startsAt: string;
  evolutionHref: string | null;
  title: string;
  statusLabel: string;
  statusTone: 'success' | 'warning' | 'quiet';
  day: string;
  month: string;
  beach: string;
  time: string;
  dateShort: string;
  durationLabel: string;
  instructorName: string;
  instructorInitials: string;
  instructorPhotoUrl: string | null;
  past: boolean;
}

const TABS = ['Próximas', 'Anteriores'] as const;

const TIPS = [
  'Chegue 15 minutos antes para preparar o equipamento.',
  'Leve água e protetor solar.',
  'Combine dúvidas com o instrutor pelo chat.',
] as const;

const lessonHref = (lesson: LessonCard) => lesson.evolutionHref ?? `/aluno/reserva/${lesson.bookingId}`;

/** Linha da lista: o dia fica no título do grupo e o instrutor só aparece quando há mais de um. */
function LessonRow({ lesson, showInstructor }: { lesson: LessonCard; showInstructor: boolean }) {
  return (
    <Link href={lessonHref(lesson)} className="flex items-center gap-4 px-4 py-4 hover:bg-brand-wash sm:px-5">
      <DateTile day={lesson.day} month={lesson.month} />
      <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
        <span className="block min-w-0 flex-1">
          <strong className="tabular block text-[17px] font-bold text-ink">{lesson.time}, {lesson.durationLabel}</strong>
          <span className="block truncate text-[15px] text-muted">{lesson.beach}{showInstructor ? `, com ${lesson.instructorName}` : ''}</span>
        </span>
        <span className="mt-1.5 inline-block sm:mt-0"><Badge tone={lesson.statusTone}>{lesson.statusLabel}</Badge></span>
      </span>
      <Icon name="chevron" className="text-faint" />
    </Link>
  );
}

/** Minhas aulas, no celular e no PC: a próxima em destaque e as demais agrupadas por dia. */
export function MyLessons({ lessons, initialTab=0, nowMs }: { lessons: readonly LessonCard[]; initialTab?:0|1; nowMs: number }) {
  const [tab, setTab] = useState<number>(initialTab);
  const [now, setNow] = useState(nowMs);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(id); }, []);
  const visible = lessons.filter((lesson) => (tab === 0 ? !lesson.past : lesson.past));
  const featured = tab === 0 ? visible[0] : undefined;
  const groups = groupLessons(featured ? visible.slice(1) : visible, now);
  const oneInstructor = singleInstructor(visible);
  const soon = featured ? startsIn(featured.startsAt, now) : null;

  return (
    <>
      <div role="tablist" aria-label="Aulas" className="mb-4 flex w-full gap-1 rounded-input bg-[#e2eaec] p-1 sm:w-fit">
        {TABS.map((label, index) => (
          <button key={label} type="button" role="tab" aria-selected={tab === index} onClick={() => setTab(index)}
            className={`min-h-11 flex-1 rounded-[9px] px-7 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-brand ${tab === index ? 'bg-surface text-ink shadow-[0_1px_3px_#0b2a3526]' : 'text-label hover:text-ink'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-10">
        <div className="min-w-0">
          {visible.length === 0 ? (
            <StudentEmpty title={tab === 0 ? 'Nenhuma aula marcada' : 'Nenhuma aula realizada'}
              action={tab === 0 ? <ButtonLink href="/aluno/reservar" className="px-7">Agendar aula</ButtonLink> : null}>
              {tab === 0 ? 'Escolha a praia, o dia e as horas. Procuramos um instrutor para você.' : 'As aulas aparecem aqui depois do registro do instrutor.'}
            </StudentEmpty>
          ) : (
            <>
              {featured ? (
                <Link href={lessonHref(featured)} className="block rounded-card bg-aluno-bar p-4 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:p-5">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[15px] font-bold text-aluno-lime">
                      {Date.parse(featured.startsAt) <= now ? 'Aula de agora' : 'Próxima aula'}{soon ? `, ${soon}` : ''}
                    </strong>
                    <Badge tone={featured.statusTone}>{featured.statusLabel}</Badge>
                  </span>
                  <span className="mt-2.5 flex items-center gap-3.5">
                    <span className="aluno-number text-[52px] font-bold leading-[.85]">{featured.day}</span>
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block text-[15px] uppercase tracking-[.04em] text-[#c4dbe1]">{featured.month}</span>
                      <strong className="tabular block text-[18px] font-bold">{featured.time}, {featured.durationLabel}</strong>
                      <span className="block truncate text-[15px] text-[#c4dbe1]">{featured.beach}</span>
                    </span>
                    <Icon name="chevron" className="!h-6 !w-6 text-aluno-lime" />
                  </span>
                  <span className="mt-3 flex items-center gap-2.5 border-t border-white/15 pt-3 text-[15px]">
                    <StudentInstructorPhoto name={featured.instructorName} url={featured.instructorPhotoUrl} size={28} />
                    <span className="min-w-0 flex-1 truncate">{featured.instructorName}</span>
                    {featured.evolutionHref ? <span className="font-semibold text-aluno-lime">Ver evolução</span> : null}
                  </span>
                </Link>
              ) : oneInstructor ? (
                <p className="text-[15px] text-muted">Aulas com <strong className="font-semibold text-ink">{oneInstructor}</strong></p>
              ) : null}
              {groups.map((group) => (
                <section key={group.key} aria-label={group.label} className="mt-6 first:mt-4">
                  <h2 className="text-[18px]">{group.label} <span className="tabular font-medium text-muted">{group.items.length}</span></h2>
                  <ul className="mt-3 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
                    {group.items.map((lesson) => (
                      <li key={lesson.meetingId}><LessonRow lesson={lesson} showInstructor={!oneInstructor} /></li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          )}
        </div>

        <aside aria-labelledby="tips-title" className="border-t border-line pt-6 lg:border-0 lg:pt-0">
          <h2 id="tips-title" className="text-[18px]">Antes de ir para o mar</h2>
          <ul className="mt-3 grid gap-3 text-[15px] leading-relaxed text-label">
            {TIPS.map((tip) => (
              <li key={tip} className="flex gap-2.5"><Icon name="check" className="mt-0.5 text-brand" />{tip}</li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}
