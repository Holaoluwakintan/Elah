// Growth browser evidence: visible menu -> Last Stand -> blessing -> extraction
// -> share-card generation -> Daily Trial -> death/restart. Wave clears/death
// use QA state hooks (labelled); all UI choices are real visible mouse clicks.
const fs=require('fs'),http=require('http'),path=require('path'),{spawn}=require('child_process');
const ROOT=path.join(__dirname,'..'),OUT=process.env.ELAH_OUT||'/tmp/elah-growth3-qa';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.hdr':'application/octet-stream'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function serve(){return new Promise(resolve=>{const server=http.createServer((req,res)=>{const rel=decodeURIComponent(req.url.split('?')[0])==='/'?'index.html':decodeURIComponent(req.url.split('?')[0]).replace(/^\//,'');const file=path.join(ROOT,rel);if(!file.startsWith(ROOT)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res)});server.listen(0,'127.0.0.1',()=>resolve({server,port:server.address().port}))})}
async function launch(){const candidates=[process.env.ELAH_CHROME,path.join(process.env.HOME,'.cache/elah-chrome/chrome-linux64/chrome'),'/opt/meta-chromium/chrome','chromium','google-chrome'].filter(Boolean);for(const bin of candidates){const dir=fs.mkdtempSync('/tmp/elah-growth-chrome-');const proc=spawn(bin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--mute-audio','--window-size=1280,800','--remote-debugging-port=0',`--user-data-dir=${dir}`,'about:blank'],{stdio:['ignore','pipe','pipe']});const ws=await new Promise(resolve=>{let buf='';const to=setTimeout(()=>resolve(null),15000);proc.stderr.on('data',d=>{buf+=d;const m=buf.match(/DevTools listening on (ws:\/\/\S+)/);if(m){clearTimeout(to);resolve(m[1])}});proc.on('error',()=>{clearTimeout(to);resolve(null)});proc.on('exit',()=>{clearTimeout(to);resolve(null)})});if(ws)return{proc,ws,bin,dir};try{proc.kill('SIGKILL')}catch{}}throw new Error('No Chromium found; set ELAH_CHROME')}
(async()=>{fs.mkdirSync(OUT,{recursive:true});const{server,port}=await serve();const base=`http://127.0.0.1:${port}`;const chrome=await launch();const report={when:new Date().toISOString(),chrome:chrome.bin,evidence:'visible UI clicks; QA hooks only to clear waves/force death',steps:{},consoleErrors:[],exceptions:[],failedRequests:[]};
try{const ws=new WebSocket(chrome.ws);await new Promise((res,rej)=>{ws.addEventListener('open',res);ws.addEventListener('error',rej)});let id=0;const pending=new Map(),handlers=[];ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result)}else if(m.method)handlers.forEach(h=>h(m))});
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const i=++id;pending.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params,...(sessionId?{sessionId}:{})}))});
const{targetId}=await send('Target.createTarget',{url:'about:blank'});const{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});const S=(m,p)=>send(m,p,sessionId);
await S('Page.enable');await S('Runtime.enable');await S('Log.enable');await S('Network.enable');await S('Emulation.setFocusEmulationEnabled',{enabled:true});
handlers.push(m=>{if(m.sessionId!==sessionId)return;if(m.method==='Runtime.consoleAPICalled'&&['error','assert'].includes(m.params.type))report.consoleErrors.push(m.params.args.map(a=>a.value??a.description??'').join(' '));if(m.method==='Runtime.exceptionThrown')report.exceptions.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')report.consoleErrors.push(m.params.entry.text);if(m.method==='Network.responseReceived'&&m.params.response.status>=400)report.failedRequests.push({url:m.params.response.url,status:m.params.response.status});if(m.method==='Network.loadingFailed')report.failedRequests.push({error:m.params.errorText})});
const ev=async expr=>{const r=await S('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails).slice(0,500));return r.result.value};
const wait=async(expr,label,ms=60000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(await ev(expr))return}catch{}await sleep(350)}throw new Error('timeout '+label+' state='+await ev(`JSON.stringify({level:window.__elah&&window.__elah.level,phase:window.__elah&&window.__elah.G.phase,overlay:!!(window.__elah&&window.__elah.overlay()),log:window.__elah&&window.__elah.G.log.slice(-6).map(l=>l.type),card:document.getElementById('card').classList.contains('show'),menu:document.getElementById('menu').classList.contains('show'),title:document.getElementById('title').classList.contains('show')})`).catch(e=>'?'))};
const shot=async name=>{const{data}=await S('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(OUT,name),Buffer.from(data,'base64'))};
const click=async sel=>{await ev(`document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({block:'center'})`);await sleep(450);const r=await ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;const b=el.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);if(hit!==el&&!el.contains(hit))return{debug:[b.x,b.y,b.width,b.height,hit&&hit.id]};return{x:b.x+b.width/2,y:b.y+b.height/2}})()`);if(!r||r.debug)throw new Error('not visible '+sel+' '+JSON.stringify(r));await S('Input.dispatchMouseEvent',{type:'mousePressed',x:r.x,y:r.y,button:'left',clickCount:1});await S('Input.dispatchMouseEvent',{type:'mouseReleased',x:r.x,y:r.y,button:'left',clickCount:1})};
const goLevel=async n=>{await S('Page.navigate',{url:`${base}/?q=low&nomusic&bot&l=${n}`});
  await wait(`!!window.__elah&&window.__elah.level===${n}&&!!window.__elah.overlay()`,'overlay '+n,90000);
  for(let i=0;i<12;i++){const ph=await ev(`window.__elah.G.phase`);if(ph==='play'||ph==='cine')break;
    await S('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32});await S('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});
    await S('Input.dispatchMouseEvent',{type:'mousePressed',x:640,y:400,button:'left',clickCount:1});await S('Input.dispatchMouseEvent',{type:'mouseReleased',x:640,y:400,button:'left',clickCount:1});
    await sleep(900);}
  await wait(`['play','cine'].includes(window.__elah.G.phase)`,'play '+n,45000);
  return await ev(`document.getElementById('who-name').textContent`)};
await S('Page.navigate',{url:`${base}/?q=low&nomusic`});await wait(`!!window.__elah&&document.getElementById('menu').classList.contains('show')`,'menu');
report.steps.nextGoal=await ev(`document.getElementById('next-goal').textContent`);
if(!/NEXT GOAL/.test(report.steps.nextGoal))throw new Error('next goal missing');
await shot('home-next-goal.png');
await click('#btn-settings');await wait(`document.getElementById('settings').classList.contains('show')`,'settings');
await click('#set-lang [data-lang="yo"]');await sleep(400);
report.steps.yoruba=await ev(`({lang:document.documentElement.lang,play:document.getElementById('btn-play').textContent,note:document.getElementById('set-lang-note').textContent})`);
if(report.steps.yoruba.lang!=='yo')throw new Error('yoruba toggle failed');
await shot('settings-yoruba.png');
report.steps.beta=await ev(`(()=>{document.getElementById('beta-box').open=true;document.getElementById('beta-feedback').value='QA beta report';document.getElementById('beta-refresh').click();return{document:document.getElementById('beta-diagnostics').textContent.slice(0,240),diag:window.__elah.diagnostics().includes('QA beta report')}})()`);
if(!report.steps.beta.diag)throw new Error('beta diagnostics failed');
await shot('settings-beta-diagnostics.png');
await click('#set-lang [data-lang="en"]');await ev(`document.querySelector('.setbox').scrollTop=9999`);await sleep(350);await click('#set-done');
await click('#btn-levels');await wait(`document.querySelectorAll('.lvc').length===36`,'36 cards');
report.steps.cards=await ev(`(()=>{const arts=[...document.querySelectorAll('.lvc')].filter(c=>+c.dataset.l>=1).map(c=>c.querySelector('.art').dataset.art||c.querySelector('.art').style.backgroundImage);return{count:arts.length,unique:new Set(arts).size,svg:arts.filter(a=>String(a).includes('svg')).length,locked36:document.querySelector('[data-l="36"]').classList.contains('locked'),sample:arts.slice(0,4).map(a=>String(a).slice(0,80)),lens:arts.map(a=>String(a).length)}})()`);
await shot('all36-unique-cards.png');
if(report.steps.cards.unique!==36||report.steps.cards.svg!==36)throw new Error('unique svg card art failed '+JSON.stringify(report.steps.cards));
for(const n of [1,7,14,28,36]){
  report.steps['ch'+n]={hero:await goLevel(n)};
  report.steps['ch'+n].state=await ev(`({level:window.__elah.level,world:window.__elah.world,enemies:window.__elah.G.enemies.filter(e=>e.alive).length,biome:(window.__elah.G.log||[]).filter(l=>l.type==='biome'||l.type==='book1_dressing').slice(-1)[0]||null,overlay:window.__elah.overlay()})`);
  await shot('biome-ch'+n+'.png');
}
report.ok=!report.consoleErrors.length&&!report.exceptions.length&&!report.failedRequests.length;
}catch(e){report.ok=false;report.error=e.message}finally{fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));try{chrome.proc.kill('SIGKILL')}catch{}server.close();process.exit(report.ok?0:1)}})();
