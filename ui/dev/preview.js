/**
 * Prism Vorschau — simuliertes Fenster, reagiert live auf das Theme.
 * Tabs: Startseite, Einstellungen oder eine Beispielseite.
 */
(function () {
  'use strict';

  const { theme, assets } = window.Prism;
  const $ = (id) => document.getElementById(id);
  const win = $('window');

  const PAGES = {
    home: { title: 'Neuer Tab', src: '../home/index.html', url: '' },
    settings: { title: 'Prism anpassen', src: '../settings/index.html', url: 'chrome://prism/content/settings' },
    sample: { title: 'Beispielseite', src: 'sample.html', url: 'beispiel.ch' },
  };

  let tabs = [
    { id: 1, page: 'home' },
    { id: 2, page: 'settings' },
    { id: 3, page: 'sample' },
  ];
  let selected = 1;
  let nextId = 4;

  /* ---------- Tabs ---------- */

  function tabEl(tab) {
    const page = PAGES[tab.page];
    const el = document.createElement('button');
    el.className = 'tab';
    el.setAttribute('role', 'tab');
    el.setAttribute('aria-selected', String(tab.id === selected));
    el.title = page.title;
    el.addEventListener('click', () => select(tab.id));

    const icon = document.createElement('img');
    icon.src = '../assets/prism-mark.svg';
    icon.alt = '';
    const title = document.createElement('span');
    title.className = 'tab__title';
    title.textContent = page.title;
    const close = document.createElement('span');
    close.className = 'tab__close';
    close.textContent = '✕';
    close.addEventListener('click', (e) => { e.stopPropagation(); closeTab(tab.id); });

    el.append(icon, title, close);
    return el;
  }

  function newTabButton() {
    const b = document.createElement('button');
    b.className = 'newtab';
    b.title = 'Neuer Tab';
    b.textContent = '+';
    b.addEventListener('click', addTab);
    return b;
  }

  function renderTabs() {
    for (const strip of [$('tabstrip-top'), $('tabstrip-side')]) {
      strip.replaceChildren(...tabs.map(tabEl), newTabButton());
    }
  }

  function select(id) {
    selected = id;
    const page = PAGES[tabs.find((t) => t.id === id).page];
    if ($('page').getAttribute('src') !== page.src) $('page').src = page.src;
    $('url').value = page.url;
    renderTabs();
  }

  function addTab() {
    const tab = { id: nextId++, page: 'home' };
    tabs.push(tab);
    select(tab.id);
  }

  function closeTab(id) {
    if (tabs.length === 1) return;
    const i = tabs.findIndex((t) => t.id === id);
    tabs.splice(i, 1);
    if (selected === id) select(tabs[Math.max(0, i - 1)].id);
    else renderTabs();
  }

  /* ---------- Theme anwenden (wie prism-ui.css im echten Browser) ---------- */

  async function apply(t) {
    theme.applyVars(win, t); // gleiche Attribute wie :root im echten Browserfenster
    theme.applyVars(document.documentElement, t);
    win.dataset.tabs = t.tabs.position;
    win.style.setProperty('--prism-wallpaper', await assets.wallpaperCss(t.home.wallpaper));
    assets.applyFonts(win, t);
  }

  /* ---------- Bedienung ---------- */

  $('toggle-sidebar').addEventListener('click', () => {
    win.dataset.sidebar = win.dataset.sidebar === 'closed' ? 'open' : 'closed';
  });

  $('open-settings').addEventListener('click', () => {
    const existing = tabs.find((t) => t.page === 'settings');
    if (existing) select(existing.id);
    else { const tab = { id: nextId++, page: 'settings' }; tabs.push(tab); select(tab.id); }
  });

  $('toggle-editor').addEventListener('click', (e) => {
    const drawer = $('drawer');
    drawer.hidden = !drawer.hidden;
    e.currentTarget.setAttribute('aria-pressed', String(!drawer.hidden));
    if (!drawer.hidden && !$('editor').getAttribute('src')) $('editor').src = '../settings/index.html';
  });

  $('add-tab').addEventListener('click', addTab);

  $('url').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.value.trim()) return;
    window.open(`https://duckduckgo.com/?q=${encodeURIComponent(e.target.value.trim())}`, '_blank', 'noopener');
  });

  apply(theme.get());
  theme.subscribe(apply);
  select(selected);
})();
