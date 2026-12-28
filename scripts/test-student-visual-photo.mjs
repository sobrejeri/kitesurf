import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Visual language of the student app ("Praia clara"): one light theme, one
// type pair, one lime action colour and real photographs.
const read = (p) => readFileSync(p, 'utf8');
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const css = read('src/app/globals.css');
const block = css.split(/^\.theme-aluno,?[^{]*\{/m)[1]?.split('\n}')[0] ?? '';
const token = (name) => block.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})\\b`, 'i'))?.[1]
  ?? css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})\\b`, 'i'))?.[1];

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
for (const [ink, paper] of [
  ['ink', 'canvas'], ['ink', 'surface'], ['muted', 'canvas'], ['muted', 'surface'], ['label', 'surface'],
  ['brand', 'canvas'], ['brand', 'surface'], ['brand', 'brand-soft'], ['on-brand', 'brand'], ['ink', 'aluno-lime'],
  ['success', 'success-soft'], ['warning', 'warning-soft'], ['danger', 'surface'],
]) {
  const [a, b] = [token(ink), token(paper)];
  assert.ok(a && b, `tokens ${ink} / ${paper} must be defined as hex`);
  assert.ok(contrast(a, b) >= 4.5, `${ink} on ${paper} has contrast ${contrast(a, b).toFixed(2)}, below 4.5`);
}

// A single sheet: no second version of a screen per device, and no return of the old themes.
const sheets = walk('src/app/aluno').filter((p) => p.endsWith('.css'));
assert.deepEqual(sheets, ['src/app/aluno/aluno.css'], 'The student app has one stylesheet');
const sources = [...walk('src/app/aluno'), ...walk('src/components')].filter((p) => p.endsWith('.tsx'));
for (const path of sources) {
  assert.doesNotMatch(read(path), /theme-beach|theme-mar-profundo|kite-m3-|kite-modelo3|vento-pc-|vento-voucher-/, `${path} still uses a retired theme`);
}
const layout = read('src/app/aluno/layout.tsx');
assert.match(layout, /Archivo/); assert.match(layout, /Figtree/);

// Photos are real raster files, and the logo keeps its alpha channel.
for (const name of ['kite-lesson.webp', 'prea-coast.webp']) {
  const bytes = readFileSync('public/images/' + name);
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', name); assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', name);
  assert.ok(bytes.length > 60_000, name + ' must keep its detail');
}
assert.ok(!existsSync('public/images/kite-modelo3.svg'), 'The old kite vector should not be used');
const logoPng = readFileSync('public/images/ventokite-logo-transparente.png');
assert.equal(logoPng.toString('hex', 0, 8), '89504e470d0a1a0a', 'The shared official logo must remain a real PNG');
assert.equal(logoPng[25], 6, 'The official logo must use RGBA PNG pixels with a real alpha channel');
const brandRule = css.split('.vento-official-logo {')[1]?.split('}')[0] ?? '';
assert.ok(brandRule.includes('background: transparent') && brandRule.includes('box-shadow: none'),
  'The shared logo must never be presented on an artificial white rectangle');

// The visual work must not replace data-bound progress, booking and chat actions.
const dashboard = read('src/components/student/home-dashboard.tsx');
assert.ok(dashboard.includes('studentHomeSummary(bookings, now)') &&
  dashboard.includes('lessonEvolutionHref(current.booking.id, current.meeting.id)') &&
  dashboard.includes('/aluno/atendimento/'));
const auth = read('src/components/auth/area-auth.tsx');
assert.ok(auth.includes('<StudentAuthFrame') &&
  auth.includes('name="kiteLevel" required defaultValue=""') && auth.includes('minLength={8}'),
  'Student signup must keep its required fields');
console.log('PASS: student visual language, contrast and real photographs');
