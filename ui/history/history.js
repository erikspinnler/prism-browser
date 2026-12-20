/**
 * Prism — Chronik.
 *
 * Zeigt die besuchten Seiten. Ob die Chronik beim Beenden gelöscht wird, bestimmt der
 * Datenschutz-Modus (ui/shared/privacy.js). Privilegierte Seite: Titel und Adressen nur über
 * textContent/Attribute einsetzen, nie über innerHTML.
 */
(function () {
  'use strict';
  const tr = (s, ...a) => (window.Prism && window.Prism.tr ? window.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js

  const { theme, assets } = window.Prism;
  const root = document.documentElement;
  const listEl = document.getElementById('list');
  const searchInput = document.getElementById('search');
  const MAX = 1000;

  let PlacesUtils = null;
  try {
    ({ PlacesUtils } = ChromeUtils.importESModule('resource://gre/modules/PlacesUtils.sys.mjs'));
  } catch (e) {
    /* Vorschau ausserhalb von Prism: keine Chronik verfügbar */
  }
  let FormHistory = null; // gespeicherte Suchbegriffe („Letzte Suchanfragen“ in der Adressleiste)
  let SearchService = null; // ab Firefox 153 ein Modul, nicht mehr Services.search
  try {
    ({ FormHistory } = ChromeUtils.importESModule('resource://gre/modules/FormHistory.sys.mjs'));
    ({ SearchService } = ChromeUtils.importESModule('moz-src:///toolkit/components/search/SearchService.sys.mjs'));
  } catch (e) {
    try { SearchService = Services.search; } catch (e2) { /* Vorschau */ }
  }

  /** Dieselbe Seite in allen Schreibweisen: http/https, mit/ohne www., mit/ohne / am Ende.
      So verschwinden auch versteckte Weiterleitungen (z. B. eingetipptes http://fortnite.gg). */
  function variants(url) {
    const out = new Set([url]);
    try {
      const u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return [...out];
      const hosts = [u.host, u.host.startsWith('www.') ? u.host.slice(4) : 'www.' + u.host];
      const rest = u.search + u.hash;
      const paths = [u.pathname + rest, u.pathname.endsWith('/') ? u.pathname.slice(0, -1) + rest : u.pathname + '/' + rest];
      for (const proto of ['http:', 'https:']) for (const host of hosts) for (const path of paths) out.add(`${proto}//${host}${path}`);
    } catch (e) { /* keine gültige Adresse */ }
    return [...out];
  }

  /** Versteckte Einträge derselben Website. Firefox speichert Weiterleitungs-Quellen (z. B. epicgames.com →
      store.epicgames.com) als „hidden“: Die Chronik zeigt sie nie, die Adressleiste schlägt sie aber vor
      (ohne Titel, mit Weltkugel). Wer die Seite löscht, soll sie auch dort los sein. */
  async function hiddenSameSite(url) {
    try {
      const host = new URL(url).hostname;
      if (!host) return [];
      let base = host;
      try { base = Services.eTLD.getBaseDomainFromHost(host); } catch (e) { /* IP oder localhost */ }
      const rev = base.split('').reverse().join('') + '.'; // rev_host-Form, z. B. „moc.semagcipe.“
      const db = await PlacesUtils.promiseDBConnection();
      const rows = await db.execute(
        'SELECT url FROM moz_places WHERE hidden = 1 AND substr(rev_host, 1, length(:rev)) = :rev', { rev });
      // Dazu verwaiste Weiterleitungen anderer Websites: versteckt, Ziel schon gelöscht, aber noch in der
      // Adressleiste (frecency ≠ 0). Räumt auch Reste von früher gelöschten Seiten auf.
      const orphans = await db.execute(`SELECT h.url FROM moz_places h WHERE h.hidden = 1 AND h.frecency <> 0
        AND h.foreign_count = 0
        AND NOT EXISTS (SELECT 1 FROM moz_historyvisits s JOIN moz_historyvisits t ON t.from_visit = s.id WHERE s.place_id = h.id)`);
      return [...rows, ...orphans].map((r) => r.getResultByName('url')).filter((u) => /^https?:/.test(u));
    } catch (e) {
      return [];
    }
  }

  /** Eine Seite ganz vergessen: alle Schreibweisen, versteckte Weiterleitungen derselben Website und,
      bei einer Suchergebnisseite, auch den Suchbegriff */
  async function forget(url) {
    const all = [...new Set([...variants(url), ...(await hiddenSameSite(url))])];
    try { await PlacesUtils.history.remove(all); } catch (e) { await PlacesUtils.history.remove(url); }
    try {
      if (SearchService && SearchService.init) await SearchService.init();
      const found = SearchService && SearchService.parseSubmissionURL(url);
      if (found && found.engine && found.terms && FormHistory) {
        // ohne source: sonst löscht Firefox nur die Verbindung zur Suchmaschine, nicht den Begriff
        await FormHistory.update({ op: 'remove', fieldname: 'searchbar-history', value: found.terms });
      }
    } catch (e) { /* keine Suchseite */ }
  }

  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null) continue;
      if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key === 'class') el.className = value;
      else el.setAttribute(key, value);
    }
    el.append(...children.flat().filter((c) => c !== null && c !== undefined));
    return el;
  }

  let toastTimer;
  function toast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2400);
  }

  /** Letzte Besuche, neueste zuerst (jede Adresse einmal) */
  function query() {
    if (!PlacesUtils) return [];
    const hs = PlacesUtils.history;
    const options = hs.getNewQueryOptions();
    options.sortingMode = options.SORT_BY_DATE_DESCENDING;
    options.resultType = options.RESULTS_AS_URI;
    options.maxResults = MAX;
    const result = hs.executeQuery(hs.getNewQuery(), options).root;
    result.containerOpen = true;
    const out = [];
    for (let i = 0; i < result.childCount; i++) {
      const node = result.getChild(i);
      if (!/^https?:/.test(node.uri)) continue;
      out.push({ url: node.uri, title: node.title || node.uri, time: new Date(node.time / 1000) });
    }
    result.containerOpen = false;
    return out;
  }

  const timeFmt = new Intl.DateTimeFormat((window.Prism && window.Prism.i18n && window.Prism.i18n.lang === 'de' ? 'de-CH' : 'en-US'), { hour: '2-digit', minute: '2-digit' });
  const dayFmt = new Intl.DateTimeFormat((window.Prism && window.Prism.i18n && window.Prism.i18n.lang === 'de' ? 'de-CH' : 'en-US'), { weekday: 'long', day: 'numeric', month: 'long' });

  function dayLabel(date) {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return tr('Today');
    if (date.toDateString() === yesterday.toDateString()) return tr('Yesterday');
    return dayFmt.format(date);
  }

  const removeIcon = () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'i');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M6 6l12 12M18 6 6 18');
    svg.append(path);
    return svg;
  };

  function row(visit) {
    let host = visit.url;
    try { host = new URL(visit.url).host; } catch (e) { /* bleibt die Adresse */ }
    const img = h('img', { class: 'visit__icon', alt: '', src: 'page-icon:' + visit.url });
    img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
    const remove = h('button', {
      class: 'icon-btn', type: 'button', title: tr('Remove from history'), 'aria-label': tr('Remove {0}', visit.title),
      onClick: async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await forget(visit.url);
        render();
      },
    }, removeIcon());
    return h('a', { class: 'visit', href: visit.url, title: visit.url },
      img,
      h('span', { class: 'visit__text' }, h('span', { class: 'visit__title' }, visit.title), h('span', { class: 'visit__url' }, host)),
      h('span', { class: 'visit__time' }, timeFmt.format(visit.time)),
      remove);
  }

  const motion = window.Prism.motion;
  let figure = null; // Prisma-Figur im leeren Zustand
  function render() {
    const needle = searchInput.value.trim().toLowerCase();
    const visits = query().filter((v) => !needle || v.title.toLowerCase().includes(needle) || v.url.toLowerCase().includes(needle));
    if (figure) { figure.destroy(); figure = null; }
    if (!visits.length) {
      if (needle || !motion) {
        listEl.replaceChildren(h('p', { class: 'empty' }, needle ? tr('Nothing found.') : tr('No pages visited yet.')));
        return;
      }
      const box = h('div', { class: 'empty-figure' });
      listEl.replaceChildren(h('div', { class: 'empty-state' }, box, h('p', { class: 'empty' }, tr('No pages visited yet.'))));
      figure = motion.figure(box);
      return;
    }
    const days = new Map();
    for (const v of visits) {
      const label = dayLabel(v.time);
      if (!days.has(label)) days.set(label, []);
      days.get(label).push(v);
    }
    listEl.replaceChildren(...[...days].map(([label, items]) => h('section', { class: 'day' },
      h('h2', { class: 'group__title' }, label),
      h('div', { class: 'panel' }, items.map(row)))));
  }

  document.getElementById('clear').addEventListener('click', async () => {
    if (!PlacesUtils) return;
    await PlacesUtils.history.clear();
    if (FormHistory) await FormHistory.update({ op: 'remove', fieldname: 'searchbar-history' }).catch(() => {});
    render();
    toast(tr('History cleared'));
  });
  searchInput.addEventListener('input', render);
  // Zurück in den Tab → neue Besuche anzeigen
  window.addEventListener('focus', render);

  async function applyPage(t) {
    theme.applyVars(root, t);
    root.style.setProperty('--wallpaper', await assets.wallpaperCss(t.home.wallpaper));
    assets.applyFonts(root, t);
  }
  // Hinweis passend zum Datenschutz-Modus
  try {
    const P = theme.services.prefs;
    const cleared = P.getBoolPref('privacy.sanitize.sanitizeOnShutdown', false) && P.getBoolPref('privacy.clearOnShutdown_v2.browsingHistoryAndDownloads', false);
    document.getElementById('lead').textContent = cleared
      ? tr('Pages from this session. History is cleared when Prism closes.')
      : tr('Visited pages, newest first. History is kept (Settings → Privacy).');
  } catch (e) { /* Vorschau */ }

  if (motion) motion.smoothScroll(document.querySelector('.content'), document.querySelector('.content'));
  applyPage(theme.get());
  const unsubscribe = theme.subscribe(applyPage);
  window.addEventListener('unload', unsubscribe, { once: true });
  render();
})();
