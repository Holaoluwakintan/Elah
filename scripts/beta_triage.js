#!/usr/bin/env node
// Local-only beta feedback import + triage. No network, no tracker.
// Usage:
//   node scripts/beta_triage.js report1.txt [report2.txt ...] [--wave 1] [--start 1] [--format md|csv|json]
//   cat report.txt | node scripts/beta_triage.js --stdin
// Parses the in-game beta report format, redacts emails/phone numbers,
// classifies category + severity (docs/BETA-FEEDBACK-TRIAGE.md rules),
// fingerprints for dedupe, and prints a log table ready to paste.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const MAX_REPORT_CHARS = 200_000; // paste-bomb guard; real reports are ~1-2k

export function redact(text) {
  return String(text ?? '')
    // Labelled secrets first: passwords, tokens, API keys, room/invite codes
    // (a room code is an invite credential — handbook §1: never collect codes).
    .replace(/\b(password|passwd|pwd|token|api[-_ ]?key|secret|invite code|room code|code)\s*[:=]\s*\S{1,200}/gi, '$1: [redacted]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]{1,500}=*/gi, 'Bearer [redacted]')
    // JWT-shaped and long hex/base64 blobs (session/save dumps).
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[token redacted]')
    .replace(/\b[A-Fa-f0-9]{32,}\b/g, '[hex redacted]')
    // URLs carrying a query string may embed tokens/codes; keep the host path.
    .replace(/(https?:\/\/[^\s?#]{1,500})\?[^\s]{0,2000}/gi, '$1?[redacted]')
    .replace(/(https?:\/\/[^\s#]{1,500})#[^\s]{0,2000}/gi, '$1#[redacted]')
    .replace(/\bELAHG?1\.[A-Za-z0-9._~+/-]{4,2000}/g, '[code redacted]')
    .replace(/\b(elah_session|x-elah-admin|cookie|set-cookie)\s*[:=]\s*\S{1,500}/gi, '$1: [redacted]')
    .replace(/[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,255}\.[A-Za-z]{2,24}/g, '[email redacted]')
    // Phone-like runs only: >=10 digits, and never an ISO date (diagnostics
    // date/time must survive triage; the old pattern ate 2026-12-23).
    .replace(/\+?\(?\d[\d\s().-]{8,}\d/g, (m) =>
      (/^\d{4}-\d{2}-\d{2}/.test(m) || /^\d{8}-\d{4}\b/.test(m) || m.replace(/\D/g, '').length < 10) ? m : '[number redacted]');
}

export function parseReport(raw) {
  const text = redact(String(raw ?? '').slice(0, MAX_REPORT_CHARS));
  const grab = (re) => { const m = text.match(re); return m ? m[1].trim() : ''; };
  return {
    reportId: grab(/report id:\s*([^\s·]+)/),
    category: grab(/category:\s*([^·]+)/),
    playerSeverity: grab(/severity:\s*([^·]+)/),
    frequency: grab(/frequency:\s*([^·]+)/),
    version: grab(/version:\s*([^\s·]+)/),
    level: grab(/level\/world:\s*(\d+)/),
    phase: grab(/level\/world:[^\n]*?· phase:\s*([^\s·]+)/) || grab(/(?<!boss )phase:\s*([^\s·]+)/),
    stage: grab(/stage:\s*([^\s·]+)/),
    chaptersDone: grab(/chapters done:\s*(\d+\/\d+)/),
    dateTime: grab(/date\/time:\s*([^\s·]+)/),
    wave: grab(/wave:\s*([^\s·]+)/),
    endlessVariant: grab(/endless variant:\s*([^\s·]+)/),
    boss: grab(/boss:\s*([^·\n]+?)(?:\s*· boss phase:|\s*·|$)/m),
    fps: Number(grab(/fps:\s*(\d+)/)) || null,
    dpr: grab(/DPR:\s*([\d.]+)/),
    frameP95: grab(/frame median\/p95\/long\/worst:\s*[\d.]+\/([\d.]+)\//),
    settings: grab(/settings:\s*(.+)/),
    standalone: grab(/standalone=(\w+)/),
    input: grab(/input=([\w/]+)/),
    quality: grab(/quality:\s*([^\s·]+)/),
    screen: grab(/screen=(\d+x\d+)/),
    touch: grab(/touch=(\w+)/),
    errors: grab(/errors:\s*(.+)/),
    feedback: grab(/\*{0,2}feedback:\*{0,2}\s*([\s\S]+)$/i) || text.trim().slice(0, 400),
    raw: text,
  };
}

const RULES = [
  // [category, severity, pattern] — first match wins, S0 patterns first.
  ['crash/softlock', 'S0', /crash|freeze|frozen|softlock|stuck forever|had to kill|black screen|won'?t load|progress (gone|lost|reset)|save (gone|lost|wiped)/i],
  ['security/privacy', 'S0', /password|token|leak|someone else'?s (save|account)|multiplayer (is )?visible|leaderboard (is )?visible/i],
  ['performance', 'S1', /lag|slow|slideshow|stutter|fps|overheat|hot|battery drain|frame/i],
  ['controls', 'S1', /button|touch|joystick|stick|controller|gamepad|keyboard|can'?t (move|attack|dodge|parry)|unresponsive/i],
  ['balance/difficulty', 'S1', /too hard|impossible|boss.*(hard|unfair)|one[- ]shot|damage/i],
  ['accessibility', 'S1', /can'?t read|too small|contrast|subtitle|caption|colour|color|flash/i],
  ['audio', 'S2', /sound|music|audio|silent|volume/i],
  ['visual', 'S2', /look|texture|model|animation|clip|glitch|art/i],
  ['story/text', 'S2', /typo|spelling|verse|story|translation|yoruba/i],
  ['suggestion', 'S3', /add |please add|would be nice|suggestion|idea|love|great|amazing|chills/i],
];

// "no crash, love it" must not page as S0: strip common negated defect
// phrases before rule matching (praise/suggestion rules still see the rest).
function deNegate(text) {
  return String(text ?? '').replace(
    /\b(no|not|never|didn'?t|doesn'?t|without|zero)\s+(a\s+|any\s+)?(crash(es|ed)?|freeze|frozen|lag|stutter|bugs?|glitch(es)?|softlock|black screen)\b/gi,
    ' ');
}

export function classify(report) {
  const hay = deNegate(`${report.feedback ?? ''} ${report.errors ?? ''}`);
  if (/seizure|epilep|migraine|made me (sick|dizzy|vomit)/i.test(hay)) {
    return { category: 'accessibility', severity: 'S0' };
  }
  let result = null;
  for (const [category, severity, re] of RULES) {
    if (re.test(hay)) { result = { category, severity }; break; }
  }
  if (!result && report.errors && report.errors !== 'none captured') result = { category: 'error-log', severity: 'S1' };
  if (!result && report.fps !== null && report.fps > 0 && report.fps < 20) result = { category: 'performance', severity: 'S1' };
  if (!result) result = { category: 'unclassified', severity: 'S2' };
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
  if (structured && playerSeverity) {
    const rank = { S0: 0, S1: 1, S2: 2, S3: 3 };
    let floor = structured[1];
    if (playerSeverity === 'annoying' && rank[floor] < 2) floor = 'S2';
    if (playerSeverity === 'minor' || playerSeverity === 'suggestion') floor = 'S3';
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
  // Unicode-aware: Yorùbá feedback must not collapse to empty (false dupes).
  // Short/empty feedback falls back to errors+version so distinct blank
  // reports are not merged into one duplicate.
  const words = String(report.feedback ?? '').toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).slice(0, 12).join(' ');
  const basis = words.length >= 12 ? words : `${words}|${report.errors ?? ''}|${report.version ?? ''}`;
  const norm = `${report.level}|${report.stage}|${report.category ?? ''}|${report.playerSeverity ?? ''}|${report.frequency ?? ''}|${basis}`;
  return createHash('sha256').update(norm).digest('hex').slice(0, 10);
}

export function triage(reports, { wave = 1, start = 1 } = {}) {
  if (!Array.isArray(reports)) return [];
  wave = Number.isInteger(wave) && wave >= 1 ? wave : 1;
  start = Number.isInteger(start) && start >= 1 ? start : 1;
  const seen = new Map();
  return reports.map((raw, i) => {
    const r = parseReport(raw);
    const { category, severity } = classify(r);
    const fp = fingerprint(r);
    const id = `ELAH-B${wave}-${String(start + i).padStart(3, '0')}`;
    const duplicateOf = seen.get(fp) || '';
    if (!duplicateOf) seen.set(fp, id);
    return {
      id, reportId:r.reportId||'', playerCategory:r.category||'', playerSeverity:r.playerSeverity||'', frequency:r.frequency||'', wave, gameWave:r.wave||'-', build: r.version || '?', level: r.level || '-', stage: r.stage || '-',
      fps: r.fps, quality: r.quality || '-', screen: r.screen || '-', touch: r.touch || '-', dpr: r.dpr || '-', frameP95: r.frameP95 || '-', settings: r.settings || '', standalone: r.standalone || '-', input: r.input || '-', endlessVariant: r.endlessVariant || '-', boss: r.boss || '-',
      category, severity, fingerprint: fp, duplicateOf,
      status: duplicateOf ? 'duplicate' : 'new',
      summary: [...r.feedback.replace(/\s+/g, ' ')].slice(0, 120).join(''),
    };
  });
}

export function formatRows(rows, format = 'md') {
  if (format === 'json') return JSON.stringify(rows, null, 2);
  const cols = ['id', 'reportId', 'wave', 'gameWave', 'build', 'level', 'stage', 'playerCategory', 'playerSeverity', 'frequency', 'boss', 'fps', 'quality', 'screen', 'category', 'severity', 'status', 'duplicateOf', 'summary'];
  if (format === 'csv') {
    const esc = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }; // CSV formula-injection guard
    return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  }
  const head = `| ${cols.join(' | ')} |`;
  const sep = `|${cols.map(() => '---').join('|')}|`;
  const mdEsc = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/`/g, '\\`').replace(/</g, '&lt;');
  const body = rows.map((r) => `| ${cols.map((c) => mdEsc(r[c])).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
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
    reports = files.map((f) => readFileSync(f, 'utf8'));
  } catch (err) {
    console.error(`Cannot read report file: ${err.path || ''} (${err.code || err.message})`);
    process.exit(2);
  }
  if (args.includes('--stdin') || !reports.length) reports = [readFileSync(0, 'utf8')];
  // Split a pasted bundle on the report header.
  reports = reports.flatMap((t) => t.split(/(?=ELAH WARRIOR beta report)/).filter((s) => s.trim()));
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
