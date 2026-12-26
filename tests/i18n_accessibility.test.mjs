// Standalone tests for js/core/i18n.js (not wired into package.json yet).
// Run: node --test tests/i18n_accessibility.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STRINGS, SUPPORTED_LOCALES, LOCALE_META, DEFAULT_LOCALE,
  normalizeLocale, translate, createTranslator, missingKeys, coverage, formatNumber,
} from '../js/core/i18n.js';

const placeholders = (s) => [...String(s).matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((m) => m[1]).sort();

test('supported locales and draft status are explicit', () => {
  assert.deepEqual([...SUPPORTED_LOCALES], ['en', 'yo']);
  assert.equal(DEFAULT_LOCALE, 'en');
  assert.equal(LOCALE_META.en.draft, false);
  // Yoruba must keep announcing itself as draft until delight/native review.
  assert.equal(LOCALE_META.yo.draft, true);
  assert.equal(LOCALE_META.yo.htmlLang, 'yo');
});

test('normalizeLocale accepts tags and falls back safely', () => {
  for (const v of ['yo', 'yo-NG', 'YO_ng', ' Yorùbá ', 'yoruba']) assert.equal(normalizeLocale(v), 'yo', v);
  for (const v of ['en', 'en-US', 'EN_gb', 'english']) assert.equal(normalizeLocale(v), 'en', v);
  for (const v of [null, undefined, 42, {}, [], '', '  ', 'fr', 'yoNG', 'e']) {
    assert.equal(normalizeLocale(v), 'en', String(v));
  }
});

test('every English key has a non-empty Yoruba draft (parity)', () => {
  assert.deepEqual(missingKeys('yo'), []);
  assert.deepEqual(missingKeys('en'), []);
  const enKeys = Object.keys(STRINGS.en).sort();
  const yoKeys = Object.keys(STRINGS.yo).sort();
  assert.deepEqual(yoKeys, enKeys, 'no orphan Yoruba keys either');
  for (const key of enKeys) {
    assert.equal(typeof STRINGS.en[key], 'string', key);
    assert.notEqual(STRINGS.en[key].trim(), '', key);
    assert.notEqual(STRINGS.yo[key].trim(), '', key);
  }
});

test('dictionary covers menus, objectives, endless, settings, accessibility', () => {
  const groups = ['menu.', 'endless.', 'objective.', 'prompt.', 'settings.', 'a11y.', 'caption.', 'announce.', 'action.', 'hud.', 'pause.', 'win.', 'lose.', 'leaderboard.', 'level.'];
  for (const g of groups) {
    assert.ok(Object.keys(STRINGS.en).some((k) => k.startsWith(g)), `missing group ${g}`);
  }
  // All six endless variants carry name + objective + hazard.
  for (const v of ['laststand', 'adullam', 'valley', 'lions', 'jericho', 'dagon']) {
    for (const part of ['name', 'objective', 'hazard']) {
      assert.ok(STRINGS.en[`endless.variant.${v}.${part}`], `${v}.${part}`);
      assert.ok(STRINGS.yo[`endless.variant.${v}.${part}`], `yo ${v}.${part}`);
    }
  }
  // Accessibility surfaces named in the audit all have copy ready.
  for (const key of ['a11y.reducedMotion', 'a11y.flashReduction', 'a11y.subtitles',
    'a11y.subtitleSize', 'a11y.highContrast', 'a11y.captions',
    'settings.touchSouthpaw', 'settings.touchLarge', 'settings.keyboardControls']) {
    assert.ok(STRINGS.en[key] && STRINGS.yo[key], key);
  }
});

test('placeholders match exactly between locales', () => {
  for (const key of Object.keys(STRINGS.en)) {
    assert.deepEqual(placeholders(STRINGS.yo[key]), placeholders(STRINGS.en[key]), key);
  }
});

test('translate falls back yo -> en -> key, never blank', () => {
  assert.equal(translate('yo', 'menu.levels'), STRINGS.yo['menu.levels']);
  assert.equal(translate('en', 'menu.levels'), 'LEVELS');
  assert.equal(translate('fr', 'menu.levels'), 'LEVELS'); // unknown locale -> en
  assert.equal(translate('yo', 'no.such.key'), 'no.such.key');
  assert.equal(translate('yo', ''), '');
  assert.equal(translate('yo', null), '');
  assert.equal(translate('yo', 42), '');
  // Prototype pollution / inherited keys are not translations.
  for (const k of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
    assert.equal(translate('yo', k), k);
  }
});

test('interpolation fills params and leaves missing ones visible', () => {
  assert.equal(translate('en', 'menu.levelComplete', { level: 7 }), 'LEVEL 7 COMPLETE');
  assert.match(translate('yo', 'menu.levelComplete', { level: 7 }), /7/);
  assert.equal(translate('en', 'menu.levelComplete'), 'LEVEL {level} COMPLETE');
  assert.equal(translate('en', 'menu.levelComplete', {}), 'LEVEL {level} COMPLETE');
  assert.equal(translate('en', 'menu.levelComplete', { level: null }), 'LEVEL {level} COMPLETE');
  assert.equal(translate('en', 'menu.levelComplete', { level: 0 }), 'LEVEL 0 COMPLETE');
  assert.equal(
    translate('en', 'objective.protectNamed', { name: 'Lot', extra: 'ignored' }),
    'Protect Lot',
  );
  // Non-object params do not throw.
  assert.equal(translate('en', 'menu.levels', 'nope'), 'LEVELS');
});

test('createTranslator binds locale and exposes draft meta', () => {
  const t = createTranslator('yo-NG');
  assert.equal(t.locale, 'yo');
  assert.equal(t.meta.draft, true);
  assert.equal(t('settings.title'), STRINGS.yo['settings.title']);
  const bad = createTranslator('xx');
  assert.equal(bad.locale, 'en');
  assert.equal(bad('settings.title'), 'SETTINGS');
});

test('coverage reports presence, not review approval', () => {
  const yo = coverage('yo');
  assert.equal(yo.percent, 100);
  assert.equal(yo.translated, yo.total);
  assert.deepEqual(yo.missing, []);
  assert.equal(yo.draft, true, '100% key coverage must not imply reviewed Yoruba');
  assert.ok(yo.total >= 300, `expanded dictionary, got ${yo.total} keys`);
  assert.equal(coverage('nonsense').locale, 'en');
});

test('Yoruba drafts keep diacritics (tone marks / underdots)', () => {
  // Stripping these changes meaning; guard against a future cleanup doing so.
  assert.match(STRINGS.yo['menu.settings'], /È/);
  assert.match(STRINGS.yo['win.title'], /ṢẸ́/);
  assert.match(STRINGS.yo['settings.languageDraftNote'], /Yorùbá/);
  const withDiacritics = Object.values(STRINGS.yo)
    .filter((s) => /[àáèéìíòóùúẹọṣÀÁÈÉÌÍÒÓÙÚẸỌṢ]/.test(s)).length;
  assert.ok(withDiacritics > 100, `only ${withDiacritics} Yoruba strings carry diacritics`);
});

test('formatNumber is locale-aware and never throws', () => {
  assert.equal(formatNumber('en', 1234567), new Intl.NumberFormat('en-NG').format(1234567));
  assert.equal(typeof formatNumber('yo', 1234567), 'string');
  assert.equal(formatNumber('yo', NaN), formatNumber('yo', 0));
  assert.equal(formatNumber(null, undefined), formatNumber('en', 0));
  assert.equal(formatNumber('yo', '12'), formatNumber('yo', 0));
});

test('dictionaries are frozen against accidental mutation', () => {
  assert.ok(Object.isFrozen(STRINGS));
  assert.ok(Object.isFrozen(STRINGS.en));
  assert.ok(Object.isFrozen(STRINGS.yo));
  assert.ok(Object.isFrozen(SUPPORTED_LOCALES));
});

test('gameplay announcements + southpaw-large keys exist in both locales', () => {
  for (const key of ['announce.paused','announce.resumed','announce.wave','announce.bossPhase',
    'announce.bossIntro','announce.lowHealth','announce.victory','announce.defeat',
    'announce.controllerConnected','announce.controllerDisconnected','announce.levelUnlocked',
    'settings.touchSouthpawLarge','settings.refreshDiagnostics','settings.betaPrivacyNote']) {
    assert.ok(STRINGS.en[key] && STRINGS.yo[key], key);
  }
  assert.match(translate('en','announce.bossIntro',{name:'Goliath'}),/Goliath/);
});

test('applyLanguage wiring targets exist and every i18n key is referenced (ratchet)', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const growth = fs.readFileSync(new URL('../js/core/growth.js', import.meta.url), 'utf8');
  const growth2 = fs.readFileSync(new URL('../js/core/growth2.js', import.meta.url), 'utf8');
  const tables = fs.readFileSync(new URL('../js/data/tables.js', import.meta.url), 'utf8');
  const feats = fs.readFileSync(new URL('../js/data/feats.js', import.meta.url), 'utf8');
  const ids = [...game.matchAll(/(?:setI|aria)\('([a-z0-9-]+)'/g)].map((m) => m[1])
    .concat([...game.matchAll(/\['([a-z0-9-]+)','[a-z]+\.[a-zA-Z0-9_.]+'\]/g)].map((m) => m[1]));
  assert.ok(ids.length > 40, `wiring ids ${ids.length}`);
  for (const id of new Set(ids)) assert.ok(html.includes(`id="${id}"`), `missing #${id} in index.html`);
  // Literal references in game.js...
  const referenced = new Set([...game.matchAll(/'([a-z0-9]+\.[a-zA-Z0-9_.-]+)'/g)].map((m) => m[1])
    .filter((k) => STRINGS.en[k]));
  // Beta option/checklist keys are referenced from index.html data attrs,
  // applied by the [data-beta-i18n] loop in applyLanguage.
  assert.ok(game.includes('[data-beta-i18n]'), 'beta i18n loop');
  for (const m of html.matchAll(/data-beta-i18n="([^"]+)"/g)) referenced.add(m[1]);
  // ...plus the two dynamic template families, expanded only because the
  // templates and the id lists they iterate are both present in source:
  // goal.<id>.label/detail (nextGoal ids in growth2.js) and
  // endless.variant.<id>.name/objective/hazard (ENDLESS_VARIANTS ids).
  assert.ok(game.includes('`goal.${goal.id}.label`') && game.includes('`goal.${goal.id}.detail`'), 'goal templates');
  const goalIds = [...growth2.matchAll(/id: '([a-z0-9-]+)', label:/g)].map((m) => m[1]);
  assert.deepEqual(goalIds.sort(), ['books', 'campaign', 'daily', 'first-fight', 'laststand', 'mastery', 'wave5']);
  for (const id of goalIds) { referenced.add(`goal.${id}.label`); referenced.add(`goal.${id}.detail`); }
  for (const part of ['name', 'objective', 'hazard']) {
    assert.ok(new RegExp(`'endless\\.variant\\.'\\+[^']+\\+'\\.${part}'`).test(game), `variant ${part} template`);
  }
  const variantBlock = growth.slice(growth.indexOf('ENDLESS_VARIANTS'), growth.indexOf('endlessVariant='));
  const variantIds = [...variantBlock.matchAll(/\{id:'([a-z]+)'/g)].map((m) => m[1]);
  assert.deepEqual(variantIds, ['laststand', 'adullam', 'valley', 'lions', 'jericho', 'dagon']);
  for (const id of variantIds) for (const part of ['name', 'objective', 'hazard']) referenced.add(`endless.variant.${id}.${part}`);
  // §41 dynamic families: feat.<id>.desc (template + FEATS ids) and
  // upgrade.desc.* via explicit dsKey literals in tables.js.
  assert.ok(game.includes("'feat.'+f.id+'.desc'"), 'feat desc template');
  for (const m of feats.matchAll(/id:\s*'([a-z0-9_]+)'/g)) referenced.add(`feat.${m[1]}.desc`);
  for (const m of tables.matchAll(/dsKey:\s*'([^']+)'/g)) referenced.add(m[1]);
  // Tier B dynamic families: blessing/covenant/relic desc by id, and
  // Adullam zone name/desc by zone id (templates + id lists in source).
  for (const [tmpl, ids] of [
    ["'blessing.'+b.id+'.desc'", ['heal','might','guard','spirit','parry','spoils','swift','endure']],
    ["'covenant.'+cv.id+'.desc'", ['abraham','elijah','samson','joshua','shield','david']],
    ["'relic.'+r.id+'.desc'", ['goliath_helm','jawbone','fire_chariot','armor_light','samuels_oil','angels_bread','ephod','ten_strings']],
  ]) {
    assert.ok(game.includes(tmpl), tmpl);
    const prefix = tmpl.split("'")[1];
    for (const id of ids) referenced.add(`${prefix}${id}.desc`);
  }
  assert.ok(game.includes("'adullam.zone.'+nearZone.id+'.name'"), 'adullam zone name template');
  for (const id of ['table','altar','ark','dummy']) {
    referenced.add(`adullam.zone.${id}.name`);
    assert.ok(game.includes(`'adullam.zone.${id}.desc'`), `adullam ${id} desc`);
    referenced.add(`adullam.zone.${id}.desc`);
  }
  assert.ok(game.includes("'rank.'+rank.min"), 'rank title template');
  for (const min of [0,50,150,400,1000,5000,10000]) referenced.add(`rank.${min}`);
  // Boss-pattern + growth-chapter families: templates in game.js, id/key
  // lists imported from the real data exports (no copied lists to drift).
  const { BOSS_PATTERNS, GROWTH_CHAPTERS } = await import('../js/core/growth.js');
  assert.ok(game.includes("tx('boss.pattern.'+pattern.id+'.name'"), 'boss pattern name template');
  assert.ok(game.includes("tx('boss.pattern.'+pattern.id+'.tell'"), 'boss pattern tell template');
  assert.deepEqual(BOSS_PATTERNS.map((x) => x.id),
    ['guard-caller', 'shield-wall', 'archer-rain', 'charger', 'duelist', 'zealot']);
  for (const pattern of BOSS_PATTERNS) {
    referenced.add(`boss.pattern.${pattern.id}.name`);
    referenced.add(`boss.pattern.${pattern.id}.tell`);
  }
  assert.ok(game.includes("tx('growth.'+ch.key+'.objective'"), 'growth objective template');
  assert.ok(game.includes("tx('growth.'+ch.key+'.hazard'"), 'growth hazard template');
  assert.equal(GROWTH_CHAPTERS.length, 24);
  for (const ch of GROWTH_CHAPTERS) {
    referenced.add(`growth.${ch.key}.objective`);
    if (ch.hazard) referenced.add(`growth.${ch.key}.hazard`);
  }
  // tx() sites are counted, not assumed: literal-key call sites in
  // game.js (dynamic templates above are extra) must not regress.
  const txSites = [...game.matchAll(/tx\('([a-z0-9]+\.[a-zA-Z0-9_.-]+)'/g)];
  assert.ok(txSites.length >= 292, `tx literal sites ${txSites.length} below ratchet 292`);
  assert.ok(new Set(txSites.map((m) => m[1])).size >= 255, 'tx unique literal keys below ratchet 255');
  for (const m of txSites) {
    if (m[1].endsWith('.')) continue; // dynamic template prefix, expanded above
    assert.ok(STRINGS.en[m[1]], `tx key ${m[1]} exists in dictionary`);
  }
  const unreferenced = Object.keys(STRINGS.en).filter((k) => !referenced.has(k)).sort();
  assert.deepEqual(unreferenced, [], `unreferenced i18n keys: ${unreferenced.join(', ')}`);
  assert.ok(referenced.size >= 741, `referenced i18n keys ${referenced.size} below ratchet 741`);
  // Templated prompts replaced the word-swap localizer for good.
  assert.ok(!game.includes('localizePrompt'), 'word-swap localizer retired');
  for (const key of ['prompt.dodgeNow', 'prompt.strikeNow', 'prompt.slingForehead', 'prompt.heCharges',
    'prompt.hidden', 'prompt.hideBesideRock', 'prompt.takeJawbone', 'prompt.betweenPillars', 'prompt.checkpoint']) {
    assert.ok(game.includes(`promptKey('${key}'`) || game.includes(`'${key}'`), `prompt key ${key} wired`);
  }
});

test('English copy byte-identical on migrated surfaces', async () => {
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Dictionary English matches the static HTML it now drives.
  const surfaces = [
    ['menu.playCampaign', 'PLAY CAMPAIGN'], ['menu.levels', 'LEVELS'], ['menu.settings', 'SETTINGS'],
    ['menu.chooseBattle', 'CHOOSE YOUR BATTLE'], ['menu.tapToBegin', 'TAP TO BEGIN'],
    ['menu.loading', 'Loading the valley…'], ['menu.credits', 'Credits'],
    ['menu.needsJavaScript', 'This game needs JavaScript.'],
    ['pause.title', 'Paused'], ['pause.resume', 'RESUME'], ['pause.restart', 'RESTART GAME'],
    ['win.byGrace', 'The battle is the LORD’S'], ['lose.title', 'You have fallen'],
    ['lose.encouragement', 'Rise again — the LORD is still with you.'],
    ['settings.title', 'SETTINGS'], ['a11y.title', 'Accessibility'],
    ['hud.spirit', 'SPIRIT'], ['menu.done', 'DONE'], ['menu.continue', 'CONTINUE'],
  ];
  for (const [key, copy] of surfaces) {
    assert.equal(STRINGS.en[key], copy, key);
    assert.ok(html.includes(copy), `static HTML keeps ${copy}`);
    assert.ok(game.includes(`'${key}'`), `game wires ${key}`);
  }
  assert.equal(translate('en', 'menu.dailyTrial'), 'DAILY TRIAL · SAME SEED FOR EVERYONE');
  assert.ok(html.includes('☀ DAILY TRIAL · SAME SEED FOR EVERYONE'));
  assert.equal(translate('en', 'menu.continueLevel', { level: 2, name: 'Samson' }), 'Continue · Level 2 · Samson');
  assert.equal(translate('en', 'menu.levelComplete', { level: 2 }), 'LEVEL 2 COMPLETE');
  assert.equal(translate('en', 'menu.nextLevel', { level: 3 }), 'PLAY LEVEL 3');
  assert.equal(translate('en', 'menu.nextUnlocked', { name: 'SAMSON', level: 2 }), 'NEXT: SAMSON · Level 2 is unlocked');
  assert.equal(translate('en', 'objective.stage', { stage: '2/3' }), 'Stage 2/3');
  assert.equal(translate('en', 'endless.wave', { wave: 4 }), 'Wave 4');
  // Yorùbá remains draft everywhere it is offered.
  assert.equal(LOCALE_META.yo.draft, true);
  assert.match(STRINGS.en['settings.languageDraftNote'], /draft/);
});

test('story/verse/boss framing: templated labels only, EN byte-identical, YO draft', async () => {
  // English framing is exactly the copy it replaced; names/refs/titles
  // pass through untouched in both locales (no scripture/story prose
  // is translated).
  assert.equal(translate('en','story.sequence',{n:2,total:4}), 'SEQUENCE 2 OF 4');
  assert.equal(translate('en','story.seqTag',{n:2,total:4}), 'SEQ 2/4 · ');
  assert.equal(translate('en','story.verseRef',{ref:'1 SAMUEL 17:45 (KJV)'}), '1 SAMUEL 17:45 (KJV)');
  assert.equal(translate('en','boss.phase',{name:'GOLIATH',phase:2}), 'GOLIATH · PHASE 2');
  assert.equal(translate('en','boss.introTell'), 'Watch the dashed ring close — dodge or parry the committed strike.');
  assert.equal(translate('en','hud.sprint'), 'SPRINT');
  assert.match(translate('yo','story.verseRef',{ref:'1 SAMUEL 17:45 (KJV)'}), /1 SAMUEL 17:45 \(KJV\)/);
  assert.match(translate('yo','boss.phase',{name:'GOLIATH',phase:2}), /GOLIATH/);
  assert.equal(LOCALE_META.yo.draft, true, 'new Yoruba framing stays DRAFT');
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const k of ['story.sequence','story.seqTag','story.verseRef','announce.sequence','boss.introTell','boss.phase','boss.phase2Tell','boss.phase3Tell','hud.sprint','hud.hide','hud.roll','hud.stamina'])
    assert.ok(game.includes(`'${k}'`), `${k} wired in game.js`);
  // Escape buttons: accessible name swaps with the visible label, and
  // applyLanguage must not stomp it back to staff/sling/dodge.
  assert.match(game, /ariaTx\('b-attack', 'hud\.sprint', 'SPRINT'\)/);
  assert.match(game, /ariaTx\('b-sling', 'hud\.hide', 'HIDE'\)/);
  assert.match(game, /ariaTx\('b-dodge', 'hud\.roll', 'ROLL'\)/);
  assert.ok(!game.includes("escUI?'hud.sprint':'action.staff'"), 'applyLanguage no longer stomps combat aria');
  // Verse card dialog describes text + verse + ref + tips, not text only.
  assert.ok(html.includes('aria-describedby="card-text card-verse card-ref card-tips"'));
  // Settings note describes the gated toggle-sprint semantics.
  assert.match(STRINGS.en['settings.holdToggleNote'], /escape only.*while moving/);
  assert.ok(html.includes(STRINGS.en['settings.holdToggleNote']), 'static fallback matches dictionary');
});

test('serial queue: bounded, deduped, full dwell, no overwrite loss', async () => {
  const { createSerialQueue } = await import('../js/core/timers.js');
  const shown = [], timers = [];
  const q = createSerialQueue({
    max: 2,
    schedule: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearSchedule: () => {},
    onShow: (item) => shown.push(item.key),
    onHide: () => {},
  });
  assert.equal(q.push({ key: 'a', ms: 100 }), true);
  assert.equal(q.push({ key: 'a', ms: 100 }), false, 'duplicate of showing item deduped');
  assert.equal(q.push({ key: 'b', ms: 100 }), true);
  assert.equal(q.push({ key: 'b', ms: 100 }), false, 'duplicate of waiting item deduped');
  assert.equal(q.push({ key: 'c', ms: 100 }), true);
  assert.equal(q.push({ key: 'd', ms: 100 }), true, 'overflow drops oldest waiting (b), keeps showing a');
  assert.equal(q.size, 3, 'bounded: 1 showing + max 2 waiting');
  assert.deepEqual(shown, ['a'], 'nothing overwrites the showing item');
  timers.shift().fn(); assert.deepEqual(shown, ['a', 'c']);
  timers.shift().fn(); assert.deepEqual(shown, ['a', 'c', 'd']);
  q.clear(); assert.equal(q.size, 0);
  assert.equal(q.push({ key: 'e', ms: 50 }), true, 'queue reusable after clear');
  assert.deepEqual(shown, ['a', 'c', 'd', 'e']);
});

test('toast/caption/SR queues + caption-announce completion wired', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /const toastQueue=createSerialQueue\(\{max:4,/);
  assert.match(game, /const captionQueue=createSerialQueue\(\{max:3,/);
  assert.match(game, /polite:createSerialQueue\(\{max:4,/);
  assert.match(game, /assertive:createSerialQueue\(\{max:4,/);
  assert.ok(!/toastT -=/.test(game), 'frame loop no longer expires toasts under the queue');
  assert.ok(game.includes('function clearToasts(){toastQueue.clear();}'));
  // Remaining gameplay events now caption and/or announce.
  for (const key of ['caption.horn', 'caption.checkpoint', 'caption.objectiveComplete',
    'caption.speakerLine', 'caption.bossPhase', 'caption.angelRescue', 'caption.spiritReady',
    'caption.featUnlocked', 'caption.blessing', 'caption.parry', 'caption.executeReady', 'caption.combo',
    'announce.checkpoint', 'announce.objectiveComplete', 'announce.angelRescue', 'announce.spiritReady',
    'announce.featUnlocked', 'announce.blessing', 'announce.executeReady', 'announce.endlessOver']) {
    assert.ok(game.includes(`'${key}'`), `event wired ${key}`);
    assert.ok(STRINGS.en[key] && STRINGS.yo[key], `${key} en+yo-draft`);
    if (key !== 'caption.speakerLine') assert.notEqual(STRINGS.yo[key], STRINGS.en[key], `${key} yo is a real draft`); // speakerLine is a pure {speaker}: {line} template in both locales
  }
});

test('in-game confirm dialog + first-run flash warning', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const { normalizeSettings } = await import('../js/core/save.js');
  // No native confirm anywhere in game code.
  assert.ok(!/(?<![\w.])confirm\s*\(/.test(game), 'native confirm retired');
  assert.ok(!game.includes('window.confirm'));
  // Alertdialog semantics, in the shared focus trap, Escape = cancel.
  assert.match(html, /id="confirm-dialog" class="screen" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-text" tabindex="-1"/);
  assert.match(game, /'paused', 'confirm-dialog'\]/);
  assert.match(game, /'confirm-dialog': 'confirm-cancel'/);
  // Safe choice takes initial focus; opener focus restored via show().
  assert.match(game, /const initialBtn=\$\(initialFocus==='ok'\?'confirm-ok':'confirm-cancel'\);if\(initialBtn\)focusVisible\(initialBtn\)/);
  assert.match(game, /show\('confirm-dialog',false\);res\(v\);/);
  // Reset/import/erase all route through it with localized copy keys.
  for (const key of ['menu.resetConfirm', 'settings.importSummaryConfirm', 'settings.eraseConfirm', 'dialog.cancel']) {
    assert.ok(game.includes(`'${key}'`), `confirm copy ${key}`);
  }
  assert.ok((game.match(/confirmDialog\(\{/g) || []).length >= 4, 'reset+import+erase+flash use the dialog');
  // Flash warning: once, persisted, localized, offers Reduce Flashes,
  // QA bot skips without marking seen.
  assert.equal(normalizeSettings({}).flashWarningSeen, false);
  assert.equal(normalizeSettings({ flashWarningSeen: true }).flashWarningSeen, true);
  assert.equal(normalizeSettings({ flashWarningSeen: 'yes' }).flashWarningSeen, false, 'corrupt value cannot suppress the warning');
  assert.match(game, /if\(BOT\)return;/);
  assert.match(game, /if\(!SETTINGS\.flashWarningSeen\)\{/);
  assert.match(game, /if\(!SETTINGS\.setupDone && !SETTINGS_FUTURE && typeof openSettings==='function'\) openSettings\('menu',true\);/);
  assert.match(game, /SETTINGS\.flashWarningSeen=true;/);
  assert.match(game, /if\(reduce\)\{SETTINGS\.flashReduction=true;applyAccessibilitySettings\(\);\}/);
  assert.ok(game.includes("'a11y.flashWarningTitle'") && game.includes("'a11y.flashWarning'"));
  assert.ok(game.includes("okKey:'a11y.flashReduction'"), 'offers Reduce Flashes');
  assert.ok(game.includes('maybeFlashWarning();'), 'shown after boot menu render');
  assert.notEqual(STRINGS.yo['a11y.flashWarning'], STRINGS.en['a11y.flashWarning']);
  assert.match(STRINGS.en['a11y.flashWarning'], /Reduce Flashes/);
});

test('static surface: dialogs labelled, decorative layers hidden, security meta parity', async () => {
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  // Leaderboard + multiplayer (still hidden/public-online-off) are real dialogs.
  assert.match(html, /id="lb-modal"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="lb-title"/);
  assert.match(html, /id="lb-close" aria-label="Close leaderboard"/);
  assert.match(html, /id="mp-modal"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="mp-title"/);
  for (const id of ['mp-name-input', 'mp-visibility', 'mp-level-dropdown']) {
    assert.ok(html.includes(`<label for="${id}"`), `label for ${id}`);
  }
  assert.match(html, /id="mp-code-input"[^>]*aria-label="Room code"/);
  assert.match(html, /id="angel-ico" role="img" aria-label="Angel rescue ready"/);
  // Static-hosting security parity with server.js headers.
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(html, /frame-src 'none'/);
  assert.ok(!/<iframe/i.test(html), 'frame-src none assumes no embeds');
  // Guardrails untouched: online/leaderboard entry points stay hidden.
  assert.match(html, /id="btn-mp" class="gold mp-btn hidden"/);
  assert.match(html, /id="btn-leaderboard" class="gold hidden"/);
  // Forced-colors completeness + contrast preference.
  for (const sel of ['#hp-fill', 'button:disabled', '.tog.on', 'scroll-behavior:auto!important']) {
    assert.ok(css.includes(sel), `css missing ${sel}`);
  }
  assert.match(css, /@media \(forced-colors: active\)\{[^}]*#c\{forced-color-adjust:none\}/s);
  // New static-surface keys exist in both locales (parity test covers equality).
  for (const key of ['a11y.closeLeaderboard']) {
    assert.ok(STRINGS.en[key] && STRINGS.yo[key], key);
  }
});

test('leaderboard keys exist in both locales with matching placeholders', async () => {
  const keys = ['leaderboard.button', 'leaderboard.title', 'leaderboard.tabKills',
    'leaderboard.tabSpeed', 'leaderboard.loading', 'leaderboard.empty',
    'leaderboard.unavailable', 'leaderboard.kills', 'a11y.closeLeaderboard'];
  for (const key of keys) {
    assert.ok(STRINGS.en[key], `en ${key}`);
    assert.ok(STRINGS.yo[key], `yo ${key} (draft)`);
    assert.deepEqual(placeholders(STRINGS.yo[key]), placeholders(STRINGS.en[key]), key);
  }
  // English copy matches the static HTML it replaces; emoji stay in game.js.
  assert.equal(STRINGS.en['leaderboard.button'], 'HALL OF VALOR · RANKINGS');
  assert.equal(STRINGS.en['leaderboard.title'], 'HALL OF VALOR');
  assert.equal(STRINGS.en['leaderboard.tabKills'], 'MOST KILLS');
  assert.equal(STRINGS.en['leaderboard.tabSpeed'], 'SPEED RUN');
  assert.equal(translate('en', 'leaderboard.kills', { count: '1,234' }), '1,234 kills');
  assert.match(translate('yo', 'leaderboard.kills', { count: '1,234' }), /1,234/);
  // Yoruba drafts are real drafts, not copies of the English.
  for (const key of keys) assert.notEqual(STRINGS.yo[key], STRINGS.en[key], key);

  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // applyLanguage wires button/title/tabs/close-aria, keeping emoji prefixes.
  assert.match(game, /setI\('btn-leaderboard','leaderboard\.button','🏆 '\)/);
  assert.match(game, /setI\('lb-title','leaderboard\.title','🏆 '\)/);
  assert.match(game, /aria\('lb-close','a11y\.closeLeaderboard'\)/);
  assert.match(game, /'leaderboard\.tabSpeed'/);
  assert.match(game, /'leaderboard\.tabKills'/);
  // Fetch/render messages + kills suffix go through i18n, not hard-coded copy.
  for (const key of ['leaderboard.loading', 'leaderboard.empty', 'leaderboard.unavailable', 'leaderboard.kills']) {
    assert.ok(game.includes(`'${key}'`), `game.js references ${key}`);
  }
  assert.ok(!game.includes('Loading the chronicles'), 'no hard-coded loading copy');
  assert.ok(!game.includes('No warriors recorded yet'), 'no hard-coded empty copy');
  assert.ok(!game.includes('Chronicles unavailable'), 'no hard-coded unavailable copy');
  // Gating unchanged: leaderboard still off unless FEATURES opens it.
  assert.match(game, /function openLeaderboard\(\) \{\s*if \(!FEATURES\.leaderboard\) return;/);
  // Reset progress: localized label+confirm, deletes every progress copy.
  assert.ok(game.includes("['btn-reset','menu.resetProgress']"), 'reset label localized');
  assert.ok(game.includes("'menu.resetConfirm'"), 'reset confirm localized');
  assert.ok(game.includes('[SAVE_KEY, SAVE_KEY_V1, SAVE_BACKUP_KEY, SAVE_PRESERVED_META_KEY]'), 'reset deletes import backup + preserved meta');
  assert.ok(game.includes("startsWith(SAVE_KEY+'-quarantine')"), 'reset deletes quarantine copy');
  assert.match(game, /btn-reset'\).*preventDefault/s, 'reset anchor does not jump');
});

test('lb/mp hidden dialogs are in focus-trap handling', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  // Both dialogs are registered for the trap and can take root focus.
  assert.match(game, /const HIDDEN_DIALOG_IDS = \['lb-modal', 'mp-modal'\];/);
  assert.match(html, /id="lb-modal"[^>]*tabindex="-1"/);
  assert.match(html, /id="mp-modal"[^>]*tabindex="-1"/);
  // Open takes focus + remembers opener; close restores it.
  assert.match(game, /function openHiddenDialog\(id\) \{[\s\S]*?_focusReturn\[id\] = document\.activeElement[\s\S]*?focusFirstIn\(el\);/);
  assert.match(game, /function closeHiddenDialog\(id, restore = true\) \{[\s\S]*?focusVisible\(back\)/);
  // Keydown trap prefers an open hidden dialog; Escape clicks its close button.
  assert.match(game, /function topDialogEl\(\)\{[\s\S]*?_dialogStack[\s\S]*?HIDDEN_DIALOG_IDS/);
  assert.match(game, /'lb-modal': 'lb-close', 'mp-modal': 'mp-btn-close'/);
  // Every lb/mp open/close site routes through the helpers (no raw toggling).
  assert.ok(game.includes("openHiddenDialog('lb-modal')"));
  assert.ok(game.includes("closeHiddenDialog('lb-modal')"));
  assert.ok((game.match(/openHiddenDialog\('mp-modal'\)/g) || []).length >= 2, 'btn-mp + invite-hash opens');
  assert.ok(game.includes("closeHiddenDialog('mp-modal')"), 'mp close restores focus');
  assert.ok(game.includes("closeHiddenDialog('mp-modal', false)"), 'match start skips restore');
  assert.ok(!/mpModal\.classList\.(add|remove)\('hidden'\)/.test(game), 'no raw mp-modal toggling');
  assert.ok(!/\$\('mp-modal'\)\.classList\.add\('hidden'\)/.test(game), 'no raw mp-modal hide');
  assert.ok(!/lbModal\.classList/.test(game), 'no raw lb-modal toggling');
  assert.ok(!/\$\('lb-modal'\)\.classList\.remove\('hidden'\)/.test(game), 'no raw lb-modal show');
});

test('settings/angel/group aria-labels localized; live regions atomic; credits parity', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const credits = fs.readFileSync(new URL('../credits.html', import.meta.url), 'utf8');
  // Every settings slider/toggle + angel icon + endless group routes its
  // aria-label through i18n (English fallback stays in index.html).
  const wiring = [
    ['endless-variants', 'menu.endlessVariants'],
    ['set-music', 'settings.musicVolume'], ['set-sfx', 'settings.soundVolume'],
    ['set-camera', 'settings.cameraSensitivity'],
  ];
  for (const [id, key] of wiring) {
    assert.ok(game.includes(`['${id}','${key}']`), `${id} -> ${key} wired`);
    assert.ok(html.includes(`id="${id}"`), `#${id} exists`);
    assert.ok(STRINGS.en[key] && STRINGS.yo[key], `${key} en+yo-draft`);
    assert.notEqual(STRINGS.yo[key], STRINGS.en[key], `${key} yo is a real draft`);
  }
  // Angel icon state is ready/used aware (§51), not a static ready label.
  assert.match(game, /function syncAngelIcon\(\)/);
  assert.ok(game.includes("tx('hud.angelUsed','Angel rescue used')"));
  assert.ok(game.includes("tx('hud.angelReady','Angel rescue ready')"));
  assert.ok(html.includes('id="angel-ico"'));
  // Toggle buttons take their name from the programmatically associated
  // visible <label> (P1-5), whose text applyLanguage localizes — no
  // duplicate aria-label to drift out of sync with the label.
  const toggles = [
    ['set-vib', 'settings.vibration'], ['set-narr', 'settings.narrator'],
    ['set-motion', 'a11y.reducedMotion'], ['set-shake', 'settings.cameraShake'],
    ['set-gyro', 'settings.gyroAim'], ['set-subs', 'a11y.subtitles'],
    ['set-contrast', 'a11y.highContrast'], ['set-flash', 'a11y.flashReduction'],
    ['set-captions', 'a11y.captions'],
  ];
  for (const [id, key] of toggles) {
    // No for= : it is invalid pointing at a <button> and never activated
    // it; aria-labelledby names the toggle, label click is wired in JS.
    assert.ok(html.includes(`<label id="${id}-label">`), `label for ${id}`);
    assert.ok(!html.includes(`<label for="${id}"`), `${id} label has no invalid for=`);
    assert.ok(html.includes(`<button class="tog" id="${id}" aria-labelledby="${id}-label" aria-pressed=`), `${id} labelledby`);
    assert.ok(!new RegExp(`id="${id}" aria-label=`).test(html), `${id} has no duplicate aria-label`);
    assert.ok(!game.includes(`['${id}','${key}']`), `${id} aria-label wiring removed`);
    assert.ok(game.includes(`'${id}-label'`), `${id} label text localized`);
    assert.ok(STRINGS.en[key] && STRINGS.yo[key], `${key} en+yo-draft`);
    assert.notEqual(STRINGS.yo[key], STRINGS.en[key], `${key} yo is a real draft`);
  }
  assert.equal(STRINGS.en['menu.endlessVariants'], 'Endless variants');
  // Group label needs a role or screen readers ignore it.
  assert.match(html, /id="endless-variants" role="group" aria-label="Endless variants"/);
  // Prompt/toast are read whole, not as garbled fragments (audit §2.4).
  assert.ok(!/id="prompt" aria-live/.test(html), "prompt not a live region: SR queue is the single channel");
  // §77 toast/caption visual-only; SR queues single channel, toast routes there once
  assert.match(html, /id="toast" aria-hidden="true"/);
  assert.match(html, /id="sound-caption" aria-hidden="true"/);
  assert.ok(!/id="(?:toast|sound-caption)" aria-live/.test(html), 'toast/caption not live regions');
  assert.match(game, /function routeToastToSr/);
  assert.match(game, /_srRecent/, 'cross-queue SR dedupe');
  // Credits page: same static-host security parity as index.html + focus.
  assert.match(credits, /<meta name="referrer" content="no-referrer">/);
  assert.match(credits, /frame-src 'none'/);
  assert.ok(!/<iframe/i.test(credits), 'frame-src none assumes no embeds');
  assert.match(credits, /a:focus-visible\{outline:3px/);
});

test('accessibility batch: text floor, contrast spots, menu focus, FPS badge, Yoruba draft label', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const growth2 = fs.readFileSync(new URL('../js/core/growth2.js', import.meta.url), 'utf8');
  // P1-2: 12px floor for read-to-act text; touch labels capped by button size.
  for (const rule of ['.srow label{font-size:12px', '#goal,.splabel{font-size:12px}',
    '.cinema-location,.cinema-ref,.cinema-skip{font-size:12px}',
    '#menu .mtag{font-size:clamp(12px', '.lvc em{font-size:12px}',
    '.fcard-ds,.fcard-ref{font-size:12px}', '.next-goal,.growth-summary{font-size:12px}',
    '.act span{font-size:10px', '#b-parry span,#b-lock span{font-size:10px}']) {
    assert.ok(css.includes(rule), `css floor missing ${rule}`);
  }
  // P1-3: skip hint readable, HUD pills over bright scenes, dimmed cards legible.
  assert.match(css, /\.cinema-skip\{color:#f3e2c0\}/);
  assert.match(css, /@keyframes cinema-blink\{0%,100%\{opacity:\.75\}50%\{opacity:1\}\}/);
  assert.match(css, /#wave\{[^}]*background:rgba\(15,8,2,\.78\)/);
  assert.match(css, /#goal\{top:42px;background:rgba\(15,8,2,\.78\)\}/);
  assert.match(css, /\.lvc\.locked span,\.lvc\.locked i\{opacity:\.8\}/);
  assert.ok(!game.includes("color:#6a5a40"), 'leaderboard muted text raised');
  // P1-6: last-input tracking; PLAY focused on menu show only for keyboard/gamepad.
  assert.match(game, /let _lastInputKind = '';/);
  assert.match(game, /addEventListener\('keydown', \(\) => \{ _lastInputKind = 'keyboard'; document\.body\.classList\.remove\('pad-nav'\); \}, true\);/);
  assert.match(game, /addEventListener\('pointerdown', \(e\) => \{ _lastInputKind = e\.pointerType/);
  assert.match(game, /_lastInputKind = 'gamepad';/);
  assert.match(game, /id === 'menu' && on && !was && \(_lastInputKind === 'keyboard' \|\| _lastInputKind === 'gamepad'\)/);
  assert.match(game, /const play = \$\('btn-play'\); if \(play\) play\.focus\(\{ preventScroll: true \}\);/);
  // P1-10: short-height menu — footer in flow, wider column, compact logo/buttons.
  assert.match(css, /@media \(max-height:760px\)\{#menu \.tfoot\{position:static\}\}/);
  assert.match(css, /@media \(max-height:520px\)\{[\s\S]*#menu \.mbox\{width:min\(620px,86vw\)/);
  assert.match(css, /@media \(max-height:520px\)\{[\s\S]*#menu #btn-play\{padding:10px 38px/);
  // FPS badge: numeric text + aria label, updated before the F9-HUD early return.
  assert.match(html, /id="fps-badge" role="img" aria-label="Performance: measuring frames per second"[^>]*>– FPS<\/div>/);
  assert.match(css, /#fps-badge\{top:60px;[^}]*font:800 12px/);
  const badgeAt = game.indexOf("badge.setAttribute('aria-label', fps > 0 ? 'Performance: ' + fps + ' frames per second'");
  const hudReturnAt = game.indexOf("if (!hud || hud.style.display === 'none') return;");
  assert.ok(badgeAt > 0 && hudReturnAt > badgeAt, 'badge updates even when F9 HUD hidden');
  assert.match(game, /const label = fps > 0 \? fps \+ ' FPS' : '– FPS';/);
  // Yoruba draft clarity on the toggle itself, the note, and both dictionaries.
  assert.ok(html.includes('<button data-lang="yo">YORÙBÁ (DRAFT)</button>'), 'toggle labelled draft');
  assert.match(html, /id="set-lang-note">Yorùbá \(draft\) covers key menus/);
  assert.match(STRINGS.en['settings.languageDraftNote'], /Yorùbá \(draft\)/);
  assert.match(STRINGS.yo['settings.languageDraftNote'], /Yorùbá \(DRAFT\)/);
  assert.ok(game.includes("i18n(lang,'settings.languageDraftNote')"), 'note wired to i18n draft string');
  assert.match(growth2, /reviewNote:'Yorùbá \(DRAFT\):/);
});

test('P1-5 leftovers: MP mode radios, leaderboard tabs, level-card state', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');

  // MP mode cards: radiogroup, exactly one checked + tabbable (coop default),
  // the rest aria-checked=false with roving tabindex=-1. Still hidden online.
  assert.match(html, /<div class="mp-mode-cards" role="radiogroup" aria-label="Multiplayer mode">/);
  const cards = [...html.matchAll(/<div class="mp-mode-card[^"]*" data-mode="([^"]+)" id="([^"]+)" role="radio" aria-checked="(true|false)" tabindex="(-?\d+)">/g)];
  assert.deepEqual(cards.map((m) => m[1]), ['coop', 'coop-endless', 'pvp'], 'all 3 mode cards are radios');
  assert.deepEqual(cards.map((m) => [m[3], m[4]]), [['true', '0'], ['false', '-1'], ['false', '-1']],
    'one checked/tabbable card, roving tabindex for the rest');
  assert.match(html, /id="btn-mp" class="gold mp-btn hidden"/, 'online stays hidden');
  // Keyboard: arrows/Home/End move+select, Space/Enter select; state synced.
  assert.match(game, /const modeCards = \[cardCoop, cardEndless, cardPvp\]\.filter\(Boolean\);/);
  assert.match(game, /c\.setAttribute\('aria-checked', String\(on\)\);/);
  assert.match(game, /c\.tabIndex = on \? 0 : -1;/);
  assert.match(game, /card\.onkeydown = \(e\) => \{[\s\S]*?'ArrowRight'[\s\S]*?'ArrowLeft'[\s\S]*?'Home'[\s\S]*?'End'[\s\S]*?pickMode\(modeCards\[j\]\.dataset\.mode, modeCards\[j\], true\)/);
  assert.match(game, /e\.key === ' ' \|\| e\.key === 'Enter'\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); pickMode\(card\.dataset\.mode, card\); \}/);
  assert.match(game, /card\.onclick = \(\) => pickMode\(card\.dataset\.mode, card\);/, 'click still selects');

  // Leaderboard: tablist/tab/tabpanel with aria-selected, aria-controls,
  // roving tabindex; panel labelled by the selected tab.
  assert.match(html, /<div id="lb-tabs" role="tablist" aria-labelledby="lb-title"/);
  assert.match(html, /<button class="lb-tab active" id="lb-tab-kills" data-tab="kills" role="tab" aria-selected="true" aria-controls="lb-list" tabindex="0"/);
  assert.match(html, /<button class="lb-tab" id="lb-tab-speed" data-tab="speed" role="tab" aria-selected="false" aria-controls="lb-list" tabindex="-1"/);
  assert.match(html, /<div id="lb-list" role="tabpanel" aria-labelledby="lb-tab-kills" tabindex="0"/);
  assert.match(game, /const selectLbTab = \(tab, focus = false\) => \{/);
  assert.match(game, /t\.setAttribute\('aria-selected', String\(on\)\);/);
  assert.match(game, /t\.tabIndex = on \? 0 : -1;/);
  assert.match(game, /panel\.setAttribute\('aria-labelledby', tab\.id\);/);
  assert.match(game, /tab\.onkeydown = \(e\) => \{[\s\S]*?'ArrowRight'[\s\S]*?'Home'[\s\S]*?'End'[\s\S]*?selectLbTab\(lbTabs\[j\], true\)/);
  assert.match(game, /tab\.onclick = \(\) => selectLbTab\(tab\);/, 'click still selects');
  assert.match(html, /id="btn-leaderboard" class="gold hidden"/, 'leaderboard stays hidden');

  // Level cards: done/locked/selected announced in the accessible name, not
  // just the ::after check / dimming / ring; synced at build + renderTitle.
  assert.match(game, /function levelCardState\(b\) \{/);
  assert.match(game, /done \? ', completed' : ''/);
  assert.match(game, /locked — finish Level \$\{NUM\(prev\.run\)\} first/);
  assert.match(game, /sel \? ', selected' : ''/);
  assert.match(game, /if \(sel\) b\.setAttribute\('aria-current', 'true'\); else b\.removeAttribute\('aria-current'\);/);
  assert.match(game, /document\.querySelectorAll\('\.lvc:not\(\.soon\)'\)\.forEach\(levelCardState\);/);
  assert.ok((game.match(/levelCardState\(b\);/g) || []).length >= 1, 'build-time card state');
  // Strict locking untouched.
  assert.match(game, /if \(!BOT && !isOpen\(l\)\) return;.*strict locking/);

  // CSS: selected state + focus keyed to ARIA, toggle labels clickable.
  assert.ok(css.includes('.mp-mode-card[aria-checked="true"]{'), 'checked card styled');
  assert.ok(css.includes('.lb-tab[aria-selected="true"]'), 'selected tab in forced-colors');
  assert.ok(css.includes('.srow label{cursor:pointer}'), 'toggle labels look clickable');
});

test('level-card state words localized EN/Yoruba-draft; strict locking intact', async () => {
  const keys = ['level.card', 'level.completed', 'level.locked', 'level.lockedFinishFirst',
    'level.selected', 'level.finishLevel', 'level.lockedTitle', 'level.lockedText', 'level.back'];
  for (const key of keys) {
    assert.ok(STRINGS.en[key], `en ${key}`);
    assert.ok(STRINGS.yo[key], `yo ${key} (draft)`);
    assert.deepEqual(placeholders(STRINGS.yo[key]), placeholders(STRINGS.en[key]), key);
    assert.notEqual(STRINGS.yo[key], STRINGS.en[key], `${key} yo is a real draft, not English`);
  }
  // English copy is byte-identical to the previously hard-coded strings.
  assert.equal(STRINGS.en['level.card'], 'Level {level}: {name}, {place}');
  assert.equal(STRINGS.en['level.completed'], 'completed');
  assert.equal(STRINGS.en['level.locked'], 'locked');
  assert.equal(STRINGS.en['level.lockedFinishFirst'], 'locked — finish Level {level} first');
  assert.equal(STRINGS.en['level.selected'], 'selected');
  assert.equal(STRINGS.en['level.finishLevel'], 'Finish Level {level}');
  assert.equal(STRINGS.en['level.lockedTitle'], 'LEVEL {level} · LOCKED');
  assert.equal(STRINGS.en['level.lockedText'], 'Level {level} unlocks when you finish {name} (Level {prev}).');
  assert.equal(STRINGS.en['level.back'], 'BACK');
  // Composed accessible name matches the old format exactly in English,
  // and carries the draft state words (name/place stay proper nouns) in Yoruba.
  const compose = (lang) => [
    translate(lang, 'level.card', { level: 3, name: 'Abram', place: 'Hobah' }),
    translate(lang, 'level.completed'),
    translate(lang, 'level.lockedFinishFirst', { level: 2 }),
    translate(lang, 'level.selected'),
  ].join(', ');
  assert.equal(compose('en'), 'Level 3: Abram, Hobah, completed, locked — finish Level 2 first, selected');
  assert.match(compose('yo'), /^Ìpele 3: Abram, Hobah, /);
  assert.match(compose('yo'), /Ìpele 2/);
  assert.equal(translate('en', 'level.finishLevel', { level: 2 }), 'Finish Level 2');
  assert.match(translate('yo', 'level.finishLevel', { level: 2 }), /Ìpele 2/);
  assert.equal(
    translate('en', 'level.lockedText', { level: 3, name: '<b>Samson</b>', prev: 2 }),
    'Level 3 unlocks when you finish <b>Samson</b> (Level 2).',
  );

  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // levelCardState routes aria-label + visible lock line through i18n,
  // with the old English as the pre-load / load-failure fallback.
  for (const key of keys) assert.ok(game.includes(`'${key}'`), `game.js references ${key}`);
  assert.match(game, /t\('level\.card', \{ level: NUM\(l\), name: o\.name, place: o\.place \}\)/);
  assert.match(game, /locked && \(prev \? t\('level\.lockedFinishFirst', \{ level: NUM\(prev\.run\) \}\) : t\('level\.locked'\)\)/);
  assert.match(game, /em\.textContent = '🔒 ' \+ \(I18N \? t\('level\.finishLevel', \{ level: NUM\(prev\.run\) \}\) : `Finish Level \$\{NUM\(prev\.run\)\}`\)/);
  assert.match(game, /if \(!I18N\) ensureI18n\(\);\s*\n\s*const lang = SETTINGS\.lang \|\| 'en', t = \(k, p\) => i18n\(lang, k, p\);/);
  // Language switch re-renders card states (aria-labels + lock lines).
  assert.match(game, /function applyLanguage\(\)\{[\s\S]*?document\.querySelectorAll\('\.lvc:not\(\.soon\)'\)\.forEach\(levelCardState\);[\s\S]*?renderTitle\(\);/); // §40: hint re-renders too
  // Locked dialog waits for the dictionary, then localizes title/text/back;
  // strict locking unchanged (locked card only explains, never switches).
  assert.match(game, /if \(!isOpen\(l\)\) \{\s*\n\s*\/\/ Strict locking: a locked card only explains the requirement\.\s*\n\s*const flow = G\.flowId \|\| 0; await ensureI18n\(\);/); // §78 stale-surface guard
  assert.match(game, /i18n\(lang, 'level\.lockedTitle', \{ level: NUM\(l\) \}\)/);
  assert.match(game, /i18n\(lang, 'level\.lockedText', \{ level: NUM\(l\), name: `<b>\$\{prev\.name\}<\/b>`, prev: NUM\(prev\.run\) \}\)/);
  assert.match(game, /btn: i18n\(lang, 'level\.back'\)/);
  assert.match(game, /if \(\(G\.flowId \|\| 0\) === flow\) \{ show\('title'\); b\.focus\(\{preventScroll:true\}\); \} return;\s*\n\s*\}\s*\n\s*switchLevel\(l\);/); // §78 title re-shown only if no run started
});

test('beta partly-shipped close-out: HUD size, gamepad remap/invert/left-stick, touch-action, narrator gate', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(new URL('../audio/narration/manifest.json', import.meta.url), 'utf8'));

  // New settings copy exists in English + Yoruba draft, placeholders match.
  for (const key of ['settings.hudScale', 'settings.invertY', 'settings.leftStickCamera',
    'settings.gamepadControls', 'settings.padRemapNote', 'settings.padRemapPress', 'settings.resetPad']) {
    assert.ok(STRINGS.en[key] && STRINGS.yo[key], `${key} en+yo-draft`);
    assert.notEqual(STRINGS.yo[key], STRINGS.en[key], `${key} yo is a real draft`);
  }
  assert.match(STRINGS.en['settings.padRemapPress'], /\{action\}/);
  assert.match(STRINGS.yo['settings.padRemapPress'], /\{action\}/);

  // HUD size: slider 80-150%, persisted via SETTINGS, drives --hud-scale,
  // and wave/goal/badges/FPS (plus purse/combo/relics) follow the variable.
  assert.match(html, /id="set-hudscale" aria-label="HUD size" min="80" max="150" step="5"/);
  assert.ok(game.includes("setI('set-hudscale-label','settings.hudScale')"), 'hud label localized');
  assert.ok(game.includes("['set-hudscale','settings.hudScale']"), 'hud aria-label localized');
  assert.match(game, /SETTINGS\.hudScale=e\.target\.value\/100;saveSettings\(\);applyAccessibilitySettings\(\)/);
  assert.match(game, /setProperty\('--hud-scale',String\(SETTINGS\.hudScale\|\|1\)\)/);
  for (const sel of ['#wave{font-size:calc(12px*var(--hud-scale))',
    '#goal{top:calc(10px + 32px*var(--hud-scale));font-size:calc(12px*var(--hud-scale))',
    '.hp-badge,.boss-badge{font-size:calc(12px*var(--hud-scale))}',
    '#fps-badge{font-size:calc(12px*var(--hud-scale))',
    '#fps-hud{font-size:calc(12px*var(--hud-scale))!important}',
    '#purse{font-size:calc(14px*var(--hud-scale))',
    '#combo b{font-size:calc(clamp(26px,4.4vw,44px)*var(--hud-scale))}']) {
    assert.ok(css.includes(sel), `hud-scale css missing ${sel}`);
  }

  // Gamepad: remap grid + capture (0-11, swap), aliases only when unassigned,
  // invert-Y on camera pitch offset, left-stick camera swaps move/look.
  assert.match(html, /id="pad-remap-grid"/);
  assert.match(html, /id="set-inverty"/);
  assert.match(html, /id="set-leftstick"/);
  assert.ok(game.includes("setI('set-inverty-label','settings.invertY')"), 'invertY label localized');
  assert.ok(game.includes("setI('set-leftstick-label','settings.leftStickCamera')"), 'leftStick label localized');
  assert.match(game, /let padRemapListening = null;/);
  assert.match(game, /if \(padRemapListening\) \{[\s\S]*?for \(let idx = 0; idx <= 11; idx\+\+\)/);
  assert.match(game, /SETTINGS\.padRemap\[other\] = SETTINGS\.padRemap\[action\];/);
  assert.match(game, /const padAct = \(action, alias\) => pressed\[padMap\[action\]\] \|\| \(alias !== undefined && !assigned\.has\(alias\) && pressed\[alias\]\)/);
  assert.match(game, /padAct\('sling', 7\)/);
  assert.match(game, /padAct\('dodge', 10\)/);
  assert.match(game, /padAct\('lock', 11\)/);
  assert.match(game, /padAct\('pause', 8\)/);
  assert.match(game, /const swapSticks = !!SETTINGS\.leftStickCamera;/);
  assert.match(game, /CAM\.pitchOff = Math\.max\(-0\.35, Math\.min\(0\.45, \(CAM\.pitchOff \|\| 0\) \+ \(SETTINGS\.invertY \? -ry : ry\)/);
  assert.match(game, /const wantPitch = Math\.max\(0\.02, Math\.min\(0\.95, basePitch \+ \(CAM\.pitchOff \|\| 0\)\)\);/);
  // Menu confirm/back/Start stay fixed whatever the remap says.
  assert.match(game, /if \(uiPressed\[0\]\) \{\s*\n\s*audioInit\(\);/);
  assert.match(game, /if \(uiPressed\[8\] \|\| uiPressed\[9\]\) \{ if \(\(G\.paused && root\.id === 'paused'\)/);

  // Touch-action: fields exempt, scrollable settings/screens pan, canvas
  // and touch controls stay gesture-free.
  assert.ok(css.includes('input,textarea,select,[contenteditable]{touch-action:auto;user-select:text;-webkit-user-select:text}'), 'fields exempt');
  assert.ok(css.includes('.screen *:not(input):not(textarea):not(select):not([contenteditable]){touch-action:pan-y}'), 'settings descendants pan-y');
  assert.ok(css.includes('.screen,.setbox,.cardbox,.lo-box,.fgrid,.mp-box,.mp-rooms-list,#lb-modal>div{touch-action:auto;overscroll-behavior:contain}'), 'scroll containers auto');
  assert.ok(css.includes('canvas#c,#touch,#touch button,#stick-zone{touch-action:none}'), 'canvas/touch pinned none');

  // Narrator: no recordings ship (manifest empty), toggle disabled N/A with
  // honest localized note, one-flag re-enable, stored preference preserved.
  assert.deepEqual(manifest.files, [], 'no narration recordings ship yet');
  assert.match(game, /const NARRATOR_RECORDINGS_AVAILABLE = false;/);
  assert.match(game, /narrBtn\.disabled = !NARRATOR_RECORDINGS_AVAILABLE;/);
  assert.match(game, /if \(!NARRATOR_RECORDINGS_AVAILABLE \|\| !SETTINGS\.narr \|\| BOT\) return;/);
  assert.match(html, /id="set-narr"[^>]*disabled>N\/A<\/button>/);
  assert.match(STRINGS.en['settings.narratorNote'], /unavailable for now: no recordings ship yet/);
  assert.match(STRINGS.en['settings.narratorNote'], /return when real recordings are added/);
  assert.ok(game.includes("setI('set-nnote','settings.narratorNote')"), 'narrator note localized');
});

test('controls batch: movement/camera names, touch opacity, hold/toggle, gyro copy + wiring', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  for (const key of ['action.forward', 'action.back', 'action.left', 'action.right',
    'action.cameraLeft', 'action.cameraRight', 'settings.touchOpacity', 'settings.pushMode',
    'settings.sprintMode', 'settings.hold', 'settings.toggle', 'settings.holdToggleNote',
    'settings.gyroSensitivity', 'settings.gyroCalibrate', 'settings.gyroDenied', 'settings.gyroCalibrated']) {
    assert.ok(STRINGS.en[key] && STRINGS.yo[key], `${key} en+yo-draft`);
    assert.notEqual(STRINGS.yo[key], STRINGS.en[key], `${key} yo is a real draft`);
  }
  // Remap grid labels route through the localized action names.
  for (const a of ['forward', 'back', 'left', 'right', 'cameraLeft', 'cameraRight'])
    assert.ok(game.includes(`${a}:'action.${a}'`), `remap label ${a}`);
  // Settings rows exist, are labelled, and localize via applyLanguage.
  for (const id of ['set-touch-opacity', 'set-push-mode', 'set-sprint-mode', 'set-gyrosens', 'set-gyro-cal'])
    assert.match(html, new RegExp(`id="${id}"`), id);
  assert.ok(game.includes("setI('set-touch-opacity-label','settings.touchOpacity')"));
  assert.ok(game.includes("setI('set-push-mode-label','settings.pushMode')"));
  assert.ok(game.includes("setI('set-sprint-mode-label','settings.sprintMode')"));
  assert.ok(game.includes("setI('set-gyrosens-label','settings.gyroSensitivity')"));
  assert.ok(game.includes("['set-touch-opacity','settings.touchOpacity']"), 'opacity aria localized');
  // Opacity touches only the touch layer (buttons + stick), not the HUD.
  assert.ok(css.includes('.act{opacity:var(--touch-opacity);transition:transform .1s,opacity .2s,border-color .15s}')); // no width/height transition: large layout resizes instantly
  assert.ok(css.includes('opacity:calc(.75*var(--touch-opacity))'));
  assert.ok(!/#hud\{[^}]*--touch-opacity/.test(css), 'HUD unaffected by touch opacity');
  // Gyro: single named listener, removed on off, honest N/A, calibrate+sens.
  assert.equal((game.match(/addEventListener\('deviceorientation'/g) || []).length, 1, 'one gyro listener site');
  assert.match(game, /removeEventListener\('deviceorientation', onDeviceOrientation, true\)/);
  assert.match(game, /GYRO\.permission = 'na'/);
  assert.match(game, /function calibrateGyro\(\)/);
  assert.match(game, /SETTINGS\.gyroSens \?\? 1/);
});

test('audit §40: summary focusable, generated hints, stable beta id, review sheet complete', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  // Settings <details> summaries reachable by Tab/gamepad; Settings and
  // Upgrade open at the top, not on DONE/NEXT WAVE.
  assert.match(game, /querySelectorAll\('button, a\[href\], input, select, textarea, summary,/);
  assert.match(game, /root\.id === 'settings' \|\| root\.id === 'upgrade'/);
  // Level hints generated from state; no hard-coded Level-1 fallthrough.
  assert.match(game, /title\.hintTouch/); assert.match(game, /title\.hintKeysNonCombat/);
  assert.ok(!game.includes('In the escape: <b>SPRINT</b>'), 'old hard-coded hint gone');
  for (const k of ['title.hintTouch','title.hintKeys','title.hintTouchNonCombat','title.hintKeysNonCombat','settings.shareReport']) {
    assert.ok(STRINGS.en[k] && STRINGS.yo[k], k);
    assert.deepEqual(placeholders(STRINGS.yo[k]), placeholders(STRINGS.en[k]), k);
  }
  // Beta report ID stable + draft persisted + share path.
  assert.match(game, /function betaReportId\(forceNew=false\)/);
  assert.match(game, /elah-beta-draft/);
  assert.match(game, /navigator\.share/);
  // One-hand short-height scaling present.
  assert.match(css, /@media \(max-height:430px\)/);
  // Review sheet covers every dictionary key (generated, §40).
  const sheet = fs.readFileSync(new URL('../docs/YORUBA-REVIEW.md', import.meta.url), 'utf8');
  for (const k of Object.keys(STRINGS.en)) assert.ok(sheet.includes('`' + k + '`'), `review sheet missing ${k}`);
  assert.match(sheet, /shipped as labelled draft/);
});

test('§41 instruction i18n + hold/auto-lock + setup + text scale + one-hand+large', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const groups = ['prompt.', 'toast.', 'liveops.', 'feats.', 'feat.', 'upgrade.'];
  for (const g of groups) assert.ok(Object.keys(STRINGS.en).some(k => k.startsWith(g)), g);
  assert.equal(Object.keys(STRINGS.en).length, 801); // §93 +save/settings read-failed boot notices
  assert.deepEqual(Object.keys(STRINGS.yo).sort(), Object.keys(STRINGS.en).sort());
  for (const k of ['settings.play','settings.controls','settings.graphicsSound','settings.setupBanner','settings.textScale','settings.holdAttack','settings.autoLock','settings.touchOneRightLarge','settings.touchOneLeftLarge','liveops.title','feats.title','upgrade.title','toast.lockOff','prompt.slingForeheadNow']) {
    assert.ok(STRINGS.en[k] && STRINGS.yo[k] && STRINGS.yo[k] !== STRINGS.en[k], k);
    assert.deepEqual(placeholders(STRINGS.yo[k]), placeholders(STRINGS.en[k]), k);
  }
  // EN byte-identical spot checks on migrated surfaces.
  assert.equal(STRINGS.en['feats.title'], 'SCROLL OF MIGHTY ACTS');
  assert.equal(STRINGS.en['upgrade.nextWave'], 'NEXT WAVE');
  assert.equal(STRINGS.en['toast.lockOff'], 'LOCK-ON DISENGAGED');
  assert.ok(html.includes('SCROLL OF MIGHTY ACTS'));
  // Hold-to-attack: direct held-state at attack decision points, fresh
  // press only, no queued repeat presses.
  assert.match(game, /const takeAttack =/);
  assert.match(game, /_holdAttackArmed = holdAttackValid\(\)/);
  assert.ok(!game.includes("press('attack'); _holdAttackNext"), 'no buffered hold repeats');
  assert.ok((game.match(/takeAttack\(0\./g) || []).length >= 4);
  // Auto-lock validity: delayed/fleeing/gone excluded, aria-pressed synced.
  assert.match(game, /const isTargetable =/);
  assert.match(game, /const isLockable =/); assert.match(game, /e\.state !== 'flee' && !e\.fleeing/);
  assert.match(game, /bLock\.setAttribute\('aria-pressed'/);
  assert.ok(html.includes('id="b-lock" aria-label="Lock on target" aria-pressed="false"'));
  // Settings order: Save Backup, Play, Accessibility, Controls,
  // Graphics & Sound; erase-all last (not beside Export/Import).
  const order = ['set-save-label','play-title','a11y-title','controls-title','graphics-title','set-erase-all','set-done'].map(id => html.indexOf(`id="${id}"`));
  assert.ok(order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), `settings order ${order}`);
  assert.ok(html.includes('id="setup-banner" role="status" hidden'));
  assert.match(game, /querySelector\('#set-lang button\.on'\)/);
  // Text scaling variable + combined subtitle scaling.
  assert.match(game, /--text-scale/);
  assert.match(css, /body\.subs-large #toast\{font-size:calc\(14px\*var\(--text-scale\)\*1\.18\)\}/);
  assert.match(css, /\.lvc span\{font-size:calc/);
  // One-hand+large wiring.
  for (const tl of ['one-right-large','one-left-large']) assert.ok(html.includes(`data-tl="${tl}"`), tl);
  assert.match(game, /touch-one-large/);
  assert.match(css, /#touch\.touch-one\.touch-one-large #b-lock/);
  // Cross-tab settings apply touch layout + clear held/lock state.
  assert.match(game, /applyCrossTabSettingsSideEffects\(prev\)/);
  assert.match(game, /safe\(\(\) => applyTouchLayout\(\)\);/);
});

test('§42 audit fixes: interact, gamepad controls, hold disarm, HUD/endless', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const input = fs.readFileSync(new URL('../js/core/input.js', import.meta.url), 'utf8');
  assert.match(input, /'execute', 'interact'/);
  assert.match(game, /focusedControl\.matches\('input\[type="range"\],select'\)/);
  assert.match(game, /'confirm-dialog': 'confirm-cancel'/);
  assert.match(game, /settingsSetup\) \? null : 'set-done'/);
  assert.match(game, /lang\.scrollIntoView\(\{ block: 'center' \}\)/);
  assert.match(game, /holdAttackValid = \(\) =>[\s\S]*?anyDialogOpen\(\)/, 'hold-attack disarms behind any dialog');
  assert.match(game, /if\(G\.paused\)\{_holdAttackWas=false;_holdAttackArmed=false;/);
  assert.match(game, /if\(!SETTINGS\.autoLock&&typeof setLockedTarget==='function'\)setLockedTarget\(null\)/);
  assert.ok(html.includes('id="sp-bar" role="progressbar"'));
  assert.match(game, /Math\.round\(G\.spirit\) \+ '\|' \+ \(escStamina===null\?'':Math\.round\(escStamina\)\) \+ '\|' \+ badgeState/); // §86 stamina in HUD cache key
  assert.match(game, /G\.phase='cine';G\.spirit=0;G\.angelUsed=false/);
  assert.match(game, /P\.hp=STATS\(\)\.maxHp;P\.state='idle';P\.bound=false/);
  assert.match(game, /if\(!SAVE\.growth\)SAVE=normalizeSave\(SAVE\);saveProgress\(\);const score=endlessScore/);
  assert.match(game, /G\.resumed=true; G\.matchToken=''/); // retry keeps cumulative time/kills, never submits as a full clear
  assert.match(game, /a\.m\.position\.copy\(from\); a\.m\.lookAt/);
  assert.ok(!game.includes('a.pos.copy(from)') && !game.includes('s.pos.copy(from)'));
  assert.match(game, /SETTINGS\.flashReduction \? '0' : reducedMotion\(\) \? '0\.35' : '1'/);
});

test('§43 audit fixes: one-hand zone tap/hold, beta draft, FPS/AQE, remap focus', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(game, /attackZone: false/);
  assert.match(game, /if \(isOneHandLayout\(\)\) IN\.attackZone = true/);
  assert.match(game, /const tap = click && isOneHandLayout\(\) && !sMoved/);
  assert.match(game, /e\.repeat && \(e\.key === 'Enter' \|\| e\.key === ' '\)/);
  assert.match(game, /const rawDt = clock\.getDelta\(\); let rdt = Math\.min\(rawDt, 0\.05\)/);
  assert.match(game, /ADAPT && !G\.paused && !document\.hidden/);
  assert.ok(!html.includes('id="beta-diagnostics" aria-live'));
  assert.match(game, /for\(const id of \['beta-category','beta-severity','beta-frequency'\]\)/);
  assert.match(game, /const refresh=\(\)=>\{save\(\);renderDiagnostics\(\);\}/);
  assert.ok(html.includes('id="set-gyro-cal-label">Calibrate Gyro</label>'));
  assert.ok(!html.includes('id="set-gyro-cal" aria-labelledby'));
  assert.match(game, /function renderRemap\(focusAction\)/);
  assert.match(game, /function renderPadRemap\(focusAction\)/);
});

test('boss/Samson/escape/growth i18n batch: EN byte-identical, YO draft, names/story stay EN', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const levels = fs.readFileSync(new URL('../js/data/levels.js', import.meta.url), 'utf8');
  const { BOSS_PATTERNS, GROWTH_CHAPTERS } = await import('../js/core/growth.js');
  // Boss patterns: dictionary EN is exactly the growth.js data it replaced.
  for (const pattern of BOSS_PATTERNS) {
    assert.equal(STRINGS.en[`boss.pattern.${pattern.id}.name`], pattern.name, pattern.id);
    assert.equal(STRINGS.en[`boss.pattern.${pattern.id}.tell`], pattern.tell, pattern.id);
    assert.notEqual(STRINGS.yo[`boss.pattern.${pattern.id}.name`], pattern.name, `yo draft ${pattern.id}`);
    assert.notEqual(STRINGS.yo[`boss.pattern.${pattern.id}.tell`], pattern.tell, `yo draft tell ${pattern.id}`);
  }
  assert.ok(game.includes('`${patternName(pattern)}: ${patternTell(pattern)}`'), 'pattern toast composed');
  assert.equal(translate('en', 'endless.championOfWave', { wave: 10 }), 'Champion of Wave 10');
  assert.equal(STRINGS.en['toast.championFalls'], 'The champion falls — his host routs!');
  assert.equal(STRINGS.en['toast.championFallen'], '⚡ THE CHAMPION HAS FALLEN!');
  // Growth chapters: objective/hazard EN byte-identical to chapter data;
  // place/verse/ref/bossName are never routed through the dictionary.
  let hazards = 0;
  for (const ch of GROWTH_CHAPTERS) {
    assert.equal(STRINGS.en[`growth.${ch.key}.objective`], ch.objective, ch.key);
    assert.notEqual(STRINGS.yo[`growth.${ch.key}.objective`], ch.objective, `yo objective ${ch.key}`);
    if (ch.hazard) {
      hazards++;
      assert.equal(STRINGS.en[`growth.${ch.key}.hazard`], ch.hazard, ch.key);
      assert.notEqual(STRINGS.yo[`growth.${ch.key}.hazard`], ch.hazard, `yo hazard ${ch.key}`);
    } else {
      assert.equal(STRINGS.en[`growth.${ch.key}.hazard`], undefined, `no invented hazard ${ch.key}`);
    }
  }
  assert.equal(hazards, 12, 'Book III hazards only');
  assert.equal(translate('en', 'growth.cardWho', { book: 'III', level: 34, name: 'STEPHEN' }),
    'BOOK III · LEVEL 34 · STEPHEN');
  assert.match(translate('yo', 'growth.cardWho', { book: 'III', level: 34, name: 'STEPHEN' }), /STEPHEN/);
  assert.equal(translate('en', 'growth.championPattern', { pattern: 'Guard Caller', tell: 'Calls fresh guards when pressed.' }),
    'Champion pattern: Guard Caller — Calls fresh guards when pressed.');
  assert.equal(STRINGS.en['growth.beginBtn'], 'BEGIN');
  assert.equal(translate('en', 'growth.stephenWitnessToast', { seconds: 50 }),
    '<b>STEPHEN · WITNESS 50s</b><br>Stand in the prayer ring; dodge, parry, pray — do not strike back.');
  assert.match(STRINGS.yo['growth.stephenWitnessToast'], /STEPHEN/);
  assert.equal(STRINGS.en['toast.prayerGathering'], 'Prayer is gathering — endure a little longer.');
  assert.equal(STRINGS.en['toast.prayerRestored'], 'Prayer: composure restored, arrows turned aside.');
  for (const k of ['growth.cardWho', 'growth.hazardLine', 'growth.championPattern', 'growth.tipsCombat',
    'growth.tipsNonCombat', 'growth.beginBtn', 'growth.stephenWitnessToast']) {
    assert.ok(game.includes(`tx('${k}'`), `${k} wired via tx`);
    assert.notEqual(STRINGS.yo[k], STRINGS.en[k], `${k} yo is a real draft`);
  }
  assert.ok(game.includes('text:growthObjective(ch)'), 'victory card objective localized');
  assert.ok(game.includes("pattern:patternName(pattern)"), 'face-boss objective uses localized pattern name');
  // Samson counsel/finale: instruction copy localized, story/verse EN,
  // finale honours remapped push key, touch label and push mode.
  assert.equal(translate('en', 'samson.counselWho', { name: 'MOSES' }), 'MOSES · YOUR ADVISOR');
  assert.match(translate('yo', 'samson.counselWho', { name: 'MOSES' }), /^MOSES · /);
  assert.equal(STRINGS.en['samson.readyBtn'], 'I AM READY');
  assert.equal(STRINGS.en['samson.takeHoldBtn'], 'TAKE HOLD');
  assert.equal(translate('en', 'samson.finaleTipsHold', { push: 'R' }),
    '<b>Moses:</b> Stand between the two middle pillars and <b>hold R</b>. Guards will tear you away: let go, fight, then push again. <b>SPIRIT</b> while pushing gives a mighty heave.');
  assert.equal(translate('en', 'samson.finaleTipsHold', { push: 'PUSH' }),
    '<b>Moses:</b> Stand between the two middle pillars and <b>hold PUSH</b>. Guards will tear you away: let go, fight, then push again. <b>SPIRIT</b> while pushing gives a mighty heave.');
  assert.match(translate('en', 'samson.finaleTipsToggle', { push: 'R' }), /press R to start pushing; press again to stop/);
  assert.ok(game.includes("SETTINGS.remap.push||'KeyR'"), 'finale/prompt read remapped push key');
  assert.ok(game.includes("tx('hud.push','PUSH')"), 'finale touch label localized');
  assert.ok(game.includes("SETTINGS.pushMode==='toggle'"), 'push mode honoured');
  for (const k of ['prompt.betweenPillarsToggle', 'prompt.betweenPillarsKeyToggle']) {
    assert.ok(game.includes(`'${k}'`), `${k} wired`);
    assert.notEqual(STRINGS.yo[k], STRINGS.en[k], `${k} yo draft`);
  }
  assert.equal(STRINGS.en['toast.samsonRage'], 'SAMSON RAGE — NEAR DEATH FURY!');
  assert.equal(STRINGS.en['toast.pillarsCrack'], 'The pillars crack! The house trembles…');
  // Action aria follows loadout; applyLanguage cannot stomp it back.
  for (const [k, en] of [['action.jawbone', 'Jawbone attack'], ['action.spirit', 'Spirit power'],
    ['action.sword', 'Sword attack'], ['action.bow', 'Bow'], ['action.tentpeg', 'Tent peg strike'],
    ['action.milk', 'Milk of sleep']]) {
    assert.equal(STRINGS.en[k], en, k);
    assert.notEqual(STRINGS.yo[k], en, `${k} yo draft`);
    assert.ok(game.includes(`'${k}'`), `${k} wired`);
  }
  assert.match(game, /\(LEVEL === 2 \|\| dagonSamson\(\)\) \? 'action\.jawbone'/); // §78 Dagon Samson
  assert.match(game, /\(LEVEL === 2 \|\| LEVEL === 12 \|\| LEVEL === 9 \|\| LEVEL === 34 \|\| dagonSamson\(\)\) \? 'action\.spirit'/); // §68 Jonah Spirit, no zero-damage bow
  assert.ok(!game.includes("'Jawbone attack' : 'Staff attack'"), 'hard-coded aria retired');
  assert.ok(game.includes('const labelKey=actionLabelKey(action);'), 'remap grids use loadout label');
  // Spirit status: ready/percent + progressbar label (EN 'Spirit', and
  // 'Stamina' in escape — never the visible caps label as aria).
  assert.equal(STRINGS.en['hud.spiritReady'], 'SPIRIT READY');
  assert.equal(translate('en', 'hud.spiritPercent', { percent: 42 }), 'SPIRIT 42%');
  assert.equal(STRINGS.en['hud.spiritBar'], 'Spirit');
  assert.equal(STRINGS.en['hud.staminaBar'], 'Stamina');
  assert.ok(game.includes("_pb('sp-bar', escStamina, tx('hud.staminaBar','Stamina'))")); // §86 escape value is stamina, not Spirit
  assert.ok(game.includes("['sp-bar',escUI?'hud.staminaBar':'hud.spiritBar']"));
  // Escape: tips honour remap + sprint mode; story text/verse/place EN.
  assert.equal(STRINGS.en['escape.tipsTouchHold'],
    '<b>SPRINT</b> (hold) while stamina lasts · <b>ROLL</b> through their hands · <b>HIDE</b> beside a rock and they lose you · Getting caught costs health');
  assert.ok(levels.includes(STRINGS.en['escape.tipsTouchHold']), 'touch hold tips byte-identical to levels data');
  assert.equal(translate('en', 'escape.tipsKeysHold', { attack: 'J', dodge: 'Space', sling: 'K' }),
    '<b>Shift / J</b> (hold) sprint · <b>Space</b> roll · <b>K / C</b> hide beside a rock · Getting caught costs health');
  assert.ok(levels.includes('<b>Shift / J</b> (hold) sprint · <b>Space</b> roll · <b>K / C</b> hide beside a rock'),
    'keys hold tips byte-identical at default remap');
  assert.match(translate('en', 'escape.tipsKeysToggle', { attack: 'J', dodge: 'Space', sling: 'K' }),
    /tap while moving; tap again, stop, hide or tire/);
  assert.match(translate('en', 'escape.tipsTouchToggle'), /tap while moving/);
  assert.ok(game.includes("SETTINGS.sprintMode==='toggle'"), 'sprint mode honoured in escape tips');
  assert.ok(game.includes('keyLabel(rm.attack)') && game.includes('keyLabel(rm.dodge)') && game.includes('keyLabel(rm.sling)'),
    'escape tips read remapped keys');
  assert.equal(STRINGS.en['escape.toAdullam'], 'ESCAPE TO ADULLAM');
  assert.match(STRINGS.yo['escape.toAdullam'], /ADULLAM$/, 'place name stays English');
  assert.equal(STRINGS.en['escape.runBtn'], 'RUN');
  assert.equal(STRINGS.en['toast.escapeRun'], '<b>RUN!</b> Saul’s soldiers are behind you. Reach the cave of Adullam.');
  assert.equal(STRINGS.en['toast.escapeCaught'], 'They have you! <b>Roll</b> out of their hands, or <b>hide</b> beside a rock.');
  assert.ok(game.includes('text: E.text, verse: E.verse, ref: E.ref'), 'escape story/verse stay English');
  assert.equal(LOCALE_META.yo.draft, true, 'all new Yoruba stays DRAFT');
});

test('§55 audit: language/save/settings/liveops/HUD/pad/beta client guards', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Language rerender preserves boot/WebGL recovery buttons in #ltext and
  // rerenders dynamic pause recap + menu copy (recursion-guarded).
  assert.match(game, /lt&&!lt\.querySelector\('button'\)\)setI\('ltext','menu\.loading'\)/);
  assert.match(game, /_applyLangDynamic/);
  assert.match(game, /if\(G\.paused\)renderPauseRecap\(\);/);
  assert.match(game, /safe\(\(\)=>renderMenu\(\)\);/);
  // Corrupt/future v1: quarantined, future read-only, v1 deleted only
  // after a verified v2 readback.
  assert.match(game, /summary\.kind === 'future'[\s\S]*?quarantineSave\(rawV1\);[\s\S]*?SAVE_READ_ONLY = true; SAVE_BOOT_NOTICE = true; SAVE_V1_BLOCKED = true;/);
  assert.match(game, /if \(!summary\.restorable\) \{[\s\S]*?quarantineSave\(rawV1\)/);
  assert.match(game, /classifySaveRaw\(localStorage\.getItem\(SAVE_KEY\)\)\.kind === 'v2'\) localStorage\.removeItem\(SAVE_KEY_V1\)/);
  assert.match(game, /if\(SAVE_V1_BLOCKED\)location\.reload\(\);/);
  // Preserved backup metadata force-updates with the reused slot.
  assert.match(game, /function notePreserved\(key, force = false\)/);
  assert.match(game, /if \(!notePreserved\(SAVE_BACKUP_KEY, true\)\) \{ restoreBackupSlot\(prev\); return null; \}/);
  assert.match(game, /notePreserved\(key, true\); return true;/);
  // Cross-tab settings side effects: mute, latches, reduced motion,
  // audio gains, gyro listener, narrator.
  assert.match(game, /e\.key==='elah-mute'[\s\S]*?adoptMuteSetting\(e\.newValue\)/);
  assert.match(game, /function adoptMuteSetting\(newValue\)/);
  assert.match(game, /prev\.pushMode !== SETTINGS\.pushMode\) IN\.pushLatch = false;/);
  assert.match(game, /prev\.sprintMode !== SETTINGS\.sprintMode\) IN\.sprintLatch = false;/);
  assert.match(game, /AU\.musicOut\.gain\.value = SETTINGS\.music;/);
  assert.match(game, /AU\.master\.gain\.value = 0\.6 \* SETTINGS\.sfx;/);
  assert.match(game, /prev\.gyro !== SETTINGS\.gyro[\s\S]*?initGyro\(\)/);
  assert.match(game, /prev\.narr && !SETTINGS\.narr[\s\S]*?narrStop\(\)/);
  assert.match(game, /applyCrossTabSettingsSideEffects\(prev\)/);
  // Live-Ops group save/import: transactional rollback, no false
  // success, focus restored, import codes not truncated at 32 chars.
  assert.match(game, /function liveOpsSaveTransaction\(mutate, analyticsType, analyticsData\)/);
  assert.match(game, /if \(!writeSave\(\)\) \{[\s\S]{0,600}mergeSave\(JSON\.parse\(before\), _saveBaseline/); // §98 rollback keeps cross-tab progress
  assert.match(game, /refocusLiveOps\('lo-save-group'\)/);
  assert.match(game, /refocusLiveOps\('lo-import-group'\)/);
  assert.match(game, /groupData\.maxLength=16384;/);
  assert.ok(!game.includes("writeSave();trackGrowth('group_save'"), 'group save no longer ignores write result');
  assert.ok(!game.includes("writeSave();trackGrowth('group_import'"), 'group import no longer ignores write result');
  // Focused HUD buttons keep native Enter/Space activation (detail 0,
  // focus kept); mouse/touch clicks still blur.
  assert.match(game, /ae\.id === 'btn-pause' \|\| ae\.id === 'btn-mute'/);
  assert.match(game, /if \(e\.repeat && e\.code === 'Enter'\) e\.preventDefault\(\);/);
  assert.match(game, /btn-pause'\)\.onclick = e => \{ togglePause\(\); if\(e&&e\.detail>0\)e\.currentTarget\.blur\(\); \}/);
  assert.match(game, /btn-mute'\)\.onclick = e => \{[\s\S]*?if\(e&&e\.detail>0\)e\.currentTarget\.blur\(\);/);
  // Gamepad remap focus on success and on disconnect (another pad
  // remaining keeps listening and does not pause).
  assert.match(game, /saveSettings\(\); renderPadRemap\(action\);/);
  assert.match(game, /const remaining = navigator\.getGamepads/);
  assert.match(game, /if \(!remaining && padRemapListening\) \{ const action = padRemapListening; padRemapListening = null; renderPadRemap\(action\); \}/);
  // Beta diagnostics gate stale endless/wave/boss.
  assert.match(game, /const endlessLive=!!G\.isEndless/);
  assert.match(game, /const diagWave=endlessLive\?\(G\.hordeWave\|\|'-'\)/);
  assert.match(game, /endless mode: \$\{endlessLive\?\(G\.endlessMode\|\|'-'\):'-'\}/);
  assert.match(game, /\.find\(b=>b&&b\.alive&&b\.obj&&b\.obj\.visible\)/);
  // FPS sampling only unpaused visible play/Adullam without modal hold,
  // with gap reset.
  assert.match(game, /const fpsSampling = !_graphicsLost && !document\.hidden && !G\.paused\s+&& \(G\.phase === 'play' \|\| G\.phase === 'adullam'\)\s+&& !\(typeof modalHoldOpen === 'function' && modalHoldOpen\(\)\);/);
  assert.match(game, /const cappedDt = Math\.min\(rawDt, 0\.5\);/); // §96 long frames count capped, window not discarded
  assert.match(game, /frames = 0; fpsAcc = 0; fpsT = 0; \/\/ gap \/ non-gameplay: reset the window/);
  // Beta draft cross-tab adoption + persisted report ID + export rotation.
  assert.match(game, /e\.key==='elah-beta-draft'[\s\S]*?adoptBetaDraft\(e\.newValue\)/);
  assert.match(game, /function adoptBetaDraft\(newValue\)/);
  assert.match(game, /document\.activeElement===el\)\{if\(el\.value!==storedVal\)_betaPendingFocused\[id\]=\{value:storedVal,stale:el\.value\};else delete _betaPendingFocused\[id\];continue;\}/); /* §92 pending focused value */
  assert.match(game, /reportId:betaReportId\(rotate\)/);
  assert.match(game, /function markBetaExported\(snapshot\)/); // §77 export identity snapshot
  assert.match(game, /markBetaExported\(snap\); toastText\(tx\('toast\.betaCopied'/);
  assert.match(game, /betaReportId\(true\)/);
});

test('§79 share fallback, portrait pause note/skip gates, beta tombstone, modal scroll', () => {
  const game = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  // Share rejection downloads instead of discarding; AbortError cancels.
  assert.match(game, /async function shareFileOrDownload/);
  assert.match(game, /catch\(e\)\{if\(e&&e\.name==='AbortError'\)return 'aborted';\}/);
  assert.match(game, /shareFileOrDownload\(file,\{files:\[file\],title:'ELAH Mighty Men: Last Stand',text:tx\('share\.clipText'/);
  // Portrait pause explains disabled RESUME inside the pause screen.
  assert.match(html, /id="pause-rotate-note"/);
  assert.match(html, /aria-describedby="pause-objective pause-controls pause-rotate-note"/);
  assert.match(game, /pause-rotate-note/);
  // Story/cinema cannot be skipped unseen under the rotate cover.
  assert.ok((game.match(/G\.skipStory && !portraitCoverMq\.matches/g) || []).length >= 4);
  assert.match(game, /covered\/modal cinema cannot be skipped unseen/);
  // Beta tombstone while editing: export does not republish cleared fields.
  assert.match(game, /_betaClearedWhileEditing=true/);
  assert.match(game, /clearedWhileEditing:_betaClearedWhileEditing/);
  // MP/leaderboard boxes touch-scroll at short landscape.
  assert.match(css, /\.mp-box,\.mp-rooms-list,#lb-modal>div\{touch-action:auto/);
});

test('§80 double-tap entry guard, cinema overlay cleanup, portrait pause safe focus', () => {
  const game = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /let _entryBusy = false;/);
  assert.equal((game.match(/entryOnce\(async/g) || []).length, 3, 'start/again/next share in-flight guard');
  assert.match(game, /querySelectorAll\('#cinema-overlay'\)\.forEach\(el => el\.remove\(\)\)/);
  assert.match(game, /if \(overlay\.isConnected\)/);
  assert.match(game, /root\.id === 'paused' && \$\('btn-resume'\)\?\.disabled/);
  assert.match(game, /el\.id === 'btn-psettings'/);
  assert.ok(!/focusFirstIn[\s\S]{0,600}btn-pause-adullam/.test(game), 'portrait pause focus never targets RETURN TO ADULLAM');
});

test('§81 closed-details focus, storage warning, clip flow, beta null clear', () => {
  const game = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /closest\('details:not\(\[open\]\)'\)/);
  assert.match(game, /checkVisibility\(\{ checkVisibilityCSS: true \}\)/);
  assert.match(game, /boot settings failure must not suppress the later save warning/);
  assert.match(game, /_storageBroken/);
  assert.match(game, /clipStillOpen/);
  assert.match(game, /no share sheet over next run\/menu/);
  assert.match(game, /null adoption while editing is a clear/);
  assert.match(game, /retry minimal tombstone/);
});

test('§82 gamepad focus ring, portrait focus, share/install failures', () => {
  const game = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const pwa = readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(css, /body\.pad-nav button:focus/);
  assert.match(css, /body\.pad-nav :focus\{outline:3px solid Highlight/);
  assert.match(game, /classList\.add\('pad-nav'\)/);
  assert.match(game, /classList\.remove\('pad-nav'\)/);
  assert.match(game, /portrait pause focus never stranded/);
  assert.match(game, /inert restore target: rotate holds focus/);
  assert.match(game, /if\(!blob\|\|!blob\.size\)/);
  assert.match(game, /throwing canShare must not block download/);
  assert.match(game, /const _chalSaved=liveOpsSaveTransaction/);
  assert.match(game, /`Finish Level \$\{NUM\(prev\.run\)\}`/);
  assert.doesNotMatch(game, /'Finish Level \{level\}'/);
  assert.match(pwa, /failed prompt is not a dismissal/);
});

test('§83 stale beta draft, record card, War Map phase and recovery surface', () => {
  const game = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const pwa = readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(game, /function guardBetaDraftCurrent\(\)/);
  assert.ok((game.match(/if\(!guardBetaDraftCurrent\(\)\)return;/g) || []).length >= 5, 'clear/copy/download/share all guard stale DOM');
  assert.match(game, /never overwrite a newer stored draft/);
  assert.match(game, /let _recordCardSharing=false,_challengeCopying=false;/); /* §84 shared summary-export guard */
  assert.match(game, /const score=endlessScore\(\!\!G\.extracted\),variant=endlessVariant\(G\.endlessVariant\),link=challengeLink\(\);/);
  assert.match(game, /leaving the summary discards the stale card/);
  assert.match(game, /action: \(\) => \{ clearGameplayInput\(\); G\.phase = 'title'; \$\('hud'\)\.classList\.add\('hidden'\); \$\('touch'\)\.classList\.add\('hidden'\); if \(ORD\(SAVE\.level\) && isOpen\(SAVE\.level\)\) LEVEL = SAVE\.level; show\('title'\); renderTitle\(\); \}/); // §96 hub layers hidden, saved chapter restored
  assert.match(game, /selecting a chapter never resumes hidden Adullam input/);
  assert.match(game, /one recovery surface only/);
  assert.match(pwa, /game recovery already owns this failure/);
});

test('§84 long-panel title focus, summary export guard, beta share, covenant tap-through', () => {
  const game = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /root\.id === 'liveops-modal' \|\| root\.id === 'feats-modal'\) \? root/);
  assert.match(game, /long panels open at the title, not scrolled to the bottom gold close/);
  assert.match(game, /pad move from a title-focused long panel enters its controls/);
  assert.match(game, /let _recordCardSharing=false,_challengeCopying=false;/);
  assert.match(game, /if\(_recordCardSharing\|\|_clipRecording\|\|_challengeCopying\)return;/);
  assert.match(game, /if\(_challengeCopying\|\|_recordCardSharing\|\|_clipRecording\)return;/);
  assert.match(game, /if\(_clipRecording\|\|_recordCardSharing\|\|_challengeCopying\)return;/);
  assert.match(game, /analytics\/toast only if summary still open/); /* §85 */
  assert.match(game, /let _betaSharing=false;/);
  assert.match(game, /if\(_betaSharing\)return;/);
  assert.match(game, /entry\/panel double-tap must not tap through into a covenant pick/);
  assert.match(game, /panelTapThrough=e=>!!\(e&&e\.detail>0&&performance\.now\(\)-_panelOpenedAt<300\)/); /* §85 shared panel guard */
});

test('§93 focus occlusion, boot read-failure notices, level/defeat/delete focus', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  // Sticky DONE bar + PWA banner: snapport/margins clear both bars.
  assert.match(css, /\.setbox\{scroll-padding-top:12px;scroll-padding-bottom:88px\}/);
  assert.match(css, /\.setbox :is\(button,input,select,textarea,summary,a\[href\]\)\{scroll-margin-top:12px;scroll-margin-bottom:88px\}/);
  assert.match(css, /body\.elah-banner-open #menu,body\.elah-banner-open #title\{scroll-padding-bottom:128px\}/);
  assert.match(css, /body\.elah-banner-open #menu :is\(button,a\[href\]\)[^{]*\{scroll-margin-bottom:128px\}/);
  // Boot save/settings read throws announce instead of silent defaults.
  assert.ok((game.match(/SAVE_BOOT_NOTICE = true; SAVE_READ_FAILED = true/g) || []).length >= 2, 'both save read throws set the boot notice');
  assert.match(game, /SETTINGS_READ_FAILED=true;SETTINGS_BOOT_NOTICE=true/);
  assert.match(game, /settings\.saveReadFailedNotice/);
  assert.match(game, /settings\.settingsReadFailedNotice/);
  for (const k of ['settings.saveReadFailedNotice', 'settings.settingsReadFailedNotice']) {
    assert.ok(STRINGS.en[k] && STRINGS.yo[k] && STRINGS.yo[k] !== STRINGS.en[k], k);
  }
  // Level select: entry focuses selected card, Back restores LEVELS.
  assert.match(game, /btn-levels'\)\.onclick[\s\S]{0,220}#tsel \.lvc\.sel/);
  assert.match(game, /btn-back'\)\.onclick[\s\S]{0,180}btn-levels/);
  // Defeat/victory Back, Escape and pad B exit to the main menu;
  // choice panels remain swallowed (no close mapping for them).
  assert.match(game, /function goMainMenu\(fromWin = false\)/);
  assert.ok((game.match(/goMainMenu\(top\.id !== 'lose'\)/g) || []).length >= 2, 'Escape and popstate wired (§94 horde-over too)');
  assert.match(game, /goMainMenu\(root\.id !== 'lose'\)/, 'gamepad B wired');
  assert.doesNotMatch(game, /'covenant-screen': '[^']+'/, 'choice panels stay swallowed');
  // Preserved-save deletion focuses same-index DELETE, else summary.
  assert.match(game, /deleteBtns\[deletedIndex\]/);
  assert.doesNotMatch(game, /querySelector\('#save-recovery-list button'\)/, 'never first-entry RESTORE');
});

test('§103 no dictionary value carries a literal redaction placeholder', () => {
  for (const [locale, dict] of Object.entries(STRINGS))
    for (const [key, value] of Object.entries(dict))
      assert.ok(!String(value).includes('<' + 'redacted>'), `${locale} ${key} corrupted`);
  assert.equal(translate('en', 'rank.50').split(' ').length, 4, 'rank.50 title intact');
});

test('§109 mute pressed means sound on; den cube shadow quality-gated', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const game = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.ok(html.includes('id="btn-mute" aria-label="Sound"'));
  assert.ok(!game.includes("setAttribute('aria-pressed',String(!AU.on))"), 'inverted mute pressed');
  assert.ok(!game.includes("setAttribute('aria-pressed', String(!AU.on))"), 'inverted mute pressed (adopt)');
  assert.match(game, /moonLight\.castShadow = QUALITY === 'high' && sun\.castShadow/);
  assert.match(game, /DEN\.moonLight\.castShadow = false/);
});
