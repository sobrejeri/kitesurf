import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The student phone app bar used to float over the page, and secondary pages
// were drawn under the logo and the back button (reproduced on iPhone width).
// It is now part of the page flow: sticky and solid. No page has to clear it,
// as long as it never goes back to being absolute or fixed.
const shell = readFileSync('src/components/shells.tsx', 'utf8');
const student = shell.slice(shell.indexOf('export function StudentShell('), shell.indexOf('export interface WorkspaceNavItem'));
const bar = student.match(/<header className="([^"]+)">/)?.[1] ?? '';
assert.match(bar, /\bsticky\b/, 'The app bar must stay in the page flow');
assert.doesNotMatch(bar, /\b(?:absolute|fixed)\b/, 'A floating bar would cover the title of every page');
assert.match(bar, /\bpt-safe\b/, 'The bar must add the iPhone safe area');
assert.match(bar, /\bbg-aluno-bar\b/, 'The white and lime logo needs the solid dark bar behind it');
assert.match(bar, /\blg:hidden\b/, 'The bar leaves where the sidebar takes over');
assert.match(student, /<aside [^>]*\bhidden\b[^>]*\blg:flex\b/, 'The sidebar starts at the same width');
assert.match(student, /className="lg:pl-\[248px\]"/, 'The content clears the 248px sidebar');
assert.match(student, /w-\[248px\]/);
assert.ok(student.indexOf('<header') < student.indexOf('<StudentSwipePager'), 'The bar comes before the page content');

// The scroll target of the selected reservation must clear the sticky bar.
const evolution = readFileSync('src/app/aluno/(app)/evolucao/page.tsx', 'utf8');
for (const [, step] of evolution.matchAll(/scroll-mt-(\d+)/g)) {
  assert.ok(Number(step) * 4 >= 64, `scroll-mt-${step} leaves the heading under the 64px bar`);
}
console.log('PASS: student pages start below a solid app bar in the page flow');
