// ============================================================
// ELAH WARRIOR — Production Release Verification & Boot Gate
// ============================================================
const fs = require('fs');
const vm = require('vm');
const path = require('path');

console.log('--- ELAH WARRIOR PRE-FLIGHT VERIFICATION ---');

let passed = true;

// 1. Check server.js (syntax only, no duplicate listener)
try {
  const serverFiles = fs.readdirSync(path.join(__dirname, '..', 'server')).filter(n => n.endsWith('.js')).sort().map(n => 'server/' + n); // §100 every server module, not a stale subset
  for (const rel of ['server.js', ...serverFiles]) {
    new vm.Script(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'), { filename: rel });
  }
  console.log(`✓ server.js + ${serverFiles.length} server/ modules parsed clean (${serverFiles.join(', ')})`);
} catch (e) {
  console.error('✗ server.js SyntaxError:', e.message);
  passed = false;
}

// 2. Check every runtime JS module ESM-parses (js/**, recursive)
try {
  const files = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(__dirname, '..', dir), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith('.js')) files.push(rel);
    }
  })('js');
  for (const rel of files) {
    new vm.SourceTextModule(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'), { identifier: rel });
  }
  console.log(`✓ ${files.length} js/ modules ESM parse clean (${files.join(', ')})`);
} catch (e) {
  console.error('✗ js/ modules ESM parse failed:', e.message);
  passed = false;
}

// 4. Check sw.js
try {
  const swCode = fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8');
  new vm.Script(swCode);
  console.log('✓ sw.js Service Worker clean');
} catch (e) {
  console.error('✗ sw.js failed:', e.message);
  passed = false;
}

if (!passed) {
  console.error('\n❌ PRE-FLIGHT CHECKS FAILED');
  process.exit(1);
} else {
  console.log('Parse checks passed. This does not prove boot, gameplay or asset correctness - see tests/check_project.js.');
}
