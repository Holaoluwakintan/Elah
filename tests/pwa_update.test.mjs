import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadSw(){
  const handlers={};let skipped=false,claimed=false;const deleted=[];
  const cache={addAll:async()=>{},add:async()=>{},keys:async()=>[],put:async()=>{},match:async()=>null};
  const self={addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{skipped=true},clients:{claim:async()=>{claimed=true}},location:{origin:'https://elah.test'}};
  const currentCache=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8').match(/const CACHE = '([^']+)'/)[1];
  const caches={open:async()=>cache,keys:async()=>[currentCache,'old-cache'],delete:async k=>{deleted.push(k);return true},match:async()=>null};
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{self,caches,URL,Request:class{constructor(url,opts){this.url=url;this.cache=opts&&opts.cache}},fetch:async()=>({status:200})});
  return {handlers,state:()=>({skipped,claimed,deleted})};
}
const event=()=>{let p;return {waitUntil:x=>p=x,done:()=>p};};

test('PWA update: install waits, SKIP_WAITING activates, old caches cleared',async()=>{
  const {handlers,state}=loadSw();
  let e=event();handlers.install(e);await e.done();
  assert.equal(state().skipped,false,'install must not skipWaiting mid-battle');
  handlers.message({data:{type:'SKIP_WAITING'}});
  assert.equal(state().skipped,true);
  e=event();handlers.activate(e);await e.done();
  assert.deepEqual(state().deleted,['old-cache']);
  assert.equal(state().claimed,true);
});

test('PWA shell: lazy net.js is not critical precache; update prompt wired',()=>{
  const sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
  const precache=sw.match(/const PRECACHE = \[([\s\S]*?)\];/)[1];
  assert.ok(!precache.includes('net.js'));
  const pwa=fs.readFileSync(new URL('../js/pwa.js',import.meta.url),'utf8');
  assert.match(pwa,/SKIP_WAITING/);assert.match(pwa,/controllerchange/);assert.match(pwa,/updatefound/);
});
