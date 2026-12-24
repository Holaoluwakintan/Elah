const $ = id => document.getElementById(id);
const tokenInput = $('token'), statusEl = $('status');
tokenInput.value = sessionStorage.getItem('elah-mod-token') || '';
let snapshot = null;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function headers(json=false){ const h={'X-ELAH-Admin':tokenInput.value.trim(),'X-ELAH-Client':'1'}; if(json)h['Content-Type']='application/json'; return h; }
async function api(path, options={}) {
  const res = await fetch(path,{...options,headers:{...headers(!!options.body),...(options.headers||{})},credentials:'same-origin'});
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
async function refresh(){
  if(!tokenInput.value.trim()){statusEl.textContent='Enter the local admin token first';return;}
  sessionStorage.setItem('elah-mod-token',tokenInput.value.trim());
  statusEl.textContent='Loading…';
  try{ const lvl=$('score-level')?.value; snapshot=await api('/api/admin/moderation?limit=1000'+(lvl?'&level='+encodeURIComponent(lvl):'')); render(); statusEl.textContent=`Connected · ${snapshot.reports?.length||0} reports · ${snapshot.actions?.length||0} actions`; }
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
function render(){
  $('reports').innerHTML=(snapshot.reports||[]).map(r=>item(`<strong>${esc(r.status)}</strong> · ${esc(r.reason||'report')}<br>Reporter <code>${esc(r.reporterName||'')}</code> → <code>${esc(r.targetName||'')}</code><br><span class="muted">${esc(r.detail||'')} · ${new Date(r.at).toLocaleString()}</span><br><button data-report="resolve_report" data-id="${esc(r.id)}">Resolve</button><button data-report="dismiss_report" data-id="${esc(r.id)}">Dismiss</button>`)).join('')||'No reports.';
  $('actions').innerHTML=(snapshot.actions||[]).map(a=>item(`<strong>${esc(a.action)}</strong> <code>${esc(a.targetName||a.targetSessionHash||'')}</code><br><span class="muted">${esc(a.note||'')} · ${new Date(a.at).toLocaleString()}${a.expiresAt?' · expires '+new Date(a.expiresAt).toLocaleString():''}</span>`)).join('')||'No actions.';
  $('scores').innerHTML=(snapshot.leaderboard||[]).map(s=>item(`<strong>${esc(s.name)}</strong> · ${esc(s.kills)} kills · ${esc(s.time)}s · level ${esc(s.level)} ${s.hidden?'· hidden':''} ${(s.flagged||snapshot.scoreFlags?.[s.id])?'· flagged':''}<br><button data-score="${s.hidden?'restore_score':'hide_score'}" data-id="${esc(s.id)}">${s.hidden?'Unhide':'Hide'}</button><button data-score="${(s.flagged||snapshot.scoreFlags?.[s.id])?'unflag_score':'flag_score'}" data-id="${esc(s.id)}">${(s.flagged||snapshot.scoreFlags?.[s.id])?'Unflag':'Flag'}</button>`)).join('')||'No scores.';
  document.querySelectorAll('[data-report]').forEach(b=>b.onclick=()=>act({action:b.dataset.report,reportId:b.dataset.id,note:$('note').value}));
  document.querySelectorAll('[data-score]').forEach(b=>b.onclick=()=>act({action:b.dataset.score,scoreId:b.dataset.id,note:$('note').value}));
}
$('connect').onclick=refresh; $('refresh').onclick=refresh; if($('score-level-btn'))$('score-level-btn').onclick=refresh;
document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>act({action:b.dataset.action,targetName:$('target').value.trim(),minutes:+$('minutes').value||0,note:$('note').value}));
window.__moderationDev={refresh,get snapshot(){return snapshot;}};
if(tokenInput.value) refresh();
