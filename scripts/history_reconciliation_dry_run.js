#!/usr/bin/env node
'use strict';
/*
 * History reconciliation DRY RUN ONLY.
 *
 * Read-only git plumbing: rev-parse, merge-base, rev-list, ls-tree, diff.
 * It never writes refs, index, worktree, commits, merges, or pushes.
 * Purpose: compare existing main with roadmap/phase-0-10 before delight
 * chooses a reconciliation strategy. Their histories are unrelated.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function git(args, { allowFail = false } = {}) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    if (allowFail) return null;
    throw new Error(`git ${args.join(' ')} failed: ${String(e.stderr || e.message).trim()}`);
  }
}
function resolve(ref) {
  const sha = git(['rev-parse', '--verify', `${ref}^{commit}`], { allowFail: true });
  return sha && /^[a-f0-9]{40}$/.test(sha) ? sha : null;
}
function treeFiles(sha) {
  if (!sha) return new Map();
  const out = git(['ls-tree', '-r', sha]);
  const map = new Map();
  for (const line of out.split('\n').filter(Boolean)) {
    const m = line.match(/^\d+ \w+ ([a-f0-9]{40})\t(.+)$/);
    if (m) map.set(m[2], m[1]);
  }
  return map;
}
function analyse(baseRef = 'main', headRef = 'roadmap/phase-0-10') {
  const base = resolve(baseRef);
  const head = resolve(headRef);
  const report = {
    schema: 1,
    dryRun: true,
    writesPerformed: false,
    baseRef, headRef, base, head,
    mergeBase: null,
    unrelatedHistories: null,
    counts: null,
    treeComparison: null,
    recommendation: 'Do not merge yet. Delight must choose a reconciliation strategy after reviewing this report.',
    options: [
      {
        id: 'tree-replacement-commit',
        name: 'New commit on main whose tree exactly matches roadmap head',
        effect: 'Preserves main ancestry and makes content identical to roadmap; roadmap commits remain reachable from roadmap branch but are not ancestors of main.',
        risk: 'Main history will not contain per-phase roadmap commits; requires explicit delight approval and a backup tag/branch.',
      },
      {
        id: 'merge-unrelated',
        name: 'Merge roadmap into main with --allow-unrelated-histories',
        effect: 'Preserves both ancestries in one merge commit.',
        risk: 'Likely many add/add conflicts; final tree must be verified byte-for-byte against roadmap head if roadmap content is intended to win.',
      },
      {
        id: 'rename-roadmap-to-main',
        name: 'Replace main ref with roadmap head',
        effect: 'Roadmap history becomes main exactly.',
        risk: 'Destructive to main ancestry unless old main is preserved under a backup branch/tag; never do without explicit delight instruction.',
      },
    ],
  };
  if (!base || !head) {
    report.unavailable = 'One or both refs/objects are not present locally. Fetching is intentionally not performed by this dry-run script.';
    return report;
  }
  report.mergeBase = git(['merge-base', base, head], { allowFail: true });
  report.unrelatedHistories = !report.mergeBase;
  report.counts = {
    baseOnlyCommits: Number(git(['rev-list', '--count', `${head}..${base}`])),
    headOnlyCommits: Number(git(['rev-list', '--count', `${base}..${head}`])),
  };
  const baseFiles = treeFiles(base), headFiles = treeFiles(head);
  const onlyBase = [...baseFiles.keys()].filter(f => !headFiles.has(f)).sort();
  const onlyHead = [...headFiles.keys()].filter(f => !baseFiles.has(f)).sort();
  const changed = [...baseFiles.keys()].filter(f => headFiles.has(f) && headFiles.get(f) !== baseFiles.get(f)).sort();
  const identical = [...baseFiles.keys()].filter(f => headFiles.get(f) === baseFiles.get(f)).length;
  report.treeComparison = {
    baseFiles: baseFiles.size,
    headFiles: headFiles.size,
    identical,
    changedCount: changed.length,
    onlyBaseCount: onlyBase.length,
    onlyHeadCount: onlyHead.length,
    changedSample: changed.slice(0, 50),
    onlyBaseSample: onlyBase.slice(0, 50),
    onlyHeadSample: onlyHead.slice(0, 50),
  };
  report.diffStat = git(['diff', '--stat', base, head]).split('\n').slice(-5).join('\n');
  return report;
}
function markdown(report) {
  const lines = [
    '# ELAH history reconciliation dry run',
    '',
    '**Dry run only.** No refs, index, worktree, commits, merges or pushes were written.',
    '',
    `- Base: \`${report.baseRef}\` → \`${report.base || 'unavailable locally'}\``,
    `- Head: \`${report.headRef}\` → \`${report.head || 'unavailable locally'}\``,
    `- Merge base: \`${report.mergeBase || 'none'}\``,
    `- Unrelated histories: **${report.unrelatedHistories === null ? 'unknown until both objects are local' : report.unrelatedHistories}**`,
  ];
  if (report.unavailable) lines.push('', report.unavailable);
  if (report.counts) lines.push('', `Commits only on base: ${report.counts.baseOnlyCommits}. Commits only on head: ${report.counts.headOnlyCommits}.`);
  if (report.treeComparison) {
    const t = report.treeComparison;
    lines.push('', '## Tree comparison', '',
      `- Base files: ${t.baseFiles}`,
      `- Head files: ${t.headFiles}`,
      `- Identical paths: ${t.identical}`,
      `- Changed paths: ${t.changedCount}`,
      `- Only on base: ${t.onlyBaseCount}`,
      `- Only on head: ${t.onlyHeadCount}`,
      '', 'Changed sample:', ...t.changedSample.map(f => `- \`${f}\``),
      '', 'Only-on-base sample:', ...t.onlyBaseSample.map(f => `- \`${f}\``),
      '', 'Only-on-head sample:', ...t.onlyHeadSample.map(f => `- \`${f}\``));
  }
  lines.push('', '## Options for delight', '');
  for (const o of report.options) lines.push(`### ${o.name}`, '', o.effect, '', `Risk: ${o.risk}`, '');
  lines.push('## Recommendation', '', report.recommendation, '',
    'Safest content-preserving route, if delight approves: preserve old main under a backup branch/tag, create a reconciliation branch from main, replace its tree with the verified roadmap tree in one clearly labelled commit, verify tree equality and CI, then merge that branch. Do not execute from this dry-run script.', '');
  return lines.join('\n');
}
if (require.main === module) {
  const args = process.argv.slice(2);
  // §108 strict flags: a mistyped flag must not fall through (and
  // --write, which writes docs, must be exact).
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--base' || args[i] === '--head') { if (!args[i + 1] || args[i + 1].startsWith('--')) { console.error('usage: history_reconciliation_dry_run.js [--base REF] [--head REF] [--markdown|--write]'); process.exit(2); } i++; }
    else if (args[i] !== '--markdown' && args[i] !== '--write') { console.error('usage: history_reconciliation_dry_run.js [--base REF] [--head REF] [--markdown|--write]'); process.exit(2); }
  }
  if (args.includes('--markdown') && args.includes('--write')) { console.error('usage: --markdown and --write are mutually exclusive'); process.exit(2); }
  const value = flag => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
  const report = analyse(value('--base') || 'main', value('--head') || 'roadmap/phase-0-10');
  if (args.includes('--write')) {
    fs.writeFileSync(path.join(ROOT, 'docs/HISTORY-RECONCILIATION-DRY-RUN.json'), JSON.stringify(report, null, 2) + '\n');
    fs.writeFileSync(path.join(ROOT, 'docs/HISTORY-RECONCILIATION-DRY-RUN.md'), markdown(report));
    console.log(`✓ history reconciliation dry run written (writesPerformed=${report.writesPerformed}, unrelated=${report.unrelatedHistories})`);
  } else if (args.includes('--markdown')) console.log(markdown(report));
  else console.log(JSON.stringify(report, null, 2));
}
module.exports = { analyse, markdown };
