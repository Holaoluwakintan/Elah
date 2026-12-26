'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { isDeepStrictEqual } = require('util');

/*
 * Local/dev moderation foundation.
 *
 * Public online remains hidden/disabled. This module only gives a future
 * operator durable report/action records and deterministic name/chat
 * filtering. It does not enable public chat, accounts, or leaderboards.
 * Session identifiers are stored only as SHA-256 hashes.
 */

const LEET = { '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '+': 't' };
// Small, explicit starter list. Operators should expand/review it with
// community/language advice before any public launch; context matters and
// false positives must have an appeal path.
const BLOCKED_TERMS = [
  'fuck', 'shit', 'bitch', 'bastard', 'asshole', 'dickhead', 'pussy',
  'nigger', 'nigga', 'faggot', 'retard', 'kill yourself', 'kill urself', 'kys', /* §82 compact/spaced self-harm variants */
  // Curated compounds (§62): whole-token only, never substring matching
  // inside ordinary words.
  'motherfucker', 'bullshit', 'shithead', 'assholes', 'bitches',
  'fucking', 'fucker', 'fuckyou', 'shitty', 'bitchy', // §63 common derivatives
  'fuckoff', 'fuckface', 'fvck', 'phuck', // §82 whole-token compounds (fvcking via inflection)
];
const RESERVED_COMPACT = new Set([
  'admin', 'administrator', 'moderator', 'mod', 'system', 'official',
  'elah', 'elahstaff', 'support', 'server', 'gamemaster', 'gm',
  'staff', 'dev', 'developer', 'owner', 'blossom', // §70 staff/brand impersonation (whole-token only)
]);

const CONFUSABLES = {
  // Small caps + Latin lookalikes (§64): NFKD does not fold these, and the
  // [^a-z0-9] filter step dropped them, so ᴍᴏᴅ/admın/fᴜck passed reserved
  // and profanity checks. Folding affects filter/identity keys only;
  // display names are preserved (Łukasz/Æthel stay themselves).
  '\u1d00':'a','\u0299':'b','\u1d04':'c','\u1d05':'d','\u1d07':'e','\ua730':'f','\u0262':'g','\u029c':'h','\u026a':'i','\u1d0a':'j','\u1d0b':'k','\u029f':'l','\u1d0d':'m','\u0274':'n','\u1d0f':'o','\u1d18':'p','\ua7af':'q','\u0280':'r','\ua731':'s','\u1d1b':'t','\u1d1c':'u','\u1d20':'v','\u1d21':'w','\u02e3':'x','\u028f':'y','\u1d22':'z',
  '\u0131':'i','\u0251':'a','\u0192':'f','\u00f8':'o','\u0142':'l','\u00e6':'ae','\u0153':'oe','\u00df':'ss','\u00fe':'th','\u0283':'sh','\u00f0':'d','\u0111':'d','\u0127':'h','\u014b':'n','\u0167':'t',
  '\u0430':'a','\u0435':'e','\u043e':'o','\u0440':'p','\u0441':'c','\u0445':'x','\u0443':'y','\u0456':'i','\u0458':'j','\u0455':'s','\u04bb':'h','\u043a':'k','\u043c':'m','\u043d':'h','\u0442':'t','\u0432':'b',
  '\u03b1':'a','\u03b5':'e','\u03bf':'o','\u03c1':'p','\u03c4':'t','\u03c7':'x','\u03ba':'k','\u03bd':'v','\u03bc':'u','\u03b9':'i','\u03c5':'u','\u13aa':'a','\uab7a':'a', // §76 upsilon; §77 Cherokee Ꭺ (Ꭺdmin passed as reserved-name evasion)
  '\u0561':'a','\u0565':'e','\u0585':'o','\u0578':'n','\u057d':'u','\u057f':'t','\u0570':'h','\u0571':'j',
  '\u13b7':'m','\uab87':'m','\u1946':'o','\u15b4':'f', // §79 Cherokee/Tai Le/Canadian lookalikes (adᎷin, m᥆d, ᖴuck)
  '\u13a2':'i','\u13a3':'o','\u13a4':'u','\u1403':'i','\u1405':'o','\u140a':'a','\uab72':'i','\uab73':'o','\uab74':'u', // §80 Cherokee/Canadian I/O/U/A lookalikes (admᎢn, mᎣd, sᎤpport, admᐃn)
  '\uab70':'a', // §95 Cherokee lowercase ꭰ (ꭰdmin/ꭰsshole passed reserved + profanity + identity)
};
// Invisible filler letters render as blank but are \p{L}: Ade+U+3164
// looked identical to Ade with a different identity key (§79).
const FILLER_RE = /[\u115f\u1160\u3164\uffa0]/g;
function _splitCamel(value) {
  return String(value || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
}
function normalizeForFilter(value) {
  return _splitCamel(String(value || '').replace(FILLER_RE, ''))
    .split('').map(ch => CONFUSABLES[ch.toLowerCase()] || ch).join('')
    .normalize('NFKD')
    .split('').map(ch => CONFUSABLES[ch.toLowerCase()] || ch).join('') // §77 µ only becomes μ during NFKD: fold again after
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split('')
    .map(ch => LEET[ch] || ch)
    .join('')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}
function compactForFilter(value) {
  return normalizeForFilter(value).replace(/\s+/g, '').replace(/(.)\1{2,}/g, '$1$1');
}
// Sanction identity must distinguish valid non-Latin names: the filter
// normalizer drops them to '' (or a colliding Latin fragment), so a
// name-only block on 李雷 never matched and a李 sanctioned a雷. Keep
// Unicode letters/numbers (confusables/leet folded as in the filter).
function identityNameKey(value) {
  return String(value || '').replace(FILLER_RE, '')
    .split('').map(ch => CONFUSABLES[ch.toLowerCase()] || ch).join('')
    .normalize('NFKD').split('').map(ch => CONFUSABLES[ch.toLowerCase()] || ch).join('') // §77 post-NFKD fold parity
    .replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ''); // §67 identity: no leet/repeat folding (Ade1 != Adei, Bolaaa != Bolaa)
}
function filterVariants(token) {
  const out = new Set([
    token,
    token.replace(/(.)\1{2,}/g, '$1$1'),
    token.replace(/(.)\1+/g, '$1'),
  ]);
  // §76 inflection stripping: fucks/fucked/fuckers/shits/bastards/
  // pussies/niggers passed while curated forms were blocked. Whole-token
  // only, so ordinary words (classes, glass, retardant) stay allowed.
  for (const v of [...out]) {
    if (v.endsWith('ies') && v.length > 4) out.add(v.slice(0, -3) + 'y');
    const stripped = v.replace(/(ers|er|ed|es|s|ing)$/, '');
    if (stripped.length >= 3 && stripped !== v) out.add(stripped);
  }
  return out;
}
// §88 precompute once: normalising every blocked term and rebuilding
// chunk variants per term made each chat message ~1-4ms of event-loop work.
const BLOCKED_TERM_DATA = BLOCKED_TERMS.map(term => {
  const normalized = normalizeForFilter(term);
  return { normalized, compact: normalized.replace(/\s+/g, ''), variants: filterVariants(normalized), multiWord: normalized.includes(' ') };
});
const RESERVED_AFFIX = new Set(['team', 'real', 'the', 'sys', 'ng', 'hq', 'only', 'online', ...RESERVED_COMPACT]); // §82/§88 hoisted
function containsBlockedTerm(value) {
  if (String(value||'').includes('1')) { const alt=String(value).replace(/1/g,'l'); if (alt!==String(value) && containsBlockedTerm(alt)) return true; } /* §81 1 reads as l too (ki11, assho1e) */
  /* §78 trailing leet punctuation glued a letter onto the term
     (fuck! -> fucki, kill yourself! -> yourselfi) and evaded every
     variant; also test the text with that trailing punctuation removed
     before leet folding. Ordinary exclamations stay allowed because
     matching is still whole-token. */
  const detrailed = String(value || '').replace(/[!1@7+$]+(?=$|[^a-zA-Z0-9])/g, '');
  if (detrailed !== String(value || '') && containsBlockedTerm(detrailed)) return true;
  const rawTokens = normalizeForFilter(value).split(' ').filter(Boolean);
  // Join separator evasion ("f u c k") without substring-matching inside
  // ordinary words ("Kyson", "retardant", "the sky's blue").
  const tokens = [];
  let joiningSingles = false;
  for (const token of rawTokens) {
    if (token.length === 1 && joiningSingles) tokens[tokens.length - 1] += token;
    else { tokens.push(token); joiningSingles = token.length === 1; }
    if (token.length !== 1) joiningSingles = false;
  }
  const tokenVariants = tokens.map(filterVariants);
  const joined = ` ${tokens.join(' ')} `;
  // Split-chunk evasion ("Fu Ck", "f uck", "kill your self"): bounded
  // concatenations of adjacent tokens, compared whole — never substring
  // matching inside ordinary words.
  const chunks = new Set();
  for (let i = 0; i < tokens.length; i++) {
    let acc = '';
    for (let j = i; j < Math.min(tokens.length, i + 8); j++) { // §94 five-plus chunk split (ki ll yo ur se lf) evaded the 4-token window; 16-char bound unchanged
      acc += tokens[j];
      if (acc.length > 16) break;
      if (j > i) chunks.add(acc);
    }
  }
  const chunkVariants = [...chunks].map(filterVariants); // §88 once, not per term
  return BLOCKED_TERM_DATA.some(term => {
    if (joined.includes(` ${term.normalized} `)) return true;
    if (chunks.has(term.compact) || chunkVariants.some(set => set.has(term.compact))) return true;
    if (tokenVariants.some(set => set.has(term.compact))) return true; /* §82 killyourself/killurself single token */
    if (term.multiWord) return false;
    return tokenVariants.some(set => [...set].some(v => term.variants.has(v)));
  });
}
function isReservedName(value) {
  if (String(value||'') !== String(value||'').replace(/([a-zA-Z])[0-9]+(?=$|[^a-zA-Z0-9])/g,'$1').replace(/(^|[^a-zA-Z0-9])[0-9]+(?=[a-zA-Z])/g,'$1')) { /* §81 leading-leet 4dmin/0fficial: also judge unstripped form */ const rawCompact=compactForFilter(value); if (RESERVED_COMPACT.has(rawCompact)) return true; if (normalizeForFilter(value).split(' ').some(tok=>RESERVED_COMPACT.has(tok))) return true; }
  // Exact reserved name (trailing digits stripped: admin123), or a reserved
  // word as its own token ("admin team", "mod_ola"). Prefix matching
  // rejected legitimate names like Modupe/Model/Modern/Supporter.
  const cleaned = String(value || '').replace(/([a-zA-Z])[0-9]+(?=$|[^a-zA-Z0-9])/g, '$1').replace(/(^|[^a-zA-Z0-9])[0-9]+(?=[a-zA-Z])/g, '$1'); /* §78 123admin impersonated as surely as Admin1 */
  const normalizedCleaned = normalizeForFilter(cleaned); /* §88 one normalisation */
  const compact = normalizedCleaned.replace(/\s+/g, '').replace(/(.)\1{2,}/g, '$1$1'); if (RESERVED_COMPACT.has(compactForFilter(String(value||'').replace(/1/g,'l')))) return true; /* §81 */
  if (RESERVED_COMPACT.has(compact)) return true;
  // Camel-case compounds (AdminTeam, OfficialElah) and simple plurals
  // (Admins, Moderators) are impersonation too (§62); Modupe/Model/
  // Modern/Supporter stay allowed because tokens must match whole.
  if (normalizedCleaned.split(' ').some(tok =>
    RESERVED_COMPACT.has(tok) || (tok.endsWith('s') && RESERVED_COMPACT.has(tok.slice(0, -1))))) return true;
  // §76 lowercase compounds (adminteam/officialelah/sysadmin/theadmin)
  // passed because only camelCase was segmented. Reserved word + a small
  // impersonation affix, either order; Modupe/Model/Modern/Supporter stay
  // allowed because the remainder must be a whole affix.
  const AFFIX = RESERVED_AFFIX; /* §82 elahng/adminonly impersonation */
  for (const r of RESERVED_COMPACT) {
    if (compact.length <= r.length) continue;
    if (compact.startsWith(r) && AFFIX.has(compact.slice(r.length))) return true;
    if (compact.endsWith(r) && AFFIX.has(compact.slice(0, -r.length))) return true;
  }
  return false;
}
function sessionHash(sessionId) {
  return crypto.createHash('sha256').update(String(sessionId || '')).digest('hex');
}
// Zero-width / bidi-control characters: display-spoofing vectors in chat,
// notes and report fields. Stripped (not rejected) so legitimate text and
// emoji survive; they can never reorder or hide what a moderator reads.
const SPOOF_RE = /[\u061c\u115f\u1160\u180e\u3164\uffa0\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb\u{e0001}\u{e0020}-\u{e007f}]/gu; // §64 Arabic mark/Mongolian vowel sep/deprecated formats/interlinear annotation/tag chars
function stripSpoof(value) { return String(value || '').replace(SPOOF_RE, ''); }
function cleanNote(value) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  const note = stripSpoof(value.normalize('NFC')).trim().replace(/\s+/g, ' ');
  return note.length <= 240 && !/[\u0000-\u001f\u007f]/.test(note) ? note : null;
}

// Store bounds. Caps must evict the *least valuable* records first: a
// report flood must not push still-open reports out of the queue, and
// action history trimming must not silently lift an active mute/block.
const MAX_REPORTS = 1000;
const MAX_ACTIONS = 2000;
const MAX_AUDIT = 1000;
const MAX_SCORE_FLAGS = 1000;
const MAX_ADMIN_INTENTS = 500;
const MAX_IDEMPOTENCY = 500;
const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_STORE_BYTES = 8 * 1024 * 1024;

function trimReports(reports, cap = MAX_REPORTS) {
  if (reports.length <= cap) return reports.slice();
  // Linear selection (a restored/tampered store must not hang startup):
  // resolved/dismissed oldest first, then oldest open.
  let excess = reports.length - cap;
  const drop = new Set();
  for (let i = 0; i < reports.length && excess > 0; i++) {
    if (reports[i].status !== 'open') { drop.add(i); excess--; }
  }
  for (let i = 0; i < reports.length && excess > 0; i++) {
    if (!drop.has(i)) { drop.add(i); excess--; }
  }
  return reports.filter((_, i) => !drop.has(i));
}
function _sameIdentity(a, b) {
  return !!((a.targetSessionHash && a.targetSessionHash === b.targetSessionHash) ||
    (a.targetNameKey && a.targetNameKey === b.targetNameKey));
}
function _isSanction(a) { return a.action === 'mute' || a.action === 'block'; }
function _sanctionActive(a, now) { return _isSanction(a) && (!a.expiresAt || a.expiresAt > now); }
function trimActions(actions, cap = MAX_ACTIONS, now = Date.now()) {
  if (actions.length <= cap) return actions.slice();
  // Linear, semantics-preserving-first trim (§60): the old splice loop
  // was quadratic on restored/tampered stores and could lift a unique
  // active sanction while keeping redundant duplicates. Drop, in order:
  // expired sanctions, un-actions made inert by a later sanction for
  // every identity they could cancel, superseded duplicate sanctions
  // (same kind+identity, no intervening un-action, weaker/equal expiry),
  // then unique active sanctions soonest-expiry first (permanent last).
  const n=actions.length, drop=new Set(); let excess=n-cap;
  const keys=a=>[a.targetNameKey&&'n:'+a.targetNameKey,a.targetSessionHash&&'h:'+a.targetSessionHash].filter(Boolean);
  for(let i=0;i<n&&excess>0;i++){const a=actions[i];if(_isSanction(a)&&!_sanctionActive(a,now)){drop.add(i);excess--;}}
  if(excess>0){const earlier=new Set(); // §67 linear + mixed-channel: sharing name OR hash can cancel
    for(let i=0;i<n&&excess>0;i++){const a=actions[i];if(drop.has(i))continue;
      if(a.action==='unmute'||a.action==='unblock'){const kind=a.action.slice(2);
        const could=keys(a).some(k=>earlier.has(kind+'|'+k));
        if(!could){drop.add(i);excess--;}}
      else if(_sanctionActive(a,now))for(const k of keys(a))earlier.add(a.action+'|'+k);}}
  // inert un-actions: a later PERMANENT sanction exists for each identity
  // key (§68). A merely timed later sanction must not make the un-action
  // droppable: when it expires, the earlier permanent sanction it had
  // cancelled would resurrect.
  if(excess>0){const later=new Set();const inert=[];
    for(let i=n-1;i>=0;i--){const a=actions[i];if(drop.has(i))continue;
      if(a.action==='unmute'||a.action==='unblock'){const kind=a.action.slice(2),ks=keys(a);if(ks.length&&ks.every(k=>later.has(kind+'|'+k)))inert.push(i);}
      else if(_sanctionActive(a,now)&&!a.expiresAt)for(const k of keys(a))later.add(a.action+'|'+k);}
    for(const i of inert.reverse()){if(excess<=0)break;drop.add(i);excess--;}}
  // Superseded duplicates: a sanction is redundant when a stronger
  // or equal later sanction covers every identity channel it covers
  // (singleton subset of a name+hash pair, or identical sets), with
  // no intervening un-action on those channels. Sharing only a name
  // while carrying different hashes is never redundant.
  if(excess>0){const exp=a=>a.expiresAt||Infinity;
    const bestSingle=new Map(),bestPairByKey=new Map(),bestPair=new Map(),lastUn=new Map();
    const afterUn=(idx,ks)=>ks.every(k=>idx>(lastUn.get(k)??-1));
    for(let i=0;i<n;i++){const a=actions[i];if(drop.has(i))continue;
      const ks=keys(a).sort();
      if(a.action==='unmute'||a.action==='unblock'){for(const k of ks)lastUn.set(k,i);continue;}
      if(!_sanctionActive(a,now)||!ks.length)continue;
      const kind=a.action;
      // Current redundant against an earlier superset?
      let redundant=false;
      if(ks.length===1){
        for(const prev of [bestSingle.get(kind+'|'+ks[0]),bestPairByKey.get(kind+'|'+ks[0])]){
          if(prev!==undefined&&!drop.has(prev)&&exp(actions[prev])>=exp(a)&&afterUn(prev,ks)){redundant=true;break;}
        }
      } else {
        const prev=bestPair.get(kind+'|'+ks.join('|'));
        if(prev!==undefined&&!drop.has(prev)&&exp(actions[prev])>=exp(a)&&afterUn(prev,ks))redundant=true;
      }
      if(redundant){if(excess>0){drop.add(i);excess--;}continue;}
      // Current supersedes earlier subsets / identical sets.
      const victims=new Set();
      if(ks.length===1){const prev=bestSingle.get(kind+'|'+ks[0]);if(prev!==undefined)victims.add(prev);}
      else{
        for(const k of ks){const prev=bestSingle.get(kind+'|'+k);if(prev!==undefined)victims.add(prev);}
        const prev=bestPair.get(kind+'|'+ks.join('|'));if(prev!==undefined)victims.add(prev);
      }
      for(const prev of victims){
        if(prev===i||drop.has(prev))continue;
        const pks=keys(actions[prev]);
        if(exp(a)>=exp(actions[prev])&&afterUn(prev,pks)&&excess>0){drop.add(prev);excess--;}
      }
      if(ks.length===1){
        const id=kind+'|'+ks[0],prev=bestSingle.get(id);
        if(prev===undefined||drop.has(prev)||exp(a)>=exp(actions[prev]))bestSingle.set(id,i);
      } else {
        bestPair.set(kind+'|'+ks.join('|'),i);
        for(const k of ks){const id=kind+'|'+k,prev=bestPairByKey.get(id);
          if(prev===undefined||drop.has(prev)||exp(a)>=exp(actions[prev]))bestPairByKey.set(id,i);}
      }
    }}
  // Pair covered per-channel (§93): a name+hash sanction is redundant
  // when each channel is independently covered by a single-channel
  // sanction of the same kind lasting at least as long, with no
  // intervening un-action on that channel between the pair and its
  // cover. The superseded phase above only saw a later pair covering
  // earlier singles (or an earlier pair covering a later single), so
  // at capacity an unmute/new mute was refused MODERATION_CAPACITY
  // while this pair could leave without changing any channel state
  // now or after future expiries (_trimPreservesState backstops).
  if(excess>0){const exp=a=>a.expiresAt||Infinity;
    const fwd=new Map(),best=new Map();
    for(let i=0;i<n;i++){const a=actions[i];if(drop.has(i))continue;const ks=keys(a).sort();if(!ks.length)continue;
      if(a.action==='unmute'||a.action==='unblock'){const kind=a.action.slice(2);for(const k of ks)best.delete(kind+'|'+k);continue;}
      if(!_sanctionActive(a,now))continue;
      if(ks.length===1){const id=a.action+'|'+ks[0];if(exp(a)>(best.get(id)??-Infinity))best.set(id,exp(a));}
      else fwd.set(i,[best.get(a.action+'|'+ks[0])??-Infinity,best.get(a.action+'|'+ks[1])??-Infinity]);}
    best.clear();
    for(let i=n-1;i>=0&&excess>0;i--){const a=actions[i];if(drop.has(i))continue;const ks=keys(a).sort();if(!ks.length)continue;
      if(a.action==='unmute'||a.action==='unblock'){const kind=a.action.slice(2);for(const k of ks)best.delete(kind+'|'+k);continue;}
      if(!_sanctionActive(a,now))continue;
      if(ks.length===1){const id=a.action+'|'+ks[0];if(exp(a)>(best.get(id)??-Infinity))best.set(id,exp(a));continue;}
      const f=fwd.get(i)||[-Infinity,-Infinity];
      const cover=[Math.max(f[0],best.get(a.action+'|'+ks[0])??-Infinity),
                   Math.max(f[1],best.get(a.action+'|'+ks[1])??-Infinity)];
      if(cover[0]>=exp(a)&&cover[1]>=exp(a)){drop.add(i);excess--;}}}
  // Cancelled pairs (§83/§84): an exact sanction/un-action pair that
  // starts and ends inactive can leave together; a sanction whose
  // identity set is a subset of a later un-action's can leave alone
  // (the superset un-action still cancels every channel it covered).
  // Keeping only the un-action while evicting a unique active sanction
  // silently lifts that sanction. The reverse subset must not drop:
  // the uncovered channel would resurrect.
  if(excess>0){
    const state=new Map(),pending=new Map(),pairs=[];
    /* §86 index pending by identity channel: scanning every pending
       sanction for each new action made trim quadratic at normal
       capacity (2,001 distinct mutes blocked for over a second).
       Candidates are direct subset lookups; tainting visits only
       still-untainted overlapping entries, each removed once. */
    const untaintedByChannel=new Map();
    const channelSet=(kind,k)=>{const id=kind+'|'+k;let s=untaintedByChannel.get(id);if(!s){s=new Set();untaintedByChannel.set(id,s);}return s;};
    const removePending=q=>{pending.delete(q.id);for(const k of q.ks)channelSet(q.kind,k).delete(q);};
    const taintOverlapping=(kind,ks,except=new Set())=>{
      const victims=new Set();
      for(const k of ks)for(const q of channelSet(kind,k))if(!except.has(q))victims.add(q);
      for(const q of victims){q.tainted=true;for(const k of q.ks)channelSet(q.kind,k).delete(q);}
    };
    for(let i=0;i<n;i++){
      if(drop.has(i))continue;
      const a=actions[i],ks=keys(a).sort();
      if(!ks.length)continue;
      if(_isSanction(a)){
        if(!_sanctionActive(a,now))continue;
        const id=a.action+'|'+ks.join('|'),old=pending.get(id);
        if(old)removePending(old);
        taintOverlapping(a.action,ks);
        const beforeInactive=ks.every(k=>!state.get(a.action+'|'+k));
        const q={id,kind:a.action,ks,index:i,beforeInactive,tainted:false};
        pending.set(id,q);
        for(const k of ks){channelSet(a.action,k).add(q);state.set(a.action+'|'+k,true);}
      }else if(a.action==='unmute'||a.action==='unblock'){
        const kind=a.action.slice(2);
        const subsets=ks.length===1?[ks]:[[ks[0]],[ks[1]],ks];
        const candidates=subsets.map(sub=>pending.get(kind+'|'+sub.join('|'))).filter(Boolean);
        taintOverlapping(kind,ks,new Set(candidates));
        for(const q of candidates){
          if(q.beforeInactive&&!q.tainted)pairs.push([q.index,i,q.ks.length===ks.length]);
          removePending(q);
        }
        for(const k of ks)state.set(kind+'|'+k,false);
      }
    }
    for(const [a,b,exact] of pairs){
      if(excess<=0)break;
      if(drop.has(a)||drop.has(b))continue;
      drop.add(a);excess--;
      if(exact&&excess>0){drop.add(b);excess--;} /* §84 superset un-action stays: it still guards its extra channel */
    }
  }
  // Shadowed sanctions (§85): scanning backwards, a later un-action or
  // permanent sanction seals its channels; a sanction whose every
  // channel is sealed can leave without changing state (the timed
  // pair + name-only unmute case the pair phase cannot pair).
  if(excess>0){const sealed=new Set(),shadowed=[];
    for(let i=n-1;i>=0;i--){const a=actions[i];if(drop.has(i))continue;const ks=keys(a);if(!ks.length)continue;
      if(a.action==='unmute'||a.action==='unblock'){const kind=a.action.slice(2);for(const k of ks)sealed.add(kind+'|'+k);}
      else if(_sanctionActive(a,now)){
        if(ks.every(k=>sealed.has(a.action+'|'+k)))shadowed.push(i);
        else if(!a.expiresAt)for(const k of ks)sealed.add(a.action+'|'+k);}}
    for(const i of shadowed.reverse()){if(excess<=0)break;drop.add(i);excess--;}}
  if(excess>0){const cand=actions.map((a,i)=>[a,i]).filter(([a,i])=>!drop.has(i))
      .sort((x,y)=>((_sanctionActive(x[0],now)?0:1)-(_sanctionActive(y[0],now)?0:1))||((x[0].expiresAt||Infinity)-(y[0].expiresAt||Infinity))||(x[1]-y[1]));
    for(const [,i] of cand){if(excess<=0)break;drop.add(i);excess--;}}
  return actions.filter((_,i)=>!drop.has(i));
}
function trimScoreFlags(flags, cap = MAX_SCORE_FLAGS, now = Date.now()) {
  const entries = Object.entries(flags)
    .filter(([id, f]) => id.length >= 1 && id.length <= 64 && !/[\u0000-\u001f\u007f]/.test(id) &&
      f && typeof f === 'object' && Number.isFinite(f.flaggedAt) && f.flaggedAt <= now + 5 * 60 * 1000) /* §89 future flags must not evict every new flag */
    .map(([id, f]) => [id, { flaggedAt: f.flaggedAt, note: stripSpoof(f.note).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 240) }]) // §94 controls too
    .sort((a, b) => a[1].flaggedAt - b[1].flaggedAt);
  return Object.fromEntries(entries.slice(-cap)); // fromEntries keeps __proto__ an own key
}

function _hashKey(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}
function _validIdempotencyKey(key) {
  return key === undefined || key === null || key === '' ||
    (typeof key === 'string' && key.length >= 8 && key.length <= 128 && !/[\u0000-\u001f\u007f]/.test(key));
}
function _pruneIdempotency(map, now = Date.now()) {
  const entries = Object.entries(map || {})
    .filter(([k, v]) => /^[a-f0-9]{64}$/.test(k) && v && typeof v === 'object' &&
      /^[a-f0-9]{64}$/.test(v.fingerprint || '') && Number.isFinite(v.at) &&
      v.at <= now && v.at + IDEMPOTENCY_TTL_MS > now &&
      Number.isInteger(v.status) && v.status >= 100 && v.status <= 599 &&
      (v.result === null || (typeof v.result === 'object' && !Array.isArray(v.result))) &&
      JSON.stringify(v.result ?? null).length <= 16384)
    .map(([k, v]) => [k, { fingerprint: v.fingerprint, status: v.status, at: v.at, result: v.result ?? null }])
    .sort((a, b) => a[1].at - b[1].at);
  return Object.fromEntries(entries.slice(-MAX_IDEMPOTENCY));
}
function _validIntent(a) {
  return a && typeof a.id === 'string' && a.id.length >= 1 && a.id.length <= 64 && !/[\u0000-\u001f\u007f]/.test(a.id) && stripSpoof(a.id) === a.id && /* §105 control/bidi ids spoof admin snapshots */
    (a.action === 'hide_score' || a.action === 'restore_score') &&
    typeof a.scoreId === 'string' && a.scoreId.length >= 1 && a.scoreId.length <= 64 &&
    typeof a.hidden === 'boolean' && a.hidden === (a.action === 'hide_score') && Number.isFinite(a.at) && a.at <= Date.now() + 5 * 60 * 1000 && // §67; §94 future intent idempotency pruned instantly, replay could re-apply
    (a.fingerprint === undefined || a.fingerprint === '' || /^[a-f0-9]{64}$/.test(a.fingerprint || '')) &&
    (a.idempotencyKeyHash === undefined || a.idempotencyKeyHash === '' || /^[a-f0-9]{64}$/.test(a.idempotencyKeyHash || ''));
}
function _normalizeIntent(a) {
  return { id: a.id, action: a.action, scoreId: a.scoreId, hidden: a.hidden,
    actor: stripSpoof(a.actor).slice(0, 40) || 'local-admin', at: a.at,
    note: stripSpoof(a.note).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 240),
    fingerprint: a.fingerprint || '', idempotencyKeyHash: a.idempotencyKeyHash || '' };
}
// Restored-store normalization (§62): a tampered/backup record must not
// carry unbounded or wrongly-typed fields into admin snapshots, replay
// results or sanction checks. Known fields only, bounded like creation.
const _boundedField = (v, max) => (typeof v === 'string' ? stripSpoof(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const _hashOrEmpty = v => (typeof v === 'string' && /^[a-f0-9]{64}$/.test(v) ? v : '');
function _normalizeReport(r) {
  if (!r || typeof r.id !== 'string' || !r.id || r.id.length > 64 || /[\u0000-\u001f\u007f]/.test(r.id) || stripSpoof(r.id) !== r.id ||
      !['open', 'resolved', 'dismissed'].includes(r.status) || !Number.isFinite(r.at) ||
      r.at > Date.now() + 5 * 60 * 1000) return null; // §94 future report must not pin the queue head
  return { id: r.id, status: r.status, roomCode: _boundedField(r.roomCode, 16),
    reporterId: _boundedField(r.reporterId, 64), reporterName: _boundedField(r.reporterName, 40),
    reporterSessionHash: _hashOrEmpty(r.reporterSessionHash),
    targetId: _boundedField(r.targetId, 64), targetName: _boundedField(r.targetName, 40),
    targetSessionHash: _hashOrEmpty(r.targetSessionHash), reason: _boundedField(r.reason, 24),
    at: r.at, resolvedAt: Number.isFinite(r.resolvedAt) ? r.resolvedAt : null,
    resolution: _boundedField(r.resolution, 240) };
}
function _normalizeAction(a, now = Date.now()) {
  if (!a || typeof a.id !== 'string' || !a.id || a.id.length > 64 || /[\u0000-\u001f\u007f]/.test(a.id) || stripSpoof(a.id) !== a.id ||
      !['mute', 'unmute', 'block', 'unblock'].includes(a.action) || !Number.isFinite(a.at)) return null;
  // §93 a restored sanction must carry the same validated minutes the
  // live path requires (§88): malformed values (-5, null, "abc",
  // missing, NaN, fractional, over a year) used to floor/clamp to 0,
  // which is permanent. Throwing fails the whole store closed to the
  // backup instead of silently making (or lifting) a sanction. A
  // future-dated `at` likewise cannot extend expiry years out; small
  // clock skew is allowed, mirroring score flags (§89).
  if (a.at > now + 5 * 60 * 1000) throw new Error('moderation action is future-dated');
  const isUn = a.action === 'unmute' || a.action === 'unblock';
  if (!isUn && (!Number.isInteger(a.minutes) || a.minutes < 0 || a.minutes > 525600))
    throw new Error('moderation action minutes invalid');
  const targetName = _boundedField(a.targetName, 40); // §93 controls stripped like every other restored field
  const storedKey = typeof a.targetNameKey === 'string' && a.targetNameKey.length <= 80 &&
    !/[\u0000-\u001f\u007f]/.test(a.targetNameKey) ? a.targetNameKey : '';
  const targetNameKey = targetName ? identityNameKey(targetName) : storedKey;
  const targetSessionHash = _hashOrEmpty(a.targetSessionHash);
  if (!targetNameKey && !targetSessionHash) return null;
  const minutes = isUn ? 0 : a.minutes;
  return { id: a.id, action: a.action, targetName, targetNameKey, targetSessionHash,
    minutes, note: _boundedField(a.note, 240),
    actor: _boundedField(a.actor, 40) || 'local-admin', at: a.at,
    expiresAt: minutes > 0 ? a.at + minutes * 60000 : null }; // §67 derive expiry, restored value cannot extend
}
function _normalizeAudit(a) {
  if (!a || typeof a.action !== 'string' || !Number.isFinite(a.at) || a.at > Date.now() + 5 * 60 * 1000) return null; // §94
  return { id: _boundedField(a.id, 64),
    action: _boundedField(a.action, 40), /* §105 audit action stripped like detail/note/actor */ actor: stripSpoof(a.actor).slice(0, 40) || 'local-admin',
    detail: stripSpoof(a.detail).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 160), // §94 bidi controls in detail too
    note: stripSpoof(a.note).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 240), at: a.at };
}
function _activeSanctionState(actions, at) {
  const state = new Map();
  for (const a of actions) {
    const kind = a.action === 'unmute' || a.action === 'mute' ? 'mute'
      : a.action === 'unblock' || a.action === 'block' ? 'block' : null;
    if (!kind) continue;
    // §63 expired sanctions leave prior state unchanged, mirroring
    // _active(): an expired timed block after a permanent one must not
    // read as inactive and wedge the capacity check.
    if (a.action === kind && a.expiresAt && a.expiresAt <= at) continue;
    const active = a.action === kind;
    if (a.targetNameKey) state.set(kind + '|n:' + a.targetNameKey, active);
    if (a.targetSessionHash) state.set(kind + '|h:' + a.targetSessionHash, active);
  }
  return state;
}

// §85 trim must preserve sanction state now and after every future
// expiry, not only at the trim instant. §87 channels are independent:
// sweep each channel's times descending, adding sanctions as they become
// effective, instead of rebuilding full state per expiry (quadratic:
// ~1s at capacity, tens of seconds on a restored store).
function _channelStates(actions, timesDesc) {
  const timed = [];
  let maxIdx = -1, maxActive = false;
  actions.forEach((a, i) => {
    const active = a.action === 'mute' || a.action === 'block';
    if (active && a.expiresAt) timed.push({ i, expiresAt: a.expiresAt });
    else if (i > maxIdx) { maxIdx = i; maxActive = active; }
  });
  timed.sort((x, y) => y.expiresAt - x.expiresAt);
  const out = new Map(); let ptr = 0;
  for (const t of timesDesc) {
    while (ptr < timed.length && timed[ptr].expiresAt > t) {
      if (timed[ptr].i > maxIdx) { maxIdx = timed[ptr].i; maxActive = true; }
      ptr++;
    }
    out.set(t, maxIdx >= 0 ? maxActive : false);
  }
  return out;
}
function _trimPreservesState(before, after, now) {
  const channels = new Map();
  const collect = (actions, slot) => {
    for (const a of actions) {
      const kind = a.action === 'unmute' || a.action === 'mute' ? 'mute'
        : a.action === 'unblock' || a.action === 'block' ? 'block' : null;
      if (!kind) continue;
      for (const key of [a.targetNameKey && kind + '|n:' + a.targetNameKey,
                         a.targetSessionHash && kind + '|h:' + a.targetSessionHash]) {
        if (!key) continue;
        if (!channels.has(key)) channels.set(key, { before: [], after: [], times: new Set([now]) });
        const ch = channels.get(key);
        ch[slot].push(a);
        if (a.expiresAt && a.expiresAt > now) ch.times.add(a.expiresAt);
      }
    }
  };
  collect(before, 'before'); collect(after, 'after');
  for (const ch of channels.values()) {
    const timesDesc = [...ch.times].sort((x, y) => y - x);
    const want = _channelStates(ch.before, timesDesc);
    const got = _channelStates(ch.after, timesDesc);
    for (const t of timesDesc) if (want.get(t) !== got.get(t)) return false;
  }
  return true;
}

// First record per id wins (§68): a later duplicate in a restored or
// tampered store must not replace the original report/intent.
function firstWins(records){const seen=new Set(),out=[];for(const r of records){if(seen.has(r.id))continue;seen.add(r.id);out.push(r);}return out;}

class ModerationStore {
  constructor(dataDir) {
    this.dir = dataDir;
    this.file = path.join(dataDir, 'moderation.json');
    this.backup = this.file + '.bak';
    this.data = null;
    this.loadError = null;
    try { this.data = this._load(); } catch (e) { this.loadError = e; }
  }
  _empty() { return { version: 1, reports: [], actions: [], scoreFlags: {}, audit: [], adminIntents: [], idempotency: {} }; }
  _parse(raw) {
    const data = JSON.parse(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.reports) || !Array.isArray(data.actions) ||
        !data.scoreFlags || typeof data.scoreFlags !== 'object' || Array.isArray(data.scoreFlags)) {
      throw new Error('moderation store has unexpected shape');
    }
    { const _normReports = data.reports.map(_normalizeReport); if (_normReports.some(r => !r)) throw new Error('moderation store has a malformed report record'); /* §104 present-but-corrupt evidence must fail closed to backup, not drop then overwrite it */
      const _reports = firstWins(_normReports); // duplicate IDs: first wins (§68; Map was last-wins)
      data.reports = trimReports(_reports);
      const _kept = new Set(data.reports.map(r => r.id));
      if (_reports.some(r => r.status === 'open' && !_kept.has(r.id)))
        throw new Error('moderation store open reports exceed cap and trim would drop evidence'); /* §102 fail closed to backup; closed-only trim stays allowed */ }
    { const _normActs = data.actions.map(a => _normalizeAction(a)); if (_normActs.some(a => !a)) throw new Error('moderation store has a malformed action record'); /* §104 corrupt sanction record fails closed */
      const _acts = firstWins(_normActs); // §93 duplicate action IDs first-wins like reports/intents
      data.actions = trimActions(_acts);
      if (data.actions.length < _acts.length && !_trimPreservesState(_acts, data.actions, Date.now()))
        throw new Error('moderation store actions exceed cap and trim would lift a sanction'); /* §85 fail closed to backup, never silently unmute on restore */ }
    { const _now = Date.now(); /* §107 validate every flag before cap trim: a malformed flag past the cap was silently dropped */
      for (const [id, f] of Object.entries(data.scoreFlags))
        if (!(id.length >= 1 && id.length <= 64 && !/[\u0000-\u001f\u007f]/.test(id) && f && typeof f === 'object' && Number.isFinite(f.flaggedAt) && f.flaggedAt <= _now + 5 * 60 * 1000))
          throw new Error('moderation store has a malformed score flag');
      data.scoreFlags = trimScoreFlags(data.scoreFlags); } /* §104 corrupt flag fails closed; cap trim of valid flags stays allowed */
    // §103 present-but-wrong-typed containers are corruption, not a
    // legacy store: fail closed to backup instead of silently
    // dropping audit/intents/idempotency and overwriting the backup
    // on the next persist. Missing keys still default (legacy).
    if ('audit' in data && !Array.isArray(data.audit)) throw new Error('moderation store audit has unexpected shape');
    if ('adminIntents' in data && !Array.isArray(data.adminIntents)) throw new Error('moderation store adminIntents has unexpected shape');
    if ('idempotency' in data && (!data.idempotency || typeof data.idempotency !== 'object' || Array.isArray(data.idempotency)))
      throw new Error('moderation store idempotency has unexpected shape');
    // Audit trail added after v1 shipped: older stores have no audit key.
    { const _normAudit = (Array.isArray(data.audit) ? data.audit : []).map(_normalizeAudit);
      if (_normAudit.some(a => !a)) throw new Error('moderation store has a malformed audit record'); /* §104 corrupt audit entry fails closed */
      data.audit = _normAudit.slice(-MAX_AUDIT); }
    // Pending cross-store intents + idempotency records (added after v1
    // shipped; older stores have neither key). Pending intents are never
    // evicted by the cap on load: a store with more than the cap is
    // corrupt/hostile and must fail closed rather than silently drop an
    // unreconciled hide/restore decision.
    // §103 a present intent that fails validation (future-dated,
    // hidden/action mismatch, malformed fingerprint) is a pending
    // hide/restore decision: fail closed to backup, never drop it.
    if (Array.isArray(data.adminIntents) && data.adminIntents.some(a => !_validIntent(a)))
      throw new Error('moderation store has a malformed pending admin intent');
    data.adminIntents = Array.isArray(data.adminIntents) ? firstWins(data.adminIntents.map(_normalizeIntent)) : [];
    if (data.adminIntents.length > MAX_ADMIN_INTENTS) throw new Error('moderation store has too many pending admin intents');
    { const _idem = data.idempotency && typeof data.idempotency === 'object' && !Array.isArray(data.idempotency) ? data.idempotency : {};
      const _now = Date.now();
      for (const [k, v] of Object.entries(_idem)) { // §104 unexpired-but-malformed replay record fails closed; expired pruning stays
        const expired = v && typeof v === 'object' && Number.isFinite(v.at) && v.at + IDEMPOTENCY_TTL_MS <= _now;
        if (!expired && !(/^[a-f0-9]{64}$/.test(k) && v && typeof v === 'object' && /^[a-f0-9]{64}$/.test(v.fingerprint || '') &&
          Number.isFinite(v.at) && v.at <= _now && Number.isInteger(v.status) && v.status >= 100 && v.status <= 599 &&
          (v.result === null || (typeof v.result === 'object' && !Array.isArray(v.result))) &&
          JSON.stringify(v.result ?? null).length <= 16384))
          throw new Error('moderation store has a malformed idempotency record');
      }
      data.idempotency = _pruneIdempotency(_idem); }
    return data;
  }
  _readBounded(file) {
    // A runaway/corrupt store file must fail closed (backup fallback),
    // never be parsed into memory unbounded at boot.
    const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0));
    try { const st = fs.fstatSync(fd); if (!st.isFile()) throw new Error('moderation store is not a regular file'); if (st.size > MAX_STORE_BYTES) throw new Error('moderation store exceeds size bound'); const buf = Buffer.alloc(st.size); let off = 0; while (off < st.size) { const n = fs.readSync(fd, buf, off, st.size - off, off); if (!n) break; off += n; } return buf.subarray(0, off).toString('utf8'); } finally { fs.closeSync(fd); }
  }
  _load() {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    let mainErr = null;
    try { return this._parse(this._readBounded(this.file)); }
    catch (e) { mainErr = e; }
    // Main missing/corrupt: the backup is the recovery copy either way.
    // Returning empty on ENOENT ignored a good .bak, and the next persist
    // then copied the fresh empty main over it, destroying the history.
    try { const data = this._parse(this._readBounded(this.backup)); this._recoveredFromBackup = true; return data; }
    catch (e) {
      if (mainErr.code === 'ENOENT' && e.code === 'ENOENT') return this._empty();
      throw new Error(`moderation store corrupt and backup unreadable: ${mainErr.message}`);
    }
  }
  get healthy() { return !this.loadError; }
  _persist(payload) {
    if (this.loadError) throw this.loadError;
    if (Buffer.byteLength(payload) > MAX_STORE_BYTES) throw new Error('moderation store exceeds size bound'); // §70 never persist a file load would refuse
    const tmp = `${this.file}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    try {
    const fd = fs.openSync(tmp, 'w', 0o600);
    try { fs.writeFileSync(fd, payload); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    if (!this._recoveredFromBackup) {
      {
        const bakTmp = `${this.backup}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
      try {
        fs.copyFileSync(this.file, bakTmp); fs.chmodSync(bakTmp, 0o600);
        const bakFd = fs.openSync(bakTmp, 'r'); try { fs.fsyncSync(bakFd); } finally { fs.closeSync(bakFd); }
        fs.renameSync(bakTmp, this.backup);
        try { const d = fs.openSync(this.dir, 'r'); try { fs.fsyncSync(d); } finally { fs.closeSync(d); } } catch { /* best-effort */ }
      } catch (e) { try { fs.unlinkSync(bakTmp); } catch { /* gone */ } if (e.code !== 'ENOENT') throw e; }
    }
    }
    fs.renameSync(tmp, this.file);
    try {
      const dirFd = fs.openSync(this.dir, 'r');
      try { fs.fsyncSync(dirFd); } finally { fs.closeSync(dirFd); }
    } catch { /* directory fsync is best-effort on some platforms */ }
    this._recoveredFromBackup = false;
    } catch (e) {
      // A failed persist must not leak its temp file: repeated failures
      // (full disk, replaced main) would litter the data dir unboundedly.
      try { fs.unlinkSync(tmp); } catch { /* already renamed/gone */ }
      throw e;
    }
  }
  // §65: clone + deep-equal for the snapshot/no-op check, so the mutated
  // state is JSON.stringify'd exactly once and that payload is handed
  // to _persist (previously stringified for compare and again to write).
  _mutate(fn) {
    if (this.loadError) throw this.loadError;
    const before = structuredClone(this.data);
    let result;
    try { result = fn(); }
    catch (e) { this.data = before; throw e; } // refused mutations leave no partial state (§62)
    // Not-found / no-op mutations must not persist (or churn the backup):
    // callers return null / leave data untouched and nothing is written.
    if (isDeepStrictEqual(this.data, before)) return result;
    try { this._persist(JSON.stringify(this.data)); }
    catch (e) { this.data = before; throw e; }
    return result;
  }
  // ---- admin mutation + audit atomicity ----
  // Every successful admin mutation and its audit entry (plus any
  // idempotency record) commit in ONE _mutate/persist: a crash or a
  // failed write can never leave an applied-but-unaudited action, nor
  // an audit entry for an action that did not apply. Hide/restore also
  // touch the leaderboard file, so they use a durable pending intent in
  // this store (below) reconciled against the leaderboard on startup.
  _auditEntry({ action, actor = 'local-admin', at = Date.now(), detail = '', note = '' }) {
    return {
      id: crypto.randomBytes(12).toString('base64url'),
      action: String(action || '').slice(0, 40),
      actor: stripSpoof(actor).slice(0, 40) || 'local-admin',
      detail: stripSpoof(detail).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 160), // §100 bidi spoof chars stripped like note (live/restored snapshots agree)
      note: stripSpoof(note).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 240),
      at: Number.isFinite(at) ? at : Date.now(),
    };
  }
  _appendAudit(entry) {
    this.data.audit.push(entry);
    this.data.audit = this.data.audit.slice(-MAX_AUDIT);
  }
  _idemLookup(key, fingerprint, now) {
    if (!key) return null;
    const rec = this.data.idempotency[_hashKey(key)];
    if (!rec) return null;
    if (rec.at + IDEMPOTENCY_TTL_MS <= now) return null; // expired: treated as new
    if (rec.fingerprint !== fingerprint) {
      throw Object.assign(new Error('idempotency key reused with a different request'), { code: 'IDEMPOTENCY_CONFLICT' });
    }
    return rec;
  }
  // Replay peek without applying: hide/flag must answer an idempotent
  // replay even after the score row was evicted (§59).
  peekIdempotency(key, fingerprint, at = Date.now()) {
    if (!_validIdempotencyKey(key)) throw Object.assign(new Error('invalid idempotency key'), { code: 'BAD_IDEMPOTENCY_KEY' });
    const rec = this._idemLookup(key, fingerprint, at);
    return rec ? { result: rec.result, status: rec.status, replayed: true } : null;
  }
  _idemStore(key, fingerprint, status, result, at) {
    if (!key) return;
    this.data.idempotency[_hashKey(key)] = {
      fingerprint, status, at,
      result: JSON.parse(JSON.stringify(result ?? null)),
    };
    this.data.idempotency = _pruneIdempotency(this.data.idempotency, at);
  }
  // Run one audited admin mutation atomically. `apply` mutates this.data
  // and returns { result, detail } or null for not-found (no persist, no
  // audit). Idempotent replay returns the stored result without
  // re-applying or re-auditing.
  adminMutate({ action, actor = 'local-admin', at = Date.now(), idempotencyKey = '', fingerprint = '', status = 200, apply }) {
    if (!_validIdempotencyKey(idempotencyKey)) throw Object.assign(new Error('invalid idempotency key'), { code: 'BAD_IDEMPOTENCY_KEY' });
    const replay = this._idemLookup(idempotencyKey, fingerprint, at);
    if (replay) return { result: replay.result, status: replay.status, replayed: true };
    return this._mutate(() => {
      const applied = apply();
      if (!applied) return null;
      const audit = this._auditEntry({ action, actor, at, detail: applied.detail || '', note: applied.note || '' });
      this._appendAudit(audit);
      this._idemStore(idempotencyKey, fingerprint, status, applied.result, at);
      return { result: applied.result, status, replayed: false, audit };
    });
  }
  get pendingIntentCount() { return this.healthy ? this.data.adminIntents.length : 0; }
  // Durable intent for a leaderboard hide/restore, written BEFORE the
  // leaderboard file is touched. Reconcile rolls it forward (apply +
  // audit + idempotency in one persist) so a crash in either window —
  // before the leaderboard write or before the audit write — converges
  // to exactly one applied, audited mutation.
  beginScoreVisibilityIntent({ action, scoreId, hidden, actor = 'local-admin', at = Date.now(), idempotencyKey = '', fingerprint = '', note = '' }) {
    if (!_validIdempotencyKey(idempotencyKey)) throw Object.assign(new Error('invalid idempotency key'), { code: 'BAD_IDEMPOTENCY_KEY' });
    const replay = this._idemLookup(idempotencyKey, fingerprint, at);
    if (replay) return { replayed: true, result: replay.result, status: replay.status };
    if (idempotencyKey) {
      const pending = this.data.adminIntents.find(i => i.idempotencyKeyHash === _hashKey(idempotencyKey));
      if (pending) {
        if (pending.fingerprint !== fingerprint) {
          throw Object.assign(new Error('idempotency key reused with a different request'), { code: 'IDEMPOTENCY_CONFLICT' });
        }
        return { replayed: false, intent: pending, resumed: true };
      }
    }
    if (this.data.adminIntents.length >= MAX_ADMIN_INTENTS) {
      throw Object.assign(new Error('too many pending admin intents'), { code: 'ADMIN_INTENTS_FULL' });
    }
    return this._mutate(() => {
      const intent = {
        id: crypto.randomBytes(12).toString('base64url'),
        action, scoreId: String(scoreId).slice(0, 64), hidden: !!hidden,
        actor: stripSpoof(actor).slice(0, 40) || 'local-admin',
        at, fingerprint, note: stripSpoof(note).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 240),
        idempotencyKeyHash: idempotencyKey ? _hashKey(idempotencyKey) : '',
      };
      this.data.adminIntents.push(intent);
      return { replayed: false, intent };
    });
  }
  completeScoreVisibilityIntent(intentId, result, at = Date.now()) {
    return this._mutate(() => {
      const i = this.data.adminIntents.findIndex(x => x.id === intentId);
      if (i === -1) return null;
      const [intent] = this.data.adminIntents.splice(i, 1);
      const audit = this._auditEntry({ action: intent.action, actor: intent.actor, at: intent.at, detail: `score ${intent.scoreId}`, note: intent.note || '' });
      this._appendAudit(audit);
      if (intent.idempotencyKeyHash) {
        this.data.idempotency[intent.idempotencyKeyHash] = {
          // §103 replay TTL runs from completion, not intent creation:
          // an intent reconciled after the TTL must not lose its
          // replay record in the same persist that creates it.
          fingerprint: intent.fingerprint, status: 200, at,
          result: JSON.parse(JSON.stringify(result ?? null)),
        };
        this.data.idempotency = _pruneIdempotency(this.data.idempotency, at);
      }
      return { intent, audit };
    });
  }
  abortScoreVisibilityIntent(intentId) {
    return this._mutate(() => {
      const i = this.data.adminIntents.findIndex(x => x.id === intentId);
      if (i === -1) return null;
      return this.data.adminIntents.splice(i, 1)[0];
    });
  }
  // Roll every pending hide/restore intent forward against the
  // leaderboard store. Intents whose score no longer exists are dropped
  // without an audit entry (no mutation ever applied). Returns the
  // number reconciled; throws on persist failure with the intent left
  // pending for the next attempt. Caller must hold the instance lock.
  reconcileScoreVisibilityIntents(store, at = Date.now()) {
    let done = 0;
    for (const intent of [...this.data.adminIntents]) {
      const score = store.getScore(intent.scoreId);
      if (!score) { this.abortScoreVisibilityIntent(intent.id); done++; continue; }
      const updated = store.setScoreHidden(intent.scoreId, intent.hidden);
      if (!updated) { this.abortScoreVisibilityIntent(intent.id); done++; continue; }
      this.completeScoreVisibilityIntent(intent.id, { score: updated }, at);
      done++;
    }
    return done;
  }
  // Dedupe identity, shared by addReport and the hasOpenReport peek so
  // the peek is exact (§65): same session hashing, same reason cleanup.
  _reportKeys(report) {
    return {
      reporterSessionHash: report.reporterSessionId ? sessionHash(report.reporterSessionId) : '',
      targetSessionHash: report.targetSessionId ? sessionHash(report.targetSessionId) : '',
      reason: stripSpoof(report.reason).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 24),
    };
  }
  _openReport({ reporterSessionHash, targetSessionHash, reason }) {
    if (!reporterSessionHash || !targetSessionHash) return null;
    return this.data.reports.find(r => r.status === 'open' &&
      r.reporterSessionHash === reporterSessionHash &&
      r.targetSessionHash === targetSessionHash && r.reason === reason) || null;
  }
  // Exact dedupe peek: true iff addReport would return the existing
  // open report without persisting, so the server can ack a repeat
  // without spending any global mutation budget.
  hasOpenReport(report) {
    if (this.loadError) throw this.loadError;
    return !!this._openReport(this._reportKeys(report));
  }
  // §65: a queue already holding MAX_REPORTS open reports refuses new
  // ones instead of evicting the oldest open evidence to make room.
  // Closed reports still trim first, so this is only true when every
  // slot is open evidence awaiting a moderator.
  isReportQueueFull() {
    if (this.loadError) throw this.loadError;
    let open = 0;
    for (const r of this.data.reports) if (r.status === 'open' && ++open >= MAX_REPORTS) return true;
    return false;
  }
  addReport(report) {
    if (this.loadError) throw this.loadError;
    const { reporterSessionHash, targetSessionHash, reason } = this._reportKeys(report);
    // One open report per reporter→target→reason: repeat taps (or a flood
    // from one guest) cannot evict other players' open reports from the
    // capped queue. A fresh report is allowed once the old one is closed.
    const existing = this._openReport({ reporterSessionHash, targetSessionHash, reason });
    if (existing) return { ...existing, deduped: true };
    if (this.isReportQueueFull()) {
      throw Object.assign(new Error('moderation report queue is full'),
        { code: 'REPORT_QUEUE_FULL', status: 503 });
    }
    const field = (v, max) => stripSpoof(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
    return this._mutate(() => {
      const entry = {
        id: crypto.randomBytes(12).toString('base64url'),
        status: 'open',
        roomCode: field(report.roomCode, 16),
        reporterId: field(report.reporterId, 64),
        reporterName: field(report.reporterName, 40),
        reporterSessionHash,
        targetId: field(report.targetId, 64),
        targetName: field(report.targetName, 40),
        targetSessionHash,
        reason,
        at: Number.isFinite(report.at) ? report.at : Date.now(),
        resolvedAt: null,
        resolution: '',
      };
      this.data.reports.push(entry);
      this.data.reports = trimReports(this.data.reports);
      return entry;
    });
  }
  _applyReportStatus(id, status, note, at) {
    const report = this.data.reports.find(r => r.id === id);
    if (!report) return null;
    // A closed report is final: a second resolve/dismiss (new request,
    // not an idempotent replay — replays return before apply runs)
    // must not overwrite status/resolvedAt/resolution or add audit.
    if (report.status !== 'open') {
      throw Object.assign(new Error('Report already closed'), { code: 'REPORT_CLOSED', status: 409 });
    }
    report.status = status;
    report.resolvedAt = at;
    report.resolution = note || '';
    return report;
  }
  setReportStatus(id, status, note, at) {
    return this._mutate(() => this._applyReportStatus(id, status, note, at));
  }
  _applyAction({ action, targetName = '', targetSessionHash = '', minutes = 0, note = '', at = Date.now(), actor = 'local-admin' }) {
    // Unmute/unblock are permanent cancellations, never timed (§59):
    // a minutes value supplied for them (dev UI default 1440) must not
    // let the original sanction reactivate when the un-action expires.
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 525600) throw Object.assign(new Error('minutes must be an integer 0-525600'), { code: 'BAD_MINUTES', status: 400 }); /* §88 malformed minutes must never clamp into a year/permanent sanction */
    const entryMinutes = (action === 'unmute' || action === 'unblock') ? 0 : minutes;
    const entry = {
      id: crypto.randomBytes(12).toString('base64url'),
      action,
      targetName: stripSpoof(targetName).slice(0, 40),
      targetNameKey: identityNameKey(targetName),
      targetSessionHash: String(targetSessionHash || ''),
      minutes: entryMinutes,
      note: stripSpoof(note).slice(0, 240),
      actor: stripSpoof(actor).slice(0, 40) || 'local-admin',
      at,
      expiresAt: entryMinutes > 0 ? at + entryMinutes * 60000 : null,
    };
    if (this.data.actions.length >= MAX_ACTIONS) { // §94 desired state already holds: audited no-op, not a capacity refusal loop
      const kind = action.replace(/^un/, ''), isUn = action.startsWith('un');
      const channels = [entry.targetNameKey && ['n', entry.targetNameKey], entry.targetSessionHash && ['h', entry.targetSessionHash]].filter(Boolean);
      // §95 sanction state is insertion-order based (_active), so the
      // no-op decision must be too: an unmute restored before the mute
      // in order but with a later `at` (clock correction) made the
      // timestamp comparison report success while the mute stayed.
      const covered = ([ch, key]) => {
        // §98 mirror _active exactly: an expired timed sanction leaves
        // prior state unchanged, so permanent-then-expired-timed is
        // still active. Looking only at the last action reported an
        // audited unmute success while the sanction stayed, and
        // pre-empted the trim that would have made room.
        let active = false;
        for (const a of this.data.actions) {
          if (!(ch === 'n' ? a.targetNameKey === key : a.targetSessionHash === key)) continue;
          if (a.action === kind && (!a.expiresAt || a.expiresAt > at)) active = true;
          else if (a.action === 'un' + kind) active = false;
        }
        return active;
      };
      if (isUn && channels.length && channels.every(c => !covered(c))) return entry; // duplicate sanction keeps §89 refusal
    }
    const candidate = [...this.data.actions, entry];
    const trimmed = trimActions(candidate, MAX_ACTIONS, at);
    if (!trimmed.some(a => a.id === entry.id)) { /* §89 duplicate at capacity: never audit a discarded sanction as new */
      throw Object.assign(new Error('moderation action store at capacity'), { code: 'MODERATION_CAPACITY', status: 503 });
    }
    if (trimmed.length < candidate.length) {
      // At capacity, trimming must never silently discard the new
      // sanction or lift an unrelated one while reporting success (§62).
      if (!_trimPreservesState(candidate, trimmed, at)) {
        throw Object.assign(new Error('moderation action store at capacity'), { code: 'MODERATION_CAPACITY', status: 503 });
      }
    }
    this.data.actions = trimmed;
    return entry;
  }
  addAction(args) {
    return this._mutate(() => this._applyAction(args));
  }
  _actionIndex() {
    const acts=this.data.actions;
    if(this._idxFor===acts&&this._idxLen===acts.length)return this._idx;
    const idx=new Map();
    acts.forEach((a,i)=>{for(const k of [a.targetNameKey&&'n:'+a.targetNameKey,a.targetSessionHash&&'h:'+a.targetSessionHash].filter(Boolean)){if(!idx.has(k))idx.set(k,[]);idx.get(k).push(i);}});
    this._idxFor=acts;this._idxLen=acts.length;this._idx=idx;return idx;
  }
  _active(kind, { name = '', sessionId = '', hash = '' } = {}, at = Date.now()) {
    const nameKey = identityNameKey(name);
    const h = hash || (sessionId ? sessionHash(sessionId) : '');
    const idx=this._actionIndex(), seen=new Set(), order=[];
    for(const k of [nameKey&&'n:'+nameKey,h&&'h:'+h].filter(Boolean))for(const i of idx.get(k)||[])if(!seen.has(i)){seen.add(i);order.push(i);}
    order.sort((a,b)=>a-b);
    // Name and exact-session are separate channels: a name-only
    // unmute must not silently cancel an exact-session mute (and an
    // exact unmute does not lift a broader name sanction).
    let nameActive=false, hashActive=false;
    for(const i of order){const a=this.data.actions[i];
      const byName=!!(nameKey&&a.targetNameKey===nameKey);
      const byHash=!!(h&&a.targetSessionHash===h);
      if(a.action===kind&&(!a.expiresAt||a.expiresAt>at)){if(byName)nameActive=true;if(byHash)hashActive=true;}
      if(a.action===`un${kind}`){if(byName)nameActive=false;if(byHash)hashActive=false;}}
    return nameActive||hashActive;
  }
  isMuted(identity, at) { return this.healthy && this._active('mute', identity, at); }
  isBlocked(identity, at) { return this.healthy && this._active('block', identity, at); }
  _applyScoreFlag(scoreId, flagged, note, at) {
    if (flagged) {
      // __proto__ must be an own flag key, not a prototype assignment (§62).
      const next = trimScoreFlags(Object.fromEntries([
        ...Object.entries(this.data.scoreFlags),
        [scoreId, { flaggedAt: at, note: note || '' }],
      ]), MAX_SCORE_FLAGS, at); // bounded; oldest flags evict first
      if (!Object.hasOwn(next, scoreId)) throw Object.assign(new Error('moderation score-flag store at capacity'), { code: 'MODERATION_CAPACITY', status: 503 }); /* §89 no success audit for an evicted flag */
      this.data.scoreFlags = next;
    } else delete this.data.scoreFlags[scoreId];
    return { scoreId, flagged: flagged ? Object.hasOwn(this.data.scoreFlags, scoreId) : false };
  }
  setScoreFlag(scoreId, flagged, note, at) {
    return this._mutate(() => this._applyScoreFlag(scoreId, flagged, note, at));
  }
  // Append-only record of successful admin mutations (who/what/when).
  // Bounded strings only; never stores tokens, notes beyond the action
  // record itself, or raw session ids. Capped so it cannot grow the store.
  // Legacy standalone audit append. Admin paths must use adminMutate /
  // the score-visibility intent flow so mutation+audit commit together;
  // this remains only for compatibility with older callers/tests.
  recordAudit(args) {
    return this._mutate(() => {
      const entry = this._auditEntry(args);
      this._appendAudit(entry);
      return entry;
    });
  }
  // Triage-ordered reports (open/repeat-target first, §73) and newest-
  // first actions/audit plus totals, so admin
  // API/CLI/UI can page past the old fixed 200 with limit/offset.
  // scoreFlags/pendingIntents stay whole (bounded maps/queues the UI
  // needs for flag state); their totals are reported too.
  snapshot(limit = 200, offset = 0) {
    if (this.loadError) throw this.loadError;
    // Clamp: slice(-0) would return the whole store, slice(-NaN) nothing.
    const n = Number.isFinite(limit) ? Math.min(1000, Math.max(1, Math.floor(limit))) : 200;
    const start = Number.isFinite(offset) ? Math.min(100000, Math.max(0, Math.floor(offset))) : 0;
    const page = rows => rows.slice().reverse().slice(start, start + n);
    // §73 triage order for reports only: open before closed, repeat
    // targets first, newest first inside each group. Closed history can
    // no longer bury the only open report past page 1.
    const openCounts = new Map();
    for (const r of this.data.reports) if (r.status === 'open') openCounts.set(r.targetSessionHash, (openCounts.get(r.targetSessionHash) || 0) + 1);
    const reportPage = this.data.reports.map((r, i) => ({ r, i })).sort((a, b) => {
      const ao = a.r.status === 'open', bo = b.r.status === 'open';
      if (ao !== bo) return ao ? -1 : 1;
      if (ao) {
        const byTarget = (openCounts.get(b.r.targetSessionHash) || 0) - (openCounts.get(a.r.targetSessionHash) || 0);
        if (byTarget) return byTarget;
      }
      return (Number(b.r.at) || 0) - (Number(a.r.at) || 0) || b.i - a.i;
    }).slice(start, start + n).map(x => x.r);
    const totals = {
      reports: this.data.reports.length,
      actions: this.data.actions.length,
      audit: this.data.audit.length,
      scoreFlags: Object.keys(this.data.scoreFlags).length,
      pendingIntents: this.data.adminIntents.length,
    };
    return { /* §89 snapshot is a copy: mutating it must not mutate the store unaudited */
      reports: reportPage.map(r => structuredClone(r)),
      actions: page(this.data.actions).map(a => ({ ...a })),
      scoreFlags: Object.fromEntries(Object.entries(this.data.scoreFlags).map(([k, v]) => [k, { ...v }])),
      audit: page(this.data.audit).map(a => ({ ...a })),
      pendingIntents: this.data.adminIntents.map(i => ({ ...i })),
      limit: n,
      offset: start,
      totals,
      reportsTotal: totals.reports,
      actionsTotal: totals.actions,
      auditTotal: totals.audit,
    };
  }
}

module.exports = {
  BLOCKED_TERMS, normalizeForFilter, compactForFilter, identityNameKey, containsBlockedTerm,
  isReservedName, sessionHash, cleanNote, stripSpoof, ModerationStore,
  trimReports, trimActions, trimScoreFlags,
  MAX_REPORTS, MAX_ACTIONS, MAX_AUDIT, MAX_SCORE_FLAGS,
  MAX_ADMIN_INTENTS, MAX_IDEMPOTENCY, IDEMPOTENCY_TTL_MS,
};
