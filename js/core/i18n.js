// Pure English / Yorùbá (DRAFT) dictionary + lookup helper.
//
// STATUS: INTEGRATED across menu/endless/objectives/prompts/actions/
// HUD/pause/win/lose/settings/accessibility/captions/announcements.
// Every key below is referenced from a real UI surface (ratchet-tested
// in tests/i18n_accessibility.test.mjs, dynamic goal/variant templates
// expanded there). Legacy growth2 strings remain only as pre-load
// English fallbacks for a few surfaces, not as the Yorùbá source.
//
// ⚠️  Every Yorùbá string below is a DRAFT needing delight / native-
// speaker review (see docs/ACCESSIBILITY-LOCALIZATION.md and
// docs/YORUBA-REVIEW.md). Do not ship it described as final Yorùbá.
// Where a key already exists in js/core/growth2.js STRINGS, the draft
// wording there is kept for continuity, even where docs/YORUBA-REVIEW.md
// proposes a different form — those conflicts are listed in the audit
// doc for delight to settle, not silently resolved here.
//
// No DOM, storage, or game-state access: callers own persistence and
// rendering, so this is unit-testable in Node (tests/i18n_accessibility.test.mjs).

export const DEFAULT_LOCALE = 'en';
export const SUPPORTED_LOCALES = Object.freeze(['en', 'yo']);

export const LOCALE_META = Object.freeze({
  en: Object.freeze({ label: 'English', nativeLabel: 'English', htmlLang: 'en', intlLocale: 'en-NG', draft: false }),
  // draft:true is load-bearing UI copy: any surface offering Yorùbá must
  // keep saying it awaits review until delight/native review signs off.
  yo: Object.freeze({ label: 'Yoruba', nativeLabel: 'Yorùbá', htmlLang: 'yo', intlLocale: 'yo-NG', draft: true }),
});

// Flat dotted keys, grouped by surface. Placeholders use {name} and must
// match exactly between locales (enforced by the standalone test).
const en = {
  // ---- menus / navigation ----
  'menu.playCampaign': 'PLAY CAMPAIGN',
  'menu.lastStand': 'MIGHTY MEN · LAST STAND',
  'menu.dailyTrial': 'DAILY TRIAL · SAME SEED FOR EVERYONE',
  'menu.levels': 'LEVELS',
  'menu.feats': 'FEATS',
  'menu.settings': 'SETTINGS',
  'menu.season': 'SEASON 1 · RELIC WAR BONDS',
  'menu.adullam': 'CAVE OF ADULLAM · SANCTUM',
  'menu.chooseBattle': 'CHOOSE YOUR BATTLE',
  'menu.tapToBegin': 'TAP TO BEGIN',
  'menu.continueLevel': 'Continue · Level {level} · {name}',
  'menu.loading': 'Loading the valley…',
  'menu.credits': 'Credits',
  'menu.resetProgress': 'Reset progress',
  'menu.resetConfirm': 'Reset all saved progress? Export a backup first if you may want it back. Choose Cancel to open Save Backup. This cannot be undone.',
  'menu.locked': 'Locked — finish the level before this one',
  'menu.unlocked': 'Unlocked',
  'menu.levelComplete': 'LEVEL {level} COMPLETE',
  'menu.nextLevel': 'PLAY LEVEL {level}',
  'menu.nextUnlocked': 'NEXT: {name} · Level {level} is unlocked',
  'menu.playAgain': 'PLAY AGAIN',
  'menu.levelSelect': 'LEVEL SELECT',
  'menu.returnAdullam': 'RETURN TO ADULLAM',
  'menu.mainMenu': 'MAIN MENU',
  'menu.back': 'Back',
  'menu.continue': 'CONTINUE',
  'menu.close': 'Close',
  'menu.done': 'DONE',
  'menu.nextGoal': 'NEXT GOAL',
  'menu.mastery': 'Mastery',
  'goal.first-fight.label': 'Win Level 1 · David',
  'goal.first-fight.detail': 'Your first fight teaches move, strike, dodge and sling.',
  'goal.campaign.label': 'Finish Book I · {finished}/12 chapters',
  'goal.campaign.detail': 'Strict locking: each victory opens the next battle.',
  'goal.laststand.label': 'Enter Mighty Men: Last Stand',
  'goal.laststand.detail': 'How long can you stand? Choose blessings each wave.',
  'goal.daily.label': 'Play today’s Daily Trial',
  'goal.daily.detail': 'Same seed for everyone today — challenge a friend.',
  'goal.wave5.label': 'Reach Wave 5 and face a Champion',
  'goal.wave5.detail': 'Extract with honour or risk the run for glory.',
  'goal.books.label': 'Continue the Chronicles · {finished}/36 chapters',
  'goal.books.detail': 'Books II–III await: Exodus to New Jerusalem.',
  'goal.mastery.label': 'Chase 3-star mastery and a new Last Stand record',
  'goal.mastery.detail': 'Share your record card and challenge a friend.',
  'menu.bestSummary': 'LAST STAND BEST {score} · WAVE {wave} · DAILY BEST {dailyBest}',
  'menu.updateReady': 'A NEW VERSION IS READY',
  'menu.updateNote': 'Reload to update now, or keep playing and it applies next launch',
  'menu.update': 'UPDATE',
  'menu.installNote': 'Install for a home-screen icon; downloaded levels keep working offline',
  'menu.install': 'INSTALL',
  'menu.dismiss': 'Dismiss',
  'menu.endlessVariants': 'Endless variants',
  'menu.rotate': 'Turn your phone sideways to play',
  'menu.needsJavaScript': 'This game needs JavaScript.',

  // ---- endless modes ----
  'endless.variant.laststand.name': 'Mighty Men: Last Stand',
  'endless.variant.laststand.objective': 'Stand with the Mighty Men against escalating waves.',
  'endless.variant.laststand.hazard': 'Champions every fifth wave.',
  'endless.variant.adullam.name': 'ADULLAM DEFENCE',
  'endless.variant.adullam.objective': 'Defend the cave mouth while the four hundred gather.',
  'endless.variant.adullam.hazard': 'Shield hosts press the cave entrance.',
  'endless.variant.valley.name': 'VALLEY WAVES',
  'endless.variant.valley.objective': 'Hold the brook line against Philistine waves.',
  'endless.variant.valley.hazard': 'Archers rain from the far slope.',
  'endless.variant.lions.name': 'LIONS’ DEN',
  'endless.variant.lions.objective': 'No weapons: dodge, parry and endure each timed wave.',
  'endless.variant.lions.hazard': 'Lionlike captains circle in the den.',
  'endless.variant.jericho.name': 'JERICHO BREACH',
  'endless.variant.jericho.objective': 'Hold the breach while the walls fall around you.',
  'endless.variant.jericho.hazard': 'Captains counter-attack through dust and rubble.',
  'endless.variant.dagon.name': 'DAGON’S HOUSE',
  'endless.variant.dagon.objective': 'Stand between the pillars against the Philistine lords.',
  'endless.variant.dagon.hazard': 'Pillar tremors shake the house each wave.',
  'endless.wave': 'Wave {wave}',
  'endless.championWave': 'A champion comes — hold your ground!',
  'endless.chooseBlessing': 'CHOOSE A BLESSING',
  'endless.blessingSub': 'One blessing for the next stand.',
  'endless.extract': 'EXTRACT WITH HONOUR',
  'endless.stand': 'STAND AND FIGHT ON',
  'endless.extractPrompt': 'Extract now with honour, or stand and risk it for greater glory?',
  'endless.fightAgain': 'FIGHT AGAIN',
  'endless.shareCard': 'SHARE RECORD CARD',
  'endless.recordClip': 'RECORD CLIP',
  'endless.copyChallenge': 'COPY CHALLENGE',
  'endless.score': 'Score',
  'endless.kills': 'Enemies defeated',
  'endless.parries': 'Parries',
  'endless.personalBest': 'Personal best',
  'endless.newRecord': 'NEW RECORD!',
  'endless.seconds': '{seconds} seconds',
  'endless.clipUnsupported': 'Clip recording is not supported on this device — share the record card instead.',
  'endless.shareCancelled': 'Sharing was cancelled or unavailable.',

  // ---- objectives / prompts ----
  'objective.label': 'Objective',
  'objective.protect': 'Protect your companions',
  'objective.hold': 'Hold the marked ground',
  'objective.ambush': 'Survive the ambush',
  'objective.assault': 'Break the host',
  'objective.endurance': 'Stand and witness',
  'objective.defeatAll': 'Defeat all enemies',
  'objective.surviveSeconds': 'Survive {seconds} seconds',
  'objective.protectNamed': 'Protect {name}',
  'objective.reach': 'Reach {name}',
  'objective.bossIncoming': '{name} approaches — watch the tell, dodge or parry!',
  'objective.stage': 'Stage {stage}',
  'objective.firstFight': 'Your first fight: move, strike, dodge. David stands with you.',
  'prompt.dodgeNow': 'INCOMING — DODGE!',
  'prompt.strikeNow': 'NOW — STRIKE!',
  'prompt.slingForehead': 'HE STUMBLES — SLING HIS FOREHEAD!',
  'prompt.heCharges': 'HE CHARGES — DODGE!',
  'prompt.hidden': 'HIDDEN · THEY CANNOT SEE YOU',
  'prompt.hideBesideRock': 'GET BESIDE A ROCK TO HIDE',
  'prompt.takeJawbone': 'TAKE UP THE JAWBONE',
  'prompt.betweenPillars': 'GO BETWEEN THE PILLARS · HOLD PUSH',
  'prompt.tapToSkip': 'TAP TO SKIP ▸',
  'prompt.checkpoint': 'CHECKPOINT · {name}',

  // ---- HUD / actions (also the aria-labels for touch buttons) ----
  'action.forward': 'Move forward',
  'action.back': 'Move back',
  'action.left': 'Move left',
  'action.right': 'Move right',
  'action.cameraLeft': 'Camera left',
  'action.cameraRight': 'Camera right',
  'action.staff': 'Staff attack',
  'action.sling': 'Sling',
  'action.dodge': 'Dodge',
  'action.parry': 'Parry strike',
  'action.execute': 'Cinematic execution',
  'action.lockOn': 'Lock on target',
  'action.pushPillars': 'Hold to push the pillars',
  'action.interact': 'Interact',
  'action.pause': 'Pause',
  'action.sound': 'Sound',
  'hud.health': 'Health {current} of {max}',
  'hud.bossHealth': '{name} health',
  'hud.spirit': 'SPIRIT',
  'hud.combo': 'COMBO ×{count}',
  'hud.gameView': 'ELAH WARRIOR 3D game view',
  'hud.angelReady': 'Angel rescue ready',

  // ---- pause / win / lose ----
  'pause.title': 'Paused',
  'pause.resume': 'RESUME',
  'pause.restart': 'RESTART GAME',
  'pause.settings': 'SETTINGS',
  'win.title': 'VICTORY',
  'win.byGrace': 'The battle is the LORD’S',
  'lose.title': 'You have fallen',
  'lose.riseAgain': 'RISE AGAIN',
  'lose.encouragement': 'Rise again — the LORD is still with you.',

  // ---- settings ----
  'settings.title': 'SETTINGS',
  'settings.graphics': 'Graphics',
  'settings.graphicsAuto': 'AUTO',
  'settings.graphicsLow': 'LOW',
  'settings.graphicsMedium': 'MEDIUM',
  'settings.graphicsHigh': 'HIGH',
  'settings.music': 'Music',
  'settings.musicVolume': 'Music volume',
  'settings.sound': 'Sound',
  'settings.soundVolume': 'Sound volume',
  'settings.vibration': 'Vibration',
  'settings.narrator': 'Narrator',
  'settings.narratorNote': 'Narrator is unavailable for now: no recordings ship yet, and no synthetic voices are used. It will return when real recordings are added.',
  'settings.cameraShake': 'Camera Shake',
  'settings.gyroAim': 'Gyro Aim',
  'settings.gyroSensitivity': 'Gyro Sensitivity',
  'settings.gyroCalibrate': 'CALIBRATE GYRO',
  'settings.gyroDenied': 'Motion permission was not granted. Turn Gyro Aim off and on to try again.',
  'settings.gyroCalibrated': 'Gyro calibrated to how you are holding the device now.',
  'settings.difficulty': 'Difficulty',
  'settings.difficultyStory': 'STORY',
  'settings.difficultyWarrior': 'WARRIOR',
  'settings.difficultyMighty': 'MIGHTY',
  'settings.difficultyNote': 'Story softens damage taken; Mighty is for mastery runs. Progress and unlocks are the same.',
  'settings.cameraSensitivity': 'Camera Sensitivity',
  'settings.language': 'Language / Èdè',
  'settings.languageDraftNote': 'Yorùbá (draft) covers key menus and objectives; the full translation awaits delight / native-speaker review.',
  'settings.touchControls': 'Touch Controls',
  'settings.touchOpacity': 'Touch Button Opacity',
  'settings.pushMode': 'Push Pillars',
  'settings.sprintMode': 'Attack Sprint',
  'settings.hold': 'HOLD',
  'settings.toggle': 'TOGGLE',
  'settings.holdToggleNote': 'Hold keeps push/sprint on while pressed. Toggle push: press once to start, again to stop. Toggle sprint (escape only): tap Attack while moving to start; tap again, stop, hide or tire to end it.',
  'settings.touchDefault': 'DEFAULT',
  'settings.touchLarge': 'LARGE',
  'settings.touchSouthpaw': 'SOUTHPAW',
  'settings.saveBackup': 'Save Backup',
  'settings.exportSave': 'EXPORT',
  'settings.importSave': 'IMPORT',
  'settings.saveNote': 'Export before updating, changing device or clearing browser data. Import replaces progress on this device only.',
  'settings.saveExported': 'Save exported! Keep elah-warrior-save.txt safe.',
  'settings.saveImported': 'Save imported! Reloading…',
  'settings.importConfirm': 'Importing replaces your current progress on this device. Continue?',
  'settings.importCancelled': 'Import cancelled — progress unchanged',
  'settings.pasteSave': 'PASTE SAVE TEXT',
  'settings.pasteSaveLabel': 'Paste an exported save from WhatsApp or notes:',
  'settings.pasteSavePlaceholder': 'Paste save text here',
  'settings.importPastedSave': 'IMPORT PASTED SAVE',
  'settings.sessionSummary': 'Progress: {done}/36 chapters · Last Stand best {score} · Wave {wave}',
  'settings.restartToApply': 'RESTART TO APPLY',
  'settings.on': 'ON',
  'settings.off': 'OFF',
  'settings.notAvailable': 'N/A',
  'settings.keyboardControls': 'KEYBOARD CONTROLS · TAP TO REMAP',
  'settings.remapNote': 'Choose an action, then press a key. Escape cancels. Movement and camera can be remapped too; arrow keys still move unless you assign them to another action. C, L, Enter and Escape stay fixed.',
  'settings.remapPressKey': 'PRESS KEY · {action}',
  'settings.remapDone': '{action} is now {key}',
  'settings.remapInvalid': 'That key cannot be used for remapping.',
  'settings.resetKeys': 'RESET KEYS',
  'settings.hudScale': 'HUD Size',
  'settings.invertY': 'Invert Camera Y (gamepad)',
  'settings.leftStickCamera': 'Left-Stick Camera',
  'settings.gamepadControls': 'GAMEPAD CONTROLS · TAP TO REMAP',
  'settings.padRemapNote': 'Connect a controller, choose an action, then press a button (tap the action again or Escape to cancel). D-pad and menus (A confirm, B back, Start pause) stay fixed. RT, L3, R3 and Select keep their extra actions unless you assign them.',
  'settings.padRemapPress': 'PRESS BUTTON · {action}',
  'settings.resetPad': 'RESET GAMEPAD',
  'settings.feedback': 'Feedback',
  'settings.diagnostics': 'Diagnostics',
  'settings.betaChecklist': 'Beta Checklist',
  'settings.reportBug': 'REPORT A BUG',
  'settings.copyReport': 'COPY REPORT',
  'settings.downloadReport': 'DOWNLOAD REPORT',
  'settings.whatHappened': 'What happened? Steps to repeat, chapter, device:',
  'settings.reportCategory': 'Category:',
  'settings.reportSeverity': 'Severity:',
  'settings.reportFrequency': 'Frequency:',
  'settings.eraseAll': 'ERASE ALL DATA ON THIS DEVICE',
  'settings.eraseConfirm': 'Erase ALL ELAH data on this device, including progress, settings, names and block/mute lists? Export a save first if needed. This cannot be undone.',

  // ---- accessibility settings + captions / announcements ----
  // flashReduction / captions.* / announce.* are wired to settings and
  // the sound-caption live region in game.js/index.html.
  'a11y.title': 'Accessibility',
  'a11y.reducedMotion': 'Reduced Motion',
  'a11y.reducedMotionNote': 'Reduced Motion softens hit-stop, slow motion, flashes and camera shake.',
  'a11y.flashReduction': 'Reduce Flashes',
  'a11y.flashReductionNote': 'Softens bright flashes. Turn this on if flashing light troubles you.',
  'a11y.subtitles': 'Subtitles',
  'a11y.subtitlesNote': 'Subtitles cover story text and verses. Gameplay toasts and prompts always stay visible.',
  'a11y.subtitleSize': 'Subtitle Size',
  'a11y.subtitleNormal': 'NORMAL',
  'a11y.subtitleLarge': 'LARGE',
  'a11y.subtitleXLarge': 'XL',
  'a11y.highContrast': 'High Contrast HUD',
  'a11y.captions': 'Sound Captions',
  'a11y.captionsNote': 'Shows important sounds as text, like a boss tell or an incoming attack.',
  'caption.bossTell': '[{name} prepares a heavy strike]',
  'caption.incomingAttack': '[incoming attack — dodge]',
  'caption.lowHealth': '[health low]',
  'caption.objectiveComplete': '[objective complete]',
  'caption.checkpoint': '[checkpoint reached]',
  'caption.horn': '[war horn sounds]',
  'caption.speakerLine': '{speaker}: {line}',
  'announce.paused': 'Game paused',
  'announce.resumed': 'Game resumed',
  'announce.objective': 'Objective: {objective}',
  'announce.wave': 'Wave {wave} begins',
  'announce.bossPhase': '{name}, phase {phase}',
  'announce.controllerConnected': 'Controller connected',
  'announce.controllerDisconnected': 'Controller disconnected — game paused',
  'announce.levelUnlocked': 'Level {level} unlocked',
  'announce.bossIntro': '{name} approaches — watch the tell ring, dodge or parry',
  'announce.lowHealth': 'Health low — find safety or heal',
  'announce.victory': 'Victory. Level {level} complete',
  'announce.defeat': 'You have fallen. Rise again when ready',
  'pause.objective': 'Objective: {objective}',
  'pause.controls': 'Move {forward}{left}{back}{right} · Camera {cameraLeft}/{cameraRight} · Attack {attack} · Sling {sling} · Dodge {dodge} · Parry {parry}',
  'pause.noObjective': 'Objective: stand firm and watch for the next prompt.',
  'hazard.heat': 'Furnace heat! Move out of the glowing channel.',
  'hazard.glory': 'Glory channel: Spirit rises while you stand in the light.',
  'storage.failed': 'This browser could not save progress. Export your save from Settings before closing.',
  'remap.reserved': 'That key is reserved for a fixed control. Choose another key.',
  'settings.touchSouthpawLarge': 'SOUTHPAW + LARGE',
  'settings.refreshDiagnostics': 'REFRESH DIAGNOSTICS',
  'settings.betaPrivacyNote': 'Nothing is sent automatically. Copy or download a report and share it with the Blossom team yourself.',
  'a11y.closeLeaderboard': 'Close leaderboard',

  // ---- confirm dialog / first-run flash warning ----
  'dialog.cancel': 'Cancel',
  'a11y.flashWarningTitle': 'Flashing lights warning',
  'a11y.flashWarning': 'ELAH contains bright flashes and fast-moving light that may affect people who are sensitive to flashing light. You can turn on Reduce Flashes now, or change it later in Settings.',
  'caption.bossPhase': '[{name} — phase {phase}]',
  'caption.angelRescue': '[angel rescue]',
  'caption.spiritReady': '[Spirit ready]',
  'caption.featUnlocked': '[feat unlocked: {name}]',
  'caption.blessing': '[blessing received: {name}]',
  'caption.parry': '[perfect parry]',
  'caption.executeReady': '[enemy vulnerable — execute]',
  'caption.combo': '[combo ×{count}]',
  'announce.checkpoint': 'Checkpoint: {name}',
  'announce.objectiveComplete': 'Objective complete',
  'announce.angelRescue': 'Angel rescue — you are healed',
  'announce.spiritReady': 'Spirit ready',
  'announce.featUnlocked': 'Feat unlocked: {name}',
  'announce.blessing': 'Blessing received: {name}',
  'announce.executeReady': 'Enemy vulnerable — execute now',
  'announce.endlessOver': 'Run over. Score {score}, wave {wave}',

  // ---- leaderboard (Hall of Valor; hidden until FEATURES.leaderboard) ----
  'leaderboard.button': 'HALL OF VALOR · RANKINGS',
  'leaderboard.title': 'HALL OF VALOR',
  'leaderboard.tabKills': 'MOST KILLS',
  'leaderboard.tabSpeed': 'SPEED RUN',
  'leaderboard.loading': 'Loading the chronicles…',
  'leaderboard.empty': 'No warriors recorded yet. Be the first!',
  'leaderboard.unavailable': 'Chronicles unavailable — the server must be running locally.',
  'leaderboard.kills': '{count} kills',

  // ---- level cards (state words; {name}/{place} stay proper nouns) ----
  // Composed in game.js levelCardState() as
  // "Level N: name, place[, completed][, locked …][, selected]".
  'level.card': 'Level {level}: {name}, {place}',
  'level.completed': 'completed',
  'level.locked': 'locked',
  'level.lockedFinishFirst': 'locked — finish Level {level} first',
  'level.selected': 'selected',
  'level.finishLevel': 'Finish Level {level}',
  'level.lockedTitle': 'LEVEL {level} · LOCKED',
  'level.lockedText': 'Level {level} unlocks when you finish {name} (Level {prev}).',
  'level.back': 'BACK',

  // Story/verse/boss framing labels only; names/prose/scripture stay EN.
  'story.sequence': 'SEQUENCE {n} OF {total}',
  'story.seqTag': 'SEQ {n}/{total} · ',
  'story.verseRef': '{ref}',
  'announce.sequence': 'Sequence {n} of {total}: {title}',
  'boss.introTell': 'Watch the dashed ring close — dodge or parry the committed strike.',
  'boss.phase': '{name} · PHASE {phase}',
  'boss.phase2Tell': 'He presses harder — watch the tell.',
  'boss.phase3Tell': 'Final fury — dodge, parry, finish him.',
  'hud.sprint': 'SPRINT',
  'hud.hide': 'HIDE',
  'hud.roll': 'ROLL',
  'hud.stamina': 'STAMINA',
};

// DRAFT Yorùbá — delight / native-speaker review required for every line.
const yo = {
  'menu.playCampaign': 'ṢERÉ ÌTÀN NÁÀ',
  'menu.lastStand': 'ÀWỌN AKÍKANJÚ · ÌDÚRÓ ÌKẸYÌN',
  'menu.dailyTrial': 'ÌDÁNWO OJOJÚMỌ́ · ÈRÒ KAN NÁÀ FÚN GBOGBO ÈNÌYÀN',
  'menu.levels': 'ÀWỌN ÌPELE',
  'menu.feats': 'ÀWỌN ÀṢEYỌRÍ',
  'menu.settings': 'ÈTÒ',
  'menu.season': 'ÀSÌKÒ 1 · ÀWỌN ÌDÈ ÒGUN ÌṢÚRA',
  'menu.adullam': 'IHÒ ADULLAM · IBI MÍMỌ́',
  'menu.chooseBattle': 'YAN ÌJÀ RẸ',
  'menu.tapToBegin': 'TẸ̀ LÁTI BẸ̀RẸ̀',
  'menu.continueLevel': 'Tẹ̀síwájú · Ìpele {level} · {name}',
  'menu.loading': 'À ń gbé àfonífojì náà wọlé…',
  'menu.credits': 'Àwọn orúkọ ẹni tí ó ṣe é',
  'menu.resetProgress': 'Pa ìtẹ̀síwájú rẹ́',
  'menu.resetConfirm': 'Ṣé kí a pa gbogbo ìtẹ̀síwájú tí a fipamọ́ rẹ́? Kọ́kọ́ kó àfipamọ́ jáde bí o bá lè fẹ́ ẹ padà. Yan Cancel láti ṣí Àfipamọ́ Ìtẹ̀síwájú. A kò lè dá a padà.',
  'menu.locked': 'Ó ti sé — parí ìpele tí ó ṣáájú èyí',
  'menu.unlocked': 'Ó ti ṣí',
  'menu.levelComplete': 'ÌPELE {level} TI PARÍ',
  'menu.nextLevel': 'ṢERÉ ÌPELE {level}',
  'menu.nextUnlocked': 'TÓ KÀN: {name} · Ìpele {level} ti ṣí',
  'menu.playAgain': 'ṢERÉ LẸ́Ẹ̀KAN SÍ',
  'menu.levelSelect': 'YAN ÌPELE',
  'menu.returnAdullam': 'PADÀ SÍ ADULLAM',
  'menu.mainMenu': 'OJÚ-ÌWÉ ÀKỌ́KỌ́',
  'menu.back': 'Padà sẹ́yìn',
  'menu.continue': 'TẸ̀SÍWÁJÚ',
  'menu.close': 'Pa á dé',
  'menu.done': 'Ó DÁRA',
  'menu.nextGoal': 'ÈRÒ TÓ KÀN',
  'menu.mastery': 'Ìmọ̀ ìjìnlẹ̀',
  'goal.first-fight.label': 'Ṣẹ́gun Ìpele 1 · Dáfídì',
  'goal.first-fight.detail': 'Ìjà àkọ́kọ́ rẹ yóò kọ́ ọ ní rírìn, lílù, yíyẹ̀ àti sísọ òkúta.',
  'goal.campaign.label': 'Parí Ìwé I · {finished}/12 ìpele',
  'goal.campaign.detail': 'Ìtìpa tó le: ìṣẹ́gun kọ̀ọ̀kan ń ṣí ìjà tó kàn sílẹ̀.',
  'goal.laststand.label': 'Wọlé sí Àwọn Akíkanjú: Ìdúró Ìkẹyìn',
  'goal.laststand.detail': 'Báwo ni o ṣe lè dúró pẹ́ tó? Yan ìbùkún ní ìgbì kọ̀ọ̀kan.',
  'goal.daily.label': 'Ṣeré Ìdánwò Ojoojúmọ́ ti òní',
  'goal.daily.detail': 'Ìbẹ̀rẹ̀ kan náà fún gbogbo ènìyàn lónìí — pe ọ̀rẹ́ kan níjà.',
  'goal.wave5.label': 'Dé Ìgbì 5 kí o sì dojú kọ Akíkanjú kan',
  'goal.wave5.detail': 'Jáde pẹ̀lú ọlá tàbí dúró kí o sì wu ewu fún ògo.',
  'goal.books.label': 'Tẹ̀síwájú nínú Àwọn Ìtàn · {finished}/36 ìpele',
  'goal.books.detail': 'Ìwé II–III ń dúró: láti Eksodu dé Jerúsálẹ́mù Tuntun.',
  'goal.mastery.label': 'Lépa ìmọ̀ ìràwọ̀ mẹ́ta àti àmì Last Stand tuntun',
  'goal.mastery.detail': 'Pín káàdì àmì rẹ kí o sì pe ọ̀rẹ́ kan níjà.',
  'menu.bestSummary': 'ÀMÌ ÌDÚRÓ ÌKẸYÌN TÓ DÁRA JÙLỌ {score} · ÌGBÌ {wave} · ÀMÌ OJOJÚMỌ́ TÓ DÁRA JÙLỌ {dailyBest}',
  'menu.updateReady': 'Ẹ̀DÀ TUNTUN TI ṢETÁN',
  'menu.updateNote': 'Tún gbé e wọlé láti ṣe àtúnṣe nísinsìnyí, tàbí tẹ̀síwájú ní ṣíṣeré, yóò sì wọlé ní ìbẹ̀rẹ̀ tó kàn',
  'menu.update': 'ṢE ÀTÚNṢE',
  'menu.installNote': 'Fi í sílẹ̀ fún àmì ojú-ìwé ilé; àwọn ìpele tí o ti gbà yóò máa ṣiṣẹ́ láìsí ìkànnì',
  'menu.install': 'FI Í SÍLẸ̀',
  'menu.dismiss': 'Pa á dé',
  'menu.endlessVariants': 'Àwọn ọ̀nà ìjà tí kò ní òpin',
  'menu.rotate': 'Yí fóònù rẹ sí ẹ̀gbẹ́ láti ṣeré',
  'menu.needsJavaScript': 'Erè yìí nílò JavaScript.',

  'endless.variant.laststand.name': 'Àwọn Akíkanjú: Ìdúró Ìkẹyìn',
  'endless.variant.laststand.objective': 'Dúró pẹ̀lú Àwọn Akíkanjú sí àwọn ìgbì ọ̀tá tí ń pọ̀ sí i.',
  'endless.variant.laststand.hazard': 'Àwọn akíkanjú ọ̀tá ní gbogbo ìgbì karùn-ún.',
  'endless.variant.adullam.name': 'ÀÀBÒ ADULLAM',
  'endless.variant.adullam.objective': 'Dáàbò bo ẹnu ihò náà bí àwọn irinwó ṣe ń kóra jọ.',
  'endless.variant.adullam.hazard': 'Àwọn ọmọ-ogun oní-asà ń tẹ ẹnu ihò náà.',
  'endless.variant.valley.name': 'ÀWỌN ÌGBÌ ÀFONÍFOJÌ',
  'endless.variant.valley.objective': 'Dúró ní ìlà odò náà sí àwọn ìgbì Filistini.',
  'endless.variant.valley.hazard': 'Àwọn tafàtafà ń rọ̀jò láti òkè kejì.',
  'endless.variant.lions.name': 'IHÒ KÌNNÌÚN',
  'endless.variant.lions.objective': 'Kò sí ohun ìjà: yẹ̀, dènà, kí o sì fara dà á ní gbogbo ìgbì tí a fi àkókò sí.',
  'endless.variant.lions.hazard': 'Àwọn olórí bíi kìnnìún ń yí ihò náà ká.',
  'endless.variant.jericho.name': 'ÌṢÍ ÒGIRI JẸ́RÍKÒ',
  'endless.variant.jericho.objective': 'Dúró ní ibi ìṣí náà bí àwọn ògiri ṣe ń wó yí ọ ká.',
  'endless.variant.jericho.hazard': 'Àwọn olórí ọ̀tá ń kọlù padà nínú eruku àti ìwó.',
  'endless.variant.dagon.name': 'ILÉ DAGONI',
  'endless.variant.dagon.objective': 'Dúró láàrín àwọn ọ̀pọ̀ náà sí àwọn olórí Filistini.',
  'endless.variant.dagon.hazard': 'Ìmìtìtì àwọn ọ̀pọ̀ ń mì ilé náà ní gbogbo ìgbì.',
  'endless.wave': 'Ìgbì {wave}',
  'endless.championWave': 'Akíkanjú ọ̀tá kan ń bọ̀ — dúró ṣinṣin!',
  'endless.chooseBlessing': 'YAN ÌBÙKÚN KAN',
  'endless.blessingSub': 'Ìbùkún kan fún ìdúró tó kàn.',
  'endless.extract': 'JÁDE PẸ̀LÚ ỌLÁ',
  'endless.stand': 'DÚRÓ KÍ O JÀ LỌ',
  'endless.extractPrompt': 'Ṣé kí o jáde nísinsìnyí pẹ̀lú ọlá, tàbí kí o dúró kí o sì gbé e léwu fún ògo tó pọ̀ sí i?',
  'endless.fightAgain': 'JÀ LẸ́Ẹ̀KAN SÍ',
  'endless.shareCard': 'PÍN KÁÀDÌ ÀMÌ',
  'endless.recordClip': 'GBÀ FÍDÍÒ SÍLẸ̀',
  'endless.copyChallenge': 'DA ÌPÈNÍJÀ KỌ',
  'endless.score': 'Àmì',
  'endless.kills': 'Àwọn ọ̀tá tí a ṣẹ́gun',
  'endless.parries': 'Ìdènà pípé',
  'endless.personalBest': 'Àmì tó dára jùlọ rẹ',
  'endless.newRecord': 'ÀMÌ TUNTUN!',
  'endless.seconds': 'ìṣẹ́jú-àáyá {seconds}',
  'endless.clipUnsupported': 'Ẹ̀rọ yìí kò ṣe àtìlẹ́yìn gbígba fídíò sílẹ̀ — pín káàdì àmì náà dípò.',
  'endless.shareCancelled': 'A fagilé pípín náà, tàbí kò sí ní ìsinsìnyí.',

  'objective.label': 'Èrò',
  'objective.protect': 'Dáàbò bo àwọn ẹlẹgbẹ́ rẹ',
  'objective.hold': 'Dúró ní ilẹ̀ tí a ṣàmì sí',
  'objective.ambush': 'Dúró láàyè nínú ìkọlù ìkọ̀kọ̀ náà',
  'objective.assault': 'Fọ́ ẹgbẹ́ ọ̀tá náà',
  'objective.endurance': 'Dúró kí o sì jẹ́rìí',
  'objective.defeatAll': 'Ṣẹ́gun gbogbo ọ̀tá',
  'objective.surviveSeconds': 'Dúró láàyè fún ìṣẹ́jú-àáyá {seconds}',
  'objective.protectNamed': 'Dáàbò bo {name}',
  'objective.reach': 'Dé {name}',
  'objective.bossIncoming': '{name} ń bọ̀ — wo àmì ìkìlọ̀ náà, yẹ̀ tàbí dènà!',
  'objective.stage': 'Ìpele {stage}',
  'objective.firstFight': 'Ìjà àkọ́kọ́ rẹ: rìn, lù, yẹ̀. Dáfídì wà pẹ̀lú rẹ.',
  'prompt.dodgeNow': 'Ó Ń BỌ̀ — YẸ̀!',
  'prompt.strikeNow': 'NÍSINSÌNYÍ — LÙ!',
  'prompt.slingForehead': 'Ó Ń TÀSẸ̀ — TA ÒKÚTA SÍ IWÁJÚ ORÍ RẸ̀!',
  'prompt.heCharges': 'Ó Ń SÁ BỌ̀ — YẸ̀!',
  'prompt.hidden': 'O TI FARAPAMỌ́ · WỌN KÒ RÍ Ọ',
  'prompt.hideBesideRock': 'DÚRÓ LẸ́GBẸ̀Ẹ́ ÀPÁTA LÁTI FARAPAMỌ́',
  'prompt.takeJawbone': 'GBÉ EGBUN Ẹ̀RẸ̀KẸ́ NÁÀ',
  'prompt.betweenPillars': 'LỌ LÁÀRÍN ÀWỌN Ọ̀PỌ̀ NÁÀ · DÌ Í MÚ KÍ O TÌ Í',
  'prompt.tapToSkip': 'TẸ̀ LÁTI KỌJÁ ▸',
  'prompt.checkpoint': 'IBI ÌDÚRÓ · {name}',

  'action.forward': 'Rìn síwájú',
  'action.back': 'Padà sẹ́yìn',
  'action.left': 'Rìn sí òsì',
  'action.right': 'Rìn sí ọ̀tún',
  'action.cameraLeft': 'Yí kámẹ́rà sí òsì',
  'action.cameraRight': 'Yí kámẹ́rà sí ọ̀tún',
  'action.staff': 'Ìkọlù ọ̀pá',
  'action.sling': 'Kànnàkànnà',
  'action.dodge': 'Yẹ̀',
  'action.parry': 'Dènà ìkọlù',
  'action.execute': 'Ìparí ìjà ní ọ̀nà ìtàn',
  'action.lockOn': 'Tẹjú mọ́ ọ̀tá náà',
  'action.pushPillars': 'Dì í mú láti ti àwọn ọ̀pọ̀ náà',
  'action.interact': 'Ṣe nǹkan pẹ̀lú rẹ̀',
  'action.pause': 'Dá dúró díẹ̀',
  'action.sound': 'Ohùn',
  'hud.health': 'Ìlera {current} nínú {max}',
  'hud.bossHealth': 'Ìlera {name}',
  'hud.spirit': 'Ẹ̀MÍ',
  'hud.combo': 'ÌLÙ LẸ́SẸ̀SẸ̀ ×{count}',
  'hud.gameView': 'Ìwòran erè 3D ELAH WARRIOR',
  'hud.angelReady': 'Ìgbàlà áńgẹ́lì ti ṣetán',

  'pause.title': 'Dúró díẹ̀',
  'pause.resume': 'TẸ̀SÍWÁJÚ',
  'pause.restart': 'BẸ̀RẸ̀ ERÈ NÁÀ LẸ́Ẹ̀KAN SÍ',
  'pause.settings': 'ÈTÒ',
  'win.title': 'ÌṢẸ́GUN',
  'win.byGrace': 'Ogun náà jẹ́ ti OLÚWA',
  'lose.title': 'O ti ṣubú',
  'lose.riseAgain': 'DÌDE LẸ́Ẹ̀KAN SÍ',
  'lose.encouragement': 'Dìde lẹ́ẹ̀kan sí — OLÚWA ṣì wà pẹ̀lú rẹ.',

  'settings.title': 'ÈTÒ',
  'settings.graphics': 'Àwòrán',
  'settings.graphicsAuto': 'FÚNRA RẸ̀',
  'settings.graphicsLow': 'KÉKERÉ',
  'settings.graphicsMedium': 'ÀÀRÍN',
  'settings.graphicsHigh': 'GÍGA',
  'settings.music': 'Orin',
  'settings.musicVolume': 'Ìró orin',
  'settings.sound': 'Ohùn',
  'settings.soundVolume': 'Ìró ohùn',
  'settings.vibration': 'Ìgbọ̀n',
  'settings.narrator': 'Olùròyìn',
  'settings.narratorNote': 'Olùròyìn kò sí níbẹ̀ fún ìsinsìnyí: kò sí ìgbàsílẹ̀ tí ó ń bọ̀ pẹ̀lú erè náà síbẹ̀, a kò sì lo ohùn ẹ̀rọ. Yóò padà wá nígbà tí a bá fi ìgbàsílẹ̀ gidi kún un.',
  'settings.cameraShake': 'Ìmì kámẹ́rà',
  'settings.gyroAim': 'Ìfojúsùn nípa ìyípo ẹ̀rọ',
  'settings.gyroSensitivity': 'Ìmọ̀lára ìyípo ẹ̀rọ',
  'settings.gyroCalibrate': 'ṢÀTÚNṢE ÌYÍPO Ẹ̀RỌ',
  'settings.gyroDenied': 'A kò gba ìyọ̀nda ìṣípò. Pa ìfojúsùn ìyípo ẹ̀rọ, kí o sì tún tan án láti gbìyànjú lẹ́ẹ̀kan sí i.',
  'settings.gyroCalibrated': 'A ti ṣàtúnṣe ìyípo ẹ̀rọ sí bí o ṣe dì í mú nísinsìnyí.',
  'settings.difficulty': 'Ìṣòro',
  'settings.difficultyStory': 'ÌTÀN',
  'settings.difficultyWarrior': 'AKÍKANJÚ',
  'settings.difficultyMighty': 'ALÁGBÁRA',
  'settings.difficultyNote': 'Ìtàn ń dín ìpalára tí o ń gbà kù; Alágbára wà fún àwọn ìrìn ìmọ̀ ìjìnlẹ̀. Ìtẹ̀síwájú àti ṣíṣí ìpele kò yàtọ̀.',
  'settings.cameraSensitivity': 'Ìmọ̀lára kámẹ́rà',
  'settings.language': 'Language / Èdè',
  'settings.languageDraftNote': 'Yorùbá (DRAFT) bo àwọn àkójọpọ̀ àti èrò pàtàkì; ìtúmọ̀ kíkún ń dúró de àyẹ̀wò delight / ẹni tí èdè náà jẹ́ ti ìbílẹ̀ rẹ̀.',
  'settings.touchControls': 'Ìdarí ìfọwọ́kàn',
  'settings.touchOpacity': 'Ìfarahàn bọ́tìnì ìfọwọ́kàn',
  'settings.pushMode': 'Tí àwọn ọ̀pọ̀ náà',
  'settings.sprintMode': 'Sísá kíákíá nípa ìkọlù',
  'settings.hold': 'DÌ MÚ',
  'settings.toggle': 'TẸ̀ LÁTI YÍ PADÀ',
  'settings.holdToggleNote': 'Dì mú ń pa ìtì/sísá mọ́ nígbà tí o bá tẹ̀ ẹ́. Ìtì tẹ̀-láti-yí-padà: tẹ̀ lẹ́ẹ̀kan láti bẹ̀rẹ̀, tún tẹ̀ láti dá dúró. Sísá tẹ̀-láti-yí-padà (ní sísá kúrò nìkan): tẹ̀ Ìkọlù nígbà tí o bá ń rìn láti bẹ̀rẹ̀; tún tẹ̀, dúró, farapamọ́ tàbí rẹ̀ láti parí rẹ̀.',
  'settings.touchDefault': 'ÌBẸ̀RẸ̀',
  'settings.touchLarge': 'TÓ TÓBI',
  'settings.touchSouthpaw': 'ỌWỌ́ ÒSÌ',
  'settings.saveBackup': 'Àfipamọ́ ìtẹ̀síwájú',
  'settings.exportSave': 'KÓ JÁDE',
  'settings.importSave': 'KÓ WỌLÉ',
  'settings.saveNote': 'Kó o jáde ṣáájú àtúnṣe, kí o tó yí ẹ̀rọ padà tàbí pa dátà ẹ̀rọ aṣàwárí rẹ́. Kíkó wọlé ń rọ́pò ìtẹ̀síwájú lórí ẹ̀rọ yìí nìkan.',
  'settings.saveExported': 'A ti kó ìfipamọ́ náà jáde! Pa elah-warrior-save.txt mọ́ dáadáa.',
  'settings.saveImported': 'A ti kó ìfipamọ́ náà wọlé! À ń tún gbé e wọlé…',
  'settings.importConfirm': 'Kíkó wọlé yóò rọ́pò ìtẹ̀síwájú rẹ lórí ẹ̀rọ yìí. Ṣé kí a tẹ̀síwájú?',
  'settings.importCancelled': 'A fagilé kíkó wọlé — ìtẹ̀síwájú kò yí padà',
  'settings.pasteSave': 'LẸ̀ ÌFIPAMỌ́ SÍBÍ',
  'settings.pasteSaveLabel': 'Lẹ̀ ìfipamọ́ tí a kó jáde láti WhatsApp tàbí àkọsílẹ̀ síbí:',
  'settings.pasteSavePlaceholder': 'Lẹ̀ ọ̀rọ̀ ìfipamọ́ síbí',
  'settings.importPastedSave': 'KÓ ÌFIPAMỌ́ TÍ A LẸ̀ WỌLÉ',
  'settings.sessionSummary': 'Ìtẹ̀síwájú: {done}/36 ìpele · Àmì Last Stand tó dára jùlọ {score} · Ìgbì {wave}',
  'settings.restartToApply': 'BẸ̀RẸ̀ PADÀ LÁTI FI Í LÒ',
  'settings.on': 'Ó WÀ',
  'settings.off': 'KÒ SÍ',
  'settings.notAvailable': 'KÒ SÍ',
  'settings.keyboardControls': 'ÌDARÍ PÁTÁKÓ ÌKỌ̀WÉ · TẸ̀ LÁTI YÍ PADÀ',
  'settings.remapNote': 'Yan iṣẹ́ kan, lẹ́yìn náà tẹ bọ́tìnì kan. Escape ń fagilé. O lè yí ìṣípò àti kámẹ́rà padà pẹ̀lú; àwọn ọfà ṣì ń ṣípò àyàfi tí o bá yàn wọ́n fún iṣẹ́ mìíràn. C, L, Enter àti Escape kò yí padà.',
  'settings.remapPressKey': 'TẸ BỌ́TÌNÌ · {action}',
  'settings.remapDone': '{action} ti di {key} nísinsìnyí',
  'settings.remapInvalid': 'A kò lè lo bọ́tìnì yẹn fún yíyí padà.',
  'settings.resetKeys': 'DÁ ÀWỌN BỌ́TÌNÌ PADÀ',
  'settings.hudScale': 'Ìtóbi HUD',
  'settings.invertY': 'Yí kámẹ́rà Y padà (olùdarí)',
  'settings.leftStickCamera': 'Kámẹ́rà ọ̀pá òsì',
  'settings.gamepadControls': 'ÌDARÍ OLÙDARÍ · TẸ̀ LÁTI YÍ PADÀ',
  'settings.padRemapNote': 'So olùdarí kan pọ̀, yan iṣẹ́ kan, lẹ́yìn náà tẹ bọ́tìnì kan (tẹ iṣẹ́ náà lẹ́ẹ̀kan sí i tàbí Escape láti fagilé). D-pad àti àwọn àkójọpọ̀ (A láti fìdí múlẹ̀, B láti padà, Start láti dá dúró) kò yí padà. RT, L3, R3 àti Select ń pa iṣẹ́ àfikún wọn mọ́ àyàfi tí o bá yàn wọ́n.',
  'settings.padRemapPress': 'TẸ BỌ́TÌNÌ OLÙDARÍ · {action}',
  'settings.resetPad': 'DÁ OLÙDARÍ PADÀ',
  'settings.feedback': 'Èsì',
  'settings.diagnostics': 'Àyẹ̀wò ẹ̀rọ',
  'settings.betaChecklist': 'Àkójọ ìdánwò Beta',
  'settings.reportBug': 'RÒYÌN ÀṢÌṢE',
  'settings.copyReport': 'DAKỌ ÌRÒYÌN',
  'settings.downloadReport': 'GBÀ ÌRÒYÌN SÍLẸ̀',
  'settings.whatHappened': 'Kí ló ṣẹlẹ̀? Àwọn ìgbésẹ̀ láti tún un ṣe, orí, ẹ̀rọ:',
  'settings.reportCategory': 'Ẹ̀ka:',
  'settings.reportSeverity': 'Ìwọ̀n ìṣòro:',
  'settings.reportFrequency': 'Ìgbà mélòó:',
  'settings.eraseAll': 'PA GBOGBO DÁTÀ LÓRÍ Ẹ̀RỌ YÌÍ RẸ́',
  'settings.eraseConfirm': 'Ṣé kí a pa GBOGBO dátà ELAH lórí ẹ̀rọ yìí rẹ́, pẹ̀lú ìtẹ̀síwájú, ètò, orúkọ àti àtòjọ ìdènà/ìdákẹ́jẹ́ẹ́? Kọ́kọ́ kó ìfipamọ́ jáde bí ó bá yẹ. A kò lè dá a padà.',

  'a11y.title': 'Ìrọ̀rùn ìlò',
  'a11y.reducedMotion': 'Dín ìṣípò kù',
  'a11y.reducedMotionNote': 'Dídín ìṣípò kù ń rọ ìdádúró ìlù, ìṣípò díẹ̀díẹ̀, ìmọ́lẹ̀ ìjàǹbá àti ìmì kámẹ́rà.',
  'a11y.flashReduction': 'Dín ìmọ́lẹ̀ ìjàǹbá kù',
  'a11y.flashReductionNote': 'Ó ń rọ ìmọ́lẹ̀ tí ń tàn yòò. Tan án bí ìmọ́lẹ̀ tí ń tàn bá ń yọ ọ́ lẹ́nu.',
  'a11y.subtitles': 'Àkọlé ìsàlẹ̀',
  'a11y.subtitlesNote': 'Àkọlé ìsàlẹ̀ bo ọ̀rọ̀ ìtàn àti àwọn ẹsẹ Bíbélì. Àwọn ìfihàn ìṣeré àti ìtọ́ni yóò máa hàn nígbà gbogbo.',
  'a11y.subtitleSize': 'Ìtóbi àkọlé ìsàlẹ̀',
  'a11y.subtitleNormal': 'ÌBẸ̀RẸ̀',
  'a11y.subtitleLarge': 'TÓ TÓBI',
  'a11y.subtitleXLarge': 'XL',
  'a11y.highContrast': 'HUD ìyàtọ̀ àwọ̀ gíga',
  'a11y.captions': 'Àkọlé ohùn',
  'a11y.captionsNote': 'Ó ń fi àwọn ohùn pàtàkì hàn gẹ́gẹ́ bí ọ̀rọ̀, bíi àmì olórí ọ̀tá tàbí ìkọlù tí ń bọ̀.',
  'caption.bossTell': '[{name} ń ṣetán ìkọlù líle kan]',
  'caption.incomingAttack': '[ìkọlù ń bọ̀ — yẹ̀]',
  'caption.lowHealth': '[ìlera ti dín kù]',
  'caption.objectiveComplete': '[èrò náà ti parí]',
  'caption.checkpoint': '[o ti dé ibi ìdúró]',
  'caption.horn': '[ìpè ogun dún]',
  'caption.speakerLine': '{speaker}: {line}',
  'announce.paused': 'Erè náà ti dúró díẹ̀',
  'announce.resumed': 'Erè náà ti tẹ̀síwájú',
  'announce.objective': 'Èrò: {objective}',
  'announce.wave': 'Ìgbì {wave} ti bẹ̀rẹ̀',
  'announce.bossPhase': '{name}, ìpele {phase}',
  'announce.controllerConnected': 'Olùdarí ti sopọ̀',
  'announce.controllerDisconnected': 'Olùdarí ti yà — erè náà ti dúró díẹ̀',
  'announce.levelUnlocked': 'Ìpele {level} ti ṣí',
  'announce.bossIntro': '{name} ń bọ̀ — wo àmì ìkìlọ̀, yẹ̀ sílẹ̀ tàbí dènà',
  'announce.lowHealth': 'Ìlera ti dín kù — wá ààbò tàbí gba ìwòsàn',
  'announce.victory': 'Ìṣẹ́gun. Ìpele {level} ti parí',
  'announce.defeat': 'O ti ṣubú. Dìde padà nígbà tí o bá ṣetán',
  'pause.objective': 'Èrò: {objective}',
  'pause.controls': 'Ìṣípò {forward}{left}{back}{right} · Kámẹ́rà {cameraLeft}/{cameraRight} · Ìkọlù {attack} · Kànnàkànnà {sling} · Yẹ̀ {dodge} · Dènà {parry}',
  'pause.noObjective': 'Èrò: dúró ṣinṣin kí o sì retí ìtọ́ni tó ń bọ̀.',
  'hazard.heat': 'Ooru ìléru! Jáde kúrò nínú ọ̀nà tí ń tàn náà.',
  'hazard.glory': 'Ọ̀nà ògo: Ẹ̀mí ń pọ̀ sí i nígbà tí o bá dúró nínú ìmọ́lẹ̀.',
  'storage.failed': 'Browser yìí kò lè pa ìtẹ̀síwájú rẹ mọ́. Fi save rẹ ránṣẹ́ láti Settings kí o tó tì í.',
  'remap.reserved': 'Bọ́tìnì yẹn wà fún ìdarí tí kò yí padà. Yan ẹlòmíràn.',
  'settings.touchSouthpawLarge': 'ÒSÌ + ŃLÁ',
  'settings.refreshDiagnostics': 'TÚN ÀYẸ̀WÒ ṢE',
  'settings.betaPrivacyNote': 'Kò sí ohun tí a fi ránṣẹ́ fúnra rẹ̀. Da ìròyìn kọ tàbí gbà á, kí o sì pín in pẹ̀lú ẹgbẹ́ Blossom fúnra rẹ.',
  'a11y.closeLeaderboard': 'Pa àtòjọ àmì náà dé',

  // DRAFT Yorùbá confirm/flash/caption/announce copy — review required.
  'dialog.cancel': 'Fagilé',
  'a11y.flashWarningTitle': 'Ìkìlọ̀ ìmọ́lẹ̀ tí ń tàn',
  'a11y.flashWarning': 'ELAH ní ìmọ́lẹ̀ tí ń tàn yòò àti ìmọ́lẹ̀ tí ń yára ṣípò, èyí tí ó lè nípa lórí àwọn ènìyàn tí ìmọ́lẹ̀ tí ń tàn ń yọ lẹ́nu. O lè tan Dín Ìmọ́lẹ̀ Ìjàǹbá Kù nísinsìnyí, tàbí kí o yí i padà ní Ètò nígbà mìíràn.',
  'caption.bossPhase': '[{name} — ìpele {phase}]',
  'caption.angelRescue': '[ìgbàlà áńgẹ́lì]',
  'caption.spiritReady': '[Ẹ̀mí ti ṣetán]',
  'caption.featUnlocked': '[àṣeyọrí ti ṣí: {name}]',
  'caption.blessing': '[o ti gba ìbùkún: {name}]',
  'caption.parry': '[ìdènà pípé]',
  'caption.executeReady': '[ọ̀tá ti ṣeé kọlù — parí ìjà náà]',
  'caption.combo': '[ìlù lẹ́sẹ̀sẹ̀ ×{count}]',
  'announce.checkpoint': 'Ibi ìdúró: {name}',
  'announce.objectiveComplete': 'Èrò náà ti parí',
  'announce.angelRescue': 'Ìgbàlà áńgẹ́lì — o ti gba ìwòsàn',
  'announce.spiritReady': 'Ẹ̀mí ti ṣetán',
  'announce.featUnlocked': 'Àṣeyọrí ti ṣí: {name}',
  'announce.blessing': 'O ti gba ìbùkún: {name}',
  'announce.executeReady': 'Ọ̀tá ti ṣeé kọlù — parí ìjà náà nísinsìnyí',
  'announce.endlessOver': 'Ìrìn náà ti parí. Àmì {score}, ìgbì {wave}',

  // DRAFT Yorùbá leaderboard copy — delight / native-speaker review required.
  'leaderboard.button': 'GBỌ̀NGÀN ÀWỌN AKÍKANJÚ · ÌTÒ WỌN',
  'leaderboard.title': 'GBỌ̀NGÀN ÀWỌN AKÍKANJÚ',
  'leaderboard.tabKills': 'Ọ̀TÁ TÍ A ṢẸ́GUN JÙLỌ',
  'leaderboard.tabSpeed': 'ÌSÁRÉ KÍÁKÍÁ',
  'leaderboard.loading': 'À ń gbé ìtàn àwọn akíkanjú wọlé…',
  'leaderboard.empty': 'Kò sí akíkanjú tí a kọ sílẹ̀ síbẹ̀. Jẹ́ ẹni àkọ́kọ́!',
  'leaderboard.unavailable': 'Ìtàn náà kò sí ní ìsinsìnyí — server náà gbọ́dọ̀ máa ṣiṣẹ́ níbí.',
  'leaderboard.kills': 'ọ̀tá {count} tí a ṣẹ́gun',

  // DRAFT Yorùbá level-card state words — delight / native-speaker
  // review required (see docs/YORUBA-REVIEW.md, level-card section).
  'level.card': 'Ìpele {level}: {name}, {place}',
  'level.completed': 'ó ti parí',
  'level.locked': 'ó ti sé',
  'level.lockedFinishFirst': 'ó ti sé — parí Ìpele {level} ní àkọ́kọ́',
  'level.selected': 'tí a ti yàn',
  'level.finishLevel': 'Parí Ìpele {level}',
  'level.lockedTitle': 'ÌPELE {level} · Ó TI SÉ',
  'level.lockedText': 'Ìpele {level} yóò ṣí nígbà tí o bá parí {name} (Ìpele {prev}).',
  'level.back': 'PADÀ SẸ́YÌN',

  // DRAFT Yorùbá framing (docs/YORUBA-REVIEW.md); placeholders stay as-is.
  'story.sequence': 'APÁ {n} NÍNÚ {total}',
  'story.seqTag': 'APÁ {n}/{total} · ',
  'story.verseRef': 'Ìwé Mímọ́ · {ref}',
  'announce.sequence': 'Apá {n} nínú {total}: {title}',
  'boss.introTell': 'Wo ìyípo àmì náà bí ó ṣe ń súnmọ́ — yẹ̀ tàbí dènà ìkọlù náà.',
  'boss.phase': '{name} · ÌPELE {phase}',
  'boss.phase2Tell': 'Ó ń tẹ̀ síwájú púpọ̀ — wo àmì ìkìlọ̀ náà.',
  'boss.phase3Tell': 'Ìbínú ìkẹyìn — yẹ̀, dènà, parí ìjà náà.',
  'hud.sprint': 'SÁ KÍÁKÍÁ',
  'hud.hide': 'FARAPAMỌ́',
  'hud.roll': 'YÍPO',
  'hud.stamina': 'AGBÁRA ÌSÁ',
};

export const STRINGS = Object.freeze({ en: Object.freeze(en), yo: Object.freeze(yo) });

/**
 * Normalise any stored / browser / user-supplied locale tag to a
 * supported locale. Unknown, empty, or non-string input falls back to
 * English — never throws, so a corrupt settings value cannot break boot.
 * Accepts e.g. 'yo', 'yo-NG', 'YO_ng', 'Yorùbá', 'en-US'.
 */
export function normalizeLocale(input) {
  if (typeof input !== 'string') return DEFAULT_LOCALE;
  const tag = input.trim().toLowerCase().replace(/_/g, '-');
  if (!tag) return DEFAULT_LOCALE;
  if (tag === 'yoruba' || tag === 'yorùbá' || tag.startsWith('yo-') || tag === 'yo') return 'yo';
  if (tag === 'english' || tag.startsWith('en-') || tag === 'en') return 'en';
  return DEFAULT_LOCALE;
}

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

function interpolate(template, params) {
  if (!params || typeof params !== 'object') return template;
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, name) => {
    if (!has(params, name)) return whole; // missing param stays visible, not blank
    const value = params[name];
    if (value === null || value === undefined) return whole;
    return String(value);
  });
}

/**
 * Look up `key` in `locale`, falling back locale → English → the key
 * itself. A missing/blank Yorùbá draft therefore shows English rather
 * than a blank button, and a wholly unknown key is obvious in QA.
 * Prototype keys ('__proto__', 'constructor', …) are treated as unknown.
 */
export function translate(locale, key, params) {
  if (typeof key !== 'string' || !key) return '';
  const loc = normalizeLocale(locale);
  const table = STRINGS[loc];
  const raw = has(table, key) && typeof table[key] === 'string' && table[key] !== ''
    ? table[key]
    : has(STRINGS.en, key) && typeof STRINGS.en[key] === 'string' && STRINGS.en[key] !== ''
      ? STRINGS.en[key]
      : key;
  return interpolate(raw, params);
}

/** Convenience binder: const t = createTranslator(settings.lang); t('menu.levels') */
export function createTranslator(locale) {
  const loc = normalizeLocale(locale);
  const t = (key, params) => translate(loc, key, params);
  t.locale = loc;
  t.meta = LOCALE_META[loc];
  return t;
}

/** Keys present in English but missing/blank in `locale` (sorted). */
export function missingKeys(locale) {
  const loc = normalizeLocale(locale);
  return Object.keys(STRINGS.en)
    .filter((key) => !has(STRINGS[loc], key) || typeof STRINGS[loc][key] !== 'string' || STRINGS[loc][key] === '')
    .sort();
}

/**
 * Coverage is about key presence only. 100% here does NOT mean the
 * Yorùbá is reviewed — `draft` stays true until delight signs off.
 */
export function coverage(locale) {
  const loc = normalizeLocale(locale);
  const total = Object.keys(STRINGS.en).length;
  const missing = missingKeys(loc);
  const translated = total - missing.length;
  return {
    locale: loc,
    total,
    translated,
    missing,
    percent: total === 0 ? 100 : Math.round((translated / total) * 1000) / 10,
    draft: LOCALE_META[loc].draft,
  };
}

/** Locale-aware number formatting with a safe fallback (never throws). */
export function formatNumber(locale, value) {
  const loc = normalizeLocale(locale);
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat(LOCALE_META[loc].intlLocale).format(n);
  } catch {
    return String(n);
  }
}
