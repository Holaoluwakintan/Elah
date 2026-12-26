#!/usr/bin/env node
'use strict';
/*
 * Android CI readiness audit. Read-only: it never dispatches a workflow,
 * signs, submits, or needs a secret. Dispatch remains blocked until the
 * stored GitHub token has Actions: Read and write (or delight dispatches
 * manually in GitHub).
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(ROOT, rel));

/* §86 sample generated launcher/splash PNGs so Capacitor template
   branding cannot silently return. Supports the 8-bit RGB/RGBA,
   non-interlaced PNGs this repo ships; anything else fails the check. */
function samplePng(rel, xRatio, yRatio) {
  const buf = fs.readFileSync(path.join(ROOT, rel));
  if (buf.length > 4 * 1024 * 1024) throw new Error('PNG too large'); // §89 decompression-bomb bound
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('not PNG');
  let off = 8, width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off), kind = buf.toString('ascii', off + 4, off + 8);
    if (len > buf.length || off + 12 + len > buf.length) throw new Error('PNG chunk out of bounds');
    const data = buf.subarray(off + 8, off + 8 + len);
    if (kind === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12]; }
    else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    off += 12 + len;
  }
  const channels = type === 6 ? 4 : type === 2 ? 3 : 0;
  if (!width || !height || width > 4096 || height > 4096 || depth !== 8 || !channels || interlace !== 0) throw new Error('unsupported PNG');
  const expectedRaw = height * (1 + width * channels);
  if (expectedRaw > 32 * 1024 * 1024) throw new Error('PNG inflated size too large');
  const raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: expectedRaw });
  if (raw.length !== expectedRaw) throw new Error('PNG raw length mismatch');
  const stride = width * channels, x = Math.min(width - 1, Math.floor(width * xRatio)), y = Math.min(height - 1, Math.floor(height * yRatio));
  let prev = Buffer.alloc(stride), row = null;
  for (let yy = 0; yy <= y; yy++) {
    const start = yy * (stride + 1), filter = raw[start], cur = Buffer.from(raw.subarray(start + 1, start + 1 + stride));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? cur[i - channels] : 0, b = prev[i], c = i >= channels ? prev[i - channels] : 0;
      let v = cur[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += Math.floor((a + b) / 2);
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error('unsupported PNG filter');
      cur[i] = v & 255;
    }
    prev = cur; row = cur;
  }
  const i = x * channels;
  return [row[i], row[i + 1], row[i + 2], channels === 4 ? row[i + 3] : 255];
}
const isGold = ([r, g, b, a]) => a > 200 && r > 180 && g > 130 && b < 190;
const isDark = ([r, g, b, a]) => a > 200 && r + g + b < 150;

function audit() {
  const workflow = read('.github/workflows/build-apk.yml');
  const ci = read('.github/workflows/ci.yml');
  const gradle = read('android/app/build.gradle');
  const variables = read('android/variables.gradle');
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  const cap = JSON.parse(read('capacitor.config.json'));
  const pkg = JSON.parse(read('package.json'));
  const checks = [];
  // §90 comment-stripped views: a permission/step named only in a comment
  // must not satisfy the audit (false passes reproduced by mutation).
  const workflowCode = workflow.split('\n').filter(l => !/^\s*#/.test(l)).join('\n');
  const ciCode = ci.split('\n').filter(l => !/^\s*#/.test(l)).join('\n'); // §91 stripped views for every check
  const gradleCode = gradle.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
  const variablesCode = variables.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n'); // §94 commented SDK/version lines satisfied raw reads
  const attr = (tag, name) => { const m = tag.match(new RegExp('android:' + name + '="([^"]*)"')); return m ? m[1] : null; }; // §94 attribute order must not matter
  const manifestCode = manifest.replace(/<!--[\s\S]*?-->/g, '');
  const add = (id, ok, detail, severity = ok ? 'pass' : 'blocker') => checks.push({ id, status: ok ? 'pass' : severity, detail });

  add('workflow-file', exists('.github/workflows/build-apk.yml'), 'Build Android APK workflow exists.');
  { const onBlock = (workflowCode.match(/^on:\n((?:[ \t]+.*\n?)+)/m) || [])[1] || '';
    const triggers = [...onBlock.matchAll(/^ {2}([a-z_]+):/gm)].map(m => m[1]).sort();
    add('workflow-trigger', JSON.stringify(triggers) === '["push","workflow_dispatch"]' && /branches: \[ main \]/.test(workflowCode),
      'Manual dispatch + push to main only; trigger allowlist, no workflow_run or other triggers.'); } /* §89/§94 denylist missed workflow_run */
  add('workflow-permissions', /permissions:\s*\n\s+contents: read/.test(workflowCode) && !/:\s*write\b/.test(workflowCode) &&
    (workflowCode.match(/uses:\s*actions\/checkout@/g) || []).length > 0 &&
    (workflowCode.match(/uses:\s*actions\/checkout@/g) || []).length ===
      (workflowCode.match(/persist-credentials:\s*false/g) || []).length &&
    workflowCode.split(/\n(?=\s*- )/).filter(b => /uses:\s*actions\/checkout@/.test(b)).every(b => /persist-credentials:\s*false/.test(b)) && /* §102 bound to each checkout step, not a count elsewhere */
    !/persist-credentials:\s*true/.test(workflowCode), /* §91 every checkout, not just one */
    'Least-privilege contents: read; no write permission or persisted checkout credentials.');
  add('java-node-android', /setup-java@v4/.test(workflowCode) && /java-version: '21'/.test(workflowCode) && /cache: 'gradle'/.test(workflowCode) && /* §101 */
    /setup-android@v3/.test(workflowCode) && /setup-node@v4/.test(workflowCode) &&
    !/^\s*(?:if|continue-on-error)\s*:/m.test(workflowCode), // §94/§102 any job/step condition or continue-on-error on the required path (if: ${{ false }} passed)
    'Java 21, Android SDK and Node setup steps present and no step is disabled or continue-on-error.');
  { const at = (re) => { const m = re.exec(workflowCode); return m ? m.index : -1; };
    const iCi = at(/^\s*run:\s*npm ci\s*$/m), iTest = at(/^\s*run:\s*npm test\s*$/m),
      iBundle = at(/^\s*run:\s*npm run build:mobile\s*$/m), iGradle = at(/\.\/gradlew assembleDebug bundleRelease/);
    const stepDisabled = (idx) => { if (idx < 0) return true;
      const start = workflowCode.lastIndexOf('\n      - ', idx);
      const next = workflowCode.indexOf('\n      - ', idx);
      const block = workflowCode.slice(start < 0 ? 0 : start, next < 0 ? undefined : next);
      return /^\s*(?:if|continue-on-error)\s*:/m.test(block); }; /* §91 disabled gate step must not pass */
    add('install-test-bundle', iCi >= 0 && iCi < iTest && iTest < iBundle && iBundle < iGradle &&
      ![iCi, iTest, iBundle, iGradle].some(stepDisabled),
      'Clean install, full test gate and mobile bundle precede Gradle (anchored, enabled run steps, in order).'); } /* §90 echo npm ci no longer passes */
  add('gradle-build', /^\s*\.\/gradlew assembleDebug bundleRelease\b/m.test(workflowCode), 'Debug APK + unsigned release AAB build command present.');
  add('artifacts', /app-debug\.apk/.test(workflowCode) && /app-release\.aab/.test(workflowCode) && /if-no-files-found: error/.test(workflowCode),
    'APK/AAB artifact paths are explicit and missing files fail the job.');
  add('ci-bundle-gate', /build_web\.js --check/.test(ciCode) && /dist-web\/realism\.html/.test(ciCode),
    'Main CI verifies reproducible public bundle and realism exclusion.');
  { /* §96 last assignment wins in Gradle: an override appended in
       app/build.gradle (minSdk 26/target 34) passed while the effective
       build diverged. Every assignment in both files must agree. */
    const sdkVals = (name) => [...(variablesCode + '\n' + gradleCode).matchAll(new RegExp('\\b' + name + '\\s*=?\\s*(\\d+)', 'g'))].map(m => Number(m[1]));
    const sdkRefs = (name) => [...gradleCode.matchAll(new RegExp('\\b' + name + '[ \\t]+(?!rootProject\\.ext\\.' + name + '\\b)\\S+', 'g'))].length;
    add('sdk-levels',
      JSON.stringify(sdkVals('minSdkVersion')) === '[24]' && JSON.stringify(sdkVals('compileSdkVersion')) === '[36]' &&
      JSON.stringify(sdkVals('targetSdkVersion')) === '[36]' && !sdkRefs('minSdkVersion') && !sdkRefs('targetSdkVersion') &&
      !sdkVals('minSdk').length && !sdkVals('targetSdk').length && !sdkVals('compileSdk').length && /* §102 minSdk/targetSdk alias spellings in defaultConfig */
      !sdkRefs('minSdk') && !sdkRefs('targetSdk') &&
      /compileSdk\s*=\s*rootProject\.ext\.compileSdkVersion/.test(gradleCode),
      'minSdk 24, compile/target SDK 36, with no overriding assignment in app/build.gradle.'); }
  add('version-sync', gradleCode.includes(`versionName "${pkg.version}"`) && ![...gradleCode.matchAll(/versionName "([^"]+)"/g)].some(m => m[1] !== pkg.version), `Android versionName matches package.json ${pkg.version}.`);
  { const vcs = [...gradleCode.matchAll(/versionCode\s+(\d+)/g)].map(m => Number(m[1])); // §96 a second versionCode 1 after an audited 2 silently wins
    const vc = vcs.length === 1 ? vcs[0] : 0;
    add('version-code', vc > 1,
      vc > 1 ? `versionCode is ${vc}; bump before every Play upload.` : 'versionCode is still 1; bump before every Play upload. This is expected before first submission, not a CI blocker.', 'warning'); } /* §87 computed, not hardcoded */
  { const appIds = [...gradleCode.matchAll(/applicationId\s*=?\s*"([^"]+)"/g)].map(m => m[1]); // §96 a second applicationId wins over the audited one
    const namespaces = [...gradleCode.matchAll(/namespace\s*=\s*"([^"]+)"/g)].map(m => m[1]);
    const consistent = cap.appId === 'com.blossom.elahwarrior' && cap.webDir === 'www' && cap.appName === 'Elah Warrior' && !(cap.server && cap.server.hostname) && JSON.stringify(appIds) === '["com.blossom.elahwarrior"]' && JSON.stringify(namespaces) === '["com.blossom.elahwarrior"]' && cap.server && cap.server.androidScheme === 'https'; /* §90/§96 identity + https origin (http orphans the WebView save) */ /* §88 evaluate consistency; warning only for delight confirmation */
    add('package-id', false, consistent
      ? 'Package id is consistent, but delight must confirm it before first Play publication because it becomes permanent.'
      : 'Package id diverges between capacitor.config.json and Gradle applicationId; fix before building.', consistent ? 'warning' : 'blocker'); }
  { const hasSigning = /signingConfig|storeFile|keyAlias/.test(gradleCode);
    const hardcodedSecret = /(?:storePassword|keyPassword)\s*(?:=|\s)\s*['"][^'"]+['"]/.test(gradleCode);
    add('signing-absent', hasSigning && !hardcodedSecret,
      hardcodedSecret ? 'Hardcoded signing password in gradle: remove it; secrets stay out of repo.'
        : hasSigning ? 'Signing config present in gradle (keystore itself must stay out of repo).' : 'No signing config/keystore in repo. CI can only produce debug APK + unsigned AAB until delight provides signing through a secure route.',
      hardcodedSecret ? 'blocker' : 'warning'); } /* §87 computed; §89 hardcoded passwords block */
  { let netOk = false;
    try { const net = read('android/app/src/main/res/xml/network_security_config.xml');
      netOk = /cleartextTrafficPermitted="false"/.test(net) && !/cleartextTrafficPermitted="true"/.test(net) && !/certificates\s+src="user"/.test(net);
    } catch { netOk = false; }
    add('android-hardening', /allowBackup="false"/.test(manifestCode) && !/allowBackup="true"/.test(manifestCode) && /usesCleartextTraffic="false"/.test(manifestCode) && netOk &&
      cap.server.cleartext === false && !cap.server.url && !(cap.server.allowNavigation || []).length &&
      cap.android.allowMixedContent === false && cap.android.webContentsDebuggingEnabled === false &&
      [...manifestCode.matchAll(/<activity\b[^>]*>/g)].some(m => attr(m[0], 'name') === '.MainActivity' && attr(m[0], 'screenOrientation') === 'sensorLandscape' && attr(m[0], 'exported') === 'true') && /* §90/§94 launcher identity, any attribute order */
      JSON.stringify([...manifestCode.matchAll(/<(?:activity|activity-alias|service|receiver|provider)\b[^>]*>/g)].filter(m => attr(m[0], 'exported') === 'true').map(m => attr(m[0], 'name'))) === '[".MainActivity"]' && /* §91/§94 exact exported set, any attribute order */
      !/android:(?:debuggable|testOnly)="true"/.test(manifestCode) &&
      /android:networkSecurityConfig="@xml\/network_security_config"/.test(manifestCode) &&
      !/setWebContentsDebuggingEnabled\s*\(\s*true\s*\)/.test(read('android/app/src/main/java/com/blossom/elahwarrior/MainActivity.java')) &&
      /-keep class com\.getcapacitor\.\*\*/.test(read('android/app/proguard-rules.pro')) && /* §94 native debugging, manifest flags, config target, Capacitor keep rule */
      (() => { const rel = (gradleCode.match(/release\s*\{([^}]*)\}/) || [])[1] || '';
        return (gradleCode.match(/\brelease\s*\{/g) || []).length === 1 && /* §102 a second release block silently overrides the audited one */
          !/minifyEnabled\s+false/.test(gradleCode) && !/debuggable\s+true/.test(gradleCode) &&
          /minifyEnabled\s+true/.test(rel) && /proguardFiles[^\n]*'proguard-rules\.pro'/.test(rel); })(), /* §91/§96 release minified, not debuggable, and actually applies the Capacitor keep rules */
      'Backup/cleartext/mixed-content/WebView debugging are off; only MainActivity exported; release minified and not debuggable; no remote Capacitor server.'); } /* §89 content, not presence */
  add('activity-config-changes', (() => { /* §110 font-size/colour-mode/layout-direction changes must not recreate the activity and drop a run */
      const m = manifestCode.match(/<activity\b[^>]*>/); if (!m) return false;
      const cc = (attr(m[0], 'configChanges') || '').split('|');
      return ['orientation','screenSize','locale','uiMode','density','fontScale','colorMode','layoutDirection'].every(c => cc.includes(c)); })(),
    'MainActivity handles orientation, locale, uiMode, density, fontScale, colorMode and layoutDirection without recreation.');
  add('permissions-minimal', JSON.stringify([...manifestCode.matchAll(/<uses-permission\b[^>]*>/g)].map(m => attr(m[0], 'name')).sort()) ===
    JSON.stringify(['android.permission.INTERNET', 'android.permission.VIBRATE']), /* §90 exact permission set, comments stripped */
    'Only INTERNET and VIBRATE Android permissions.');
  add('mobile-bundle-exclusions', /assets\/realism-low\//.test(read('scripts/bundle_exclusions.js')) &&
    /assets\/procedural\//.test(read('scripts/bundle_exclusions.js')) &&
    /bundle_exclusions/.test(read('scripts/build_mobile.js')),
    'Mobile bundle excludes realism and procedural-prototype assets (shared exclusions module).');
  let brandingOk = false;
  try {
    const launcher = 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png';
    const foreground = 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png';
    const splash = 'android/app/src/main/res/drawable-port-xxxhdpi/splash.png';
    brandingOk = /#120A04/i.test(read('android/app/src/main/res/values/ic_launcher_background.xml')) &&
      !/#26A69A|#FFFFFF/i.test(read('android/app/src/main/res/drawable/ic_launcher_background.xml')) &&
      /#FFD978/i.test(read('android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml')) &&
      (() => { /* §109 adaptive foreground must be the safe-zone vector (diamond within 21..87 of 108), not the clipped PNG */
        const fg = read('android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml');
        const coords = [...fg.matchAll(/[ML](\d+(?:\.\d+)?),(\d+(?:\.\d+)?)/g)].flatMap(m => [Number(m[1]), Number(m[2])]);
        return coords.length >= 8 && coords.every(c => c >= 21 && c <= 87) &&
          ['ic_launcher.xml', 'ic_launcher_round.xml'].every(f =>
            /@drawable\/ic_launcher_foreground/.test(read('android/app/src/main/res/mipmap-anydpi-v26/' + f))) &&
          /windowSplashScreenAnimatedIcon">\s*@drawable\/ic_launcher_foreground/.test(read('android/app/src/main/res/values/styles.xml'));
      })() &&
      isGold(samplePng(launcher, 0.5, 0.5)) && isDark(samplePng(launcher, 0.02, 0.02)) &&
      isGold(samplePng(foreground, 0.5, 0.5)) &&
      isGold(samplePng(splash, 0.5, 0.5)) && isDark(samplePng(splash, 0.02, 0.02));
  } catch { brandingOk = false; }
  add('launcher-splash-branding', brandingOk,
    'Android launcher and splash use the ELAH gold diamond on the dark app background, not Capacitor template branding.');
  const instrumented = 'android/app/src/androidTest/java/com/blossom/elahwarrior/ExampleInstrumentedTest.java';
  add('instrumented-test-package', exists(instrumented) &&
    /package com\.blossom\.elahwarrior;/.test(read(instrumented)) &&
    /assertEquals\("com\.blossom\.elahwarrior", appContext\.getPackageName\(\)\)/.test(read(instrumented)),
    'Instrumented test package and assertion match the Android applicationId.');
  { /* §87 resolve @type/name references: regex-only audit missed missing colors.xml (first-build AAPT failure) and unconfigured API31+ splash */
    const resRoot = path.join(ROOT, 'android/app/src/main/res');
    const defined = new Set(); const refs = [];
    const walkRes = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, e.name);
      if (e.isDirectory()) { walkRes(full); continue; }
      const rel = path.relative(resRoot, full); const type = rel.split(path.sep)[0].replace(/-.*$/, '');
      if (type !== 'values') defined.add(type + '/' + e.name.replace(/\.9\.png$/, '').replace(/\.[^.]+$/, ''));
      if (/\.xml$/.test(e.name)) { const text = fs.readFileSync(full, 'utf8');
        if (type === 'values') for (const m of text.matchAll(/<(color|string|dimen|style|bool|integer|array|string-array|integer-array|plurals)\s+name="([^"]+)"/g)) defined.add((m[1].includes('array') ? 'array' : m[1]) + '/' + m[2]); for (const m of text.matchAll(/<item\s+type="([a-z]+)"\s+name="([^"]+)"/g)) defined.add(m[1] + '/' + m[2]); /* §89 item type= definitions */
        for (const m of text.matchAll(/@(color|drawable|mipmap|string|style|layout|xml|dimen|bool|integer|array|plurals|font|menu|raw|anim|animator|interpolator|navigation|transition)\/([A-Za-z0-9_.]+)/g)) refs.push(m[1] + '/' + m[2]); /* §89 all AAPT resource types */ } } };
    let resOk = false, splashOk = false;
    try { walkRes(resRoot);
      const manifestRefs = [...manifest.matchAll(/@(color|drawable|mipmap|string|style|layout|xml|dimen|bool|integer|array|plurals|font|menu|raw|anim|animator|interpolator|navigation|transition)\/([A-Za-z0-9_.]+)/g)].map(m => m[1] + '/' + m[2]);
      const missing = [...new Set([...refs, ...manifestRefs])].filter(r => !defined.has(r));
      resOk = missing.length === 0;
      const styles = read('android/app/src/main/res/values/styles.xml');
      splashOk = /windowSplashScreenBackground/.test(styles) && /windowSplashScreenAnimatedIcon/.test(styles) && /postSplashScreenTheme/.test(styles) &&
        /android:windowBackground">#120A04/.test(styles) && /android:windowLightStatusBar">false/.test(styles) && /android:windowLightNavigationBar">false/.test(styles); /* §88 post-splash window stays dark in light mode */
    } catch { resOk = false; }
    add('resource-references', resOk, 'Every @color/@drawable/@mipmap/@string/@style/@layout/@xml reference in res/ and the manifest resolves to a defined resource.');
    add('splash-api31', splashOk, 'Android 12+ splash background, animated icon and post-splash theme are pinned to the dark ELAH theme.');
  }
  add('dispatch-permission', false,
    'Stored GitHub token lacks Actions: Read and write, so Kit must not dispatch this workflow. Delight can add that permission or dispatch manually.', 'blocker');
  add('device-evidence', false,
    'No target-device install/FPS/update evidence yet; CI success alone would not prove phone performance.', 'warning');

  return {
    schema: 1,
    generatedBy: 'scripts/audit_android_ci.js',
    dispatchAttempted: false,
    summary: {
      pass: checks.filter(c => c.status === 'pass').length,
      warning: checks.filter(c => c.status === 'warning').length,
      blocker: checks.filter(c => c.status === 'blocker').length,
    },
    checks,
  };
}
function markdown(report) {
  return [
    '# ELAH Android CI readiness audit',
    '',
    'Generated by `node scripts/audit_android_ci.js --write`. Read-only: no workflow was dispatched, nothing was signed or submitted.',
    '',
    `Summary: **${report.summary.pass} pass, ${report.summary.warning} warnings, ${report.summary.blocker} blocker**.`,
    '',
    '| Check | Status | Detail |',
    '|---|---|---|',
    ...report.checks.map(c => `| \`${c.id}\` | ${c.status} | ${c.detail} |`),
    '',
    '## Exact next step',
    '',
    'Add **Actions: Read and write** to the stored fine-grained GitHub token, or manually dispatch **Build Android APK** on `roadmap/phase-0-10` in GitHub. Then inspect the run and artifacts. Signing, Play submission, package-id confirmation, versionCode bump and device testing remain delight decisions/gates.',
    '',
  ].join('\n');
}
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.some(a => !['--write', '--check'].includes(a)) || args.length > 1) { console.error('usage: audit_android_ci.js [--check|--write]'); process.exit(1); } /* §89 typo must not silently pass */
  const report = audit();
  if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(ROOT, 'docs/ANDROID-CI-READINESS.json'), JSON.stringify(report, null, 2) + '\n');
    fs.writeFileSync(path.join(ROOT, 'docs/ANDROID-CI-READINESS.md'), markdown(report));
    console.log(`✓ Android CI audit: ${report.summary.pass} pass, ${report.summary.warning} warnings, ${report.summary.blocker} blocker (dispatch not attempted)`);
  } else if (process.argv.includes('--check')) {
    const saved = JSON.parse(read('docs/ANDROID-CI-READINESS.json'));
    if (JSON.stringify(saved) !== JSON.stringify(report) || read('docs/ANDROID-CI-READINESS.md') !== markdown(report)) {
      console.error('✗ Android CI readiness audit is stale; run node scripts/audit_android_ci.js --write');
      process.exit(1);
    }
    console.log(`✓ Android CI audit current: ${report.summary.pass} pass, ${report.summary.warning} warnings, ${report.summary.blocker} blocker`);
  } else console.log(JSON.stringify(report, null, 2));
}
module.exports = { audit, markdown };
