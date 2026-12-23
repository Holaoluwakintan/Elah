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
const ROOT = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(ROOT, rel));

function audit() {
  const workflow = read('.github/workflows/build-apk.yml');
  const ci = read('.github/workflows/ci.yml');
  const gradle = read('android/app/build.gradle');
  const variables = read('android/variables.gradle');
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  const cap = JSON.parse(read('capacitor.config.json'));
  const pkg = JSON.parse(read('package.json'));
  const checks = [];
  const add = (id, ok, detail, severity = ok ? 'pass' : 'blocker') => checks.push({ id, status: ok ? 'pass' : severity, detail });

  add('workflow-file', exists('.github/workflows/build-apk.yml'), 'Build Android APK workflow exists.');
  add('workflow-trigger', /workflow_dispatch:/.test(workflow) && /branches: \[ main \]/.test(workflow),
    'Manual dispatch + push to main only; roadmap-branch pushes do not trigger APK builds.');
  add('workflow-permissions', /permissions:\s*\n\s+contents: read/.test(workflow) && !/contents: write/.test(workflow),
    'Least-privilege contents: read; no write permission in workflow.');
  add('java-node-android', /setup-java@v4/.test(workflow) && /java-version: '21'/.test(workflow) &&
    /setup-android@v3/.test(workflow) && /setup-node@v4/.test(workflow),
    'Java 21, Android SDK and Node setup steps present.');
  add('install-test-bundle', /npm ci/.test(workflow) && /npm test/.test(workflow) && /npm run build:mobile/.test(workflow),
    'Clean install, full test gate and mobile bundle precede Gradle.');
  add('gradle-build', /assembleDebug bundleRelease/.test(workflow), 'Debug APK + unsigned release AAB build command present.');
  add('artifacts', /app-debug\.apk/.test(workflow) && /app-release\.aab/.test(workflow) && /if-no-files-found: error/.test(workflow),
    'APK/AAB artifact paths are explicit and missing files fail the job.');
  add('ci-bundle-gate', /build_web\.js --check/.test(ci) && /dist-web\/realism\.html/.test(ci),
    'Main CI verifies reproducible public bundle and realism exclusion.');
  add('sdk-levels', /minSdkVersion = 24/.test(variables) && /compileSdkVersion = 36/.test(variables) && /targetSdkVersion = 36/.test(variables),
    'minSdk 24, compile/target SDK 36.');
  add('version-sync', gradle.includes(`versionName "${pkg.version}"`), `Android versionName matches package.json ${pkg.version}.`);
  add('version-code', false && /versionCode 1\b/.test(gradle),
    'versionCode is still 1; bump before every Play upload. This is expected before first submission, not a CI blocker.', 'warning');
  add('package-id', false && cap.appId === 'com.blossom.elahwarrior' && /applicationId "com\.blossom\.elahwarrior"/.test(gradle),
    'Package id is consistent, but delight must confirm it before first Play publication because it becomes permanent.', 'warning');
  add('signing-absent', false && !/signingConfig|storeFile|keyAlias/.test(gradle),
    'No signing config/keystore in repo. CI can only produce debug APK + unsigned AAB until delight provides signing through a secure route.', 'warning');
  add('android-hardening', /allowBackup="false"/.test(manifest) && /usesCleartextTraffic="false"/.test(manifest) &&
    cap.server.cleartext === false && cap.android.allowMixedContent === false && cap.android.webContentsDebuggingEnabled === false,
    'Backup/cleartext/mixed-content/WebView debugging are off.');
  add('permissions-minimal', (manifest.match(/uses-permission/g) || []).length === 2 &&
    /android\.permission\.INTERNET/.test(manifest) && /android\.permission\.VIBRATE/.test(manifest),
    'Only INTERNET and VIBRATE Android permissions.');
  add('mobile-bundle-exclusions', /assets\/realism-low\//.test(read('scripts/bundle_exclusions.js')) &&
    /assets\/procedural\//.test(read('scripts/bundle_exclusions.js')) &&
    /bundle_exclusions/.test(read('scripts/build_mobile.js')),
    'Mobile bundle excludes realism and procedural-prototype assets (shared exclusions module).');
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
