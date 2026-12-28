// Lista as rotas estáticas (sem parâmetro) de cada app a partir do sistema de arquivos.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = new URL('../../src/app', import.meta.url).pathname;
const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : n === 'page.tsx' ? [p] : []; });
const routeOf = (file) => '/' + file.replace(ROOT + '/', '').replace(/\/page\.tsx$/, '').split('/').filter((s) => !/^\(.*\)$/.test(s)).join('/');
export const routes = (area) => walk(join(ROOT, area)).map(routeOf).filter((r) => !r.includes('[')).sort();
if (process.argv[1]?.endsWith('routes.mjs') && process.argv[2]) console.log(routes(process.argv[2]).join('\n'));
