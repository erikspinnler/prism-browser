/*
  Prism – Leistungsmodi
  ---------------------
  Wie viel Arbeitsspeicher und Rechenzeit Prism sich nimmt. Drei Modi und eigene Kombinationen:

    Speed    alles schnell: Tabs schlafen erst nach 1 h, Firefox-Standardwerte für Cache und Prozesse
    Working  ausgewogen (Standard): Tabs schlafen nach 30 min, weniger Prozesse und kleinerer Cache
    Gaming   so wenig wie möglich: Tabs schlafen nach 10 min und 2 min nachdem Prism in den Hintergrund
             gegangen ist (z. B. während eines Spiels), kleinster Cache, 2 Prozesse, kein Vorstarten

  Bewusst nicht angetastet: Fission/Website-Isolation (Sicherheit) und die Hardwarebeschleunigung.
  Erkannt wird der Modus an allen Werten zusammen; der gewählte Modus steht in prism.performance.mode
  (speed | working | gaming | custom). Tab-Schlaf steht in prism.theme (features.sleepAfter / backgroundSleep),
  weil prism-window.js dort liest. Weniger Prozesse wirken, sobald Tabs geschlossen oder schlafen gelegt werden.

  Wird von prism.cfg (Start), den Einstellungen und jedem Browserfenster geladen.
*/
(function (global) {
  'use strict';
  const tr = (s, ...a) => (global.Prism && global.Prism.tr ? global.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js
  // eslint-disable-next-line no-undef
  const S = global.Services || (typeof Services !== 'undefined' ? Services : null);
  if (!S || !S.prefs) return;

  const MODE_PREF = 'prism.performance.mode';
  const START_PREF = 'prism.performance.softwareAtStart'; // Rendering, mit dem Prism gerade läuft
  const THEME_PREF = 'prism.theme';

  /** Firefox-Einstellungen pro Modus (Name → Wert) */
  const PREFS = {
    cache: 'browser.cache.memory.capacity',                 // KB, -1 = automatisch
    viewers: 'browser.sessionhistory.max_total_viewers',   // Seiten für „Zurück“ im RAM, -1 = automatisch
    processes: 'dom.ipc.processCount',                       // Prozesse für Webseiten (gilt für neu geöffnete Seiten)
    prelaunch: 'dom.ipc.processPrelaunch.enabled',           // nächsten Prozess vorab starten
    lowMemory: 'browser.low_commit_space_threshold_percent', // Tabs entladen, wenn weniger RAM frei ist als …
    software: 'gfx.webrender.software',                      // Software-Rendering: ~200 MB weniger, Grafikkarte frei (Neustart)
  };

  const MODES = {
    speed: { label: tr('Speed'), lead: tr('Everything stays fast. Tabs sleep after 1 hour. Uses the most memory.'),
      values: { sleepAfter: 60, backgroundSleep: 0, cache: -1, viewers: -1, processes: 8, prelaunch: true, lowMemory: 5, software: false } },
    working: { label: tr('Working'), lead: tr('Balanced for many tabs. Tabs sleep after 30 minutes, fewer processes and a smaller cache.'),
      values: { sleepAfter: 30, backgroundSleep: 0, cache: 65536, viewers: 3, processes: 4, prelaunch: true, lowMemory: 10, software: false } },
    gaming: { label: tr('Gaming'), lead: tr('As little memory as possible, the graphics card stays free for games. Tabs sleep after 10 minutes and 2 minutes after Prism goes to the background.'),
      values: { sleepAfter: 10, backgroundSleep: 2, cache: 16384, viewers: 0, processes: 2, prelaunch: false, lowMemory: 20, software: true } },
  };
  const DEFAULT_MODE = 'working';

  function readTheme() {
    try { return JSON.parse(S.prefs.getStringPref(THEME_PREF, '{}')) || {}; } catch (e) { return {}; }
  }

  const getInt = (name) => { try { return S.prefs.getIntPref(name); } catch (e) { return null; } };
  const getBool = (name) => { try { return S.prefs.getBoolPref(name); } catch (e) { return null; } };

  /** Aktueller Zustand */
  function current() {
    const f = readTheme().features || {};
    return {
      sleepAfter: f.sleepAfter === undefined ? 30 : Number(f.sleepAfter),
      backgroundSleep: Number(f.backgroundSleep) || 0,
      cache: getInt(PREFS.cache),
      viewers: getInt(PREFS.viewers),
      processes: getInt(PREFS.processes),
      prelaunch: getBool(PREFS.prelaunch),
      lowMemory: getInt(PREFS.lowMemory),
      software: getBool(PREFS.software),
    };
  }

  function detectMode(state = current()) {
    for (const [id, m] of Object.entries(MODES)) {
      if (Object.keys(m.values).every((k) => m.values[k] === state[k])) return id;
    }
    return 'custom';
  }

  const mode = () => detectMode();
  const syncMode = () => S.prefs.setStringPref(MODE_PREF, detectMode());

  /** Werte schreiben (nur die angegebenen) */
  function apply(values) {
    for (const [key, name] of Object.entries(PREFS)) {
      if (!(key in values) || S.prefs.prefIsLocked(name)) continue;
      if (typeof values[key] === 'boolean') S.prefs.setBoolPref(name, values[key]);
      else S.prefs.setIntPref(name, values[key]);
    }
    if ('sleepAfter' in values || 'backgroundSleep' in values) {
      const theme = readTheme();
      const f = Object.assign({}, theme.features);
      if ('sleepAfter' in values) f.sleepAfter = values.sleepAfter;
      if ('backgroundSleep' in values) f.backgroundSleep = values.backgroundSleep;
      theme.features = f;
      S.prefs.setStringPref(THEME_PREF, JSON.stringify(theme));
    }
    syncMode();
  }

  function setMode(id) {
    if (!MODES[id]) throw new Error('Unknown performance mode: ' + id);
    apply(MODES[id].values);
  }

  /** Einmal pro Profil: Modus „Working“ */
  function ensureInitialized() {
    S.prefs.setBoolPref(START_PREF, !!getBool(PREFS.software)); // Firefox wechselt das Rendering nur beim Start
    if (S.prefs.prefHasUserValue(MODE_PREF)) return;
    setMode(DEFAULT_MODE);
  }

  /** Wurde das Rendering umgestellt, ohne Prism neu zu starten? */
  const needsRestart = () => S.prefs.prefHasUserValue(START_PREF) && !!getBool(PREFS.software) !== S.prefs.getBoolPref(START_PREF);

  /** Prism neu starten (fragt wie Firefox nach, falls z. B. ein Download läuft) */
  function restart() {
    // eslint-disable-next-line no-undef
    const C = global.Components || Components;
    const cancel = C.classes['@mozilla.org/supports-PRBool;1'].createInstance(C.interfaces.nsISupportsPRBool);
    S.obs.notifyObservers(cancel, 'quit-application-requested', 'restart');
    if (!cancel.data) S.startup.quit(S.startup.eAttemptQuit | S.startup.eRestart);
  }

  /** Arbeitsspeicher aller Prism-Prozesse in Bytes */
  async function memoryUsage() {
    // eslint-disable-next-line no-undef
    const CU = global.ChromeUtils || ChromeUtils;
    const info = await CU.requestProcInfo();
    return (info.memory || 0) + (info.children || []).reduce((sum, c) => sum + (c.memory || 0), 0);
  }

  /** Alle Tabs ausser den sichtbaren schlafen legen und Speicher freigeben. Gibt die Anzahl Tabs zurück. */
  function freeMemory() {
    let n = 0;
    for (const w of S.wm.getEnumerator('navigator:browser')) {
      try { n += w.PrismWindow.sleep.others(true); } catch (e) { /* Fenster ohne Prism */ }
    }
    try {
      // eslint-disable-next-line no-undef
      const C = global.Components || Components;
      C.classes['@mozilla.org/memory-reporter-manager;1'].getService(C.interfaces.nsIMemoryReporterManager).minimizeMemoryUsage(() => {});
    } catch (e) { /* nicht verfügbar */ }
    return n;
  }

  global.Prism = global.Prism || {};
  global.Prism.performance = { MODES, DEFAULT_MODE, current, detectMode, mode, syncMode, apply, setMode, ensureInitialized, needsRestart, restart, memoryUsage, freeMemory };
})(this);
