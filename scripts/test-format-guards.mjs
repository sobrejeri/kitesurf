import assert from 'node:assert/strict';
import { formatBps, formatMinutes, formatMoney } from '../src/lib/format.ts';

// Valor ausente nunca aparece como "NaN" (era o "NaN,NaN%" da home do Afiliado quando a taxa não chegava).
for (const bad of [undefined, null, Number.NaN, Number.POSITIVE_INFINITY, '10']) {
  assert.equal(formatBps(bad), '—', `formatBps(${String(bad)})`);
  assert.equal(formatMoney(bad), '—', `formatMoney(${String(bad)})`);
  assert.equal(formatMinutes(bad), '—', `formatMinutes(${String(bad)})`);
}
// O formato de sempre não muda.
assert.equal(formatBps(1000), '10%'); assert.equal(formatBps(550), '5,5%'); assert.equal(formatBps(525), '5,25%'); assert.equal(formatBps(0), '0%');
assert.match(formatMoney(60000), /600,00/); assert.match(formatMoney(5), /0,05/); assert.match(formatMoney(0), /0,00/);
assert.equal(formatMinutes(90), '1h 30min'); assert.equal(formatMinutes(120), '2h'); assert.equal(formatMinutes(30), '30min'); assert.equal(formatMinutes(0), '0min');
console.log('PASS: display helpers never show NaN and keep their formats (1h 30min, cents to reais, basis points)');
