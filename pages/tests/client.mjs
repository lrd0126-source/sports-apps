import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const load=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const nodes={},storage=new Map();
let full=false;
const node=k=>nodes[k]??={value:'',textContent:'',style:{},children:[{},{},{style:{}}],lastChild:{},append(){},addEventListener(){},setAttribute(){},classList:{toggle(){},add(){},remove(){},contains(){return false}}};
const world=vm.createContext({
  console,structuredClone,Blob,Response,DecompressionStream,CompressionStream,atob,btoa,
  crypto,confirm:()=>true,alert:()=>{},location:{hash:''},
  setInterval(){},clearInterval(){},clearTimeout(){},setTimeout(){},queueMicrotask,
  window:{addEventListener(){}},navigator:{},
  document:{createElement:()=>node('div'),getElementById:node,querySelector:node,querySelectorAll:()=>[],addEventListener(){},body:node('body')},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>{if(full)throw Error('full');storage.set(k,v)}},
  ResizeObserver:class{observe(){}},requestAnimationFrame(){},sessionStorage:{getItem(){return null}}
});
const wallet=load('wallet/public/index.html').split('<script>')[1].split('</script>')[0].replace('if (requireStorage()) {','if(!requireStorage()) throw Error();').trimEnd().slice(0,-1);
const run=src=>vm.runInContext(src,world);
run(wallet);
for(let i=0;i<480;i++){
  const m=run("moveMonth('2020-01',"+i+")");
  assert.equal(run("cycle(payday('"+m+"'))"),m);
  assert.equal(run("cycle(previousDay(payday('"+m+"')))===moveMonth('"+m+"',-1)"),true);
}
run("ym='2026-12';shift(0);changePay('2026-12-10');$('date').value='2026-12-11';setNum(1100000);$('save').onclick();shift(1);setCarry(true)");
assert.equal(node('balance').textContent,'−100,000원');
assert.equal(node('fill').style.width,'0%');
run('shift(1);setCarry(true)');
assert.equal(node('balance').textContent,'400,000원');
const saved=run('JSON.stringify(backup())');
storage.clear();
run('mergeLedger('+saved+');mergeLedger('+saved+')');
assert.deepEqual(JSON.parse(run('JSON.stringify(backup())')),JSON.parse(saved));
assert.throws(()=>run('mergeLedger([{id:"a",date:"2027-02-29",cat:0,num:10}])'));
full=true;
run("setNum(1000);$('save').onclick()");
assert.deepEqual(JSON.parse(run('JSON.stringify(backup())')),JSON.parse(saved));
assert.equal(run('num'),1000);
full=false;
console.log('Wallet: 480 date boundaries, negative carry chain, backup restore, duplicate, invalid date, quota passed');
const lift=load('liftlog/public/src/lift.js');
const expose=`
globalThis.logic={mergeData,parse,pack,unpack,buildWorkout,PROGRAMS,elapsed,cache,lsSave,
  setProgram(program){S.program=program},setState(s){S=s;ready=true},state:()=>S,
  flags:()=>({localOK,stale,blocked}),staleTab};
}`;
run('(()=>{'+lift.slice(0,lift.lastIndexOf('  boot().catch'))+expose+'})()');
const L=world.logic;
const workout=(id,start)=>({id,title:'테스트',start,exercises:[{ex:'bench',sets:[{w:60,r:10,done:true}]}]});
const base={workouts:[workout('a',100)],custom:[]};
const left={...base,workouts:[...base.workouts,workout('b',300)]};
const right={...base,workouts:[...base.workouts,workout('c',200)]};
const both=L.mergeData(base,left,right);
assert.equal(both.issues.length,0);
assert.equal(both.data.workouts.map(w=>w.id).join(''),'bca');
const deleted={...base,workouts:[],trash:[{workout:base.workouts[0],removed:Date.now()}]};
const edit={...base,workouts:[workout('a',500)]};
assert.equal(L.mergeData(base,edit,deleted).issues.length,1);
assert.equal(L.mergeData(base,edit,deleted,'local').data.workouts[0].start,500);
assert.equal(L.mergeData(base,edit,deleted,'remote').data.trash.length,1);
assert.equal(L.elapsed({start:100,pausedMs:50,pausedAt:600}),450);
assert.equal(L.elapsed({start:100,end:200,durationMs:50}),50);
assert.throws(()=>L.parse(JSON.stringify({...base,workouts:[workout('a',1),workout('a',2)]})));
assert.equal(L.parse(JSON.stringify({...base,workouts:[workout('a',1),workout('a',1)]})).workouts.length,1);
assert.throws(()=>L.parse('{"workouts":[null],"custom":[]}'));
let days=0;
for(const p of L.PROGRAMS){
  L.setProgram({pid:p.id,weights:Object.fromEntries(p.inputs.map(i=>[i.key,i.value])),pos:0,fails:{},done:0});
  for(let i=0;i<p.days.length;i++){
    const active=L.buildWorkout(i);
    const round=await L.unpack(await L.pack(JSON.stringify({...L.state(),active})));
    assert.equal(round.active.exercises.length,p.days[i].ex.length);
    days++;
  }
}
L.setState(base);
full=true;
L.lsSave();
assert(!L.flags().localOK);
full=false;
L.lsSave();
assert(L.flags().localOK);
storage.set('liftlog.guest.v2','newer record');
assert.equal(L.cache(),false);
assert(L.flags().stale && L.flags().blocked);
assert.equal(storage.get('liftlog.guest.v2'),'newer record');
console.log('LiftLog: '+L.PROGRAMS.length+' programs, '+days+' days; conflict, dedup, pause, storage retry and stale-tab protection passed');
