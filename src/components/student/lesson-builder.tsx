'use client';

import { useActionState, useEffect, useRef, useState } from 'react';

import { createBooking } from '@/app/actions/booking';
import { LANGUAGES } from '@/data/demo';
import { LEVEL_LABELS, type Beach, type LessonLevel, type QuoteRow } from '@/lib/data-labels';
import { allowedLessonLevels, KITE_CURRICULA, KITE_LEVEL_BADGES } from '@/lib/kite-steps';
import { formatMoney, LESSON_UTC_OFFSET } from '@/lib/format';
import { levelQuote } from '@/lib/level-prices';
import { hasBookingLeadTime, hasRepeatedMeetingDay, hasScheduleConflict, type StudentTimeSlot } from '@/lib/student-schedule';
import { VALIDATION_WITHOUT_CHECKOUT } from '@/lib/booking-mode';

import { Icon } from '../icon';
import { Button, Card, Field, Note, inputClass } from '../ui';
import { LessonDatePicker } from './lesson-date-picker';

interface Meeting {
  id: number;
  date: string;
  start: string;
  hours: number;
}

export interface BuilderDefaults {
  beachId: string;
  level: LessonLevel;
  language: string;
  hours: number;
  date: string;
  preferredInstructorId: string | null;
}

const STEPS = ['Sua aula', 'Revisar e buscar'] as const;
const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

/** "2026-10-31" → { day: "31", month: "OUT" }, read straight from the parts so
 *  no timezone shift moves it to the day before. */
function dayParts(date: string): { day: string; month: string } {
  const [, month, day] = date.split('-');
  return { day: day ?? '--', month: MONTHS[Number(month) - 1] ?? '' };
}

/**
 * "Monte sua aula": the student spreads hours over one or more meetings with
 * the same instructor. The estimate is looked up in the server's quote table;
 * the form submits choices only, and create_booking derives the price.
 */
export function LessonBuilder({
  quotes,
  beaches,
  defaults,
  studentLevel,
  occupiedSlots,
  startEditing = false,
  allowPackageSelection = false,
}: {
  quotes: readonly QuoteRow[];
  beaches: readonly Beach[];
  defaults: BuilderDefaults;
  studentLevel: LessonLevel;
  occupiedSlots: readonly StudentTimeSlot[];
  /** Open the "Sua aula" fields on arrival (used when nothing was pre-chosen on Explorar). */
  startEditing?: boolean;
  allowPackageSelection?: boolean;
}) {
  const [state, formAction, pending] = useActionState(createBooking, {});
  const [step, setStep] = useState<1 | 2>(1);
  const lastStep = useRef(step);
  const stepperRef = useRef<HTMLOListElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    const target = step === 2 ? reviewHeading.current : stepperRef.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [step]);
  const [beachId, setBeachId] = useState(defaults.beachId);
  const beachName = beaches.find((beach) => beach.id === beachId)?.name ?? '—';
  const [level, setLevel] = useState<LessonLevel>(defaults.level);
  const allowed = allowedLessonLevels(studentLevel);
  const [language, setLanguage] = useState(defaults.language);
  const [meetings, setMeetings] = useState<Meeting[]>([
    { id: 1, date: defaults.date, start: '09:00', hours: defaults.hours },
  ]);
  const [open, setOpen] = useState(1);
  const [editing, setEditing] = useState(startEditing);
  const [transport, setTransport] = useState(false);
  const [showCurriculum, setShowCurriculum] = useState(false);

  // An explicit package from Explorar stays fixed while meetings distribute it.
  const [selectedHours, setSelectedHours] = useState(defaults.hours);
  const totalHours = meetings.reduce((sum, meeting) => sum + meeting.hours, 0);
  const remainingHours = selectedHours - totalHours;
  const quote = levelQuote(quotes, level, selectedHours);
  const datesValid = meetings.every((meeting) =>
    hasBookingLeadTime(Date.parse(`${meeting.date}T${meeting.start}:00${LESSON_UTC_OFFSET}`)));
  const meetingsOverlap = meetings.some((a, index) => {
    const aStart = Date.parse(`${a.date}T${a.start}:00-03:00`);
    const aEnd = aStart + a.hours * 3600000;
    return meetings.some((b, j) => {
      if (j <= index) return false;
      const bStart = Date.parse(`${b.date}T${b.start}:00-03:00`);
      return aStart < bStart + b.hours * 3600000 && bStart < aEnd;
    });
  });
  const repeatedMeetingDay = hasRepeatedMeetingDay(meetings.map((meeting) => meeting.date));
  const hoursFullyDistributed = remainingHours === 0;
  const proposedSlots = meetings.map((meeting) => ({
    startsAt: `${meeting.date}T${meeting.start}:00-03:00`, minutes: meeting.hours * 60,
  }));
  const existingConflict = proposedSlots.some((slot) => hasScheduleConflict([slot], occupiedSlots));
  const canAddMeeting = meetings.length < selectedHours &&
    (remainingHours > 0 || meetings.some((meeting) => meeting.hours > 1));
  const valid = hoursFullyDistributed && Boolean(beachId) && datesValid && !repeatedMeetingDay && !meetingsOverlap && !existingConflict && allowed.includes(level);

  function changePackageHours(hours: number) {
    if (!Number.isInteger(hours) || hours < meetings.length || hours > 8) return;
    setSelectedHours(hours);
    setMeetings((current) => {
      if (current.length === 1) return current.map((meeting) => ({ ...meeting, hours }));
      let remaining = hours;
      return current.map((meeting, index) => {
        const reservedForLater = current.length - index - 1;
        const assigned = Math.min(meeting.hours, remaining - reservedForLater);
        remaining -= assigned;
        return { ...meeting, hours: assigned };
      });
    });
  }

  function update(id: number, patch: Partial<Meeting>) {
    // The select options already cap each meeting, but validate state updates too.
    setMeetings((current) => {
      const otherHours = current.reduce((sum, meeting) => sum + (meeting.id === id ? 0 : meeting.hours), 0);
      return current.map((meeting) => {
        if (meeting.id !== id) return meeting;
        if (patch.hours === undefined) return { ...meeting, ...patch };
        const maxAllowed = selectedHours - otherHours;
        const hours = Math.max(1, Math.min(maxAllowed, Math.trunc(patch.hours)));
        return { ...meeting, ...patch, hours };
      });
    });
  }

  function addMeeting() {
    if (!canAddMeeting) return;

    let next = meetings;
    if (remainingHours === 0) {
      // All hours are in use: split one existing meeting instead of adding hours.
      const split = meetings.find((meeting) => meeting.hours > 1);
      if (!split) return;
      next = meetings.map((meeting) =>
        meeting.id === split.id ? { ...meeting, hours: meeting.hours - 1 } : meeting,
      );
    }

    const id = Math.max(...next.map((meeting) => meeting.id)) + 1;
    const last = next[next.length - 1];
    setMeetings([...next, { id, date: last?.date ?? defaults.date, start: '09:00', hours: 1 }]);
    setOpen(id);
  }

  const payload = JSON.stringify(meetings.map(({ date, start, hours }) => ({ date, start, hours })));

  return (
    <form action={formAction}>
      <input type="hidden" name="beachId" value={beachId} />
      <input type="hidden" name="level" value={level} />
      <input type="hidden" name="language" value={language} />
      <input type="hidden" name="meetings" value={payload} />
      <input type="hidden" name="expectedHours" value={selectedHours} />
      <input type="hidden" name="transport" value={transport ? 'yes' : 'no'} />
      <input type="hidden" name="preferredInstructorId" value={defaults.preferredInstructorId ?? ''} />

      {defaults.preferredInstructorId ? (
        <Note className="mb-4">
          Nova aula com o instrutor anterior: ele receberá prioridade para responder.
          Se recusar ou deixar a oferta expirar, a busca seguirá a fila de profissionais.
        </Note>
      ) : null}

      <ol ref={stepperRef} tabIndex={-1} aria-label="Etapas da reserva" className="mb-6 grid scroll-mt-24 grid-cols-2 gap-3 outline-none sm:max-w-md">
        {STEPS.map((label, index) => {
          const n = index + 1;
          const active = step === n;
          return (
            <li key={label} aria-current={active ? 'step' : undefined}
              className={`border-t-4 pt-2 text-[15px] ${step >= n ? 'border-brand' : 'border-track'} ${active ? 'font-bold text-ink' : 'text-muted'}`}>
              {n}. {label}
            </li>
          );
        })}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-8">
        {step === 1 ? (
          <div className="grid min-w-0 content-start gap-6">
            {/* Already chosen on Início: shown as a summary, editable on demand. */}
            <Card>
              <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <h2 className="text-[20px]">{beachName}</h2>
                  <p className="text-[15px] text-muted">{LEVEL_LABELS[level]}, aula em {language.toLowerCase()}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(!editing)}
                  aria-expanded={editing}
                  className="press min-h-11 shrink-0 rounded-full border border-line-ghost px-5 text-[15px] font-semibold text-brand hover:bg-brand-wash"
                >
                  {editing ? 'Pronto' : 'Alterar'}
                </button>
              </div>
              {editing ? (
                <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
                  <Field label="Praia">
                    <select className={inputClass} value={beachId} onChange={(e) => setBeachId(e.target.value)}>
                      {beaches.map((beach) => (
                        <option key={beach.id} value={beach.id}>{beach.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Nível">
                    <select className={inputClass} value={level} onChange={(e) => setLevel(e.target.value as LessonLevel)}>
                      {Object.entries(LEVEL_LABELS).filter(([id]) =>
                        allowed.includes(id as LessonLevel)).map(([id, label]) => (
                        <option key={id} value={id}>{label}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Idioma">
                    <select className={inputClass} value={language} onChange={(e) => setLanguage(e.target.value)}>
                      {LANGUAGES.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </Field>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => setShowCurriculum(!showCurriculum)}
                aria-expanded={showCurriculum}
                className="mt-3 flex min-h-11 items-center gap-1.5 text-left text-[15px] font-semibold text-brand hover:underline"
              >
                {showCurriculum ? 'Fechar as etapas' : `O que se aprende no nível ${KITE_LEVEL_BADGES[level].label}`}
                <Icon name="chevronDown" className={`!h-4 !w-4 transition-transform ${showCurriculum ? 'rotate-180' : ''}`} />
              </button>
              {showCurriculum ? (
                <div className="mt-2 text-[15px] leading-relaxed">
                  <ol className="grid gap-1.5 text-label sm:grid-cols-2 sm:gap-x-6">
                    {KITE_CURRICULA[level].map((item) => (
                      <li key={item.id} className="flex gap-2">
                        <span className="tabular w-5 shrink-0 font-bold text-brand">{item.id}</span>
                        {item.title}
                      </li>
                    ))}
                  </ol>
                  <p className="mt-3 text-muted">
                    A sequência é uma referência, não uma garantia de aprender todas as etapas em uma única aula.
                    O instrutor define as atividades conforme suas habilidades, o vento e o mar no dia.
                  </p>
                </div>
              ) : null}
            </Card>

            <Card>
              {allowPackageSelection ? (
                <div className="mb-6 border-b border-line pb-6 sm:max-w-xs sm:border-0 sm:pb-0">
                  <Field label="Total de horas de aula">
                    <select className={inputClass} value={selectedHours}
                      onChange={(event) => changePackageHours(Number(event.target.value))}>
                      {Array.from({ length: 8 }, (_, index) => index + 1).map((hours) => (
                        <option key={hours} value={hours} disabled={hours < meetings.length}>
                          {hours === 1 ? '1 hora' : `${hours} horas`}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              ) : null}
              <h2 className="text-[20px]">Seus encontros</h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
                Divida as <strong className="font-semibold text-ink">{selectedHours}h de aula</strong> em um ou mais dias, com um
                encontro por dia e sempre com o mesmo instrutor.
              </p>
              <ul className="mt-5 grid gap-3">
                {meetings.map((meeting, index) => {
                  const { day, month } = dayParts(meeting.date);
                  const isOpen = open === meeting.id;
                  return (
                    <li key={meeting.id} className={`overflow-hidden rounded-note border ${isOpen ? 'border-brand' : 'border-line'}`}>
                      <button
                        type="button"
                        onClick={() => setOpen(isOpen ? 0 : meeting.id)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center gap-4 px-4 py-3.5 text-left"
                      >
                        <span className="grid h-[56px] w-[52px] shrink-0 place-items-center content-center rounded-input bg-brand-soft text-brand">
                          <span className="aluno-number text-[24px] font-bold leading-none">{day}</span>
                          <span className="mt-0.5 text-[12px] font-semibold">{month}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[17px] font-bold text-ink">Encontro {index + 1}</span>
                          <span className="tabular text-[15px] text-muted">{meeting.start}, {meeting.hours}h de aula</span>
                        </span>
                        <span className="flex items-center gap-1 text-[15px] font-semibold text-brand">
                          {isOpen ? 'Fechar' : 'Editar'}
                          <Icon name="chevronDown" className={`!h-4 !w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </span>
                      </button>
                      {isOpen ? (
                        <div className="grid gap-3 border-t border-line p-4 sm:grid-cols-3">
                          <Field label="Data">
                            <LessonDatePicker
                              ariaLabel={`Data do encontro ${index + 1}`}
                              className={inputClass}
                              value={meeting.date}
                              onChange={(date) => update(meeting.id, { date })}
                            />
                          </Field>
                          <Field label="Início">
                            <input type="time" required step={1800} className={inputClass} value={meeting.start} onChange={(e) => update(meeting.id, { start: e.target.value })} />
                          </Field>
                          <Field label="Horas">
                            <select className={inputClass} value={meeting.hours} onChange={(e) => update(meeting.id, { hours: Number(e.target.value) })}>
                              {Array.from({ length: selectedHours - (totalHours - meeting.hours) }, (_, i) => i + 1).map((value) => (
                                <option key={value} value={value}>{value}h</option>
                              ))}
                            </select>
                          </Field>
                          {meetings.length > 1 ? (
                            <button
                              type="button"
                              className="flex min-h-11 items-center gap-1.5 text-left text-[15px] font-semibold text-danger sm:col-span-3"
                              onClick={() => setMeetings((current) => current.filter((item) => item.id !== meeting.id))}
                            >
                              <Icon name="minus" className="!h-4 !w-4" /> Remover encontro
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <Button
                variant="soft"
                icon="plus"
                className="mt-4"
                disabled={!canAddMeeting}
                onClick={addMeeting}
              >
                Adicionar encontro
              </Button>
              <div className="mt-6 space-y-2" aria-live="polite">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[15px]">
                  <span className="font-semibold text-ink">
                    {totalHours}h de {selectedHours}h distribuídas
                  </span>
                  <span className={hoursFullyDistributed ? 'font-semibold text-brand' : 'font-semibold text-warning'}>
                    {hoursFullyDistributed ? 'Todas as horas definidas' : `Faltam ${remainingHours}h`}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Distribuição das horas"
                  aria-valuemin={0}
                  aria-valuemax={selectedHours}
                  aria-valuenow={totalHours}
                  className="h-2.5 overflow-hidden rounded-full bg-track"
                >
                  <div
                    className="h-full rounded-full bg-brand transition-[width] duration-200"
                    style={{ width: `${(totalHours / selectedHours) * 100}%` }}
                  />
                </div>
              </div>
              {!datesValid ? <p role="alert" className="mt-3 text-[15px] leading-relaxed text-warning">Escolha um horário com pelo menos uma hora de antecedência para cada encontro.</p> : null}
              {repeatedMeetingDay && datesValid ? (
                <p role="alert" className="mt-3 text-[15px] leading-relaxed text-warning">
                  Escolha apenas um encontro por dia. Distribua as horas em datas diferentes.
                </p>
              ) : null}
              {meetingsOverlap ? (
                <p role="alert" className="mt-3 text-[15px] leading-relaxed text-warning">
                  Você colocou dois encontros no mesmo horário. Ajuste a data ou o início de uma das aulas para continuar.
                </p>
              ) : null}
              {existingConflict ? (
                <p role="alert" className="mt-3 text-[15px] leading-relaxed text-warning">
                  Você já tem uma aula ou uma busca de instrutor nesse horário. Escolha outro dia ou horário sem sobreposição.
                </p>
              ) : null}
              {!hoursFullyDistributed ? (
                <p role="status" className="mt-3 text-[15px] leading-relaxed text-warning">
                  Defina as {remainingHours}h restantes antes de continuar.
                </p>
              ) : null}
            </Card>

            {/* Optional add-on: the instructor's own support vehicle. */}
            {quote && quote.transport_hourly_cents > 0 ? (
              <label className="flex cursor-pointer items-center gap-4 rounded-card border border-line bg-surface p-5 has-[:checked]:border-brand has-[:checked]:bg-brand-wash sm:p-6">
                <input
                  type="checkbox"
                  checked={transport}
                  onChange={(event) => setTransport(event.target.checked)}
                  className="h-6 w-6 shrink-0 accent-brand"
                />
                <span className="min-w-0 flex-1 leading-snug">
                  <strong className="block text-[17px] font-bold text-ink">Transporte de apoio</strong>
                  <span className="text-[15px] text-muted">O veículo do instrutor acompanha a aula</span>
                </span>
                <span className="tabular shrink-0 text-right text-[15px] text-label">+ {formatMoney(quote.transport_hourly_cents)}<br />por hora</span>
              </label>
            ) : null}
          </div>
        ) : (
          <section aria-labelledby="lesson-review-title" className="min-w-0 self-start rounded-card border border-line bg-surface p-5 sm:p-7">
              <h2 id="lesson-review-title" ref={reviewHeading} tabIndex={-1}
                className="scroll-mt-28 text-[26px] leading-tight outline-none">
                Revise sua reserva
              </h2>
              <p className="mt-1.5 text-[16px] text-muted">Ainda não enviada ao instrutor.</p>
              <dl className="mt-5 divide-y divide-line border-y border-line text-[16px]">
                {([
                  ['Praia', beachName],
                  ['Aula', `Particular, ${selectedHours}h no total`],
                  ['Nível e idioma', `${LEVEL_LABELS[level]}, ${language}`],
                  ['Transporte de apoio', transport ? 'Incluído' : 'Não solicitado'],
                ] as const).map(([label, value]) => (
                  <div key={label} className="flex flex-wrap justify-between gap-x-6 py-3.5">
                    <dt className="text-muted">{label}</dt>
                    <dd className="font-semibold text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
              <h3 className="mt-6 text-[18px]">Seus encontros</h3>
              <ol className="mt-2 divide-y divide-line">
                {meetings.map((meeting, index) => (
                  <li key={meeting.id} className="tabular flex flex-wrap items-center justify-between gap-x-4 py-3 text-[16px]">
                    <span className="sr-only">Encontro {index + 1}: </span>
                    <strong className="font-semibold text-ink">{meeting.date.split('-').reverse().join('/')}</strong>
                    <span className="text-label">{meeting.start}, {meeting.hours}h</span>
                  </li>
                ))}
              </ol>
            {state.error ? <Note tone="warning" className="mt-4">{state.error}</Note> : null}
          </section>
        )}

        {/* Estimated price: amounts are formatted in BRL with two decimal places. */}
        <section aria-label="Valor da aula" className="self-start rounded-card bg-aluno-bar p-6 text-white lg:sticky lg:top-8 lg:p-7">
          <p className="text-[15px] text-[#c4dbe1]">Total estimado</p>
          <strong className="aluno-number mt-1 block break-words text-[clamp(34px,10vw,44px)] font-bold leading-tight">{quote ? formatMoney(transport ? quote.total_with_transport_cents : quote.total_cents) : '—'}</strong>
          {quote ? (
            <dl className="tabular mt-4 grid gap-3 border-t border-white/15 pt-4 text-[15px] text-[#c4dbe1]">
              <div className="flex items-baseline justify-between gap-3">
                <dt>Aulas, {selectedHours}h de {formatMoney(quote.hourly_rate_cents)}</dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold text-white">{formatMoney(quote.total_cents)}</dd>
              </div>
              {transport ? (
                <div className="flex items-baseline justify-between gap-3">
                  <dt>Transporte, {selectedHours}h de {formatMoney(quote.transport_hourly_cents)}</dt>
                  <dd className="shrink-0 whitespace-nowrap font-semibold text-white">{formatMoney(quote.transport_cents)}</dd>
                </div>
              ) : null}
            </dl>
          ) : (
            <p className="mt-2 text-[15px] text-[#c4dbe1]">Valor confirmado na reserva</p>
          )}
          <div className="mt-6">
            {step === 1 ? (
              <Button
                className="w-full !min-h-14 !text-[16px]"
                disabled={!valid}
                onClick={() => setStep(2)}
              >
                Continuar
              </Button>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <p className="w-full text-[15px] leading-relaxed text-[#c4dbe1]">
                  O Vento procura um instrutor disponível e compatível.
                  {VALIDATION_WITHOUT_CHECKOUT
                    ? ' Neste teste, não há cobrança.'
                    : ' A reserva é confirmada após o pagamento.'}
                </p>
                <Button
                  type="submit"
                  disabled={pending || !valid}
                  className="w-full !min-h-14 !px-3 !text-[15px] font-bold"
                >
                  {pending ? 'Procurando instrutor…' : 'Confirmar e buscar instrutor'}
                </Button>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="press inline-flex min-h-11 md:min-h-10 items-center justify-center gap-1.5 px-2 text-[15px] font-semibold text-white underline-offset-4 hover:underline focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-aluno-lime focus-visible:outline-offset-2"
                >
                  <Icon name="back" className="!h-4 !w-4" />
                  Voltar e editar aula
                </button>
              </div>
            )}
          </div>
          <p className="mt-4 text-[14px] leading-relaxed text-[#c4dbe1]">Estimativa. O total definitivo aparece na reserva.</p>
        </section>
      </div>
    </form>
  );
}
