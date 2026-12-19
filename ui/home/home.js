/**
 * Prism Home — rendert die Startseite aus dem Theme und aktualisiert sich live,
 * sobald im Theme-Editor etwas geändert wird.
 */
(function () {
  'use strict';
  const tr = (s, ...a) => (window.Prism && window.Prism.tr ? window.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js

  const { theme, glassText, assets } = window.Prism;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;

  const els = {
    backdrop: $('backdrop'),
    clockGroup: $('clock-group'),
    clock: $('clock'),
    date: $('date'),
    greeting: $('greeting'),
    search: $('search'),
    searchInput: $('search-input'),
    shortcuts: $('shortcuts'),
  };

  let current = theme.get();

  /* ---------- Anordnung: 9 Stellen (oben/Mitte/unten × links/Mitte/rechts) ---------- */

  const home = document.querySelector('.home');
  const slots = {};
  for (const id of theme.SLOTS) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.dataset.slot = id;
    slots[id] = slot;
  }
  home.replaceChildren(...theme.SLOTS.map((id) => slots[id]));
  const ORDER = [['clock', els.clockGroup], ['greeting', els.greeting], ['search', els.search], ['tiles', els.shortcuts]];

  /** Hängt jedes Element in seine Stelle (Reihenfolge innerhalb einer Stelle: Uhr, Gruss, Suche, Kacheln) */
  function arrange(t) {
    const p = theme.placement(t);
    for (const [key, node] of ORDER) slots[p[key]].append(node);
    for (const id of theme.SLOTS) slots[id].classList.toggle('is-empty', ![...slots[id].children].some((n) => !n.hidden));
    root.dataset.tilesStyle = p.style;
  }

  /** Kacheln aus einem Lesezeichen-Ordner (immer aktuell, höchstens 24) */
  async function folderShortcuts(guid) {
    try {
      const { PlacesUtils } = ChromeUtils.importESModule('resource://gre/modules/PlacesUtils.sys.mjs');
      const tree = await PlacesUtils.promiseBookmarksTree(guid);
      return (tree && tree.children || []).filter((c) => c.uri && /^https?:/.test(c.uri)).slice(0, 24).map((c) => ({ name: c.title || '', url: c.uri, icon: '' }));
    } catch {
      return null;
    }
  }

  /* ---------- Uhr & Begrüssung ---------- */

  const pad = (n) => String(n).padStart(2, '0');
  const dateFormat = new Intl.DateTimeFormat((window.Prism && window.Prism.i18n && window.Prism.i18n.lang === 'de' ? 'de-CH' : 'en-US'), { weekday: 'long', day: 'numeric', month: 'long' });

  function greetingFor(hour, g) {
    const text = tr(hour >= 5 && hour < 12 ? g.morning : hour >= 12 && hour < 18 ? g.afternoon : hour >= 18 && hour < 22 ? g.evening : g.night);
    const name = String(g.name || '').trim();
    return name ? `${text}, ${name}` : text;
  }

  function timeText(now, c) {
    let h = now.getHours();
    let suffix = '';
    if (!c.format24) {
      suffix = h < 12 ? ' AM' : ' PM';
      h = h % 12 || 12;
    }
    const base = `${c.format24 ? pad(h) : h}:${pad(now.getMinutes())}`;
    return (c.seconds ? `${base}:${pad(now.getSeconds())}` : base) + suffix;
  }

  /** Schaltet ein Element zwischen Liquid-Glass- und normaler Schrift um */
  function setGlass(el, on) {
    if (on && !glassText.isMounted(el)) glassText.mount(el, el.textContent);
    if (!on && glassText.isMounted(el)) glassText.unmount(el, el.textContent);
  }

  const last = { time: '', date: '', greeting: '' };

  function tick() {
    const now = new Date();
    const time = timeText(now, current.clock);
    const date = dateFormat.format(now);
    const greeting = greetingFor(now.getHours(), current.greeting);

    if (time !== last.time) { glassText.set(els.clock, time); els.clock.dateTime = now.toISOString(); }
    if (date !== last.date) els.date.textContent = date;
    if (greeting !== last.greeting) glassText.set(els.greeting, greeting);
    Object.assign(last, { time, date, greeting });

    setTimeout(tick, 1000 - now.getMilliseconds());
  }

  /* ---------- Shortcuts ---------- */

  function safeUrl(raw) {
    try {
      const url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
    } catch {
      return null;
    }
  }

  function hueFor(text) {
    let h = 0;
    for (const ch of text) h = (h * 31 + ch.codePointAt(0)) % 360;
    return h;
  }

  /** Favicon aus Prisms eigener Ablage (places), als data:-Adresse oder null. Lädt nichts aus dem Netz. */
  async function favicon(url) {
    if (typeof ChromeUtils === 'undefined') return null;
    try {
      const { PlacesUtils } = ChromeUtils.importESModule('resource://gre/modules/PlacesUtils.sys.mjs');
      const f = await PlacesUtils.favicons.getFaviconForPage(theme.services.io.newURI(url.href));
      return f && f.dataURI ? f.dataURI.spec : null;
    } catch (e) {
      return null;
    }
  }

  function renderShortcuts(list, tiles) {
    const nodes = [];
    for (const item of list) {
      const url = safeUrl(item.url);
      if (!url) continue;
      const name = String(item.name || url.hostname).trim();

      const tile = document.createElement('a');
      tile.className = tiles.glass ? 'tile glass' : 'tile is-bare';
      tile.href = url.href;
      tile.title = name === url.hostname ? name : `${name} · ${url.hostname}`;

      const icon = document.createElement('span');
      icon.className = 'tile__icon';
      icon.style.setProperty('--hue', hueFor(name));
      icon.textContent = (name[0] || '?').toUpperCase();

      // Eigenes Bild? Asynchron laden, bis dahin bleibt der Buchstabe stehen
      const imageId = assets.refId(item.icon);
      if (!imageId) {
        // Sonst das Favicon, das Prism von der Seite schon kennt (nur aus der Chronik, kein Netz)
        favicon(url).then((src) => {
          if (!src) return;
          const img = document.createElement('img');
          img.alt = '';
          img.src = src;
          img.onload = () => { icon.textContent = ''; icon.classList.add('has-favicon'); icon.append(img); };
        });
      }
      if (imageId) {
        assets.url(imageId).then((src) => {
          if (!src) return;
          const img = document.createElement('img');
          img.alt = '';
          img.src = src;
          img.onload = () => { icon.textContent = ''; icon.classList.add('has-image'); icon.append(img); };
        });
      }

      const label = document.createElement('span');
      label.className = 'tile__name';
      label.textContent = name;

      tile.append(icon, label);
      nodes.push(tile);
    }
    els.shortcuts.replaceChildren(...nodes);
    els.shortcuts.hidden = !tiles.show || nodes.length === 0;
  }

  /* ---------- Alles aus dem Theme anwenden ---------- */

  let renderToken = 0;

  async function render(t) {
    current = t;
    const token = ++renderToken;
    const css = (name, value) => root.style.setProperty(name, value);
    const h = t.home;

    theme.applyVars(root, t);
    root.dataset.align = h.align;
    root.dataset.layout = h.layout || 'center';
    root.dataset.tileShape = h.tiles.shape;
    root.dataset.tileLabels = String(h.tiles.labels);

    css('--dim', String(h.dim));
    css('--bg-blur', `${h.blur}px`);
    css('--clock-scale', String(t.clock.size / 100));
    css('--clock-weight', String(t.clock.weight));
    css('--clock-spacing', `${t.clock.spacing / 100}em`);
    css('--greeting-scale', String(t.greeting.size / 100));
    css('--greeting-weight', String(t.greeting.weight));
    t.clock.color ? css('--clock-color', t.clock.color) : root.style.removeProperty('--clock-color');
    t.greeting.color ? css('--greeting-color', t.greeting.color) : root.style.removeProperty('--greeting-color');
    css('--search-width', `${h.search.width}px`);
    css('--tile-size', `${h.tiles.size}px`);
    css('--tile-cols', String(h.tiles.columns || 6));

    els.clockGroup.hidden = !t.clock.show;
    els.date.hidden = !t.clock.date;
    els.greeting.hidden = !t.greeting.show;
    els.search.hidden = !h.search.show;
    els.search.dataset.style = h.search.style;
    els.searchInput.placeholder = h.search.placeholder || tr('Search');

    renderShortcuts(h.shortcuts, h.tiles);
    if (h.tiles.folder && typeof ChromeUtils !== 'undefined') {
      folderShortcuts(h.tiles.folder).then((list) => { if (list && token === renderToken) { renderShortcuts(list, h.tiles); arrange(t); } });
    }
    arrange(t);

    // Eigene Schriften und Bilder werden asynchron geladen
    const [wallpaper] = await Promise.all([assets.wallpaperCss(h.wallpaper), assets.applyFonts(root, t)]);
    if (token !== renderToken) return; // inzwischen schon wieder geändert
    css('--wallpaper', wallpaper);

    setGlass(els.clock, t.clock.glass);
    setGlass(els.greeting, t.greeting.glass);
    // Schrift/Grösse kann sich geändert haben → Glass-Filter neu berechnen
    requestAnimationFrame(() => glassText.refresh());

    last.time = last.greeting = ''; // Uhr sofort mit neuem Format zeichnen
    const now = new Date();
    glassText.set(els.clock, timeText(now, t.clock));
    glassText.set(els.greeting, greetingFor(now.getHours(), t.greeting));
  }

  /* ---------- Start ---------- */

  render(current).then(() => {
    // Ein Auftritt beim Öffnen: Uhr, Begrüssung, Suche und Kacheln steigen kurz nacheinander auf
    const m = window.Prism.motion;
    // Reihenfolge folgt der Leserichtung: Stelle für Stelle von oben links nach unten rechts
    const order = theme.SLOTS.flatMap((id) => [...slots[id].children]).flatMap((n) => (n === els.shortcuts ? [...n.children] : [n]));
    if (m) m.enter(order.filter((n) => !n.hidden), { stagger: 0.04, y: 6, duration: 0.42 });
  });
  tick();
  const unsubscribe = theme.subscribe(render);
  window.addEventListener('unload', unsubscribe, { once: true });

  // "/" springt ins Suchfeld (wie bei vielen Seiten üblich)
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== els.searchInput && !els.search.hidden) {
      e.preventDefault();
      els.searchInput.focus();
    }
  });

  // Suche mit der Standard-Suchmaschine aus den Einstellungen (DuckDuckGo, wenn nichts anderes gewählt ist)
  els.search.addEventListener('submit', (e) => {
    const q = els.searchInput.value.trim();
    if (!q) { e.preventDefault(); return; }
    try {
      const engine = theme.services.search && theme.services.search.defaultEngine;
      const url = engine && engine.getSubmission(q).uri.spec;
      if (url) { e.preventDefault(); location.href = url; }
    } catch { /* Formular geht an DuckDuckGo */ }
  });
})();
