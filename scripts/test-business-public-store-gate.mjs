import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as store from '../src/lib/public-store.ts';
function load(path, deps) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText, { exports, process, require(name) { if (name in deps) return deps[name]; throw Error(name); } });
  return exports;
}
const feature = load('src/lib/business/public-store-feature.ts', {});
let clients = 0, cookies = 0, calls = 0;
const deps = {
  'server-only': {}, zod: { z: (await import('zod')).z },
  '@/lib/business/public-store-feature': feature,
  '@/lib/public-store': store,
  'next/headers': { async cookies() { cookies++; return { get() {} }; } },
  '@/lib/supabase/server': { async createSupabaseServerClient() { clients++; return { async rpc() { calls++; return { data: [], error: null }; } }; } },
};
const reads = load('src/lib/public-store-server.ts', deps);
const actions = load('src/app/actions/public-store.ts', deps);
const keys = ['NEXT_PUBLIC_VENTO_BUSINESS_CORE_ENABLED', 'NEXT_PUBLIC_VENTO_BUSINESS_PUBLIC_STORE_ENABLED'];
const previous = keys.map(key => process.env[key]);
const id = '11111111-1111-4111-8111-111111111111';
const input = { slug: 'loja-teste', customer: 'Cliente teste', phone: '88999990000',
  items: [{ kind: 'product', unit_id: id, product_id: id, qty: 1 }] };
try {
  for (const [core, publicStore] of [[undefined, undefined], ['false', 'true'], ['true', 'false'], ['true', undefined]]) {
    [core, publicStore].forEach((value, i) => { if (value === undefined) delete process.env[keys[i]]; else process.env[keys[i]] = value; });
    assert.equal(feature.businessPublicStoreEnabled(), false);
    assert.equal(await reads.readCatalog('loja-teste'), null);
    assert.equal(await reads.readOrder('PED-1', 'a'.repeat(64)), null);
    assert.equal((await reads.readStoreList()).length, 0);
    assert.equal((await reads.readMarketplace()).sources.length, 0);
    assert.equal((await reads.readMyOrders()).length, 0);
    assert.equal((await actions.placePublicOrder(input)).ok, false);
    assert.equal((await actions.cancelPublicOrder({ number: 'PED-1', token: 'a'.repeat(64), reason: 'Teste' })).ok, false);
    assert.equal((await actions.loadFreeSlots({})).length, 0);
    assert.equal(clients + cookies + calls, 0, 'disabled capabilities do not reach Auth, cookies, or RPC');
  }
  keys.forEach(key => { process.env[key] = 'true'; });
  assert.equal(feature.businessPublicStoreEnabled(), true);
  await reads.readStoreList(); assert.equal(calls, 1);
  await actions.placePublicOrder(input); assert.equal(calls, 2); assert.equal(cookies, 1);
  console.log('PASS: every public store read and action stays closed before both explicit gates, without database calls');
} finally { keys.forEach((key, i) => { if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i]; }); }

const coreFeature = load('src/lib/business/core-feature.ts', {});
for (const path of ['/admin/business','/admin/business/lojinha','/admin/empresas/123','/aluno/empresa','/instrutor/empresa/123/pagamentos','/afiliado/empresa','/api/business/payment-receipt']) {
  assert.equal(coreFeature.businessRouteKind(path), 'company', path);
}
for (const path of ['/escola','/escola/escola-teste-ventokite','/escola/pedido/123','/aluno/pedidos']) {
  assert.equal(coreFeature.businessRouteKind(path), 'store', path);
}
for (const path of ['/aluno/inicio','/aluno/aulas','/aluno/reservar','/aluno/conta','/instrutor/hoje','/instrutor/agenda','/admin/visao','/admin/reservas','/afiliado/inicio','/afiliado/divulgar','/api/version','/escolar','/admin/business-other']) {
  assert.equal(coreFeature.businessRouteKind(path), null, path);
}
const proxy = readFileSync('src/proxy.ts','utf8');
assert.match(proxy, /businessRouteKind\(pathname\)/);
assert.ok(proxy.indexOf('businessRouteKind(pathname)') < proxy.indexOf('createServerClient(supabaseConfig.url'), 'disabled business routes stop before auth and database');
assert.match(proxy,/status: 404, headers: \{ 'Cache-Control': 'no-store'/);
console.log('PASS: V1 hides business-only routes and preserves independent lessons, admin and affiliates');
