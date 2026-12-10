/*
  Prism – eigene Tastenkürzel
  ---------------------------
  Gespeichert als JSON in prism.keys: { palette: { key: 'K', modifiers: 'accel' }, … }
  Bewusst NICHT im Theme: ein Theme-Wechsel soll keine Tasten ändern.
  Wird von prism-window.js (Browserfenster) und den Einstellungen geladen.
*/
(function (global) {
  'use strict';
  const tr = (s, ...a) => (global.Prism && global.Prism.tr ? global.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js

  const PREF = 'prism.keys';
  const MODS = ['accel', 'alt', 'shift'];

  const DEFAULTS = {
    palette:    { key: 'K', modifiers: 'accel',     label: tr('Command palette') },
    split:      { key: 'S', modifiers: 'accel,alt', label: tr('Split view on/off') },
    disposable: { key: 'D', modifiers: 'accel,alt', label: tr('New disposable tab') },
    notes:      { key: 'N', modifiers: 'accel,alt', label: tr('Notes on/off') },
    translate:  { key: 'T', modifiers: 'accel,alt', label: tr('Translate page') },
    sleep:      { key: 'Z', modifiers: 'accel,alt', label: tr('Put other tabs to sleep') },
    group:      { key: 'G', modifiers: 'accel,alt', label: tr('Create tab group') },
  };

  const clean = (combo) => {
    if (!combo || typeof combo !== 'object') return null;
    const key = String(combo.key || '').toUpperCase();
    if (!/^[A-Z0-9]$/.test(key)) return null;
    const mods = String(combo.modifiers || '').split(',').map((m) => m.trim()).filter((m) => MODS.includes(m));
    if (!mods.includes('accel') && !mods.includes('alt')) return null; // nur mit Strg/Alt, sonst stört es beim Tippen
    return { key, modifiers: [...new Set(mods)].sort((a, b) => MODS.indexOf(a) - MODS.indexOf(b)).join(',') };
  };

  function get() {
    let saved = {};
    try { saved = JSON.parse(Services.prefs.getStringPref(PREF, '{}')) || {}; } catch (e) { saved = {}; }
    const out = {};
    for (const [id, def] of Object.entries(DEFAULTS)) {
      const c = clean(saved[id]);
      out[id] = { label: def.label, ...(c || { key: def.key, modifiers: def.modifiers }) };
    }
    return out;
  }

  /** combo = null → Standard */
  function set(id, combo) {
    if (!DEFAULTS[id]) return;
    let saved = {};
    try { saved = JSON.parse(Services.prefs.getStringPref(PREF, '{}')) || {}; } catch (e) { saved = {}; }
    const c = clean(combo);
    if (c) saved[id] = c; else delete saved[id];
    Services.prefs.setStringPref(PREF, JSON.stringify(saved));
  }

  function reset() {
    Services.prefs.clearUserPref(PREF);
  }

  function label(combo) {
    const names = { accel: tr('Ctrl'), alt: 'Alt', shift: tr('Shift') };
    return [...combo.modifiers.split(',').filter(Boolean).map((m) => names[m] || m), combo.key].join('+');
  }

  /** Tastendruck (KeyboardEvent) → Kombination oder null */
  function fromEvent(e) {
    const key = /^Key([A-Z])$/.exec(e.code)?.[1] || /^Digit([0-9])$/.exec(e.code)?.[1];
    if (!key) return null;
    const mods = [];
    if (e.ctrlKey || e.metaKey) mods.push('accel');
    if (e.altKey) mods.push('alt');
    if (e.shiftKey) mods.push('shift');
    return clean({ key, modifiers: mods.join(',') });
  }

  /** Belegt schon eine andere Prism-Aktion diese Kombination? */
  function conflict(id, combo) {
    const all = get();
    return Object.keys(all).find((other) => other !== id && all[other].key === combo.key && all[other].modifiers === combo.modifiers) || null;
  }

  global.Prism = global.Prism || {};
  global.Prism.keys = { PREF, DEFAULTS, get, set, reset, label, fromEvent, conflict, clean };
})(this);
