import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bookingBalanceMinutes, bookingIsFinished } from '../src/lib/booking-cycle.ts';

const meeting = (status, minutes, done_minutes = 0) => ({ status, minutes, done_minutes });

const balanceCases = [
  {
    name: '4h with 225 minutes recorded leaves exactly 15 for a make-up',
    booking: { total_hours: 4, booking_meetings: [meeting('done', 120, 120), meeting('done', 120, 105)] },
    expected: 15,
  },
  {
    name: 'fully delivered leaves no balance',
    booking: { total_hours: 2, booking_meetings: [meeting('done', 60, 60), meeting('done', 60, 60)] },
    expected: 0,
  },
  {
    name: 'a short record leaves the unrecorded minutes',
    booking: { total_hours: 2, booking_meetings: [meeting('done', 120, 90)] },
    expected: 30,
  },
  {
    name: '4h split into two meetings with first 90 of 120 delivered leaves 30 minutes unallocated',
    booking: { total_hours: 4, booking_meetings: [meeting('done', 120, 90), meeting('scheduled', 120)] },
    expected: 30,
  },
  {
    name: '90 delivered and 30 make-up scheduled reserves the remaining balance',
    booking: { total_hours: 2, booking_meetings: [meeting('done', 120, 90), meeting('scheduled', 30)] },
    expected: 0,
  },
  {
    name: '90 delivered and 30 make-up in progress cannot be booked again',
    booking: { total_hours: 2, booking_meetings: [meeting('done', 120, 90), meeting('in_progress', 30)] },
    expected: 0,
  },
  {
    name: '90 delivered plus 30 recorded completes exactly 120 without extra billing',
    booking: { total_hours: 2, booking_meetings: [meeting('done', 120, 90), meeting('done', 30, 30)] },
    expected: 0,
  },
  {
    name: 'cancelled 30-minute make-up returns 30 to balance',
    booking: { total_hours: 2, booking_meetings: [meeting('done', 120, 90), meeting('cancelled', 30)] },
    expected: 30,
  },
  {
    name: '4h in two meetings remains fully allocated before either meeting',
    booking: { total_hours: 4, booking_meetings: [meeting('scheduled', 120), meeting('scheduled', 120)] },
    expected: 0,
  },
  {
    name: 'scheduled minutes are still allocated, not balance',
    booking: { total_hours: 2, booking_meetings: [meeting('done', 60, 45), meeting('scheduled', 60)] },
    expected: 15,
  },
  {
    name: 'an in-progress meeting holds its minutes',
    booking: { total_hours: 2, booking_meetings: [meeting('in_progress', 120)] },
    expected: 0,
  },
  {
    name: 'cancelled minutes return to the balance',
    booking: { total_hours: 2, booking_meetings: [meeting('done', 60, 60), meeting('cancelled', 60)] },
    expected: 60,
  },
  {
    name: 'balance never goes negative',
    booking: { total_hours: 1, booking_meetings: [meeting('done', 60, 60), meeting('done', 30, 30)] },
    expected: 0,
  },
];

for (const { name, booking, expected } of balanceCases) {
  assert.equal(bookingBalanceMinutes(booking), expected, name);
}

const finishedCases = [
  {
    name: 'completed is always finished',
    booking: { status: 'completed', total_hours: 2, booking_meetings: [meeting('done', 120, 90)] },
    expected: true,
  },
  {
    name: 'confirmed and fully delivered is finished',
    booking: { status: 'confirmed', total_hours: 2, booking_meetings: [meeting('done', 60, 60), meeting('done', 60, 60)] },
    expected: true,
  },
  {
    name: 'confirmed with a balance is NOT finished',
    booking: { status: 'confirmed', total_hours: 2, booking_meetings: [meeting('done', 120, 90)] },
    expected: false,
  },
  {
    name: 'confirmed 90 delivered and 30 make-up scheduled is NOT finished',
    booking: { status: 'confirmed', total_hours: 2, booking_meetings: [meeting('done', 120, 90), meeting('scheduled', 30)] },
    expected: false,
  },
  {
    name: 'confirmed 90 delivered and 30 make-up recorded IS finished',
    booking: { status: 'confirmed', total_hours: 2, booking_meetings: [meeting('done', 120, 90), meeting('done', 30, 30)] },
    expected: true,
  },
  {
    name: 'confirmed 90 delivered and cancelled make-up is NOT finished',
    booking: { status: 'confirmed', total_hours: 2, booking_meetings: [meeting('done', 120, 90), meeting('cancelled', 30)] },
    expected: false,
  },
  {
    name: 'confirmed with a scheduled meeting is NOT finished',
    booking: { status: 'confirmed', total_hours: 2, booking_meetings: [meeting('done', 60, 60), meeting('scheduled', 60)] },
    expected: false,
  },
  {
    name: 'awaiting payment is never finished',
    booking: { status: 'awaiting_payment', total_hours: 1, booking_meetings: [meeting('scheduled', 60)] },
    expected: false,
  },
];

for (const { name, booking, expected } of finishedCases) {
  assert.equal(bookingIsFinished(booking), expected, name);
}

// The native numeric input uses min as its step base. Match the server rule:
// every whole minute from 1 through the available balance is selectable.
const panel = readFileSync(new URL('../src/components/balance-meeting-panel.tsx', import.meta.url), 'utf8');
const minutesInput = panel.match(/<input\b[^>]*\bname="minutes"[^>]*>/)?.[0];
assert.ok(minutesInput, 'student make-up form has a minutes input');
assert.match(minutesInput, /\btype="number"/);
assert.match(minutesInput, /\bmin=\{1\}/);
assert.match(minutesInput, /\bmax=\{balanceMinutes\}/);
assert.match(minutesInput, /\bstep=\{1\}/);
assert.match(minutesInput, /\bdefaultValue=\{balanceMinutes\}/);

console.log(`Booking balance: all ${balanceCases.length + finishedCases.length} scenarios passed`);
