'use client';

import Link from 'next/link';
import { useState } from 'react';

import { LANGUAGES, MAX_HOURS, MIN_HOURS } from '@/data/demo';
import { type Beach, type QuoteRow, type LessonLevel } from '@/lib/data-labels';
import { allowedLessonLevels, KITE_CURRICULA, KITE_LEVEL_BADGES } from '@/lib/kite-steps';
import { lessonDate } from '@/lib/dates';
import { formatMoney } from '@/lib/format';
import { levelQuote } from '@/lib/level-prices';

import { Icon } from '../icon';
import { buttonClass, Field, inputClass } from '../ui';
import { LessonDatePicker } from './lesson-date-picker';

const LEVELS: readonly { id: LessonLevel; title: string }[] = [
  { id: 'first_time', title: 'Iniciante' },
  { id: 'returning', title: 'Intermediário' },
  { id: 'improving', title: 'Avançado' },
];

/**
 * Busca da primeira aula. O total é lido da tabela de preços do servidor para as
 * horas escolhidas: este componente nunca multiplica.
 */
export function LessonSearch({
  defaultDate,
  quotes,
  beaches,
  studentLevel,
}: {
  defaultDate: string;
  quotes: readonly QuoteRow[];
  beaches: readonly Beach[];
  studentLevel: LessonLevel;
}) {
  const [hours, setHours] = useState(2);
  const [level, setLevel] = useState<LessonLevel>(studentLevel);
  const options = allowedLessonLevels(studentLevel);
  const [date, setDate] = useState(defaultDate);
  const [dateError, setDateError] = useState('');
  const quote = levelQuote(quotes, level, hours);

  return (
    <form
      id="buscar-aula"
      action="/aluno/reservar"
      aria-labelledby="search-title"
      onSubmit={(event) => {
        if (date < lessonDate()) {
          event.preventDefault();
          setDateError('A data escolhida já passou. Selecione hoje ou um dia futuro.');
        }
      }}
      className="grid gap-6 rounded-hero border border-line bg-surface p-5 md:p-8"
    >
      <h2 id="search-title" className="text-[22px]">Monte sua primeira aula</h2>

      <fieldset>
        <legend className="flex w-full items-center text-[14px] font-medium text-label">Seu nível no kite</legend>
        <div className="mt-2 grid gap-1 rounded-input bg-sand p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
          {LEVELS.filter((item) => options.includes(item.id)).map((item) => (
            <label key={item.id}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-[9px] px-1 text-center text-[15px] font-semibold text-label has-[:checked]:bg-surface has-[:checked]:text-brand has-[:checked]:shadow-[0_1px_3px_#0b2a3526] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
              <input type="radio" name="nivel" value={item.id} checked={level === item.id} onChange={() => setLevel(item.id)} className="sr-only" />
              {item.title}
            </label>
          ))}
        </div>
        <p className="mt-2.5 text-[14px] leading-relaxed text-muted">
          {KITE_LEVEL_BADGES[level].detail}: {KITE_CURRICULA[level].slice(0, 3).map((item) => item.title.toLowerCase()).join(', ')}.{' '}
          <Link href="/aluno/politicas" className="font-semibold text-brand underline underline-offset-2">Regras das aulas</Link>
        </p>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Praia">
          <select name="praia" className={inputClass} defaultValue={beaches[0]?.id}>
            {beaches.length === 0 ? <option value="">Nenhuma praia disponível</option> : null}
            {beaches.map((beach) => <option key={beach.id} value={beach.id}>{beach.name}</option>)}
          </select>
        </Field>
        <Field label="Dia">
          <input name="dia" type="hidden" value={date} />
          <LessonDatePicker ariaLabel="Dia da aula" value={date} className={inputClass}
            onChange={(next) => { setDate(next); setDateError(''); }} />
        </Field>
        <Field label="Idioma da aula">
          <select name="idioma" className={inputClass} defaultValue={LANGUAGES[0]}>
            {LANGUAGES.map((language) => <option key={language}>{language}</option>)}
          </select>
        </Field>
      </div>
      {dateError ? <p role="alert" className="text-[15px] text-danger">{dateError}</p> : null}

      <div className="flex flex-wrap items-center justify-between gap-5 border-t border-line pt-6">
        <div className="flex w-full items-center justify-between gap-4 md:w-auto">
          <span className="text-[15px] font-medium text-label">Horas de aula</span>
          <Stepper hours={hours} onChange={setHours} />
        </div>
        <input type="hidden" name="horas" value={hours} />
        <p className="tabular w-full text-[15px] text-muted md:ml-auto md:w-auto md:text-right" aria-live="polite">
          {quote ? (
            <>
              <strong className="aluno-number block text-[28px] font-bold leading-tight text-ink">{formatMoney(quote.total_cents)}</strong>
              {hours}h de {formatMoney(quote.hourly_rate_cents)} cada
            </>
          ) : 'Valores indisponíveis no momento'}
        </p>
        <button type="submit" className={buttonClass('primary', 'md', 'w-full !min-h-14 px-10 md:w-auto')}>Avançar</button>
      </div>
    </form>
  );
}

function Stepper({ hours, onChange }: { hours: number; onChange: (next: number) => void }) {
  const button = 'press grid h-11 w-11 place-items-center rounded-full border border-line-input bg-surface text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="Menos uma hora" disabled={hours <= MIN_HOURS} onClick={() => onChange(hours - 1)} className={button}>
        <Icon name="minus" />
      </button>
      <output className="aluno-number min-w-[52px] text-center text-[22px] font-bold text-ink" aria-live="polite">{hours}h</output>
      <button type="button" aria-label="Mais uma hora" disabled={hours >= MAX_HOURS} onClick={() => onChange(hours + 1)} className={button}>
        <Icon name="plus" />
      </button>
    </div>
  );
}
