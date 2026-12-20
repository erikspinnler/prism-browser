/*
  Prism – Datenschutz-Modi
  ------------------------
  Was Prism beim Beenden löscht und was es behält. Drei Modi und beliebige eigene Kombinationen:

    Null    wie Chrome/Edge: nichts wird gelöscht, Tracking-Schutz Normal, keine Sperren,
            Cookie-Banner werden nicht abgelehnt
    Normal  wie Brave: nichts wird gelöscht, dazu strenger Tracking-Schutz, nur HTTPS,
            Global Privacy Control, Cookie-Banner ablehnen, Standort und Benachrichtigungen blockiert
    Ultra   alles wird beim Beenden gelöscht (so war Prism bis 0.8.0), dazu jeder Schutz an
            (zusätzlich Kamera und Mikrofon blockiert)
  Erkannt wird der Modus an den Lösch- und den Schutz-Einstellungen zusammen.
  In den Einstellungen heisst ein eingeschalteter Schalter „wird behalten“ (also clear = false).

  Gespeichert wird direkt in Firefox' eigenen Einstellungen (privacy.clearOnShutdown_v2.*), damit
  Firefox selbst beim Beenden löscht. Tabs merkt sich Prism selbst (features.restoreTabs in prism.theme,
  siehe prism.cfg). Der gewählte Modus steht in prism.privacy.mode (null | normal | ultra | custom).

  Wird von prism.cfg (Start) und den Einstellungen geladen.
*/
(function (global) {
  'use strict';
  const tr = (s, ...a) => (global.Prism && global.Prism.tr ? global.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js
  // eslint-disable-next-line no-undef
  const S = global.Services || (typeof Services !== 'undefined' ? Services : null);
  if (!S || !S.prefs) return;

  const MODE_PREF = 'prism.privacy.mode';
  const THEME_PREF = 'prism.theme';
  const V2 = 'privacy.clearOnShutdown_v2.';

  /** Die einzelnen Punkte. clear = true heisst: beim Beenden löschen. */
  const ITEMS = [
    { id: 'tabs', label: tr('Open tabs'), hint: tr('Your tabs reopen at the next start (addresses only).') },
    { id: 'history', label: tr('History and download list'), hint: tr('Visited pages (☰ → History, address bar suggestions) and the download list. The files themselves always stay.') },
    { id: 'searches', label: tr('Search and form history'), hint: tr('What you typed into search fields and forms is suggested next time.') },
    { id: 'cookies', label: tr('Cookies and logins'), hint: tr('Keeps you signed in on websites. Exceptions: the “Stay signed in” list.') },
    { id: 'cache', label: tr('Cache'), hint: tr('Cached images and files. Clearing saves space; sites load a little slower the first time.') },
  ];

  /** Pro Modus: welche Punkte beim Beenden gelöscht werden */
  const MODES = {
    null: { label: 'Null', lead: tr('Like Chrome or Edge: Prism keeps everything. Standard tracking protection, nothing else blocked.'),
      clear: { tabs: false, history: false, searches: false, cookies: false, cache: false },
      protect: { tracking: 'standard', httpsOnly: false, gpc: false, cookieBanners: false, notifications: false, geo: false, camera: false, microphone: false } },
    normal: { label: tr('Normal'), lead: tr('Like Brave: Prism keeps everything. Strict tracking protection, HTTPS only, cookie banners rejected, location and notifications blocked.'),
      clear: { tabs: false, history: false, searches: false, cookies: false, cache: false },
      protect: { tracking: 'strict', httpsOnly: true, gpc: true, cookieBanners: true, notifications: true, geo: true, camera: false, microphone: false } },
    ultra: { label: 'Ultra', lead: tr('Nothing is kept: everything is cleared on exit. Every protection is on, camera and microphone are blocked too.'),
      clear: { tabs: true, history: true, searches: true, cookies: true, cache: true },
      protect: { tracking: 'strict', httpsOnly: true, gpc: true, cookieBanners: true, notifications: true, geo: true, camera: true, microphone: true } },
  };
  const DEFAULT_MODE = 'normal';

  function readTheme() {
    try { return JSON.parse(S.prefs.getStringPref(THEME_PREF, '{}')) || {}; } catch (e) { return {}; }
  }

  /** Aktueller Zustand aus Firefox' Einstellungen gelesen */
  function current() {
    const on = S.prefs.getBoolPref('privacy.sanitize.sanitizeOnShutdown', false);
    const v2 = (name) => on && S.prefs.getBoolPref(V2 + name, false);
    const features = readTheme().features || {};
    return {
      tabs: !features.restoreTabs,
      history: v2('browsingHistoryAndDownloads'),
      searches: v2('formdata'),
      cookies: v2('cookiesAndStorage'),
      cache: v2('cache'),
    };
  }

  const PERMS = { notifications: 'desktop-notification', geo: 'geo', camera: 'camera', microphone: 'microphone' };
  const CAT = 'browser.contentblocking.category';
  const BANNERS = ['cookiebanners.service.mode', 'cookiebanners.service.mode.privateBrowsing'];

  /** Aktuelle Schutz-Einstellungen. Alles ausser „Streng“ zählt als Normal (wie in den Einstellungen). */
  function currentProtection() {
    const p = {
      tracking: S.prefs.getStringPref(CAT, 'strict') === 'strict' ? 'strict' : 'standard',
      httpsOnly: S.prefs.getBoolPref('dom.security.https_only_mode', false),
      gpc: S.prefs.getBoolPref('privacy.globalprivacycontrol.enabled', false),
      cookieBanners: S.prefs.getIntPref(BANNERS[0], 0) !== 0,
    };
    for (const [key, perm] of Object.entries(PERMS)) p[key] = S.prefs.getIntPref('permissions.default.' + perm, 0) === 2;
    return p;
  }

  /** Welcher Modus passt zum Zustand? Sonst „custom“ (eigene Auswahl). */
  function detectMode(state = current(), protection = currentProtection()) {
    for (const [id, mode] of Object.entries(MODES)) {
      if (ITEMS.every((item) => mode.clear[item.id] === state[item.id])
        && Object.keys(mode.protect).every((k) => mode.protect[k] === protection[k])) return id;
    }
    return 'custom';
  }

  /** Den gemerkten Modus nachführen (z. B. nachdem ein Schutz-Schalter geändert wurde) */
  const syncMode = () => S.prefs.setStringPref(MODE_PREF, detectMode());

  /** Immer aus dem echten Zustand bestimmt (z. B. nach „Funktionen → Zurücksetzen“) */
  const mode = () => detectMode();

  const setBool = (name, value) => {
    if (S.prefs.prefIsLocked(name)) return;
    S.prefs.setBoolPref(name, value);
  };

  /** Zustand schreiben. state = { tabs, history, searches, cookies, cache } (true = löschen) */
  function apply(state) {
    const s = Object.assign(current(), state);
    setBool(V2 + 'browsingHistoryAndDownloads', s.history);
    setBool(V2 + 'formdata', s.searches);
    setBool(V2 + 'cookiesAndStorage', s.cookies);
    setBool(V2 + 'cache', s.cache);
    setBool(V2 + 'siteSettings', false);
    setBool(V2 + 'historyFormDataAndDownloads', s.history);
    setBool('privacy.sanitize.sanitizeOnShutdown', s.history || s.searches || s.cookies || s.cache);
    // Firefox übernimmt beim ersten Start einmalig die alten Einstellungen (privacy.clearOnShutdown.*,
    // dort ist „Chronik“ standardmässig an) in die neuen und würde den Modus damit überschreiben.
    // Darum die alten Werte passend setzen und die Übernahme als erledigt markieren.
    setBool('privacy.clearOnShutdown.history', s.history);
    setBool('privacy.clearOnShutdown.downloads', s.history);
    setBool('privacy.clearOnShutdown.formdata', s.searches);
    setBool('privacy.clearOnShutdown.cookies', s.cookies);
    setBool('privacy.clearOnShutdown.offlineApps', s.cookies);
    setBool('privacy.clearOnShutdown.sessions', s.cookies);
    setBool('privacy.clearOnShutdown.cache', s.cache);
    setBool('privacy.clearOnShutdown.siteSettings', false);
    setBool('privacy.sanitize.clearOnShutdown.hasMigratedToNewPrefs3', true);

    // Was behalten wird, soll auch nützlich sein: Vorschläge aus Chronik und Suchverlauf
    setBool('browser.urlbar.suggest.history', !s.history);
    setBool('browser.formfill.enable', !s.searches);
    setBool('browser.urlbar.suggest.recentsearches', !s.searches);

    // Tabs: features.restoreTabs in prism.theme (dort liest prism.cfg)
    const theme = readTheme();
    theme.features = Object.assign({}, theme.features, { restoreTabs: !s.tabs });
    if (s.tabs) S.prefs.clearUserPref('prism.savedTabs');
    S.prefs.setStringPref(THEME_PREF, JSON.stringify(theme));

    S.prefs.setStringPref(MODE_PREF, detectMode(s));
  }

  /** Schutz und Abfragen von Webseiten */
  function applyProtection(p) {
    if (!p) return;
    // Ist der Wert schon Prisms Standard (strict), nur die eigene Einstellung entfernen. Ein früh beim
    // Start gesetzter Wert würde von Firefox sonst als „custom“ erkannt.
    if (!S.prefs.prefIsLocked(CAT)) {
      if (S.prefs.getDefaultBranch('').getStringPref(CAT, '') === p.tracking) S.prefs.clearUserPref(CAT);
      else S.prefs.setStringPref(CAT, p.tracking);
    }
    setBool('dom.security.https_only_mode', p.httpsOnly);
    setBool('privacy.globalprivacycontrol.enabled', p.gpc);
    for (const name of BANNERS) if (!S.prefs.prefIsLocked(name)) S.prefs.setIntPref(name, p.cookieBanners ? 1 : 0);
    for (const [key, perm] of Object.entries(PERMS)) {
      const name = 'permissions.default.' + perm;
      if (!S.prefs.prefIsLocked(name)) S.prefs.setIntPref(name, p[key] ? 2 : 0);
    }
  }

  function setMode(id) {
    if (!MODES[id]) throw new Error('Unbekannter Modus: ' + id);
    apply(MODES[id].clear);
    applyProtection(MODES[id].protect);
    syncMode();
  }

  /** Einmal pro Profil beim Start: neue Profile bekommen „Normal“. Bestehende Profile
      (vor 0.8.0) behalten ihr bisheriges Verhalten, also „Ultra“, bis man umstellt. */
  function ensureInitialized() {
    if (S.prefs.prefHasUserValue(MODE_PREF)) return;
    const existing = S.prefs.getBoolPref('prism.welcome.done', false);
    // Bestehende Profile: nur das Löschen wie bisher, ihre Schutz-Einstellungen bleiben unverändert
    if (existing) apply(MODES.ultra.clear);
    else setMode(DEFAULT_MODE);
  }

  global.Prism = global.Prism || {};
  global.Prism.privacy = { ITEMS, MODES, DEFAULT_MODE, current, currentProtection, detectMode, syncMode, mode, apply, setMode, ensureInitialized };
})(this);
