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
    bookmarks: $('bookmarks'),
    popup: $('folder-popup'),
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
  const ORDER = [['clock', els.clockGroup], ['greeting', els.greeting], ['search', els.search], ['tiles', els.shortcuts], ['bookmarks', els.bookmarks]];

  /** Hängt jedes Element in seine Stelle (Reihenfolge innerhalb einer Stelle: Uhr, Gruss, Suche, Kacheln) */
  function arrange(t) {
    const p = theme.placement(t);
    for (const [key, node] of ORDER) slots[p[key]].append(node);
    for (const id of theme.SLOTS) {
      const shown = [...slots[id].children].filter((n) => !n.hidden);
      slots[id].classList.toggle('is-empty', shown.length === 0);
      slots[id].classList.toggle('is-row', p.style === 'dock' && shown.length === 2 && shown[0] === els.shortcuts && shown[1] === els.bookmarks);
    }
    root.dataset.tilesStyle = p.style;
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
  function setGlass(el, on, style) {
    if (on && glassText.isMounted(el)) glassText.setStyle(el, style);
    if (on && !glassText.isMounted(el)) glassText.mount(el, el.textContent, style);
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

  /** Eine Kachel (Link). item = { name, url, icon } */
  function makeTile(item, tiles) {
    const url = safeUrl(item.url);
    if (!url) return null;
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
    return tile;
  }

  function renderShortcuts(list, tiles) {
    const nodes = list.map((item) => makeTile(item, tiles)).filter(Boolean);
    els.shortcuts.replaceChildren(...nodes);
    els.shortcuts.hidden = !tiles.show || nodes.length === 0;
  }

  /* ---------- Lesezeichen (aufgelöst von prism.cfg in prism.home.bookmarks) ---------- */

  const BM_PREF = 'prism.home.bookmarks';
  const ROOT_NAMES = { toolbar_____: 'Bookmarks toolbar', menu________: 'Bookmarks menu', unfiled_____: 'Other bookmarks', mobile______: 'Mobile bookmarks' };
  const folderName = (n) => n.t || tr(ROOT_NAMES[n.g] || 'Folder');
  const SVG = 'http://www.w3.org/2000/svg';

  function svgIcon(d) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.append(path);
    return svg;
  }
  const FOLDER_PATH = 'M3 7.5A1.5 1.5 0 0 1 4.5 6h4.4l2 2h8.6A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z';

  function readBookmarks() {
    try {
      const list = JSON.parse(theme.services.prefs.getStringPref(BM_PREF, '') || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function makeFolderTile(node, tiles) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = (tiles.glass ? 'tile glass' : 'tile is-bare') + ' tile--folder';
    tile.title = folderName(node);
    tile.setAttribute('aria-haspopup', 'dialog');
    tile.setAttribute('aria-expanded', 'false');
    const icon = document.createElement('span');
    icon.className = 'tile__icon tile__icon--folder';
    icon.append(svgIcon(FOLDER_PATH));
    const label = document.createElement('span');
    label.className = 'tile__name';
    label.textContent = folderName(node);
    tile.append(icon, label);
    tile.addEventListener('click', () => openFolder(node, tile));
    return tile;
  }

  function renderBookmarks(t) {
    const b = t.home.bookmarks;
    const nodes = b.show ? readBookmarks().map((n) => (Array.isArray(n.c) ? makeFolderTile(n, t.home.tiles) : makeTile({ name: n.t, url: n.u }, t.home.tiles))).filter(Boolean) : [];
    els.bookmarks.replaceChildren(...nodes);
    els.bookmarks.hidden = nodes.length === 0;
  }

  /* Ordner-Popup: Glasfenster an der Kachel, Unterordner öffnen sich darin (mit Zurück) */
  let popupOwner = null;
  const popupStack = [];

  function closeFolder(restoreFocus = true) {
    if (!popupOwner) return;
    const owner = popupOwner;
    popupOwner = null;
    popupStack.length = 0;
    owner.setAttribute('aria-expanded', 'false');
    els.popup.hidden = true;
    els.popup.replaceChildren();
    if (restoreFocus) owner.focus();
  }

  function openFolder(node, owner) {
    if (popupOwner === owner) { closeFolder(); return; }
    closeFolder(false);
    popupOwner = owner;
    owner.setAttribute('aria-expanded', 'true');
    popupStack.length = 0;
    popupStack.push(node);
    drawFolder();
    els.popup.hidden = false;
    placePopup(owner);
    els.popup.classList.remove('is-in');
    void els.popup.offsetWidth; // Animation neu starten
    els.popup.classList.add('is-in');
    const first = els.popup.querySelector('a, button');
    if (first) first.focus();
  }

  function placePopup(owner) {
    const r = owner.getBoundingClientRect();
    const p = els.popup;
    const w = p.offsetWidth;
    const h = p.offsetHeight;
    const gap = 10;
    let left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12);
    let top = r.bottom + gap;
    if (top + h > innerHeight - 12) top = Math.max(12, r.top - gap - h); // unten kein Platz → darüber
    p.style.left = `${left}px`;
    p.style.top = `${top}px`;
    p.style.transformOrigin = `${r.left + r.width / 2 - left}px ${top > r.top ? 0 : h}px`;
  }

  function drawFolder() {
    const node = popupStack[popupStack.length - 1];
    const head = document.createElement('div');
    head.className = 'folder-popup__head';
    if (popupStack.length > 1) {
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'folder-popup__back';
      back.setAttribute('aria-label', tr('Back'));
      back.append(svgIcon('M15 6l-6 6 6 6'));
      back.addEventListener('click', () => { popupStack.pop(); drawFolder(); els.popup.querySelector('a, button')?.focus(); });
      head.append(back);
    }
    const title = document.createElement('h2');
    title.className = 'folder-popup__title';
    title.id = 'folder-popup-title';
    title.textContent = folderName(node);
    head.append(title);

    const list = document.createElement('ul');
    list.className = 'folder-popup__list';
    for (const c of node.c || []) {
      const li = document.createElement('li');
      if (Array.isArray(c.c)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'folder-popup__item';
        const ic = document.createElement('span');
        ic.className = 'folder-popup__icon';
        ic.append(svgIcon(FOLDER_PATH));
        const name = document.createElement('span');
        name.className = 'folder-popup__name';
        name.textContent = folderName(c);
        const count = document.createElement('span');
        count.className = 'folder-popup__meta';
        count.textContent = String(c.c.length);
        b.append(ic, name, count);
        b.addEventListener('click', () => { popupStack.push(c); drawFolder(); els.popup.querySelector('a, button')?.focus(); });
        li.append(b);
      } else {
        const url = safeUrl(c.u);
        if (!url) continue;
        const a = document.createElement('a');
        a.className = 'folder-popup__item';
        a.href = url.href;
        const ic = document.createElement('span');
        ic.className = 'folder-popup__icon';
        ic.textContent = ((c.t || url.hostname)[0] || '?').toUpperCase();
        favicon(url).then((src) => {
          if (!src) return;
          const img = document.createElement('img');
          img.alt = '';
          img.src = src;
          img.onload = () => { ic.textContent = ''; ic.append(img); };
        });
        const name = document.createElement('span');
        name.className = 'folder-popup__name';
        name.textContent = c.t || url.hostname;
        const host = document.createElement('span');
        host.className = 'folder-popup__meta';
        host.textContent = url.hostname.replace(/^www\./, '');
        a.append(ic, name, host);
        li.append(a);
      }
      list.append(li);
    }
    if (!list.children.length) {
      const empty = document.createElement('p');
      empty.className = 'folder-popup__empty';
      empty.textContent = tr('This folder is empty');
      els.popup.replaceChildren(head, empty);
    } else {
      els.popup.replaceChildren(head, list);
    }
  }

  els.popup.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeFolder(); return; }
    if (e.key !== 'Tab') return;
    // Fokus bleibt im Popup
    const items = [...els.popup.querySelectorAll('a, button')];
    if (!items.length) return;
    const i = items.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
    else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
  });
  document.addEventListener('pointerdown', (e) => {
    if (popupOwner && !els.popup.contains(e.target) && !popupOwner.contains(e.target)) closeFolder(false);
  });
  window.addEventListener('resize', () => closeFolder(false));
  window.addEventListener('blur', () => closeFolder(false));

  const bmObserver = { observe: () => { closeFolder(false); renderBookmarks(current); arrange(current); } };
  theme.services.prefs.addObserver(BM_PREF, bmObserver);
  window.addEventListener('unload', () => theme.services.prefs.removeObserver(BM_PREF, bmObserver), { once: true });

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
    root.dataset.bookmarkLabels = String(h.bookmarks.labels !== false);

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
    closeFolder(false);
    renderBookmarks(t);
    arrange(t);

    // Eigene Schriften und Bilder werden asynchron geladen
    const [wallpaper] = await Promise.all([assets.wallpaperCss(h.wallpaper), assets.applyFonts(root, t)]);
    if (token !== renderToken) return; // inzwischen schon wieder geändert
    css('--wallpaper', wallpaper);

    css('--lg-tint', t.clock.glassColor ? theme.hexToRgb(t.clock.glassColor) : '255, 255, 255');
    setGlass(els.clock, t.clock.glass, t.clock.glassStyle);
    setGlass(els.greeting, t.greeting.glass, t.clock.glassStyle);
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
    const order = theme.SLOTS.flatMap((id) => [...slots[id].children]).flatMap((n) => (n === els.shortcuts || n === els.bookmarks ? [...n.children] : [n]));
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
