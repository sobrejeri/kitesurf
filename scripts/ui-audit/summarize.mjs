import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const by = (f) => r.filter(f);
console.log('total', r.length);
console.log('falhou ao abrir:', by((x) => x.fail).length);
console.log('tela de erro (boundary/5xx):', by((x) => x.boundary).length);
console.log('estouro lateral:', by((x) => x.overflow > 0).length, '| mobile', by((x) => x.overflow > 0 && x.vp === 'mobile').length, '| desktop', by((x) => x.overflow > 0 && x.vp === 'desktop').length);
console.log('alvos pequenos:', by((x) => x.small?.length).length, '| mobile', by((x) => x.small?.length && x.vp === 'mobile').length, '| desktop', by((x) => x.small?.length && x.vp === 'desktop').length);
console.log('erros de JS:', by((x) => x.jsErrors?.length).length);
console.log('redirecionadas para outra rota:', by((x) => x.final && x.final.split('?')[0] !== x.route).length);
const per = {}; for (const x of r) { per[x.area] ??= { rotas: 0, erro: 0, estouro: 0, pequenos: 0 }; const a = per[x.area]; a.rotas++; if (x.boundary || x.fail) a.erro++; if (x.overflow > 0) a.estouro++; if (x.small?.length) a.pequenos++; }
console.table(per);
if (process.argv[3] === 'detail') {
  for (const x of r.filter((x) => x.boundary || x.fail || x.overflow > 0)) console.log(x.area, x.vp, x.route, x.fail ?? '', x.boundary ? 'ERRO' : '', x.overflow > 0 ? 'overflow ' + x.overflow + ' ' + (x.wide ?? []).join(',') : '');
}
