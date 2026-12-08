/*
  Prism – Datenschutz-Modi
  ------------------------
  Was Prism beim Beenden löscht und was es behält. Drei Modi und beliebige eigene Kombinationen:

    Null    nichts wird gelöscht, Tabs kommen beim nächsten Start wieder
    Normal  wie Brave: Tabs, Chronik, Suchverlauf und Logins bleiben, nur der Cache wird geleert
            dazu strenger Tracking-Schutz, nur HTTPS, Benachrichtigungen blockiert
    Ultra   alles wird beim Beenden gelöscht (so war Prism bis 0.8.0), dazu jeder Schutz an
            (Global Privacy Control, Standort, Kamera, Mikrofon, Benachrichtigungen blockiert)
  Null ändert die Schutz-Einstellungen nicht. Erkannt wird der Modus nur an den Lösch-Einstellungen.

  Gespeichert wird direkt in Firefox' eigenen Einstellungen (privacy.clearOnShutdown_v2.*), damit
  Firefox selbst beim Beenden löscht. Tabs merkt sich Prism selbst (features.restoreTabs in prism.theme,
  siehe prism.cfg). Der gewählte Modus steht in prism.privacy.mode (null | normal | ultra | custom).

  Wird von prism.cfg (Start) und den Einstellungen geladen.
*/
(function (global) {
  'use strict';
  // eslint-disable-next-line no-undef
  const S = global.Services || (typeof Services !== 'undefined' ? Services : null);
  if (!S || !S.prefs) return;

  const MODE_PREF = 'prism.privacy.mode';
  const THEME_PREF = 'prism.theme';
  const V2 = 'privacy.clearOnShutdown_v2.';

  /** Die einzelnen Punkte. clear = true heisst: beim Beenden löschen. */
  const ITEMS = [
    { id: 'tabs', label: 'Offene Tabs', hint: 'Beim nächsten Start öffnen sich die Tabs von vorher wieder (nur die Adressen).' },
    { id: 'history', label: 'Chronik und Downloads-Liste', hint: 'Besuchte Seiten (☰ → Chronik, Vorschläge in der Adressleiste) und die Liste der Downloads. Die Dateien selbst bleiben immer.' },
    { id: 'searches', label: 'Such- und Formularverlauf', hint: 'Was du in Suchfelder und Formulare getippt hast, wird beim nächsten Mal vorgeschlagen.' },
    { id: 'cookies', label: 'Cookies und Logins', hint: 'Damit bleibst du auf Webseiten angemeldet. Ausnahmen: Liste „Eingeloggt bleiben“.' },
    { id: 'cache', label: 'Cache', hint: 'Zwischengespeicherte Bilder und Dateien. Löschen spart Platz, Seiten laden beim ersten Mal etwas langsamer.' },
  ];

  /** Pro Modus: welche Punkte beim Beenden gelöscht werden */
  const MODES = {
    null: { label: 'Null', lead: 'Nichts wird gelöscht. Prism merkt sich alles, auch die offenen Tabs.',
      clear: { tabs: false, history: false, searches: false, cookies: false, cache: false } },
    normal: { label: 'Normal', lead: 'Wie Brave: Tabs, Chronik, Suchverlauf und Logins bleiben. Strenger Tracking-Schutz, nur HTTPS, keine Benachrichtigungs-Anfragen.',
      clear: { tabs: false, history: false, searches: false, cookies: false, cache: true },
      protect: { tracking: 'strict', httpsOnly: true, gpc: false, notifications: true, geo: false, camera: false, microphone: false } },
    ultra: { label: 'Ultra', lead: 'Beim Beenden wird alles gelöscht und jeder Schutz ist an: Standort, Kamera, Mikrofon und Benachrichtigungen blockiert.',
      clear: { tabs: true, history: true, searches: true, cookies: true, cache: true },
      protect: { tracking: 'strict', httpsOnly: true, gpc: true, notifications: true, geo: true, camera: true, microphone: true } },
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

  /** Welcher Modus passt zum Zustand? Sonst „custom“ (eigene Auswahl). */
  function detectMode(state = current()) {
    for (const [id, mode] of Object.entries(MODES)) {
      if (ITEMS.every((item) => mode.clear[item.id] === state[item.id])) return id;
    }
    return 'custom';
  }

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

  /** Schutz und Abfragen von Webseiten. Null lässt sie, wie sie sind. */
  const PERMS = { notifications: 'desktop-notification', geo: 'geo', camera: 'camera', microphone: 'microphone' };
  function applyProtection(p) {
    if (!p) return;
    // Ist der Wert schon Prisms Standard (strict), nur die eigene Einstellung entfernen. Ein früh beim
    // Start gesetzter Wert würde von Firefox sonst als „custom“ erkannt.
    const CAT = 'browser.contentblocking.category';
    if (!S.prefs.prefIsLocked(CAT)) {
      if (S.prefs.getDefaultBranch('').getStringPref(CAT, '') === p.tracking) S.prefs.clearUserPref(CAT);
      else S.prefs.setStringPref(CAT, p.tracking);
    }
    setBool('dom.security.https_only_mode', p.httpsOnly);
    setBool('privacy.globalprivacycontrol.enabled', p.gpc);
    for (const [key, perm] of Object.entries(PERMS)) {
      const name = 'permissions.default.' + perm;
      if (!S.prefs.prefIsLocked(name)) S.prefs.setIntPref(name, p[key] ? 2 : 0);
    }
  }

  function setMode(id) {
    if (!MODES[id]) throw new Error('Unbekannter Modus: ' + id);
    apply(MODES[id].clear);
    applyProtection(MODES[id].protect);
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
  global.Prism.privacy = { ITEMS, MODES, DEFAULT_MODE, current, detectMode, mode, apply, setMode, ensureInitialized };
})(this);
