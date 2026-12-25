// §82 preview inputs are copied no-follow/bounded, never plain cp:
// a symlinked doc (git-committable) or swapped dist-web symlink must not
// ship outside content to preview recipients or hang on a FIFO.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bx = require('./bundle_exclusions.js');
const { assertNoQa } = require('./strip_qa.js');
const { verifySwCache } = require('./sw_cache.js');

const [root, destRoot] = process.argv.slice(2);
if (!root || !destRoot) { console.error('usage: copy_preview_inputs.js <repo-root> <preview-dir>'); process.exit(1); }

function realDir(p, label) {
  const st = fs.lstatSync(p);
  if (st.isSymbolicLink() || !st.isDirectory()) throw new Error(`${label} is not a real directory (refusing)`);
}
function copyIn(src, dest, rel, maxBytes) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  bx.writeRegularFileSync(dest, bx.readRegularFileSync(src, rel, maxBytes), rel, { create: true });
}
try {
  realDir(path.join(root, 'docs'), 'docs');
  realDir(path.join(root, 'dist-web'), 'dist-web');
  const manifest = JSON.parse(bx.readRegularFileSync(path.join(root, 'dist-web', 'build-manifest.json'), 'dist-web/build-manifest.json', 1024 * 1024).toString('utf8'));
  bx.verifyBundleTree(path.join(root, 'dist-web'), manifest, { label: 'dist-web', assertNoQa, verifySwCache });
  for (const f of manifest.files) {
    // §87 bind copied bytes to the verified manifest: a file swapped
    // between verify and copy must not ship unverified in the preview.
    const data = bx.readRegularFileSync(path.join(root, 'dist-web', ...f.path.split('/')), f.path, f.bytes);
    if (data.length !== f.bytes || crypto.createHash('sha256').update(data).digest('hex') !== f.sha256)
      throw new Error(`preview copy does not match verified manifest: ${f.path}`);
    const dest = path.join(destRoot, 'elah-web', ...f.path.split('/'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    bx.writeRegularFileSync(dest, data, f.path, { create: true });
  }
  copyIn(path.join(root, 'dist-web', 'build-manifest.json'), path.join(destRoot, 'elah-web', 'build-manifest.json'), 'build-manifest.json', 1024 * 1024);
  const docs = [
    ['PREVIEW-PACKAGE.md', 'README-FIRST.md'],
    ['BETA-PLAYTEST.md', 'BETA-TESTER-PACK.md'],
    ['BETA-INVITE-RECRUITMENT.md', 'BETA-INVITE-RECRUITMENT.md'],
    ['BETA-FEEDBACK-TRIAGE.md', 'BETA-FEEDBACK-TRIAGE.md'],
    ['PLAY-LISTING-FINAL-DRAFT.md', 'PLAY-LISTING-FINAL-DRAFT.md'],
    ['ANDROID-VERSION-PACKAGE-DECISION.md', 'ANDROID-VERSION-PACKAGE-DECISION.md'],
  ];
  for (const [src, dest] of docs) copyIn(path.join(root, 'docs', src), path.join(destRoot, dest), `docs/${src}`, 1024 * 1024);
} catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
