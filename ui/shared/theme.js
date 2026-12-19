/**
 * Prism Theme — das komplette Aussehen steckt in EINER Einstellung: prism.theme (JSON).
 *
 * Wird an drei Orten geladen:
 *   - home/index.html      (Startseite)
 *   - settings/index.html  (Einstellungen)
 *   - jedem Browserfenster (über prism.cfg → loadSubScript)
 * Alle beobachten dieselbe Einstellung → eine Änderung wirkt überall sofort.
 * Gespeicherte eigene Themes liegen in prism.themes (Theme-Bibliothek).
 */
(function (global) {
  'use strict';
  const tr = (s, ...a) => (global.Prism && global.Prism.tr ? global.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js

  const PREF = 'prism.theme';
  const S = global.Services
    || (typeof ChromeUtils !== 'undefined'
      ? ChromeUtils.importESModule('resource://gre/modules/Services.sys.mjs').Services
      : devServices());

  /**
   * Nur für die Entwicklung: Seite in einem normalen Browser öffnen (ohne Firefox-Privilegien).
   * Ahmt die paar Services.prefs-Funktionen mit localStorage nach.
   */
  function devServices() {
    const observers = new Map();
    const key = (name) => `prism-dev.${name}`;
    const read = (name, fallback) => {
      try { const v = localStorage.getItem(key(name)); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
    };
    const write = (name, value) => {
      try { value === undefined ? localStorage.removeItem(key(name)) : localStorage.setItem(key(name), JSON.stringify(value)); } catch { /* egal */ }
      (observers.get(name) || []).forEach((o) => o.observe());
    };
    // Änderungen aus anderen Tabs/iframes (z. B. Editor neben der Vorschau) übernehmen
    try {
      global.addEventListener('storage', (e) => {
        if (!e.key || !e.key.startsWith('prism-dev.')) return;
        (observers.get(e.key.slice('prism-dev.'.length)) || []).forEach((o) => o.observe());
      });
    } catch { /* egal */ }
    return {
      dev: true,
      prefs: {
        getStringPref: read, getBoolPref: read,
        setStringPref: write, setBoolPref: write,
        clearUserPref: (name) => write(name, undefined),
        addObserver: (name, o) => observers.set(name, [...(observers.get(name) || []), o]),
        removeObserver: (name, o) => observers.set(name, (observers.get(name) || []).filter((x) => x !== o)),
      },
    };
  }

  /* ---------- Standard-Theme ---------- */

  const DEFAULTS = {
    name: 'Night Forest',      // ab 0.9.4 Standard: ruhige Grautöne, ein Akzent Moosgrün
    colors: {
      accent: '#5cc99a',
      base: '#0b0e0c',
      surface: '#151a17',
      text: '#e8ece9',
    },
    glass: {
      opacity: 0.06,
      blur: 28,
      chrome: true,             // Wallpaper scheint durch Tabs & Leisten
      tint: 0.55,               // wie stark die Leisten über dem Wallpaper abgedunkelt werden
    },
    radius: 12,
    fonts: {
      ui: 'rounded',            // rounded | system | serif | mono | asset:<id>
      clock: 'inherit',         // inherit = wie ui
      greeting: 'inherit',
    },
    density: 'normal',          // compact | normal | spacious
    tabs: {
      position: 'top',          // top | side
      style: 'pill',            // pill (schwebend) | classic | minimal
      closeButton: 'always',    // always | hover
      glow: true,
      width: 220,               // px (nur oben)
    },
    features: {
      autohide: false,          // Kompaktmodus: Leisten erst zeigen, wenn die Maus oben ist
      workspaces: true,         // Arbeitsbereich-Knopf in der Toolbar
      palette: true,            // Befehlspalette mit Strg+K
      gestures: true,           // Mausgesten (rechte Maustaste halten und ziehen)
      sleepAfter: 30,           // Minuten, bis inaktive Tabs schlafen gelegt werden (0 = nie)
      restoreTabs: false,       // Tabs beim nächsten Start wieder öffnen (speichert nur die offenen Adressen)
      updateCheck: false,       // einmal am Tag beim Start auf GitHub nach Updates schauen
      translate: true,          // Seiten lokal übersetzen (setzt browser.translations.enable, siehe prism.cfg)
    },
    clock: {
      show: true,
      format24: true,
      seconds: false,
      date: true,
      glass: false,             // Liquid-Glass-Schrift wie beim TV-Interface (Vorlage „Prism Dark“)
      size: 100,                // Prozent
      weight: 400,
      color: '',                // '' = Textfarbe
      spacing: -3,              // Buchstabenabstand in 1/100 em
    },
    greeting: {
      show: true,
      glass: false,
      size: 100,
      weight: 500,
      color: '',
      morning: 'Good Morning Sir',
      afternoon: 'Good Afternoon Sir',
      evening: 'Good Evening Sir',
      night: 'Good Night Sir',
    },
    home: {
      wallpaper: 'gradient:night',
      dim: 0.2,
      blur: 0,                  // px Unschärfe des Hintergrunds
      align: 'center',          // center | top
      search: {
        show: true,
        width: 620,
        style: 'glass',         // glass | solid | outline
        placeholder: tr('Search with DuckDuckGo'),
      },
      tiles: {
        show: true,
        size: 104,
        shape: 'rounded',       // rounded | circle | square
        labels: true,
        glass: true,
        columns: 0,             // 0 = automatisch
      },
      shortcuts: [
        { name: 'YouTube', url: 'https://www.youtube.com', icon: '' },
        { name: 'GitHub', url: 'https://github.com', icon: '' },
        { name: 'Wikipedia', url: 'https://de.wikipedia.org', icon: '' },
        { name: 'DuckDuckGo', url: 'https://duckduckgo.com', icon: '' },
      ],
    },
  };

  /* Farbverläufe: funktionieren immer, auch ohne Bilddateien */
  const GRADIENTS = {
    night:    { name: 'Night forest', css: 'radial-gradient(120% 70% at 50% -12%, #1c3527 0, transparent 62%), radial-gradient(70% 55% at 92% 112%, #10261e 0, transparent 70%), #090c0a' },
    aurora:   { name: 'Aurora',   css: 'radial-gradient(at 20% 20%, #4b3cc4 0, transparent 55%), radial-gradient(at 80% 30%, #0f8b8d 0, transparent 50%), radial-gradient(at 50% 90%, #c2417a 0, transparent 55%), #0b0b12' },
    midnight: { name: 'Midnight', css: 'radial-gradient(at 30% 10%, #1e3a8a 0, transparent 60%), radial-gradient(at 90% 80%, #312e81 0, transparent 55%), #05060d' },
    sunset:   { name: 'Sunset',   css: 'radial-gradient(at 10% 90%, #f97316 0, transparent 50%), radial-gradient(at 70% 20%, #db2777 0, transparent 55%), radial-gradient(at 90% 90%, #7c3aed 0, transparent 50%), #120a14' },
    forest:   { name: 'Forest',   css: 'radial-gradient(at 20% 30%, #166534 0, transparent 55%), radial-gradient(at 80% 70%, #0f766e 0, transparent 55%), #050b08' },
    graphite: { name: 'Graphite', css: 'radial-gradient(at 50% 0%, #3f3f46 0, transparent 65%), #0c0c0e' },
  };

  /* Mitgelieferte Vorlagen (Teil-Themes, werden über die Standardwerte gelegt) */
  const PRESETS = [
    { name: 'Night Forest', colors: { accent: '#5cc99a', base: '#0b0e0c', surface: '#151a17', text: '#e8ece9' }, home: { wallpaper: 'gradient:night' } },
    { name: 'Prism Dark', colors: { accent: '#8b9dff', base: '#101014', surface: '#1b1b22', text: '#f2f2f7' }, glass: { opacity: 0.08 }, clock: { glass: true, weight: 600, spacing: -2 }, greeting: { weight: 600 }, home: { wallpaper: 'gradient:aurora', dim: 0.35 } },
    { name: 'Midnight',   colors: { accent: '#60a5fa', base: '#070a14', surface: '#111827', text: '#e5e7eb' }, home: { wallpaper: 'gradient:midnight' } },
    { name: 'Sunset',     colors: { accent: '#fb7185', base: '#140b10', surface: '#22141b', text: '#fdf2f8' }, home: { wallpaper: 'gradient:sunset' } },
    { name: 'Forest',     colors: { accent: '#34d399', base: '#07100b', surface: '#111c16', text: '#ecfdf5' }, home: { wallpaper: 'gradient:forest' } },
    { name: 'Graphite',   colors: { accent: '#e4e4e7', base: '#0c0c0e', surface: '#1c1c20', text: '#fafafa' }, home: { wallpaper: 'gradient:graphite' }, glass: { chrome: false } },
  ];

  const FONTS = {
    rounded: 'ui-rounded, "Prism Rounded", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif',
    system: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
    serif: '"Iowan Old Style", "Palatino Linotype", Georgia, serif',
    mono: '"Cascadia Code", Consolas, ui-monospace, monospace',
  };
  const FONT_LABELS = { rounded: tr('Rounded (SF Rounded)'), system: tr('System (Segoe UI)'), serif: tr('Serif'), mono: tr('Monospace') };

  /* ---------- Hilfsfunktionen ---------- */

  const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

  /** Tiefe Kopie von base, überschrieben mit patch. Arrays werden ersetzt, nicht gemischt.
   *  Unbekannte Felder und falsche Typen (z. B. aus einem Import) werden ignoriert. */
  function merge(base, patch) {
    const out = Array.isArray(base) ? base.slice() : { ...base };
    if (!isObject(patch)) return out;
    for (const [key, value] of Object.entries(patch)) {
      if (!(key in base)) continue;
      if (isObject(base[key])) out[key] = isObject(value) ? merge(base[key], value) : base[key];
      else if (Array.isArray(base[key])) out[key] = Array.isArray(value) ? value : base[key];
      else out[key] = typeof value === typeof base[key] ? value : base[key];
    }
    return out;
  }

  const clone = (v) => JSON.parse(JSON.stringify(v));

  /** Ältere Theme-Versionen ins neue Format bringen */
  function migrate(raw) {
    if (!isObject(raw)) return {};
    const t = clone(raw);
    if (typeof t.font === 'string' && !t.fonts) t.fonts = { ui: t.font };
    if (isObject(t.home) && typeof t.home.search === 'boolean') t.home.search = { show: t.home.search };
    if (isObject(t.home) && Array.isArray(t.home.shortcuts)) {
      t.home.shortcuts = t.home.shortcuts
        .filter(isObject)
        .slice(0, 48)
        .map((s) => ({ name: String(s.name || '').slice(0, 40), url: String(s.url || '').slice(0, 500), icon: String(s.icon || '') }));
    }
    return t;
  }

  const normalize = (raw) => merge(DEFAULTS, migrate(raw));

  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return '139, 157, 255';
    const n = parseInt(m[1], 16);
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  }

  /* ---------- Lesen / Schreiben ---------- */

  function get() {
    try {
      const raw = S.prefs.getStringPref(PREF, '');
      return raw ? normalize(JSON.parse(raw)) : clone(DEFAULTS);
    } catch {
      return clone(DEFAULTS);
    }
  }

  function replace(theme) {
    S.prefs.setStringPref(PREF, JSON.stringify(normalize(theme)));
  }

  /** Ändert nur die angegebenen Felder, z. B. update({ clock: { seconds: true } }) */
  function update(patch) {
    replace(merge(get(), migrate(patch)));
  }

  function reset() {
    S.prefs.clearUserPref(PREF);
  }

  /** fn(theme) bei jeder Änderung. Gibt eine Funktion zum Abmelden zurück. */
  function subscribe(fn) {
    const observer = { observe: () => fn(get()) };
    S.prefs.addObserver(PREF, observer);
    return () => S.prefs.removeObserver(PREF, observer);
  }

  /* ---------- Theme-Bibliothek (eigene, gespeicherte Themes) ---------- */

  const LIBRARY = 'prism.themes';

  function library() {
    try {
      const list = JSON.parse(S.prefs.getStringPref(LIBRARY, '[]'));
      return Array.isArray(list) ? list.filter((e) => isObject(e) && e.id && isObject(e.theme)) : [];
    } catch {
      return [];
    }
  }

  const saveLibrary = (list) => S.prefs.setStringPref(LIBRARY, JSON.stringify(list));

  /** Aktuelles Theme unter einem Namen speichern (gleicher Name = überschreiben) */
  function saveToLibrary(name) {
    const clean = String(name || '').trim().slice(0, 40) || tr('My theme');
    const t = { ...get(), name: clean };
    replace(t);
    const list = library();
    const existing = list.find((e) => e.theme.name === clean);
    if (existing) existing.theme = t;
    else list.push({ id: `t${Date.now().toString(36)}`, theme: t });
    saveLibrary(list);
    return clean;
  }

  function addToLibrary(themeData) {
    const t = normalize(themeData);
    saveLibrary([...library(), { id: `t${Date.now().toString(36)}`, theme: t }]);
    return t.name;
  }

  function applyFromLibrary(id) {
    const entry = library().find((e) => e.id === id);
    if (entry) replace(entry.theme);
  }

  const removeFromLibrary = (id) => saveLibrary(library().filter((e) => e.id !== id));

  function subscribeLibrary(fn) {
    const observer = { observe: () => fn(library()) };
    S.prefs.addObserver(LIBRARY, observer);
    return () => S.prefs.removeObserver(LIBRARY, observer);
  }

  /* ---------- Anwenden ---------- */

  function cssVars(t) {
    return {
      '--prism-accent': t.colors.accent,
      '--prism-accent-rgb': hexToRgb(t.colors.accent),
      '--prism-base': t.colors.base,
      '--prism-base-rgb': hexToRgb(t.colors.base),
      '--prism-surface': t.colors.surface,
      '--prism-surface-rgb': hexToRgb(t.colors.surface),
      '--prism-text': t.colors.text,
      '--prism-text-rgb': hexToRgb(t.colors.text),
      '--prism-glass': String(t.glass.opacity),
      '--prism-blur': `${t.glass.blur}px`,
      '--prism-tint': String(t.glass.tint),
      '--prism-radius': `${t.radius}px`,
      '--prism-tab-width': `${t.tabs.width}px`,
      '--prism-font': FONTS[t.fonts.ui] || FONTS.rounded, // eigene Schriften setzt Prism.assets.applyFonts
    };
  }

  function applyVars(el, t) {
    for (const [name, value] of Object.entries(cssVars(t))) el.style.setProperty(name, value);
    el.setAttribute('prism-density', t.density);
    el.setAttribute('prism-tabstyle', t.tabs.style);
    el.setAttribute('prism-tabclose', t.tabs.closeButton);
    el.toggleAttribute('prism-tabglow', !!t.tabs.glow);
    el.toggleAttribute('prism-chromeglass', !!t.glass.chrome);
    el.toggleAttribute('prism-autohide', !!t.features.autohide);
    el.toggleAttribute('prism-workspaces', !!t.features.workspaces);
  }

  /** Für Browserfenster: CSS-Variablen + Attribute, plus native Tab-Position */
  function applyToBrowserWindow(root, t) {
    applyVars(root, t);
    const vertical = t.tabs.position === 'side';
    if (S.prefs.getBoolPref('sidebar.verticalTabs', false) !== vertical) {
      S.prefs.setBoolPref('sidebar.revamp', true);
      S.prefs.setBoolPref('sidebar.verticalTabs', vertical);
    }
  }

  /** Absolute URL eines mitgelieferten Bildes.
   *  Absolut, weil url() in CSS-Variablen sonst relativ zur CSS-Datei aufgelöst wird. */
  function builtinUrl(file) {
    const docBase = global.document && global.document.baseURI;
    // Im Browserfenster (chrome://browser/...) zeigt baseURI nicht auf die Prism-UI
    const base = docBase && !docBase.startsWith('chrome://browser/') ? docBase : 'chrome://prism/content/home/';
    return new URL(`../assets/backgrounds/${encodeURIComponent(file)}`, base).href;
  }

  /** CSS für den Hintergrund: Farbverlauf oder mitgeliefertes Bild.
   *  Eigene Bilder (asset:…) löst Prism.assets.wallpaperCss auf. */
  function wallpaperCss(id) {
    const [kind, value] = String(id).split(/:(.*)/s);
    if (kind === 'gradient') return (GRADIENTS[value] || GRADIENTS.aurora).css;
    if (kind === 'builtin') return `url("${builtinUrl(value)}")`;
    if (kind === 'file' && /^file:\/\//.test(value)) return `url("${value.replace(/"/g, '%22')}")`;
    return GRADIENTS.aurora.css;
  }

  global.Prism = global.Prism || {};
  global.Prism.theme = {
    PREF, LIBRARY, DEFAULTS, PRESETS, GRADIENTS, FONTS, FONT_LABELS,
    services: S, isDev: !!S.dev,
    get, update, replace, reset, subscribe, merge, clone, normalize,
    library, saveToLibrary, addToLibrary, applyFromLibrary, removeFromLibrary, subscribeLibrary,
    cssVars, applyVars, applyToBrowserWindow, wallpaperCss, builtinUrl, hexToRgb,
  };
})(this);
