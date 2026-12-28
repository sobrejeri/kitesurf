import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  countByFilter, countdown, dayHeading, dayNumber, fortalezaDay, lessonState, lessonsOnDay, matchesFilter, matchesQuery,
  monthTitle, shiftDay, weekOf, weekRange, weekdayIndex, worstState,
} from '../src/lib/instructor-operations.ts';

// Tela "Operações" do Instrutor: dia de Fortaleza, semana, estado das aulas, filtros e busca.

// 1. O dia é o de Fortaleza (UTC-3), não o de UTC.
assert.equal(fortalezaDay('2026-12-28T02:59:59Z'), '2026-12-27', 'antes das 03:00Z ainda é o dia anterior');
assert.equal(fortalezaDay('2026-12-28T03:00:00Z'), '2026-12-28');
assert.equal(fortalezaDay('2027-01-01T01:30:00Z'), '2026-12-31', 'virada do ano');
assert.equal(shiftDay('2026-12-31', 1), '2027-01-01'); assert.equal(shiftDay('2027-03-01', -1), '2027-02-28'); assert.equal(shiftDay('2028-03-01', -1), '2028-02-29');

// 2. A semana vai de domingo a sábado e bate com a referência (27 dez a 2 jan, com o dia 28 de segunda).
const week = weekOf('2026-12-28');
assert.deepEqual(week, ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
assert.equal(weekdayIndex(week[0]), 0); assert.equal(weekdayIndex(week[6]), 6);
assert.deepEqual(weekOf('2026-12-27'), week, 'domingo abre a semana'); assert.deepEqual(weekOf('2027-01-02'), week, 'sábado fecha a semana');
assert.equal(weekRange(week), '27 dez – 2 jan');
assert.deepEqual(monthTitle('2026-12-30'), { month: 'Dezembro', year: 2026 });
assert.deepEqual(monthTitle('2027-01-02'), { month: 'Janeiro', year: 2027 });
assert.equal(dayNumber('2027-01-02'), 2);
assert.equal(dayHeading('2026-12-28', '2026-12-28'), 'Hoje, 28 de dezembro');
assert.equal(dayHeading('2026-12-29', '2026-12-28'), 'Amanhã, 29 de dezembro');
assert.equal(dayHeading('2026-12-31', '2026-12-28'), 'Quinta, 31 de dezembro');
assert.equal(dayHeading('2027-03-02', '2026-12-28'), 'Terça, 2 de março');

// 3. Estado da aula.
const NOW = Date.parse('2026-12-28T12:00:00Z');
const st = (meetingStatus, bookingStatus, startsAt) => lessonState({ meetingStatus, bookingStatus, startsAt }, NOW);
assert.equal(st('scheduled', 'confirmed', '2026-12-28T10:00:00Z'), 'overdue', 'passou e não foi registrada');
assert.equal(st('scheduled', 'confirmed', '2026-12-29T11:59:00Z'), 'soon', 'menos de 24h');
assert.equal(st('scheduled', 'confirmed', '2026-12-29T12:00:00Z'), 'soon', 'exatamente 24h ainda é atenção');
assert.equal(st('scheduled', 'confirmed', '2026-12-29T12:00:01Z'), 'ok', 'mais de 24h');
assert.equal(st('in_progress', 'confirmed', '2026-12-28T11:00:00Z'), 'soon', 'em andamento pede atenção, nunca vencida');
assert.equal(st('done', 'completed', '2026-12-20T11:00:00Z'), 'done');
assert.equal(st('done', 'confirmed', '2026-12-20T11:00:00Z'), 'done', 'encontro feito de reserva ainda aberta');
assert.equal(st('scheduled', 'awaiting_payment', '2026-12-28T10:00:00Z'), 'awaiting_payment', 'aguardando pagamento nunca é vencida');
assert.equal(st('scheduled', 'confirmed', 'não é data'), 'ok');
assert.equal(worstState(['ok', 'done']), 'ok'); assert.equal(worstState(['ok', 'overdue', 'soon']), 'overdue');
assert.equal(worstState(['awaiting_payment', 'ok']), 'awaiting_payment'); assert.equal(worstState([]), null);

// 4. Filtros, busca e contagens.
const mk = (id, student, startsAt, state, extra = {}) => ({ id, bookingId: 'b' + id, code: 'VNT-' + (1000 + id), student, startsAt, minutes: 120, meetingStatus: 'scheduled', bookingStatus: 'confirmed', beach: 'Preá', isTest: false, state, ...extra });
const lessons = [
  mk(1, 'João da Conceição', '2026-12-28T13:00:00Z', 'soon'), mk(2, 'Ana Lúcia', '2026-12-27T13:00:00Z', 'overdue'),
  mk(3, 'Zé', '2026-12-20T13:00:00Z', 'done', { beach: 'Jericoacoara' }), mk(4, 'Bia', '2026-12-30T13:00:00Z', 'ok'),
  mk(5, 'Caio', '2026-12-28T20:00:00Z', 'awaiting_payment'),
];
assert.deepEqual(countByFilter(lessons), { all: 5, active: 3, overdue: 1, done: 1 });
assert.ok(lessons.filter((l) => matchesFilter(l, 'active')).every((l) => l.state !== 'done' && l.state !== 'overdue'));
assert.ok(!matchesFilter(lessons[1], 'active') && matchesFilter(lessons[1], 'overdue') && matchesFilter(lessons[2], 'done'));
assert.ok(matchesQuery(lessons[0], 'joao'), 'sem acento'); assert.ok(matchesQuery(lessons[0], 'CONCEIÇÃO'), 'maiúsculas e acento');
assert.ok(matchesQuery(lessons[1], 'ana lucia')); assert.ok(matchesQuery(lessons[2], 'jericoacoara'), 'busca pela praia'); assert.ok(matchesQuery(lessons[3], 'vnt-1004'), 'busca pelo código');
assert.ok(matchesQuery(lessons[0], '   '), 'busca vazia mostra tudo'); assert.ok(!matchesQuery(lessons[0], 'xyz'));
assert.deepEqual(lessonsOnDay(lessons, '2026-12-28').map((l) => l.id), [1, 5], 'o dia de Fortaleza, em ordem de horário');
assert.deepEqual(lessonsOnDay(lessons, '2026-12-25'), []);

// 5. Contagem regressiva das ofertas.
assert.equal(countdown('2026-12-28T12:02:00Z', NOW), '2:00'); assert.equal(countdown('2026-12-28T12:00:09Z', NOW), '0:09');
assert.equal(countdown('2026-12-28T11:59:00Z', NOW), '0:00', 'oferta vencida não fica negativa');

// 6. Fiação da tela: só o próprio instrutor, valores só de exibição, sem escrita.
const page = readFileSync('src/app/instrutor/(app)/hoje/page.tsx', 'utf8');
const view = readFileSync('src/components/instructor/operations-view.tsx', 'utf8');
assert.ok(/requireRole\(\['instructor'\]/.test(page), 'só instrutor');
assert.ok(/\.eq\('instructor_id', viewer\.id\)\.eq\('status', 'offered'\)/.test(page), 'só as ofertas abertas do próprio instrutor');
assert.ok(/listBookingsForInstructor\(viewer\.id\)/.test(page), 'só as reservas do próprio instrutor');
assert.ok(!/\.(insert|update|delete|upsert)\(|\.rpc\(/.test(page + view), 'a tela só lê; responder e registrar continuam nas telas próprias');
assert.ok(/href="\/instrutor\/solicitacao"/.test(view), 'responder leva à tela de solicitações');
assert.ok(/min-h-11|min-h-12|h-11 w-11|min-h-\[64px\]|min-h-\[84px\]/.test(view), 'alvos de toque de pelo menos 44px');
assert.ok(!/(?:service_role|SERVICE_ROLE)/.test(page + view));
console.log('PASS: Instrutor operations screen (Fortaleza day, week, lesson states, filters, search, countdown, read-only wiring)');
