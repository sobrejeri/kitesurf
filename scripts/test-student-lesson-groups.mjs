import assert from 'node:assert/strict';
import { bucketOf, groupLessons, singleInstructor, startsIn } from '../src/lib/student-lesson-groups.ts';

// "Minhas aulas" do aluno: grupos por dia no fuso de Fortaleza, tempo restante e instrutor único.
const NOW = Date.parse('2026-12-28T12:00:00Z'); // 09:00 em Fortaleza, segunda-feira 28/12
const L = (startsAt, past = false, instructorName = 'Denilson') => ({ startsAt, past, instructorName });

assert.equal(bucketOf(L('2026-12-28T13:00:00Z'), NOW), 'today');
assert.equal(bucketOf(L('2026-12-28T05:00:00Z'), NOW), 'today', 'aula de hoje que já passou do horário, ainda não registrada');
assert.equal(bucketOf(L('2026-12-29T13:00:00Z'), NOW), 'tomorrow');
assert.equal(bucketOf(L('2026-12-29T02:30:00Z'), NOW), 'today', '23:30 de hoje em Fortaleza (02:30Z) ainda é hoje');
assert.equal(bucketOf(L('2026-12-29T03:00:00Z'), NOW), 'tomorrow', '00:00 de amanhã em Fortaleza');
assert.equal(bucketOf(L('2027-01-04T13:00:00Z'), NOW), 'week', 'dia 7 ainda é esta semana');
assert.equal(bucketOf(L('2027-01-05T13:00:00Z'), NOW), 'later');
assert.equal(bucketOf(L('2026-12-21T13:00:00Z', true), NOW), 'past');

const upcoming = [L('2026-12-28T13:00:00Z'), L('2026-12-28T20:00:00Z'), L('2026-12-29T13:00:00Z'), L('2026-12-31T13:00:00Z'), L('2027-02-01T13:00:00Z')];
const groups = groupLessons(upcoming, NOW);
assert.deepEqual(groups.map((g) => [g.label, g.items.length]), [['Hoje', 2], ['Amanhã', 1], ['Esta semana', 1], ['Depois', 1]]);
assert.deepEqual(groups.flatMap((g) => g.items), upcoming, 'a ordem recebida é mantida');

const past = [L('2026-12-21T13:00:00Z', true), L('2026-12-02T13:00:00Z', true), L('2026-11-30T13:00:00Z', true)];
assert.deepEqual(groupLessons(past, NOW).map((g) => [g.label, g.items.length]), [['Dezembro de 2026', 2], ['Novembro de 2026', 1]]);
assert.deepEqual(groupLessons([], NOW), []);

assert.equal(startsIn('2026-12-28T12:35:00Z', NOW), 'em 35min');
assert.equal(startsIn('2026-12-28T14:10:00Z', NOW), 'em 2h 10min');
assert.equal(startsIn('2026-12-28T14:00:00Z', NOW), 'em 2h');
assert.equal(startsIn('2026-12-28T12:00:20Z', NOW), 'em 1min', 'arredonda para cima');
assert.equal(startsIn('2026-12-29T12:00:00Z', NOW), 'em 24h');
assert.equal(startsIn('2026-12-29T12:00:01Z', NOW), null, 'mais de 24h não mostra contagem');
assert.equal(startsIn('2026-12-28T11:59:00Z', NOW), null, 'já começou');
assert.equal(startsIn('lixo', NOW), null);

assert.equal(singleInstructor([L('x'), L('y')]), 'Denilson');
assert.equal(singleInstructor([L('x'), L('y', false, 'Marina')]), null);
assert.equal(singleInstructor([]), null);
console.log('PASS: student lessons grouped by day (Fortaleza), countdown and single-instructor rule');

// Fiação: as duas telas (celular e PC) usam o mesmo agrupamento, e os atalhos da loja só aparecem com a flag ligada.
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(p, 'utf8');
const mobile = read('src/components/student/my-lessons.tsx');
const desktop = read('src/components/student/desktop-lessons.tsx');
const home = read('src/components/student/home-dashboard.tsx');
const page = read('src/app/aluno/(app)/aulas/page.tsx');
for (const [name, text] of Object.entries({ mobile, desktop })) {
  assert.match(text, /groupLessons\(/, `${name}: lista agrupada por dia`);
  assert.match(text, /startsIn\(/, `${name}: contagem das próximas 24h`);
  assert.match(text, /singleInstructor\(/, `${name}: instrutor único aparece uma vez`);
}
assert.doesNotMatch(desktop, /vento-pc-lesson-thumbnail/, 'PC: sem miniatura repetida em cada linha');
assert.match(page, /nowMs=\{now\}/, 'a hora do servidor entra como valor inicial (sem divergência de hidratação)');
assert.match(mobile, /Date\.parse\(featured\.startsAt\) <= now \? 'Aula de agora' : 'Próxima aula'/, 'aula em andamento não é chamada de "próxima"');
const storeLinks = home.slice(home.indexOf('businessPublicStoreEnabled() ?'));
assert.ok(home.includes('businessPublicStoreEnabled() ?') && /href="\/escola"/.test(storeLinks) && /href="\/aluno\/pedidos"/.test(storeLinks), 'atalhos da loja só com a flag ligada');
assert.ok(home.indexOf('href="/escola"') > home.indexOf('businessPublicStoreEnabled() ?'), 'nenhum atalho da loja fora da guarda');
console.log('PASS: student lessons screens share the grouping and the store shortcuts are gated by the flag');
