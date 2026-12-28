import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Browsers may format en-CA dates in different orders. Simulate an engine
// returning MM/DD/YYYY from format(), while preserving Intl's date parts.
const NativeDateTimeFormat = Intl.DateTimeFormat;
Intl.DateTimeFormat = new Proxy(NativeDateTimeFormat, {
  construct(target, args) {
    const formatter = Reflect.construct(target, args);
    if (args[0] !== 'en-CA') return formatter;
    return new Proxy(formatter, {
      get(instance, property) {
        if (property === 'format') return (value) => {
          const parts = Object.fromEntries(instance.formatToParts(value).map(({type, value}) => [type, value]));
          return `${parts.month}/${parts.day}/${parts.year}`;
        };
        const value = Reflect.get(instance, property, instance);
        return typeof value === 'function' ? value.bind(instance) : value;
      },
    });
  },
});
const { formatLessonWhen, formatRelativeStamp, fortalezaDateKey } = await import('../src/lib/format.ts');
Intl.DateTimeFormat = NativeDateTimeFormat;

// Student screens "com cara de app" (2026-11-11): compact titles instead of
// web-page heroes, inbox/messenger rows instead of underlined links, readable
// own chat bubbles and no word broken in the middle on the home cards.
const read = (path) => readFileSync(path, 'utf8');
const ROOT = 'src/app/aluno/(app)';

// 1. Every screen opens with the same title component, on phones and computers.
const title = read('src/components/student/page-title.tsx');
assert.equal((title.match(/<h1\b/g) ?? []).length, 1, 'One responsive title, not one per device');
assert.match(title, /lg:inline-flex/, 'The computer gets the back link that the phone has in the app bar');
for (const [file, label] of [
  [`${ROOT}/central/page.tsx`, 'central'],
  [`${ROOT}/politicas/page.tsx`, 'policies'],
  [`${ROOT}/atendimento/page.tsx`, 'conversations'],
  [`${ROOT}/solicitacao/[id]/page.tsx`, 'request'],
  [`${ROOT}/reserva/[id]/page.tsx`, 'booking'],
  [`${ROOT}/reservar/page.tsx`, 'builder'],
  [`${ROOT}/evolucao/page.tsx`, 'progress'],
  [`${ROOT}/aulas/page.tsx`, 'lessons'],
  [`${ROOT}/conta/page.tsx`, 'profile'],
  ['src/components/notification-inbox.tsx', 'notifications'],
  ['src/components/incident-workspace.tsx', 'incidents'],
]) {
  assert.ok(read(file).includes('<StudentPageTitle'), `Student ${label} screen must use the compact title`);
}
for (const page of ['central', 'politicas']) {
  assert.doesNotMatch(read(`${ROOT}/${page}/page.tsx`), /<StudentHero\b/, `${page} must not open with a photo hero on phones`);
}
assert.doesNotMatch(read(`${ROOT}/central/page.tsx`) + read(`${ROOT}/politicas/page.tsx`), /Fluxos da plataforma|Tudo organizado por etapa/,
  'Prototype copy must not headline student screens');

// 2. Notifications: whole row opens it, relative time, no underlined "Abrir atualização".
const inbox = read('src/components/notification-inbox.tsx');
assert.ok(inbox.includes("after:absolute after:inset-0") && inbox.includes('formatRelativeStamp(n.created_at,now)'),
  'Each notice is a single tap target with an app-style time');
assert.ok(!inbox.includes('Abrir atualização') && !inbox.includes('Push externo'),
  'No underlined open link and no implementation note in the inbox');
assert.ok(inbox.includes('markNotificationRead'), 'Marking as read keeps working');

// 3. Conversations: messenger rows with the booking code, never a raw id slice.
const threads = read(`${ROOT}/atendimento/page.tsx`);
assert.ok(threads.includes('{booking.code}') && !threads.includes('.id.slice(0,8)') && !threads.includes('id.slice(0, 8)'),
  'A conversation shows the booking code, not part of its internal id');
assert.ok(threads.includes("eq('booking_id', booking.id)") && threads.includes('listBookingsForStudent(viewer.id)'),
  'Last-message previews stay scoped to the student’s own bookings');

// 4. Chat: own bubbles use the on-brand ink (white on lime was unreadable).
const chat = read('src/components/booking-chat.tsx');
const ownBubble = chat.match(/\? '([^']*bg-brand[^']*)'/)?.[1] ?? '';
assert.ok(ownBubble.includes('text-on-brand') && !ownBubble.includes('text-white'),
  'Own chat bubbles must use text-on-brand for contrast in every theme');
assert.ok(chat.includes('data-chat-navigation="page"') && chat.includes('sendBookingMessage') && chat.includes('<LiveConversation'),
  'Refresh, sending and live updates remain wired');
assert.ok(chat.includes('vento-chat-composer') && chat.includes('className="sr-only">Sua mensagem'),
  'Composer keeps an accessible label');

// 5. Booking detail: the discreet issue link gets its own line, and the
//    learning balance fills the side column next to the encounters.
const booking = read(`${ROOT}/reserva/[id]/page.tsx`);
const actions = booking.slice(booking.indexOf('<nav aria-label="Ações da reserva"'), booking.indexOf('</nav>'));
assert.ok(actions.includes('grid w-full gap-2.5') && !/grid-cols-2/.test(actions),
  'Issue link must not be squeezed into half the width');
const sideColumn = booking.slice(booking.indexOf('lg:col-start-2 lg:row-start-2'));
assert.ok(sideColumn.includes('Suas horas') && sideColumn.includes('<BalanceMeetingPanel'),
  'Learning balance and make-up requests live in the side column');
assert.ok(!booking.includes('Abrir localização no mapa'), 'Map link is a compact button');

// 6. What the student needs now (pay, show the code, rate) comes before the details on phones.
const order = ['<MeetingQR', 'Seu instrutor, aula em', 'Suas horas'].map((marker) => booking.indexOf(marker));
assert.ok(order.every((at) => at > 0) && order[0] < order[1] && order[1] < order[2],
  'Phone order: action first, then lesson details, then payment and hours');

// 8. Time labels in Ceará time.
// ISO date keys must remain sortable across year and month boundaries even
// when Intl.format produces MM/DD/YYYY; booking and lesson gates depend on this.
assert.equal(fortalezaDateKey(new Date('2027-01-01T02:30:00Z')), '2026-12-31');
assert.equal(fortalezaDateKey(new Date('2027-01-01T03:00:00Z')), '2027-01-01');
assert.ok(fortalezaDateKey(new Date('2026-12-31T15:00:00Z')) < fortalezaDateKey(new Date('2027-01-01T15:00:00Z')));
// Exercise the actual shared helpers under the alternate Intl formatter.
const fixedNow = Date.parse('2027-01-01T02:30:00Z'); // still 31 Dec in Fortaleza
class FixedDate extends Date { static now() { return fixedNow; } }
const datesModule = { exports: {} };
const datesSource = ts.transpileModule(read('src/lib/dates.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
vm.runInNewContext(datesSource, {
  module: datesModule, exports: datesModule.exports, Date: FixedDate, Intl,
  require: (name) => {
    if (name !== './format') throw new Error(`Unexpected import: ${name}`);
    return { fortalezaDateKey, LESSON_TIME_ZONE: 'America/Fortaleza' };
  },
});
assert.equal(datesModule.exports.lessonDate(), '2026-12-31');
assert.equal(datesModule.exports.lessonDate(1), '2027-01-01');
assert.equal(datesModule.exports.dayKey('2027-01-01T02:30:00Z'), '2026-12-31');
assert.deepEqual(Array.from(datesModule.exports.lastDays(2), (d) => d.key), ['2026-12-30', '2026-12-31']);
const now = Date.parse('2026-11-11T15:00:00Z'); // 12:00 in Fortaleza
assert.equal(formatRelativeStamp('2026-11-11T14:59:40Z', now), 'Agora');
assert.equal(formatRelativeStamp('2026-11-11T14:48:00Z', now), 'Há 12 min');
assert.equal(formatRelativeStamp('2026-11-11T11:00:00Z', now), 'Hoje, 08:00');
assert.equal(formatRelativeStamp('2026-11-11T02:30:00Z', now), 'Ontem, 23:30', 'Late-night UTC is still yesterday in Ceará');
assert.equal(formatRelativeStamp('2026-11-04T12:00:00Z', now), '4 de nov.');
assert.equal(formatRelativeStamp('2025-12-30T12:00:00Z', now), '30 de dez. de 2025');
assert.equal(formatLessonWhen('2026-11-11T20:00:00Z', now), 'hoje às 17:00');
assert.equal(formatLessonWhen('2026-11-12T12:00:00Z', now), 'amanhã às 09:00');
assert.equal(formatLessonWhen('2026-11-14T18:30:00Z', now), 'sáb., 14 de nov. às 15:30');

console.log('PASS: student screens use app titles, inbox/messenger rows, readable chat, action-first booking and Ceará-time stamps');

// The same historical accepted-offer notification must be accurate in validation mode.
const { notificationBody } = await import('../src/lib/notification-copy.ts');
const legacyOffer = {
  category: 'offer', title: 'Instrutor aceitou a aula',
  body: 'Sua solicitação foi aceita. Acesse para continuar o pagamento.',
  href: '/aluno/solicitacao/7f0c1d2e-3a4b-4c5d-8e9f-001122334455',
};
assert.equal(notificationBody(legacyOffer, true), 'Sua solicitação foi aceita. Acesse a reserva para confirmar a aula de validação, sem cobrança.');
assert.equal(notificationBody(legacyOffer, false), legacyOffer.body, 'Checkout mode retains its existing wording');
for (const patch of [{category:'booking'}, {title:'Outro aviso'}, {href:'/instrutor/solicitacao'}, {href:'/aluno/solicitacao/not-a-uuid'}, {body:'Texto novo'}]) {
  const notice = {...legacyOffer, ...patch};
  assert.equal(notificationBody(notice, true), notice.body, 'Unrelated notices must remain unchanged');
}
assert.ok(inbox.includes("notificationBody(n, area === 'aluno' && VALIDATION_WITHOUT_CHECKOUT)"));
console.log('PASS: accepted offer copy follows validation mode without changing historical rows or unrelated alerts');
