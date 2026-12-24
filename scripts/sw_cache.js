// Content-keyed service-worker cache name. Builders stamp the token in
// sw.js with a hash of every precached file's bytes (after QA stripping),
// so any shell change creates a new cache without a manual vN bump.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TOKEN = '__ELAH_CACHE_HASH__';

function precachePaths(swSource) {
  const paths = [];
  for (const name of ['PRECACHE', 'PRECACHE_OPTIONAL']) {
    const m = swSource.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
    if (!m) throw new Error(`sw.js: ${name} list not found`);
    for (const p of m[1].matchAll(/'\.\/([^']+)'/g)) paths.push(p[1]);
  }
  return [...new Set(paths)];
}

function stampSwCache(outDir) {
  const swPath = path.join(outDir, 'sw.js');
  const source = fs.readFileSync(swPath, 'utf8');
  if (!source.includes(TOKEN)) throw new Error('sw.js: cache hash token missing');
  const hash = crypto.createHash('sha256');
  for (const rel of precachePaths(source)) {
    const file = path.join(outDir, rel);
    if (!fs.existsSync(file)) throw new Error(`sw.js precache file missing from bundle: ${rel}`);
    hash.update(rel).update('\0').update(fs.readFileSync(file)).update('\0');
  }
  const digest = hash.digest('hex').slice(0, 12);
  const stamped = source.replaceAll(TOKEN, digest);
  fs.writeFileSync(swPath, stamped);
  return digest;
}

module.exports = { TOKEN, precachePaths, stampSwCache };
