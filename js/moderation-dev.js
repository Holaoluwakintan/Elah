const $ = id => document.getElementById(id);
const tokenInput = $('token'), statusEl = $('status');
tokenInput.value = sessionStorage.getItem('elah-mod-token') || '';
let snapshot = null;
let pageOffset = 0;
const pageLimit = () => Math.min(1000, Math.max(1, +($('page-limit')?.value || 50) || 50));
const pageTotals = () => { const t=snapshot?.totals||{}; return {
  reports:t.reports??snapshot?.reports?.length??0, actions:t.actions??snapshot?.actions?.length??0,
  audit:t.audit??snapshot?.audit?.length??0, leaderboard:t.leaderboard??snapshot?.leaderboard?.length??0 }; };
const pageMaxTotal = () => Math.max(0, ...['reports','actions','leaderboard'].map(k => pageTotals()[k] || 0)); // §70 audit is API/CLI-only here; invisible section must not drive paging
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function headers(json=false){ const h={'X-ELAH-Admin':tokenInput.value.trim(),'X-ELAH-Client':'1'}; if(json)h['Content-Type']='application/json'; return h; }
async function api(path, options={}) {
  const res = await fetch(path,{...options,headers:{...headers(!!options.body),...(options.headers||{})},credentials:'same-origin'});
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
async function refresh(clampRetry=true){
  if(!tokenInput.value.trim()){statusEl.textContent='Enter the local admin token first';return;}
  sessionStorage.setItem('elah-mod-token',tokenInput.value.trim());
  statusEl.textContent='Loading…';
  try{
    const lvl=$('score-level')?.value;
    const limit=pageLimit();
    snapshot=await api(`/api/admin/moderation?limit=${limit}&offset=${pageOffset}`+(lvl?'&level='+encodeURIComponent(lvl):''));
    // Offset past the end (records closed/trimmed since): step back to
    // the last page instead of showing a blank console.
    const maxTotal=pageMaxTotal();
    if(clampRetry && pageOffset>0 && maxTotal>0 && pageOffset>=maxTotal){
      pageOffset=Math.floor((maxTotal-1)/limit)*limit;
      return refresh(false);
    }
    render();
    const t=pageTotals();
    statusEl.textContent=`Connected · ${snapshot.reports?.length||0} of ${t.reports??snapshot.reports?.length??0} reports · ${snapshot.actions?.length||0} of ${t.actions??snapshot.actions?.length??0} actions · ${snapshot.leaderboard?.length||0} of ${t.leaderboard??snapshot.leaderboard?.length??0} scores`;
  }
  catch(e){ statusEl.textContent=`Not connected: ${e.message}. Start server with ELAH_MODERATION_ADMIN=1 and ELAH_ADMIN_TOKEN on loopback.`; }
}
const pendingKeys=new Map();
async function act(body){
  // One idempotency key per distinct action until it succeeds: a
  // double-click or a retry after a lost response replays the stored
  // result server-side instead of applying/auditing twice.
  const sig=JSON.stringify(body);
  if(!pendingKeys.has(sig)) pendingKeys.set(sig,(crypto.randomUUID?crypto.randomUUID():String(Date.now())+'-'+Math.random().toString(36).slice(2)));
  try{ await api('/api/admin/moderation/action',{method:'POST',body:JSON.stringify({...body,idempotencyKey:pendingKeys.get(sig)})}); pendingKeys.delete(sig); await refresh(); }
  catch(e){ statusEl.textContent=`Action failed: ${e.message}`; }
}
function item(html){return `<div class="item">${html}</div>`;}
function sanctionMinutes(action){
  if(!/^(mute|block)$/.test(action)) return 0;
  const raw=$('minutes').value.trim();
  if(raw===''||!/^\d+$/.test(raw)){statusEl.textContent='Enter minutes for mute/block (0 = permanent, explicit only)';return null;}
  const m=+raw;
  if(m===0&&!confirm('Make this sanction PERMANENT?'))return null;
  return m;
}
function render(){
  $('reports').innerHTML=(snapshot.reports||[]).map(r=>item(`<strong>${esc(r.status)}</strong> · ${esc(r.reason||'report')}<br>Reporter <code>${esc(r.reporterName||'')}</code> → <code>${esc(r.targetName||'')}</code><br><span class="muted">${esc(r.resolution||r.detail||'')} · ${new Date(r.at).toLocaleString()}</span>${r.status==='open'?`<br><button data-report="resolve_report" data-id="${esc(r.id)}">Resolve</button><button data-report="dismiss_report" data-id="${esc(r.id)}">Dismiss</button>${r.targetSessionHash?`<button data-exact="mute" data-hash="${esc(r.targetSessionHash)}">Mute exact session</button><button data-exact="block" data-hash="${esc(r.targetSessionHash)}">Block exact session</button>`:''}`:`<br><span class="muted">Closed${r.resolvedAt?' '+esc(new Date(r.resolvedAt).toLocaleString()):''}${r.resolution?' · '+esc(r.resolution):''}</span>`}`)).join('')||'No reports.';
  $('actions').innerHTML=(snapshot.actions||[]).map(a=>item(`<strong>${esc(a.action)}</strong> <code>${esc(a.targetName||a.targetSessionHash||'')}</code><br><span class="muted">${esc(a.note||'')} · ${new Date(a.at).toLocaleString()}${a.expiresAt?' · expires '+new Date(a.expiresAt).toLocaleString():''}</span>${a.targetSessionHash&&(a.action==='mute'||a.action==='block')?`<br><button data-exact="un${esc(a.action)}" data-hash="${esc(a.targetSessionHash)}">Un${esc(a.action)} exact session</button>`:''}`)).join('')||'No actions.';
  $('scores').innerHTML=(snapshot.leaderboard||[]).map(s=>item(`<strong>${esc(s.name)}</strong> · ${esc(s.kills)} kills · ${esc(s.time)}s · level ${esc(s.level)} ${s.hidden?'· hidden':''} ${(s.flagged||(snapshot.scoreFlags&&Object.hasOwn(snapshot.scoreFlags,s.id)&&snapshot.scoreFlags[s.id]))?'· flagged':''}<br><button data-score="${s.hidden?'restore_score':'hide_score'}" data-id="${esc(s.id)}">${s.hidden?'Unhide':'Hide'}</button><button data-score="${(s.flagged||(snapshot.scoreFlags&&Object.hasOwn(snapshot.scoreFlags,s.id)&&snapshot.scoreFlags[s.id]))?'unflag_score':'flag_score'}" data-id="${esc(s.id)}">${(s.flagged||(snapshot.scoreFlags&&Object.hasOwn(snapshot.scoreFlags,s.id)&&snapshot.scoreFlags[s.id]))?'Unflag':'Flag'}</button>`)).join('')||'No scores.';
  document.querySelectorAll('[data-report]').forEach(b=>b.onclick=()=>act({action:b.dataset.report,reportId:b.dataset.id,note:$('note').value}));
document.querySelectorAll('[data-exact]').forEach(b=>b.onclick=()=>{const minutes=sanctionMinutes(b.dataset.exact);if(minutes===null)return;act({action:b.dataset.exact,targetSessionHash:b.dataset.hash,minutes,note:$('note').value});});
  document.querySelectorAll('[data-score]').forEach(b=>b.onclick=()=>act({action:b.dataset.score,scoreId:b.dataset.id,note:$('note').value}));
  const limit=pageLimit(), maxTotal=pageMaxTotal();
  if($('page-info'))$('page-info').textContent=maxTotal?`Showing ${pageOffset+1}–${Math.min(pageOffset+limit,maxTotal)} of ${maxTotal} (largest section)`:'No records';
  if($('page-prev'))$('page-prev').disabled=pageOffset<=0;
  if($('page-next'))$('page-next').disabled=pageOffset+limit>=maxTotal;
}
$('connect').onclick=()=>{pageOffset=0;refresh();}; $('refresh').onclick=()=>refresh();
if($('score-level-btn'))$('score-level-btn').onclick=()=>{pageOffset=0;refresh();};
if($('page-prev'))$('page-prev').onclick=()=>{pageOffset=Math.max(0,pageOffset-pageLimit());refresh();};
if($('page-next'))$('page-next').onclick=()=>{pageOffset+=pageLimit();refresh();};
if($('page-limit'))$('page-limit').onchange=()=>{pageOffset=0;refresh();};
document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{const target=$('target').value.trim();const exact=/^[a-f0-9]{64}$/.test(target);const minutes=sanctionMinutes(b.dataset.action);if(minutes===null)return;act({action:b.dataset.action,...(exact?{targetSessionHash:target}:{targetName:target}),minutes,note:$('note').value});});
window.__moderationDev={refresh,get snapshot(){return snapshot;},get pageOffset(){return pageOffset;},get pageLimit(){return pageLimit();}};
if(tokenInput.value) refresh();
