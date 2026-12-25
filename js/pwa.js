// ELAH PWA boot: service-worker registration with an explicit update
// prompt, and the install prompt. Extracted from an inline <script> in
// index.html (Phase 9) so the CSP can drop script 'unsafe-inline', and so
// the deferred install event actually reaches the button handler (the old
// inline script kept it in a page-local variable while game.js read
// window._deferredInstall, so INSTALL silently did nothing).
(function () {
  'use strict';
  var native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  // ---- install prompt -------------------------------------------------
  var deferredInstall = null;
  // Banners must never cover touch controls mid-battle: queue until the
  // HUD is hidden (menu/title/win) or the game is paused.
  var bannerSeq = 0;
  function cancelBanner(banner) {
    if (!banner) return;
    banner.dataset.elahBannerToken = String(++bannerSeq);
    banner.classList.add('hidden');
  }
  function showWhenSafe(banner) {
    if (!banner) return;
    var token = String(++bannerSeq);
    banner.dataset.elahBannerToken = token;
    (function poll() {
      if (banner.dataset.elahBannerToken !== token) return; // dismissed/installed/superseded
      var hud = document.getElementById('hud');
      var paused = document.getElementById('paused');
      var blocked = document.querySelector('.screen.show:not(#paused):not(#menu):not(#title), #cinema-overlay, #mp-modal:not(.hidden), #lb-modal:not(.hidden)') || window.matchMedia('(orientation: portrait) and (pointer: coarse)').matches;
      var safe = !blocked && (!hud || hud.classList.contains('hidden') || (paused && paused.classList.contains('show')));
      if (safe) banner.classList.remove('hidden'); else banner.classList.add('hidden');
      setTimeout(poll, 1000);
    })();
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
  window.addEventListener('appinstalled', function () {
    deferredInstall = null;
    cancelBanner(installBanner);
  });
  if (installBtn) installBtn.addEventListener('click', function () {
    if (!deferredInstall) { cancelBanner(installBanner); return; }
    var promptEvent = deferredInstall;
    deferredInstall = null;
    promptEvent.prompt();
    promptEvent.userChoice.then(function (choice) {
      cancelBanner(installBanner);
      if (choice && choice.outcome === 'accepted') {
        document.dispatchEvent(new CustomEvent('elah:installed'));
      }
    }).catch(function () { cancelBanner(installBanner); });
  });
  if (dismissBtn) dismissBtn.addEventListener('click', function () {
    cancelBanner(installBanner);
    try {
      localStorage.setItem('elah-pwa-dismissed-at', String(Date.now()));
      localStorage.removeItem('elah-pwa-dismissed');
    } catch (e) { /* private mode */ }
  });

  // ---- service worker + update prompt ---------------------------------
  // Native shell: assets are already local and versioned with the app;
  // a service worker there can only trap players on a stale bundle.
  if (native || !('serviceWorker' in navigator)) return;
  var updateBanner = document.getElementById('update-banner');
  var updateBtn = document.getElementById('update-reload-btn');
  var updateDismiss = document.getElementById('update-dismiss-btn');
  var waitingWorker = null;
  var dismissedWorker = null;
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
    showWhenSafe(updateBanner);
  });
  if (updateBtn) updateBtn.addEventListener('click', function () {
    if (!waitingWorker) { location.reload(); return; }
    updateInitiated = true;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  });
  if (updateDismiss) updateDismiss.addEventListener('click', function () {
    // Dismissing keeps playing this version; the update applies on the
    // next full restart (all tabs closed), never mid-battle.
    dismissedWorker = waitingWorker; cancelBanner(updateBanner);
  });
  function register() {
    navigator.serviceWorker.register('./sw.js').then(function (reg) {
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', function () {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(installing);
        });
      });
      // Long sessions (installed PWA left open) still learn about updates.
      setInterval(function () { reg.update().catch(function () {}); }, 60 * 60 * 1000);
    }).catch(function () { /* offline support is progressive enhancement */ });
  }
  // Deferred until after load + idle so precaching never competes with
  // first paint / hero download.
  window.addEventListener('load', function () {
    if (window.requestIdleCallback) requestIdleCallback(register, { timeout: 5000 });
    else setTimeout(register, 1500);
  });
})();
