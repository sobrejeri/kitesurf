import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as schedule from '../src/lib/student-schedule.ts';
import * as kite from '../src/lib/kite-steps.ts';
import * as prices from '../src/lib/level-prices.ts';

// Run actual handlers with controlled hooks and DOM refs. No backend or network.
const state=[], events=[];
let cursor, effects, nodes, submissions=0;
const react={
  useState(value){
    const i=cursor++;
    if(!(i in state))state[i]=value;
    return [state[i], next=>{state[i]=typeof next==='function'?next(state[i]):next;}];
  },
  useRef(value){return state[cursor++]??={current:value};},
  useEffect(fn){effects.push(fn);},
  useActionState(fn){return [{},fn,false];},
};
const jsx=(type,props)=>({type,props});
const modules={
  react,'react/jsx-runtime':{jsx,jsxs:jsx},
  '@/app/actions/booking':{createBooking(){submissions++;}},
  '@/lib/booking-mode':{VALIDATION_WITHOUT_CHECKOUT:true},
  '@/lib/data-labels':{LEVEL_LABELS:{first_time:'Iniciante'}},
  '@/lib/student-schedule':schedule,'@/lib/kite-steps':kite,'@/lib/level-prices':prices,
  '@/lib/format':{formatMoney:n=>'BRL'+n,LESSON_UTC_OFFSET:'-03:00'},
  '@/data/demo':{LANGUAGES:['Português']},'../icon':{},'../ui':{Button:'button'},
  './lesson-date-picker':{LessonDatePicker:'picker'}
};
const source=readFileSync(new URL('../src/components/student/lesson-builder.tsx',import.meta.url),'utf8');
const exports={};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX
}}).outputText,{exports,require:id=>{assert.ok(id in modules,id);return modules[id];}});
function visit(n){
  if(Array.isArray(n))return n.forEach(visit);
  if(!n?.props)return;
  nodes.push(n);
  const {ref,id,children}=n.props;
  if(ref)ref.current={focus:()=>events.push('focus '+(id||n.type)),scrollIntoView:()=>events.push('scroll '+(id||n.type))};
  visit(children);
}
function render(){
  cursor=0;effects=[];nodes=[];
  visit(exports.LessonBuilder({
    defaults:{beachId:'a',level:'first_time',language:'Português',date:'2099-02-02',hours:4,preferredInstructorId:null},
    beaches:[{id:'a',name:'Preá'}],studentLevel:'first_time',occupiedSlots:[],
    quotes:[{hours:4,hourly_rate_cents:10000,total_cents:40000,transport_hourly_cents:2000,transport_cents:8000,total_with_transport_cents:48000}]
  }));
  effects.forEach(fn=>fn());
}
const button=label=>nodes.find(n=>n.type==='button'&&[n.props.children].flat().includes(label)).props;
const field=name=>nodes.find(n=>n.props.name===name).props.value;
render();
button('Adicionar encontro').onClick();render();
assert.equal(button('Continuar').disabled,true);
nodes.find(n=>n.type==='picker').props.onChange('2099-02-03');render();
nodes.find(n=>n.props.type==='time').props.onChange({target:{value:'11:30'}});render();
nodes.find(n=>n.props.type==='checkbox').props.onChange({target:{checked:true}});render();
const saved=field('meetings');
assert.deepEqual(JSON.parse(saved),[{date:'2099-02-02',start:'09:00',hours:3},{date:'2099-02-03',start:'11:30',hours:1}]);
for(let i=0;i<2;i++){
  assert.equal(button('Continuar').disabled,false);
  assert.ok(!nodes.some(n=>n.props.type==='submit'));
  button('Continuar').onClick();render();
  assert.deepEqual(events.slice(-2),['focus lesson-review-title','scroll lesson-review-title']);
  assert.equal(field('meetings'),saved);
  assert.equal(field('transport'),'yes');
  assert.ok(nodes.some(n=>n.props.children==='BRL48000'));
  assert.equal(submissions,0);
  if(!i){button('Voltar e editar aula').onClick();render();assert.equal(events.at(-1),'scroll ol');}
}
assert.equal(nodes.filter(n=>n.props.type==='submit').length,1);
assert.equal(button('Confirmar e buscar instrutor').disabled,false);
nodes.find(n=>n.type==='form').props.action();
assert.equal(submissions,1);
console.log('PASS: 4h, duplicate day, review focus, transport, return, one explicit confirmation');
