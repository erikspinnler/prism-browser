/**
 * Prism — Ersteinrichtung. Erscheint einmal beim ersten Start (prism.cfg, Pref prism.welcome.done).
 * Drei Schritte: Darstellung, Standardbrowser, Passwörter. Privilegierte Seite: kein innerHTML.
 */
(function () {
  'use strict';
  const tr = (s, ...a) => (window.Prism && window.Prism.tr ? window.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js

  const { theme, assets, defaultBrowser } = window.Prism;
  const root = document.documentElement;
  const S = theme.services;
  const HOME = '../home/index.html';
  const PROTON_PASS = 'https://addons.mozilla.org/firefox/addon/proton-pass/';
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, style) => { const n = document.createElement(tag); if (cls) n.className = cls; if (style) n.style.cssText = style; return n; };

  async function applyPage(t) {
    theme.applyVars(root, t);
    root.style.setProperty('--wallpaper', await assets.wallpaperCss(t.home.wallpaper));
    assets.applyFonts(root, t);
  }
  applyPage(theme.get());
  const unsubscribe = theme.subscribe(applyPage);
  window.addEventListener('unload', unsubscribe, { once: true });

  /* Schritte */
  const steps = [...document.querySelectorAll('.step')];
  let current = 0;
  function show(i) {
    if (i >= steps.length) { location.href = HOME; return; }
    current = Math.max(0, i);
    steps.forEach((s, n) => s.classList.toggle('is-active', n === current));
    $('count').textContent = tr('Step {0} of {1}', current + 1, steps.length);
    $('progress').style.width = `${((current + 1) / steps.length) * 100}%`;
    $('back').hidden = current === 0;
    $('skip').hidden = current === 0 || current === steps.length - 1;
    $('next').textContent = current === steps.length - 1 ? tr('Done') : tr('Next');
    $('setup').toggleAttribute('data-preview', steps[current].hasAttribute('data-preview'));
    const fill = FILL[steps[current].dataset.step]; // data-step, nicht data-title: das wird übersetzt
    if (fill) fill(theme.get());
  }
  // Alles überspringen: Standard behalten und direkt zur Startseite
  $('skip-all').addEventListener('click', () => { location.href = HOME; });
  $('next').addEventListener('click', () => show(current + 1));
  $('skip').addEventListener('click', () => show(current + 1));
  $('back').addEventListener('click', () => show(current - 1));

  /* 1. Darstellung: Mini-Fenster je Vorlage */
  const list = $('themes');
  const active = theme.get().name;
  for (const preset of theme.PRESETS) {
    const t = theme.normalize(preset);
    const c = t.colors;
    const btn = el('button', 'theme');
    btn.type = 'button';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(active === preset.name));
    // Mini-Startseite: Hintergrund des Themes, Uhr, Suche und Kacheln im Layout des Themes
    const preview = el('span', 'theme__preview');
    preview.style.background = theme.wallpaperCss(t.home.wallpaper);
    preview.dataset.layout = t.home.layout;
    const clock = el('span', 'tp-clock', `background:${c.text}`);
    const search = el('span', 'tp-search', `background:${c.text}33`);
    const tiles = el('span', 'tp-tiles');
    for (let i = 0; i < 4; i++) tiles.append(el('i', '', `background:${c.text}40`));
    if (!t.home.search.show) search.hidden = true;
    preview.append(clock, search, tiles);
    const name = el('span', 'theme__name');
    name.textContent = preset.name;
    btn.append(preview, name);
    btn.addEventListener('click', () => {
      theme.applyPreset(preset);
      list.querySelectorAll('.theme').forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
    });
    list.append(btn);
  }

  /* Startseite, Suche, Kacheln: Felder zeigen immer das aktuelle Theme, Änderungen wirken sofort (Vorschau rechts) */
  const bind = (id, read, write) => {
    const input = $(id);
    input.addEventListener(input.type === 'checkbox' || input.tagName === 'SELECT' ? 'change' : 'input', () => theme.update(write(input.type === 'checkbox' ? input.checked : input.value)));
    return (t) => { const v = read(t); if (input.type === 'checkbox') input.checked = !!v; else input.value = v; };
  };
  const startFields = [
    bind('opt-clock', (t) => t.clock.show, (v) => ({ clock: { show: v } })),
    bind('opt-24h', (t) => t.clock.format24, (v) => ({ clock: { format24: v } })),
    bind('opt-date', (t) => t.clock.date, (v) => ({ clock: { date: v } })),
    bind('opt-greeting', (t) => t.greeting.show, (v) => ({ greeting: { show: v } })),
    bind('opt-name', (t) => t.greeting.name, (v) => ({ greeting: { name: String(v).trim().slice(0, 30) } })),
  ];
  const searchField = bind('opt-search', (t) => t.home.search.show, (v) => ({ home: { search: { show: v } } }));

  // Wie in den Einstellungen: Services.search, sonst das Modul direkt
  function searchService() {
    if (S.search) return S.search;
    if (typeof ChromeUtils === 'undefined') return null;
    for (const url of ['moz-src:///toolkit/components/search/SearchService.sys.mjs', 'resource://gre/modules/SearchService.sys.mjs']) {
      try { return ChromeUtils.importESModule(url).SearchService; } catch { /* nächster Pfad */ }
    }
    return null;
  }

  // Suchmaschine: die in Prism installierten (nur in Prism selbst, nicht in der Entwickler-Vorschau)
  let enginesLoaded = false;
  async function loadEngines() {
    if (enginesLoaded) return;
    enginesLoaded = true;
    const sel = $('opt-engine');
    const search = searchService();
    if (!search || !search.getVisibleEngines) { $('engine-row').hidden = true; return; }
    try {
      await search.init();
      const engines = await search.getVisibleEngines();
      sel.replaceChildren(...engines.map((e) => { const o = el('option'); o.value = o.textContent = e.name; return o; }));
      sel.value = (await search.getDefault()).name;
      sel.disabled = false;
      sel.addEventListener('change', async () => {
        const reason = search.CHANGE_REASON ? search.CHANGE_REASON.USER : 0;
        await search.setDefault(search.getEngineByName(sel.value), reason);
        theme.update({ home: { search: { placeholder: tr('Search with {0}', sel.value) } } });
      });
    } catch { $('engine-row').hidden = true; }
  }

  // Kacheln: Name + Adresse, entfernen, hinzufügen (Bilder später in den Einstellungen)
  const tilesEl = $('tiles');
  function drawTiles(t) {
    const items = t.home.shortcuts.map((x) => ({ ...x }));
    const commit = () => theme.update({ home: { shortcuts: items.filter((x) => x.url.trim()) } });
    tilesEl.replaceChildren(...items.map((sc, i) => {
      const rowEl = el('div', 'tile-row');
      const nameIn = el('input', 'field');
      nameIn.type = 'text'; nameIn.maxLength = 40; nameIn.placeholder = tr('Name'); nameIn.value = sc.name; nameIn.setAttribute('aria-label', tr('Name'));
      const urlIn = el('input', 'field');
      urlIn.type = 'url'; urlIn.placeholder = 'https://…'; urlIn.value = sc.url; urlIn.setAttribute('aria-label', tr('Address'));
      nameIn.addEventListener('change', () => { sc.name = nameIn.value.trim(); commit(); });
      urlIn.addEventListener('change', () => {
        let u = urlIn.value.trim();
        if (u && !/^[a-z][a-z0-9+.-]*:/i.test(u)) u = `https://${u}`;
        sc.url = urlIn.value = u;
        if (!sc.name) { try { sc.name = nameIn.value = new URL(u).hostname.replace(/^www\./, ''); } catch { /* ungültig */ } }
        commit();
      });
      const del = el('button', 'btn btn--quiet tile-row__del');
      del.type = 'button'; del.textContent = '×'; del.title = tr('Remove'); del.setAttribute('aria-label', tr('Remove'));
      del.addEventListener('click', () => { items.splice(i, 1); commit(); drawTiles(theme.get()); });
      rowEl.append(nameIn, urlIn, del);
      return rowEl;
    }));
  }
  $('tile-add').addEventListener('click', () => {
    const t = theme.get();
    drawTiles({ home: { shortcuts: [...t.home.shortcuts, { name: '', url: '', icon: '' }] } });
    const inputs = tilesEl.querySelectorAll('.tile-row:last-child input');
    if (inputs[1]) inputs[1].focus();
  });

  // Lesezeichen: importieren, Ordner als Kacheln, Leiste
  const bm = window.Prism.bookmarks;
  const bmHome = $('bm-home');
  const bmStatus = $('bm-status');
  /** Ohne eigene Auswahl: der Inhalt der Lesezeichen-Symbolleiste */
  async function defaultSelection() {
    try {
      const bar = (await bm.tree()).find((n) => n.guid === 'toolbar_____');
      return bar ? bar.children.slice(0, 12).map((n) => n.guid) : [];
    } catch {
      return [];
    }
  }
  function fillBookmarks(t) {
    if (!bm) { for (const id of ['bm-browser', 'bm-html', 'bm-home', 'bm-bar']) $(id).disabled = true; return; }
    $('bm-bar').value = bm.bar.get();
    bmHome.checked = t.home.bookmarks.show && t.home.bookmarks.items.length > 0;
  }
  if (bm) {
    $('bm-browser').addEventListener('click', () => {
      bm.importFromBrowser();
      bmStatus.textContent = tr('After importing, switch on “Show bookmarks on the new tab”.');
    });
    $('bm-html').addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.html,.htm';
      input.addEventListener('change', async () => {
        const file = input.files[0];
        if (!file) return;
        try {
          const n = await bm.importHtml(file);
          bmStatus.textContent = tr('{0} bookmarks imported', n || 0);
          fillBookmarks(theme.get());
        } catch (err) {
          bmStatus.textContent = tr('That didn’t work: {0}', err.message || err);
        }
      }, { once: true });
      input.click();
    });
    bmHome.addEventListener('change', async () => {
      const on = bmHome.checked;
      const cur = theme.get().home.bookmarks;
      let items = cur.items;
      if (on && !items.length) {
        items = await defaultSelection();
        if (!items.length) bmStatus.textContent = tr('No bookmarks yet. Import some first.');
      }
      theme.update({ home: { bookmarks: { show: on, items } } });
    });
    $('bm-bar').addEventListener('change', (e) => bm.bar.set(e.target.value));
    // Nach dem Import-Assistenten (eigenes Fenster) neu einlesen
    window.addEventListener('focus', () => { if (steps[current].dataset.step === 'bookmarks') fillBookmarks(theme.get()); });
  }

  const FILL = {
    start: (t) => startFields.forEach((f) => f(t)),
    search: (t) => { searchField(t); loadEngines(); },
    shortcuts: (t) => drawTiles(t),
    bookmarks: (t) => fillBookmarks(t),
  };

  /* 2. Standardbrowser */
  const setBtn = $('set-default');
  const status = $('default-status');
  function markDone() {
    setBtn.disabled = true;
    setBtn.textContent = tr('Done');
    status.textContent = tr('Prism is your default browser.');
    status.classList.add('is-ok');
  }
  if (!defaultBrowser) setBtn.disabled = true;
  else if (defaultBrowser.isDefault()) markDone();
  setBtn.addEventListener('click', async () => {
    setBtn.disabled = true;
    const result = await defaultBrowser.set().catch(() => 'settings');
    if (result === 'done') { markDone(); return; }
    setBtn.disabled = false;
    status.textContent = tr('Windows Settings is open: click “Set default” at the top.');
  });
  // Zurück aus den Windows-Einstellungen → Status prüfen
  window.addEventListener('focus', () => { if (defaultBrowser && defaultBrowser.isDefault()) markDone(); });

  /* 3. Passwörter */
  $('proton').addEventListener('click', () => S.wm.getMostRecentWindow('navigator:browser')?.openTrustedLinkIn(PROTON_PASS, 'tab'));

  // Ändert sich das Theme (z. B. in einem anderen Fenster), zeigen die Felder den neuen Stand
  const unsubFill = theme.subscribe((t) => {
    const fill = FILL[steps[current].dataset.step];
    if (fill && !['shortcuts', 'bookmarks'].includes(steps[current].dataset.step) && !steps[current].contains(document.activeElement)) fill(t);
  });
  window.addEventListener('unload', unsubFill, { once: true });

  show(0);

  /* Intro „Welcome to Prism“ → Schritte */
  const intro = $('intro');
  const setup = $('setup');
  const motion = window.Prism.motion;
  const gsap = motion && !motion.calm() ? window.gsap : null;
  const figure = motion ? motion.figure($('figure'), { label: tr('A glass prism that splits one ray of light into five. Move the mouse to turn it.') }) : null;
  $('start').focus();

  // Auftritt: Figur, Titel, Satz, Knopf, kurz nacheinander
  if (gsap) {
    gsap.timeline({ defaults: { ease: motion.EASE, duration: 0.6 } })
      .from('#figure', { opacity: 0, y: 12, duration: 0.9 })
      .from('#intro-title', { opacity: 0, y: 10 }, '-=0.6')
      .from('#intro-lead', { opacity: 0, y: 8 }, '-=0.45')
      .from('#start', { opacity: 0, y: 6, clearProps: 'transform,opacity' }, '-=0.4');
  }

  $('start').addEventListener('click', () => {
    const go = () => {
      intro.hidden = true;
      if (figure) figure.destroy(); // die Figur rechnet danach nicht mehr
      setup.hidden = false;
      if (gsap) gsap.from(setup, { opacity: 0, y: 8, duration: 0.36, ease: motion.EASE, clearProps: 'transform,opacity' });
      $('next').focus();
    };
    if (!gsap) { go(); return; }
    gsap.to(intro, { opacity: 0, scale: 0.98, duration: 0.26, ease: 'power2.in', onComplete: go });
  });
})();
