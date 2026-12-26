#!/usr/bin/env node
// Local-only beta feedback import + triage. No network, no tracker.
// Usage:
//   node scripts/beta_triage.js report1.txt [report2.txt ...] [--wave 1] [--start 1] [--format md|csv|json]
//   cat report.txt | node scripts/beta_triage.js --stdin
// Parses the in-game beta report format, redacts emails/phone numbers,
// classifies category + severity (docs/BETA-FEEDBACK-TRIAGE.md rules),
// fingerprints for dedupe, and prints a log table ready to paste.
import { openSync, readSync, closeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const MAX_REPORT_CHARS = 200_000; // paste-bomb guard; real reports are ~1-2k
const MAX_TOTAL_INPUT_BYTES = 10 * 1024 * 1024; // whole bundle cap, enforced while reading (§59)
function readBounded(fd, budget = { total: 0 }) {
  const chunks = [];
  const buf = Buffer.alloc(64 * 1024);
  for (;;) {
    const n = readSync(fd, buf, 0, buf.length, null);
    if (!n) break;
    budget.total += n; // one shared cap across every file + stdin (§62)
    if (budget.total > MAX_TOTAL_INPUT_BYTES) throw Object.assign(new Error(`report input exceeds the ${MAX_TOTAL_INPUT_BYTES / 1048576} MiB bundle limit`), { code: 'ELAH_INPUT_TOO_LARGE' });
    chunks.push(Buffer.from(buf.subarray(0, n)));
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function redact(text) {
  // Labelled diagnostics that must survive redaction are held aside first:
  // an endless seed is a public challenge/daily identifier, not a credential
  // (laststand-<epoch-ms> otherwise looks like a phone number, a long hex
  // seed like a token), and a labelled date/time is triage data, not a
  // phone number. The exception is label-scoped and length/charset bounded;
  // unlabelled lookalikes are still redacted below.
  const held = [];
  const hold = (value) => { held.push(value); return `\uE000${held.length - 1}\uE001`; };
  const secretish = /password|passwd|token|secret|api[-_ ]?key|invite|room code|@|https?:/i;
  // §108 a seed label must not hold a phone or room code embedded after
  // words ('seed: call 0803 123 4567', 'seed: my room ABCD1234', bare
  // 11-digit 'seed: 08031234567'). Known seed shapes survive: epoch-ms
  // (13 digits), laststand-<epoch>, elah-daily-<date>, elah-week-<n>,
  // long hex, and short custom seeds.
  const seedUnsafe = (v) => {
    if (secretish.test(v) || /\b(?:room|invite)\b/i.test(v)) return true;
    if (v.split(/[^A-Za-z0-9]+/).some(tok => /^[A-Za-z0-9]{8}$/.test(tok) && /[A-Za-z]/.test(tok) && /\d/.test(tok))) return true; /* §109 join uppercases: lowercase copy is still a usable room code */
    if (/^(?:laststand-\d{13}|elah-daily-\d{4}-\d{2}-\d{2}|elah-week-\d+|\d{13}|[A-Fa-f0-9]{32,})$/.test(v)) return false;
    for (const m of v.matchAll(/\+?\(?\d[\d\s()._/-]{7,}\d/g)) { /* §109 slash/underscore phone separators */
      const digits = m[0].replace(/\D/g, '');
      if (digits.length >= 10 && digits.length !== 13) return true;
      if (digits.length === 13 && m[0].trim() !== v) return true;
    }
    return false;
  };
  let out = String(text ?? '').replace(/[\uE000\uE001]/g, '')
    // Structured seed segment: value may contain spaces, ends at the next
    // diagnostics segment (boss) or end of line.
    .replace(/(\bendless[ _-]?seed\s*[:=]\s*)([^\n·]{1,128}?)(?=\s*·|\s*$)/gim,
      (m, label, value) => {
        const v = value.trim();
        if (v && v !== '-' && seedUnsafe(v)) return label + '[redacted]'; /* §105/§108 secret/phone/room-code under a seed label is still a secret */
        return v && v !== '-' && /^[A-Za-z0-9][A-Za-z0-9 ._~+/-]*$/.test(v)
          ? label + hold(v) : m;
      })
    .replace(/(\b(?:endless[ _-]?seed|seed)\s*[:=]\s*)(\+?\d[\d().-]*\s[\d\s().-]*\d)/gi,
      (m, label, value) => value.replace(/\D/g, '').length >= 10 ? label + '[redacted]' : m) /* §105 phone under a seed label, spaces included */
    // Generic labelled seed: single token only.
    .replace(/(\b(?:endless[ _-]?seed|seed)\s*[:=]\s*)([A-Za-z0-9][A-Za-z0-9._~+/-]{0,127})/gi,
      (m, label, value) => value === '-' ? m : seedUnsafe(value) ? label + '[redacted]' : label + hold(value)) /* §105/§108 generic seed must not re-hold what the structured hold refused */
    // Labelled date/time/local segment (ISO, locale with spaces/commas,
    // timezone names): digits + date punctuation only, no secrets.
    .replace(/(\b(?:date\/time|timestamp|reported at|date|time|local)\s*[:=]\s*)([^\n·]{1,80}?)(?=\s*·|\s*$)/gim,
      (m, label, value) => {
        const v = value.trim();
        return /\d/.test(v) && !secretish.test(v) && v.replace(/\D/g, '').length < 10 && /^[A-Za-z0-9 ,.:/+\-()]+$/.test(v) && /(?:(?:19|20)\d{2}|\d{1,2}[:/.-]\d{1,2}|\b(?:am|pm|utc|gmt|wat)\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b)/i.test(v) /* §104/§105 'time: call 0803 123 4567' is a phone, not a held timestamp; bare-word alternative re-held it */
          ? label + hold(v) : m;
      });
  const proseCommon = /^(?:wrong|broken|missing|invalid|needed|required|screen|field|prompt|reset|expired|empty|blank|hidden|visible|shared|leaked|exposed)$/i;
  const proseSecret = (label, value) => {
    if (!value || proseCommon.test(value)) return false;
    if (/code$/i.test(label)) return value.length >= 4;
    return true; /* §105 'password is hunter' / passphrase leaked under the digit/case/length threshold; common UI words above still survive */
  };
  out = out
    // Prose secrets ("my password is hunter2", "room code ABCD1234") are
    // just as sensitive in a shared log as labelled ones. Common UI words
    // survive so "password is wrong" / "invite code screen is broken"
    // stay readable triage text.
    .replace(/\b(password|passwd|pwd|token|api[-_ ]?key|secret|invite code|room code|(?:join |room |invite )?code)\s+(?:is|was)\s+["'!@#$%^&*]*([A-Za-z0-9][A-Za-z0-9._~+\/-]{2,199}(?: [A-Za-z0-9][A-Za-z0-9._~+\/-]{1,63}){0,7})["']?/gi,
      (m, label, value) => proseSecret(label, value.split(' ')[0]) ? `${label} [redacted]` : m) /* §104/§105 quoted/! password prose, passphrases, bare code is … */
    .replace(/\b(invite code|room code|join code|invite|room)\s+([A-Za-z0-9][A-Za-z0-9._~+\/-]{3,199})/gi,
      (m, label, value) => (/^(?:invite|room)$/i.test(label) && !(/\d/.test(value) && /[A-Za-z]/.test(value))) ? m : proseSecret(label, value) ? `${label} [redacted]` : m) /* §105 bare invite/room <code-shaped> */
    // §67 exported saves + bare prose secrets ("password hunter2",
    // "invite: AB12CD", "token abcdefghij") and long base64 blobs.
    .replace(/\b(save|export(?:ed)? save|save (?:text|code|data))\s*[:=]\s*\S{8,}/gi, '$1: [redacted]') // §101 bounded caps leaked the tail
    .replace(/\b(password|passwd|pwd|token|api[-_ ]?key|secret|invite)\s*[:=]\s*([A-Za-z0-9][A-Za-z0-9._~+\/-]{2,199})/gi,
      (m,label,value)=>proseSecret(label,value)?`${label}: [redacted]`:m)
    .replace(/\b(password|passwd|pwd|token|api[-_ ]?key|secret)\s+["'!@#$%^&*]*([A-Za-z0-9][A-Za-z0-9._~+\/-]{2,199})["']?/gi,
      (m,label,value)=>proseSecret(label,value)?`${label} [redacted]`:m) /* §104 quoted bare prose secret */
    .replace(/\b[A-Za-z0-9+\/_-]{32,}={0,2}\b/g, m =>
      (/[a-z]/.test(m)&&/[A-Z]/.test(m)&&/\d/.test(m))||/==$/.test(m) ? '[blob redacted]' : m)
    // Labelled secrets first: passwords, tokens, API keys, room/invite codes
    // (a room code is an invite credential — handbook §1: never collect codes).
    .replace(/\b(password|passwd|pwd|token|api[-_ ]?key|secret|invite code|room code|code)\s*[:=]\s*\S+/gi, '$1: [redacted]')
    .replace(/\b(authorization|cookie|set-cookie)\s*[:=][^\n]*/gi, '$1: [redacted]') // §100/§101 whole header value to end of line; a cap leaked the tail
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [redacted]')
    // JWT-shaped and long hex/base64 blobs (session/save dumps).
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[token redacted]')
    .replace(/\b[A-Fa-f0-9]{32,}\b/g, '[hex redacted]')
    // URLs carrying a query string may embed tokens/codes; keep the host path.
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+(?::[^\s/@]*)?@/gi, '$1[redacted]@') // §104 URL userinfo credentials
    .replace(/(https?:\/\/[^\s?#]+)\?\S*/gi, '$1?[redacted]')
    .replace(/(https?:\/\/[^\s#]+)#\S*/gi, '$1#[redacted]')
    .replace(/\bELAHG?1\.[A-Za-z0-9._~+/-]{4,}/g, '[code redacted]')
    .replace(/\b(elah_session|x-elah-admin|cookie|set-cookie)\s*[:=]\s*\S+/gi, '$1: [redacted]')
    .replace(/[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,255}\.[A-Za-z]{2,24}/g, '[email redacted]')
    // Phone-like runs only: >=10 digits, and never a date (diagnostics
    // date/time must survive triage; the old pattern ate 2026-12-23).
    .replace(/\+?\(?\d[\d\s().-]{8,}\d/g, (m) =>
      (/^\d{4}-\d{2}-\d{2}/.test(m) || /^\d{2}-\d{2}-\d{4}/.test(m) ||
        /^\d{8}-\d{4}\b/.test(m) || m.replace(/\D/g, '').length < 10) ? m : '[number redacted]');
  return out.replace(/\uE000(\d+)\uE001/g, (m, i) => held[Number(i)] ?? m);
}

export function parseReport(raw) {
  const text = redact(String(raw ?? '').slice(0, MAX_REPORT_CHARS));
  const grab = (re) => { const m = text.match(re); return m ? m[1].trim() : ''; };
  // A labelled diagnostics segment: at line start or after the · separator,
  // value runs to the next segment or end of line (so multi-word values
  // such as locale dates and variant names survive whole).
  const STOP = String.raw`(?=\s*·|\s+(?:endless[ _-]?(?:mode|variant|seed)|mode|variant|seed|boss(?: phase)?|wave|date/time|local|category|severity|frequency|password|token|secret|code)\s*[:=]|\s*$)`;
  const seg = (labels) => grab(new RegExp(`(?:^|·\\s*)\\s*(?:${labels})\\s*[:=]\\s*([^\\n]+?)${STOP}`, 'im'));
  const anywhere = (labels) => grab(new RegExp(`\\b(?:${labels})\\s*[:=]\\s*([^\\n]+?)${STOP}`, 'im'));
  const feedbackLabel = grab(/(?:^|·\s*)\s*\*{0,2}feedback:\*{0,2}\s*([\s\S]*)$/im);
  const legacyBoot = text.match(/^ELAH\s+(\S+)\s+boot error\s*\n?([\s\S]*)$/im); // §86 pre-fix boot-catch reports already copied by testers
  const structured = /ELAH WARRIOR (?:beta|early boot) report|^\s*(?:version|errors|report id)\s*:/im.test(text) || !!legacyBoot;
  const cleanStructured = (v) => {
    let out = String(v || '').replace(/^·\s*/, '').replace(/\s*·.*$/, '').trim();
    out = out.replace(/\s+expected\/screenshot.*$/i, '').replace(/^expected\/screenshot.*$/i, '').trim();
    return /^[\p{L}\p{N}]/u.test(out) ? out : '';
  };
  return {
    reportId: seg('report id'),
    category: cleanStructured(seg('category')),
    playerSeverity: cleanStructured(seg('severity')),
    frequency: cleanStructured(seg('frequency')),
    version: grab(/version:\s*([^\s·]+)/) || (legacyBoot ? legacyBoot[1] : ''),
    level: grab(/level\/world:\s*(\d+)/),
    phase: grab(/level\/world:[^\n]*?· phase:\s*([^\s·]+)/) || grab(/(?<!boss )phase:\s*([^\s·]+)/),
    stage: grab(/stage:\s*([^\s·]+)/),
    chaptersDone: grab(/chapters done:\s*(\d+\/\d+)/),
    // Date in whatever format the report carries (ISO, ISO with a space,
    // locale "12/24/2026, 11:08:49 PM", "24 Dec 2026 23:08 WAT"): the whole
    // segment, not just the first token. Local time kept separately.
    dateTime: (anywhere('date\\/time|timestamp|reported at|date') || seg('time')).slice(0, 80),
    localDateTime: seg('local').slice(0, 80),
    wave: seg('wave'),
    endlessMode: (anywhere('endless[ _-]?mode') || seg('mode')).slice(0, 64),
    endlessVariant: (anywhere('endless[ _-]?variant') || seg('variant')).slice(0, 64),
    // Seed may contain spaces (challenge seeds); it ends at the boss segment.
    endlessSeed: (grab(/\bendless[ _-]?seed\s*[:=]\s*([^\n]+?)(?=\s*·\s*boss(?: phase)?\s*[:=]|\s+boss(?: phase)?\s*[:=]|\s*·|\s*$)/im) ||
      seg('seed')).slice(0, 128),
    boss: seg('boss'),
    ui: seg('ui').slice(0, 160),
    fps: Number(grab(/fps:\s*(\d+)/)) || null,
    dpr: grab(/DPR:\s*([\d.]+)/),
    frameP95: grab(/frame median\/p95\/long\/worst:\s*[\d.]+\/([\d.]+)\//),
    settings: grab(/^settings:\s*(.+)/m),
    standalone: grab(/standalone=(\w+)/),
    input: grab(/input=([\w/]+)/),
    quality: grab(/quality:\s*([^\s·]+)/),
    screen: grab(/screen[:=]\s*(\d+x\d+)/),
    touch: grab(/touch[:=]\s*(\w+)/),
    errors: grab(/^errors:\s*(.+)/m) || (legacyBoot ? `boot: ${legacyBoot[2].trim() || 'boot failed'}` : ''),
    // Free text with no diagnostics is all feedback; a structured report
    // with no feedback line has none (its diagnostics/errors must not be
    // classified as if the tester wrote them).
    feedback: feedbackLabel || (structured ? '' : text.trim()),
    raw: text,
  };
}

// --- Classification -------------------------------------------------------
// Feedback is classified on its own words, clause by clause, with word
// boundaries and context: praise ("love the music", "hot soundtrack",
// "screenshot attached", "village looks beautiful"), negation ("no crash,
// didn't lag, boss isn't impossible") and gameplay idioms ("had to kill
// the boss", "froze the enemy", "crash course") must not page as defects.
// Captured errors are separate evidence: they never lend their words to
// the feedback category; only a fatal error (boot/WebGL/OOM) escalates to
// crash/softlock S0, otherwise they are the error-log fallback when the
// feedback itself classifies as nothing.

const RANK = { S0: 0, S1: 1, S2: 2, S3: 3 };

// Phrases whose defect-looking words are praise, gameplay or UI furniture.
const CONTEXT_STRIPS = [
  [/\b(?:too hard|impossible|hard|difficult) to put down\b/gi, 'love it'],
  [/\bcan'?t put (?:it|the game) down\b/gi, 'love it'],
  [/\b(?:hard|tough|challenging) but fair\b/gi, 'love it'],
  [/\bcrash (?:course|landing)\b/gi, ' '],
  [/\bcrash(?:es|ed|ing)? (?:into|onto) (?:the |a |an )?(?:wall|boss|enemy|gate|rock|tree|ground|water)\b/gi, ' '],
  [/\bcrashing (?:waves|water|sound)\b/gi, ' '],
  [/\bhad to kill (?:the |a |an )?(?:boss|enemy|enemies|giant|champion|lions?|goliath|him|her|them)\b/gi, ' '],
  [/\b(?:i|we|you|david|the hero) froze (?:the |a |an )?(?:enemy|enemies|boss|giant|champion|lions?|them|him|her)\b/gi, ' '],
  [/\bfreeze (?:ability|power|attack|spell|frame|effect)\b/gi, ' '],
  [/\bfrozen (?:lake|river|world|level|landscape|enemy|enemies|boss|statue|ground)\b/gi, ' '],
  [/\bfade to black(?: screen)?\b/gi, ' '],
  [/\bblack screen (?:transition|fade)\b/gi, ' '],
  [/\bslow[- ]motion\b/gi, ' '],
  [/\bpasswordless\b/gi, ' '],
  [/\b(?:forgot|reset|change) (?:my |the )?password\b/gi, ' '],
  [/\bpassword (?:reset|screen|field|prompt)\b/gi, ' '],
  [/\b(?:collect(?:ed|ing)?|earned?|spent|in[- ]game|game) tokens?\b/gi, ' '],
  [/\btokens? (?:collected|earned|currency|shop)\b/gi, ' '],
  [/\btoken of (?:appreciation|thanks)\b/gi, ' '],
  [/\bseizure (?:warning|risk)\b/gi, ' '],
  [/\bepilepsy warning\b/gi, ' '],
  [/\bmigraine (?:mode|setting|option)\b/gi, ' '],
  [/\bprogress (?:gone|went) up\b/gi, ' '],
  [/\bfroze (?:over|in fear|in terror)\b/gi, ' '],
];

// Defect phrases a negator can cancel. Absence-is-the-defect nouns (sound,
// music, subtitles, damage, buttons) are deliberately absent: "no sound"
// and "no damage" are defects, not negations.
const DEFECT = String.raw`(?:crash(?:es|ed|ing)?|freez(?:e|es|ing)|froze|frozen|softlocks?|black screen|white screen|lag(?:s|ged|ging|gy)?|stutter(?:s|ed|ing|y)?|slideshow|glitch(?:es|y|ing)?|bugs?|leaks?|leaked|migraines?|seizures?|sick|dizzy|nausea|vomit(?:ing)?|unresponsive|silent|too hard|impossible|unfair|overheat(?:s|ing|ed)?|battery drain|frame drops?|problems?|issues?|complaints?|typos?|errors?|missing|broken|wrong)`;
const NEGATED = [
  // "no crash", "didn't lag", "never had a crash", "without any lag or
  // stutter", "no longer freezes", "didn't make me dizzy", "not too hard".
  // Proximity-bound: "no doubt it crashes" and "not only laggy" survive.
  new RegExp(String.raw`\b(?:no|not|never|none|zero|without|didn'?t|doesn'?t|don'?t|hasn'?t|haven'?t|hadn'?t|isn'?t|aren'?t|wasn'?t|weren'?t|won'?t)\b(?:\s+(?:a|an|any|the|single|one|more|longer|really|very|even|once|ever|had|have|seen|saw|experienced|got|get|make|makes|made|me|us)){0,4}\s+${DEFECT}(?:\s*(?:,|or|and|nor)\s*(?:any\s+)?${DEFECT})*\b`, 'gi'),
  new RegExp(String.raw`\b${DEFECT}\s+(?:didn'?t|doesn'?t|never|hasn'?t)\s+(?:happen|occur)\b`, 'gi'),
  /\bno (?:data|email|password|token|save|personal) (?:leak|leaked|exposure)\b/gi,
  /\bno (?:problems?|issues?|bugs?|complaints?) with\b[^,]{0,40}/gi,
  /\b(?:save|progress|password|token|data|email)\s+(?:was |is )?(?:wasn'?t|isn'?t|not|never)\s+(?:lost|wiped|gone|reset|deleted|leaked|exposed|visible|shared)\b/gi,
  /\b(?:save|progress)(?: file)?\s+(?:did not|didn'?t|does not|doesn'?t|has not|hasn'?t|have not|haven'?t|was not|wasn'?t|is not|isn'?t|not|never)\s+(?:disappear|vanish|get (?:deleted|wiped|reset|corrupted))\b/gi,
  /\b(?:multiplayer|leaderboard|online(?: mode)?|locked chapter)\s+(?:is |was )?(?:not|isn'?t|wasn'?t|never)\s+(?:showing|visible|unlocked|available|accessible|playable|started|open)\b/gi,
  // Fixed/resolved: "lag is gone", "crashes stopped", "stopped lagging".
  new RegExp(String.raw`\b${DEFECT}\s+(?:is|was|has been|have been)?\s*(?:gone|fixed|resolved|stopped)\b`, 'gi'),
  /\bstopped\s+(?:crashing|lagging|freezing|stuttering)\b/gi,
  /\b(?:crash|lag|bug|glitch|stutter)[- ]free\b/gi,
  new RegExp(String.raw`\bfree (?:of|from)\s+(?:any\s+)?${DEFECT}\b`, 'gi'),
];

const PRAISE = /\b(?:love|loved|loving|great|amazing|awesome|beautiful|excellent|fantastic|wonderful|brilliant|impressive|enjoy(?:ed|s|ing)?|fun|addictive|chills|heartfelt|touching|well done|thank you|thanks|perfect|smooth|smoothly|cool|clear|fine|good|nice|no complaints|all good)\b|\bworks? (?:fine|perfectly|great|well)\b|\bruns? (?:smoothly|great|well)\b/i;

// [category, severity, pattern] — defect context required, not bare nouns:
// "music" alone is praise-shaped, "music stops" is a defect. Checked in
// order within a clause; across clauses the worst severity wins.
const RULES = [
  ['accessibility', 'S0', /\b(?:had|got|suffered|gave me|triggered|caused|started|brought on)\b[^,]{0,30}\b(?:seizures?|convulsions?|migraines?)\b|\b(?:seizures?|migraines?)\b[^,]{0,30}\b(?:triggered|caused|started|brought on|during|after|from|worsen(?:ed|s)?)\b|\bflashes\b[^,]{0,30}\b(?:gave|triggered|caused|worsen(?:ed|s)?)\b[^,]{0,20}\b(?:migraines?|seizures?)\b|\b(?:made|makes|making) me (?:sick|dizzy|vomit|nauseous|ill)\b|\bfelt (?:sick|dizzy|nauseous)\b|\bvomited\b|\bthrowing up\b/i],
  ['crash/softlock', 'S0', /\bcrash(?:es|ed|ing)?\b|\bsoftlocks?\b|\bstuck forever\b|\bstuck in (?:the )?(?:wall|floor|ground|door)\b|\bhad to kill (?:the )?(?:app|game|it|tab|browser|phone)\b|\bforce[- ]clos(?:e|ed)\b|\b(?:black|white) screen\b|\b(?:won'?t|will not|doesn'?t|fails? to|failed to) load\b|\bstuck on (?:the )?loading\b|\bloading forever\b|\b(?:game|screen|app|it|level|phone|tab) (?:froze|freezes|freezing|is frozen)\b|\bfroze\b|\bfreezes\b|\bfreez(?:e|es|ing) up\b|\bfrozen (?:screen|game)\b|\b(?:save|progress)(?: file)? (?:is |was |has |have )?(?:gone|lost|reset|wiped|deleted|corrupted|disappeared|vanished)\b|\b(?:deleted|erased|wiped|reset) (?:my |the )?(?:save|progress)(?: file)?\b|\blost (?:my )?(?:save|progress)\b/i],
  ['security/privacy', 'S0', /\bsomeone else'?s (?:save|account|data|profile)\b|\b(?:multiplayer|leaderboard|online(?: mode)?)(?: button| mode)? (?:is |was )?(?:visible|unlocked|available|accessible|showing|appeared|playable|started|open)\b|\blocked chapter (?:is |was )?(?:playable|startable|unlocked|available|accessible|open|started)\b|\b(?:password|token|api[-_ ]?key|secret|room code|invite code)\b[^,]{0,30}\b(?:leaked|exposed|visible|shared|shown|stolen|in plain ?text)\b|\b(?:leaked|exposed|visible|shared|shown)\b[^,]{0,30}\b(?:password|token|api[-_ ]?key|secret|room code|invite code)\b|\basked (?:me )?for (?:my )?(?:password|token|code|payment)\b|\b(?:data|email|phone|address|save|personal (?:data|details|info)) (?:was |is |got )?(?:leak|leaked|exposed)\b|\bleak(?:ed|s)? (?:my |the )?(?:data|email|phone|address|save|personal)\b|\bmy (?:email|phone|address|data) (?:is )?visible to\b/i],
  ['performance', 'S1', /\blag(?:s|ged|ging|gy)?\b|\bstutter(?:s|ed|ing|y)?\b|\bslideshow\b|\bframe (?:drops?|rate (?:drops|is low|low))\b|\b(?:low|dropping) fps\b|\bfps (?:drops?|is low|only|at \d|is \d)\b|\bchoppy\b|\bjudder(?:s|ing)?\b|\bmemory leak\b|\bbattery (?:drain|drains|draining)\b|\b(?:phone|device|game) (?:gets?|getting|is|feels) (?:very |too |so )?hot\b|\boverheat(?:s|ing|ed)?\b|\bslow (?:loading|load times?)\b|\bloading (?:is )?(?:very |too |so )?slow\b|\b(?:game|it|gameplay) (?:is |feels )?(?:very |too |so )?slow\b|\btoo slow\b|\bslows down\b|\bperformance (?:is )?(?:bad|poor|terrible|drops?|issues?|problems?)\b/i],
  ['controls', 'S1', /\bcan'?t (?:move|attack|dodge|parry|jump|block)\b|\bcannot (?:move|attack|dodge|parry|jump|block)\b|\bunable to (?:move|attack|dodge|parry|jump|block)\b|\b(?:controls?|buttons?|touch(?: controls?)?|joystick|stick|controller|gamepad|keyboard)\b[^,]{0,25}\b(?:unresponsive|broken|missing|stuck|ignored|delayed|drift(?:s|ing)?|doesn'?t work|not working|doesn'?t respond|not responding|not detected|disconnects?|too small|tiny|overlaps?)\b|\bunresponsive (?:controls?|buttons?|touch|joystick)\b|\binput (?:delay|lag|dropped)\b|\bdead ?zone\b/i],
  ['balance/difficulty', 'S1', /\btoo hard\b|\bimpossible\b|\b(?:boss|enemy|fight|level|chapter)\b[^,]{0,25}\b(?:unfair|too hard|hard|one[- ]shots?)\b|\bunfair (?:boss|fight|damage)\b|\bone[- ]shot(?:s|ted)? (?:me|us|the player)\b|\bdamage (?:is )?(?:too high|too low|unfair|not registering)\b|\bno damage\b|\bcan'?t damage\b/i],
  ['accessibility', 'S1', /\bcan'?t read\b|\bcannot read\b|\b(?:text|font) (?:is )?(?:too small|tiny|unreadable)\b|\btoo small to (?:read|tap)\b|\bcontrast (?:is )?(?:too low|poor|bad|an issue|a problem)\b|\b(?:subtitles?|captions?) (?:are |is )?(?:missing|too small|tiny|wrong|out of sync|unreadable|don'?t show|not showing)\b|\bno (?:subtitles?|captions?)\b|\bcolou?rblind\b[^,]{0,30}\b(?:missing|can'?t|no mode|not)\b|\bcan'?t distinguish\b|\bflashing (?:is )?(?:too bright|intense|painful|hurts)\b|\bflashes hurt\b|\bscreen flashes\b|\beye strain\b|\b(?:reduced motion|flash reduction|motion sickness) (?:option |setting )?(?:missing|not working|doesn'?t work|needed|please)\b/i],
  ['audio', 'S2', /\bno (?:sound|music|audio)\b|\b(?:sound|music|audio|song|track) (?:is |are |was )?(?:stops?|stopped|missing|gone|cuts? out|distorted|too loud|too quiet|loops?|broken|doesn'?t play|not playing)\b|\bwent silent\b|\bcompletely silent\b|\b(?:game|screen) (?:is|went) silent\b|\bvolume (?:is )?(?:too low|broken|doesn'?t work|not working)\b/i],
  ['visual', 'S2', /\bglitch(?:es|y|ing)?\b|\btextures? (?:is |are |was )?(?:missing|broken|blurry|wrong|pop(?:s|ping)?)\b|\bmodels? (?:is |are |was )?(?:broken|wrong|stretched|missing)\b|\banimations? (?:is |are |was )?(?:broken|wrong|clipping|stiff)\b|\bclipping through\b|\bclips through\b|\blooks (?:wrong|blurry|broken|stretched|glitchy|bad)\b|\bvisual (?:bug|glitch|issue|problem)\b|\bscreen tearing\b|\barte?facts?\b/i],
  ['story/text', 'S2', /\btypos?\b|\bspelling (?:error|errors|wrong|mistake|mistakes)\b|\bverse (?:is )?(?:wrong|missing|incorrect)\b|\bstory (?:is )?(?:confusing|wrong|broken|inconsistent)\b|\btranslation (?:is )?(?:wrong|missing|bad|an error|errors?)\b|\byoruba (?:translation|text|subtitles?) (?:is )?(?:wrong|missing|bad)\b/i],
  ['suggestion', 'S3', /\bplease add\b|\badd (?:a|an|the|more)\b|\bwould be nice\b|\bsuggestion\b|\bfeature request\b|\bcould you add\b|\bidea (?:for|:)\b/i],
];

// Terse reports: a clause that is only a category noun ("buttons",
// "music", "subtitles") is a complaint about it — unless praise is present
// ("great music" is praise, handled by the praise check first).
const SHORT_NOUNS = [
  ['controls', 'S1', /\b(?:buttons?|touch controls?|joystick|controller|gamepad|keyboard|controls?)\b/i],
  ['accessibility', 'S1', /\b(?:subtitles?|captions?|contrast|flash(?:es)?|colou?rs?)\b/i],
  ['performance', 'S1', /\b(?:fps|frame rate|slow)\b/i],
  ['balance/difficulty', 'S1', /\bdamage\b/i],
  ['audio', 'S2', /\b(?:sound|music|audio|silent)\b/i],
  ['visual', 'S2', /\b(?:textures?|models?|animations?)\b/i],
];

function classifyClause(clause) {
  let text = clause;
  for (const [re, replacement] of CONTEXT_STRIPS) text = text.replace(re, replacement);
  let negatedPositive = false;
  for (const re of NEGATED) {
    const stripped = text.replace(re, ' ');
    if (stripped !== text) negatedPositive = true;
    text = stripped;
  }
  for (const [category, severity, re] of RULES) {
    if (re.test(text)) return { category, severity, negatedPositive };
  }
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length && words.length <= 3 && !negatedPositive && !PRAISE.test(text)) {
    for (const [category, severity, re] of SHORT_NOUNS) {
      if (re.test(text)) return { category, severity, negatedPositive };
    }
  }
  if (PRAISE.test(text) || negatedPositive) {
    return { category: 'suggestion', severity: 'S3', negatedPositive };
  }
  return null;
}

function classifyFeedback(feedback) {
  const text = String(feedback ?? '').replace(/[’‘]/g, "'");
  if (!text.trim() || /^\(none written\)$/i.test(text.trim())) return null;
  let whole = text;
  for (const [re, replacement] of CONTEXT_STRIPS) whole = whole.replace(re, replacement);
  const clauses = whole.split(/(?:[.!?;\n]+|\bbut\b|\bhowever\b|\balthough\b|\bexcept\b)/i)
    .map((c) => c.trim()).filter(Boolean);
  let best = null;
  for (const clause of clauses) {
    const result = classifyClause(clause);
    if (!result) continue;
    // Worst severity wins; ties keep the earlier (higher-priority) rule
    // order as clauses are scanned left to right only for equal rank when
    // the incumbent is praise-shaped. Defect ties keep the first clause.
    if (!best || RANK[result.severity] < RANK[best.severity]) best = result;
  }
  return best ? { category: best.category, severity: best.severity } : null;
}

// Captured errors, judged separately from feedback words. Fatal kinds
// (the game did not run: boot failure, WebGL creation/context loss without
// restore, OOM, stack overflow) escalate to crash/softlock S0; anything
// else is only the error-log fallback.
function errorOutcome(errors) {
  const text = String(errors ?? '').trim();
  if (!text || /^(?:none captured|none|no errors?|n\/a|-)$/i.test(text)) return null;
  const fatal = /\bfatal\b/i.test(text) ||
    /\bout of memory\b/i.test(text) ||
    /\bmaximum call stack\b/i.test(text) ||
    /\bboot(?: failure| failed)?\s*(?::|L[-\d])/i.test(text) ||
    /\bwebgl-create-failed\b/i.test(text) ||
    (/\bwebgl[- ]context[- ]lost\b/i.test(text) &&
      !/\bwebgl[- ]context[- ]restored\b/i.test(text));
  return fatal
    ? { category: 'crash/softlock', severity: 'S0' }
    : { category: 'error-log', severity: 'S1' };
}

export function classify(report) {
  const feedbackResult = classifyFeedback(report.feedback);
  const errorsResult = errorOutcome(report.errors);
  let result;
  if (errorsResult && errorsResult.severity === 'S0' &&
      (!feedbackResult || RANK[feedbackResult.severity] > 0)) {
    result = errorsResult; // fatal captured error: game did not run
  } else if (feedbackResult) {
    result = feedbackResult;
  } else if (errorsResult) {
    result = errorsResult;
  } else if (report.fps !== null && report.fps !== undefined && report.fps > 0 && report.fps < 20) {
    result = { category: 'performance', severity: 'S1' };
  } else {
    result = { category: 'unclassified', severity: 'S2' };
  }
  // The in-game structured choices set a floor: a blank "Crash/freeze /
  // Blocks me" report is still an S0 even when the words are praise or
  // absent. Free text and captured errors can always escalate above it.
  const playerCategory = String(report.category ?? '').trim().toLowerCase();
  const playerSeverity = String(report.playerSeverity ?? '').trim().toLowerCase();
  const structured = {
    'crash/freeze': ['crash/softlock', 'S0'],
    'softlock/stuck': ['crash/softlock', 'S0'],
    'save/progress': ['save/progress', 'S0'],
    controls: ['controls', 'S1'],
    performance: ['performance', 'S1'],
    accessibility: ['accessibility', 'S1'],
    visual: ['visual', 'S2'],
    audio: ['audio', 'S2'],
    'story/text': ['story/text', 'S2'],
    'difficulty/balance': ['balance/difficulty', 'S2'],
    other: ['other', 'S2'],
  }[playerCategory];
  if (structured && ['blocks me','annoying','minor','suggestion'].includes(playerSeverity)) {
    const rank = RANK;
    let floor = structured[1];
    // "Blocks me" is the tester's own severity: even a Visual/Audio/Other
    // report they say blocks them is at least S1 until scoped, never
    // backlog-polish S2. Crash/save/softlock categories stay S0.
    if (playerSeverity === 'blocks me' && rank[floor] > 1) floor = 'S1';
    if (playerSeverity === 'annoying' && rank[floor] === 1) floor = 'S2'; // §67 structured S0 never downgraded by reporter severity
    if ((playerSeverity === 'minor' || playerSeverity === 'suggestion') && rank[floor] > 0) floor = 'S3';
    if (playerSeverity === 'blocks me' || rank[floor] < rank[result.severity] ||
        result.category === 'unclassified' || result.category === 'suggestion') {
      if (rank[floor] <= rank[result.severity] || result.category === 'unclassified') {
        return { category: structured[0], severity: floor };
      }
    }
  }
  return result;
}

export function fingerprint(report) {
  // Full feedback, unicode-aware: Yorùbá feedback must not collapse to
  // empty (false dupes), and reports sharing an opening but differing
  // later must not dedupe. Short/empty feedback falls back to
  // errors+version so distinct blank reports are not merged into one.
  const words = String(report.feedback ?? '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const meaningful = words && words !== 'none written' ? words : '';
  const errorBasis = String(report.errors ?? '')
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z?/g, '').trim();
  const basis = meaningful || `|${errorBasis}|${report.version ?? ''}`;
  const norm = `${report.level}|${report.stage}|${report.category ?? ''}|${report.playerSeverity ?? ''}|${report.frequency ?? ''}|${basis}`;
  return createHash('sha256').update(norm).digest('hex').slice(0, 10);
}

export function triage(reports, { wave = 1, start = 1 } = {}) {
  if (!Array.isArray(reports)) return [];
  wave = Number.isInteger(wave) && wave >= 1 ? wave : 1;
  start = Number.isInteger(start) && start >= 1 ? start : 1;
  // Dedupe: a stable report id wins first (an edited resend of the same
  // report is a duplicate of the original, however the words changed);
  // otherwise the full-feedback fingerprint. Duplicates register their
  // id/fingerprint against the canonical row, so a later edit of a
  // duplicate still points at the original.
  const byReportId = new Map();
  const byFingerprint = new Map();
  return reports.map((raw, i) => {
    const r = parseReport(raw);
    const { category, severity } = classify(r);
    const fp = fingerprint(r);
    const id = `ELAH-B${wave}-${String(start + i).padStart(3, '0')}`;
    const reportKey = /^[A-Za-z0-9][A-Za-z0-9_-]{3,}$/.test(r.reportId) &&
      !/^(?:none|n\/a)$/i.test(r.reportId) ? r.reportId.toUpperCase() : '';
    const duplicateOf = (reportKey && byReportId.get(reportKey)) ||
      byFingerprint.get(fp) || '';
    const canonical = duplicateOf || id;
    if (reportKey && !byReportId.has(reportKey)) byReportId.set(reportKey, canonical);
    if (!byFingerprint.has(fp)) byFingerprint.set(fp, canonical);
    return {
      id, reportId:r.reportId||'', dateTime:r.dateTime||'-', localDateTime:r.localDateTime||'-',
      playerCategory:r.category||'', playerSeverity:r.playerSeverity||'', frequency:r.frequency||'',
      wave, gameWave:r.wave||'-', build: r.version || '?', level: r.level || '-', stage: r.stage || '-',
      fps: r.fps, quality: r.quality || '-', screen: r.screen || '-', touch: r.touch || '-', dpr: r.dpr || '-', frameP95: r.frameP95 || '-', settings: r.settings || '', standalone: r.standalone || '-', input: r.input || '-',
      endlessMode: r.endlessMode || '-', endlessVariant: r.endlessVariant || '-', endlessSeed: r.endlessSeed || '-',
      boss: r.boss || '-', ui: r.ui || '-',
      category, severity, fingerprint: fp, duplicateOf,
      status: duplicateOf ? 'duplicate' : 'new',
      summary: [...r.feedback.replace(/\s+/g, ' ')].slice(0, 120).join(''),
    };
  });
}

export function formatRows(rows, format = 'md') {
  if (format === 'json') return JSON.stringify(rows, null, 2);
  const cols = ['id', 'reportId', 'dateTime', 'localDateTime', 'wave', 'gameWave', 'build', 'level', 'stage', 'endlessMode', 'endlessVariant', 'endlessSeed', 'playerCategory', 'playerSeverity', 'frequency', 'boss', 'ui', 'fps', 'quality', 'screen', 'category', 'severity', 'status', 'duplicateOf', 'summary'];
  if (format === 'csv') {
    const esc = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t) && t !== '-' && !/^-\d+(\.\d+)?$/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }; // CSV formula-injection guard (lone '-' placeholder is not a formula)
    return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  }
  const head = `| ${cols.join(' | ')} |`;
  const sep = `|${cols.map(() => '---').join('|')}|`;
  const mdEsc = (v) => String(v ?? '').replace(/\s*\n\s*/g, ' ').replace(/([\\|`!\[\]()])/g, '\\$1').replace(/</g, '&lt;').replace(/:\/\//g, ':\\/\\/'); // feedback cannot inject Markdown images/links (§64)
  const body = rows.map((r) => `| ${cols.map((c) => mdEsc(r[c])).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
  const KNOWN = ['--wave', '--start', '--format', '--summary', '--stdin'];
  const unknown = args.filter((a) => a.startsWith('--') && !KNOWN.includes(a));
  const missingValue = ['--wave', '--start', '--format'].some((f) => {
    const i = args.indexOf(f); return i >= 0 && (args[i + 1] === undefined || args[i + 1].startsWith('--'));
  });
  if (unknown.length || missingValue) {
    console.error(`Unknown or incomplete option: ${unknown.join(' ') || 'missing value'}`);
    console.error('Usage: beta_triage.js [files...] [--wave N>=1] [--start N>=1] [--format md|csv|json] [--summary] [--stdin]');
    process.exit(2);
  }
  const files = args.filter((a, i) => !a.startsWith('--') && !['--wave', '--start', '--format'].includes(args[i - 1]));
  let reports;
  try {
    const budget = { total: 0 };
    reports = files.map((f) => { const fd = openSync(f, 'r'); try { return readBounded(fd, budget); } finally { closeSync(fd); } });
    if (args.includes('--stdin') || !reports.length) reports = [...reports, readBounded(0, budget)];
  } catch (err) {
    if (err.code === 'ELAH_INPUT_TOO_LARGE') console.error(`Report input too large: ${err.message}. Split the bundle and triage in parts.`);
    else console.error(`Cannot read report file: ${err.path || ''} (${err.code || err.message})`);
    process.exit(2);
  }
  // Split a pasted bundle on the report header.
  reports = reports.flatMap((t) => t.split(/(?=ELAH WARRIOR (?:beta|early boot) report|ELAH \S+ boot error\b)/).filter((s) => s.trim())); // §86 legacy boot reports split too
  if (!reports.length) { console.error('No report text supplied (empty input).'); process.exit(2); }
  const wave = Number(opt('--wave', 1)), start = Number(opt('--start', 1)), format = opt('--format', 'md');
  if (!Number.isInteger(wave) || wave < 1 || !Number.isInteger(start) || start < 1 || !['md', 'csv', 'json'].includes(format)) {
    console.error('Usage: beta_triage.js [files...] [--wave N>=1] [--start N>=1] [--format md|csv|json] [--summary] [--stdin]');
    process.exit(2);
  }
  const rows = triage(reports, { wave, start });
  console.log(formatRows(rows, format));
  if (args.includes('--summary')) {
    const count = (k) => rows.reduce((m, r) => ((m[r[k]] = (m[r[k]] || 0) + 1), m), {});
    console.error('summary by category:', JSON.stringify(count('category')));
    console.error('summary by severity:', JSON.stringify(count('severity')));
  }
  const s0 = rows.filter((r) => r.severity === 'S0').length;
  if (s0) console.error(`⚠ ${s0} S0 report(s): acknowledge ≤2 working hours, consider pausing new invites (docs/BETA-FEEDBACK-TRIAGE.md).`);
}
