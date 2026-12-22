import assert from 'node:assert/strict';
import { visibleRefresh } from '../src/lib/visible-refresh.ts';
globalThis.window = new EventTarget();
globalThis.document = Object.assign(new EventTarget(),{ visibilityState:'visible' });
Object.defineProperty(navigator,'onLine',{value:true,writable:true});
const timers = new Map();
let serial=0;
globalThis.setTimeout = callback => {timers.set(++serial,callback);return serial;};
globalThis.clearTimeout = id => timers.delete(id);
const signals=[],resolve=[];
const stop = visibleRefresh(signal => new Promise(done=>{signals.push(signal);resolve.push(done);}),3000);
const emit = name => window.dispatchEvent(new Event(name));
emit('focus');emit('pageshow');
assert.equal(signals.length,1);
navigator.onLine=false;emit('offline');
assert.ok(signals[0].aborted);
emit('focus');assert.equal(signals.length,1);
navigator.onLine=true;emit('online');
assert.equal(signals.length,2);
resolve[0]();await Promise.resolve();
assert.equal(timers.size,1,'the replacement read keeps its own deadline');
resolve[1]();await Promise.resolve();
assert.equal(timers.size,1);
document.visibilityState='hidden';
document.dispatchEvent(new Event('visibilitychange'));
assert.equal(timers.size,0);
document.visibilityState='visible';emit('pageshow');
assert.equal(signals.length,3);
stop();resolve[2]();await Promise.resolve();
emit('online');emit('focus');
assert.ok(signals[2].aborted);
assert.equal(signals.length,3);
assert.equal(timers.size,0);
let tries=0;
const dispose=visibleRefresh(async()=>{tries++;throw new Error('offline');},30000,false);
assert.equal(tries,0);
emit('online');await Promise.resolve();await Promise.resolve();
assert.equal(tries,1);assert.equal(timers.size,1);
dispose();assert.equal(timers.size,0);
console.log('PASS: chat and inbox reconnect, deduplicate concurrent signals, abort stale reads and clean up');

const changes = new EventTarget();
const notify = () => changes.dispatchEvent(new Event('change'));
const reads = [];
const drain = visibleRefresh(signal => new Promise(done => reads.push({signal,done})),3000,true,changes);
function fireOnlyTimer(){
  assert.equal(timers.size,1);
  const [id,fn]=[...timers][0];
  timers.delete(id);
  fn();
}
notify();notify();
assert.equal(reads.length,1);
reads[0].done();await Promise.resolve();
fireOnlyTimer();
assert.equal(reads.length,2,'confirmed deliveries share a single follow-up');
fireOnlyTimer();
assert.ok(reads[1].signal.aborted,'stalled read expires');
fireOnlyTimer();
assert.equal(reads.length,3,'polling resumes even if the old fetch never settles');
reads[1].done();await Promise.resolve();
assert.equal(timers.size,1);
navigator.onLine=false;emit('offline');notify();
assert.equal(timers.size,0);
navigator.onLine=true;emit('online');
assert.equal(reads.length,4);
drain();notify();emit('focus');
assert.equal(reads.length,4);
assert.equal(timers.size,0);
console.log('PASS: coalesced delivery refresh, timeouts, stale response, offline cleanup');

// Exercise the real notification component with controlled router and React hooks.
{
  const {default:compiler}=await import('typescript');
  const {runInNewContext}=await import('node:vm');
  const {readFileSync}=await import('node:fs');
  const component=readFileSync(new URL('../src/components/inbox-refresh.tsx',import.meta.url),'utf8');
  const code=compiler.transpileModule(component,{compilerOptions:{
    module:compiler.ModuleKind.CommonJS, target:compiler.ScriptTarget.ES2022, jsx:compiler.JsxEmit.ReactJSX
  }}).outputText;
  const exports={};
  let refreshes=0,changesSeen=0,subscribe,mount;
  const hooks={
    useSyncExternalStore(fn,read,server){
      subscribe=fn;
      assert.equal(server(),false);
      return read();
    },
    useEffect(fn){mount=fn;},
  };
  const deps={
    react:hooks,'react/jsx-runtime':{jsx:(tag,props)=>({tag,props})},
    'next/navigation':{useRouter:()=>({refresh:()=>{refreshes++;}})},
    '@/lib/visible-refresh':{visibleRefresh},
  };
  runInNewContext(code,{exports,window,navigator,require:id=>{assert.ok(id in deps);return deps[id];}});
  const render=exports.InboxRefresh;
  assert.equal(render(),null);
  const unsubscribe=subscribe(()=>{changesSeen++;});
  const unmount=mount();
  assert.equal(timers.size,1);
  navigator.onLine=false;emit('offline');
  assert.equal(render().props.role,'status');
  assert.match(render().props.children,/Sem conexão/);
  assert.equal(timers.size,0);
  document.visibilityState='hidden';
  navigator.onLine=true;emit('online');emit('pageshow');
  assert.equal(refreshes,0);
  assert.equal(render(),null);
  document.visibilityState='visible';
  document.dispatchEvent(new Event('visibilitychange'));
  emit('focus');
  await Promise.resolve();
  assert.equal(refreshes,1);
  assert.equal(changesSeen,2);
  unsubscribe();unmount();
  navigator.onLine=false;emit('offline');navigator.onLine=true;emit('online');
  assert.equal(refreshes,1);
  assert.equal(changesSeen,2);
  assert.equal(timers.size,0);
  console.log('PASS: inbox offline status, hidden tab, reconnect and listener cleanup');
}
