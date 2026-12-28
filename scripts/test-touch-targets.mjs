import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Trava estática de alvos de toque: nenhum controle pode ter altura de celular abaixo de 44px.
// Alturas menores só valem com prefixo de tela larga (md:min-h-9 etc.). A auditoria completa em navegador
// (rotas x perfis x celular e PC) roda fora do CI; esta trava impede a regressão mais comum.
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : /\.(tsx|ts)$/.test(n) ? [p] : []; });
// Classe isolada min-h-1..10 (<= 40px), com ou sem !, e sem prefixo de tela (md:, lg:, sm:...).
const BAD_TOKEN = /^!?min-h-(?:[1-9]|10)$/;
// Selos de status não são controles (não recebem toque): <span ...> e as classes statusStyles[...].
const NOT_A_CONTROL = ['<span', 'statusStyles['];
const offenders = [];
for (const file of [...walk('src/components'), ...walk('src/app')]) {
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    const hit = line.split(/[\s"'`{}]+/).some((token) => BAD_TOKEN.test(token));
    if (hit && !NOT_A_CONTROL.some((m) => line.includes(m))) offenders.push(`${file}:${i + 1}`);
  });
}
assert.deepEqual(offenders, [], `controles com altura de celular abaixo de 44px (use min-h-11 md:min-h-N):\n${offenders.join('\n')}`);

const ui = readFileSync('src/components/ui.tsx', 'utf8');
assert.match(ui, /size === 'sm' \? 'min-h-11 /, 'botão compacto: 44px no celular');
assert.doesNotMatch(readFileSync('src/components/business/shell.tsx', 'utf8'), /grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-label/, 'sino do Business com 44px no celular');
console.log('PASS: no phone control below the 44px touch target');
