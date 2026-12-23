// ELAH chapters 13-36 + endless QA evidence harness.
//
// Honesty rules:
// - Chapter starts use documented QA flags (?bot&l=N) because strict locking
//   correctly prevents a fresh save jumping to chapter 13+. The in-game bot
//   then fights through visible stages; cards/covenant choices are clicked
//   only when visible. qaSpeed uniformly scales simulation time under SwiftShader. This is bot/QA evidence, not a human playthrough.
// - Optional ELAH_SEED_UP simulates campaign upgrades carried into Books
//   II-III and is labelled in the report.
// - Endless variants are started by visible menu-button clicks in ?bot mode
//   (bot fights; blessing/extraction panels are clicked visibly when shown).
// - No __elah.win()/hurt() hooks are used to manufacture chapter wins.
const fs=require('fs'),http=require('http'),path=require('path'),{spawn}=require('child_process');
const ROOT=path.join(__dirname,'..'),OUT=process.env.ELAH_OUT||'/tmp/elah-growth-wins';
const CHAPTERS=(process.env.ELAH_CHAPTERS||'13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36').split(',').map(Number).filter(Boolean);
const VARIANTS=(process.env.ELAH_VARIANTS||'laststand,adullam,valley,lions,jericho,dagon').split(',').filter(v=>v&&v!=='none');
const SECONDS=+(process.env.ELAH_SECONDS||240),VARIANT_SECONDS=+(process.env.ELAH_VARIANT_SECONDS||150);
const SEED_UP=process.env.ELAH_SEED_UP||'sword:2,bow:2,bronze:2,men:2,staff:2,sling:2';
const CHROME_CANDIDATES=[process.env.ELAH_CHROME,path.join(process.env.HOME||'','.cache/ms-playwright/chromium-1260/chrome-linux64/chrome'),'/opt/meta-chromium/chrome','chromium','google-chrome'].filter(Boolean);
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.hdr':'application/octet-stream'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function serve(){return new Promise(resolve=>{const server=http.createServer((req,res)=>{const rel=decodeURIComponent(req.url.split('?')[0]).replace(/^\//,'')||'index.html';const file=path.join(ROOT,rel);if(!file.startsWith(ROOT)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);});server.listen(0,'127.0.0.1',()=>resolve({server,port:server.address().port}));});}
async function launchChrome(){const userData=fs.mkdtempSync('/tmp/elah-growth-chrome-');for(const bin of CHROME_CANDIDATES){const proc=spawn(bin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--mute-audio',`--window-size=${process.env.ELAH_VIEW_W||640},${process.env.ELAH_VIEW_H||360}`,'--remote-debugging-port=0',`--user-data-dir=${userData}`,'about:blank'],{stdio:['ignore','pipe','pipe']});const wsUrl=await new Promise(resolve=>{let buf='';const to=setTimeout(()=>resolve(null),15000);proc.stderr.on('data',d=>{buf+=d;const m=buf.match(/DevTools listening on (ws:\/\/\S+)/);if(m){clearTimeout(to);resolve(m[1]);}});proc.on('error',()=>{clearTimeout(to);resolve(null);});proc.on('exit',()=>{clearTimeout(to);resolve(null);});});if(wsUrl)return{proc,wsUrl,bin};try{proc.kill('SIGKILL');}catch{}}throw new Error('No usable Chromium; set ELAH_CHROME');}
class CDP{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();this.handlers=[];ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&this.pending.has(m.id)){const{resolve,reject}=this.pending.get(m.id);this.pending.delete(m.id);m.error?reject(new Error(JSON.stringify(m.error))):resolve(m.result);}else if(m.method)this.handlers.forEach(h=>h(m));});}send(method,params={},sessionId){const id=++this.id;return new Promise((resolve,reject)=>{this.pending.set(id,{resolve,reject});this.ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}on(fn){this.handlers.push(fn);}}
async function main(){
 fs.mkdirSync(OUT,{recursive:true});const{server,port}=await serve();const base=`http://127.0.0.1:${port}`;const chrome=await launchChrome();
 const report={when:new Date().toISOString(),chrome:chrome.bin,evidence:`bot/QA only; ?bot&l=N chapter starts; seeded upgrades ${SEED_UP||'none'}; visible card/covenant/blessing/extraction clicks; qaSpeed=${process.env.ELAH_QA_SPEED||3}; qaRender=${process.env.ELAH_QA_RENDER||3}; no win/hurt hooks`,chapters:[],variants:[],consoleErrors:[],exceptions:[],failedRequests:[]};
 let current='boot';
 try{
  const ws=new WebSocket(chrome.wsUrl);await new Promise((res,rej)=>{ws.addEventListener('open',res);ws.addEventListener('error',rej);});
  const cdp=new CDP(ws);const{targetId}=await cdp.send('Target.createTarget',{url:'about:blank'});const{sessionId}=await cdp.send('Target.attachToTarget',{targetId,flatten:true});const S=(m,p)=>cdp.send(m,p,sessionId);
  await S('Page.enable');await S('Runtime.enable');await S('Log.enable');await S('Network.enable');await S('Emulation.setFocusEmulationEnabled',{enabled:true}).catch(()=>{});
  cdp.on(msg=>{if(msg.sessionId!==sessionId)return;
   if(msg.method==='Runtime.consoleAPICalled'&&['error','assert'].includes(msg.params.type))report.consoleErrors.push({where:current,text:msg.params.args.map(a=>a.value??a.description??'').join(' ').slice(0,500)});
   if(msg.method==='Runtime.exceptionThrown'){const d=msg.params.exceptionDetails;report.exceptions.push({where:current,text:(d.exception&&d.exception.description||d.text||'').slice(0,800)});}
   if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error')report.consoleErrors.push({where:current,text:String(msg.params.entry.text).slice(0,500)});
   if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400)report.failedRequests.push({where:current,status:msg.params.response.status,url:msg.params.response.url});
   if(msg.method==='Network.loadingFailed')report.failedRequests.push({where:current,error:msg.params.errorText});
  });
  const evaluate=async expr=>{const r=await S('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails).slice(0,400));return r.result.value;};
  const navigate=async url=>{await S('Page.navigate',{url});await sleep(400);};
  const waitFor=async(expr,ms,label)=>{const t0=Date.now();while(Date.now()-t0<ms){try{if(await evaluate(expr))return;}catch{}await sleep(400);}throw new Error('timeout '+label);};
  const clickVisible=async selector=>{await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(el)el.scrollIntoView({block:'center',inline:'center'});const box=el.closest('.mbox,.screen');if(box)box.scrollTop=Math.max(0,el.offsetTop-box.clientHeight/2);return !!el})()`);await sleep(600);
   const rect=await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2),cs=getComputedStyle(el);return r.width>0&&r.height>0&&cs.display!=='none'&&cs.visibility!=='hidden'&&(hit===el||el.contains(hit))?{x:r.x+r.width/2,y:r.y+r.height/2}:null})()`);
   if(!rect)throw new Error('not visible '+selector);
   await S('Input.dispatchMouseEvent',{type:'mousePressed',x:rect.x,y:rect.y,button:'left',clickCount:1});await S('Input.dispatchMouseEvent',{type:'mouseReleased',x:rect.x,y:rect.y,button:'left',clickCount:1});};
  const state=()=>evaluate(`(()=>{const e=window.__elah;if(!e)return null;const G=e.G,g=e.growth();return{level:e.level,world:e.world,phase:G.phase,stage:G.stage,wave:G.wave,hordeWave:G.hordeWave||null,kills:G.kills,hp:e.player?Math.round(e.player.hp):null,enemiesAlive:G.enemies.filter(x=>x.alive).length,objective:g.objective,perf:g.perf,endless:{mode:g.mode,variant:g.variant,score:g.score},screens:{win:document.getElementById('win').classList.contains('show'),lose:document.getElementById('lose').classList.contains('show'),hordeOver:document.getElementById('horde-over-screen').classList.contains('show')},logTail:G.log.slice(-10).map(l=>l.type)}})()`);
  const interact=async()=>{try{const ui=await evaluate(`(()=>{const vis=s=>{const el=document.querySelector(s);if(!el)return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).display!=='none'};return{story:document.getElementById('story').classList.contains('on'),card:vis('#card.show #card-btn'),covenant:vis('#covenant-screen.show .cvcards > *'),relic:vis('#relic-screen.show .rlcards > *'),upgrade:vis('#upgrade.show #up-go'),blessing:vis('#blessing-screen.show #blessing-cards > *'),extract:vis('#blessing-screen.show #btn-extract')}})()`);
   if(ui.story){await S('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32});await S('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});}
   else if(ui.extract)await clickVisible('#btn-extract');
   else if(ui.card)await clickVisible('#card-btn');
   else if(ui.covenant)await clickVisible('#covenant-cards > *');
   else if(ui.relic)await clickVisible('#relic-cards > *');
   else if(ui.upgrade)await clickVisible('#up-go');
   else if(ui.blessing)await clickVisible('#blessing-cards > *');
  }catch{}};
  let seeded=false;const seed=async()=>{if(seeded){try{await evaluate(`(()=>{const up={};for(const part of ${JSON.stringify(SEED_UP)}.split(',')){const[k,v]=part.split(':');if(k)up[k.trim()]=+v||0;}localStorage.setItem('elah-save-v2',JSON.stringify({_v:2,open:{},unlocked:13,coins:0,armour:0,up,done:{},level:1,feats:{}}));return true})()`);return;}catch{}}await navigate(`${base}/?q=low&nomusic`);await waitFor(`!!window.__elah`,60000,'boot for seed');await evaluate(`(()=>{const up={};for(const part of ${JSON.stringify(SEED_UP)}.split(',')){const[k,v]=part.split(':');if(k)up[k.trim()]=+v||0;}localStorage.setItem('elah-save-v2',JSON.stringify({_v:2,open:{},unlocked:13,coins:0,armour:0,up,done:{},level:1,feats:{}}));return true})()`);seeded=true;};
  for(const chapter of CHAPTERS){
   current='chapter-'+chapter;const entry={chapter,won:false,lost:false,seconds:0,final:null,error:null};const t0=Date.now();
   try{await seed();await navigate(`${base}/?q=low&scale=${process.env.ELAH_SCALE||0.35}&nomusic&bot&qaSpeed=${process.env.ELAH_QA_SPEED||3}&qaRender=${process.env.ELAH_QA_RENDER||3}&l=${chapter}`);await waitFor(`!!window.__elah`,90000,'chapter boot');
    while(Date.now()-t0<SECONDS*1000){await interact();const st=await state();entry.final=st;if(st&&(st.phase==='won'||st.screens.win)){entry.won=true;break;}if(st&&(st.phase==='lost'||st.screens.lose)){entry.lost=true;break;}await sleep(1500);}
   }catch(e){entry.error=String(e.message||e);}
   entry.seconds=+((Date.now()-t0)/1000).toFixed(1);report.chapters.push(entry);
   console.log(`chapter ${chapter}: won=${entry.won} lost=${entry.lost} ${entry.seconds}s kills=${entry.final?.kills} hp=${entry.final?.hp} phase=${entry.final?.phase} objective=${JSON.stringify(entry.final?.objective)}${entry.error?' ERROR '+entry.error:''}`);
   fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
  }
  for(const variant of VARIANTS){
   current='variant-'+variant;const entry={variant,reachedWave:0,extracted:false,finished:false,seconds:0,final:null,error:null};const t0=Date.now();
   try{await seed();await navigate(`${base}/?q=low&scale=${process.env.ELAH_SCALE||0.35}&nomusic&bot&botMenu&qaSpeed=${process.env.ELAH_QA_SPEED||3}&qaRender=${process.env.ELAH_QA_RENDER||3}`);await waitFor(`!!window.__elah&&document.getElementById('menu').classList.contains('show')`,90000,'menu');
    await clickVisible(variant==='laststand'?'#btn-endless':`[data-variant="${variant}"]`);
    while(Date.now()-t0<VARIANT_SECONDS*1000){await interact();const st=await state();entry.final=st;if(st){entry.reachedWave=Math.max(entry.reachedWave,st.hordeWave||0);if(st.screens.hordeOver){entry.finished=true;entry.extracted=(st.logTail||[]).includes('endless_extract');break;}if(entry.reachedWave>=3)break;}await sleep(1500);}
   }catch(e){entry.error=String(e.message||e);}
   entry.seconds=+((Date.now()-t0)/1000).toFixed(1);report.variants.push(entry);
   console.log(`variant ${variant}: wave=${entry.reachedWave} finished=${entry.finished} extracted=${entry.extracted} ${entry.seconds}s kills=${entry.final?.kills} hp=${entry.final?.hp}${entry.error?' ERROR '+entry.error:''}`);
   fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
  }
 }finally{fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));try{chrome.proc.kill('SIGKILL');}catch{}server.close();}
 console.log(`errors console=${report.consoleErrors.length} exceptions=${report.exceptions.length} failed=${report.failedRequests.length}; report ${path.join(OUT,'report.json')}`);
 const ok=report.chapters.every(c=>c.won&&!c.error)&&report.variants.every(v=>(v.reachedWave>=3||v.finished)&&!v.error)&&!report.consoleErrors.length&&!report.exceptions.length&&!report.failedRequests.length;
 process.exit(ok?0:1);
}
main().catch(e=>{console.error(e);process.exit(1);});
