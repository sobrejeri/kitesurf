import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as store from '../src/lib/public-store.ts';

const source = ts.transpileModule(readFileSync('src/app/escola/[slug]/store-client.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
function render(placePublicOrder) {
  const module = { exports: {} }; const transitions = [], errors = [], navigations = [];
  const cart = [{ key: 'p:one', kind: 'product', unit_id: 'u1', product_id: 'p1', qty: 1, label: 'Produto' }];
  const initial = [cart, true, true, null, 'Cliente', '88999990000', '']; let stateIndex = 0;
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const deps = {
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
    react: { useState() { const i = stateIndex++; return [initial[i], value => { if (i === 3) errors.push(value); }]; },
      useRef(value) { return { current: value }; }, useEffect() {}, useMemo(fn) { return fn(); },
      useTransition() { return [false, fn => transitions.push(Promise.resolve().then(fn))]; } },
    'next/navigation': { useRouter() { return { push(url) { navigations.push(url); } }; } },
    '@/app/actions/public-store': { placePublicOrder, loadFreeSlots() { throw Error('Unexpected slots'); } },
    '@/lib/public-store': store,
  };
  vm.runInNewContext(source, { module, exports: module.exports, require(id) { if (!(id in deps)) throw Error(id); return deps[id]; },
    sessionStorage: { removeItem() {} } });
  const tree = module.exports.StoreClient({ catalog: { store: { slug: 'loja-teste' }, units: [], services: [], products: [], rentals: [] } });
  const find = node => !node ? null : Array.isArray(node) ? node.map(find).find(Boolean)
    : node.type === 'button' && node.props.children === 'Enviar pedido' ? node : find(node.props?.children);
  const button = find(tree); assert.ok(button);
  return { click: button.props.onClick, transitions, errors, navigations };
}

let calls = 0, resolve;
const wait = new Promise(done => { resolve = done; });
const success = render(async () => { calls++; return wait; });
success.click(); success.click(); await Promise.resolve();
assert.equal(calls, 1, 'same-tick clicks must create only one request');
resolve({ ok: true, number: 'ORDER-1', token: 'secret' }); await Promise.all(success.transitions);
success.click(); await Promise.resolve(); assert.equal(calls, 1, 'success stays locked until navigation');
assert.equal(success.navigations.length, 1);

calls = 0;
const rejected = render(async () => { calls++; return { ok: false, error: 'Dados inválidos', retryable: true }; });
rejected.click(); await Promise.all(rejected.transitions); rejected.click(); await Promise.all(rejected.transitions);
assert.equal(calls, 2, 'an explicit rejection permits a corrected submission');

for (const response of [{ ok: false, error: 'Resultado incerto', retryable: false }, { ok: false, error: 'Resposta antiga' }]) {
  calls = 0;
  const unknown = render(async () => { calls++; return response; });
  unknown.click(); await Promise.all(unknown.transitions); unknown.click(); await Promise.resolve();
  assert.equal(calls, 1, 'uncertain RPC result or older action response stays locked');
}

calls = 0;
const uncertain = render(async () => { calls++; throw Error('Network response lost'); });
uncertain.click(); await Promise.all(uncertain.transitions); uncertain.click(); await Promise.resolve();
assert.equal(calls, 1, 'uncertain submission must not repeat blindly');
assert.match(uncertain.errors.at(-1), /Fale com a escola/);
assert.equal(uncertain.navigations.length, 0);
console.log('PASS: actual storefront submit handler blocks same-tick duplicates, holds unknown outcomes and unlocks explicit rejections');

/** Render the actual lesson component with controlled hook values, without a browser. */
function renderLesson({ instructors, date = '2027-02-01', previous = null, loadFreeSlots = async () => [] }) {
  const module = { exports: {} };
  const unit = { id: 'unit-a', name: 'Preá' };
  const service = { id: 'service-a', name: 'Aula', minutes: 120, units: [{ unit_id: unit.id, price_cents: 30000, instructors }] };
  const jsx = (type, props) => ({ type, props: props ?? {} });
  let lesson = false, stateIndex = 0;
  const effects = [], transitions = [], updates = [];
  const deps = {
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
    react: {
      useState(value) { const i = stateIndex++; return [lesson ? [unit.id, '', date, previous][i] : value, next => updates.push([i, next])]; },
      useRef(value) { return { current: value }; },
      useEffect(fn) { if (lesson) effects.push(fn); },
      useMemo(fn) { return fn(); },
      useTransition() { return [false, fn => transitions.push(Promise.resolve().then(fn))]; },
    },
    'next/navigation': { useRouter() { return { push() {} }; } },
    '@/app/actions/public-store': { placePublicOrder() { throw Error('Unexpected order'); }, loadFreeSlots },
    '@/lib/public-store': store,
  };
  vm.runInNewContext(source, { module, exports: module.exports, require(id) { if (!(id in deps)) throw Error(id); return deps[id]; } });
  const find = (node, predicate) => !node || typeof node !== 'object' ? null : Array.isArray(node)
    ? node.map(child => find(child, predicate)).find(Boolean) : predicate(node) ? node : find(node.props?.children, predicate);
  const root = module.exports.StoreClient({ catalog: { store: { slug: 'loja-teste' }, units: [unit], services: [service], products: [], rentals: [] } });
  const el = find(root, node => typeof node.type === 'function' && node.type.name === 'LessonCard');
  assert.ok(el, 'actual lesson card exists');
  lesson = true; stateIndex = 0;
  const tree = el.type(el.props);
  const cleanups = effects.map(fn => fn());
  return { tree, find: predicate => find(tree, predicate), transitions, updates, cleanup() { cleanups.forEach(fn => fn?.()); } };
}
const activeInstructor = [{ id: 'instructor-a', first_name: 'Instrutor' }];
let slotCalls = 0;
const noInstructor = renderLesson({ instructors: [], loadFreeSlots: async () => { slotCalls++; return []; } });
assert.equal(noInstructor.find(node => node.type === 'input' && node.props.type === 'date').props.disabled, true);
assert.ok(noInstructor.find(node => node.props.role === 'status'), 'absence of instructor is explained');
assert.ok(!noInstructor.find(node => node.props.children === 'Buscando horários…'));
assert.equal(noInstructor.transitions.length, 0);
assert.equal(slotCalls, 0);

const key = JSON.stringify(['loja-teste', 'unit-a', 'service-a', 'instructor-a', '2027-02-01']);
const staleSlots = renderLesson({ instructors: activeInstructor, previous: { key: 'previous-selection', slots: ['08:00'], failed: false }, loadFreeSlots: async input => {
  slotCalls++; assert.equal(input.instructor, 'instructor-a'); assert.equal(input.date, '2027-02-01'); return ['10:00'];
} });
assert.ok(!staleSlots.find(node => node.type === 'button' && node.props.children === '08:00'), 'a different selection cannot show old slots');
await Promise.all(staleSlots.transitions);
assert.equal(slotCalls, 1);
assert.equal(staleSlots.updates.at(-1)[1].key, key);
assert.equal(staleSlots.updates.at(-1)[1].slots[0], '10:00');
const matching = renderLesson({ instructors: activeInstructor, previous: { key, slots: ['10:00'], failed: false } });
assert.ok(matching.find(node => node.type === 'button' && node.props.children === '10:00'));
matching.cleanup(); await Promise.all(matching.transitions);
assert.equal(matching.updates.length, 0, 'unmounted effect never writes its result');

const failed = renderLesson({ instructors: activeInstructor, loadFreeSlots: async () => { throw Error('offline'); } });
await Promise.all(failed.transitions);
assert.equal(failed.updates.at(-1)[1].failed, true);
const failedView = renderLesson({ instructors: activeInstructor, previous: { key, slots: [], failed: true } });
assert.ok(failedView.find(node => typeof node.props.children === 'string' && node.props.children.includes('Não foi possível consultar os horários')));
failedView.cleanup(); await Promise.all(failedView.transitions);
console.log('PASS: lesson availability never queries without instructor, ignores stale slots and handles network failure');
