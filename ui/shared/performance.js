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
  const START_PREF = 'prism.performance.atStart'; // Werte, mit denen Prism gerade läuft (JSON), für den Neustart-Hinweis
  const RESTART_KEYS = ['software', 'extRemote'];   // wirken erst nach einem Neustart
  const THEME_PREF = 'prism.theme';
  const SAVER_PREF = 'prism.performance.memorySaver';

  /** „Speicher sparen“: Firefox räumt öfter auf und hält weniger im RAM (kostet etwas CPU) */
  const SAVER = {
    'javascript.options.mem.gc_low_frequency_heap_growth': 120, // Speicherbereinigung früher starten
    'javascript.options.mem.high_water_mark': 64,               // MB, ab hier wird öfter aufgeräumt
    'image.mem.surfacecache.max_size_kb': 65536,                // entpackte Bilder: höchstens 64 MB
    'image.mem.min_discard_timeout_ms': 2000,                   // nicht sichtbare Bilder schneller verwerfen
    'media.memory_cache_max_size': 16384,                       // Video-Puffer im RAM: 16 MB
    'browser.sessionhistory.max_entries': 20,                   // „Zurück“-Verlauf pro Tab
  };

  /** Firefox-Einstellungen pro Modus (Name → Wert) */
  const PREFS = {
    cache: 'browser.cache.memory.capacity',                 // KB, -1 = automatisch
    viewers: 'browser.sessionhistory.max_total_viewers',   // Seiten für „Zurück“ im RAM, -1 = automatisch
    processes: 'dom.ipc.processCount',                       // Prozesse für Webseiten (gilt für neu geöffnete Seiten)
    prelaunch: 'dom.ipc.processPrelaunch.enabled',           // nächsten Prozess vorab starten
    lowMemory: 'browser.low_commit_space_threshold_percent', // Tabs entladen, wenn weniger RAM frei ist als …
    software: 'gfx.webrender.software',                      // Software-Rendering: ~200 MB weniger, Grafikkarte frei (Neustart)
    extRemote: 'extensions.webextensions.remote',            // false = Erweiterungen im Hauptprozess, ein Prozess weniger (Neustart)
  };

  const MODES = {
    speed: { label: tr('Speed'), lead: tr('Everything stays fast. Tabs sleep after 1 hour. Uses the most memory.'),
      values: { sleepAfter: 60, backgroundSleep: 0, cache: -1, viewers: -1, processes: 8, prelaunch: true, lowMemory: 5, software: false, extRemote: true, backgroundTrim: 0, memorySaver: false } },
    working: { label: tr('Working'), lead: tr('Balanced for many tabs. Tabs sleep after 30 minutes, fewer processes and a smaller cache. Frees memory when Prism is in the background.'),
      values: { sleepAfter: 30, backgroundSleep: 0, cache: 65536, viewers: 3, processes: 4, prelaunch: true, lowMemory: 10, software: false, extRemote: true, backgroundTrim: 30, memorySaver: false } },
    gaming: { label: tr('Gaming'), lead: tr('As little memory as possible, the graphics card stays free for games. Saves memory at the cost of some CPU. Uses uBlock Origin Lite (downloaded once from addons.mozilla.org). Tabs sleep after 10 minutes and 2 minutes after Prism goes to the background.'),
      values: { sleepAfter: 10, backgroundSleep: 2, cache: 16384, viewers: 0, processes: 2, prelaunch: false, lowMemory: 20, software: true, extRemote: false, backgroundTrim: 10, memorySaver: true } },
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
      backgroundTrim: f.backgroundTrim === undefined ? 30 : Number(f.backgroundTrim),
      cache: getInt(PREFS.cache),
      viewers: getInt(PREFS.viewers),
      processes: getInt(PREFS.processes),
      prelaunch: getBool(PREFS.prelaunch),
      lowMemory: getInt(PREFS.lowMemory),
      software: getBool(PREFS.software),
      extRemote: getBool(PREFS.extRemote) !== false,
      memorySaver: getBool(SAVER_PREF) === true,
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
    if ('memorySaver' in values) {
      S.prefs.setBoolPref(SAVER_PREF, !!values.memorySaver);
      for (const [name, v] of Object.entries(SAVER)) {
        if (S.prefs.prefIsLocked(name)) continue;
        if (values.memorySaver) S.prefs.setIntPref(name, v);
        else S.prefs.clearUserPref(name); // Firefox-Standard
      }
    }
    const FEATURES = ['sleepAfter', 'backgroundSleep', 'backgroundTrim'];
    if (FEATURES.some((k) => k in values)) {
      const theme = readTheme();
      const f = Object.assign({}, theme.features);
      for (const k of FEATURES) if (k in values) f[k] = values[k];
      theme.features = f;
      S.prefs.setStringPref(THEME_PREF, JSON.stringify(theme));
    }
    syncMode();
  }

  /** Werbeblocker-Modul (in Fenstern nicht immer geladen) */
  function adblock() {
    if (global.Prism && global.Prism.adblock) return global.Prism.adblock;
    const scope = { Prism: { tr: global.Prism && global.Prism.tr } };
    S.scriptloader.loadSubScript('chrome://prism/content/shared/adblock.js', scope);
    return scope.Prism.adblock;
  }

  /** Gaming nutzt uBlock Origin Lite; beim Verlassen kommt die vorherige Wahl zurück */
  const BEFORE_GAMING = 'prism.adblock.beforeGaming';
  async function gamingAdblock(id) {
    const AB = adblock();
    if (!AB) return;
    if (id === 'gaming') {
      if (AB.current() === 'lite') return;
      S.prefs.setStringPref(BEFORE_GAMING, AB.current());
      await AB.set('lite');
    } else if (S.prefs.getStringPref(BEFORE_GAMING, '') === 'full') {
      S.prefs.clearUserPref(BEFORE_GAMING);
      await AB.set('full');
    }
  }

  /** Modus setzen. Das Promise wartet auf den Werbeblocker-Wechsel (Download beim ersten Mal). */
  function setMode(id) {
    if (!MODES[id]) throw new Error('Unknown performance mode: ' + id);
    apply(MODES[id].values);
    return gamingAdblock(id).catch((e) => { console.error('Prism: Werbeblocker für Gaming', e); });
  }

  /** Einmal pro Profil: Modus „Working“ */
  function ensureInitialized() {
    const state = current();
    S.prefs.setStringPref(START_PREF, JSON.stringify(Object.fromEntries(RESTART_KEYS.map((k) => [k, !!state[k]])))); // gilt erst beim Start
    S.prefs.clearUserPref('prism.performance.softwareAtStart'); // alt (0.9.2)
    if (S.prefs.prefHasUserValue(MODE_PREF)) {
      // Neue Werte in einem Update (z. B. backgroundTrim in 0.9.3): gewählten Modus ergänzen, ohne Download
      const chosen = S.prefs.getStringPref(MODE_PREF, '');
      if (MODES[chosen] && detectMode() === 'custom') apply(MODES[chosen].values);
      return;
    }
    apply(MODES[DEFAULT_MODE].values);
  }

  /** Wurde das Rendering umgestellt, ohne Prism neu zu starten? */
  function needsRestart() {
    let start;
    try { start = JSON.parse(S.prefs.getStringPref(START_PREF, '')); } catch (e) { return false; }
    const state = current();
    return RESTART_KEYS.some((k) => k in start && start[k] !== !!state[k]);
  }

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

  /**
   * Speicher im Hintergrund freigeben: erst aufräumen wie about:memory, dann den Arbeitssatz jedes
   * Prism-Prozesses an Windows zurückgeben (K32EmptyWorkingSet). Das ist der Wert im Task-Manager.
   * Beim Zurückwechseln lädt Windows Benötigtes wieder ein (kurz spürbar).
   */
  let lastTrim = 0;
  async function trimMemory() {
    if (Date.now() - lastTrim < 5000) return 0;
    lastTrim = Date.now();
    // eslint-disable-next-line no-undef
    const C = global.Components || Components;
    // eslint-disable-next-line no-undef
    const CU = global.ChromeUtils || ChromeUtils;
    await new Promise((resolve) => {
      try { C.classes['@mozilla.org/memory-reporter-manager;1'].getService(C.interfaces.nsIMemoryReporterManager).minimizeMemoryUsage(resolve); } catch (e) { resolve(); }
    });
    // macOS komprimiert Speicher selbst; dort reicht minimizeMemoryUsage
    if (!/^WIN/i.test(S.appinfo ? S.appinfo.OS : 'WINNT')) return 0;
    const info = await CU.requestProcInfo();
    const pids = [info.pid, ...(info.children || []).map((c) => c.pid)];
    const { ctypes } = CU.importESModule('resource://gre/modules/ctypes.sys.mjs');
    const k32 = ctypes.open('kernel32.dll');
    let n = 0;
    try {
      const OpenProcess = k32.declare('OpenProcess', ctypes.winapi_abi, ctypes.voidptr_t, ctypes.uint32_t, ctypes.int32_t, ctypes.uint32_t);
      const Empty = k32.declare('K32EmptyWorkingSet', ctypes.winapi_abi, ctypes.int32_t, ctypes.voidptr_t);
      const Close = k32.declare('CloseHandle', ctypes.winapi_abi, ctypes.int32_t, ctypes.voidptr_t);
      for (const pid of pids) {
        const h = OpenProcess(0x1000 | 0x0100, 0, pid); // QUERY_LIMITED_INFORMATION | SET_QUOTA
        if (h.isNull()) continue;
        if (Empty(h)) n++;
        Close(h);
      }
    } finally {
      k32.close();
    }
    return n;
  }

  global.Prism = global.Prism || {};
  global.Prism.performance = { MODES, DEFAULT_MODE, current, detectMode, mode, syncMode, apply, setMode, ensureInitialized, needsRestart, restart, memoryUsage, freeMemory, trimMemory };
})(this);
