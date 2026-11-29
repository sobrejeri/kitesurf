import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const jsx = require('react/jsx-runtime');
let slots = [], cursor = 0, requests = [], complete;
const hooks = {
  useRef(value) { const i = cursor++; return slots[i] ??= { current: value }; },
  useState(value) { const i = cursor++; if (!(i in slots)) slots[i] = value; return [slots[i], next => { slots[i] = next; }]; },
};
const exports = {};
vm.runInNewContext(ts.transpileModule(readFileSync('src/components/payment-receipt-upload.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports, encodeURIComponent,
  FormData: class { set() {} },
  fetch(url, options) { requests.push({ url, options }); return new Promise(resolve => { complete = resolve; }); },
  require(name) {
    if (name === 'react') return hooks;
    if (name === 'react/jsx-runtime') return jsx;
    if (name === '@/components/payment-receipt-download') return { PaymentReceiptDownload: 'download' };
    throw Error(name);
  },
});
const props = { paymentId: '11111111-1111-4111-8111-111111111111', area: 'afiliado' };
const render = () => { cursor = 0; return exports.PaymentReceiptUpload(props); };
let resets = 0;
const event = { preventDefault() {}, currentTarget: { reset() { resets++; } } };
let tree = render();
const first = tree.props.onSubmit(event);
await tree.props.onSubmit(event);
assert.equal(requests.length, 1, 'two immediate submits send only one request before rerender');
assert.match(requests[0].url, /area=afiliado/);
assert.equal(requests[0].options.method, 'POST');
complete({ ok: true, async json() { return { ok: true }; } });
await first;
assert.equal(resets, 1);
tree = render();
assert.equal(tree.type, 'div', 'successful upload removes the submission form');
assert.equal(tree.props.children[1].props.paymentId, props.paymentId);
assert.equal(tree.props.children[1].props.area, 'afiliado');

slots = []; requests = []; resets = 0;
tree = render();
const failure = tree.props.onSubmit(event);
complete({ ok: false, async json() { return { error: 'Arquivo já existe.' }; } });
await failure;
tree = render();
assert.equal(tree.type, 'form');
assert.equal(resets, 0, 'failed upload preserves the file selection');
assert.equal(tree.props.children.at(-1).props.children, 'Arquivo já existe.');
const retry = tree.props.onSubmit(event);
assert.equal(requests.length, 2, 'a definitive failure permits another submission');
complete({ ok: true, async json() { throw Error('unreadable response'); } });
await retry;
tree = render();
assert.match(tree.props.children.at(-1).props.children, /Não foi possível confirmar o envio/);
console.log('PASS: receipt form immediate duplicate guard, correct session area, success download and failure feedback');
