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

export function redact(text) {
  return String(text)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email redacted]')
    .replace(/\+?\d[\d\s-]{8,}\d/g, '[number redacted]');
}

export function parseReport(raw) {
  const text = redact(raw);
  const grab = (re) => { const m = text.match(re); return m ? m[1].trim() : ''; };
  return {
    version: grab(/version:\s*([^\s·]+)/),
    level: grab(/level\/world:\s*(\d+)/),
    phase: grab(/phase:\s*([^\s·]+)/),
    stage: grab(/stage:\s*([^\s·]+)/),
    chaptersDone: grab(/chapters done:\s*(\d+\/\d+)/),
    dateTime: grab(/date\/time:\s*([^\s·]+)/),
    wave: grab(/wave:\s*([^\s·]+)/),
    endlessVariant: grab(/endless variant:\s*([^\s·]+)/),
    boss: grab(/boss:\s*([^\s·]+)/),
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
    feedback: grab(/feedback:\s*([\s\S]+)$/) || text.trim().slice(0, 400),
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

export function classify(report) {
  const hay = `${report.feedback} ${report.errors}`;
  for (const [category, severity, re] of RULES) {
    if (re.test(hay)) return { category, severity };
  }
  if (report.errors && report.errors !== 'none captured') return { category: 'error-log', severity: 'S1' };
  if (report.fps !== null && report.fps > 0 && report.fps < 20) return { category: 'performance', severity: 'S1' };
  return { category: 'unclassified', severity: 'S2' };
}

export function fingerprint(report) {
  const norm = `${report.level}|${report.stage}|${report.feedback.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/).slice(0, 12).join(' ')}`;
  return createHash('sha256').update(norm).digest('hex').slice(0, 10);
}

export function triage(reports, { wave = 1, start = 1 } = {}) {
  const seen = new Map();
  return reports.map((raw, i) => {
    const r = parseReport(raw);
    const { category, severity } = classify(r);
    const fp = fingerprint(r);
    const id = `ELAH-B${wave}-${String(start + i).padStart(3, '0')}`;
    const duplicateOf = seen.get(fp) || '';
    if (!duplicateOf) seen.set(fp, id);
    return {
      id, wave, build: r.version || '?', level: r.level || '-', stage: r.stage || '-',
      fps: r.fps, quality: r.quality || '-', screen: r.screen || '-', touch: r.touch || '-', dpr: r.dpr || '-', frameP95: r.frameP95 || '-', settings: r.settings || '', standalone: r.standalone || '-', input: r.input || '-', endlessVariant: r.endlessVariant || '-', boss: r.boss || '-',
      category, severity, fingerprint: fp, duplicateOf,
      status: duplicateOf ? 'duplicate' : 'new',
      summary: r.feedback.replace(/\s+/g, ' ').slice(0, 120),
    };
  });
}

export function formatRows(rows, format = 'md') {
  if (format === 'json') return JSON.stringify(rows, null, 2);
  const cols = ['id', 'build', 'level', 'stage', 'fps', 'quality', 'screen', 'category', 'severity', 'status', 'duplicateOf', 'summary'];
  if (format === 'csv') {
    const esc = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }; // CSV formula-injection guard
    return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  }
  const head = `| ${cols.join(' | ')} |`;
  const sep = `|${cols.map(() => '---').join('|')}|`;
  const body = rows.map((r) => `| ${cols.map((c) => String(r[c] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
  const files = args.filter((a, i) => !a.startsWith('--') && !['--wave', '--start', '--format'].includes(args[i - 1]));
  let reports = files.map((f) => readFileSync(f, 'utf8'));
  if (args.includes('--stdin') || !reports.length) reports = [readFileSync(0, 'utf8')];
  // Split a pasted bundle on the report header.
  reports = reports.flatMap((t) => t.split(/(?=ELAH WARRIOR beta report)/).filter((s) => s.trim()));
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
