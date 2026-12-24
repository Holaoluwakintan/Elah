import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { stampSwCache } = createRequire(import.meta.url)('../scripts/sw_cache.js');

function loadSw(){
  const handlers={};let skipped=false,claimed=false;const deleted=[];
  const cache={addAll:async()=>{},add:async()=>{},keys:async()=>[],put:async()=>{throw new Error('nav must not write versioned cache')},match:async req=>String(req&&req.url||req).includes('index.html')?{status:200,body:'cached-shell'}:null};
  const self={addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{skipped=true},clients:{claim:async()=>{claimed=true}},location:{origin:'https://elah.test'}};
  const currentCache=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8').match(/const CACHE = '([^']+)'/)[1];
  const caches={open:async()=>cache,keys:async()=>[currentCache,'elah-old-cache','other-app-cache'],delete:async k=>{deleted.push(k);return true},match:async()=>null};
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{self,caches,URL,Request:class{constructor(url,opts){this.url=url;this.cache=opts&&opts.cache}},fetch:async()=>({status:200,body:'network'}),Response:{error:()=>({status:0})}});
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
  assert.deepEqual(state().deleted,['elah-old-cache'],'only own elah-* caches are deleted on a shared origin');
  assert.equal(state().claimed,true);
});

test('PWA navigation: shell is cache-first (update contract, no version mixing)',async()=>{
  const {handlers}=loadSw();
  let responded;
  handlers.fetch({request:{method:'GET',mode:'navigate',url:'https://elah.test/index.html'},respondWith:p=>responded=p});
  const res=await responded;
  assert.equal(res.body,'cached-shell','new deploy HTML must wait for the update prompt');
});

test('PWA shell: lazy net.js is not critical precache; update prompt wired',()=>{
  const sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
  const precache=sw.match(/const PRECACHE = \[([\s\S]*?)\];/)[1];
  assert.ok(!precache.includes('net.js'));
  const pwa=fs.readFileSync(new URL('../js/pwa.js',import.meta.url),'utf8');
  assert.match(pwa,/SKIP_WAITING/);assert.match(pwa,/controllerchange/);assert.match(pwa,/updatefound/);
});

test('PWA offline: post-processing dynamic imports + transitive deps are precached',()=>{
  // Install-then-offline before a first online play must not silently lose
  // Medium/High post: walk game.js dynamic vendor imports and their
  // relative imports, and require every file in PRECACHE or OPTIONAL.
  const root=new URL('../',import.meta.url);
  const sw=fs.readFileSync(new URL('sw.js',root),'utf8');
  const listed=new Set([...sw.matchAll(/'\.\/([^']+)'/g)].map(m=>m[1]));
  const game=fs.readFileSync(new URL('js/game.js',root),'utf8');
  const queue=[...game.matchAll(/import\('three\/addons\/([^']+)'\)/g)]
    .map(m=>'vendor/addons/'+m[1]);
  assert.ok(queue.length>=4,'post chain dynamic imports found');
  const seen=new Set();
  while(queue.length){
    const rel=queue.pop();
    if(seen.has(rel))continue;seen.add(rel);
    assert.ok(listed.has(rel),`${rel} missing from SW precache lists`);
    const src=fs.readFileSync(new URL(rel,root),'utf8');
    for(const m of src.matchAll(/from '(\.[^']+)'/g)){
      const dep=new URL(m[1],new URL(rel,root)).pathname.split('/').slice(-3).join('/');
      // vendor/addons/<dir>/<file> — rebuild repo-relative path
      queue.push('vendor/addons/'+dep.split('/').slice(-2).join('/'));
    }
  }
  // Static boot addons stay critical; net.js/realism stay out entirely.
  for(const rel of ['vendor/addons/loaders/GLTFLoader.js',
    'vendor/addons/utils/SkeletonUtils.js',
    'vendor/addons/utils/BufferGeometryUtils.js'])assert.ok(listed.has(rel),rel);
  assert.ok(![...listed].some(p=>p.includes('net.js')||p.includes('realism')),
    'online/realism must not be precached');
});

test('PWA cache name is content-keyed by bundle builders',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'elah-sw-'));
  try{
    const sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
    assert.match(sw,/elah-__ELAH_CACHE_HASH__-/);
    fs.writeFileSync(path.join(dir,'sw.js'),sw);
    for(const m of sw.matchAll(/'\.\/([^']+)'/g)){
      const p=path.join(dir,m[1]);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,'x');
    }
    const first=stampSwCache(dir);
    assert.match(fs.readFileSync(path.join(dir,'sw.js'),'utf8'),new RegExp(`elah-${first}-`));
    fs.writeFileSync(path.join(dir,'sw.js'),sw);
    assert.equal(stampSwCache(dir),first,'stable when content unchanged');
    fs.writeFileSync(path.join(dir,'style.css'),'changed');
    fs.writeFileSync(path.join(dir,'sw.js'),sw);
    assert.notEqual(stampSwCache(dir),first,'changes when precached content changes');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('PWA offline: navigation fallback is shell-only; asset match is own-cache only',async()=>{
  const handlers={};const matched=[];
  const ownCache={addAll:async()=>{},add:async()=>{},keys:async()=>[],put:async()=>{},
    match:async req=>{matched.push(typeof req==='string'?req:req.url);return typeof req==='string'&&req.includes('index')?'SHELL':null;}};
  const self={addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}},location:{origin:'https://elah.test'}};
  const caches={open:async()=>ownCache,keys:async()=>[],delete:async()=>true,
    match:async()=>{throw new Error('global caches.match must not be used');}};
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),
    {self,caches,URL,Response,Request:class{constructor(url,opts){this.url=url;this.cache=opts&&opts.cache}},
     fetch:async()=>{throw new Error('offline');}});
  const nav=url=>{let p;handlers.fetch({request:{method:'GET',mode:'navigate',url,headers:new Map()},respondWith:x=>p=x});return p;};
  assert.equal(await nav('https://elah.test/'),'SHELL');
  const credits=await nav('https://elah.test/credits.html');
  assert.notEqual(credits,'SHELL','credits offline must not land in the game shell');
  assert.ok(matched.some(m=>String(m).includes('credits.html')),'credits looked up in own cache');
  // Static asset offline with no own-cache hit resolves to the network
  // error path, never another cache's copy.
  let p;handlers.fetch({request:{method:'GET',mode:'cors',url:'https://elah.test/js/game.js',headers:new Map()},respondWith:x=>p=x});
  assert.equal(await p,null);
});

test('PWA assets: precached paths are never runtime-put; runtime assets are',async()=>{
  const handlers={};const puts=[];
  const cache={addAll:async()=>{},add:async()=>{},keys:async()=>[],put:async req=>{puts.push(req.url);},match:async()=>null};
  const self={addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}},location:{origin:'https://elah.test'}};
  const caches={open:async()=>cache,keys:async()=>[],delete:async()=>true,match:async()=>null};
  const netRes=()=>({status:200,body:'new-deploy',clone(){return this;}});
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),
    {self,caches,URL,Response,Request:class{constructor(url,opts){this.url=url;this.cache=opts&&opts.cache}},fetch:async()=>netRes()});
  const get=async url=>{let p;handlers.fetch({request:{method:'GET',mode:'cors',url,headers:new Map()},respondWith:x=>p=x});await p;await new Promise(r=>setTimeout(r,10));};
  await get('https://elah.test/js/game.js'); // precached shell
  await get('https://elah.test/style.css'); // precached shell
  assert.deepEqual(puts,[],'old worker must not overwrite versioned precache with next-deploy assets');
  await get('https://elah.test/audio/music_valley.ogg'); // runtime asset
  assert.deepEqual(puts,['https://elah.test/audio/music_valley.ogg'],'runtime media still stale-while-revalidates');
});
