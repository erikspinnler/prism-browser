/**
 * Prism — Einstellungen.
 *
 * Jede Änderung wird sofort in prism.theme gespeichert. Startseite und Browserfenster
 * beobachten die Einstellung und aktualisieren sich live.
 * Wichtig (privilegierte Seite): Benutzertext nur über textContent/value einsetzen, nie über innerHTML.
 * innerHTML wird nur für die festen SVG-Icons unten verwendet.
 */
(function () {
  'use strict';
  const tr = (s, ...a) => (window.Prism && window.Prism.tr ? window.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js

  const { theme, assets } = window.Prism;
  const S = theme.services;
  const PRIVILEGED = !theme.isDev;
  const root = document.documentElement;
  const content = document.getElementById('content');
  const nav = document.getElementById('nav');
  const searchInput = document.getElementById('search');

  let state = theme.get();
  let writingHere = false;
  // Zwei Seiten, eine Datei: „Prism anpassen“ (Aussehen) und „Einstellungen“ (alles andere)
  const APP = document.body.dataset.app === 'settings' ? 'settings' : 'customize';
  const PAGE_URL = { customize: 'index.html', settings: 'prefs.html' };
  let activeSection = APP === 'settings' ? 'general' : 'themes';

  /* ======================================================================
     Icons (feste SVG-Pfade, 24×24, Linien)
     ====================================================================== */

  const ICONS = {
    themes: '<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1.3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="15.5" cy="10" r="1.3"/><path d="M12 21c-1.7 0-2.5-1-2.5-2.3 0-1.5 1.2-2.2 2.6-2.2H14c2.8 0 4.5-1.6 4.5-4"/>',
    look: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
    fonts: '<path d="M3 19 8 5l5 14M5 14h6"/><path d="M15.5 12.5c.5-1 1.5-1.5 2.7-1.5 1.7 0 2.8 1 2.8 2.7V19M21 15.5c-.8-.4-1.7-.5-2.6-.5-1.6 0-2.9.8-2.9 2.2 0 1.2.9 1.9 2.2 1.9 1.4 0 2.6-.8 3.3-2"/>',
    tabs: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M3 12h18M6 8V6a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v2"/>',
    home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
    arrange: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    background: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 4 4 3-3 6 6"/><circle cx="16" cy="8.5" r="1.5"/>',
    searchbar: '<rect x="2.5" y="7" width="19" height="10" rx="5"/><circle cx="8" cy="12" r="2"/><path d="m9.5 13.5 1.5 1.5M13 12h5"/>',
    shortcuts: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    performance: '<path d="M4 15a8 8 0 1 1 16 0"/><path d="m12 15 4-5"/><path d="M4 19h16"/>',
    bookmarks: '<path d="M7 3.5h10a1 1 0 0 1 1 1V21l-6-4-6 4V4.5a1 1 0 0 1 1-1z"/>',
    folder: '<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.4l2 2h8.6A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
    privacy: '<path d="M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
    features: '<path d="M4 6h16M4 12h10M4 18h7"/><path d="m17 14 2 2 3-4"/>',
    extensions: '<path d="M8 4h4v2a2 2 0 1 0 4 0V4h4v6h-2a2 2 0 1 0 0 4h2v6h-6v-2a2 2 0 1 0-4 0v2H4v-6h2a2 2 0 1 0 0-4H4V4z"/>',
    updates: '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/><path d="M12 8v5l3 2"/>',
    keyboard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h1M11 10h1M15 10h2M7 14h10"/>',
    general: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l2 2M15 8l2 2"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
    download: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
    trash: '<path d="M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    save: '<path d="M6 4h12v16l-6-4-6 4z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    downloads: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    language: '<path d="M4 5h9M8 3v2M11 5c-1 4-4 7-7 8M6 9c1 2 3 3 5 4M13 21l4-9 4 9M14.5 18h5"/>',
    sites: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/><path d="m9 15 2 2 4-4"/>',
    network: '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M12 7v5M12 12l-6 5.5M12 12l6 5.5"/>',
    browsing: '<path d="M4 4l6 16 2-7 7-2z"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    brush: '<path d="M18 3 9 12l3 3 9-9a2.1 2.1 0 0 0-3-3z"/><path d="M9 12c-3 0-5 2-5 5 0 1-1 2-2 2 2 2 5 2 7 0 2-2 2-5 0-7z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  };

  const iconTemplate = document.createElement('template');
  function icon(name) {
    iconTemplate.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
    return iconTemplate.content.firstChild;
  }

  /* ======================================================================
     Kleine Helfer
     ====================================================================== */

  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key === 'class') el.className = value;
      else if (key === 'style') el.style.cssText = value;
      else if (key === 'dataset') Object.assign(el.dataset, value);
      else if (key in el && typeof value !== 'string') el[key] = value;
      else el.setAttribute(key, value === true ? '' : value);
    }
    el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return el;
  }

  const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  const patchFor = (path, value) => path.split('.').reduceRight((acc, key) => ({ [key]: acc }), value);

  /** Speichert eine Änderung, ohne die eigene Seite neu aufzubauen (sonst springt z. B. der Slider) */
  function save(path, value) {
    writingHere = true;
    try { theme.update(patchFor(path, value)); } finally { writingHere = false; }
  }

  let toastTimer = 0;
  function toast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2400);
  }

  /** Dateiauswahl öffnen und die gewählte Datei zurückgeben */
  function pickFile(accept) {
    return new Promise((resolve) => {
      const input = h('input', { type: 'file', accept, hidden: true });
      input.addEventListener('change', () => { resolve(input.files[0] || null); input.remove(); }, { once: true });
      document.body.append(input);
      input.click();
    });
  }

  const accept = (kind) => assets.KINDS[kind].exts.map((e) => `.${e}`).join(',');

  /** Löscht ein Asset, wenn es weder im aktuellen noch in einem gespeicherten Theme vorkommt */
  async function cleanupAsset(id) {
    if (!id) return;
    const used = JSON.stringify([theme.get(), ...theme.library().map((e) => e.theme)]).includes(`asset:${id}`);
    if (!used) await assets.remove(id);
  }

  /* ======================================================================
     Zeilen-Bausteine
     ====================================================================== */

  function row(label, hint, control, { block = false } = {}) {
    return h('div', { class: `row${block ? ' row--block' : ''}`, dataset: { search: `${label} ${hint || ''}`.toLowerCase() } },
      h('div', { class: 'row__label' }, h('span', {}, label), hint ? h('small', {}, hint) : null),
      block ? control : h('div', { class: 'row__control' }, control));
  }

  function toggle(label, checked, onChange) {
    return h('button', {
      class: 'switch', role: 'switch', 'aria-label': label, 'aria-checked': String(!!checked),
      onClick: (e) => {
        const next = e.currentTarget.getAttribute('aria-checked') !== 'true';
        e.currentTarget.setAttribute('aria-checked', String(next));
        onChange(next);
      },
    });
  }

  const toggleRow = (label, path, hint, after) => row(label, hint, toggle(label, getPath(state, path), (v) => { save(path, v); after && after(v); }));

  function rangeRow(label, path, { min, max, step = 1, format = (v) => v, hint } = {}) {
    const value = getPath(state, path);
    const out = h('output', {}, format(value));
    const input = h('input', {
      type: 'range', min, max, step, value, 'aria-label': label,
      onInput: (e) => { const v = Number(e.target.value); out.textContent = format(v); save(path, v); },
    });
    return row(label, hint, h('div', { class: 'range' }, input, out));
  }

  function segmented(label, current, options, onChange) {
    const group = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
    for (const [value, text] of options) {
      group.append(h('button', {
        'aria-pressed': String(value === current),
        onClick: (e) => {
          group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
          e.currentTarget.setAttribute('aria-pressed', 'true');
          onChange(value);
        },
      }, text));
    }
    return group;
  }

  const segmentRow = (label, path, options, hint, after) =>
    row(label, hint, segmented(label, getPath(state, path), options, (v) => { save(path, v); after && after(v); }));

  const colorInput = (label, value, onInput) => h('input', { type: 'color', value, 'aria-label': label, onInput: (e) => onInput(e.target.value) });

  const colorRow = (label, path, hint) => row(label, hint, colorInput(label, getPath(state, path), (v) => save(path, v)));

  /** Farbe mit "Automatisch" (leerer Wert = Textfarbe des Themes) */
  function optionalColorRow(label, path, hint) {
    const value = getPath(state, path);
    const picker = colorInput(label, value || state.colors.text, (v) => save(path, v));
    picker.hidden = !value;
    const seg = segmented(label, value ? 'custom' : 'auto', [['auto', tr('Automatic')], ['custom', tr('Custom')]], (mode) => {
      picker.hidden = mode === 'auto';
      save(path, mode === 'auto' ? '' : picker.value);
    });
    return row(label, hint, [seg, picker]);
  }

  function accentRow() {
    const presets = ['#8b9dff', '#60a5fa', '#22d3ee', '#34d399', '#fbbf24', '#fb923c', '#fb7185', '#c084fc', '#e4e4e7'];
    const picker = colorInput(tr('Custom accent color'), state.colors.accent, (v) => { save('colors.accent', v); mark(v); });
    const dots = presets.map((c) => h('button', {
      class: 'swatch-dot', style: `background:${c}`, title: c, 'aria-label': tr('Accent color {0}', c),
      onClick: () => { picker.value = c; save('colors.accent', c); mark(c); },
    }));
    const mark = (v) => dots.forEach((d) => d.setAttribute('aria-pressed', String(d.title.toLowerCase() === v.toLowerCase())));
    mark(state.colors.accent);
    return row(tr('Accent color'), tr('Active tab, switches, focus'), [h('div', { class: 'swatches' }, dots), picker]);
  }

  function textRow(label, path, { hint, placeholder = '', maxlength = 60 } = {}) {
    return row(label, hint, h('input', {
      class: 'field', type: 'text', value: getPath(state, path), placeholder, maxlength: String(maxlength), 'aria-label': label,
      onInput: (e) => save(path, e.target.value),
    }));
  }

  /** Auswahl einer Schrift: mitgelieferte + hochgeladene (+ "wie Oberfläche") */
  function fontRow(label, path, { allowInherit = false, sample } = {}) {
    const current = getPath(state, path);
    const select = h('select', { class: 'field', 'aria-label': label, onChange: (e) => { save(path, e.target.value); preview(); } });
    if (allowInherit) select.append(h('option', { value: 'inherit' }, tr('Same as interface')));
    for (const [value, text] of Object.entries(theme.FONT_LABELS)) select.append(h('option', { value }, text));
    const uploaded = assets.list('font');
    if (uploaded.length) {
      const og = h('optgroup', { label: tr('Custom fonts') });
      uploaded.forEach((f) => og.append(h('option', { value: `asset:${f.id}` }, f.name)));
      select.append(og);
    }
    select.value = current;
    const sampleEl = h('span', { class: 'font-sample', style: 'font-size:18px' }, sample || 'Aa');
    async function preview() {
      sampleEl.style.fontFamily = await assets.fontFamily(document, select.value, theme.FONTS[state.fonts.ui] || theme.FONTS.rounded);
    }
    preview();
    return row(label, null, [sampleEl, select]);
  }

  const group = (title, children, note) => h('section', { class: 'group' },
    title ? h('h2', { class: 'group__title' }, title) : null,
    h('div', { class: 'panel' }, children),
    note ? h('p', { class: 'group__note' }, note) : null);

  /* ======================================================================
     Bereiche
     ====================================================================== */

  // group = Überschrift in der linken Leiste. Prism anpassen = wie Prism aussieht, Einstellungen = was Prism tut.
  // Jede Einstellung steht genau an einem Ort; verwandte Bereiche verweisen mit jumpRow() dorthin.
  const ALL_SECTIONS = [
    // Prism anpassen
    { app: 'customize', group: tr('Appearance'), id: 'themes', title: tr('Themes'), lead: tr('Presets, plus saving, sharing and switching your own themes.'), render: renderThemes },
    { app: 'customize', group: tr('Appearance'), id: 'look', title: tr('Colors & Glass'), lead: tr('Accent and colors, glass effect, corner radius and spacing for the whole browser.'), render: renderLook, reset: ['colors', 'glass', 'radius', 'density'] },
    { app: 'customize', group: tr('Appearance'), id: 'fonts', title: tr('Fonts'), lead: tr('The interface font, and your own fonts to use anywhere in Prism.'), render: renderFonts, reset: ['fonts.ui'] },
    { app: 'customize', group: tr('Appearance'), id: 'tabs', title: tr('Tabs & Toolbars'), lead: tr('Where the tabs sit and how they look, compact mode and toolbar buttons.'), render: renderTabs, reset: ['tabs', 'features.autohide', 'features.workspaces'] },
    { app: 'customize', group: tr('New tab'), id: 'arrange', title: tr('Arrangement'), lead: tr('Drag clock, greeting, search, shortcuts and bookmarks to where you want them.'), render: renderArrange, reset: ['home.layout', 'home.place', 'home.tiles.style'] },
    { app: 'customize', group: tr('New tab'), id: 'background', title: tr('Background'), lead: tr('Wallpaper or gradient behind the new tab, dimming and blur.'), render: renderBackground, reset: ['home.wallpaper', 'home.dim', 'home.blur'] },
    { app: 'customize', group: tr('New tab'), id: 'clock', title: tr('Clock & Greeting'), lead: tr('The large clock, the greeting below it and their fonts.'), render: renderClock, reset: ['clock', 'greeting', 'fonts.clock', 'fonts.greeting'] },
    { app: 'customize', group: tr('New tab'), id: 'searchbar', title: tr('Search Field'), lead: tr('The search field on the new tab: style, width and placeholder.'), render: renderSearchField, reset: ['home.search'] },
    { app: 'customize', group: tr('New tab'), id: 'shortcuts', title: tr('Shortcuts'), lead: tr('Your shortcut tiles: which sites, shape, size and names.'), render: renderShortcuts, reset: ['home.tiles.show', 'home.tiles.shape', 'home.tiles.size', 'home.tiles.columns', 'home.tiles.labels', 'home.tiles.glass'] },
    { app: 'customize', group: tr('New tab'), id: 'bookmarks', title: tr('Bookmarks'), lead: tr('Which bookmarks and folders appear on the new tab, import and the bookmarks toolbar.'), render: renderBookmarks },
    // Einstellungen
    { app: 'settings', group: tr('General'), id: 'general', title: tr('General'), lead: tr('Default browser, startup, passwords, backup and setup.'), render: renderGeneral },
    { app: 'settings', group: tr('General'), id: 'features', title: tr('Features'), lead: tr('Mouse gestures, command palette, workspaces, containers and keyboard shortcuts.'), render: renderFeatures, reset: ['features.gestures', 'features.palette'] },
    { app: 'settings', group: tr('General'), id: 'search', title: tr('Search'), lead: tr('Search engine and what the address bar suggests.'), render: renderSearchEngines },
    { app: 'settings', group: tr('Privacy & Security'), id: 'privacy', title: tr('Privacy'), lead: tr('Privacy mode, what is kept on exit, tracking protection and the ad blocker.'), render: renderPrivacy },
    { app: 'settings', group: tr('Privacy & Security'), id: 'sites', title: tr('Websites'), lead: tr('What sites may do (notifications, location, camera, autoplay …), exceptions and stored data.'), render: renderSites },
    { app: 'settings', group: tr('Privacy & Security'), id: 'extensions', title: tr('Extensions'), lead: tr('Add-ons from the add-on store and extensions from the Chrome Web Store.'), render: renderExtensions },
    { app: 'settings', group: tr('System'), id: 'performance', title: tr('Performance'), lead: tr('Performance mode, memory, sleeping tabs and hardware acceleration.'), render: renderPerformance },
    { app: 'settings', group: tr('System'), id: 'browsing', title: tr('Browsing'), lead: tr('Zoom, page fonts, scrolling, keyboard, media and warnings.'), render: renderBrowsing },
    { app: 'settings', group: tr('System'), id: 'downloads', title: tr('Downloads & Files'), lead: tr('Where downloaded files are saved and how PDFs open.'), render: renderDownloads },
    { app: 'settings', group: tr('System'), id: 'language', title: tr('Language & Translation'), lead: tr('Prism language, languages for websites, spell checking and translation.'), render: renderLanguage },
    { app: 'settings', group: tr('System'), id: 'network', title: tr('Network'), lead: tr('Encrypted DNS, proxy and certificates.'), render: renderNetwork },
    { app: 'settings', group: tr('System'), id: 'updates', title: tr('About Prism'), lead: tr('Version and updates.'), render: renderUpdates },
  ];
  // Alte Adressen (Links, Befehlspalette, ältere Prism-Versionen)
  const ALIASES = { home: 'arrange' };
  const SECTIONS = ALL_SECTIONS.filter((s) => s.app === APP);

  function resetSection(section) {
    // Schlüssel dürfen Pfade sein ('home.tiles.size'): nur dieser Teil wird zurückgesetzt
    const patch = {};
    for (const path of section.reset) {
      const keys = path.split('.');
      let node = patch;
      keys.slice(0, -1).forEach((k) => { node = node[k] || (node[k] = {}); });
      node[keys[keys.length - 1]] = theme.clone(getPath(theme.DEFAULTS, path));
    }
    theme.update(patch);
    toast(tr('{0} reset', section.title));
  }

  function page(section, ...groups) {
    return h('div', { class: 'page' },
      h('header', { class: 'page__head' },
        h('div', {}, h('h1', {}, section.title), h('p', { class: 'lead' }, section.lead)),
        section.reset ? h('button', { class: 'btn btn--quiet', onClick: () => resetSection(section) }, icon('reset'), tr('Reset')) : null),
      ...groups);
  }

  /* ---------- Allgemein ---------- */

  const PROTON_PASS = 'https://addons.mozilla.org/firefox/addon/proton-pass/';
  const AMO = 'https://addons.mozilla.org/de/firefox/';

  const browserWindow = () => S.wm.getMostRecentWindow('navigator:browser');
  const note = (text) => h('p', { class: 'empty', style: 'padding:18px' }, text);

  /** Schalter für eine Firefox-Berechtigung: an = blockieren (2), aus = fragen (0) */
  function blockRow(label, hint, pref, onChange) {
    return row(label, hint, toggle(label, S.prefs.getIntPref(pref, 0) === 2, (v) => { S.prefs.setIntPref(pref, v ? 2 : 0); if (onChange) onChange(v); }));
  }

  /** Schalter für eine Firefox-Einstellung (true/false). Gesperrte Werte sind nicht änderbar. */
  function prefToggleRow(label, hint, pref, { invert = false, fallback = false, onChange = null } = {}) {
    const value = S.prefs.getBoolPref(pref, fallback);
    const sw = toggle(label, invert ? !value : value, (v) => { S.prefs.setBoolPref(pref, invert ? !v : v); if (onChange) onChange(v); });
    if (S.prefs.prefIsLocked(pref)) { sw.disabled = true; sw.title = tr('Set by Prism'); }
    return row(label, hint, sw);
  }

  /** Verweis auf einen anderen Bereich (auch auf der anderen Seite). Jede Einstellung steht nur an einem Ort. */
  function jumpRow(label, hint, id, buttonText) {
    const target = ALL_SECTIONS.find((x) => x.id === id);
    const go = () => {
      if (target.app === APP) location.hash = id;
      else location.href = `${PAGE_URL[target.app]}#${id}`;
    };
    const r = row(label, hint, h('button', { class: 'btn btn--quiet', onClick: go }, icon(id), buttonText || target.title, icon('chevron')));
    r.classList.add('row--jump');
    return r;
  }

  /* ---------- Lesezeichen (Prism anpassen) ---------- */

  function renderBookmarks(section) {
    const bm = window.Prism.bookmarks;
    if (!bm) return page(section, group(tr('Bookmarks'), [note(tr('Only works inside Prism.'))]));

    let items = state.home.bookmarks.items.slice();
    const byGuid = new Map();
    const open = new Set(['toolbar_____']);
    let filter = '';

    const selectedList = h('ol', { class: 'bm-selected', 'aria-label': tr('Selected') });
    const treeBox = h('div', { class: 'bm-tree', role: 'tree', 'aria-label': tr('All bookmarks') }, h('p', { class: 'bm-empty' }, tr('Loading…')));
    const live = h('p', { class: 'sr-only', 'aria-live': 'polite' });
    const nameOf = (guid) => { const n = byGuid.get(guid); return n ? (n.title || (n.url ? new URL(n.url).hostname : tr('Folder'))) : tr('Deleted bookmark'); };

    function commit(next, message) {
      items = next;
      save('home.bookmarks.items', items.slice());
      drawSelected();
      drawTree();
      if (message) live.textContent = message;
    }
    const toggleItem = (guid, on) => commit(on ? [...items, guid] : items.filter((g) => g !== guid), tr(on ? '{0} added' : '{0} removed', nameOf(guid)));
    const moveItem = (from, to) => {
      if (to < 0 || to >= items.length || from === to) return;
      const next = items.slice();
      const [g] = next.splice(from, 1);
      next.splice(to, 0, g);
      commit(next, tr('{0}: position {1}', nameOf(g), to + 1));
    };

    function drawSelected() {
      if (!items.length) {
        selectedList.replaceChildren(h('li', { class: 'bm-empty' }, tr('Nothing selected. Tick bookmarks or folders below.')));
        return;
      }
      selectedList.replaceChildren(...items.map((guid, i) => {
        const node = byGuid.get(guid);
        const grip = h('span', { class: 'bm-grip', title: tr('Drag to reorder') }, icon('grip'));
        const li = h('li', { class: 'bm-sel', dataset: { index: String(i) } },
          grip,
          icon(node && node.children ? 'folder' : 'bookmarks'),
          h('span', { class: 'bm-sel__name' }, nameOf(guid)),
          node && node.children ? h('span', { class: 'bm-meta' }, tr('{0} items', node.children.length)) : null,
          h('button', { class: 'icon-btn', 'aria-label': tr('Move up'), disabled: i === 0, onClick: () => moveItem(i, i - 1) }, icon('up')),
          h('button', { class: 'icon-btn', 'aria-label': tr('Move down'), disabled: i === items.length - 1, onClick: () => moveItem(i, i + 1) }, icon('down')),
          h('button', { class: 'icon-btn', 'aria-label': tr('Remove {0}', nameOf(guid)), onClick: () => toggleItem(guid, false) }, icon('x')));
        // Ziehen am Griff (Maus, Stift, Finger)
        grip.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          grip.setPointerCapture(e.pointerId);
          const startY = e.clientY;
          let target = i;
          li.classList.add('is-dragging');
          const rows = [...selectedList.children];
          const onMove = (ev) => {
            li.style.transform = `translateY(${ev.clientY - startY}px)`;
            target = rows.reduce((best, r, j) => {
              const rect = r.getBoundingClientRect();
              return ev.clientY > rect.top + rect.height / 2 ? j : best;
            }, 0);
            if (ev.clientY < rows[0].getBoundingClientRect().top + rows[0].getBoundingClientRect().height / 2) target = 0;
          };
          const onUp = () => {
            grip.removeEventListener('pointermove', onMove);
            li.classList.remove('is-dragging');
            li.style.transform = '';
            moveItem(i, target);
          };
          grip.addEventListener('pointermove', onMove);
          grip.addEventListener('pointerup', onUp, { once: true });
          grip.addEventListener('pointercancel', onUp, { once: true });
        });
        return li;
      }));
    }

    const matches = (n) => !filter || (n.title || '').toLowerCase().includes(filter) || (n.url || '').toLowerCase().includes(filter) || (n.children || []).some(matches);

    function treeRow(n, depth) {
      const isFolder = Array.isArray(n.children);
      const expanded = isFolder && (open.has(n.guid) || !!filter);
      const label = n.title || (n.url ? new URL(n.url).hostname : tr('Folder'));
      const check = h('input', { type: 'checkbox', checked: items.includes(n.guid), 'aria-label': tr('Show {0} on the new tab', label) });
      check.addEventListener('change', () => toggleItem(n.guid, check.checked));
      const twisty = isFolder
        ? h('button', { class: `bm-twisty${expanded ? ' is-open' : ''}`, 'aria-label': expanded ? tr('Collapse') : tr('Expand'), 'aria-expanded': String(expanded),
          onClick: () => { expanded ? open.delete(n.guid) : open.add(n.guid); drawTree(); } }, icon('chevron'))
        : h('span', { class: 'bm-twisty' });
      const rowEl = h('div', { class: 'bm-node', role: 'treeitem', style: `--depth:${depth}` },
        twisty, h('label', { class: 'bm-node__label' }, check, icon(isFolder ? 'folder' : 'bookmarks'), h('span', { class: 'bm-node__name' }, label),
          isFolder ? h('span', { class: 'bm-meta' }, String(n.children.length)) : h('span', { class: 'bm-meta' }, n.url ? new URL(n.url).hostname.replace(/^www\./, '') : '')));
      const out = [rowEl];
      if (expanded) for (const c of n.children) if (matches(c)) out.push(...treeRow(c, depth + 1));
      return out;
    }

    let roots = [];
    function drawTree() {
      const rows = roots.filter(matches).flatMap((n) => treeRow(n, 0));
      const total = byGuid.size - roots.length;
      treeBox.replaceChildren(...(total === 0
        ? [h('p', { class: 'bm-empty' }, tr('No bookmarks yet. Import some, or press Ctrl+D on a page.'))]
        : rows.length ? rows : [h('p', { class: 'bm-empty' }, tr('Nothing found.'))]));
    }

    bm.tree().then((tree) => {
      roots = tree;
      const index = (n) => { byGuid.set(n.guid, n); (n.children || []).forEach(index); };
      tree.forEach(index);
      drawSelected();
      drawTree();
    }).catch((err) => treeBox.replaceChildren(h('p', { class: 'bm-empty' }, tr('That didn’t work: {0}', err.message || err))));
    drawSelected();

    const search = h('input', { class: 'field bm-filter', type: 'search', placeholder: tr('Filter bookmarks'), 'aria-label': tr('Filter bookmarks'),
      onInput: (e) => { filter = e.target.value.trim().toLowerCase(); drawTree(); } });

    return page(section,
      group(tr('On the new tab'), [
        toggleRow(tr('Show bookmarks'), 'home.bookmarks.show', tr('As their own row next to your shortcuts. Folders open as a small window.')),
        row(tr('Selected'), tr('In this order. Drag or use the arrows.'), selectedList, { block: true }),
        row(tr('All bookmarks'), tr('Tick what should appear'), h('div', { class: 'bm-browse' }, search, treeBox), { block: true }),
        live,
      ], tr('If nothing is selected, nothing is shown. Bookmarks you delete disappear here too.')),
      group(tr('Appearance'), [
        toggleRow(tr('Show names'), 'home.bookmarks.labels', tr('Folders always show their name.')),
        jumpRow(tr('Shape and size'), tr('Same as your shortcuts'), 'shortcuts'),
        jumpRow(tr('Position'), tr('Where the bookmarks sit on the page'), 'arrange'),
      ]),
      group(tr('Import'), [
        row(tr('Import bookmarks'), tr('From Chrome, Edge, Brave, Opera or Firefox, or from an HTML file'), [
          h('button', { class: 'btn', onClick: () => bm.importFromBrowser() }, icon('download'), tr('From a browser')),
          h('button', { class: 'btn', onClick: () => importBookmarksFile(() => renderSection()) }, icon('upload'), tr('HTML file')),
        ]),
      ]),
      group(tr('Bookmarks toolbar'), [
        row(tr('Show the toolbar'), null, segmented(tr('Bookmarks toolbar'), bm.bar.get(), [['always', tr('Always')], ['newtab', tr('On new tabs')], ['never', tr('Never')]], (v) => bm.bar.set(v))),
      ], tr('Ctrl+Shift+O opens all bookmarks.')));
  }

  async function importBookmarksFile(done) {
    const file = await pickFile('.html,.htm');
    if (!file) return;
    try {
      const n = await window.Prism.bookmarks.importHtml(file);
      toast(tr('{0} bookmarks imported', n || 0));
      if (done) done();
    } catch (err) {
      toast(tr('That didn’t work: {0}', err.message || err));
    }
  }

  function renderGeneral(section) {
    if (!PRIVILEGED) return page(section, group(tr('General'), [note(tr('Only works inside Prism.'))]));

    const db = window.Prism.defaultBrowser;
    const isDefault = db ? db.isDefault() : false;
    const setBtn = h('button', {
      class: 'btn btn--primary',
      onClick: async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try {
          const result = await db.set();
          toast(result === 'done' ? tr('Prism is now your default browser') : tr('Windows: click “Set default” at the top'));
          if (result === 'done') renderSection();
        } catch (err) {
          toast(tr('That didn’t work: {0}', err.message || err));
        } finally {
          b.disabled = false;
        }
      },
    }, icon('general'), tr('Set as default'));
    const defaultRow = row(tr('Prism as default browser'),
      isDefault ? tr('Links from email, Discord and other apps open in Prism.') : tr('Links from other apps still open in another browser.'),
      isDefault ? h('span', { class: 'badge-ok' }, icon('check'), tr('Active')) : setBtn);

    const passRow = row(tr('Proton Pass'), tr('Free, end-to-end encrypted, open source, made in Switzerland. Unlimited passwords and devices.'),
      h('button', { class: 'btn', onClick: () => browserWindow()?.openTrustedLinkIn(PROTON_PASS, 'tab') }, icon('download'), tr('View extension')));

    return page(section,
      group(tr('Default browser'), [defaultRow,
        prefToggleRow(tr('Ask at startup'), tr('“Psst – Prism isn’t your default browser yet” at the top of the window.'), 'prism.defaultBrowser.ask', { fallback: true })],
        tr('Prism opens its page in Windows Settings. Click “Set default” there.')),
      group(tr('Startup'), [
        jumpRow(tr('Reopen tabs from last time'), tr('Part of the privacy mode: “Open tabs” under Keep on exit.'), 'privacy'),
      ]),
      group(tr('Passwords'), [passRow],
        tr('Prism deliberately doesn’t store passwords. A password manager like Proton Pass does it more securely and works on your phone too.')),
      group(tr('Backup'), [row(tr('All Prism settings'), tr('Theme, your themes, workspaces, shortcuts and “Stay signed in” as one file'), [
        h('button', { class: 'btn', onClick: exportBackup }, icon('download'), tr('Export')),
        h('button', { class: 'btn', onClick: importBackup }, icon('upload'), tr('Import')),
      ])], tr('Use it to set up Prism the same way on another computer. Custom fonts and images are not included.')),
      group(tr('Setup'), [row(tr('Run setup again'), tr('Theme, search, shortcuts, bookmarks, default browser and passwords, step by step.'),
        h('button', { class: 'btn', onClick: () => browserWindow()?.openTrustedLinkIn('chrome://prism/content/welcome/index.html', 'tab') }, icon('reset'), tr('Start')))]),
      PRIVILEGED ? oldProfilesGroup() : null);
  }

  /* ---------- Alte Profile aufräumen ----------
     Zeigt nur Profile, die sicher nicht benutzt werden: nie das aktuelle, nie ein gesperrtes (läuft gerade),
     nie eines, das in profiles.ini/installs.ini als Standard eingetragen ist. Löschen nur nach Bestätigung. */

  const prismAppData = () => S.dirsvc.get('UAppData', Components.interfaces.nsIFile).path; // %APPDATA%\Prism

  /** appData nur für Tests anders (Ordner mit Platzhalter-Profilen) */
  async function findOldProfiles(appData = prismAppData()) {
    const Ci = Components.interfaces;
    const current = PathUtils.normalize(PathUtils.profileDir).toLowerCase();
    const protectedPaths = new Set([current]);
    for (const file of ['profiles.ini', 'installs.ini']) {
      let text = '';
      try { text = await IOUtils.readUTF8(PathUtils.join(appData, file)); } catch (e) { continue; }
      // Geschützt: „Default=Pfad“ (installs.ini, [Install…]) und Profile mit „Default=1“ (profiles.ini)
      for (const section of text.split(/^\[/m)) {
        const get = (k) => (new RegExp('^' + k + '=(.*)$', 'm').exec(section) || [])[1]?.trim();
        const def = get('Default');
        const rel = def && def !== '1' ? def : (def === '1' ? get('Path') : null);
        if (!rel) continue;
        const abs = get('IsRelative') === '0' ? rel : PathUtils.join(appData, ...rel.split(/[\\/]/));
        protectedPaths.add(PathUtils.normalize(abs).toLowerCase());
      }
    }
    const candidates = [];
    try {
      for (const dir of await IOUtils.getChildren(PathUtils.join(appData, 'Profiles'))) candidates.push({ path: dir, kind: 'profile' });
    } catch (e) { /* keine */ }
    try {
      for (const dir of await IOUtils.getChildren(PathUtils.parent(appData))) {
        if (/[\\/]Prism-vor-Umzug-[\d-]+$/.test(dir)) candidates.push({ path: dir, kind: 'backup' });
      }
    } catch (e) { /* keine */ }

    const result = [];
    for (const c of candidates) {
      const key = PathUtils.normalize(c.path).toLowerCase();
      if (protectedPaths.has(key)) continue;
      const info = await IOUtils.stat(c.path).catch(() => null);
      if (!info || info.type !== 'directory') continue;
      if (c.kind === 'profile') {
        // Läuft dieses Profil gerade (anderes Prism-Fenster)? Dann ist es gesperrt.
        // Ein laufendes Prism hält parent.lock exklusiv offen → Lesen schlägt fehl
        const lockFile = PathUtils.join(c.path, 'parent.lock');
        if (await IOUtils.exists(lockFile)) {
          try { await IOUtils.read(lockFile, { maxBytes: 1 }); } catch (e) { continue; }
        }
      }
      const last = await IOUtils.stat(PathUtils.join(c.path, 'prefs.js')).then((i) => i.lastModified).catch(() => info.lastModified);
      result.push({ ...c, name: PathUtils.filename(c.path), size: await folderSize(c.path), last });
    }
    return result.sort((a, b) => a.last - b.last);
  }

  async function folderSize(path) {
    let total = 0;
    for (const child of await IOUtils.getChildren(path).catch(() => [])) {
      const info = await IOUtils.stat(child).catch(() => null);
      if (!info) continue;
      total += info.type === 'directory' ? await folderSize(child) : info.size;
    }
    return total;
  }

  async function deleteOldProfile(item, appData = prismAppData()) {
    const Ci = Components.interfaces;
    // Nochmals prüfen, ob es noch unbenutzt ist (seit dem Anzeigen könnte Prism es geöffnet haben)
    const still = (await findOldProfiles(appData)).some((p) => p.path === item.path);
    if (!still) throw new Error('in use');
    const service = Components.classes['@mozilla.org/toolkit/profile-service;1'].getService(Ci.nsIToolkitProfileService);
    for (const profile of service.profiles) {
      if (profile.rootDir && profile.rootDir.path.toLowerCase() === item.path.toLowerCase()) {
        profile.remove(false); // Eintrag in profiles.ini
        service.flush();
        break;
      }
    }
    await IOUtils.remove(item.path, { recursive: true });
  }

  window.PrismOldProfiles = { find: findOldProfiles, remove: deleteOldProfile }; // für tests/marionette

  function oldProfilesGroup() {
    const body = h('div', {}, h('p', { class: 'empty', style: 'padding:18px' }, tr('Looking for old profiles …')));
    const mb = (bytes) => tr('{0} MB', Math.max(1, Math.round(bytes / 1048576)));
    const fill = () => findOldProfiles().then((list) => {
      if (!list.length) { body.replaceChildren(h('p', { class: 'empty', style: 'padding:18px' }, tr('No old profiles. Only the one you are using is left.'))); return; }
      body.replaceChildren(...list.map((item) => {
        const btn = h('button', {
          class: 'btn btn--danger',
          onClick: async (e) => {
            const b = e.currentTarget;
            if (b.dataset.confirm !== '1') {
              b.dataset.confirm = '1';
              b.textContent = tr('Delete permanently?');
              setTimeout(() => { if (b.isConnected) { b.dataset.confirm = ''; b.replaceChildren(icon('trash'), tr('Delete')); } }, 5000);
              return;
            }
            b.disabled = true;
            try { await deleteOldProfile(item); toast(tr('Deleted: {0}', item.name)); } catch (err) { console.error(err); toast(tr('Couldn’t delete {0}. Is it in use?', item.name)); }
            fill();
          },
        }, icon('trash'), tr('Delete'));
        const what = item.kind === 'backup' ? tr('Backup from the move to Program Files') : tr('Profile');
        return row(item.name, tr('{0} · {1} · last used {2}', what, mb(item.size), new Date(item.last).toLocaleDateString()), btn);
      }));
    }).catch((err) => { console.error(err); body.replaceChildren(h('p', { class: 'empty', style: 'padding:18px' }, tr('Old profiles couldn’t be read.'))); });
    fill();
    return group(tr('Old profiles'), [body],
      tr('Left over from older Prism versions. The profile you are using now is never shown. Deleting cannot be undone.'));
  }

  /* ---------- Suche ---------- */

  /** Der Such-Dienst heisst je nach Firefox-Version anders */
  function searchService() {
    if (S.search) return S.search;
    for (const url of ['moz-src:///toolkit/components/search/SearchService.sys.mjs', 'resource://gre/modules/SearchService.sys.mjs']) {
      try { return ChromeUtils.importESModule(url).SearchService; } catch (e) { /* nächster Pfad */ }
    }
    throw new Error(tr('Search service not found'));
  }

  function renderSearchEngines(section) {
    if (!PRIVILEGED) return page(section, group(tr('Search'), [note(tr('Only works inside Prism.'))]));
    const select = h('select', { class: 'field', 'aria-label': tr('Default search engine'), disabled: true }, h('option', {}, tr('Loading …')));
    const selectPrivate = h('select', { class: 'field', 'aria-label': tr('Search engine in private windows'), disabled: true }, h('option', {}, tr('Loading …')));
    const listEl = h('div', {}, h('p', { class: 'empty', style: 'padding:18px' }, tr('Loading …')));
    const search = searchService();
    const reason = search.CHANGE_REASON?.USER ?? Components.interfaces.nsISearchService?.CHANGE_REASON_USER ?? 0;

    (async () => {
      await search.init();
      const engines = await search.getVisibleEngines();
      const fill = (sel, current) => {
        sel.replaceChildren(...engines.map((e) => h('option', { value: e.name }, e.name)));
        sel.value = current;
        sel.disabled = false;
      };
      fill(select, (await search.getDefault()).name);
      fill(selectPrivate, (await search.getDefaultPrivate()).name);
      select.addEventListener('change', async () => { await search.setDefault(search.getEngineByName(select.value), reason); toast(tr('Searching with {0}', select.value)); });
      selectPrivate.addEventListener('change', async () => { await search.setDefaultPrivate(search.getEngineByName(selectPrivate.value), reason); toast(tr('Private: {0}', selectPrivate.value)); });
      listEl.replaceChildren(...engines.map((e) => {
        const alias = (e.aliases || []).join(', ');
        return row(e.name, alias ? tr('Keyword: {0}', alias) : tr('Selectable below the address bar'),
          toggle(tr('{0} in the address bar', e.name), !e.hideOneOffButton, (v) => { e.hideOneOffButton = !v; }));
      }));
    })().catch((e) => { listEl.replaceChildren(note(tr('Error: {0}', e.message || e))); });

    return page(section,
      group(tr('Search engine'), [
        row(tr('Default'), tr('For searches from the address bar and the New Tab page.'), select),
        row(tr('In private windows'), null, selectPrivate),
      ]),
      group(tr('Address bar'), [
        prefToggleRow(tr('Show search suggestions'), tr('Sends every letter you type to the search engine, so it’s off by default.'), 'browser.search.suggest.enabled'),
        prefToggleRow(tr('Keep search terms'), tr('The results page shows your search terms instead of the long address.'), 'browser.urlbar.showSearchTerms.enabled', { fallback: true }),
      ]),
      group(tr('More search engines'), [listEl], tr('Enabled search engines appear below the address bar. Use the keyword (e.g. “@ddg weather”) to search there directly.')));
  }

  /* ---------- Downloads ---------- */

  function renderDownloads(section) {
    if (!PRIVILEGED) return page(section, group(tr('Downloads'), [note(tr('Only works inside Prism.'))]));
    const Ci = Components.interfaces;
    const pathEl = h('span', { class: 'path' }, '…');
    const showPath = async () => {
      try {
        const { Downloads } = ChromeUtils.importESModule('resource://gre/modules/Downloads.sys.mjs');
        pathEl.textContent = await Downloads.getPreferredDownloadsDirectory();
      } catch (e) { pathEl.textContent = '?'; }
    };
    showPath();
    const choose = () => {
      const fp = Components.classes['@mozilla.org/filepicker;1'].createInstance(Ci.nsIFilePicker);
      fp.init(window.browsingContext, tr('Download folder'), Ci.nsIFilePicker.modeGetFolder);
      fp.open((result) => {
        if (result !== Ci.nsIFilePicker.returnOK || !fp.file) return;
        S.prefs.setComplexValue('browser.download.dir', Ci.nsIFile, fp.file);
        S.prefs.setIntPref('browser.download.folderList', 2);
        showPath();
        toast(tr('Download folder saved'));
      });
    };
    return page(section,
      group(tr('Save'), [
        row(tr('Folder'), null, [pathEl, h('button', { class: 'btn', onClick: choose }, icon('downloads'), tr('Change'))]),
        prefToggleRow(tr('Always ask where to save files'), tr('Otherwise everything goes straight to the folder above.'), 'browser.download.useDownloadDir', { invert: true, fallback: true }),
        prefToggleRow(tr('Open the download list automatically'), tr('Briefly shows what’s downloading in the top right.'), 'browser.download.alwaysOpenPanel', { fallback: true }),
      ], tr('Whether the download list (Ctrl+J) is cleared on exit depends on the privacy mode. The files themselves always stay.')),
      group(tr('Files'), [
        prefToggleRow(tr('Open PDFs in Prism'), tr('Otherwise the Windows PDF app opens.'), 'pdfjs.disabled', { invert: true, fallback: false }),
      ]));
  }

  /* ---------- Sprache & Übersetzen ---------- */

  function renderLanguage(section) {
    if (!PRIVILEGED) return page(section, group(tr('Language'), [note(tr('Only works inside Prism.'))]));
    const LANGS = [['en-US,en', tr('English only')], ['de-CH,de,en-US,en', tr('German, then English')], ['de-CH,de', tr('German only')], ['en-US,en,de-CH,de', tr('English, then German')], ['fr-CH,fr,de-CH,de,en', tr('French, German, English')], ['it-CH,it,de-CH,de,en', tr('Italian, German, English')]];
    const raw = S.prefs.getStringPref('intl.accept_languages', '');
    const current = raw === 'und' ? '' : raw; // „und“ = unbestimmt, kein sinnvoller Wert
    const langSelect = h('select', { class: 'field', 'aria-label': tr('Language for websites'), onChange: (e) => { S.prefs.setStringPref('intl.accept_languages', e.target.value); toast(tr('Saved')); } },
      LANGS.map(([v, t]) => h('option', { value: v }, t)));
    if (current && !LANGS.some(([v]) => v === current)) langSelect.prepend(h('option', { value: current }, current));
    langSelect.value = current || LANGS[0][0];
    const spell = segmented(tr('Spell checking'), S.prefs.getIntPref('layout.spellcheckDefault', 1), [[0, tr('Off')], [1, tr('In text fields')], [2, tr('Everywhere')]],
      (v) => S.prefs.setIntPref('layout.spellcheckDefault', v));
    // Sprache von Prism selbst (Menüs, Einstellungen, Prism-Seiten). Firefox wechselt erst nach einem Neustart.
    const I = window.Prism.i18n;
    const requested = S.prefs.getStringPref('intl.locale.requested', 'en-US');
    const restartBtn = h('button', { class: 'btn', style: 'display:none', onClick: () => {
      const cancel = Components.classes['@mozilla.org/supports-PRBool;1'].createInstance(Components.interfaces.nsISupportsPRBool);
      S.obs.notifyObservers(cancel, 'quit-application-requested', 'restart');
      if (!cancel.data) S.startup.quit(S.startup.eAttemptQuit | S.startup.eRestart);
    } }, tr('Restart now'));
    const uiSelect = h('select', { class: 'field', 'aria-label': tr('Prism language'), onChange: (e) => {
      S.prefs.setStringPref('intl.locale.requested', e.target.value);
      restartBtn.style.display = '';
      toast(tr('Restart Prism to switch the language'));
    } }, I.languages.map(([v, label]) => h('option', { value: v }, label)));
    uiSelect.value = requested.toLowerCase().startsWith('de') ? 'de' : 'en-US';
    return page(section,
      group(tr('Language'), [row(tr('Prism language'), tr('Menus, settings and Prism pages. Takes effect after a restart.'), h('div', { class: 'row__control' }, uiSelect, restartBtn))]),
      group(tr('Websites'), [row(tr('Preferred language'), tr('Sites available in several languages are shown in this order.'), langSelect)]),
      group(tr('Writing'), [row(tr('Spell checking'), tr('Right-click a word to see suggestions.'), spell)]),
      group(tr('Translation'), [
        toggleRow(tr('Translate pages'), 'features.translate', tr('Runs on your computer, without Google. Language models are downloaded the first time.')),
      ], tr('Ctrl+Alt+T, Ctrl+K → “Translate page” or the translate icon in the address bar.')));
  }

  /* ---------- Websites (Berechtigungen und gespeicherte Daten pro Seite) ---------- */

  const PERM_LABELS = {
    camera: tr('Camera'), microphone: tr('Microphone'), geo: tr('Location'), 'desktop-notification': tr('Notifications'),
    'autoplay-media': tr('Autoplay'), popup: tr('Pop-up windows'), xr: tr('Virtual reality'), screen: tr('Screen sharing'),
    'persistent-storage': tr('Persistent storage'), midi: tr('MIDI devices'), 'midi-sysex': tr('MIDI devices (advanced)'), install: tr('Install add-ons'),
    'storage-access': tr('Third-party cookie access'), canvas: tr('Read canvas image data'), shortcuts: tr('Override keyboard shortcuts'),
    cookie: tr('Cookies'), 'https-only-load-insecure': 'Nur-HTTPS-Ausnahme', trackingprotection: tr('Tracking protection off'),
    'open-protocol-handler': tr('Open external apps'), 'local-network': tr('Local network'), speaker: tr('Choose speakers'),
  };
  const formatBytes = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} kB` : `${n} B`);

  function permissionLabel(p) {
    const P = S.perms;
    if (p.type === 'cookie') return p.capability === P.DENY_ACTION ? tr('Blocked') : p.capability === 8 ? tr('Until exit') : tr('Kept');
    if (p.capability === P.ALLOW_ACTION) return tr('Allowed');
    if (p.capability === P.DENY_ACTION) return tr('Blocked');
    if (p.capability === P.PROMPT_ACTION) return tr('Always ask');
    return tr('Value {0}', p.capability);
  }

  /** Alle Ausnahmen, die einzelne Seiten bekommen haben (Schloss-Symbol in der Adressleiste) */
  function permissionEditor() {
    const listEl = h('div', {});
    const filter = h('input', { class: 'field', type: 'search', placeholder: tr('Search sites'), 'aria-label': tr('Filter sites'), style: 'flex:1' });
    const entries = () => S.perms.all
      .filter((p) => PERM_LABELS[p.type] && /^https?:/.test(p.principal.origin))
      .sort((a, b) => a.principal.origin.localeCompare(b.principal.origin) || a.type.localeCompare(b.type));

    function draw() {
      const q = filter.value.trim().toLowerCase();
      const rows = entries().filter((p) => !q || p.principal.origin.toLowerCase().includes(q)).slice(0, 300).map((p) =>
        h('div', { class: 'list-item list-item--perm' },
          h('span', { class: 'perm-site' }, p.principal.origin.replace(/^https?:\/\//, '')),
          h('span', { class: 'perm-type' }, PERM_LABELS[p.type]),
          h('span', { class: `perm-cap${p.capability === S.perms.DENY_ACTION ? ' is-deny' : ''}` }, permissionLabel(p)),
          h('button', {
            class: 'icon-btn', title: tr('Remove exception'), 'aria-label': tr('Remove {0} for {1}', PERM_LABELS[p.type], p.principal.origin),
            onClick: () => { S.perms.removePermission(p); draw(); toast(tr('Exception removed')); },
          }, icon('trash'))));
      listEl.replaceChildren(...(rows.length ? rows : [note(q ? tr('No matching site.') : tr('No exceptions yet. When you allow or block something via the lock in the address bar, it appears here.'))]));
    }
    filter.addEventListener('input', draw);
    draw();
    return [h('div', { class: 'list-foot' }, filter), listEl];
  }

  /** Gespeicherte Website-Daten (Cookies, Speicher) mit Grösse, einzeln löschbar */
  function siteDataEditor() {
    const listEl = h('div', {}, note(tr('Loading …')));
    const total = h('span', { class: 'path' }, '…');
    let SDM;
    try { ({ SiteDataManager: SDM } = ChromeUtils.importESModule('resource:///modules/SiteDataManager.sys.mjs')); } catch (e) { return [note(tr('Not available.'))]; }

    async function load() {
      await SDM.updateSites();
      const sites = (await SDM.getSites()).sort((a, b) => b.usage - a.usage);
      total.textContent = tr('{0} sites, {1}', sites.length, formatBytes(sites.reduce((n, s) => n + (s.usage || 0), 0)));
      listEl.replaceChildren(...(sites.length ? sites.slice(0, 200).map((s) => h('div', { class: 'list-item list-item--perm' },
        h('span', { class: 'perm-site' }, s.baseDomain),
        h('span', { class: 'perm-type' }, s.cookies?.length ? tr('{0} cookies', s.cookies.length) : ''),
        h('span', { class: 'perm-cap' }, formatBytes(s.usage || 0)),
        h('button', {
          class: 'icon-btn', title: tr('Clear this site’s data'), 'aria-label': tr('Clear data for {0}', s.baseDomain),
          onClick: async () => { await SDM.remove([s.baseDomain]); toast(tr('{0}: data cleared', s.baseDomain)); load(); },
        }, icon('trash')))) : [note(tr('No site has stored data.'))]));
    }
    load().catch((e) => listEl.replaceChildren(note(tr('Error: {0}', e.message || e))));
    return [row(tr('Saved'), tr('Cookies, logins and offline data from websites.'), total), listEl];
  }

  function renderSites(section) {
    if (!PRIVILEGED) return page(section, group(tr('Websites'), [note(tr('Only works inside Prism.'))]));
    const modeChanged = () => { if (window.Prism.privacy) window.Prism.privacy.syncMode(); };
    const autoplay = segmented(tr('Autoplay'), S.prefs.getIntPref('media.autoplay.default', 1),
      [[0, tr('Allow')], [1, tr('Block audio')], [5, tr('Block all')]], (v) => { S.prefs.setIntPref('media.autoplay.default', v); toast(tr('Saved')); });
    return page(section,
      group(tr('Default for all sites'), [
        blockRow(tr('Block notifications'), tr('“This site wants to send notifications” no longer appears.'), 'permissions.default.desktop-notification', modeChanged),
        blockRow(tr('Block location'), tr('Sites can’t ask for your location.'), 'permissions.default.geo', modeChanged),
        blockRow(tr('Block camera'), tr('Allow individually for video calls.'), 'permissions.default.camera', modeChanged),
        blockRow(tr('Block microphone'), tr('Allow individually for calls.'), 'permissions.default.microphone', modeChanged),
        row(tr('Autoplay video and audio'), tr('Block audio: videos start muted or only after a click.'), autoplay),
        prefToggleRow(tr('Block pop-up windows'), tr('Windows that sites open without asking.'), 'dom.disable_open_during_load', { fallback: true }),
        prefToggleRow(tr('Warn when sites try to install add-ons'), null, 'xpinstall.whitelist.required', { fallback: true }),
      ], tr('The privacy mode sets the first four; changing one here turns it into a custom selection. To allow a single site: click the lock in the address bar.')),
      group(tr('Exceptions for individual sites'), permissionEditor(), tr('New exceptions: click the lock on the left of the address bar.')),
      group(tr('Stored data'), siteDataEditor(), tr('What is cleared automatically on exit is set by the privacy mode.')));
  }

  /* ---------- Netzwerk (DNS, Proxy, Zertifikate) ---------- */

  const DNS_PROVIDERS = [
    ['https://base.dns.mullvad.net/dns-query', tr('Mullvad with ad and tracker filter')],
    ['https://dns.mullvad.net/dns-query', tr('Mullvad without filter')],
    ['https://dns.quad9.net/dns-query', tr('Quad9 (Switzerland, blocks malicious sites)')],
    ['https://mozilla.cloudflare-dns.com/dns-query', tr('Cloudflare')],
  ];

  function renderNetwork(section) {
    if (!PRIVILEGED) return page(section, group(tr('Network'), [note(tr('Only works inside Prism.'))]));
    const P = S.prefs;
    const trrMode = P.getIntPref('network.trr.mode', 0);
    const uri = P.getStringPref('network.trr.uri', DNS_PROVIDERS[0][0]);
    const custom = h('input', { class: 'field', type: 'url', placeholder: 'https://…/dns-query', value: DNS_PROVIDERS.some(([u]) => u === uri) ? '' : uri, 'aria-label': tr('Custom DNS server'), hidden: DNS_PROVIDERS.some(([u]) => u === uri) });
    const dnsSelect = h('select', { class: 'field', 'aria-label': 'DNS-Anbieter' },
      DNS_PROVIDERS.map(([v, t]) => h('option', { value: v }, t)), h('option', { value: 'custom' }, tr('Custom server …')));
    dnsSelect.value = DNS_PROVIDERS.some(([u]) => u === uri) ? uri : 'custom';
    const setUri = (v) => { P.setStringPref('network.trr.uri', v); P.setStringPref('network.trr.custom_uri', v); toast(tr('DNS server saved')); };
    dnsSelect.addEventListener('change', () => {
      custom.hidden = dnsSelect.value !== 'custom';
      if (dnsSelect.value !== 'custom') setUri(dnsSelect.value); else custom.focus();
    });
    custom.addEventListener('change', () => {
      if (!/^https:\/\/[^\s]+$/.test(custom.value.trim())) { toast(tr('Please enter an https address')); return; }
      setUri(custom.value.trim());
    });
    const dnsMode = segmented(tr('Encrypted DNS'), trrMode === 3 ? 3 : trrMode === 5 ? 5 : 2,
      [[2, tr('Preferred')], [3, tr('Always')], [5, tr('Off')]], (v) => { P.setIntPref('network.trr.mode', v); toast(v === 3 ? tr('Encrypted DNS only') : v === 5 ? tr('Encrypted DNS off') : tr('Encrypted, with fallback')); });

    // Proxy
    const proxyType = P.getIntPref('network.proxy.type', 5);
    const field = (pref, label, { type = 'text', width = '' } = {}) => {
      const isInt = type === 'number';
      const el = h('input', {
        class: 'field', type, 'aria-label': label, placeholder: label, style: width,
        value: isInt ? String(P.getIntPref(pref, 0) || '') : P.getStringPref(pref, ''),
      });
      el.addEventListener('change', () => {
        if (isInt) { const n = parseInt(el.value, 10); P.setIntPref(pref, Number.isInteger(n) && n > 0 && n < 65536 ? n : 0); } else P.setStringPref(pref, el.value.trim());
        toast(tr('Saved'));
      });
      return el;
    };
    const manual = h('div', { class: 'proxy-fields', hidden: proxyType !== 1 },
      row(tr('HTTP and HTTPS proxy'), null, [field('network.proxy.http', tr('Address')), field('network.proxy.http_port', tr('Port'), { type: 'number', width: 'width:90px' })]),
      row(tr('SOCKS proxy (v5)'), tr('E.g. for Tor or an SSH tunnel.'), [field('network.proxy.socks', tr('Address')), field('network.proxy.socks_port', tr('Port'), { type: 'number', width: 'width:90px' })]),
      prefToggleRow(tr('DNS through the SOCKS proxy'), tr('Name lookups go through the proxy too.'), 'network.proxy.socks_remote_dns'),
      row(tr('No proxy for'), tr('Comma-separated, e.g. localhost, 192.168.1.0/24'), field('network.proxy.no_proxies_on', 'localhost, 127.0.0.1')));
    const pac = h('div', { hidden: proxyType !== 2 },
      row(tr('PAC file address'), null, field('network.proxy.autoconfig_url', 'https://…/proxy.pac')));
    const proxySeg = segmented(tr('Proxy'), [0, 1, 2, 4, 5].includes(proxyType) ? proxyType : 5,
      [[5, tr('Same as Windows')], [0, tr('None')], [4, tr('Automatic')], [1, tr('Manual')], [2, tr('PAC file')]], (v) => {
        P.setIntPref('network.proxy.type', v);
        if (v === 1) P.setBoolPref('network.proxy.share_proxy_settings', true);
        manual.hidden = v !== 1;
        pac.hidden = v !== 2;
        toast(tr('Proxy saved'));
      });

    const openDialog = (url, name) => browserWindow()?.openDialog(url, name, 'chrome,centerscreen,resizable,dialog=no');

    return page(section,
      group('DNS', [
        row(tr('Encrypted DNS'), tr('Preferred: falls back to normal DNS if the server can’t be reached. Always: no fallback.'), dnsMode),
        row(tr('Provider'), tr('Which server resolves website addresses.'), [dnsSelect, custom]),
      ], tr('Some antivirus programs and company networks block encrypted DNS. In that case keep “Preferred”.')),
      group(tr('Proxy'), [row(tr('Connection'), null, proxySeg), manual, pac]),
      group(tr('Security'), [
        row(tr('Certificates'), tr('Manage certificate authorities and your own certificates.'),
          h('button', { class: 'btn', onClick: () => openDialog('chrome://pippki/content/certManager.xhtml', 'mozilla:certmanager') }, icon('key'), tr('Manage'))),
        row(tr('Security devices'), tr('Smart cards and hardware keys (PKCS#11).'),
          h('button', { class: 'btn', onClick: () => openDialog('chrome://pippki/content/device_manager.xhtml', 'mozilla:devicemanager') }, icon('key'), tr('Manage'))),
        // security.OCSP.enabled ist eine Zahl: 0 = aus, 1 = an (2 = nur EV-Zertifikate)
        row(tr('Check certificates online (OCSP)'), tr('Asks whether a certificate has been revoked.'),
          toggle(tr('Check certificates online (OCSP)'), S.prefs.getIntPref('security.OCSP.enabled', 1) !== 0, (v) => S.prefs.setIntPref('security.OCSP.enabled', v ? 1 : 0))),
      ]));
  }

  /* ---------- Bedienung & Leistung ---------- */

  const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.2, 1.33, 1.5, 1.7, 2];

  function renderBrowsing(section) {
    if (!PRIVILEGED) return page(section, group(tr('Browsing'), [note(tr('Only works inside Prism.'))]));
    const P = S.prefs;
    const zoomSelect = h('select', { class: 'field', 'aria-label': tr('Default zoom'), disabled: true },
      ZOOMS.map((z) => h('option', { value: String(z) }, `${Math.round(z * 100)} %`)));
    (async () => {
      const { ZoomUI } = ChromeUtils.importESModule('resource:///modules/ZoomUI.sys.mjs');
      const value = await ZoomUI.getGlobalValue();
      const nearest = ZOOMS.reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a), 1);
      zoomSelect.value = String(nearest);
      zoomSelect.disabled = false;
    })().catch(() => { zoomSelect.value = '1'; zoomSelect.disabled = false; });
    zoomSelect.addEventListener('change', () => {
      const cps2 = Components.classes['@mozilla.org/content-pref/service;1'].getService(Components.interfaces.nsIContentPrefService2);
      cps2.setGlobal('browser.content.full-zoom', Number(zoomSelect.value), Components.utils.createLoadContext(), {
        handleCompletion: () => toast(tr('Default zoom: {0} %', Math.round(Number(zoomSelect.value) * 100))), handleError: () => toast(tr('That didn’t work')),
      });
    });

    const sizeRow = (label, hint, pref, sizes) => {
      const sel = h('select', { class: 'field', 'aria-label': label }, sizes.map(([v, t]) => h('option', { value: String(v) }, t)));
      sel.value = String(P.getIntPref(pref, sizes[0][0]));
      sel.addEventListener('change', () => { P.setIntPref(pref, Number(sel.value)); toast(tr('Saved')); });
      return row(label, hint, sel);
    };
    const sizes = [12, 14, 16, 18, 20, 22, 24].map((n) => [n, tr(n === 16 ? '{0} px (default)' : '{0} px', n)]);
    const minSizes = [[0, tr('None')], ...[9, 10, 11, 12, 14, 16, 18].map((n) => [n, `${n} px`])];

    return page(section,
      group(tr('Zoom and page fonts'), [
        row(tr('Default zoom'), tr('For all sites. Individual sites remember their own zoom (Ctrl + mouse wheel).'), zoomSelect),
        prefToggleRow(tr('Zoom text only'), tr('Images keep their size.'), 'browser.zoom.full', { invert: true, fallback: true }),
        sizeRow(tr('Font size'), tr('When a site doesn’t set its own size.'), 'font.size.variable.x-western', sizes),
        sizeRow(tr('Minimum size'), tr('Smaller text is enlarged to this size.'), 'font.minimum-size.x-western', minSizes),
      ]),
      group(tr('Scrolling and keyboard'), [
        prefToggleRow(tr('Smooth scrolling'), null, 'general.smoothScroll', { fallback: true }),
        prefToggleRow(tr('Scroll with middle click'), tr('Hold the middle mouse button and move the mouse.'), 'general.autoScroll', { fallback: true }),
        prefToggleRow(tr('Ctrl+Tab in recently used order'), tr('Switches to the last used tab instead of the next one.'), 'browser.ctrlTab.sortByRecentlyUsed'),
        prefToggleRow(tr('Search for text when you start typing'), tr('Just start typing, no Ctrl+F needed.'), 'accessibility.typeaheadfind'),
        prefToggleRow(tr('Caret browsing (F7)'), tr('Move through text and select it with the arrow keys.'), 'accessibility.browsewithcaret'),
      ]),
      group(tr('Media'), [
        prefToggleRow(tr('Keyboard media keys'), tr('Play/Pause controls videos and music in Prism.'), 'media.hardwaremediakeys.enabled', { fallback: true }),
        prefToggleRow(tr('Picture-in-picture button on videos'), tr('Keep watching in a small floating window.'), 'media.videocontrols.picture-in-picture.video-toggle.enabled', { fallback: true }),
      ]),
      group(tr('Warnings'), [
        prefToggleRow(tr('Warn before closing multiple tabs'), null, 'browser.tabs.warnOnClose'),
        prefToggleRow(tr('Warn before quitting with Ctrl+Q'), null, 'browser.warnOnQuitShortcut', { fallback: true }),
      ]));
  }

  /* ---------- Leistung ---------- */

  function renderPerformance(section) {
    if (!PRIVILEGED) return page(section, group(tr('Performance'), [note(tr('Only works inside Prism.'))]));
    const P = S.prefs;
    const hwAccel = toggle(tr('Hardware acceleration'), !P.getBoolPref('layers.acceleration.disabled', false), (v) => {
      P.setBoolPref('browser.preferences.defaultPerformanceSettings.enabled', false);
      P.setBoolPref('layers.acceleration.disabled', !v);
      toast(tr('Takes effect after restarting Prism'));
    });
    return page(section,
      ...performanceGroups(),
      group(tr('Graphics'), [
        row(tr('Hardware acceleration'), tr('Uses the graphics card. Only turn off if pages flicker or stay black.'), hwAccel),
      ]));
  }

  /** Leistungsmodus (Speed / Working / Gaming), RAM-Anzeige und „Speicher freigeben“ */
  function performanceGroups() {
    const PF = window.Prism.performance;
    if (!PF) return [];
    const mode = PF.mode();
    const cards = h('div', { class: 'mode-cards', role: 'radiogroup', 'aria-label': tr('Performance mode') },
      Object.entries(PF.MODES).map(([id, m]) => h('button', {
        class: 'mode-card', role: 'radio', 'aria-checked': String(id === mode),
        onClick: () => {
          const done = PF.setMode(id); // Gaming wechselt den Werbeblocker (beim ersten Mal mit Download)
          toast(tr('Performance mode: {0}', m.label)); renderSection();
          Promise.resolve(done).then(() => renderSection());
        },
      },
      h('span', { class: 'mode-card__title' }, m.label, id === PF.DEFAULT_MODE ? h('small', {}, tr('Recommended')) : null),
      h('span', { class: 'mode-card__text' }, m.lead))));
    const custom = mode === 'custom'
      ? h('p', { class: 'mode-custom' }, icon('check'), tr('Custom: changed individually below.'))
      : null;

    const usage = h('span', { class: 'row__value' }, '…');
    const gb = (bytes) => tr('{0} GB', (bytes / 1073741824).toFixed(1));
    const refresh = () => PF.memoryUsage().then((b) => { usage.textContent = gb(b); }).catch(() => { usage.textContent = '–'; });
    refresh();
    const free = h('button', { class: 'btn', onClick: () => {
      const n = PF.freeMemory();
      toast(n ? tr(n > 1 ? '{0} tabs put to sleep, memory released' : '{0} tab put to sleep, memory released', n) : tr('Memory released'));
      window.setTimeout(refresh, 2500);
    } }, tr('Free up memory'));

    const restartNote = PF.needsRestart()
      ? row(tr('Restart needed'), tr('Rendering and extension changes take effect after a restart.'), h('button', { class: 'btn', onClick: () => PF.restart() }, tr('Restart now')))
      : null;
    const AB = window.Prism.adblock;
    const adNote = AB && AB.current() === 'full'
      ? row(tr('Ad blocker'), tr('uBlock Origin uses about 130 MB in every mode. uBlock Origin Lite blocks almost as well with only a few MB.'),
        h('button', { class: 'btn', onClick: () => { location.hash = 'privacy'; } }, icon('privacy'), tr('Privacy'), icon('chevron')))
      : null;

    return [
      group(tr('Performance mode'), [cards, custom, restartNote, adNote].filter(Boolean),
        tr('Gaming suits playing or working in other apps: Prism then uses as little memory as possible. Fewer processes take effect as tabs are closed or put to sleep.')),
      group(tr('Memory'), [
        row(tr('Memory in use'), tr('All Prism processes together.'), h('div', { class: 'row__control' }, usage, free)),
        segmentRow(tr('Put inactive tabs to sleep'), 'features.sleepAfter', [[0, tr('Never')], [10, tr('10 min')], [15, tr('15 min')], [30, tr('30 min')], [60, tr('1 hour')]],
          tr('Saves memory. A sleeping tab reloads when you click it. Tabs playing audio stay awake.')),
        row(tr('Free memory in the background'), tr('When Prism is not in front, it gives unused memory back to Windows. Switching back can take a moment.'),
          segmented(tr('Free memory in the background'), String(PF.current().backgroundTrim),
            [['0', tr('Off')], ['10', tr('After 10 s')], ['30', tr('After 30 s')], ['120', tr('After 2 min')]],
            (v) => { PF.apply({ backgroundTrim: Number(v) }); renderSection(); })),
        row(tr('Save memory'), tr('Prism cleans up more often and keeps fewer images and videos in memory. Uses a bit more CPU. Also frees memory when you have not used the mouse or keyboard for 3 minutes.'),
          toggle(tr('Save memory'), PF.current().memorySaver, (v) => { PF.apply({ memorySaver: v }); renderSection(); })),
      ]),
    ];
  }

  /* ---------- Sichern (Export/Import aller Prism-Einstellungen) ---------- */

  function downloadJson(data, filename) {
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function cookieOrigins() {
    return S.perms.all.filter((p) => p.type === 'cookie' && p.capability === S.perms.ALLOW_ACTION).map((p) => p.principal.origin);
  }

  function exportBackup() {
    let keys = {};
    try { keys = JSON.parse(S.prefs.getStringPref('prism.keys', '{}')); } catch { keys = {}; }
    downloadJson({
      prismBackup: 1,
      created: new Date().toISOString(),
      theme: theme.get(),
      themes: theme.library(),
      workspaces: workspaceList(),
      keys,
      stayLoggedIn: cookieOrigins(),
    }, `prism-backup-${new Date().toISOString().slice(0, 10)}.json`);
    toast(tr('Backup exported'));
  }

  async function importBackup() {
    const file = await pickFile('application/json,.json');
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
      if (!data || data.prismBackup !== 1) throw new Error();
    } catch {
      toast(tr('This file is not a Prism backup'));
      return;
    }
    if (!confirm(tr('Replace all Prism settings with the backup?'))) return;
    // Jeder Teil wird geprüft: nur bekannte Felder und Typen werden übernommen
    if (data.theme && typeof data.theme === 'object') theme.replace(data.theme);
    if (Array.isArray(data.themes)) {
      const lib = data.themes.filter((e) => e && typeof e === 'object' && e.theme && typeof e.theme === 'object')
        .slice(0, 100).map((e, i) => ({ id: `t${Date.now().toString(36)}${i}`, theme: theme.normalize(e.theme) }));
      S.prefs.setStringPref(theme.LIBRARY, JSON.stringify(lib));
    }
    if (Array.isArray(data.workspaces)) {
      const list = data.workspaces.filter((w) => w && typeof w.id === 'string' && typeof w.name === 'string').slice(0, 30)
        .map((w, i) => ({ id: w.id.replace(/[^\w-]/g, '').slice(0, 30) || `ws${i}`, name: w.name.slice(0, 40), color: /^#[0-9a-f]{6}$/i.test(w.color) ? w.color : WS_COLORS[i % WS_COLORS.length] }));
      if (list.length) S.prefs.setStringPref(WS_PREF, JSON.stringify(list));
    }
    if (data.keys && typeof data.keys === 'object') {
      window.Prism.keys.reset();
      for (const [id, combo] of Object.entries(data.keys)) window.Prism.keys.set(id, combo);
    }
    if (Array.isArray(data.stayLoggedIn)) {
      for (const origin of data.stayLoggedIn.slice(0, 500)) {
        if (typeof origin !== 'string' || !/^https?:\/\/[\w.-]+(:\d+)?$/.test(origin)) continue;
        S.perms.addFromPrincipal(S.scriptSecurityManager.createContentPrincipalFromOrigin(origin), 'cookie', S.perms.ALLOW_ACTION);
      }
    }
    toast(tr('Backup imported'));
    renderSection();
  }

  /* ---------- Themes ---------- */

  /** Kleine Vorschau eines Themes: Wallpaper + Mini-Fenster in den Theme-Farben */
  function themeArt(t) {
    const art = h('div', { class: 'card__art' },
      h('div', { class: 'mini' },
        h('div', { class: 'mini__bar', style: `background:${t.colors.base}` },
          h('span', { class: 'mini__tab', style: `background:${t.colors.accent}` }),
          h('span', { class: 'mini__tab', style: `background:${t.colors.surface}` })),
        h('span', { class: 'mini__clock' }, '12:30')));
    art.style.background = theme.wallpaperCss(t.home.wallpaper);
    if (assets.refId(t.home.wallpaper)) assets.wallpaperCss(t.home.wallpaper).then((css) => { art.style.background = css; });
    return art;
  }

  function renderThemes(section) {
    const nameInput = h('input', { class: 'field', type: 'text', value: state.name, maxlength: '40', 'aria-label': tr('Theme name') });
    const saveRow = row(tr('Save current theme'), tr('Saves all settings under this name in “My themes”'),
      [nameInput, h('button', {
        class: 'btn btn--primary',
        onClick: () => { const n = theme.saveToLibrary(nameInput.value); toast(tr('“{0}” saved', n)); renderSection(); },
      }, icon('save'), tr('Save'))]);

    const mine = theme.library();
    const mineGallery = h('div', { class: 'gallery' }, mine.length
      ? mine.map((entry) => h('div', { class: 'card', 'aria-pressed': String(entry.theme.name === state.name) },
        h('button', { class: 'card__hit', style: 'all:unset;cursor:pointer;display:block', title: `${entry.theme.name} anwenden`, onClick: () => { theme.applyFromLibrary(entry.id); toast(tr('“{0}” active', entry.theme.name)); } },
          themeArt(theme.normalize(entry.theme)),
          h('div', { class: 'card__label' }, h('span', {}, entry.theme.name))),
        h('button', {
          class: 'card__remove', title: tr('Delete'), 'aria-label': tr('Delete {0}', entry.theme.name),
          onClick: () => { if (confirm(tr('Delete theme “{0}”?', entry.theme.name))) { theme.removeFromLibrary(entry.id); renderSection(); } },
        }, icon('x'))))
      : h('p', { class: 'empty', style: 'grid-column:1/-1;padding:16px 0' }, tr('No themes of your own yet. Customize everything and save it above.')));

    const presetGallery = h('div', { class: 'gallery' }, theme.PRESETS.map((preset) => {
      const t = theme.normalize(preset);
      return h('button', {
        class: 'card', 'aria-pressed': String(state.name === preset.name),
        onClick: () => { theme.applyPreset(preset); toast(tr('Preset “{0}” active', preset.name)); },
      }, themeArt(t), h('div', { class: 'card__label' }, h('span', {}, preset.name)));
    }));

    return page(section,
      group(tr('Your theme'), [saveRow]),
      group(tr('My themes'), [mineGallery]),
      group(tr('Presets'), [presetGallery], tr('A preset replaces all current settings. Save your theme first if you want to keep it.')),
      group(tr('Share'), [row(tr('As a file'), tr('Export themes as .json or import them from someone else'), [
        h('button', { class: 'btn', onClick: exportTheme }, icon('download'), tr('Export')),
        h('button', { class: 'btn', onClick: importTheme }, icon('upload'), tr('Import')),
      ])], tr('Custom fonts and images are not included in the file, only their names.')));
  }

  function exportTheme() {
    const data = JSON.stringify({ prismTheme: 2, ...theme.get() }, null, 2);
    const a = h('a', {
      href: URL.createObjectURL(new Blob([data], { type: 'application/json' })),
      download: `${(state.name || 'prism-theme').replace(/[^\w\- ]+/g, '').trim() || 'prism-theme'}.prism-theme.json`,
    });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function importTheme() {
    const file = await pickFile('application/json,.json');
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data !== 'object' || !data.colors) throw new Error(tr('not a Prism theme'));
      const name = theme.addToLibrary(data); // normalize() übernimmt nur bekannte Felder
      toast(tr('“{0}” added to “My themes”', name));
      renderSection();
    } catch {
      toast(tr('This file is not a valid Prism theme'));
    }
  }

  /* ---------- Aussehen ---------- */

  function renderLook(section) {
    const pct = (v) => `${Math.round(v * 100)} %`;
    return page(section,
      group(tr('Colors'), [
        accentRow(),
        colorRow(tr('Background'), 'colors.base', tr('Window frame and tab bar')),
        colorRow(tr('Surfaces'), 'colors.surface', tr('Address bar, menus, settings')),
        colorRow(tr('Text'), 'colors.text'),
      ]),
      group(tr('Glass'), [
        toggleRow(tr('Glass toolbars'), 'glass.chrome', tr('The wallpaper shows through tabs and address bar')),
        rangeRow(tr('Toolbar dimming'), 'glass.tint', { min: 0.2, max: 0.95, step: 0.05, format: pct }),
        rangeRow(tr('Blur'), 'glass.blur', { min: 0, max: 60, format: (v) => `${v} px` }),
        rangeRow(tr('Glass opacity'), 'glass.opacity', { min: 0, max: 0.3, step: 0.01, format: pct, hint: tr('Tiles, search field, buttons') }),
      ]),
      group(tr('Shape'), [
        rangeRow(tr('Corner radius'), 'radius', { min: 0, max: 22, format: (v) => `${v} px` }),
        segmentRow(tr('Spacing'), 'density', [['compact', tr('Compact')], ['normal', tr('Normal')], ['spacious', tr('Airy')]]),
      ]));
  }

  /* ---------- Schriften ---------- */

  function renderFonts(section) {
    const list = assets.list('font');
    const items = list.map((f) => {
      const sample = h('div', { class: 'font-sample' }, 'Prism 12:30', h('small', {}, f.name));
      assets.fontFamily(document, `asset:${f.id}`, '').then((family) => { if (family) sample.style.fontFamily = family; });
      return h('div', { class: 'list-item list-item--simple' }, sample,
        h('button', {
          class: 'icon-btn', title: tr('Delete'), 'aria-label': tr('Delete {0}', f.name),
          onClick: async () => {
            if (!confirm(tr('Delete font “{0}”? Areas using it switch to the default font.', f.name))) return;
            const ref = `asset:${f.id}`;
            const t = theme.get();
            const patch = { fonts: {} };
            for (const k of ['ui', 'clock', 'greeting']) if (t.fonts[k] === ref) patch.fonts[k] = k === 'ui' ? 'rounded' : 'inherit';
            theme.update(patch);
            await assets.remove(f.id);
            renderSection();
          },
        }, icon('trash')));
    });

    const upload = h('button', {
      class: 'btn',
      onClick: async () => {
        const file = await pickFile(accept('font'));
        if (!file) return;
        try {
          const entry = await assets.put(file, 'font');
          if (!(await assets.loadFont(document, entry.id))) {
            await assets.remove(entry.id);
            toast(tr('This font file couldn’t be read'));
            return;
          }
          toast(tr('Font “{0}” added', entry.name));
          renderSection();
        } catch (err) { toast(err.message); }
      },
    }, icon('upload'), tr('Upload font'));

    return page(section,
      group(tr('Usage'), [
        fontRow(tr('Interface'), 'fonts.ui', { sample: 'Tabs Aa' }),
        jumpRow(tr('Clock and greeting'), tr('Their fonts are set with the clock'), 'clock'),
      ]),
      group(tr('Custom fonts'), [
        ...(items.length ? items : [h('p', { class: 'empty', style: 'padding:18px' }, tr('No custom fonts yet.'))]),
        h('div', { class: 'list-foot' }, upload),
      ], tr('Supported: TTF, OTF, WOFF, WOFF2. The files stay on your computer.')));
  }

  /* ---------- Tabs ---------- */

  function renderTabs(section) {
    return page(section,
      group(tr('Tabs'), [
        segmentRow(tr('Position'), 'tabs.position', [['top', tr('Top')], ['side', tr('Side')]]),
        segmentRow(tr('Style'), 'tabs.style', [['pill', tr('Floating')], ['classic', tr('Classic')], ['minimal', tr('Minimal')]], tr('Floating: rounded pills with spacing')),
        rangeRow(tr('Width'), 'tabs.width', { min: 120, max: 320, step: 10, format: (v) => `${v} px`, hint: tr('Only with tabs on top') }),
        segmentRow(tr('Close button'), 'tabs.closeButton', [['always', tr('Always')], ['hover', tr('On hover')]]),
        toggleRow(tr('Glow on the active tab'), 'tabs.glow'),
        PRIVILEGED ? prefToggleRow(tr('Preview on hover'), tr('Shows a small image of the page when you hover over a tab.'), 'browser.tabs.hoverPreview.showThumbnails', { fallback: true }) : null,
      ]),
      group(tr('Toolbars'), [
        toggleRow(tr('Compact mode'), 'features.autohide', tr('Tabs and address bar slide away and reappear when the mouse moves to the top.')),
        toggleRow(tr('Workspace button'), 'features.workspaces', tr('Shows the current workspace on the left of the toolbar.')),
        jumpRow(tr('Bookmarks toolbar'), tr('Always, only on new tabs, or never'), 'bookmarks'),
      ], tr('To move toolbar buttons: right-click the toolbar → “Customize Toolbar”.')));
  }

  /* ---------- Startseite ---------- */

  function renderBackground(section) {
    const gallery = h('div', { class: 'gallery' });
    fillWallpapers(gallery);
    return page(section,
      group(tr('Wallpaper'), [gallery], tr('Your own images: click “+” at the end. The window colors are set under Colors & Glass.')),
      group(tr('Effect'), [
        rangeRow(tr('Dimming'), 'home.dim', { min: 0, max: 0.85, step: 0.05, format: (v) => `${Math.round(v * 100)} %` }),
        rangeRow(tr('Blur'), 'home.blur', { min: 0, max: 40, format: (v) => `${v} px` }),
      ]));
  }

  function renderSearchField(section) {
    return page(section,
      group(tr('Search field'), [
        toggleRow(tr('Show search field'), 'home.search.show'),
        segmentRow(tr('Style'), 'home.search.style', [['glass', tr('Glass')], ['solid', tr('Filled')], ['outline', tr('Outline')]]),
        rangeRow(tr('Width'), 'home.search.width', { min: 320, max: 900, step: 10, format: (v) => `${v} px` }),
        textRow(tr('Placeholder'), 'home.search.placeholder', { maxlength: 50 }),
      ]),
      group(tr('Search engine'), [
        jumpRow(tr('Search engine'), tr('The field searches with your default search engine'), 'search'),
      ]));
  }

  function renderShortcuts(section) {
    return page(section,
      group(tr('Appearance'), [
        toggleRow(tr('Show shortcuts'), 'home.tiles.show'),
        segmentRow(tr('Shape'), 'home.tiles.shape', [['rounded', tr('Rounded')], ['circle', tr('Round')], ['square', tr('Square')]]),
        rangeRow(tr('Size'), 'home.tiles.size', { min: 64, max: 160, step: 4, format: (v) => `${v} px` }),
        rangeRow(tr('Per row'), 'home.tiles.columns', { min: 0, max: 10, format: (v) => (v ? String(v) : tr('Auto')) }),
        toggleRow(tr('Show names'), 'home.tiles.labels', tr('Only for shortcuts. Bookmarks have their own switch.')),
        toggleRow(tr('Glass tile'), 'home.tiles.glass', tr('Off: only the image or letter')),
      ], tr('Shape, size and glass also apply to the bookmarks on the new tab. Grid, list or dock: under Arrangement.')),
      group(tr('Shortcuts'), shortcutEditor(), tr('Click the image on the left to choose your own.')));
  }

  /* ---------- Anordnung: Elemente in einer Live-Vorschau an eine von 9 Stellen ziehen ---------- */

  function renderArrange(section) {
    const ITEMS = [['clock', tr('Clock')], ['greeting', tr('Greeting')], ['search', tr('Search')], ['tiles', tr('Shortcuts')], ['bookmarks', tr('Bookmarks')]];
    const SLOT_NAMES = {
      tl: tr('top left'), tc: tr('top center'), tr: tr('top right'),
      ml: tr('middle left'), mc: tr('center'), mr: tr('middle right'),
      bl: tr('bottom left'), bc: tr('bottom center'), br: tr('bottom right'),
    };
    let place = theme.placement(state);

    const frame = h('iframe', { src: '../home/index.html', tabindex: '-1', title: tr('Preview'), 'aria-hidden': 'true' });
    const zones = {};
    const grid = h('div', { class: 'arrange__grid' }, theme.SLOTS.map((id) => (zones[id] = h('div', { class: 'arrange__zone', dataset: { slot: id } }))));
    const chips = {};
    const live = h('p', { class: 'sr-only', 'aria-live': 'polite' });

    function move(key, slot) {
      place = { ...place, [key]: slot };
      save(`home.place.${key}`, slot);
      draw();
      live.textContent = tr('{0}: {1}', ITEMS.find((i) => i[0] === key)[1], SLOT_NAMES[slot]);
    }

    // Ausgeblendete Elemente bleiben verschiebbar, sind aber grau
    const shown = {
      clock: state.clock.show, greeting: state.greeting.show, search: state.home.search.show,
      tiles: state.home.tiles.show, bookmarks: state.home.bookmarks.show && state.home.bookmarks.items.length > 0,
    };
    function draw() {
      for (const id of theme.SLOTS) zones[id].replaceChildren();
      for (const [key] of ITEMS) {
        chips[key].classList.toggle('is-hidden', !shown[key]);
        zones[place[key]].append(chips[key]);
      }
    }

    for (const [key, label] of ITEMS) {
      const chip = h('button', { class: 'arrange__chip', type: 'button', title: tr('Drag, or use the arrow keys') }, label);
      chip.setAttribute('aria-label', `${label}${shown[key] ? '' : ` (${tr('hidden')})`} – ${tr('Drag, or use the arrow keys')}`);
      chips[key] = chip;

      // Ziehen mit Maus, Stift oder Finger
      chip.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        chip.setPointerCapture(e.pointerId);
        const start = { x: e.clientX, y: e.clientY };
        let over = null;
        chip.classList.add('is-dragging');
        const onMove = (ev) => {
          chip.style.transform = `translate(${ev.clientX - start.x}px, ${ev.clientY - start.y}px)`;
          chip.style.pointerEvents = 'none';
          const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.arrange__zone');
          chip.style.pointerEvents = '';
          if (over !== target) { over?.classList.remove('is-over'); over = target; over?.classList.add('is-over'); }
        };
        const onUp = () => {
          chip.removeEventListener('pointermove', onMove);
          chip.classList.remove('is-dragging');
          chip.style.transform = '';
          over?.classList.remove('is-over');
          if (over && over.dataset.slot !== place[key]) move(key, over.dataset.slot);
          chip.focus();
        };
        chip.addEventListener('pointermove', onMove);
        chip.addEventListener('pointerup', onUp, { once: true });
        chip.addEventListener('pointercancel', onUp, { once: true });
      });

      // Tastatur: Pfeiltasten verschieben um eine Stelle
      chip.addEventListener('keydown', (e) => {
        const dir = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
        if (!dir) return;
        e.preventDefault();
        const i = theme.SLOTS.indexOf(place[key]);
        const r = Math.min(2, Math.max(0, Math.floor(i / 3) + dir[0]));
        const c = Math.min(2, Math.max(0, (i % 3) + dir[1]));
        const next = theme.SLOTS[r * 3 + c];
        if (next !== place[key]) { move(key, next); chip.focus(); }
      });
    }
    draw();

    const LAYOUT_NAMES = [['center', tr('Center')], ['split', tr('Split')], ['top', tr('Top left')], ['dock', tr('Dock')], ['minimal', tr('Minimal')]];
    const applyLayout = (layout) => theme.update({ home: { layout, place: { clock: '', greeting: '', search: '', tiles: '', bookmarks: '' }, tiles: { style: '' } } });

    return page(section,
      group(tr('Drag into place'), [
        h('div', { class: 'arrange' }, h('div', { class: 'arrange__preview' }, frame), grid),
        live,
      ], tr('Several elements in the same place are stacked: clock, greeting, search, shortcuts, bookmarks.')),
      group(tr('Starting point'), [
        row(tr('Layout'), tr('Puts everything back to a ready-made arrangement'), segmented(tr('Layout'), state.home.layout, LAYOUT_NAMES, applyLayout)),
        row(tr('Shortcuts as'), null, segmented(tr('Shortcuts as'), place.style, [['grid', tr('Grid')], ['list', tr('List')], ['dock', tr('Dock')]], (v) => save('home.tiles.style', v))),
      ]),
      group(tr('Show or hide'), [
        jumpRow(tr('Clock'), null, 'clock'), jumpRow(tr('Greeting'), null, 'clock'),
        jumpRow(tr('Search field'), null, 'searchbar'), jumpRow(tr('Shortcuts'), null, 'shortcuts'), jumpRow(tr('Bookmarks'), null, 'bookmarks'),
      ], tr('Grey elements in the preview are hidden. Each one is switched on in its own area.')));
  }

  async function fillWallpapers(gallery) {
    const selected = state.home.wallpaper;
    const items = Object.entries(theme.GRADIENTS).map(([id, g]) => ({ id: `gradient:${id}`, name: g.name }));
    try {
      const files = await (await fetch('../assets/backgrounds/list.json')).json();
      files.forEach((file, i) => items.push({ id: `builtin:${file}`, name: tr('Image {0}', i + 1) }));
    } catch { /* keine mitgelieferten Bilder */ }
    for (const a of assets.list('wallpaper')) items.push({ id: `asset:${a.id}`, name: a.name, assetId: a.id });

    const cards = items.map((item) => {
      const art = h('div', { class: 'card__art' });
      art.style.background = theme.wallpaperCss(item.id);
      if (item.assetId) assets.wallpaperCss(item.id).then((css) => { art.style.background = css; });
      const card = h('div', { class: 'card', 'aria-pressed': String(item.id === selected) },
        h('button', {
          style: 'all:unset;cursor:pointer;display:block', title: item.name,
          onClick: () => {
            gallery.querySelectorAll('.card').forEach((c) => c.setAttribute('aria-pressed', 'false'));
            card.setAttribute('aria-pressed', 'true');
            save('home.wallpaper', item.id);
          },
        }, art, h('div', { class: 'card__label' }, h('span', {}, item.name))),
        item.assetId ? h('button', {
          class: 'card__remove', title: tr('Delete'), 'aria-label': tr('Delete {0}', item.name),
          onClick: async () => {
            if (theme.get().home.wallpaper === item.id) save('home.wallpaper', theme.DEFAULTS.home.wallpaper);
            await cleanupAsset(item.assetId);
            fillWallpapers(gallery);
          },
        }, icon('x')) : null);
      return card;
    });

    cards.push(h('button', {
      class: 'card card--add',
      onClick: async () => {
        const file = await pickFile(accept('wallpaper'));
        if (!file) return;
        try {
          const entry = await assets.put(file, 'wallpaper');
          save('home.wallpaper', `asset:${entry.id}`);
          state = theme.get();
          fillWallpapers(gallery);
          toast(tr('Background added'));
        } catch (err) { toast(err.message); }
      },
    }, icon('image'), tr('Custom image')));
    gallery.replaceChildren(...cards);
  }

  function shortcutEditor() {
    const items = state.home.shortcuts.map((s) => ({ ...s }));
    const listEl = h('div', {});

    const commit = () => save('home.shortcuts', items.filter((s) => s.url.trim()));

    function draw() {
      listEl.replaceChildren(...items.map((sc, index) => {
        const thumb = h('button', { class: 'thumb', title: tr('Choose image'), 'aria-label': tr('Choose image') }, (sc.name || '?').slice(0, 1).toUpperCase());
        const imageId = assets.refId(sc.icon);
        if (imageId) assets.url(imageId).then((src) => { if (src) thumb.replaceChildren(h('img', { src, alt: '' })); });
        thumb.addEventListener('click', async () => {
          const file = await pickFile(accept('icon'));
          if (!file) return;
          try {
            const entry = await assets.put(file, 'icon');
            const old = assets.refId(sc.icon);
            sc.icon = `asset:${entry.id}`;
            commit();
            await cleanupAsset(old);
            draw();
          } catch (err) { toast(err.message); }
        });

        return h('div', { class: 'list-item' },
          thumb,
          h('input', { class: 'field', type: 'text', value: sc.name, placeholder: tr('Name'), maxlength: '40', 'aria-label': tr('Name'), onChange: (e) => { sc.name = e.target.value.trim(); commit(); draw(); } }),
          h('input', { class: 'field', type: 'url', value: sc.url, placeholder: 'https://…', 'data-field': 'url', 'aria-label': tr('Address'), onChange: (e) => { sc.url = e.target.value.trim(); commit(); } }),
          h('div', { class: 'item-actions' },
            imageId ? h('button', { class: 'icon-btn', title: tr('Remove image'), 'aria-label': tr('Remove image'), onClick: async () => { sc.icon = ''; commit(); await cleanupAsset(imageId); draw(); } }, icon('image')) : null,
            h('button', { class: 'icon-btn', title: tr('Move up'), 'aria-label': tr('Move up'), disabled: index === 0, onClick: () => { items.splice(index - 1, 0, items.splice(index, 1)[0]); commit(); draw(); } }, icon('up')),
            h('button', { class: 'icon-btn', title: tr('Move down'), 'aria-label': tr('Move down'), disabled: index === items.length - 1, onClick: () => { items.splice(index + 1, 0, items.splice(index, 1)[0]); commit(); draw(); } }, icon('down')),
            h('button', { class: 'icon-btn', title: tr('Remove'), 'aria-label': tr('Remove'), onClick: async () => { const [gone] = items.splice(index, 1); commit(); await cleanupAsset(assets.refId(gone.icon)); draw(); } }, icon('trash'))));
      }));
      if (!items.length) listEl.append(h('p', { class: 'empty', style: 'padding:18px' }, tr('No shortcuts.')));
    }
    draw();

    const add = h('button', {
      class: 'btn',
      onClick: () => { items.push({ name: '', url: '', icon: '' }); draw(); listEl.querySelector('.list-item:last-child input')?.focus(); },
    }, icon('plus'), tr('Add shortcut'));

    return [listEl, h('div', { class: 'list-foot' }, add)];
  }

  /* ---------- Uhr & Begrüssung ---------- */

  function renderClock(section) {
    return page(section,
      group(tr('Clock'), [
        toggleRow(tr('Show clock'), 'clock.show'),
        toggleRow(tr('Liquid Glass'), 'clock.glass', tr('The wallpaper shows through the digits')),
        segmentRow(tr('Glass style'), 'clock.glassStyle', [['frost', tr('Frosted')], ['clear', tr('Clear')]]),
        optionalColorRow(tr('Glass color'), 'clock.glassColor', tr('Frosted glass only. Clock and greeting')),
        segmentRow(tr('Format'), 'clock.format24', [[true, '24 h'], [false, '12 h']]),
        toggleRow(tr('Seconds'), 'clock.seconds'),
        toggleRow(tr('Date below'), 'clock.date'),
      ]),
      group(tr('Clock: font'), [
        fontRow(tr('Font'), 'fonts.clock', { allowInherit: true, sample: '12:30' }),
        rangeRow(tr('Size'), 'clock.size', { min: 40, max: 180, step: 5, format: (v) => `${v} %` }),
        rangeRow(tr('Weight'), 'clock.weight', { min: 100, max: 900, step: 100, format: (v) => String(v) }),
        rangeRow(tr('Letter spacing'), 'clock.spacing', { min: -10, max: 20, format: (v) => `${v}` }),
        optionalColorRow(tr('Color'), 'clock.color', tr('Applies when Liquid Glass is off')),
      ]),
      group(tr('Greeting'), [
        toggleRow(tr('Show greeting'), 'greeting.show'),
        toggleRow(tr('Liquid Glass'), 'greeting.glass'),
        fontRow(tr('Font'), 'fonts.greeting', { allowInherit: true, sample: tr('Hello') }),
        rangeRow(tr('Size'), 'greeting.size', { min: 50, max: 200, step: 5, format: (v) => `${v} %` }),
        rangeRow(tr('Weight'), 'greeting.weight', { min: 100, max: 900, step: 100, format: (v) => String(v) }),
        optionalColorRow(tr('Color'), 'greeting.color'),
      ]),
      group(tr('Texts'), [
        textRow(tr('Your name'), 'greeting.name', { maxlength: 30, hint: tr('Added after the greeting') }),
        textRow(tr('Morning'), 'greeting.morning', { hint: '05:00 – 11:59' }),
        textRow(tr('Afternoon'), 'greeting.afternoon', { hint: '12:00 – 17:59' }),
        textRow(tr('Evening'), 'greeting.evening', { hint: '18:00 – 21:59' }),
        textRow(tr('Night'), 'greeting.night', { hint: '22:00 – 04:59' }),
      ]));
  }

  /* ---------- Privatsphäre ---------- */

  /** Datenschutz-Modus (Null / Normal / Ultra) und was beim Beenden behalten wird */
  function privacyModeGroups() {
    const P = window.Prism.privacy;
    if (!P) return [];
    const state = P.current();
    const mode = P.detectMode(state);
    const modes = Object.entries(P.MODES);
    const cards = h('div', { class: 'mode-cards', role: 'radiogroup', 'aria-label': tr('Privacy mode') },
      modes.map(([id, m]) => h('button', {
        class: 'mode-card', role: 'radio', 'aria-checked': String(id === mode),
        onClick: () => { P.setMode(id); toast(tr('Privacy mode: {0}', m.label)); renderSection(); },
      },
      h('span', { class: 'mode-card__title' }, m.label, id === P.DEFAULT_MODE ? h('small', {}, tr('Recommended')) : null),
      h('span', { class: 'mode-card__text' }, m.lead))));
    const custom = mode === 'custom'
      ? h('p', { class: 'mode-custom' }, icon('check'), tr('Custom: set individually below.'))
      : null;

    const items = P.ITEMS.map((item) => row(item.label, item.hint,
      toggle(tr('Keep {0}', item.label), !state[item.id], (v) => { P.apply({ [item.id]: !v }); renderSection(); })));

    return [
      group(tr('Mode'), [cards, custom].filter(Boolean),
        tr('Each mode also sets “Protection” and the website permissions under Websites. Clearing applies from the next exit. Ads are blocked in every mode.')),
      group(tr('Keep on exit'), items, tr('On = kept. Off = cleared when Prism closes. Any change turns this into a custom selection.')),
    ];
  }

  /** Werbeblocker: uBlock Origin oder uBlock Origin Lite (ui/shared/adblock.js) */
  function adblockGroups() {
    const AB = window.Prism.adblock;
    if (!AB) return [];
    const now = AB.current();
    const status = h('p', { class: 'mode-custom', hidden: true });
    const seg = segmented(tr('Ad blocker'), now, Object.entries(AB.OPTIONS).map(([id, o]) => [id, o.label]), async (v) => {
      if (v === AB.current()) return;
      seg.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      status.hidden = false;
      try {
        await AB.set(v, (text) => { status.textContent = text; });
        toast(tr('Ad blocker: {0}', AB.OPTIONS[v].label));
      } catch (e) {
        console.error(e);
        toast(tr('That didn’t work. Is Prism online?'));
      }
      renderSection();
    });
    return [group(tr('Ad blocker'), [row(AB.OPTIONS[now].label, AB.OPTIONS[now].hint, seg), status],
      tr('Both are made by the developer of uBlock Origin. Lite is downloaded from addons.mozilla.org when you switch to it.'))];
  }

  function renderPrivacy(section) {
    const facts = [
      tr('No telemetry, no studies, no crash reports (locked)'),
      tr('Search with DuckDuckGo, Google & co. removed'),
      tr('Ad blocker built in (uBlock Origin or Lite)'),
      tr('DNS via Mullvad with ad and tracker filter'),
      tr('No passwords in the browser (use Proton Pass instead)'),
    ];
    const factsGroup = group(tr('Always on'), [h('div', { class: 'status-list' }, facts.map((f) => h('div', {}, icon('check'), h('span', {}, f))))]);
    if (!PRIVILEGED) return page(section, factsGroup);
    const cookiesCleared = window.Prism.privacy ? window.Prism.privacy.current().cookies : true;
    // Schutz-Schalter gehören zum Modus: danach Modus neu erkennen und die Karten oben nachführen
    const modeChanged = () => { if (window.Prism.privacy) window.Prism.privacy.syncMode(); renderSection(); };
    const BANNER_PREFS = ['cookiebanners.service.mode', 'cookiebanners.service.mode.privateBrowsing'];
    const bannerRow = row(tr('Reject cookie banners'), tr('“We use cookies” pop-ups are hidden (EasyList Cookie List) and rejected on known sites.'),
      toggle(tr('Reject cookie banners'), S.prefs.getIntPref(BANNER_PREFS[0], 0) !== 0,
        (v) => { for (const n of BANNER_PREFS) S.prefs.setIntPref(n, v ? 1 : 0); modeChanged(); }));

    const trackingSeg = segmented(tr('Tracking protection'), S.prefs.getStringPref('browser.contentblocking.category', 'strict') === 'strict' ? 'strict' : 'standard',
      [['standard', tr('Standard')], ['strict', tr('Strict')]], (v) => { S.prefs.setStringPref('browser.contentblocking.category', v); toast(v === 'strict' ? tr('Strict: blocks more, occasionally breaks sites') : tr('Standard: blocks known trackers')); modeChanged(); });

    const resetClear = (b) => { b.dataset.confirm = ''; b.replaceChildren(icon('trash'), tr('Clear now')); };
    const clearBtn = h('button', {
      class: 'btn btn--danger',
      onClick: (e) => {
        const b = e.currentTarget;
        if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = tr('Really clear?'); setTimeout(() => resetClear(b), 4000); return; }
        const C = Components.interfaces.nsIClearDataService;
        S.clearData.deleteData(C.CLEAR_COOKIES_AND_SITE_DATA | C.CLEAR_ALL_CACHES, () => toast(tr('Cookies, site data and cache cleared')));
        resetClear(b);
      },
    }, icon('trash'), tr('Clear now'));

    return page(section,
      ...privacyModeGroups(),
      group(tr('Protection'), [
        row(tr('Tracking protection'), tr('Strict also blocks fingerprinting and trackers in third-party content.'), trackingSeg),
        prefToggleRow(tr('HTTPS only'), tr('Ask before opening unencrypted sites.'), 'dom.security.https_only_mode', { fallback: true, onChange: modeChanged }),
        prefToggleRow(tr('Ask sites not to sell your data'), tr('Sends “Global Privacy Control” to every site.'), 'privacy.globalprivacycontrol.enabled', { onChange: modeChanged }),
        bannerRow,
      ]),
      ...adblockGroups(),
      group(tr('Website permissions'), [
        jumpRow(tr('Notifications, location, camera, microphone'), tr('Set by the privacy mode, changeable under Websites.'), 'sites'),
      ]),
      group(tr('Data'), [row(tr('Cookies, site data and cache'), tr('Clear immediately, e.g. when a site is stuck. You’ll be signed out everywhere, including “Stay signed in” sites.'), clearBtn)]),
      cookiesCleared
        ? group(tr('Stay signed in'), exceptionEditor(),
          tr('Cookies for these sites are not cleared on exit. Subdomains (e.g. www.) are included.'))
        : null,
      factsGroup);
  }

  function exceptionEditor() {
    if (!PRIVILEGED) return [h('p', { class: 'empty', style: 'padding:18px' }, tr('This list only works inside Prism.'))];
    const ALLOW = S.perms.ALLOW_ACTION;
    const listEl = h('div', {});
    const origins = () => S.perms.all
      .filter((p) => p.type === 'cookie' && p.capability === ALLOW)
      .map((p) => p.principal.origin)
      .sort();

    function draw() {
      const rows = origins().map((origin) => h('div', { class: 'list-item list-item--simple' },
        h('span', {}, origin),
        h('button', {
          class: 'icon-btn', title: tr('Remove'), 'aria-label': tr('Remove {0}', origin),
          onClick: () => { S.perms.removeFromPrincipal(S.scriptSecurityManager.createContentPrincipalFromOrigin(origin), 'cookie'); draw(); },
        }, icon('trash'))));
      listEl.replaceChildren(...(rows.length ? rows : [h('p', { class: 'empty', style: 'padding:18px' }, tr('No sites yet.'))]));
    }

    const input = h('input', { class: 'field', type: 'text', placeholder: 'z. B. youtube.com', 'aria-label': tr('Add site'), style: 'flex:1' });
    function add() {
      let host = '';
      const raw = input.value.trim();
      try { host = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`).hostname; } catch { host = ''; }
      if (!host || !host.includes('.')) { toast(tr('Please enter a valid address')); return; }
      for (const scheme of ['https', 'http']) {
        S.perms.addFromPrincipal(S.scriptSecurityManager.createContentPrincipalFromOrigin(`${scheme}://${host}`), 'cookie', ALLOW);
      }
      input.value = '';
      draw();
      toast(tr('{0}: stays signed in', host));
    }
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    draw();
    return [listEl, h('div', { class: 'list-foot' }, input, h('button', { class: 'btn', onClick: add }, icon('plus'), tr('Add')))];
  }

  /* ---------- Funktionen ---------- */

  const WS_PREF = 'prism.workspaces';
  const WS_COLORS = ['#8b9dff', '#34d399', '#fbbf24', '#f87171', '#f472b6', '#60a5fa', '#a78bfa', '#2dd4bf'];

  const FIXED_SHORTCUTS = [
    [tr('Alt+1 … 9'), tr('Workspace 1 to 9')],
    [tr('Ctrl+L'), tr('Address bar (brings the toolbars back in compact mode)')],
  ];
  // Diese Tasten gehören fest zu Firefox und lassen sich nicht überschreiben
  const RESERVED = ['accel:T', 'accel:W', 'accel:N', 'accel:Q', 'accel,shift:T', 'accel,shift:P', 'accel,shift:N', 'accel,shift:W'];

  /** Tastenkürzel neu belegen: Knopf anklicken, dann die neue Kombination drücken */
  function keyEditor() {
    const K = window.Prism.keys;
    const fixed = h('div', { class: 'keys' }, FIXED_SHORTCUTS.map(([keys, text]) => h('div', { class: 'keys__row' }, h('kbd', {}, keys), h('span', {}, text))));
    if (!PRIVILEGED || !K) return [fixed];
    const listEl = h('div', {});

    function draw() {
      const combos = K.get();
      listEl.replaceChildren(...Object.entries(combos).map(([id, c]) => {
        const rec = h('button', { class: 'key-rec', title: tr('Click and press the new key combination'), 'aria-label': tr('{0}: {1}, click to change', c.label, K.label(c)) }, K.label(c));
        rec.addEventListener('click', () => {
          rec.textContent = tr('Press keys … (Esc = cancel)');
          rec.classList.add('is-recording');
          const onKey = (e) => {
            if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return;
            e.preventDefault();
            e.stopPropagation();
            window.removeEventListener('keydown', onKey, true);
            rec.removeEventListener('blur', cancel);
            if (e.key === 'Escape') { draw(); return; }
            const combo = K.fromEvent(e);
            if (!combo) { toast(tr('Please combine with Ctrl or Alt, e.g. Ctrl+Alt+N')); draw(); return; }
            if (combo.modifiers === 'alt' && /^[1-9]$/.test(combo.key)) { toast(tr('Alt+1 … 9 belong to workspaces')); draw(); return; }
            if (combo.modifiers === 'accel,alt' && /^[0-9]$/.test(combo.key)) { toast(tr('Ctrl+Alt+number is AltGr on Swiss keyboards (e.g. @ or #)')); draw(); return; }
            if (RESERVED.includes(`${combo.modifiers}:${combo.key}`)) { toast(tr('{0} is reserved by the browser', K.label(combo))); draw(); return; }
            const other = K.conflict(id, combo);
            if (other) { toast(tr('{0} is already used: {1}', K.label(combo), combos[other].label)); draw(); return; }
            K.set(id, combo);
            toast(`${c.label}: ${K.label(combo)}`);
            draw();
          };
          const cancel = () => { window.removeEventListener('keydown', onKey, true); draw(); };
          window.addEventListener('keydown', onKey, true);
          rec.addEventListener('blur', cancel, { once: true });
        });
        return h('div', { class: 'list-item list-item--key' },
          h('span', {}, c.label), rec,
          h('button', { class: 'icon-btn', title: tr('Restore default'), 'aria-label': tr('Reset {0}', c.label), onClick: () => { K.set(id, null); draw(); } }, icon('reset')));
      }));
    }
    draw();
    return [listEl, fixed];
  }

  function renderFeatures(section) {
    const gestureList = h('div', { class: 'keys' }, [
      ['←', tr('Back')], ['→', tr('Forward')], ['↑', tr('New tab')], ['↓ →', tr('Close tab')], ['↑ ↓', tr('Reload')], ['← ↑', tr('Reopen closed tab')],
    ].map(([g, text]) => h('div', { class: 'keys__row' }, h('kbd', {}, g), h('span', {}, text))));
    return page(section,
      group(tr('Mouse gestures'), [
        toggleRow(tr('Use mouse gestures'), 'features.gestures', tr('Hold the right mouse button and drag.')),
        gestureList,
      ]),
      group(tr('Command palette'), [
        toggleRow(tr('Command palette'), 'features.palette', tr('Find tabs, bookmarks and commands from the keyboard with Ctrl+K.')),
      ]),
      group(tr('Workspaces'), workspaceEditor(),
        tr('Each workspace has its own tabs, e.g. Personal, School, Project. Pinned tabs are visible everywhere. The toolbar button: under Tabs & Toolbars.')),
      group(tr('Containers'), containerEditor(),
        tr('Containers separate cookies and logins, e.g. two accounts on the same site. Open one: right-click “+” or Ctrl+K → “Container”. The disposable tab (Ctrl+Alt+D) uses its own container that clears everything when closed.')),
      group(tr('Keyboard shortcuts'), keyEditor(), tr('Click a combination and press the new one. Applies immediately in all windows. Disposable tab, split view, tab groups, notes and translation are started from here or with Ctrl+K.')));
  }


  const CONTAINER_COLORS = [['blue', '#37adff'], ['turquoise', '#00c79a'], ['green', '#51cd00'], ['yellow', '#ffcb00'], ['orange', '#ff9f00'], ['red', '#ff613d'], ['pink', '#ff4bda'], ['purple', '#af51f5']];
  const CONTAINER_ICONS = [['fingerprint', tr('Fingerprint')], ['briefcase', tr('Work')], ['dollar', tr('Money')], ['cart', tr('Shopping')], ['vacation', tr('Vacation')], ['gift', tr('Gift')], ['food', tr('Food')], ['fruit', tr('Fruit')], ['pet', tr('Pet')], ['tree', tr('Tree')], ['chill', tr('Leisure')], ['circle', tr('Circle')], ['fence', tr('Fence')]];

  /** Container umbenennen, umfärben, hinzufügen, löschen (ersetzt die Firefox-Seite dafür) */
  function containerEditor() {
    if (!PRIVILEGED) return [note(tr('Only works inside Prism.'))];
    let CIS;
    try { ({ ContextualIdentityService: CIS } = ChromeUtils.importESModule('resource://gre/modules/ContextualIdentityService.sys.mjs')); } catch (e) { return [note(tr('Not available.'))]; }
    let disposable = [];
    try { disposable = JSON.parse(S.prefs.getStringPref('prism.disposableContainers', '[]')); } catch (e) { /* keine */ }
    const listEl = h('div', {});

    function colorSelect(identity) {
      const sel = h('select', { class: 'field', 'aria-label': tr('Color') }, CONTAINER_COLORS.map(([v]) => h('option', { value: v }, ({ blue: tr('Blue'), turquoise: tr('Turquoise'), green: tr('Green'), yellow: tr('Yellow'), orange: tr('Orange'), red: tr('Red'), pink: tr('Pink'), purple: tr('Purple') })[v])));
      sel.value = identity.color;
      return sel;
    }
    function iconSelect(identity) {
      const sel = h('select', { class: 'field', 'aria-label': tr('Icon') }, CONTAINER_ICONS.map(([v, t]) => h('option', { value: v }, t)));
      sel.value = identity.icon;
      return sel;
    }

    function draw() {
      const ids = CIS.getPublicIdentities().filter((i) => !disposable.includes(i.userContextId));
      listEl.replaceChildren(...(ids.length ? ids.map((identity) => {
        const name = h('input', { class: 'field', type: 'text', value: CIS.getUserContextLabel(identity.userContextId), maxlength: '40', 'aria-label': tr('Name'), style: 'flex:1' });
        const color = colorSelect(identity);
        const ic = iconSelect(identity);
        const dot = h('span', { class: 'ws-dot', style: `background:${(CONTAINER_COLORS.find(([c]) => c === identity.color) || CONTAINER_COLORS[0])[1]}` });
        const commit = () => {
          const label = name.value.trim();
          if (!label) { name.value = CIS.getUserContextLabel(identity.userContextId); return; }
          CIS.update(identity.userContextId, label, ic.value, color.value);
          toast(tr('Container saved'));
          draw();
        };
        name.addEventListener('change', commit);
        color.addEventListener('change', commit);
        ic.addEventListener('change', commit);
        return h('div', { class: 'list-item list-item--container' }, dot, name, ic, color,
          h('button', {
            class: 'icon-btn', title: tr('Delete container'), 'aria-label': tr('Delete container {0}', name.value),
            onClick: (e) => {
              const b = e.currentTarget;
              if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.title = tr('Click again: deletes the container and its cookies'); toast(tr('Click again to delete. Its cookies and logins will be lost.')); return; }
              CIS.remove(identity.userContextId);
              toast(tr('Container deleted'));
              draw();
            },
          }, icon('trash')));
      }) : [note(tr('No containers.'))]));
    }

    const add = h('button', {
      class: 'btn',
      onClick: () => {
        const used = CIS.getPublicIdentities().map((i) => i.color);
        const color = (CONTAINER_COLORS.find(([c]) => !used.includes(c)) || CONTAINER_COLORS[0])[0];
        CIS.create(tr('New container'), 'circle', color);
        draw();
        listEl.querySelector('.list-item:last-child input')?.select();
      },
    }, icon('plus'), tr('Add container'));
    draw();
    return [listEl, h('div', { class: 'list-foot' }, add)];
  }

  function workspaceList() {
    try {
      const list = JSON.parse(S.prefs.getStringPref(WS_PREF, '[]'));
      if (Array.isArray(list) && list.length) return list;
    } catch (e) { /* Standard */ }
    return [{ id: 'main', name: tr('Default'), color: WS_COLORS[0] }];
  }

  function workspaceEditor() {
    const listEl = h('div', {});
    const store = (list) => { writingHere = true; try { S.prefs.setStringPref(WS_PREF, JSON.stringify(list)); } finally { writingHere = false; } };

    function draw() {
      const list = workspaceList();
      listEl.replaceChildren(...list.map((ws, i) => h('div', { class: 'list-item list-item--ws' },
        colorInput(tr('Color of {0}', ws.name), ws.color || WS_COLORS[0], (v) => { const l = workspaceList(); l[i].color = v; store(l); }),
        h('input', {
          class: 'field', type: 'text', value: ws.name, maxlength: '40', 'aria-label': tr('Name'),
          onChange: (e) => { const name = e.target.value.trim(); if (!name) return; const l = workspaceList(); l[i].name = name; store(l); },
        }),
        h('span', { class: 'ws-key' }, i < 9 ? `Alt+${i + 1}` : ''),
        h('button', {
          class: 'icon-btn', title: tr('Delete'), 'aria-label': tr('Delete {0}', ws.name), disabled: list.length < 2,
          onClick: () => { store(workspaceList().filter((w) => w.id !== ws.id)); draw(); toast(tr('“{0}” deleted – its tabs moved to another workspace', ws.name)); },
        }, icon('trash')))));
    }

    const input = h('input', { class: 'field', type: 'text', placeholder: tr('New workspace, e.g. School'), 'aria-label': tr('New workspace'), maxlength: '40', style: 'flex:1' });
    function add() {
      const name = input.value.trim();
      if (!name) { toast(tr('Please enter a name')); return; }
      const list = workspaceList();
      list.push({ id: `ws${Date.now().toString(36)}`, name, color: WS_COLORS[list.length % WS_COLORS.length] });
      store(list);
      input.value = '';
      draw();
      toast(tr('Workspace “{0}” created', name));
    }
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    draw();
    return [listEl, h('div', { class: 'list-foot' }, input, h('button', { class: 'btn', onClick: add }, icon('plus'), tr('Add')))];
  }

  /* ---------- Chrome-Erweiterungen ---------- */

  let pendingInstall = '';

  function renderExtensions(section) {
    if (!PRIVILEGED || !window.Prism.crx) {
      return page(section, group(tr('Install'), [h('p', { class: 'empty', style: 'padding:18px' }, tr('Only works inside Prism.'))]));
    }
    const { crx } = window.Prism;
    const status = h('p', { class: 'install-status', role: 'status' });
    const input = h('input', { class: 'field', type: 'url', placeholder: 'https://chromewebstore.google.com/detail/…', 'aria-label': tr('Link from the Chrome Web Store'), style: 'flex:1' });
    const button = h('button', { class: 'btn btn--primary', onClick: () => run(input.value) }, icon('download'), tr('Install'));
    const listEl = h('div', {}, h('p', { class: 'empty', style: 'padding:18px' }, tr('Loading …')));

    async function run(link) {
      if (!crx.extractId(link)) { toast(tr('The link has no extension ID')); return; }
      button.disabled = true;
      status.className = 'install-status';
      try {
        const result = await crx.install(link, (text) => { status.textContent = text; });
        status.classList.add('is-ok');
        status.textContent = tr('“{0}” {1} is installed.', result.name, result.version) + (result.notes.length ? tr(' Note: {0}', result.notes.join(' · ')) : '');
        input.value = '';
        drawList();
      } catch (e) {
        status.classList.add('is-error');
        status.textContent = tr('That didn’t work: {0}', e.message || e);
      } finally {
        button.disabled = false;
      }
    }

    async function drawList() {
      const addons = await crx.list();
      listEl.replaceChildren(...(addons.length ? addons.map((a) => h('div', { class: 'list-item list-item--simple' },
        h('span', {}, `${a.name} `, h('small', { class: 'muted' }, a.version + (a.isActive ? '' : ' · deaktiviert'))),
        h('button', {
          class: 'icon-btn', title: tr('Remove'), 'aria-label': tr('Remove {0}', a.name),
          onClick: async () => { await crx.uninstall(a.id); drawList(); toast(`${a.name} entfernt`); },
        }, icon('trash')))) : [h('p', { class: 'empty', style: 'padding:18px' }, tr('No Chrome extensions yet.'))]));
    }

    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(input.value); });
    drawList();
    if (pendingInstall) {
      input.value = pendingInstall;
      const link = pendingInstall;
      pendingInstall = '';
      setTimeout(() => run(link), 0);
    }

    const amoRow = row('Add-on-Store', tr('The official store with thousands of extensions, e.g. Proton Pass, Dark Reader or SponsorBlock.'),
      h('button', { class: 'btn btn--primary', onClick: () => browserWindow()?.openTrustedLinkIn(AMO, 'tab') }, icon('extensions'), tr('Open store')));

    return page(section,
      group(tr('Add-ons'), [amoRow],
        tr('Prism is built on Firefox, so every Firefox add-on runs as is and updates itself.')),
      group(tr('Install Chrome extension'), [h('div', { class: 'list-foot' }, input, button), status],
        tr('Paste the link of an extension in the Chrome Web Store. Prism downloads, converts and installs it. Tip: on the store page, Ctrl+K → “Add this Chrome extension”.')),
      group(tr('Converted Chrome extensions'), [listEl]));
  }

  /* ---------- Updates ---------- */

  function renderUpdates(section) {
    if (!PRIVILEGED || !window.Prism.updater) {
      return page(section, group(tr('Version'), [h('p', { class: 'empty', style: 'padding:18px' }, tr('Only works inside Prism.'))]));
    }
    const { updater } = window.Prism;
    const version = h('span', {}, '…');
    updater.currentVersion().then((v) => { version.textContent = tr('Prism {0}', v.prism) + (v.engine ? tr(' · Engine {0} ESR', v.engine) : ''); });

    const repoInput = h('input', { class: 'field', type: 'text', value: updater.repo(), placeholder: 'erikspinnler/prism-browser', 'aria-label': 'GitHub-Repo', style: 'flex:1' });
    repoInput.addEventListener('change', () => {
      try { repoInput.value = updater.setRepo(repoInput.value); toast(tr('Repository saved')); } catch (e) { toast(e.message); }
    });
    const status = h('p', { class: 'install-status', role: 'status' });
    const action = h('div', {});

    async function check() {
      action.replaceChildren();
      status.className = 'install-status';
      status.textContent = tr('Checking GitHub …');
      try {
        updater.setRepo(repoInput.value);
        const result = await updater.check();
        if (!result.update) {
          status.classList.add('is-ok');
          status.textContent = tr('Up to date (latest version: {0}).', result.latest || result.current);
          return;
        }
        status.textContent = tr('New version {0} available (you have {1}).', result.latest, result.current);
        action.append(h('button', {
          class: 'btn btn--primary',
          onClick: async (e) => {
            e.currentTarget.disabled = true;
            try {
              await updater.downloadAndRun(result.asset, (t) => { status.textContent = t; });
              status.classList.add('is-ok');
              status.textContent = tr('Installer started. Close Prism so it can install the update.');
            } catch (err) {
              status.classList.add('is-error');
              status.textContent = tr('That didn’t work: {0}', err.message || err);
            }
          },
        }, icon('download'), tr('Install version {0}', result.latest)));
      } catch (e) {
        status.classList.add('is-error');
        status.textContent = e.message || String(e);
      }
    }

    const about = h('div', { class: 'about' },
      figureEl('about__figure', tr('A glass prism that splits one ray of light into five. Move the mouse to turn it.')),
      h('div', {},
        h('p', {}, tr('Prism is a fast, dark, fully customizable browser that doesn’t collect data. No telemetry, DuckDuckGo and uBlock Origin built in, and you decide what gets cleared on exit.')),
        h('p', { class: 'muted' }, tr('Prism is based on Firefox ESR by Mozilla and, like Firefox, is open source under the Mozilla Public License 2.0. Prism is not a Mozilla product.'))));

    return page(section,
      group('', [about]),
      group(tr('Version'), [row(tr('Installed'), '', version)]),
      group('GitHub', [
        row(tr('Repository'), tr('Where Prism releases are published. Default: erikspinnler/prism-browser.'), repoInput),
        toggleRow(tr('Check at startup'), 'features.updateCheck', tr('At most once a day. If there’s an update, a notice appears at the top. Nothing is installed without a click.')),
        h('div', { class: 'list-foot' }, h('button', { class: 'btn', onClick: check }, icon('updates'), tr('Check for updates')), action),
        status,
      ], tr('Without “Check at startup”, Prism never checks on its own. Only this button contacts GitHub.')));
  }

  /* ======================================================================
     Navigation, Suche, Rendern
     ====================================================================== */

  function renderNav() {
    const searching = !!searchInput.value;
    const items = [];
    let lastGroup = null;
    for (const s of SECTIONS) {
      if (s.group !== lastGroup && !searching) items.push(h('h2', { class: 'nav__group' }, s.group));
      lastGroup = s.group;
      items.push(navButton(s));
    }
    nav.replaceChildren(...items);
  }

  function navButton(s) {
    return h('button', {
      'aria-current': s.id === activeSection && !searchInput.value ? 'page' : null,
      onClick: () => {
        searchInput.value = '';
        activeSection = s.id;
        history.replaceState(null, '', `#${s.id}`);
        renderNav();
        renderSection();
        content.scrollTop = 0;
      },
    }, icon(s.id), s.title);
  }

  /* Die Prisma-Figur (Hairline). Wird bei jedem Neuzeichnen eines Bereichs wieder abgebaut. */
  let figures = [];
  function figureEl(cls, label) {
    const el = h('div', { class: cls });
    const m = window.Prism.motion;
    if (m) requestAnimationFrame(() => { if (el.isConnected) { const f = m.figure(el, { label }); if (f) figures.push(f); } });
    return el;
  }

  let shownSection = null;
  let smooth = null; // weiches Scrollen (Lenis), siehe shared/motion.js
  function renderSection() {
    const query = searchInput.value.trim().toLowerCase();
    const scroll = content.scrollTop;
    const motion = window.Prism.motion;
    figures.forEach((f) => f.destroy());
    figures = [];
    if (query) {
      content.replaceChildren(renderSearch(query));
      shownSection = null;
    } else {
      const section = SECTIONS.find((s) => s.id === activeSection) || SECTIONS[0];
      content.replaceChildren(section.render(section));
      content.scrollTop = scroll;
      // Nur beim Wechsel in einen anderen Bereich einblenden, nicht bei jeder Änderung
      if (motion && shownSection !== null && shownSection !== section.id) motion.swap(content.firstElementChild);
      shownSection = section.id;
    }
    if (motion && !smooth) smooth = motion.smoothScroll(content, content);
  }

  /** Suche über alle Bereiche: zeigt nur passende Zeilen, gruppiert nach Bereich */
  function renderSearch(query) {
    const out = h('div', { class: 'page' }, h('header', { class: 'page__head' }, h('div', {}, h('h1', {}, tr('Search')), h('p', { class: 'lead' }, tr('Results for “{0}”', query)))));
    let hits = 0;
    for (const section of SECTIONS) {
      const rows = [...section.render(section).querySelectorAll('.row')]
        .filter((r) => (r.dataset.search || '').includes(query) || section.title.toLowerCase().includes(query));
      if (!rows.length) continue;
      hits += rows.length;
      out.append(h('div', { class: 'hit-section' }, icon(section.id), section.title), h('div', { class: 'panel' }, rows));
    }
    if (!hits) out.append(h('p', { class: 'empty' }, tr('Nothing found.')));
    return out;
  }

  searchInput.addEventListener('input', () => { renderNav(); renderSection(); });

  async function applyPage(t) {
    state = t;
    theme.applyVars(root, t);
    root.style.setProperty('--wallpaper', await assets.wallpaperCss(t.home.wallpaper));
    assets.applyFonts(root, t);
  }

  /** Bereich aus der Adresse lesen. #extensions?install=<Link> kommt aus der Befehlspalette
      („Diese Chrome-Erweiterung hinzufügen“). Gilt beim Laden und wenn Prism den offenen Tab umlenkt. */
  function applyHash() {
    let [fromHash, hashQuery = ''] = location.hash.slice(1).split('?');
    if (ALIASES[fromHash]) { fromHash = ALIASES[fromHash]; history.replaceState(null, '', `#${fromHash}`); }
    const other = ALL_SECTIONS.find((s) => s.id === fromHash && s.app !== APP);
    if (other) { location.replace(PAGE_URL[other.app] + location.hash); return; }
    if (SECTIONS.some((s) => s.id === fromHash)) activeSection = fromHash;
    const installLink = new URLSearchParams(hashQuery).get('install');
    if (fromHash === 'extensions' && installLink) {
      pendingInstall = installLink;
      history.replaceState(null, '', '#extensions');
    }
    searchInput.value = '';
  }

  applyHash();
  applyPage(state);
  renderNav();
  renderSection();
  window.addEventListener('hashchange', () => {
    applyHash();
    renderNav();
    renderSection();
    content.scrollTop = 0;
  });

  // Änderungen von aussen (Vorlage, Import, Reset, anderer Tab) → Seite neu aufbauen
  const unsubscribe = theme.subscribe((t) => {
    applyPage(t);
    if (!writingHere) renderSection();
  });
  const unsubscribeLib = theme.subscribeLibrary(() => { if (!writingHere && activeSection === 'themes') renderSection(); });
  window.addEventListener('unload', () => { unsubscribe(); unsubscribeLib(); }, { once: true });
})();
