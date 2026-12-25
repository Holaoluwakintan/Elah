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
  const currentCache=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8').match(/const CACHE_BASE = '([^']+)'/)[1]+'-s00002f';
  const caches={open:async()=>cache,keys:async()=>[currentCache,'elah-oldhash-2.0.0-s00002f','elah-old-root','elah-old-other','other-app-cache'],delete:async k=>{deleted.push(k);return true},match:async()=>null};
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
  assert.deepEqual(state().deleted,['elah-oldhash-2.0.0-s00002f'],'only exact own-scope caches are deleted; legacy/sibling caches survive');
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
  const offlineAsset = await p; assert.ok(offlineAsset && offlineAsset.type === 'error', '§98 offline miss resolves Response.error(), never null');
});

test('PWA assets: precached paths are never runtime-put; runtime assets are',async()=>{
  const handlers={};const puts=[];
  const cache={addAll:async()=>{},add:async()=>{},keys:async()=>[],put:async req=>{puts.push(typeof req==='string'?req:req.url);},match:async()=>null};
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

test('PWA range/query: canonical keys, 206 slicing, full-file background cache', async()=>{
  const handlers={};const store=new Map();const puts=[];
  const full=new Response('0123456789',{status:200,headers:{'Content-Type':'audio/ogg'}});
  store.set('https://elah.test/audio/music.ogg',full);
  const cache={addAll:async()=>{},add:async()=>{},keys:async()=>[],delete:async()=>true,
    match:async req=>{const k=typeof req==='string'?req:req.url;const v=store.get(k.split('?')[0]);return v?v.clone():null;},
    put:async(req,res)=>{const k=typeof req==='string'?req:req.url;puts.push(k);store.set(k,res);}};
  const self={addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}},
    location:{origin:'https://elah.test'},registration:{scope:'https://elah.test/elah/'}};
  let fetches=[];
  const fetchMock=async req=>{const url=typeof req==='string'?req:req.url;fetches.push(url);
    if(url.includes('music2'))return new Response('abcdefghij',{status:200});
    throw new Error('offline');};
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),
    {self,caches:{open:async()=>cache,keys:async()=>[],delete:async()=>true},URL,Response,Headers,
     Request:class{constructor(url,opts){this.url=url;this.cache=opts&&opts.cache}},fetch:fetchMock});
  const get=(url,headers={})=>{let p;const waits=[];handlers.fetch({request:{method:'GET',mode:'cors',url,headers:new Headers(headers)},respondWith:x=>p=x,waitUntil:x=>waits.push(x)});return {p,waits};};
  // Query variant + range hits canonical cached full file, sliced to 206.
  let r=get('https://elah.test/audio/music.ogg?v=2',{range:'bytes=2-5'});
  let res=await r.p;
  assert.equal(res.status,206);assert.equal(await res.text(),'2345');
  assert.equal(res.headers.get('content-range'),'bytes 2-5/10');
  // Suffix range and unsatisfiable range.
  res=await get('https://elah.test/audio/music.ogg',{range:'bytes=-3'}).p;
  assert.equal(await res.text(),'789');
  res=await get('https://elah.test/audio/music.ogg',{range:'bytes=99-100'}).p;
  assert.equal(res.status,416);
  // Range miss: network range served, full file cached under canonical key.
  fetches=[];
  r=get('https://elah.test/audio/music2.ogg?v=1',{range:'bytes=0-3'});
  res=await r.p; await Promise.all(r.waits);
  assert.ok(puts.includes('https://elah.test/audio/music2.ogg'),'full file cached canonical, never the 206');
  assert.equal(fetches.length,1,'§90 full 200 range response cached, no second download');
  // Scope root without trailing slash is shell navigation.
  store.set('./index.html',new Response('shell'));
  let p;handlers.fetch({request:{method:'GET',mode:'navigate',url:'https://elah.test/elah',headers:new Headers()},respondWith:x=>p=x});
  assert.equal(await (await p).text(),'shell');
});

test('PWA critical precache includes hero/post; hash covers runtime + SW logic',()=>{
  const sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
  const precache=sw.match(/const PRECACHE = \[([\s\S]*?)\];/)[1];
  const optional=sw.match(/const PRECACHE_OPTIONAL = \[([\s\S]*?)\];/)[1];
  assert.ok(precache.includes('assets/hero2.glb'));
  assert.ok(precache.includes('EffectComposer.js'));
  assert.ok(!optional.includes('hero2.glb')&&!optional.includes('EffectComposer'));
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'elah-sw2-'));
  try{
    fs.writeFileSync(path.join(dir,'sw.js'),sw);
    for(const m of sw.matchAll(/'\.\/([^']+)'/g)){const p=path.join(dir,m[1]);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,'x');}
    fs.mkdirSync(path.join(dir,'audio'),{recursive:true});fs.writeFileSync(path.join(dir,'audio/music.ogg'),'a');
    const first=stampSwCache(dir);
    fs.writeFileSync(path.join(dir,'audio/music.ogg'),'b');
    fs.writeFileSync(path.join(dir,'sw.js'),sw);
    assert.notEqual(stampSwCache(dir),first,'runtime-only change rekeys cache');
    fs.writeFileSync(path.join(dir,'sw.js'),sw.replace('MAX_RUNTIME_ENTRIES = 140','MAX_RUNTIME_ENTRIES = 141'));
    assert.notEqual(stampSwCache(dir),first,'SW logic change rekeys cache');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('PWA fetch: /healthz and /api/ are never handled or cached', async()=>{
  const {handlers}=loadSw();
  for(const url of ['https://elah.test/healthz','https://elah.test/api/leaderboard']){
    let responded=null;
    handlers.fetch({request:{method:'GET',mode:'cors',url},respondWith:p=>responded=p});
    assert.equal(responded,null,`${url} must bypass the service worker`);
  }
});

test('§49 pinned precache hit fetches nothing; lazy JS never runtime-cached', async()=>{
  const handlers={};const puts=[];let fetches=0;
  const cache={addAll:async()=>{},add:async()=>{},keys:async()=>[],delete:async()=>true,
    match:async req=>{const k=typeof req==='string'?req:req.url;return k.includes('hero2')||k.includes('game.js')?new Response('cached'):null;},
    put:async(req)=>{puts.push(typeof req==='string'?req:req.url);}};
  const self={addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}},
    location:{origin:'https://elah.test'},registration:{scope:'https://elah.test/'}};
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),
    {self,caches:{open:async()=>cache,keys:async()=>[],delete:async()=>true},URL,Response,Headers,
     Request:class{constructor(url,opts){this.url=url;this.cache=opts&&opts.cache}},
     fetch:async()=>{fetches++;return new Response('net',{status:200});}});
  const get=async url=>{let p;handlers.fetch({request:{method:'GET',mode:'cors',url,headers:new Headers()},respondWith:x=>p=x});return p;};
  assert.equal(await (await get('https://elah.test/assets/hero2.glb')).text(),'cached');
  assert.equal(fetches,0,'pinned hit must not fetch (metered data)');
  await get('https://elah.test/js/net.js');
  await new Promise(r=>setTimeout(r,10));
  assert.deepEqual(puts,[],'lazy JS must not mix into versioned cache');
});


test('§51 erase reprecache purges runtime entries but keeps pinned shell', async()=>{
  const handlers={};const entries=new Map([
    ['https://elah.test/index.html','shell'],
    ['https://elah.test/js/game.js','game'],
    ['https://elah.test/audio/runtime.ogg','runtime'],
  ]);const added=[];
  const cache={
    keys:async()=>[...entries.keys()].map(url=>({url})),
    delete:async req=>entries.delete(typeof req==='string'?req:req.url),
    addAll:async reqs=>{for(const r of reqs){added.push(r.url);entries.set('https://elah.test/'+r.url.replace('./',''),'fresh');}},
    add:async req=>{added.push(req.url);entries.set('https://elah.test/'+req.url.replace('./',''),'fresh');},
    match:async req=>{const k=typeof req==='string'?req:req.url;const v=entries.get(k)||entries.get('https://elah.test/'+k.replace('./',''));return v?new Response(v):null;},
    put:async()=>{},
  };
  const self={addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}},
    location:{origin:'https://elah.test'},registration:{scope:'https://elah.test/'}};
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),
    {self,caches:{open:async()=>cache,keys:async()=>[],delete:async()=>true},URL,Response,Headers,
     Request:class{constructor(url,opts){this.url=url;this.cache=opts&&opts.cache}},fetch:async()=>new Response('net')});
  let reply;let waited;
  handlers.message({data:{type:'ELAH_REPRECACHE'},ports:[{postMessage:m=>reply=m}],waitUntil:p=>waited=p});
  await waited;
  assert.equal(reply.ok,true);
  assert.equal(entries.has('https://elah.test/audio/runtime.ogg'),false,'runtime entry purged');
  assert.ok(entries.has('https://elah.test/index.html'),'pinned shell retained/refreshed');
  assert.ok(!added.includes('./index.html'),'§68 present pinned shell is not re-downloaded on metered data');
});

test('§58 SW scope encoding is injective and activation is exact-scope', async () => {
  const scopeOf = async scope => {
    const handlers = {}; const deleted = []; const opened = [];
    const cache = { addAll: async () => {}, add: async () => {}, keys: async () => [], match: async () => null, put: async () => {} };
    const self = { addEventListener: (n, f) => handlers[n] = f, skipWaiting: async () => {}, clients: { claim: async () => {} }, location: { origin: 'https://elah.test' }, registration: { scope } };
    const caches = { open: async name => { opened.push(name); return cache; }, keys: async () => [], delete: async k => { deleted.push(k); return true; }, match: async () => null };
    vm.runInNewContext(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'),
      { self, caches, URL, Response, Headers, Request: class { constructor(url, opts) { this.url = url; this.cache = opts && opts.cache; } }, fetch: async () => new Response('net') });
    let p; handlers.install({ waitUntil: x => p = x }); await p;
    return { name: opened[0], handlers, deleted, caches };
  };
  const scopes = ['https://elah.test/elah/', 'https://elah.test/foo/elah/', 'https://elah.test/a-b/', 'https://elah.test/a/b/', 'https://elah.test/', 'https://elah.test/root/'];
  const names = [];
  for (const scope of scopes) names.push((await scopeOf(scope)).name);
  assert.equal(new Set(names).size, scopes.length, names.join(','));
  // Activating /elah/ must not delete /foo/elah/ (suffix trap), while an
  // older cache from the exact same scope is still cleaned up.
  const elah = await scopeOf('https://elah.test/elah/');
  const foo = await scopeOf('https://elah.test/foo/elah/');
  const oldOwn = elah.name.replace(/elah-[^-]+-/, 'elah-oldhash-');
  elah.caches.keys = async () => [elah.name, oldOwn, foo.name, 'elah-old-root', 'other-app-cache'];
  let p; elah.handlers.activate({ waitUntil: x => p = x }); await p;
  assert.deepEqual(elah.deleted, [oldOwn]);
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /hadController/);
  assert.match(pwa, /updateInitiated/);
  assert.equal((pwa.match(/addEventListener\('controllerchange'/g) || []).length, 1, 'one global controllerchange handler');
});

test('§59 activation cleans own-scope caches from any version', async () => {
  const handlers = {}; const deleted = [];
  const cache = { addAll: async () => {}, add: async () => {}, keys: async () => [], match: async () => null, put: async () => {} };
  const self = { addEventListener: (n, f) => handlers[n] = f, skipWaiting: async () => {}, clients: { claim: async () => {} }, location: { origin: 'https://elah.test' }, registration: { scope: 'https://elah.test/' } };
  const caches = {
    open: async () => cache,
    keys: async () => ['elah-oldhash-1.9.0-s00002f', 'elah-older-2.1.0-beta-s00002f', 'elah-oldhash-1.9.0-s00002f00000065', 'other-app-cache'],
    delete: async k => { deleted.push(k); return true; },
    match: async () => null,
  };
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'),
    { self, caches, URL, Response, Headers, Request: class { constructor(url, opts) { this.url = url; this.cache = opts && opts.cache; } }, fetch: async () => new Response('net') });
  let p; handlers.activate({ waitUntil: x => p = x }); await p;
  assert.deepEqual(deleted.sort(), ['elah-older-2.1.0-beta-s00002f', 'elah-oldhash-1.9.0-s00002f']);
});

test('§61 PWA installing-at-register, retry/resume, banner queue',()=>{
  const pwa=fs.readFileSync(new URL('../js/pwa.js',import.meta.url),'utf8');
  assert.match(pwa,/watchInstalling\(reg\.installing\)/);
  assert.match(pwa,/registerAttempts <= 5/);
  assert.match(pwa,/visibilitychange.*checkForUpdate|checkForUpdate\(\).*visibility/s);
  assert.match(pwa,/pageshow', checkOrRegister/); /* §85 */
  assert.match(pwa,/desiredBanners/);
  assert.match(pwa,/bannerPriority/);
  assert.match(pwa,/waitingWorker\.state === 'redundant'/);
  assert.doesNotMatch(pwa,/paused.*classList\.contains\('show'\)\)\)/);
});

test('§62 PWA single registration and applied-update snooze', () => {
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /if \(registration \|\| registering\) return;/);
  assert.match(pwa, /clearTimeout\(registerRetryTimer\)/);
  assert.match(pwa, /if \(!updateInterval\) updateInterval = setInterval/);
  assert.match(pwa, /appliedUpdate = true/);
  assert.match(pwa, /appliedReofferTimer = setTimeout/);
  assert.match(pwa, /reg\.update\(\)\.then\(function \(\) \{[\s\S]*?maybeHealPrecache\(reg\);[\s\S]*?\}\)\.catch\(function \(\) \{ lastUpdateCheck = 0; \}\)/); // §96 update check then heal, offline failure unthrottles
});

test('§68 precache heal adds only missing; offline navigation never undefined', async()=>{
  const handlers={};const added=[];
  const cache={addAll:async reqs=>{for(const r of reqs)added.push(r.url);},add:async req=>{added.push(req.url);},
    keys:async()=>[],delete:async()=>true,put:async()=>{},
    match:async req=>{const k=typeof req==='string'?req:req.url;return k.includes('index.html')||k.includes('game.js')?new Response('cached'):null;}};
  const self={addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}},
    location:{origin:'https://elah.test'},registration:{scope:'https://elah.test/'}};
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),
    {self,caches:{open:async()=>cache,keys:async()=>[],delete:async()=>true,match:async()=>null},URL,Response,Headers,
     Request:class{constructor(url,opts){this.url=url;this.cache=opts&&opts.cache}},
     fetch:async()=>{throw new Error('offline');}});
  let waited;handlers.message({data:{type:'ELAH_HEAL_PRECACHE'},waitUntil:p=>waited=p});
  await waited;
  assert.ok(added.length>0,'missing entries healed');
  assert.ok(!added.includes('./index.html')&&!added.includes('./js/game.js'),'present entries not re-downloaded');
  let p;handlers.fetch({request:{method:'GET',mode:'navigate',url:'https://elah.test/some/route',headers:new Headers()},respondWith:x=>p=x});
  const res=await p;
  assert.ok(res instanceof Response,'navigation resolves a Response, never undefined');
});

test('§70 precache heal waits for update recheck', () => {
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.ok(pwa.indexOf("addEventListener('updatefound'") < pwa.lastIndexOf('maybeHealPrecache(reg)'),
    'updatefound watcher installed before heal decision'); // §96 heal via helper, call site after watcher
  assert.match(pwa, /reg\.update\(\)\.then\(function \(\) \{[\s\S]*?if \(reg\.waiting[\s\S]*?maybeHealPrecache\(reg\)/); // §96 heal helper, still after the waiting check
  assert.match(pwa, /\.catch\(function \(\) \{ lastUpdateCheck = 0; \}\); \/\/ failed check: do not heal blind/);
});

test('§84 install prompt in-flight guard and native dismissal snooze', () => {
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /var installPrompting = false;/);
  assert.match(pwa, /if \(installPrompting\) return;/);
  assert.match(pwa, /outcome === 'dismissed'[\s\S]{0,120}snoozeInstall\(\)/);
  assert.match(pwa, /failed prompt is not a dismissal/);
});

test('§85 cross-tab install snooze, portrait banner focus, SW registration retry', () => {
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /addEventListener\('storage'[\s\S]{0,200}elah-pwa-dismissed-at[\s\S]{0,200}cancelBanner\(installBanner\)/);
  assert.match(pwa, /portraitMq\.addEventListener\('change', queueRender\)/);
  assert.match(pwa, /bannerReturnFocus\.closest\('\[inert\]'\)/);
  assert.match(pwa, /function checkOrRegister\(\)/);
  assert.match(pwa, /addEventListener\('focus', checkOrRegister\)/);
});

test('§88 range-miss background fetch deduped; runtime hit fetches nothing; repair offline-safe', async()=>{
  const handlers={};const store=new Map();let stringFetches=0,totalFetches=0;let release;
  const gate=new Promise(r=>release=r);
  const cache={addAll:async()=>{},add:async()=>{},keys:async()=>[],delete:async()=>true,
    match:async req=>{const k=typeof req==='string'?req:req.url;const v=store.get(k.split('?')[0]);return v?v.clone():null;},
    put:async(req,res)=>{store.set(typeof req==='string'?req:req.url,res);}};
  const self={addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}},
    location:{origin:'https://elah.test'},registration:{scope:'https://elah.test/'}};
  vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),
    {self,caches:{open:async()=>cache,keys:async()=>[],delete:async()=>true},URL,Response,Headers,setTimeout,clearTimeout,
     Request:class{constructor(url,opts){this.url=url;this.cache=opts&&opts.cache}},
     fetch:async req=>{totalFetches++;if(typeof req==='string'){stringFetches++;await gate;return new Response('abcdefghij',{status:200});}return new Response('abcd',{status:206});}});
  const get=(url,headers={})=>{let p;const waits=[];handlers.fetch({request:{method:'GET',mode:'cors',url,headers:new Headers(headers)},respondWith:x=>p=x,waitUntil:x=>waits.push(x)});return {p,waits};};
  const rs=[0,1,2].map(()=>get('https://elah.test/audio/track.ogg',{range:'bytes=0-3'}));
  await new Promise(r=>setTimeout(r,20)); // §96 later misses await the in-flight full fetch and slice from cache
  release();
  const bodies=await Promise.all(rs.map(async r=>(await r.p).text()));
  assert.deepEqual(bodies,['abcd','abcd','abcd']);
  assert.equal(stringFetches,1,'three concurrent range misses share one background full download');
  assert.equal(totalFetches,2,'only the first miss downloads foreground bytes; the rest slice the shared fetch');
  await Promise.all(rs.flatMap(r=>r.waits));
  const before=totalFetches;
  const hit=await get('https://elah.test/audio/track.ogg').p;
  assert.equal(await hit.text(),'abcdefghij');
  assert.equal(totalFetches,before,'runtime cache hit must not revalidate over metered data');
  const pwa=fs.readFileSync(new URL('../js/pwa.js',import.meta.url),'utf8');
  const repair=pwa.slice(pwa.indexOf("elah-boot-repair').addEventListener"),pwa.indexOf('// ---- service worker'));
  assert.ok(repair.indexOf('navigator.onLine === false') < repair.indexOf('caches.delete'), 'offline guard before cache deletion');
  assert.ok(repair.indexOf('reg.unregister()') < repair.indexOf('caches.delete'), 'online repair unregisters before deleting caches');
});

test('§93 install copies runtime entries only when hash matches new manifest', async () => {
  const { webcrypto, createHash } = await import('node:crypto');
  const sha = s => createHash('sha256').update(s).digest('hex');
  const run = async manifestFetch => {
    const handlers = {}; const puts = [];
    const oldEntries = new Map([
      ['https://elah.test/audio/music_menu.mp3', 'same-music'],
      ['https://elah.test/audio/music_l1.mp3', 'old-music'],
      ['https://elah.test/audio/gone.mp3', 'gone'],
    ]);
    const newCache = { addAll: async () => {}, add: async () => {}, keys: async () => [],
      match: async () => null, put: async req => { if (typeof req !== 'string') puts.push(req.url); } };
    const oldCache = { keys: async () => [...oldEntries.keys()].map(url => ({ url })),
      match: async req => new Response(oldEntries.get(req.url)) };
    const currentCache = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8')
      .match(/const CACHE_BASE = '([^']+)'/)[1] + '-s00002f';
    const self = { addEventListener: (n, f) => handlers[n] = f, skipWaiting: async () => {},
      clients: { claim: async () => {} }, location: { origin: 'https://elah.test' },
      registration: { scope: 'https://elah.test/' }, crypto: webcrypto };
    const caches = { open: async name => name === 'elah-old-2.0.0-s00002f' ? oldCache : newCache,
      keys: async () => [currentCache, 'elah-old-2.0.0-s00002f'], delete: async () => true, match: async () => null };
    vm.runInNewContext(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'),
      { self, caches, URL, Response, Headers, Uint8Array,
        Request: class { constructor(url, opts) { this.url = url; this.cache = opts && opts.cache; } },
        fetch: manifestFetch });
    let p; handlers.install({ waitUntil: x => p = x }); await p;
    return puts;
  };
  const manifest = { files: [
    { path: 'audio/music_menu.mp3', bytes: 10, sha256: sha('same-music') },
    { path: 'audio/music_l1.mp3', bytes: 9, sha256: sha('new-music') },
  ] };
  const puts = await run(async req => {
    if (String(req.url || req).includes('build-manifest.json'))
      return new Response(JSON.stringify(manifest), { status: 200 });
    return new Response('precache-bytes', { status: 200 }); // §98 verified-precache fetches
  });
  assert.deepEqual(puts, ['https://elah.test/audio/music_menu.mp3'],
    'unchanged music copied offline; changed and removed entries left behind');
  const noManifest = await run(async () => { throw new Error('offline'); });
  assert.deepEqual(noManifest, [], 'no manifest means no unverified copy');
});

test('§96 precache heal re-posts after reconnect update check, throttled', () => {
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /function maybeHealPrecache\(reg\)/);
  assert.match(pwa, /t - lastHealPost < 60000/);
  const check = pwa.slice(pwa.indexOf('function checkForUpdate()'), pwa.indexOf('function register()'));
  assert.match(check, /maybeHealPrecache\(reg\)/, 'online/focus update check re-heals, not only first register');
  assert.ok(check.indexOf('reg.waiting') < check.indexOf('maybeHealPrecache'), 'never heal into a waiting update shell');
});

test('§98 verified precache, range-flight timeout, banner observer', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /manifest\.cacheHash !== CACHE_HASH/);
  assert.match(sw, /verifiedAdd\(cache, path, hashes\)/);
  assert.match(sw, /precache bytes do not match this build/);
  assert.match(sw, /Promise\.race\(\[inFlight, new Promise\(r => setTimeout\(r, 4000\)\)\]\)/);
  assert.match(sw, /catch\(\(\) => cached \|\| Response\.error\(\)\)/);
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /new MutationObserver/);
  assert.match(pwa, /if \(!bannerObserver\) bannerTimer = setTimeout\(renderBanners, 1000\)/);
});

test('§102 initial registration update check shares metered/safe guards', () => {
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  const elig = pwa.slice(pwa.indexOf('function updateCheckEligible()'), pwa.indexOf('function checkForUpdate()'));
  assert.match(elig, /conn\.saveData/);
  assert.match(elig, /hud\.classList\.contains\('hidden'\)/);
  const check = pwa.slice(pwa.indexOf('function checkForUpdate()'), pwa.indexOf('function register()'));
  assert.match(check, /if \(!updateCheckEligible\(\)\) return;/);
  const reg = pwa.slice(pwa.indexOf('function register()'));
  assert.match(reg, /reg\.waiting && navigator\.serviceWorker\.controller\) offerUpdate\(reg\.waiting\)/, 'already-waiting worker still offered');
  assert.match(reg, /!reg\.installing && navigator\.serviceWorker\.controller && updateCheckEligible\(\)/, 'explicit initial update gated');
});
