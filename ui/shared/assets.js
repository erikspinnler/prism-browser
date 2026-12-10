/**
 * Prism Assets — eigene Dateien (Schriften, Bilder), die der Nutzer hochlädt.
 *
 * Das Theme speichert nur eine Referenz "asset:<id>". Die Datei selbst liegt:
 *   - in Prism:            im Profilordner unter prism-assets/ (IOUtils, privilegiert)
 *   - in der Vorschau:     in IndexedDB des Browsers (localhost)
 * Die Liste aller Assets (id, Art, Name, Datei) steht in der Einstellung prism.assets.
 *
 * Schriften werden per FontFace geladen und bekommen einen festen Familiennamen
 * ("Prism Asset <id>"), damit CSS sie über var(--prism-font-…) nutzen kann.
 */
(function (global) {
  'use strict';
  const tr = (s, ...a) => (global.Prism && global.Prism.tr ? global.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js

  const PREF = 'prism.assets';
  const theme = global.Prism.theme;
  const S = theme.services;
  const PRIVILEGED = !theme.isDev;

  const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg'];
  const KINDS = {
    font: { exts: ['ttf', 'otf', 'woff', 'woff2'], label: tr('Font') },
    wallpaper: { exts: IMAGE_EXTS, label: tr('Wallpaper') },
    icon: { exts: IMAGE_EXTS, label: tr('Shortcut image') },
  };

  /* ---------- Liste ---------- */

  function list(kind) {
    let all = [];
    try { all = JSON.parse(S.prefs.getStringPref(PREF, '[]')); } catch { all = []; }
    if (!Array.isArray(all)) all = [];
    return kind ? all.filter((a) => a.kind === kind) : all;
  }

  function save(all) { S.prefs.setStringPref(PREF, JSON.stringify(all)); }

  const find = (id) => list().find((a) => a.id === id);

  /* ---------- Speicher: Prism (Dateien im Profil) ---------- */

  const dir = () => PathUtils.join(PathUtils.profileDir, 'prism-assets');

  /* ---------- Speicher: Vorschau (IndexedDB) ---------- */

  let dbPromise = null;
  function db() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('prism-assets', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('files');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function idb(mode, fn) {
    const store = (await db()).transaction('files', mode).objectStore('files');
    return new Promise((resolve, reject) => {
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  /* ---------- Öffentliche Funktionen ---------- */

  /** Datei speichern. Gibt den Eintrag { id, kind, name, file } zurück. */
  async function put(file, kind) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!KINDS[kind] || !KINDS[kind].exts.includes(ext)) {
      throw new Error(tr('File type .{0} is not supported for {1}', ext, KINDS[kind]?.label || kind));
    }
    if (file.size > 25 * 1024 * 1024) throw new Error(tr('File is larger than 25 MB'));

    const id = `${kind}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const stored = `${id}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    if (PRIVILEGED) {
      await IOUtils.makeDirectory(dir(), { ignoreExisting: true });
      await IOUtils.write(PathUtils.join(dir(), stored), bytes);
    } else {
      await idb('readwrite', (s) => s.put(new Blob([bytes], { type: file.type }), id));
    }

    const name = file.name.replace(/\.[^.]+$/, '').slice(0, 60);
    const entry = { id, kind, name, file: stored };
    save([...list(), entry]);
    return entry;
  }

  async function remove(id) {
    const entry = find(id);
    if (!entry) return;
    try {
      if (PRIVILEGED) await IOUtils.remove(PathUtils.join(dir(), entry.file));
      else await idb('readwrite', (s) => s.delete(id));
    } catch { /* Datei schon weg */ }
    urlCache.delete(id);
    save(list().filter((a) => a.id !== id));
  }

  function rename(id, name) {
    save(list().map((a) => (a.id === id ? { ...a, name: String(name).slice(0, 60) } : a)));
  }

  const urlCache = new Map();

  /** URL, unter der die Datei geladen werden kann (file:// in Prism, blob: in der Vorschau) */
  async function url(id) {
    if (urlCache.has(id)) return urlCache.get(id);
    const entry = find(id);
    if (!entry) return null;
    let result = null;
    if (PRIVILEGED) {
      result = PathUtils.toFileURI(PathUtils.join(dir(), entry.file));
    } else {
      const blob = await idb('readonly', (s) => s.get(id));
      result = blob ? URL.createObjectURL(blob) : null;
    }
    if (result) urlCache.set(id, result);
    return result;
  }

  /** "asset:<id>" → id, sonst null */
  const refId = (value) => (typeof value === 'string' && value.startsWith('asset:') ? value.slice(6) : null);

  /* ---------- Schriften ---------- */

  const familyFor = (id) => `Prism Asset ${id}`;
  const loadedFonts = new WeakMap(); // document → Set(id)

  async function loadFont(doc, id) {
    let set = loadedFonts.get(doc);
    if (!set) { set = new Set(); loadedFonts.set(doc, set); }
    if (set.has(id)) return true;
    const src = await url(id);
    if (!src) return false;
    try {
      const face = new (doc.defaultView.FontFace)(familyFor(id), `url("${src}")`);
      await face.load();
      doc.fonts.add(face);
      set.add(id);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * CSS-font-family für eine Schrift-Auswahl aus dem Theme:
   * 'rounded' | 'system' | 'serif' | 'mono' | 'asset:<id>' | 'inherit'
   */
  async function fontFamily(doc, value, fallback) {
    const id = refId(value);
    if (id) {
      const ok = await loadFont(doc, id);
      return ok ? `"${familyFor(id)}", ${theme.FONTS.rounded}` : fallback;
    }
    if (value === 'inherit' || !value) return fallback;
    return theme.FONTS[value] || fallback;
  }

  /** Setzt --prism-font, --prism-font-clock, --prism-font-greeting auf ein Element */
  async function applyFonts(el, t) {
    const doc = el.ownerDocument || el;
    const ui = await fontFamily(doc, t.fonts.ui, theme.FONTS.rounded);
    const clock = await fontFamily(doc, t.fonts.clock, ui);
    const greeting = await fontFamily(doc, t.fonts.greeting, ui);
    el.style.setProperty('--prism-font', ui);
    el.style.setProperty('--prism-font-clock', clock);
    el.style.setProperty('--prism-font-greeting', greeting);
  }

  /** CSS-Hintergrund für ein Wallpaper (inkl. hochgeladene Bilder) */
  async function wallpaperCss(value) {
    const id = refId(value);
    if (id) {
      const src = await url(id);
      return src ? `url("${src}")` : theme.wallpaperCss('gradient:aurora');
    }
    return theme.wallpaperCss(value);
  }

  global.Prism.assets = {
    PREF, KINDS, list, put, remove, rename, url, refId,
    loadFont, fontFamily, applyFonts, wallpaperCss, familyFor,
  };
})(this);
