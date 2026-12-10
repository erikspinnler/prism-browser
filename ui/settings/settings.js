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
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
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
    const seg = segmented(label, value ? 'custom' : 'auto', [['auto', 'Automatisch'], ['custom', 'Eigene']], (mode) => {
      picker.hidden = mode === 'auto';
      save(path, mode === 'auto' ? '' : picker.value);
    });
    return row(label, hint, [seg, picker]);
  }

  function accentRow() {
    const presets = ['#8b9dff', '#60a5fa', '#22d3ee', '#34d399', '#fbbf24', '#fb923c', '#fb7185', '#c084fc', '#e4e4e7'];
    const picker = colorInput('Eigene Akzentfarbe', state.colors.accent, (v) => { save('colors.accent', v); mark(v); });
    const dots = presets.map((c) => h('button', {
      class: 'swatch-dot', style: `background:${c}`, title: c, 'aria-label': `Akzentfarbe ${c}`,
      onClick: () => { picker.value = c; save('colors.accent', c); mark(c); },
    }));
    const mark = (v) => dots.forEach((d) => d.setAttribute('aria-pressed', String(d.title.toLowerCase() === v.toLowerCase())));
    mark(state.colors.accent);
    return row('Akzentfarbe', 'Aktiver Tab, Schalter, Fokus', [h('div', { class: 'swatches' }, dots), picker]);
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
    if (allowInherit) select.append(h('option', { value: 'inherit' }, 'Wie Oberfläche'));
    for (const [value, text] of Object.entries(theme.FONT_LABELS)) select.append(h('option', { value }, text));
    const uploaded = assets.list('font');
    if (uploaded.length) {
      const og = h('optgroup', { label: 'Eigene Schriften' });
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

  const ALL_SECTIONS = [
    // Prism anpassen
    { app: 'customize', id: 'themes', title: 'Themes', lead: 'Vorlagen, eigene Themes speichern, teilen und wechseln.', render: renderThemes },
    { app: 'customize', id: 'look', title: 'Aussehen', lead: 'Farben, Glas und Formen für den ganzen Browser.', render: renderLook, reset: ['colors', 'glass', 'radius', 'density'] },
    { app: 'customize', id: 'fonts', title: 'Schriften', lead: 'Eigene Schriften hochladen und für jeden Bereich wählen.', render: renderFonts, reset: ['fonts'] },
    { app: 'customize', id: 'tabs', title: 'Tabs & Leisten', lead: 'Wo die Tabs sitzen und wie sie aussehen.', render: renderTabs, reset: ['tabs'] },
    { app: 'customize', id: 'home', title: 'Startseite', lead: 'Was du bei jedem neuen Tab siehst.', render: renderHome, reset: ['home'] },
    { app: 'customize', id: 'clock', title: 'Uhr & Begrüssung', lead: 'Die grosse Uhr und der Text darunter.', render: renderClock, reset: ['clock', 'greeting'] },
    // Einstellungen
    { app: 'settings', id: 'general', title: 'Allgemein', lead: 'Standardbrowser, Passwörter, Tabs, Mausgesten und Sicherung.', render: renderGeneral },
    { app: 'settings', id: 'search', title: 'Suche', lead: 'Suchmaschine und was die Adressleiste vorschlägt.', render: renderSearchEngines },
    { app: 'settings', id: 'privacy', title: 'Datenschutz', lead: 'Was Prism sich merkt und was es beim Beenden löscht, Schutz vor Tracking und Abfragen von Webseiten.', render: renderPrivacy },
    { app: 'settings', id: 'sites', title: 'Websites', lead: 'Was einzelne Seiten dürfen und welche Daten sie gespeichert haben.', render: renderSites },
    { app: 'settings', id: 'downloads', title: 'Downloads', lead: 'Wo heruntergeladene Dateien landen.', render: renderDownloads },
    { app: 'settings', id: 'network', title: 'Netzwerk', lead: 'Verschlüsseltes DNS, Proxy und Zertifikate.', render: renderNetwork },
    { app: 'settings', id: 'browsing', title: 'Bedienung & Leistung', lead: 'Zoom, Schriftgrösse, Scrollen, Warnungen und Grafikkarte.', render: renderBrowsing },
    { app: 'settings', id: 'language', title: 'Sprache & Übersetzen', lead: 'Sprachen für Webseiten, Rechtschreibung und Übersetzung.', render: renderLanguage },
    { app: 'settings', id: 'features', title: 'Funktionen', lead: 'Arbeitsbereiche, Befehlspalette, Kompaktmodus und Tastenkürzel.', render: renderFeatures, reset: ['features'] },
    { app: 'settings', id: 'extensions', title: 'Erweiterungen', lead: 'Add-ons aus dem Add-on-Store und Erweiterungen aus dem Chrome Web Store.', render: renderExtensions },
    { app: 'settings', id: 'updates', title: 'Über Prism', lead: 'Was Prism ist, Version und Updates.', render: renderUpdates },
  ];
  const SECTIONS = ALL_SECTIONS.filter((s) => s.app === APP);

  function resetSection(section) {
    const patch = {};
    for (const key of section.reset) patch[key] = theme.clone(theme.DEFAULTS[key]);
    theme.update(patch);
    toast(`${section.title} zurückgesetzt`);
  }

  function page(section, ...groups) {
    return h('div', { class: 'page' },
      h('header', { class: 'page__head' },
        h('div', {}, h('h1', {}, section.title), h('p', { class: 'lead' }, section.lead)),
        section.reset ? h('button', { class: 'btn btn--quiet', onClick: () => resetSection(section) }, icon('reset'), 'Zurücksetzen') : null),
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
    if (S.prefs.prefIsLocked(pref)) { sw.disabled = true; sw.title = 'Von Prism fest eingestellt'; }
    return row(label, hint, sw);
  }

  function renderGeneral(section) {
    if (!PRIVILEGED) return page(section, group('Allgemein', [note('Funktioniert nur innerhalb von Prism.')]));

    const db = window.Prism.defaultBrowser;
    const isDefault = db ? db.isDefault() : false;
    const setBtn = h('button', {
      class: 'btn btn--primary',
      onClick: async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try {
          const result = await db.set();
          toast(result === 'done' ? 'Prism ist jetzt dein Standardbrowser' : 'Windows: oben auf „Als Standard festlegen“ klicken');
          if (result === 'done') renderSection();
        } catch (err) {
          toast(`Hat nicht geklappt: ${err.message || err}`);
        } finally {
          b.disabled = false;
        }
      },
    }, icon('general'), 'Als Standard festlegen');
    const defaultRow = row('Prism als Standardbrowser',
      isDefault ? 'Links aus Mails, Discord & Co. öffnen sich in Prism.' : 'Links aus anderen Programmen öffnen sich noch in einem anderen Browser.',
      isDefault ? h('span', { class: 'badge-ok' }, icon('check'), 'Aktiv') : setBtn);

    const passRow = row('Proton Pass', 'Kostenlos, Ende-zu-Ende-verschlüsselt, Open Source, aus der Schweiz. Unbegrenzt viele Passwörter und Geräte.',
      h('button', { class: 'btn', onClick: () => browserWindow()?.openTrustedLinkIn(PROTON_PASS, 'tab') }, icon('download'), 'Erweiterung ansehen'));

    const gestureList = h('div', { class: 'keys' }, [
      ['←', 'Zurück'], ['→', 'Vor'], ['↑', 'Neuer Tab'], ['↓ →', 'Tab schliessen'], ['↑ ↓', 'Neu laden'], ['← ↑', 'Geschlossenen Tab wieder öffnen'],
    ].map(([g, text]) => h('div', { class: 'keys__row' }, h('kbd', {}, g), h('span', {}, text))));

    return page(section,
      group('Standardbrowser', [defaultRow,
        prefToggleRow('Beim Start nachfragen', '„Psst – Prism ist noch nicht dein Standardbrowser“ oben im Fenster.', 'prism.defaultBrowser.ask', { fallback: true })],
        'Ein Klick genügt. Falls Windows es ausnahmsweise blockiert, öffnet sich die Prism-Seite in den Windows-Einstellungen.'),
      group('Passwörter', [passRow],
        'Prism speichert bewusst keine Passwörter. Ein Passwort-Manager wie Proton Pass macht das sicherer und funktioniert auch auf dem Handy.'),
      group('Tabs', [
        prefToggleRow('Vorschau beim Darüberfahren', 'Zeigt ein kleines Bild der Seite, wenn die Maus über einem Tab ist.', 'browser.tabs.hoverPreview.showThumbnails', { fallback: true }),
        segmentRow('Inaktive Tabs schlafen legen', 'features.sleepAfter', [[0, 'Nie'], [15, '15 Min.'], [30, '30 Min.'], [60, '1 Std.']],
          'Spart Arbeitsspeicher. Ein schlafender Tab lädt beim Anklicken neu. Tabs mit Ton bleiben wach.'),
      ], 'Ob die Tabs beim nächsten Start wieder da sind, stellst du unter Datenschutz ein. Tab-Gruppen: Rechtsklick auf einen Tab → „Tab zu neuer Gruppe hinzufügen“, oder Strg+K → „Tab-Gruppe“.'),
      group('Mausgesten', [
        toggleRow('Mausgesten verwenden', 'features.gestures', 'Rechte Maustaste gedrückt halten und ziehen.'),
        gestureList,
      ]),
      group('Sichern', [row('Alle Prism-Einstellungen', 'Theme, eigene Themes, Arbeitsbereiche, Tastenkürzel und „Eingeloggt bleiben“ als eine Datei', [
        h('button', { class: 'btn', onClick: exportBackup }, icon('download'), 'Exportieren'),
        h('button', { class: 'btn', onClick: importBackup }, icon('upload'), 'Importieren'),
      ])], 'Damit kannst du Prism auf einem anderen Computer gleich einrichten. Eigene Schriften und Bilder sind nicht enthalten.'));
  }

  /* ---------- Suche ---------- */

  /** Der Such-Dienst heisst je nach Firefox-Version anders */
  function searchService() {
    if (S.search) return S.search;
    for (const url of ['moz-src:///toolkit/components/search/SearchService.sys.mjs', 'resource://gre/modules/SearchService.sys.mjs']) {
      try { return ChromeUtils.importESModule(url).SearchService; } catch (e) { /* nächster Pfad */ }
    }
    throw new Error('Such-Dienst nicht gefunden');
  }

  function renderSearchEngines(section) {
    if (!PRIVILEGED) return page(section, group('Suche', [note('Funktioniert nur innerhalb von Prism.')]));
    const select = h('select', { class: 'field', 'aria-label': 'Standardsuchmaschine', disabled: true }, h('option', {}, 'Lade …'));
    const selectPrivate = h('select', { class: 'field', 'aria-label': 'Suchmaschine in privaten Fenstern', disabled: true }, h('option', {}, 'Lade …'));
    const listEl = h('div', {}, h('p', { class: 'empty', style: 'padding:18px' }, 'Lade …'));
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
      select.addEventListener('change', async () => { await search.setDefault(search.getEngineByName(select.value), reason); toast(`Suche mit ${select.value}`); });
      selectPrivate.addEventListener('change', async () => { await search.setDefaultPrivate(search.getEngineByName(selectPrivate.value), reason); toast(`Privat: ${selectPrivate.value}`); });
      listEl.replaceChildren(...engines.map((e) => {
        const alias = (e.aliases || []).join(', ');
        return row(e.name, alias ? `Kürzel: ${alias}` : 'Unter der Adressleiste wählbar',
          toggle(`${e.name} in der Adressleiste`, !e.hideOneOffButton, (v) => { e.hideOneOffButton = !v; }));
      }));
    })().catch((e) => { listEl.replaceChildren(note(`Fehler: ${e.message || e}`)); });

    return page(section,
      group('Suchmaschine', [
        row('Standard', 'Für Suchen aus der Adressleiste und der Startseite.', select),
        row('In privaten Fenstern', null, selectPrivate),
      ]),
      group('Adressleiste', [
        prefToggleRow('Suchvorschläge anzeigen', 'Schickt beim Tippen jeden Buchstaben an die Suchmaschine. Darum standardmässig aus.', 'browser.search.suggest.enabled'),
        prefToggleRow('Suchbegriff stehen lassen', 'Auf der Ergebnisseite steht dein Suchbegriff statt der langen Adresse.', 'browser.urlbar.showSearchTerms.enabled', { fallback: true }),
      ]),
      group('Weitere Suchmaschinen', [listEl], 'Eingeschaltete Suchmaschinen erscheinen unter der Adressleiste. Mit dem Kürzel (z. B. „@ddg Wetter“) sucht man direkt dort.'));
  }

  /* ---------- Downloads ---------- */

  function renderDownloads(section) {
    if (!PRIVILEGED) return page(section, group('Downloads', [note('Funktioniert nur innerhalb von Prism.')]));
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
      fp.init(window.browsingContext, 'Ordner für Downloads', Ci.nsIFilePicker.modeGetFolder);
      fp.open((result) => {
        if (result !== Ci.nsIFilePicker.returnOK || !fp.file) return;
        S.prefs.setComplexValue('browser.download.dir', Ci.nsIFile, fp.file);
        S.prefs.setIntPref('browser.download.folderList', 2);
        showPath();
        toast('Download-Ordner gespeichert');
      });
    };
    return page(section,
      group('Speichern', [
        row('Ordner', null, [pathEl, h('button', { class: 'btn', onClick: choose }, icon('downloads'), 'Ändern')]),
        prefToggleRow('Jedes Mal fragen, wo gespeichert wird', 'Sonst landet alles direkt im Ordner oben.', 'browser.download.useDownloadDir', { invert: true, fallback: true }),
        prefToggleRow('Download-Liste automatisch öffnen', 'Zeigt oben rechts kurz an, was gerade lädt.', 'browser.download.alwaysOpenPanel', { fallback: true }),
      ], 'Ob die Liste der Downloads (Strg+J) beim Beenden geleert wird, hängt vom Datenschutz-Modus ab. Die Dateien selbst bleiben immer.'));
  }

  /* ---------- Sprache & Übersetzen ---------- */

  function renderLanguage(section) {
    if (!PRIVILEGED) return page(section, group('Sprache', [note('Funktioniert nur innerhalb von Prism.')]));
    const LANGS = [['de-CH,de,en-US,en', 'Deutsch, dann Englisch'], ['de-CH,de', 'Nur Deutsch'], ['en-US,en,de-CH,de', 'Englisch, dann Deutsch'], ['fr-CH,fr,de-CH,de,en', 'Französisch, Deutsch, Englisch'], ['it-CH,it,de-CH,de,en', 'Italienisch, Deutsch, Englisch']];
    const raw = S.prefs.getStringPref('intl.accept_languages', '');
    const current = raw === 'und' ? '' : raw; // „und“ = unbestimmt, kein sinnvoller Wert
    const langSelect = h('select', { class: 'field', 'aria-label': 'Sprache für Webseiten', onChange: (e) => { S.prefs.setStringPref('intl.accept_languages', e.target.value); toast('Gespeichert'); } },
      LANGS.map(([v, t]) => h('option', { value: v }, t)));
    if (current && !LANGS.some(([v]) => v === current)) langSelect.prepend(h('option', { value: current }, current));
    langSelect.value = current || LANGS[0][0];
    const spell = segmented('Rechtschreibprüfung', S.prefs.getIntPref('layout.spellcheckDefault', 1), [[0, 'Aus'], [1, 'In Textfeldern'], [2, 'Überall']],
      (v) => S.prefs.setIntPref('layout.spellcheckDefault', v));
    return page(section,
      group('Webseiten', [row('Bevorzugte Sprache', 'Seiten, die es in mehreren Sprachen gibt, erscheinen in dieser Reihenfolge.', langSelect)]),
      group('Schreiben', [row('Rechtschreibprüfung', 'Rechtsklick auf ein Wort zeigt Vorschläge.', spell)]),
      group('Übersetzen', [
        toggleRow('Seiten übersetzen', 'features.translate', 'Läuft direkt auf deinem Computer, ohne Google. Die Sprachpakete werden beim ersten Mal geladen.'),
      ], 'Strg+Alt+T, Strg+K → „Seite übersetzen“ oder das Übersetzen-Symbol in der Adressleiste.'));
  }

  /* ---------- Websites (Berechtigungen und gespeicherte Daten pro Seite) ---------- */

  const PERM_LABELS = {
    camera: 'Kamera', microphone: 'Mikrofon', geo: 'Standort', 'desktop-notification': 'Benachrichtigungen',
    'autoplay-media': 'Automatische Wiedergabe', popup: 'Pop-up-Fenster', xr: 'Virtuelle Realität', screen: 'Bildschirm teilen',
    'persistent-storage': 'Dauerhafter Speicher', midi: 'MIDI-Geräte', 'midi-sysex': 'MIDI-Geräte (erweitert)', install: 'Add-ons installieren',
    'storage-access': 'Zugriff auf Cookies in fremden Seiten', canvas: 'Canvas-Bilddaten auslesen', shortcuts: 'Tastenkürzel überschreiben',
    cookie: 'Cookies', 'https-only-load-insecure': 'Nur-HTTPS-Ausnahme', trackingprotection: 'Tracking-Schutz ausgeschaltet',
    'open-protocol-handler': 'Externe Programme öffnen', 'local-network': 'Lokales Netzwerk', speaker: 'Lautsprecher wählen',
  };
  const formatBytes = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} kB` : `${n} B`);

  function permissionLabel(p) {
    const P = S.perms;
    if (p.type === 'cookie') return p.capability === P.DENY_ACTION ? 'Blockiert' : p.capability === 8 ? 'Nur bis zum Beenden' : 'Bleiben erhalten';
    if (p.capability === P.ALLOW_ACTION) return 'Erlaubt';
    if (p.capability === P.DENY_ACTION) return 'Blockiert';
    if (p.capability === P.PROMPT_ACTION) return 'Immer fragen';
    return `Wert ${p.capability}`;
  }

  /** Alle Ausnahmen, die einzelne Seiten bekommen haben (Schloss-Symbol in der Adressleiste) */
  function permissionEditor() {
    const listEl = h('div', {});
    const filter = h('input', { class: 'field', type: 'search', placeholder: 'Seite suchen', 'aria-label': 'Seiten filtern', style: 'flex:1' });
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
            class: 'icon-btn', title: 'Ausnahme entfernen', 'aria-label': `${PERM_LABELS[p.type]} für ${p.principal.origin} entfernen`,
            onClick: () => { S.perms.removePermission(p); draw(); toast('Ausnahme entfernt'); },
          }, icon('trash'))));
      listEl.replaceChildren(...(rows.length ? rows : [note(q ? 'Keine passende Seite.' : 'Noch keine Ausnahmen. Erlaubst oder blockierst du etwas über das Schloss in der Adressleiste, erscheint es hier.')]));
    }
    filter.addEventListener('input', draw);
    draw();
    return [h('div', { class: 'list-foot' }, filter), listEl];
  }

  /** Gespeicherte Website-Daten (Cookies, Speicher) mit Grösse, einzeln löschbar */
  function siteDataEditor() {
    const listEl = h('div', {}, note('Lade …'));
    const total = h('span', { class: 'path' }, '…');
    let SDM;
    try { ({ SiteDataManager: SDM } = ChromeUtils.importESModule('resource:///modules/SiteDataManager.sys.mjs')); } catch (e) { return [note('Nicht verfügbar.')]; }

    async function load() {
      await SDM.updateSites();
      const sites = (await SDM.getSites()).sort((a, b) => b.usage - a.usage);
      total.textContent = `${sites.length} Seiten, ${formatBytes(sites.reduce((n, s) => n + (s.usage || 0), 0))}`;
      listEl.replaceChildren(...(sites.length ? sites.slice(0, 200).map((s) => h('div', { class: 'list-item list-item--perm' },
        h('span', { class: 'perm-site' }, s.baseDomain),
        h('span', { class: 'perm-type' }, s.cookies?.length ? `${s.cookies.length} Cookies` : ''),
        h('span', { class: 'perm-cap' }, formatBytes(s.usage || 0)),
        h('button', {
          class: 'icon-btn', title: 'Daten dieser Seite löschen', 'aria-label': `Daten von ${s.baseDomain} löschen`,
          onClick: async () => { await SDM.remove([s.baseDomain]); toast(`${s.baseDomain}: Daten gelöscht`); load(); },
        }, icon('trash')))) : [note('Keine Seite hat Daten gespeichert.')]));
    }
    load().catch((e) => listEl.replaceChildren(note(`Fehler: ${e.message || e}`)));
    return [row('Gespeichert', 'Cookies, Logins und Offline-Daten von Webseiten.', total), listEl];
  }

  function renderSites(section) {
    if (!PRIVILEGED) return page(section, group('Websites', [note('Funktioniert nur innerhalb von Prism.')]));
    const autoplay = segmented('Automatische Wiedergabe', S.prefs.getIntPref('media.autoplay.default', 1),
      [[0, 'Erlauben'], [1, 'Ton blockieren'], [5, 'Alles blockieren']], (v) => { S.prefs.setIntPref('media.autoplay.default', v); toast('Gespeichert'); });
    return page(section,
      group('Standard für alle Seiten', [
        row('Videos und Ton automatisch abspielen', 'Ton blockieren: Videos starten stumm oder erst nach einem Klick.', autoplay),
        prefToggleRow('Pop-up-Fenster blockieren', 'Fenster, die Seiten ungefragt öffnen.', 'dom.disable_open_during_load', { fallback: true }),
        prefToggleRow('Warnen, wenn Seiten Add-ons installieren wollen', null, 'xpinstall.whitelist.required', { fallback: true }),
      ], 'Benachrichtigungen, Standort, Kamera und Mikrofon findest du unter Datenschutz.'),
      group('Ausnahmen für einzelne Seiten', permissionEditor(), 'Neue Ausnahmen: auf das Schloss links in der Adressleiste klicken.'),
      group('Gespeicherte Daten', siteDataEditor(), 'Was beim Beenden automatisch gelöscht wird, legt der Datenschutz-Modus fest.'));
  }

  /* ---------- Netzwerk (DNS, Proxy, Zertifikate) ---------- */

  const DNS_PROVIDERS = [
    ['https://base.dns.mullvad.net/dns-query', 'Mullvad mit Werbe- und Tracker-Filter'],
    ['https://dns.mullvad.net/dns-query', 'Mullvad ohne Filter'],
    ['https://dns.quad9.net/dns-query', 'Quad9 (Schweiz, blockiert Schadseiten)'],
    ['https://mozilla.cloudflare-dns.com/dns-query', 'Cloudflare'],
  ];

  function renderNetwork(section) {
    if (!PRIVILEGED) return page(section, group('Netzwerk', [note('Funktioniert nur innerhalb von Prism.')]));
    const P = S.prefs;
    const trrMode = P.getIntPref('network.trr.mode', 0);
    const uri = P.getStringPref('network.trr.uri', DNS_PROVIDERS[0][0]);
    const custom = h('input', { class: 'field', type: 'url', placeholder: 'https://…/dns-query', value: DNS_PROVIDERS.some(([u]) => u === uri) ? '' : uri, 'aria-label': 'Eigener DNS-Server', hidden: DNS_PROVIDERS.some(([u]) => u === uri) });
    const dnsSelect = h('select', { class: 'field', 'aria-label': 'DNS-Anbieter' },
      DNS_PROVIDERS.map(([v, t]) => h('option', { value: v }, t)), h('option', { value: 'custom' }, 'Eigener Server …'));
    dnsSelect.value = DNS_PROVIDERS.some(([u]) => u === uri) ? uri : 'custom';
    const setUri = (v) => { P.setStringPref('network.trr.uri', v); P.setStringPref('network.trr.custom_uri', v); toast('DNS-Server gespeichert'); };
    dnsSelect.addEventListener('change', () => {
      custom.hidden = dnsSelect.value !== 'custom';
      if (dnsSelect.value !== 'custom') setUri(dnsSelect.value); else custom.focus();
    });
    custom.addEventListener('change', () => {
      if (!/^https:\/\/[^\s]+$/.test(custom.value.trim())) { toast('Bitte eine https-Adresse eingeben'); return; }
      setUri(custom.value.trim());
    });
    const dnsMode = segmented('Verschlüsseltes DNS', trrMode === 3 ? 3 : trrMode === 5 ? 5 : 2,
      [[2, 'Bevorzugt'], [3, 'Immer'], [5, 'Aus']], (v) => { P.setIntPref('network.trr.mode', v); toast(v === 3 ? 'Nur noch verschlüsseltes DNS' : v === 5 ? 'Verschlüsseltes DNS aus' : 'Verschlüsselt, mit Rückfall'); });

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
        toast('Gespeichert');
      });
      return el;
    };
    const manual = h('div', { class: 'proxy-fields', hidden: proxyType !== 1 },
      row('HTTP- und HTTPS-Proxy', null, [field('network.proxy.http', 'Adresse'), field('network.proxy.http_port', 'Port', { type: 'number', width: 'width:90px' })]),
      row('SOCKS-Proxy (v5)', 'Z. B. für Tor oder einen SSH-Tunnel.', [field('network.proxy.socks', 'Adresse'), field('network.proxy.socks_port', 'Port', { type: 'number', width: 'width:90px' })]),
      prefToggleRow('DNS über den SOCKS-Proxy', 'Auch Namensauflösungen laufen durch den Proxy.', 'network.proxy.socks_remote_dns'),
      row('Kein Proxy für', 'Mit Komma getrennt, z. B. localhost, 192.168.1.0/24', field('network.proxy.no_proxies_on', 'localhost, 127.0.0.1')));
    const pac = h('div', { hidden: proxyType !== 2 },
      row('Adresse der PAC-Datei', null, field('network.proxy.autoconfig_url', 'https://…/proxy.pac')));
    const proxySeg = segmented('Proxy', [0, 1, 2, 4, 5].includes(proxyType) ? proxyType : 5,
      [[5, 'Wie Windows'], [0, 'Keiner'], [4, 'Automatisch'], [1, 'Manuell'], [2, 'PAC-Datei']], (v) => {
        P.setIntPref('network.proxy.type', v);
        if (v === 1) P.setBoolPref('network.proxy.share_proxy_settings', true);
        manual.hidden = v !== 1;
        pac.hidden = v !== 2;
        toast('Proxy gespeichert');
      });

    const openDialog = (url, name) => browserWindow()?.openDialog(url, name, 'chrome,centerscreen,resizable,dialog=no');

    return page(section,
      group('DNS', [
        row('Verschlüsseltes DNS', 'Bevorzugt: fällt auf das normale DNS zurück, wenn der Server nicht erreichbar ist. Immer: ohne Rückfall.', dnsMode),
        row('Anbieter', 'Welcher Server die Adressen von Webseiten auflöst.', [dnsSelect, custom]),
      ], 'Manche Virenscanner und Firmennetze blockieren verschlüsseltes DNS. Dann „Bevorzugt“ lassen.'),
      group('Proxy', [row('Verbindung', null, proxySeg), manual, pac]),
      group('Sicherheit', [
        row('Zertifikate', 'Zertifikate von Zertifizierungsstellen und eigene Zertifikate verwalten.',
          h('button', { class: 'btn', onClick: () => openDialog('chrome://pippki/content/certManager.xhtml', 'mozilla:certmanager') }, icon('key'), 'Verwalten')),
        row('Sicherheitsgeräte', 'Smartcards und Hardware-Schlüssel (PKCS#11).',
          h('button', { class: 'btn', onClick: () => openDialog('chrome://pippki/content/device_manager.xhtml', 'mozilla:devicemanager') }, icon('key'), 'Verwalten')),
        prefToggleRow('Zertifikate online prüfen (OCSP)', 'Fragt nach, ob ein Zertifikat zurückgezogen wurde.', 'security.OCSP.enabled', { fallback: true }),
      ]));
  }

  /* ---------- Bedienung & Leistung ---------- */

  const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.2, 1.33, 1.5, 1.7, 2];

  function renderBrowsing(section) {
    if (!PRIVILEGED) return page(section, group('Bedienung', [note('Funktioniert nur innerhalb von Prism.')]));
    const P = S.prefs;
    const zoomSelect = h('select', { class: 'field', 'aria-label': 'Standard-Zoom', disabled: true },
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
        handleCompletion: () => toast(`Standard-Zoom: ${Math.round(Number(zoomSelect.value) * 100)} %`), handleError: () => toast('Hat nicht geklappt'),
      });
    });

    const sizeRow = (label, hint, pref, sizes) => {
      const sel = h('select', { class: 'field', 'aria-label': label }, sizes.map(([v, t]) => h('option', { value: String(v) }, t)));
      sel.value = String(P.getIntPref(pref, sizes[0][0]));
      sel.addEventListener('change', () => { P.setIntPref(pref, Number(sel.value)); toast('Gespeichert'); });
      return row(label, hint, sel);
    };
    const sizes = [12, 14, 16, 18, 20, 22, 24].map((n) => [n, `${n} px${n === 16 ? ' (Standard)' : ''}`]);
    const minSizes = [[0, 'Keine'], ...[9, 10, 11, 12, 14, 16, 18].map((n) => [n, `${n} px`])];

    const hwAccel = toggle('Hardwarebeschleunigung', !P.getBoolPref('layers.acceleration.disabled', false), (v) => {
      P.setBoolPref('browser.preferences.defaultPerformanceSettings.enabled', false);
      P.setBoolPref('layers.acceleration.disabled', !v);
      toast('Gilt nach einem Neustart von Prism');
    });

    return page(section,
      group('Zoom und Schrift', [
        row('Standard-Zoom', 'Für alle Seiten. Einzelne Seiten merken sich ihren eigenen Zoom (Strg + Mausrad).', zoomSelect),
        prefToggleRow('Nur Text zoomen', 'Bilder behalten ihre Grösse.', 'browser.zoom.full', { invert: true, fallback: true }),
        sizeRow('Schriftgrösse', 'Wenn eine Seite keine eigene Grösse vorgibt.', 'font.size.variable.x-western', sizes),
        sizeRow('Mindestgrösse', 'Kleinere Schrift wird auf diese Grösse vergrössert.', 'font.minimum-size.x-western', minSizes),
      ]),
      group('Bedienung', [
        prefToggleRow('Weiches Scrollen', null, 'general.smoothScroll', { fallback: true }),
        prefToggleRow('Scrollen mit dem Mausrad-Klick', 'Mittlere Maustaste gedrückt halten und Maus bewegen.', 'general.autoScroll', { fallback: true }),
        prefToggleRow('Strg+Tab nach letzter Nutzung', 'Wechselt zum zuletzt benutzten Tab statt zum nächsten.', 'browser.ctrlTab.sortByRecentlyUsed'),
        prefToggleRow('Beim Tippen auf der Seite suchen', 'Einfach lostippen, ohne Strg+F.', 'accessibility.typeaheadfind'),
        prefToggleRow('Textcursor auf Seiten (F7)', 'Mit den Pfeiltasten durch Text gehen und markieren.', 'accessibility.browsewithcaret'),
        prefToggleRow('Medientasten der Tastatur', 'Play/Pause steuert Videos und Musik in Prism.', 'media.hardwaremediakeys.enabled', { fallback: true }),
        prefToggleRow('Bild-im-Bild-Knopf auf Videos', 'Video in einem kleinen, schwebenden Fenster weiterschauen.', 'media.videocontrols.picture-in-picture.video-toggle.enabled', { fallback: true }),
        prefToggleRow('PDFs in Prism öffnen', 'Sonst öffnet sich das PDF-Programm von Windows.', 'pdfjs.disabled', { invert: true, fallback: false }),
      ]),
      group('Warnungen', [
        prefToggleRow('Vor dem Schliessen mehrerer Tabs warnen', null, 'browser.tabs.warnOnClose'),
        prefToggleRow('Vor dem Beenden mit Strg+Q warnen', null, 'browser.warnOnQuitShortcut', { fallback: true }),
      ]),
      group('Leistung', [
        row('Hardwarebeschleunigung', 'Nutzt die Grafikkarte. Nur ausschalten, wenn Seiten flackern oder schwarz bleiben.', hwAccel),
      ]));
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
    }, `prism-sicherung-${new Date().toISOString().slice(0, 10)}.json`);
    toast('Sicherung exportiert');
  }

  async function importBackup() {
    const file = await pickFile('application/json,.json');
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
      if (!data || data.prismBackup !== 1) throw new Error();
    } catch {
      toast('Diese Datei ist keine Prism-Sicherung');
      return;
    }
    if (!confirm('Alle Prism-Einstellungen durch die Sicherung ersetzen?')) return;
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
    toast('Sicherung importiert');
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
    const nameInput = h('input', { class: 'field', type: 'text', value: state.name, maxlength: '40', 'aria-label': 'Name des Themes' });
    const saveRow = row('Aktuelles Theme speichern', 'Speichert alle Einstellungen unter diesem Namen in „Meine Themes“',
      [nameInput, h('button', {
        class: 'btn btn--primary',
        onClick: () => { const n = theme.saveToLibrary(nameInput.value); toast(`„${n}“ gespeichert`); renderSection(); },
      }, icon('save'), 'Speichern')]);

    const mine = theme.library();
    const mineGallery = h('div', { class: 'gallery' }, mine.length
      ? mine.map((entry) => h('div', { class: 'card', 'aria-pressed': String(entry.theme.name === state.name) },
        h('button', { class: 'card__hit', style: 'all:unset;cursor:pointer;display:block', title: `${entry.theme.name} anwenden`, onClick: () => { theme.applyFromLibrary(entry.id); toast(`„${entry.theme.name}“ aktiv`); } },
          themeArt(theme.normalize(entry.theme)),
          h('div', { class: 'card__label' }, h('span', {}, entry.theme.name))),
        h('button', {
          class: 'card__remove', title: 'Löschen', 'aria-label': `${entry.theme.name} löschen`,
          onClick: () => { if (confirm(`Theme „${entry.theme.name}“ löschen?`)) { theme.removeFromLibrary(entry.id); renderSection(); } },
        }, icon('x'))))
      : h('p', { class: 'empty', style: 'grid-column:1/-1;padding:16px 0' }, 'Noch keine eigenen Themes. Passe alles an und speichere es oben.'));

    const presetGallery = h('div', { class: 'gallery' }, theme.PRESETS.map((preset) => {
      const t = theme.normalize(preset);
      return h('button', {
        class: 'card', 'aria-pressed': String(state.name === preset.name),
        onClick: () => { theme.replace(preset); toast(`Vorlage „${preset.name}“ aktiv`); },
      }, themeArt(t), h('div', { class: 'card__label' }, h('span', {}, preset.name)));
    }));

    return page(section,
      group('Dein Theme', [saveRow]),
      group('Meine Themes', [mineGallery]),
      group('Vorlagen', [presetGallery], 'Eine Vorlage ersetzt alle aktuellen Einstellungen. Speichere dein Theme vorher, wenn du es behalten willst.'),
      group('Teilen', [row('Als Datei', 'Themes als .json exportieren oder von jemand anderem importieren', [
        h('button', { class: 'btn', onClick: exportTheme }, icon('download'), 'Exportieren'),
        h('button', { class: 'btn', onClick: importTheme }, icon('upload'), 'Importieren'),
      ])], 'Eigene Schriften und Bilder sind nicht in der Datei enthalten, nur ihre Namen.'));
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
      if (!data || typeof data !== 'object' || !data.colors) throw new Error('kein Prism-Theme');
      const name = theme.addToLibrary(data); // normalize() übernimmt nur bekannte Felder
      toast(`„${name}“ zu „Meine Themes“ hinzugefügt`);
      renderSection();
    } catch {
      toast('Diese Datei ist kein gültiges Prism-Theme');
    }
  }

  /* ---------- Aussehen ---------- */

  function renderLook(section) {
    const pct = (v) => `${Math.round(v * 100)} %`;
    return page(section,
      group('Farben', [
        accentRow(),
        colorRow('Hintergrund', 'colors.base', 'Fensterrahmen und Tab-Leiste'),
        colorRow('Flächen', 'colors.surface', 'Adressleiste, Menüs, Einstellungen'),
        colorRow('Text', 'colors.text'),
      ]),
      group('Glas', [
        toggleRow('Glas in den Leisten', 'glass.chrome', 'Das Hintergrundbild scheint durch Tabs und Adressleiste'),
        rangeRow('Abdunkeln der Leisten', 'glass.tint', { min: 0.2, max: 0.95, step: 0.05, format: pct }),
        rangeRow('Unschärfe', 'glass.blur', { min: 0, max: 60, format: (v) => `${v} px` }),
        rangeRow('Glas-Deckkraft', 'glass.opacity', { min: 0, max: 0.3, step: 0.01, format: pct, hint: 'Kacheln, Suchfeld, Knöpfe' }),
      ]),
      group('Form', [
        rangeRow('Rundungen', 'radius', { min: 0, max: 22, format: (v) => `${v} px` }),
        segmentRow('Abstände', 'density', [['compact', 'Kompakt'], ['normal', 'Normal'], ['spacious', 'Luftig']]),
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
          class: 'icon-btn', title: 'Löschen', 'aria-label': `${f.name} löschen`,
          onClick: async () => {
            if (!confirm(`Schrift „${f.name}“ löschen? Bereiche, die sie nutzen, wechseln zur Standardschrift.`)) return;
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
            toast('Diese Schrift-Datei konnte nicht gelesen werden');
            return;
          }
          toast(`Schrift „${entry.name}“ hinzugefügt`);
          renderSection();
        } catch (err) { toast(err.message); }
      },
    }, icon('upload'), 'Schrift hochladen');

    return page(section,
      group('Verwendung', [
        fontRow('Oberfläche', 'fonts.ui', { sample: 'Tabs Aa' }),
        fontRow('Uhr', 'fonts.clock', { allowInherit: true, sample: '12:30' }),
        fontRow('Begrüssung', 'fonts.greeting', { allowInherit: true, sample: 'Hallo' }),
      ]),
      group('Eigene Schriften', [
        ...(items.length ? items : [h('p', { class: 'empty', style: 'padding:18px' }, 'Noch keine eigenen Schriften.')]),
        h('div', { class: 'list-foot' }, upload),
      ], 'Unterstützt: TTF, OTF, WOFF, WOFF2. Die Dateien bleiben lokal auf deinem Computer.'));
  }

  /* ---------- Tabs ---------- */

  function renderTabs(section) {
    return page(section,
      group('Tabs', [
        segmentRow('Position', 'tabs.position', [['top', 'Oben'], ['side', 'Seitlich']]),
        segmentRow('Stil', 'tabs.style', [['pill', 'Schwebend'], ['classic', 'Klassisch'], ['minimal', 'Minimal']], 'Schwebend: abgerundete Pillen mit Abstand'),
        rangeRow('Breite', 'tabs.width', { min: 120, max: 320, step: 10, format: (v) => `${v} px`, hint: 'Nur bei Tabs oben' }),
        segmentRow('Schliessen-Knopf', 'tabs.closeButton', [['always', 'Immer'], ['hover', 'Beim Drüberfahren']]),
        toggleRow('Leuchten am aktiven Tab', 'tabs.glow'),
      ], 'Knöpfe in der Toolbar verschieben: Rechtsklick auf die Toolbar → „Symbolleiste anpassen“.'));
  }

  /* ---------- Startseite ---------- */

  function renderHome(section) {
    const gallery = h('div', { class: 'gallery' });
    fillWallpapers(gallery);

    return page(section,
      group('Layout', [
        segmentRow('Ausrichtung', 'home.align', [['center', 'Mitte'], ['top', 'Oben']]),
      ]),
      group('Hintergrund', [
        gallery,
        rangeRow('Abdunkeln', 'home.dim', { min: 0, max: 0.85, step: 0.05, format: (v) => `${Math.round(v * 100)} %` }),
        rangeRow('Unschärfe', 'home.blur', { min: 0, max: 40, format: (v) => `${v} px` }),
      ]),
      group('Suche', [
        toggleRow('Suchfeld anzeigen', 'home.search.show', 'Sucht mit DuckDuckGo'),
        segmentRow('Stil', 'home.search.style', [['glass', 'Glas'], ['solid', 'Fläche'], ['outline', 'Umriss']]),
        rangeRow('Breite', 'home.search.width', { min: 320, max: 900, step: 10, format: (v) => `${v} px` }),
        textRow('Platzhalter', 'home.search.placeholder', { maxlength: 50 }),
      ]),
      group('Shortcuts: Darstellung', [
        toggleRow('Shortcuts anzeigen', 'home.tiles.show'),
        segmentRow('Form', 'home.tiles.shape', [['rounded', 'Abgerundet'], ['circle', 'Rund'], ['square', 'Eckig']]),
        rangeRow('Grösse', 'home.tiles.size', { min: 64, max: 160, step: 4, format: (v) => `${v} px` }),
        rangeRow('Pro Zeile', 'home.tiles.columns', { min: 0, max: 10, format: (v) => (v ? String(v) : 'Auto') }),
        toggleRow('Namen anzeigen', 'home.tiles.labels'),
        toggleRow('Glas-Kachel', 'home.tiles.glass', 'Aus: nur das Bild bzw. der Buchstabe'),
      ]),
      group('Shortcuts', shortcutEditor(), 'Klick auf das Bild links, um ein eigenes Bild zu wählen.'));
  }

  async function fillWallpapers(gallery) {
    const selected = state.home.wallpaper;
    const items = Object.entries(theme.GRADIENTS).map(([id, g]) => ({ id: `gradient:${id}`, name: g.name }));
    try {
      const files = await (await fetch('../assets/backgrounds/list.json')).json();
      files.forEach((file, i) => items.push({ id: `builtin:${file}`, name: `Bild ${i + 1}` }));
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
          class: 'card__remove', title: 'Löschen', 'aria-label': `${item.name} löschen`,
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
          toast('Hintergrund hinzugefügt');
        } catch (err) { toast(err.message); }
      },
    }, icon('image'), 'Eigenes Bild'));
    gallery.replaceChildren(...cards);
  }

  function shortcutEditor() {
    const items = state.home.shortcuts.map((s) => ({ ...s }));
    const listEl = h('div', {});

    const commit = () => save('home.shortcuts', items.filter((s) => s.url.trim()));

    function draw() {
      listEl.replaceChildren(...items.map((sc, index) => {
        const thumb = h('button', { class: 'thumb', title: 'Bild wählen', 'aria-label': 'Bild wählen' }, (sc.name || '?').slice(0, 1).toUpperCase());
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
          h('input', { class: 'field', type: 'text', value: sc.name, placeholder: 'Name', maxlength: '40', 'aria-label': 'Name', onChange: (e) => { sc.name = e.target.value.trim(); commit(); draw(); } }),
          h('input', { class: 'field', type: 'url', value: sc.url, placeholder: 'https://…', 'data-field': 'url', 'aria-label': 'Adresse', onChange: (e) => { sc.url = e.target.value.trim(); commit(); } }),
          h('div', { class: 'item-actions' },
            imageId ? h('button', { class: 'icon-btn', title: 'Bild entfernen', 'aria-label': 'Bild entfernen', onClick: async () => { sc.icon = ''; commit(); await cleanupAsset(imageId); draw(); } }, icon('image')) : null,
            h('button', { class: 'icon-btn', title: 'Nach oben', 'aria-label': 'Nach oben', disabled: index === 0, onClick: () => { items.splice(index - 1, 0, items.splice(index, 1)[0]); commit(); draw(); } }, icon('up')),
            h('button', { class: 'icon-btn', title: 'Nach unten', 'aria-label': 'Nach unten', disabled: index === items.length - 1, onClick: () => { items.splice(index + 1, 0, items.splice(index, 1)[0]); commit(); draw(); } }, icon('down')),
            h('button', { class: 'icon-btn', title: 'Entfernen', 'aria-label': 'Entfernen', onClick: async () => { const [gone] = items.splice(index, 1); commit(); await cleanupAsset(assets.refId(gone.icon)); draw(); } }, icon('trash'))));
      }));
      if (!items.length) listEl.append(h('p', { class: 'empty', style: 'padding:18px' }, 'Keine Shortcuts.'));
    }
    draw();

    const add = h('button', {
      class: 'btn',
      onClick: () => { items.push({ name: '', url: '', icon: '' }); draw(); listEl.querySelector('.list-item:last-child input')?.focus(); },
    }, icon('plus'), 'Shortcut hinzufügen');

    return [listEl, h('div', { class: 'list-foot' }, add)];
  }

  /* ---------- Uhr & Begrüssung ---------- */

  function renderClock(section) {
    return page(section,
      group('Uhr', [
        toggleRow('Uhr anzeigen', 'clock.show'),
        toggleRow('Liquid Glass', 'clock.glass', 'Das Hintergrundbild scheint durch die Ziffern'),
        segmentRow('Format', 'clock.format24', [[true, '24 h'], [false, '12 h']]),
        toggleRow('Sekunden', 'clock.seconds'),
        toggleRow('Datum darunter', 'clock.date'),
      ]),
      group('Uhr: Schrift', [
        fontRow('Schrift', 'fonts.clock', { allowInherit: true, sample: '12:30' }),
        rangeRow('Grösse', 'clock.size', { min: 40, max: 180, step: 5, format: (v) => `${v} %` }),
        rangeRow('Stärke', 'clock.weight', { min: 100, max: 900, step: 100, format: (v) => String(v) }),
        rangeRow('Buchstabenabstand', 'clock.spacing', { min: -10, max: 20, format: (v) => `${v}` }),
        optionalColorRow('Farbe', 'clock.color', 'Gilt, wenn Liquid Glass aus ist'),
      ]),
      group('Begrüssung', [
        toggleRow('Begrüssung anzeigen', 'greeting.show'),
        toggleRow('Liquid Glass', 'greeting.glass'),
        fontRow('Schrift', 'fonts.greeting', { allowInherit: true, sample: 'Hallo' }),
        rangeRow('Grösse', 'greeting.size', { min: 50, max: 200, step: 5, format: (v) => `${v} %` }),
        rangeRow('Stärke', 'greeting.weight', { min: 100, max: 900, step: 100, format: (v) => String(v) }),
        optionalColorRow('Farbe', 'greeting.color'),
      ]),
      group('Texte', [
        textRow('Morgen', 'greeting.morning', { hint: '05:00 – 11:59' }),
        textRow('Nachmittag', 'greeting.afternoon', { hint: '12:00 – 17:59' }),
        textRow('Abend', 'greeting.evening', { hint: '18:00 – 21:59' }),
        textRow('Nacht', 'greeting.night', { hint: '22:00 – 04:59' }),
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
    const cards = h('div', { class: 'mode-cards', role: 'radiogroup', 'aria-label': 'Datenschutz-Modus' },
      modes.map(([id, m]) => h('button', {
        class: 'mode-card', role: 'radio', 'aria-checked': String(id === mode),
        onClick: () => { P.setMode(id); toast(`Datenschutz-Modus: ${m.label}`); renderSection(); },
      },
      h('span', { class: 'mode-card__title' }, m.label, id === P.DEFAULT_MODE ? h('small', {}, 'Empfohlen') : null),
      h('span', { class: 'mode-card__text' }, m.lead))));
    const custom = mode === 'custom'
      ? h('p', { class: 'mode-custom' }, icon('check'), 'Eigene Auswahl: unten einzeln eingestellt.')
      : null;

    const items = P.ITEMS.map((item) => row(item.label, item.hint,
      toggle(`${item.label} behalten`, !state[item.id], (v) => { P.apply({ [item.id]: !v }); renderSection(); })));

    return [
      group('Modus', [cards, custom].filter(Boolean),
        'Jeder Modus stellt auch „Schutz“ und „Abfragen von Webseiten“ ein. Löschen gilt ab dem nächsten Beenden. Werbung wird in jedem Modus blockiert.'),
      group('Beim Beenden behalten', items, 'Eingeschaltet = bleibt gespeichert. Ausgeschaltet = wird beim Schliessen von Prism gelöscht. Jede Änderung macht daraus eine eigene Auswahl.'),
    ];
  }

  function renderPrivacy(section) {
    const facts = [
      'Keine Telemetrie, keine Studien, keine Absturzberichte (gesperrt)',
      'Suche mit DuckDuckGo, Google & Co. entfernt',
      'uBlock Origin mit zusätzlichen Filterlisten',
      'DNS über Mullvad mit Werbe- und Tracker-Filter',
      'Keine Passwörter im Browser (dafür gibt es Proton Pass)',
    ];
    const factsGroup = group('Immer aktiv', [h('div', { class: 'status-list' }, facts.map((f) => h('div', {}, icon('check'), h('span', {}, f))))]);
    if (!PRIVILEGED) return page(section, factsGroup);
    const cookiesCleared = window.Prism.privacy ? window.Prism.privacy.current().cookies : true;
    // Schutz-Schalter gehören zum Modus: danach Modus neu erkennen und die Karten oben nachführen
    const modeChanged = () => { if (window.Prism.privacy) window.Prism.privacy.syncMode(); renderSection(); };
    const BANNER_PREFS = ['cookiebanners.service.mode', 'cookiebanners.service.mode.privateBrowsing'];
    const bannerRow = row('Cookie-Banner ablehnen', '„Wir verwenden Cookies“-Fenster werden automatisch abgelehnt.',
      toggle('Cookie-Banner ablehnen', S.prefs.getIntPref(BANNER_PREFS[0], 0) !== 0,
        (v) => { for (const n of BANNER_PREFS) S.prefs.setIntPref(n, v ? 1 : 0); modeChanged(); }));

    const trackingSeg = segmented('Schutz vor Tracking', S.prefs.getStringPref('browser.contentblocking.category', 'strict') === 'strict' ? 'strict' : 'standard',
      [['standard', 'Normal'], ['strict', 'Streng']], (v) => { S.prefs.setStringPref('browser.contentblocking.category', v); toast(v === 'strict' ? 'Streng: blockiert mehr, selten gehen Seiten kaputt' : 'Normal: blockiert bekannte Tracker'); modeChanged(); });

    const resetClear = (b) => { b.dataset.confirm = ''; b.replaceChildren(icon('trash'), 'Jetzt löschen'); };
    const clearBtn = h('button', {
      class: 'btn btn--danger',
      onClick: (e) => {
        const b = e.currentTarget;
        if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Wirklich löschen?'; setTimeout(() => resetClear(b), 4000); return; }
        const C = Components.interfaces.nsIClearDataService;
        S.clearData.deleteData(C.CLEAR_COOKIES_AND_SITE_DATA | C.CLEAR_ALL_CACHES, () => toast('Cookies, Website-Daten und Cache gelöscht'));
        resetClear(b);
      },
    }, icon('trash'), 'Jetzt löschen');

    return page(section,
      ...privacyModeGroups(),
      group('Schutz', [
        row('Schutz vor Tracking', 'Streng blockiert auch Fingerprinting und Tracker in fremden Inhalten.', trackingSeg),
        prefToggleRow('Nur HTTPS', 'Unverschlüsselte Seiten erst nach Nachfrage öffnen.', 'dom.security.https_only_mode', { fallback: true, onChange: modeChanged }),
        prefToggleRow('Seiten bitten, nichts zu verkaufen', 'Sendet „Global Privacy Control“ an jede Seite.', 'privacy.globalprivacycontrol.enabled', { onChange: modeChanged }),
        bannerRow,
      ]),
      group('Abfragen von Webseiten', [
        blockRow('Benachrichtigungen blockieren', '„Diese Seite möchte Benachrichtigungen senden“ erscheint nicht mehr.', 'permissions.default.desktop-notification', modeChanged),
        blockRow('Standort blockieren', 'Seiten können nicht nach deinem Standort fragen.', 'permissions.default.geo', modeChanged),
        blockRow('Kamera blockieren', 'Für Videoanrufe einzeln erlauben.', 'permissions.default.camera', modeChanged),
        blockRow('Mikrofon blockieren', 'Für Anrufe einzeln erlauben.', 'permissions.default.microphone', modeChanged),
      ], 'Für einzelne Seiten erlauben: auf das Schloss in der Adressleiste klicken.'),
      group('Daten', [row('Cookies, Website-Daten und Cache', 'Sofort löschen, z. B. wenn eine Seite hängt. Danach bist du überall abgemeldet, auch auf „Eingeloggt bleiben“-Seiten.', clearBtn)]),
      cookiesCleared
        ? group('Eingeloggt bleiben', exceptionEditor(),
          'Für diese Seiten werden Cookies beim Beenden nicht gelöscht. Subdomains (z. B. www.) sind eingeschlossen.')
        : null,
      factsGroup);
  }

  function exceptionEditor() {
    if (!PRIVILEGED) return [h('p', { class: 'empty', style: 'padding:18px' }, 'Diese Liste funktioniert nur innerhalb von Prism.')];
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
          class: 'icon-btn', title: 'Entfernen', 'aria-label': `${origin} entfernen`,
          onClick: () => { S.perms.removeFromPrincipal(S.scriptSecurityManager.createContentPrincipalFromOrigin(origin), 'cookie'); draw(); },
        }, icon('trash'))));
      listEl.replaceChildren(...(rows.length ? rows : [h('p', { class: 'empty', style: 'padding:18px' }, 'Noch keine Seiten.')]));
    }

    const input = h('input', { class: 'field', type: 'text', placeholder: 'z. B. youtube.com', 'aria-label': 'Seite hinzufügen', style: 'flex:1' });
    function add() {
      let host = '';
      const raw = input.value.trim();
      try { host = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`).hostname; } catch { host = ''; }
      if (!host || !host.includes('.')) { toast('Bitte eine gültige Adresse eingeben'); return; }
      for (const scheme of ['https', 'http']) {
        S.perms.addFromPrincipal(S.scriptSecurityManager.createContentPrincipalFromOrigin(`${scheme}://${host}`), 'cookie', ALLOW);
      }
      input.value = '';
      draw();
      toast(`${host}: Login bleibt erhalten`);
    }
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    draw();
    return [listEl, h('div', { class: 'list-foot' }, input, h('button', { class: 'btn', onClick: add }, icon('plus'), 'Hinzufügen'))];
  }

  /* ---------- Funktionen ---------- */

  const WS_PREF = 'prism.workspaces';
  const WS_COLORS = ['#8b9dff', '#34d399', '#fbbf24', '#f87171', '#f472b6', '#60a5fa', '#a78bfa', '#2dd4bf'];

  const FIXED_SHORTCUTS = [
    ['Alt+1 … 9', 'Arbeitsbereich 1 bis 9'],
    ['Strg+L', 'Adressleiste (holt im Kompaktmodus die Leisten zurück)'],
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
        const rec = h('button', { class: 'key-rec', title: 'Klicken und die neue Tastenkombination drücken', 'aria-label': `${c.label}: ${K.label(c)}, klicken zum Ändern` }, K.label(c));
        rec.addEventListener('click', () => {
          rec.textContent = 'Tasten drücken … (Esc = abbrechen)';
          rec.classList.add('is-recording');
          const onKey = (e) => {
            if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return;
            e.preventDefault();
            e.stopPropagation();
            window.removeEventListener('keydown', onKey, true);
            rec.removeEventListener('blur', cancel);
            if (e.key === 'Escape') { draw(); return; }
            const combo = K.fromEvent(e);
            if (!combo) { toast('Bitte mit Strg oder Alt kombinieren, z. B. Strg+Alt+N'); draw(); return; }
            if (combo.modifiers === 'alt' && /^[1-9]$/.test(combo.key)) { toast('Alt+1 … 9 gehören den Arbeitsbereichen'); draw(); return; }
            if (combo.modifiers === 'accel,alt' && /^[0-9]$/.test(combo.key)) { toast('Strg+Alt+Zahl ist auf Schweizer Tastaturen AltGr (z. B. @ oder #)'); draw(); return; }
            if (RESERVED.includes(`${combo.modifiers}:${combo.key}`)) { toast(`${K.label(combo)} gehört fest zum Browser`); draw(); return; }
            const other = K.conflict(id, combo);
            if (other) { toast(`${K.label(combo)} ist schon belegt: ${combos[other].label}`); draw(); return; }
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
          h('button', { class: 'icon-btn', title: 'Standard wiederherstellen', 'aria-label': `${c.label} zurücksetzen`, onClick: () => { K.set(id, null); draw(); } }, icon('reset')));
      }));
    }
    draw();
    return [listEl, fixed];
  }

  function renderFeatures(section) {
    return page(section,
      group('Leisten', [
        toggleRow('Kompaktmodus', 'features.autohide', 'Tabs und Adressleiste gleiten weg und erscheinen, wenn die Maus nach oben geht.'),
        toggleRow('Befehlspalette', 'features.palette', 'Mit Strg+K alles per Tastatur finden.'),
        toggleRow('Arbeitsbereich-Knopf', 'features.workspaces', 'Zeigt den aktuellen Bereich links in der Toolbar.'),
      ]),
      group('Arbeitsbereiche', workspaceEditor(),
        'Jeder Bereich hat eigene Tabs, z. B. Privat, Schule, Projekt. Angeheftete Tabs sind überall sichtbar.'),
      group('Container', containerEditor(),
        'Container trennen Cookies und Logins, z. B. zwei Konten auf derselben Seite. Öffnen: Rechtsklick auf „+“ oder Strg+K → „Container“. Der Wegwerf-Tab (Strg+Alt+D) nutzt einen eigenen Container, der beim Schliessen alles löscht.'),
      group('Tastenkürzel', keyEditor(), 'Klicke auf eine Kombination und drücke die neue. Gilt sofort in allen Fenstern.'));
  }

  const CONTAINER_COLORS = [['blue', '#37adff'], ['turquoise', '#00c79a'], ['green', '#51cd00'], ['yellow', '#ffcb00'], ['orange', '#ff9f00'], ['red', '#ff613d'], ['pink', '#ff4bda'], ['purple', '#af51f5']];
  const CONTAINER_ICONS = [['fingerprint', 'Fingerabdruck'], ['briefcase', 'Arbeit'], ['dollar', 'Geld'], ['cart', 'Einkaufen'], ['vacation', 'Ferien'], ['gift', 'Geschenk'], ['food', 'Essen'], ['fruit', 'Frucht'], ['pet', 'Tier'], ['tree', 'Baum'], ['chill', 'Freizeit'], ['circle', 'Kreis'], ['fence', 'Zaun']];

  /** Container umbenennen, umfärben, hinzufügen, löschen (ersetzt die Firefox-Seite dafür) */
  function containerEditor() {
    if (!PRIVILEGED) return [note('Funktioniert nur innerhalb von Prism.')];
    let CIS;
    try { ({ ContextualIdentityService: CIS } = ChromeUtils.importESModule('resource://gre/modules/ContextualIdentityService.sys.mjs')); } catch (e) { return [note('Nicht verfügbar.')]; }
    let disposable = [];
    try { disposable = JSON.parse(S.prefs.getStringPref('prism.disposableContainers', '[]')); } catch (e) { /* keine */ }
    const listEl = h('div', {});

    function colorSelect(identity) {
      const sel = h('select', { class: 'field', 'aria-label': 'Farbe' }, CONTAINER_COLORS.map(([v]) => h('option', { value: v }, ({ blue: 'Blau', turquoise: 'Türkis', green: 'Grün', yellow: 'Gelb', orange: 'Orange', red: 'Rot', pink: 'Pink', purple: 'Violett' })[v])));
      sel.value = identity.color;
      return sel;
    }
    function iconSelect(identity) {
      const sel = h('select', { class: 'field', 'aria-label': 'Symbol' }, CONTAINER_ICONS.map(([v, t]) => h('option', { value: v }, t)));
      sel.value = identity.icon;
      return sel;
    }

    function draw() {
      const ids = CIS.getPublicIdentities().filter((i) => !disposable.includes(i.userContextId));
      listEl.replaceChildren(...(ids.length ? ids.map((identity) => {
        const name = h('input', { class: 'field', type: 'text', value: CIS.getUserContextLabel(identity.userContextId), maxlength: '40', 'aria-label': 'Name', style: 'flex:1' });
        const color = colorSelect(identity);
        const ic = iconSelect(identity);
        const dot = h('span', { class: 'ws-dot', style: `background:${(CONTAINER_COLORS.find(([c]) => c === identity.color) || CONTAINER_COLORS[0])[1]}` });
        const commit = () => {
          const label = name.value.trim();
          if (!label) { name.value = CIS.getUserContextLabel(identity.userContextId); return; }
          CIS.update(identity.userContextId, label, ic.value, color.value);
          toast('Container gespeichert');
          draw();
        };
        name.addEventListener('change', commit);
        color.addEventListener('change', commit);
        ic.addEventListener('change', commit);
        return h('div', { class: 'list-item list-item--container' }, dot, name, ic, color,
          h('button', {
            class: 'icon-btn', title: 'Container löschen', 'aria-label': `Container ${name.value} löschen`,
            onClick: (e) => {
              const b = e.currentTarget;
              if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.title = 'Nochmals klicken: löscht den Container und seine Cookies'; toast('Nochmals klicken zum Löschen. Seine Cookies und Logins gehen verloren.'); return; }
              CIS.remove(identity.userContextId);
              toast('Container gelöscht');
              draw();
            },
          }, icon('trash')));
      }) : [note('Keine Container.')]));
    }

    const add = h('button', {
      class: 'btn',
      onClick: () => {
        const used = CIS.getPublicIdentities().map((i) => i.color);
        const color = (CONTAINER_COLORS.find(([c]) => !used.includes(c)) || CONTAINER_COLORS[0])[0];
        CIS.create('Neuer Container', 'circle', color);
        draw();
        listEl.querySelector('.list-item:last-child input')?.select();
      },
    }, icon('plus'), 'Container hinzufügen');
    draw();
    return [listEl, h('div', { class: 'list-foot' }, add)];
  }

  function workspaceList() {
    try {
      const list = JSON.parse(S.prefs.getStringPref(WS_PREF, '[]'));
      if (Array.isArray(list) && list.length) return list;
    } catch (e) { /* Standard */ }
    return [{ id: 'main', name: 'Standard', color: WS_COLORS[0] }];
  }

  function workspaceEditor() {
    const listEl = h('div', {});
    const store = (list) => { writingHere = true; try { S.prefs.setStringPref(WS_PREF, JSON.stringify(list)); } finally { writingHere = false; } };

    function draw() {
      const list = workspaceList();
      listEl.replaceChildren(...list.map((ws, i) => h('div', { class: 'list-item list-item--ws' },
        colorInput(`Farbe von ${ws.name}`, ws.color || WS_COLORS[0], (v) => { const l = workspaceList(); l[i].color = v; store(l); }),
        h('input', {
          class: 'field', type: 'text', value: ws.name, maxlength: '40', 'aria-label': 'Name',
          onChange: (e) => { const name = e.target.value.trim(); if (!name) return; const l = workspaceList(); l[i].name = name; store(l); },
        }),
        h('span', { class: 'ws-key' }, i < 9 ? `Alt+${i + 1}` : ''),
        h('button', {
          class: 'icon-btn', title: 'Löschen', 'aria-label': `${ws.name} löschen`, disabled: list.length < 2,
          onClick: () => { store(workspaceList().filter((w) => w.id !== ws.id)); draw(); toast(`„${ws.name}“ gelöscht – Tabs sind in einen anderen Bereich gewandert`); },
        }, icon('trash')))));
    }

    const input = h('input', { class: 'field', type: 'text', placeholder: 'Neuer Bereich, z. B. Schule', 'aria-label': 'Neuer Arbeitsbereich', maxlength: '40', style: 'flex:1' });
    function add() {
      const name = input.value.trim();
      if (!name) { toast('Bitte einen Namen eingeben'); return; }
      const list = workspaceList();
      list.push({ id: `ws${Date.now().toString(36)}`, name, color: WS_COLORS[list.length % WS_COLORS.length] });
      store(list);
      input.value = '';
      draw();
      toast(`Arbeitsbereich „${name}“ erstellt`);
    }
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    draw();
    return [listEl, h('div', { class: 'list-foot' }, input, h('button', { class: 'btn', onClick: add }, icon('plus'), 'Hinzufügen'))];
  }

  /* ---------- Chrome-Erweiterungen ---------- */

  let pendingInstall = '';

  function renderExtensions(section) {
    if (!PRIVILEGED || !window.Prism.crx) {
      return page(section, group('Installieren', [h('p', { class: 'empty', style: 'padding:18px' }, 'Funktioniert nur innerhalb von Prism.')]));
    }
    const { crx } = window.Prism;
    const status = h('p', { class: 'install-status', role: 'status' });
    const input = h('input', { class: 'field', type: 'url', placeholder: 'https://chromewebstore.google.com/detail/…', 'aria-label': 'Link aus dem Chrome Web Store', style: 'flex:1' });
    const button = h('button', { class: 'btn btn--primary', onClick: () => run(input.value) }, icon('download'), 'Installieren');
    const listEl = h('div', {}, h('p', { class: 'empty', style: 'padding:18px' }, 'Lade …'));

    async function run(link) {
      if (!crx.extractId(link)) { toast('Im Link fehlt die Erweiterungs-ID'); return; }
      button.disabled = true;
      status.className = 'install-status';
      try {
        const result = await crx.install(link, (text) => { status.textContent = text; });
        status.classList.add('is-ok');
        status.textContent = `„${result.name}“ ${result.version} ist installiert.` + (result.notes.length ? ` Hinweis: ${result.notes.join(' · ')}` : '');
        input.value = '';
        drawList();
      } catch (e) {
        status.classList.add('is-error');
        status.textContent = `Hat nicht geklappt: ${e.message || e}`;
      } finally {
        button.disabled = false;
      }
    }

    async function drawList() {
      const addons = await crx.list();
      listEl.replaceChildren(...(addons.length ? addons.map((a) => h('div', { class: 'list-item list-item--simple' },
        h('span', {}, `${a.name} `, h('small', { class: 'muted' }, a.version + (a.isActive ? '' : ' · deaktiviert'))),
        h('button', {
          class: 'icon-btn', title: 'Entfernen', 'aria-label': `${a.name} entfernen`,
          onClick: async () => { await crx.uninstall(a.id); drawList(); toast(`${a.name} entfernt`); },
        }, icon('trash')))) : [h('p', { class: 'empty', style: 'padding:18px' }, 'Noch keine Chrome-Erweiterungen.')]));
    }

    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(input.value); });
    drawList();
    if (pendingInstall) {
      input.value = pendingInstall;
      const link = pendingInstall;
      pendingInstall = '';
      setTimeout(() => run(link), 0);
    }

    const amoRow = row('Add-on-Store', 'Der offizielle Store mit tausenden Erweiterungen, z. B. Proton Pass, Dark Reader oder SponsorBlock.',
      h('button', { class: 'btn btn--primary', onClick: () => browserWindow()?.openTrustedLinkIn(AMO, 'tab') }, icon('extensions'), 'Store öffnen'));

    return page(section,
      group('Add-ons', [amoRow],
        'Prism ist ein Browser, der auf Firefox basiert. Darum laufen alle Firefox-Add-ons direkt und aktualisieren sich selbst.'),
      group('Chrome-Erweiterung installieren', [h('div', { class: 'list-foot' }, input, button), status],
        'Link einer Erweiterung im Chrome Web Store einfügen. Prism lädt sie, wandelt sie um und installiert sie. Tipp: Auf der Store-Seite Strg+K → „Diese Chrome-Erweiterung hinzufügen“.'),
      group('Umgewandelte Chrome-Erweiterungen', [listEl]));
  }

  /* ---------- Updates ---------- */

  function renderUpdates(section) {
    if (!PRIVILEGED || !window.Prism.updater) {
      return page(section, group('Version', [h('p', { class: 'empty', style: 'padding:18px' }, 'Funktioniert nur innerhalb von Prism.')]));
    }
    const { updater } = window.Prism;
    const version = h('span', {}, '…');
    updater.currentVersion().then((v) => { version.textContent = `Prism ${v.prism}` + (v.engine ? ` · Engine ${v.engine} ESR` : ''); });

    const repoInput = h('input', { class: 'field', type: 'text', value: updater.repo(), placeholder: 'erikspinnler/prism-browser', 'aria-label': 'GitHub-Repo', style: 'flex:1' });
    repoInput.addEventListener('change', () => {
      try { repoInput.value = updater.setRepo(repoInput.value); toast('Repo gespeichert'); } catch (e) { toast(e.message); }
    });
    const status = h('p', { class: 'install-status', role: 'status' });
    const action = h('div', {});

    async function check() {
      action.replaceChildren();
      status.className = 'install-status';
      status.textContent = 'Frage GitHub …';
      try {
        updater.setRepo(repoInput.value);
        const result = await updater.check();
        if (!result.update) {
          status.classList.add('is-ok');
          status.textContent = `Alles aktuell (neueste Version: ${result.latest || result.current}).`;
          return;
        }
        status.textContent = `Neue Version ${result.latest} verfügbar (du hast ${result.current}).`;
        action.append(h('button', {
          class: 'btn btn--primary',
          onClick: async (e) => {
            e.currentTarget.disabled = true;
            try {
              await updater.downloadAndRun(result.asset, (t) => { status.textContent = t; });
              status.classList.add('is-ok');
              status.textContent = 'Installer gestartet. Schliesse Prism, damit er das Update einspielen kann.';
            } catch (err) {
              status.classList.add('is-error');
              status.textContent = `Hat nicht geklappt: ${err.message || err}`;
            }
          },
        }, icon('download'), `Version ${result.latest} installieren`));
      } catch (e) {
        status.classList.add('is-error');
        status.textContent = e.message || String(e);
      }
    }

    const about = h('div', { class: 'about' },
      h('img', { src: '../assets/prism-logo.png', alt: '', width: 64, height: 64 }),
      h('div', {},
        h('p', {}, 'Prism ist ein eigener Browser von Erik: schnell, dunkel, frei anpassbar und ohne Datensammeln. Keine Telemetrie, DuckDuckGo und uBlock Origin sind fest eingebaut, und du bestimmst selbst, was beim Beenden gelöscht wird.'),
        h('p', { class: 'muted' }, 'Prism basiert auf Firefox ESR von Mozilla und ist wie Firefox Open Source unter der Mozilla Public License 2.0. Prism ist kein Produkt von Mozilla.')));

    return page(section,
      group('', [about]),
      group('Version', [row('Installiert', '', version)]),
      group('GitHub', [
        row('Repo', 'Wo die Prism-Releases liegen, Standard: erikspinnler/prism-browser.', repoInput),
        toggleRow('Beim Start nachschauen', 'features.updateCheck', 'Höchstens einmal am Tag. Gibt es ein Update, erscheint oben ein Hinweis. Installiert wird nie ohne Klick.'),
        h('div', { class: 'list-foot' }, h('button', { class: 'btn', onClick: check }, icon('updates'), 'Nach Updates suchen'), action),
        status,
      ], 'Ohne „Beim Start nachschauen“ fragt Prism nie von selbst. Dann kontaktiert erst dieser Knopf GitHub.'),
      group('Ersteinrichtung', [row('Ersteinrichtung erneut starten', 'Darstellung, Standardbrowser und Passwörter in drei Schritten.',
        h('button', { class: 'btn', onClick: () => browserWindow()?.openTrustedLinkIn('chrome://prism/content/welcome/index.html', 'tab') }, icon('reset'), 'Starten'))]));
  }

  /* ======================================================================
     Navigation, Suche, Rendern
     ====================================================================== */

  function renderNav() {
    nav.replaceChildren(...SECTIONS.map((s) => h('button', {
      'aria-current': s.id === activeSection && !searchInput.value ? 'page' : null,
      onClick: () => {
        searchInput.value = '';
        activeSection = s.id;
        history.replaceState(null, '', `#${s.id}`);
        renderNav();
        renderSection();
        content.scrollTop = 0;
      },
    }, icon(s.id), s.title)));
  }

  function renderSection() {
    const query = searchInput.value.trim().toLowerCase();
    const scroll = content.scrollTop;
    if (query) {
      content.replaceChildren(renderSearch(query));
    } else {
      const section = SECTIONS.find((s) => s.id === activeSection) || SECTIONS[0];
      content.replaceChildren(section.render(section));
      content.scrollTop = scroll;
    }
  }

  /** Suche über alle Bereiche: zeigt nur passende Zeilen, gruppiert nach Bereich */
  function renderSearch(query) {
    const out = h('div', { class: 'page' }, h('header', { class: 'page__head' }, h('div', {}, h('h1', {}, 'Suche'), h('p', { class: 'lead' }, `Treffer für „${query}“`))));
    let hits = 0;
    for (const section of SECTIONS) {
      const rows = [...section.render(section).querySelectorAll('.row')]
        .filter((r) => (r.dataset.search || '').includes(query) || section.title.toLowerCase().includes(query));
      if (!rows.length) continue;
      hits += rows.length;
      out.append(h('div', { class: 'hit-section' }, icon(section.id), section.title), h('div', { class: 'panel' }, rows));
    }
    if (!hits) out.append(h('p', { class: 'empty' }, 'Nichts gefunden.'));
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
    const [fromHash, hashQuery = ''] = location.hash.slice(1).split('?');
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
