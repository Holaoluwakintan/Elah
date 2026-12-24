// Builder root/output resolution. Defaults are the repo root and its
// dist-web/www output. Tests may override via ELAH_BUILD_ROOT /
// ELAH_BUILD_OUT, but ONLY when both resolve under the OS temp directory:
// builders rmSync their output recursively, so an arbitrary override
// would be a destructive footgun. Anything else fails loudly.
const fs = require('fs');
const os = require('os');
const path = require('path');

function resolveBuildPaths(defaultRoot, defaultOutName) {
  const rootEnv = process.env.ELAH_BUILD_ROOT;
  const outEnv = process.env.ELAH_BUILD_OUT;
  if (!rootEnv && !outEnv) return { ROOT: defaultRoot, OUT: path.join(defaultRoot, defaultOutName) };
  const fail = (msg) => { console.error(`✗ builder path override refused: ${msg}`); process.exit(1); };
  if (!rootEnv || !outEnv) fail('ELAH_BUILD_ROOT and ELAH_BUILD_OUT must be set together');
  const tmp = fs.realpathSync(os.tmpdir());
  let root;
  try { root = fs.realpathSync(rootEnv); } catch { fail(`ELAH_BUILD_ROOT does not exist: ${rootEnv}`); }
  const outLexical = path.resolve(outEnv);
  let ancestor = outLexical; const suffix = [];
  while (true) {
    try { ancestor = fs.realpathSync(ancestor); break; }
    catch {
      const parent = path.dirname(ancestor);
      if (parent === ancestor) fail(`ELAH_BUILD_OUT has no existing ancestor: ${outEnv}`);
      suffix.unshift(path.basename(ancestor)); ancestor = parent;
    }
  }
  const out = path.join(ancestor, ...suffix);
  const underTmp = (p) => p.startsWith(tmp + path.sep);
  if (!underTmp(root)) fail('ELAH_BUILD_ROOT must be under the OS temp directory');
  if (!underTmp(out)) fail('ELAH_BUILD_OUT must be under the OS temp directory');
  if (out === root || out.startsWith(root + path.sep)) fail('ELAH_BUILD_OUT must not be inside ELAH_BUILD_ROOT');
  // The reverse overlap is destructive too: commitTmpOut renames OUT
  // aside and recursively deletes the old tree, so a ROOT nested inside
  // OUT would have its source deleted by a successful build.
  if (root.startsWith(out + path.sep)) fail('ELAH_BUILD_ROOT must not be inside ELAH_BUILD_OUT');
  return { ROOT: root, OUT: out };
}

module.exports = { resolveBuildPaths };
