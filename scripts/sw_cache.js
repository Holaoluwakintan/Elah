// Content-keyed service-worker cache name. Builders stamp the token in
// sw.js with a hash of every precached file's bytes (after QA stripping),
// so any shell change creates a new cache without a manual vN bump.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TOKEN = '__ELAH_CACHE_HASH__';

function precacheLists(swSource) {
  /* §86 later mutation would be invisible to stamp/verify/perf while
     SW install still attempted it; the literal lists are the contract
     (sw.js also freezes them, so an alias cannot mutate either). */
  if (/\bPRECACHE(?:_OPTIONAL)?\s*(?:\.\s*(?:push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin)\b|\[[^\]]{0,64}\]\s*=(?!=)|\.\s*length\s*=(?!=))/.test(swSource) ||
      /\bObject\.assign\s*\(\s*PRECACHE(?:_OPTIONAL)?\b/.test(swSource))
    throw new Error('sw.js: PRECACHE lists must not be mutated after their literal definitions');
  { // §94 alias/spread-add: const P=true&&PRECACHE;P.push(...) and
    // [...PRECACHE,'./js/net.js'] precached outside the literal contract
    // while builder and server accepted. Only the shipped read uses stay.
    let rest = swSource.replace(/(^|\s)\/\/[^\n]*/gm, '$1'); // entry paths contain //
    for (const name of ['PRECACHE', 'PRECACHE_OPTIONAL']) {
      const marker = `const ${name} = [`;
      const s = rest.indexOf(marker), e = s < 0 ? -1 : rest.indexOf('];', s + marker.length);
      if (s >= 0 && e >= 0) rest = rest.slice(0, s) + rest.slice(e + 2);
    }
    rest = rest.replace(/Object\.freeze\(PRECACHE(?:_OPTIONAL)?\);?/g, '')
      .replace(/\[\.\.\.PRECACHE, \.\.\.PRECACHE_OPTIONAL\]/g, '[]')
      .replace(/\bPRECACHE(?:_OPTIONAL)?\.map\b/g, 'LIST.map')
      .replace(/for \(const path of PRECACHE(?:_OPTIONAL)?\)/g, 'for (const path of LIST)')
      .replace(/addPrecache\(cache, PRECACHE(?:_OPTIONAL)?,/g, 'addPrecache(cache, LIST,'); // §98 verified-precache call sites
    if (/\bPRECACHE(?:_OPTIONAL)?\b/.test(rest))
      throw new Error('sw.js: PRECACHE lists may only be read through the shipped literal uses');
  }
  const lists = { PRECACHE: [], PRECACHE_OPTIONAL: [] };
  for (const name of ['PRECACHE', 'PRECACHE_OPTIONAL']) {
    /* §92 linear marker scan: the lazy regex rescanned from every
       repeated 'const PRECACHE = [' in a crafted file (quadratic) */
    const marker = `const ${name} = [`;
    const start = swSource.indexOf(marker);
    const end = start < 0 ? -1 : swSource.indexOf('];', start + marker.length);
    if (start < 0 || end < 0) throw new Error(`sw.js: ${name} list not found`);
    const m = [null, swSource.slice(start + marker.length, end)];
    // §76 accept any quote style and refuse anything unparseable: a
    // double-quoted entry used to be silently skipped, so a missing/
    // excluded precache file built clean and broke SW install at runtime.
    for (const lit of m[1].matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)) {
      const v = lit[1] ?? lit[2] ?? lit[3];
      if (!v.startsWith('./') || v.length <= 2) throw new Error(`sw.js: ${name} entry is not a ./ path: ${JSON.stringify(v)}`);
      const rel = v.slice(2);
      // §83 a precache entry must stay inside the bundle and name a file:
      // ../, ./ segments, empty segments, queries and hashes can make SW
      // install fail or cache an unintended same-origin path.
      if (/[?#\\]/.test(rel) || rel.split('/').some(seg => !seg || seg === '.' || seg === '..')) {
        throw new Error(`sw.js: ${name} entry is not a safe bundle path: ${JSON.stringify(v)}`);
      }
      lists[name].push(rel);
    }
    const rest = m[1].replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '').replace(/\/\/[^\n]*/g, '');
    if (/[^\s,]/.test(rest)) throw new Error(`sw.js: ${name} list contains an unparseable entry`);
  }
  // §96 cache.addAll rejects duplicate requests: a copy-paste duplicate
  // stamped and verified cleanly, then broke SW install for every new
  // user. And required-shell coverage was unenforced in this direction:
  // dropping ./js/game.js built, verified and served, offline boot failed.
  const seenPrecache = new Set();
  for (const rel of [...lists.PRECACHE, ...lists.PRECACHE_OPTIONAL]) {
    if (seenPrecache.has(rel)) throw new Error(`sw.js: duplicate precache entry ${rel}`);
    seenPrecache.add(rel);
  }
  return { critical: lists.PRECACHE, optional: lists.PRECACHE_OPTIONAL };
}
function assertPrecacheCoverage(swSource, present = null) {
  const lists = precacheLists(swSource);
  const seen = new Set([...lists.critical, ...lists.optional]);
  const { REQUIRED_SHELL_FILES } = require('./bundle_exclusions.js');
  for (const rel of REQUIRED_SHELL_FILES) {
    if (rel === 'og.jpg' || rel === 'sw.js') continue; // og is social-only; the browser fetches sw.js itself
    if (present && !present.includes(rel)) continue; // minimal test fixtures: only files the bundle actually ships
    if (!seen.has(rel)) throw new Error(`sw.js: required shell file not precached: ${rel}`);
  }
}
function precachePaths(swSource) {
  const lists = precacheLists(swSource);
  return [...new Set([...lists.critical, ...lists.optional])];
}

function stampSwCache(outDir) {
  const swPath = path.join(outDir, 'sw.js');
  const { readRegularFileSync, writeRegularFileSync } = require('./bundle_exclusions.js'); // §80 no-follow stamp
  const source = readRegularFileSync(swPath, 'sw.js').toString('utf8');
  { const { REQUIRED_SHELL_FILES } = require('./bundle_exclusions.js');
    assertPrecacheCoverage(source, REQUIRED_SHELL_FILES.filter(rel => fs.existsSync(path.join(outDir, ...rel.split('/'))))); } // §96 stamp refuses a shipped shell file missing from precache
  if (!source.includes(TOKEN)) throw new Error('sw.js: cache hash token missing');
  const hash = crypto.createHash('sha256');
  // Hash SW logic itself plus every bundle file (runtime audio/net.js
  // included), not just precache: a runtime-only or fetch-logic change
  // must still create a fresh cache instead of serving stale offline.
  hash.update('sw.js').update('\0').update(source).update('\0');
  for (const rel of precachePaths(source)) {
    let st = null;
    try { st = fs.lstatSync(path.join(outDir, ...rel.split('/'))); } catch { /* reported below */ }
    if (!st || !st.isFile()) throw new Error(`sw.js precache file missing from bundle: ${rel}`);
  }
  const walk = (dir, base = '') => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const rel = base ? `${base}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), rel);
      else if (e.isFile() && rel !== 'sw.js' && rel !== 'build-manifest.json') {
        hash.update(rel).update('\0').update(readRegularFileSync(path.join(dir, e.name), rel)).update('\0');
      }
    }
  };
  walk(outDir);
  const digest = hash.digest('hex').slice(0, 12);
  const stamped = source.replaceAll(TOKEN, digest);
  writeRegularFileSync(swPath, stamped, 'sw.js');
  return digest;
}

function verifySwCache(outDir, manifestPaths = null) {
  const { readRegularFileSync } = require('./bundle_exclusions.js'); /* §82 verify reads no-follow/bounded like stamp */
  const swPath = path.join(outDir, 'sw.js');
  let source; try { source = readRegularFileSync(swPath, 'sw.js', 1024 * 1024).toString('utf8'); } catch { return false; }
  const m = source.match(/elah-([a-f0-9]{12})/) || source.match(/CACHE[^=]*=\s*['"][^'"]*?([a-f0-9]{12})/);
  if (!m || source.includes(TOKEN)) return false;
  let precache; try { assertPrecacheCoverage(source, Array.isArray(manifestPaths) ? manifestPaths : null); precache = precachePaths(source); } catch { return false; } // §83/§96 verify rejects escaping/duplicate/uncovered precache like stamp
  if (Array.isArray(manifestPaths) && precache.some(rel => !manifestPaths.includes(rel))) return false; // §89 precaching a missing file breaks SW install despite a self-consistent hash
  const unstamped = source.replaceAll(m[1], TOKEN);
  const hash = crypto.createHash('sha256');
  hash.update('sw.js').update('\0').update(unstamped).update('\0');
  if (Array.isArray(manifestPaths)) {
    // §69 verified-manifest mode: read only listed files (sizes already
    // cap-checked by the caller), never walk/read extra tree content.
    const dfs=(x,y)=>{const a=x.split('/'),b=y.split('/');for(let i=0;i<Math.min(a.length,b.length);i++){if(a[i]!==b[i])return a[i]<b[i]?-1:1;}return a.length-b.length;};
    for (const rel of [...manifestPaths].sort(dfs)) {
      if (rel === 'sw.js' || rel === 'build-manifest.json') continue;
      hash.update(rel).update('\0').update(readRegularFileSync(path.join(outDir, ...rel.split('/')), rel)).update('\0');
    }
  } else {
    const walk = (dir, base = '') => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)) {
        const rel = base ? `${base}/${e.name}` : e.name;
        if (e.isDirectory()) walk(path.join(dir,e.name), rel);
        else if (e.isFile() && rel !== 'sw.js' && rel !== 'build-manifest.json') hash.update(rel).update('\0').update(readRegularFileSync(path.join(dir,e.name), rel)).update('\0');
      }
    };
    walk(outDir);
  }
  return hash.digest('hex').slice(0,12) === m[1];
}
module.exports = { TOKEN, precacheLists, precachePaths, assertPrecacheCoverage, stampSwCache, verifySwCache };
