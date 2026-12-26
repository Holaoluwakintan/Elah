// ELAH PWA boot: service-worker registration with an explicit update
// prompt, and the install prompt. Extracted from an inline <script> in
// index.html (Phase 9) so the CSP can drop script 'unsafe-inline', and so
// the deferred install event actually reaches the button handler (the old
// inline script kept it in a page-local variable while game.js read
// window._deferredInstall, so INSTALL silently did nothing).
(function () {
  'use strict';
  var native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  // §95 pre-importmap browsers/WebViews (Chrome/WebView <89, Safari
  // <16.4) cannot resolve the module graph; the 20s watchdog offered
  // Repair, which deletes the offline copy and reloads into the same
  // failure. Say so immediately, with the remedy, and stop: no
  // watchdog, install prompt or service worker on a dead shell.
  var importMaps = !!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('importmap'));
  if (!importMaps) {
    var showUnsupported = function () {
      var loading = document.getElementById('loading');
      var bar = document.createElement('div');
      bar.id = 'elah-unsupported';
      bar.setAttribute('role', 'alert');
      bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:4100;background:#241708;color:#ffe9bd;border:1px solid #c9973f;border-radius:12px;padding:14px;font:14px system-ui,sans-serif;text-align:center';
      bar.textContent = 'This browser is too old to run ELAH. Please update your browser' + (native ? ' or Android System WebView' : '') + ', or open ELAH in a current browser. Your save is kept on this device.';
      document.body.appendChild(bar);
      if (loading) loading.classList.remove('show');
    };
    if (document.body) showUnsupported();
    else document.addEventListener('DOMContentLoaded', showUnsupported);
    return;
  }
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || window.navigator.standalone === true; // §65 manifest prefers fullscreen

  // ---- install prompt -------------------------------------------------
  var deferredInstall = null;
  // Banners must never cover touch controls mid-battle: queue until the
  // HUD is hidden (menu/title); paused is a modal and blocks banners.
  var bannerSeq = 0;
  var desiredBanners = new Map(); // banner -> priority (update > install)
  var bannerTimer = null;
  var bannerObserver = null;
  function bannerPriority(banner) { return banner && banner.id === 'update-banner' ? 2 : 1; }
  var bannerReturnFocus = null;
  function hideBanner(banner) {
    if (!banner) return;
    if (banner.contains && document.activeElement && banner.contains(document.activeElement)) {
      // §68 return focus to where the player was, not <body>.
      var rotate = document.getElementById('rotate');
      if (bannerReturnFocus && document.contains(bannerReturnFocus) && !bannerReturnFocus.closest('[inert]')) bannerReturnFocus.focus({ preventScroll: true });
      else if (rotate && window.matchMedia('(orientation: portrait) and (pointer: coarse)').matches) rotate.focus({ preventScroll: true }); /* §85 portrait cover: focus the rotate prompt, not body */
      else document.activeElement.blur();
    }
    banner.classList.add('hidden');
    if (!document.querySelector('.pwa-banner:not(.hidden)')) document.body.classList.remove('elah-banner-open');
  }
  function renderBanners() {
    bannerTimer = null;
    if (!desiredBanners.size) { // §99 observer must not wake on gameplay class mutations all session
      if (bannerObserver) { bannerObserver.disconnect(); bannerObserver = null; }
      return;
    }
    if (document.hidden) return; // visibilitychange resumes below
    var hud = document.getElementById('hud');
    var blocked = document.querySelector('.screen.show:not(#menu):not(#title), #cinema-overlay, #mp-modal:not(.hidden), #lb-modal:not(.hidden)') || window.matchMedia('(orientation: portrait) and (pointer: coarse)').matches;
    var safe = !blocked && (!hud || hud.classList.contains('hidden'));
    var winner = null;
    desiredBanners.forEach(function (pri, banner) { if (!winner || pri > desiredBanners.get(winner)) winner = banner; });
    desiredBanners.forEach(function (pri, banner) {
      if (safe && banner === winner) {
        if (banner.classList.contains('hidden') && document.activeElement && !banner.contains(document.activeElement)) bannerReturnFocus = document.activeElement;
        banner.classList.remove('hidden');
        document.body.classList.add('elah-banner-open'); // §68 reserve space above menu/title controls
      } else hideBanner(banner);
    });
    // §98 no perpetual 1s poll while a banner is desired: screen/HUD/
    // modal class changes (the only inputs that can flip `safe`) are
    // observed directly; the timer remains only as a fallback where
    // MutationObserver is unavailable.
    if (!bannerObserver && typeof MutationObserver !== 'undefined' && document.body) {
      bannerObserver = new MutationObserver(function (records) {
        for (var i = 0; i < records.length; i++) {
          var t = records[i].target;
          if (t && t.matches && t.matches('.screen, #hud, #cinema-overlay, #mp-modal, #lb-modal')) { queueRender(); return; }
        }
      });
      bannerObserver.observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
    }
    if (!bannerObserver) bannerTimer = setTimeout(renderBanners, 1000);
  }
  function queueRender() { if (!bannerTimer && !document.hidden) bannerTimer = setTimeout(renderBanners, 0); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) queueRender(); });
  var portraitMq = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
  if (portraitMq.addEventListener) portraitMq.addEventListener('change', queueRender); /* §85 hide banner promptly on rotate, not up to 1s later */
  function cancelBanner(banner) {
    if (!banner) return;
    banner.dataset.elahBannerToken = String(++bannerSeq);
    desiredBanners.delete(banner);
    hideBanner(banner);
    queueRender();
  }
  function showWhenSafe(banner) {
    if (!banner) return;
    banner.dataset.elahBannerToken = String(++bannerSeq);
    desiredBanners.set(banner, bannerPriority(banner));
    queueRender();
  }
  var installBanner = document.getElementById('pwa-banner');
  var installBtn = document.getElementById('pwa-install-btn');
  var dismissBtn = document.getElementById('pwa-dismiss-btn');
  function dismissedRecently() {
    try {
      var at = Number(localStorage.getItem('elah-pwa-dismissed-at') || 0);
      var age = Date.now() - at;
      // A future timestamp (clock was set ahead, then corrected) has a
      // negative age and would suppress the prompt forever.
      if (at && age >= 0 && age < 30 * 24 * 60 * 60 * 1000) return true;
      // Legacy permanent-dismiss flag from earlier builds: honour it once,
      // then let the 30-day rule above take over.
      return localStorage.getItem('elah-pwa-dismissed') === '1' && !at;
    } catch (e) { return false; }
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstall = e;
    if (!native && !standalone && !dismissedRecently()) showWhenSafe(installBanner);
  });
  // §74 iOS Safari has no beforeinstallprompt: manual Share guidance
  // on the same banner (same safe-surface queue, dismissal, focus and
  // gamepad behaviour). Non-Safari/in-app iOS browsers cannot add to
  // the home screen, so they are told to open Safari first. The mode
  // flag lets applyLanguage() pick the right localised note instead
  // of overwriting guidance with the generic install note.
  var ua = navigator.userAgent || '';
  var isIos = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isIosSafari = isIos && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Instagram|Line\//.test(ua);
  if (isIos && !native && !standalone && !dismissedRecently() && installBanner) {
    installBanner.dataset.elahInstallMode = isIosSafari ? 'ios-safari' : 'ios-other';
    var note = document.getElementById('pwa-install-note');
    if (note) note.textContent = isIosSafari
      ? 'Tap Share, then Add to Home Screen, for a home-screen icon; downloaded levels keep working offline'
      : 'Open ELAH in Safari, then tap Share and Add to Home Screen to install';
    if (installBtn) installBtn.textContent = 'GOT IT';
    showWhenSafe(installBanner);
  }
  var installPrompting = false;
  function snoozeInstall() {
    try {
      localStorage.setItem('elah-pwa-dismissed-at', String(Date.now()));
      localStorage.removeItem('elah-pwa-dismissed');
    } catch (e) { /* private mode */ }
  }
  window.addEventListener('appinstalled', function () {
    deferredInstall = null;
    installPrompting = false;
    cancelBanner(installBanner);
  });
  if (installBtn) installBtn.addEventListener('click', function () {
    if (installPrompting) return; /* §84 extra clicks while the native prompt is pending do nothing */
    if (!deferredInstall) {
      // Guidance acknowledgement counts as dismissal (30-day rule),
      // so iOS players are not nagged every launch.
      cancelBanner(installBanner);
      snoozeInstall();
      return;
    }
    var promptEvent = deferredInstall;
    var promptFailed = function () { /* §90 failure is not dismissal, and beforeinstallprompt will not refire: keep a manual path */
      installPrompting = false;
      if (installBanner) { installBanner.dataset.elahInstallMode = 'manual'; var note = document.getElementById('pwa-install-note'); if (note) note.textContent = 'Install from your browser menu: choose Install app or Add to Home Screen'; if (installBtn) installBtn.textContent = 'GOT IT'; showWhenSafe(installBanner); }
    };
    deferredInstall = null;
    installPrompting = true;
    var prompted;
    try { prompted = promptEvent.prompt(); } catch (e) { promptFailed(); return; } /* §82 failed prompt is not a dismissal: no 30-day timestamp */
    if (prompted && prompted.catch) prompted.catch(promptFailed);
    promptEvent.userChoice.then(function (choice) {
      installPrompting = false;
      cancelBanner(installBanner);
      if (choice && choice.outcome === 'accepted') {
        document.dispatchEvent(new CustomEvent('elah:installed'));
      } else if (choice && choice.outcome === 'dismissed') {
        snoozeInstall(); /* §84 native dismissal snoozes like the banner dismiss button */
      }
    }).catch(promptFailed);
  });
  if (dismissBtn) dismissBtn.addEventListener('click', function () {
    cancelBanner(installBanner);
    try {
      localStorage.setItem('elah-pwa-dismissed-at', String(Date.now()));
      localStorage.removeItem('elah-pwa-dismissed');
    } catch (e) { /* private mode */ }
  });


  window.addEventListener('storage', function (e) { /* §85 another tab snoozed install: honour it here too */
    if ((e.key === 'elah-pwa-dismissed-at' || e.key === 'elah-pwa-dismissed' || e.key === null) && dismissedRecently() && !installPrompting) cancelBanner(installBanner);
  });

  // ---- boot watchdog + precache heal (§68) ---------------------------
  // If a precache entry was evicted, game.js may never execute and the
  // loading screen would sit forever. This classic script is independent
  // of the module graph, so it can offer recovery.
  setTimeout(function () {
    if (document.documentElement.dataset.elahBooted) return;
    var loading = document.getElementById('loading');
    if (!loading || !loading.classList.contains('show')) return;
    if (document.getElementById('elah-boot-recovery')) return;
    if (document.getElementById('recovery-message') || loading.getAttribute('role') === 'alertdialog') return; // §83 game recovery already owns this failure
    var bar = document.createElement('div');
    bar.id = 'elah-boot-recovery';
    bar.setAttribute('role', 'alert');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:4100;background:#241708;color:#ffe9bd;border:1px solid #c9973f;border-radius:12px;padding:14px;font:14px system-ui,sans-serif;text-align:center';
    bar.innerHTML = 'ELAH is taking unusually long to start. Your save is kept in this browser.<br>' +
      '<button id="elah-boot-reload" style="margin:10px 6px 0;padding:10px 18px;min-height:44px">Reload</button>' +
      '<button id="elah-boot-repair" style="margin:10px 6px 0;padding:10px 18px;min-height:44px">Repair offline copy</button>';
    document.body.appendChild(bar);
    document.getElementById('elah-boot-reload').addEventListener('click', function () { location.reload(); });
    document.getElementById('elah-boot-repair').addEventListener('click', function () {
      var done = function () { location.reload(); };
      if (navigator.onLine === false) { /* §88 deleting the shell offline leaves no shell at all */
        bar.firstChild.textContent = 'ELAH is taking unusually long to start. Reconnect to the internet first, then repair the offline copy. Your save is kept in this browser.';
        document.getElementById('elah-boot-repair').textContent = 'Reconnect first';
        return;
      }
      var probe = function () { /* §90 onLine true on captive portal/dead host: prove a replacement shell is fetchable before deleting the only copy */
        var bust = '?elah-repair-probe=' + Date.now();
        return Promise.all([
          fetch('./sw.js' + bust, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }),
          fetch('./index.html' + bust, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; })
        ]).then(function (texts) { return /PRECACHE/.test(texts[0]) && /ELAH/.test(texts[1]); }).catch(function () { return false; });
      };
      var unregister = function () {
        if (!('serviceWorker' in navigator) || !navigator.serviceWorker.getRegistration) return Promise.resolve();
        return navigator.serviceWorker.getRegistration().then(function (reg) { return reg ? reg.unregister() : false; }).catch(function () {});
      };
      var proceed = function () {
      if (!window.caches) return unregister().then(done, done);
      // Clear only this scope's caches (same injective suffix as sw.js).
      var scope = 's00002f';
      try { scope = 's' + [...new URL('.', location.href).pathname].map(function (ch) { return ch.codePointAt(0).toString(16).padStart(6, '0'); }).join(''); } catch (e) {}
      unregister().then(function () { return caches.keys(); }).then(function (keys) {
        return Promise.all(keys.filter(function (k) { return new RegExp('^elah-.+-' + scope + '$').test(k); }).map(function (k) { return caches.delete(k); }));
      }).then(done, done);
      };
      probe().then(function (ok) {
        if (!ok) {
          bar.firstChild.textContent = 'ELAH is taking unusually long to start. The game server could not be reached, so your offline copy was kept. Reconnect, then repair. Your save is kept in this browser.';
          document.getElementById('elah-boot-repair').textContent = 'Reconnect first';
          return;
        }
        proceed();
      });
    });
  }, 20000);

  // ---- service worker + update prompt ---------------------------------
  // Native shell: assets are already local and versioned with the app;
  // a service worker there can only trap players on a stale bundle.
  if (native || !('serviceWorker' in navigator)) return;
  var updateBanner = document.getElementById('update-banner');
  var updateBtn = document.getElementById('update-reload-btn');
  var updateDismiss = document.getElementById('update-dismiss-btn');
  var waitingWorker = null;
  var dismissedWorker = null;
  var appliedUpdate = false;
  var appliedReofferTimer = null;
  var reloading = false;
  var hadController = !!navigator.serviceWorker.controller;
  var updateInitiated = false;
  function offerUpdate(worker) {
    if (worker === dismissedWorker) return;
    if (worker === waitingWorker && updateBanner && !updateBanner.classList.contains('hidden')) return;
    waitingWorker = worker;
    showWhenSafe(updateBanner);
  }
  // One global controllerchange handler: if another tab accepts the
  // update, this tab's controller and cache swap underneath it. The
  // accepting tab reloads once; every other tab is offered a reload
  // banner when safe instead of silently mixing old JS with new assets.
  // First-install claim (no prior controller) is not an update.
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (reloading) return;
    if (updateInitiated) { reloading = true; location.reload(); return; }
    if (!hadController) { hadController = true; return; }
    waitingWorker = null;
    dismissedWorker = null;
    appliedUpdate = true; // new worker already controls this page (§62)
    showWhenSafe(updateBanner);
  });
  if (updateBtn) updateBtn.addEventListener('click', function () {
    if (!waitingWorker || waitingWorker.state === 'redundant') { location.reload(); return; }
    updateInitiated = true;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(function () { if (!reloading) { reloading = true; location.reload(); } }, 3000);
  });
  if (updateDismiss) updateDismiss.addEventListener('click', function () {
    // Dismissing a waiting worker keeps playing this version; it applies
    // on the next full restart (all tabs closed), never mid-battle. If
    // another tab already applied it underneath this page, dismissal can
    // only snooze: re-offer so old JS is not mixed with new assets for
    // the whole session (§62).
    dismissedWorker = waitingWorker; cancelBanner(updateBanner);
    if (appliedUpdate && !appliedReofferTimer) {
      appliedReofferTimer = setTimeout(function () {
        appliedReofferTimer = null;
        if (appliedUpdate) showWhenSafe(updateBanner);
      }, 60000);
    }
  });
  var registration = null;
  var registering = false;
  var registerRetryTimer = null;
  var updateInterval = null;
  var registerAttempts = 0;
  var lastUpdateCheck = 0;
  function watchInstalling(worker) {
    if (!worker) return;
    worker.addEventListener('statechange', function () {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker);
    });
    if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker);
  }
  var lastHealPost = 0;
  function maybeHealPrecache(reg) {
    // §96 heal was single-shot at register(): loading offline with an
    // evicted precache entry then reconnecting never re-healed until a
    // full reload. Re-post after a clean update check, throttled.
    if (!reg || reg.waiting || reg.installing || !navigator.serviceWorker.controller) return;
    var t = Date.now();
    if (t - lastHealPost < 60000) return;
    lastHealPost = t;
    try { navigator.serviceWorker.controller.postMessage({ type: 'ELAH_HEAL_PRECACHE' }); } catch (e) {}
  }
  function updateCheckEligible() { /* §102 initial register check shares metered/safe-surface guards */
    if (document.hidden) return false;
    var conn = navigator.connection;
    if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return false;
    var hud = document.getElementById('hud');
    if (document.querySelector('.screen.show:not(#menu):not(#title), #cinema-overlay, #mp-modal:not(.hidden), #lb-modal:not(.hidden)') || (hud && !hud.classList.contains('hidden'))) return false;
    return true;
  }
  function checkForUpdate() {
    if (!registration) return;
    // §99 a changed worker precaches ~4MB raw and hashes every file:
    // never mid-battle, in a hidden tab, or on Save-Data/2G (music
    // already respects metered data). The banner cannot show until a
    // safe surface anyway; focus/visibility hooks retry there, and
    // lastUpdateCheck is stamped only when a check actually runs.
    if (!updateCheckEligible()) return;
    var t = Date.now();
    if (t - lastUpdateCheck < 60000) return;
    lastUpdateCheck = t;
    var reg = registration;
    reg.update().then(function () {
      watchInstalling(reg.installing);
      if (reg.waiting && navigator.serviceWorker.controller) { offerUpdate(reg.waiting); return; }
      maybeHealPrecache(reg); // §96 reconnect/focus now re-heals, not only first register
    }).catch(function () { lastUpdateCheck = 0; }); // offline failure must not throttle the online retry
  }
  function register() {
    if (registration || registering) return; // online + stale retry must not double-register (§62)
    registering = true;
    lastRegisterAttempt = Date.now();
    if (registerRetryTimer) { clearTimeout(registerRetryTimer); registerRetryTimer = null; }
    navigator.serviceWorker.register('./sw.js').then(function (reg) {
      registering = false;
      if (registration) return;
      registration = reg;
      registerAttempts = 0;
      watchInstalling(reg.installing);
      reg.addEventListener('updatefound', function () { watchInstalling(reg.installing); });
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      else if (!reg.installing && navigator.serviceWorker.controller && updateCheckEligible()) { /* §102 deferred idle registration can land mid-battle/on Save-Data; focus/online retries */
        // §70 recheck for an update first: healing solely because no
        // worker was waiting/installing at register() time could add a
        // newer build's files into this build's cache and mix shells.
        lastUpdateCheck = Date.now();
        reg.update().then(function () {
          if (registration !== reg) return;
          watchInstalling(reg.installing);
          if (reg.waiting && navigator.serviceWorker.controller) { offerUpdate(reg.waiting); return; }
          maybeHealPrecache(reg);
        }).catch(function () { lastUpdateCheck = 0; }); // failed check: do not heal blind
      }
      if (!updateInterval) updateInterval = setInterval(checkForUpdate, 60 * 60 * 1000);
    }).catch(function () {
      registering = false;
      registerAttempts += 1;
      if (registerAttempts <= 5 && !registerRetryTimer) {
        registerRetryTimer = setTimeout(function () { registerRetryTimer = null; register(); },
          Math.min(60000, 2000 * Math.pow(2, registerAttempts - 1)));
      }
    });
  }
  var lastRegisterAttempt = 0;
  var registerDeferStarted = 0;
  function initialRegisterEligible() { /* §110 every initial-registration path shares the §106/§107 guard: focus/pageshow/visibility/online must not precache ~4MB mid-battle or on Save-Data/2G */
    if (updateCheckEligible()) return true;
    var conn = navigator.connection;
    var metered = conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''));
    var hudEl = document.getElementById('hud');
    var busy = metered || (hudEl && !hudEl.classList.contains('hidden')) || document.querySelector('.screen.show:not(#menu):not(#title), #cinema-overlay, #mp-modal:not(.hidden), #lb-modal:not(.hidden)');
    // The 60s fallback overrides only hidden/idle waits, never busy.
    return !busy && registerDeferStarted && Date.now() - registerDeferStarted >= 60000;
  }
  function checkOrRegister() { /* §85 after the boot retry budget, returning to the tab retries registration (throttled), not only online/reload */
    if (registration) { checkForUpdate(); return; }
    if (registering || registerRetryTimer) return;
    if (!initialRegisterEligible()) return;
    if (Date.now() - lastRegisterAttempt < 60000) return;
    registerAttempts = 0;
    register();
  }
  window.addEventListener('online', function () { if (!registration) { if (initialRegisterEligible()) register(); } else checkForUpdate(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkOrRegister(); });
  window.addEventListener('pageshow', checkOrRegister);
  window.addEventListener('focus', checkOrRegister);
  function deferredRegister() {
    // §106 initial install precaches ~4MB raw with per-file hashing:
    // the idle timeout could fire mid-battle for a fast starter, and
    // the §99/§102 guard covered only the update check. Retry on a
    // safe surface, with a 60s fallback so offline readiness is kept.
    if (!registerDeferStarted) registerDeferStarted = Date.now();
    var attempt = function () {
      if (registration || registering) return;
      if (!initialRegisterEligible()) { setTimeout(attempt, 5000); return; }
      register();
    };
    if (window.requestIdleCallback) requestIdleCallback(attempt, { timeout: 5000 });
    else setTimeout(attempt, 1500);
  }
  if (document.readyState === 'complete') deferredRegister();
  else window.addEventListener('load', deferredRegister);
})();
