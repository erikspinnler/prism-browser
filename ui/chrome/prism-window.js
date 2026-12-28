/*
  Prism – Funktionen im Browserfenster
  ------------------------------------
  Wird von prism.cfg in jedes Browserfenster geladen (Services.scriptloader.loadSubScript).
  Läuft privilegiert im Fenster-Kontext, deshalb gilt: nie innerHTML mit fremden Daten,
  immer DOM-APIs + textContent.

  Enthält:
    1. Arbeitsbereiche     eigene Tab-Gruppen pro Bereich, umschaltbar (Knopf, Alt+1…9)
    2. Wegwerf-Tab         eigener Container, der beim Schliessen alle Daten vergisst (Strg+Alt+D)
    3. Geteilte Ansicht    zwei Tabs nebeneinander (Strg+Alt+S)
    4. Befehlspalette      Tabs, Lesezeichen, Befehle per Tastatur (Strg+K)
    5. Kompaktmodus        Leisten erst zeigen, wenn die Maus oben ist
    6. Tab-Schlafmodus     inaktive Tabs entladen (spart RAM)
    7. Tab-Gruppen, Übersetzen
    8. Notizen             Seitenleiste rechts, lokal im Profil gespeichert (Strg+Alt+N)
    9. Mausgesten          Ausführung (erkannt werden sie in PrismGesturesChild.sys.mjs)
   10. Tastenkürzel        frei belegbar (prism.keys, siehe shared/keys.js)
*/
(function prismWindow(win) {
  'use strict';
  const tr = (s, ...a) => (win.Prism && win.Prism.tr ? win.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js
  if (win.PrismWindow) return;

  const doc = win.document;
  const S = win.Services;
  const gBrowser = win.gBrowser;
  const HTML = 'http://www.w3.org/1999/xhtml';
  const XUL = 'http://www.mozilla.org/keymaster/gatekeeper/there.is.only.xul';
  const SVG = 'http://www.w3.org/2000/svg';
  // Immer direkt die Prism-Startseite: about:newtab zeigt z. B. in Containern die Firefox-Seite
  const NEW_TAB = 'chrome://prism/content/home/index.html';

  const log = (msg, err) => S.console.logStringMessage('[Prism] ' + msg + (err ? ': ' + err : ''));
  const systemPrincipal = () => S.scriptSecurityManager.getSystemPrincipal();

  function el(tag, props = {}, ...children) {
    const node = doc.createElementNS(HTML, tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    }
    for (const c of children) if (c) node.append(c);
    return node;
  }

  /* Kleine Symbole (Stroke-Icons, 24er-Raster) */
  const ICON_PATHS = {
    tab: ['M3 7h18v13H3z', 'M3 7l2-3h6l2 3'],
    bookmark: ['M6 3h12v18l-6-4-6 4z'],
    command: ['M5 12h14', 'M12 5l7 7-7 7'],
    workspace: ['M3 4h7v7H3z', 'M14 4h7v7h-7z', 'M3 15h7v5H3z', 'M14 15h7v5h-7z'],
    container: ['M4 7h16v13H4z', 'M8 7V4h8v3'],
    trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
    search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4-4'],
    globe: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18', 'M12 3c3 3 3 15 0 18', 'M12 3c-3 3-3 15 0 18'],
    split: ['M3 5h18v14H3z', 'M12 5v14'],
    puzzle: ['M8 4h4v2a2 2 0 1 0 4 0V4h4v6h-2a2 2 0 1 0 0 4h2v6h-6v-2a2 2 0 1 0-4 0v2H4v-6h2a2 2 0 1 0 0-4H4V4z'],
    settings: ['M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M19 12l2-1-1-3-2 .3-1.4-1.4L17 5l-3-1-1 2h-2L10 4 7 5l.4 2L6 8.4 4 8 3 11l2 1v0l-2 1 1 3 2-.3 1.4 1.4L7 19l3 1 1-2h2l1 2 3-1-.4-2 1.4-1.4 2 .4 1-3z'],
    eye: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
    plus: ['M12 5v14', 'M5 12h14'],
    window: ['M3 5h18v14H3z', 'M3 9h18'],
    mask: ['M3 10c0-3 4-4 9-4s9 1 9 4-2 6-5 6-3-2-4-2-1 2-4 2-5-3-5-6z'],
    x: ['M6 6l12 12', 'M18 6L6 18'],
    moon: ['M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z'],
    translate: ['M4 5h9', 'M8 3v2', 'M11 5c-1 4-4 7-7 8', 'M6 9c1 2 3 3 5 4', 'M13 21l4-9 4 9', 'M14.5 18h5'],
    group: ['M3 6h8v12H3z', 'M13 6h8v12h-8z', 'M3 3h18'],
    note: ['M5 3h10l4 4v14H5z', 'M15 3v4h4', 'M8 12h8', 'M8 16h6'],
    tabsSide: ['M3 4h18v16H3z', 'M9 4v16'],
    clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 7v5l3 2'],
  };
  function icon(name) {
    const svg = doc.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'pp-icon');
    for (const d of ICON_PATHS[name] || ICON_PATHS.command) {
      const p = doc.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      svg.append(p);
    }
    return svg;
  }

  function openUrl(url, where = 'tab') {
    win.openTrustedLinkIn(url, where);
  }

  async function searchUrl(query) {
    let search = S.search;
    if (!search) {
      ({ SearchService: search } = ChromeUtils.importESModule('moz-src:///toolkit/components/search/SearchService.sys.mjs'));
    }
    await search.init();
    return (await search.getDefault()).getSubmission(query).uri.spec;
  }

  function looksLikeUrl(text) {
    if (/\s/.test(text)) return false;
    return /^[a-z]+:\/\//i.test(text) || /^(localhost|[\w-]+(\.[\w-]+)+)(:\d+)?(\/.*)?$/i.test(text);
  }

  function theme() {
    return win.Prism.theme.get();
  }

  /* ======================================================================
     1. Arbeitsbereiche
     ====================================================================== */

  const WS_PREF = 'prism.workspaces';
  const WS_COLORS = ['#8b9dff', '#34d399', '#fbbf24', '#f87171', '#f472b6', '#60a5fa', '#a78bfa', '#2dd4bf'];

  const workspaces = {
    active: null,
    lastSelected: new Map(),

    list() {
      try {
        const list = JSON.parse(S.prefs.getStringPref(WS_PREF, '[]'));
        if (Array.isArray(list) && list.length) {
          return list.filter((w) => w && typeof w.id === 'string' && typeof w.name === 'string');
        }
      } catch (e) { /* kaputter Wert → Standard */ }
      return [{ id: 'main', name: tr('Default'), color: WS_COLORS[0] }];
    },
    save(list) {
      S.prefs.setStringPref(WS_PREF, JSON.stringify(list));
    },
    get(id) {
      return this.list().find((w) => w.id === id);
    },
    current() {
      return this.get(this.active) || this.list()[0];
    },
    tabWs(tab) {
      return tab.getAttribute('prism-ws') || this.list()[0].id;
    },
    setTabWs(tab, id) {
      tab.setAttribute('prism-ws', id);
      try { win.SessionStore.setCustomTabValue(tab, 'prismWs', id); } catch (e) { /* noch nicht bereit */ }
    },
    tabsOf(id) {
      return gBrowser.tabs.filter((t) => !t.pinned && !t.closing && this.tabWs(t) === id);
    },

    init() {
      let saved = '';
      try { saved = win.SessionStore.getCustomWindowValue(win, 'prismWs'); } catch (e) { /* neu */ }
      this.active = this.get(saved) ? saved : this.list()[0].id;
      for (const tab of gBrowser.tabs) {
        let id = '';
        try { id = win.SessionStore.getCustomTabValue(tab, 'prismWs'); } catch (e) { /* neu */ }
        this.setTabWs(tab, this.get(id) ? id : this.active);
      }
      gBrowser.tabContainer.addEventListener('TabOpen', (e) => {
        if (!e.target.hasAttribute('prism-ws')) this.setTabWs(e.target, this.active);
      });
      gBrowser.tabContainer.addEventListener('TabSelect', (e) => {
        const ws = this.tabWs(e.target);
        if (!e.target.pinned && ws !== this.active && this.get(ws)) this.switchTo(ws, e.target);
      });
      gBrowser.tabContainer.addEventListener('TabClose', (e) => this.onTabClose(e.target));
      S.prefs.addObserver(WS_PREF, this.prefObserver = () => this.refresh());
      win.addEventListener('unload', () => S.prefs.removeObserver(WS_PREF, this.prefObserver), { once: true });
      this.applyVisibility();
      this.updateButton();
    },

    /** Letzter Tab eines Bereichs wird geschlossen → neuer Tab im selben Bereich, statt in einen
        fremden Bereich zu springen. Ist es der letzte Tab überhaupt, macht Firefox normal weiter. */
    onTabClose(tab) {
      const ws = this.tabWs(tab);
      if (tab.pinned || ws !== this.active) return;
      const others = gBrowser.tabs.filter((t) => t !== tab && !t.closing);
      if (!others.length) return;
      if (!others.some((t) => !t.pinned && this.tabWs(t) === ws)) {
        const fresh = gBrowser.addTrustedTab(NEW_TAB);
        this.setTabWs(fresh, ws);
      }
    },

    switchTo(id, preferTab = null) {
      if (!this.get(id)) return;
      if (id === this.active && !preferTab) return;
      if (gBrowser.selectedTab && !gBrowser.selectedTab.pinned) this.lastSelected.set(this.active, gBrowser.selectedTab);
      this.active = id;
      try { win.SessionStore.setCustomWindowValue(win, 'prismWs', id); } catch (e) { /* egal */ }

      const tabs = this.tabsOf(id);
      let target = preferTab || this.lastSelected.get(id);
      if (!target || !tabs.includes(target)) target = tabs[tabs.length - 1];
      if (!target) {
        target = gBrowser.addTrustedTab(NEW_TAB);
        this.setTabWs(target, id);
      }
      gBrowser.showTab(target);
      if (gBrowser.selectedTab !== target) gBrowser.selectedTab = target;
      this.applyVisibility();
      this.updateButton();
    },

    applyVisibility() {
      for (const tab of gBrowser.tabs) {
        if (tab.pinned) continue;
        if (this.tabWs(tab) === this.active) gBrowser.showTab(tab);
        else if (tab !== gBrowser.selectedTab) gBrowser.hideTab(tab);
      }
    },

    create(name) {
      const list = this.list();
      const id = 'ws' + Date.now().toString(36);
      const color = WS_COLORS[list.length % WS_COLORS.length];
      list.push({ id, name: name.trim().slice(0, 40) || tr('Workspace {0}', list.length + 1), color });
      this.save(list);
      this.switchTo(id);
      return id;
    },

    rename(id, name) {
      const list = this.list();
      const ws = list.find((w) => w.id === id);
      if (!ws || !name.trim()) return;
      ws.name = name.trim().slice(0, 40);
      this.save(list);
    },

    /** Bereich löschen: seine Tabs wandern in den ersten Bereich (nichts geht verloren) */
    remove(id) {
      const list = this.list();
      if (list.length < 2) return;
      const rest = list.filter((w) => w.id !== id);
      const fallback = rest[0].id;
      for (const tab of this.tabsOf(id)) this.setTabWs(tab, fallback);
      this.save(rest);
      if (this.active === id) this.switchTo(fallback);
      else this.applyVisibility();
    },

    moveTab(tab, id) {
      if (!this.get(id) || tab.pinned) return;
      this.setTabWs(tab, id);
      if (id !== this.active) {
        // Tab wird unsichtbar → vorher einen anderen Tab im aktuellen Bereich wählen
        if (gBrowser.selectedTab === tab) {
          const next = this.tabsOf(this.active)[0] || gBrowser.addTrustedTab(NEW_TAB);
          if (!next.hasAttribute('prism-ws')) this.setTabWs(next, this.active);
          gBrowser.selectedTab = next;
        }
        gBrowser.hideTab(tab);
      }
    },

    cycle(step) {
      const list = this.list();
      const i = list.findIndex((w) => w.id === this.active);
      this.switchTo(list[(i + step + list.length) % list.length].id);
    },

    refresh() {
      if (!this.get(this.active)) this.switchTo(this.list()[0].id);
      for (const tab of gBrowser.tabs) if (!this.get(this.tabWs(tab))) this.setTabWs(tab, this.active);
      this.applyVisibility();
      this.updateButton();
    },

    updateButton() {
      const button = doc.getElementById('prism-workspace-button');
      if (!button) return;
      const ws = this.current();
      button.setAttribute('label', ws.name);
      button.setAttribute('tooltiptext', tr('Workspace: {0} (Alt+1…9 to switch)', ws.name));
      button.style.setProperty('--ws-color', ws.color || WS_COLORS[0]);
    },
  };

  /* ======================================================================
     2. Container & Wegwerf-Tab
     ====================================================================== */

  const DISPOSABLE_PREF = 'prism.disposableContainers';

  const containers = {
    service() {
      return win.ContextualIdentityService;
    },
    list() {
      try { return this.service().getPublicIdentities(); } catch (e) { return []; }
    },
    label(identity) {
      try { return this.service().getUserContextLabel(identity.userContextId); } catch (e) { return identity.name || tr('Containers'); }
    },
    openIn(userContextId, url = NEW_TAB) {
      const tab = gBrowser.addTab(url, { userContextId, triggeringPrincipal: systemPrincipal() });
      gBrowser.selectedTab = tab;
      return tab;
    },

    disposableIds() {
      try { return JSON.parse(S.prefs.getStringPref(DISPOSABLE_PREF, '[]')).filter(Number.isInteger); } catch (e) { return []; }
    },
    setDisposableIds(ids) {
      S.prefs.setStringPref(DISPOSABLE_PREF, JSON.stringify(ids));
    },
    openDisposable(url = NEW_TAB) {
      const identity = this.service().create(tr('Disposable'), 'fence', 'red');
      this.setDisposableIds([...this.disposableIds(), identity.userContextId]);
      return this.openIn(identity.userContextId, url);
    },
    /** Ist in keinem Fenster mehr ein Tab dieses Wegwerf-Containers offen → Daten + Container löschen */
    cleanup(userContextId) {
      if (!this.disposableIds().includes(userContextId)) return;
      for (const w of S.wm.getEnumerator('navigator:browser')) {
        if (w.gBrowser && w.gBrowser.tabs.some((t) => !t.closing && t.userContextId === userContextId)) return;
      }
      try {
        S.clearData.deleteDataFromOriginAttributesPattern({ userContextId });
      } catch (e) {
        log(tr('Clear disposable data'), e);
      }
      try { this.service().remove(userContextId); } catch (e) { /* schon weg */ }
      this.setDisposableIds(this.disposableIds().filter((id) => id !== userContextId));
    },
    cleanupAll() {
      for (const id of this.disposableIds()) this.cleanup(id);
    },
    init() {
      gBrowser.tabContainer.addEventListener('TabClose', (e) => {
        const id = e.target.userContextId;
        if (id && this.disposableIds().includes(id)) win.setTimeout(() => this.cleanup(id), 300);
      });
      // Reste vom letzten Mal (z. B. nach Absturz) wegräumen
      win.setTimeout(() => this.cleanupAll(), 2000);
    },
  };

  /* ======================================================================
     3. Geteilte Ansicht
     ====================================================================== */

  const split = {
    toggle() {
      const tab = gBrowser.selectedTab;
      if (tab.splitview) {
        // Trennen (wie Firefox' „Tabs trennen“). ungroupSplitView würde sie nur aus einer Tab-Gruppe holen.
        tab.splitview.unsplitTabs('menu_separate');
        return;
      }
      const free = (t) => t && !t.pinned && !t.splitview && !t.closing && !t.hidden;
      const selected = gBrowser.selectedTabs.filter(free);
      let tabs = selected.length >= 2 ? selected.slice(0, 2) : null;
      if (!tabs) {
        // Daneben: der zuletzt benutzte andere Tab, sonst eine neue Prism-Startseite
        const other = [...gBrowser.tabs].filter((t) => t !== tab && free(t))
          .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
        tabs = [tab, other || gBrowser.addTrustedTab(NEW_TAB)];
      }
      gBrowser.addTabSplitView(tabs, { insertBefore: tabs[0], trigger: 'menu_add' });
      gBrowser.selectedTab = tab;
    },
  };

  /* ======================================================================
     4. Befehlspalette
     ====================================================================== */

  const palette = {
    root: null,
    input: null,
    listEl: null,
    items: [],
    index: 0,
    mode: 'all', // all | ws | name
    nameAction: null,
    token: 0,

    build() {
      this.input = el('input', {
        class: 'pp-input', type: 'text', spellcheck: 'false',
        placeholder: tr('Tab, bookmark, command or address …'),
        'aria-label': tr('Command palette'),
        oninput: () => this.update(),
        onkeydown: (e) => this.onKey(e),
      });
      this.listEl = el('div', { class: 'pp-list', role: 'listbox' });
      const hint = el('div', { class: 'pp-hint' },
        el('span', { text: tr('↑↓ select') }), el('span', { text: tr('↵ open') }), el('span', { text: tr('Esc close') }));
      const box = el('div', { class: 'pp-box', role: 'dialog', 'aria-label': tr('Command palette') }, this.input, this.listEl, hint);
      this.root = el('div', { id: 'prism-palette', hidden: 'true' }, box);
      this.root.addEventListener('mousedown', (e) => { if (e.target === this.root) this.close(); });
      doc.documentElement.append(this.root);
    },

    isOpen() {
      return this.root && !this.root.hidden;
    },

    open(mode = 'all', { prefill = '', placeholder = '', onName = null } = {}) {
      if (!this.root) this.build();
      this.mode = mode;
      this.nameAction = onName;
      this.input.value = prefill;
      this.input.placeholder = placeholder || (mode === 'ws' ? tr('Choose a workspace or type a new name …') : tr('Tab, bookmark, command or address …'));
      this.root.hidden = false;
      this.input.focus();
      this.input.select();
      this.update();
    },

    close() {
      if (!this.root) return;
      this.root.hidden = true;
      this.nameAction = null;
      gBrowser.selectedBrowser.focus();
    },

    toggle() {
      if (this.isOpen()) this.close();
      else this.open();
    },

    onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); this.close(); return; }
      if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); this.select(this.index + 1); return; }
      if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) { e.preventDefault(); this.select(this.index - 1); return; }
      if (e.key === 'Enter') { e.preventDefault(); this.run(this.items[this.index]); }
    },

    select(i) {
      if (!this.items.length) return;
      this.index = (i + this.items.length) % this.items.length;
      [...this.listEl.children].forEach((row, n) => {
        row.toggleAttribute('selected', n === this.index);
        if (n === this.index) row.scrollIntoView({ block: 'nearest' });
      });
    },

    run(item) {
      if (!item) return;
      this.close();
      try {
        const result = item.run();
        if (result && result.catch) result.catch((e) => log(tr('Command'), e));
      } catch (e) {
        log(tr('Command'), e);
      }
    },

    score(text, query) {
      if (!query) return 1;
      const t = text.toLowerCase();
      const q = query.toLowerCase();
      if (t.startsWith(q)) return 3;
      if (t.split(/[\s\-–:/.]+/).some((w) => w.startsWith(q))) return 2;
      if (t.includes(q)) return 1;
      // Buchstaben in Reihenfolge (z. B. "gst" → "Geteilte Ansicht"? nein; "nwt" → "Neuer Wegwerf-Tab")
      let i = 0;
      for (const ch of t) if (ch === q[i]) i++;
      return i === q.length ? 0.5 : 0;
    },

    commands() {
      const t = theme();
      const cmds = [
        { title: tr('New tab'), sub: tr('Ctrl+T'), icon: 'plus', run: () => gBrowser.selectedTab = gBrowser.addTrustedTab(NEW_TAB) },
        { title: tr('New disposable tab'), sub: tr('Forgets everything when closed · {0}', keyLabel('disposable')), icon: 'trash', run: () => containers.openDisposable() },
        { title: tr('New private window'), sub: tr('Ctrl+Shift+P'), icon: 'mask', run: () => win.OpenBrowserWindow({ private: true }) },
        { title: tr('New window'), sub: tr('Ctrl+N'), icon: 'window', run: () => win.OpenBrowserWindow() },
        { title: gBrowser.selectedTab.splitview ? tr('Exit split view') : tr('Split view'), sub: tr('Two tabs side by side · {0}', keyLabel('split')), icon: 'split', run: () => split.toggle() },
        { title: tr('Switch workspace …'), sub: tr('Current: {0}', workspaces.current().name), icon: 'workspace', run: () => win.setTimeout(() => this.open('ws'), 0) },
        { title: tr('New workspace …'), icon: 'workspace', run: () => win.setTimeout(() => this.askName(tr('Name of the new workspace'), (n) => workspaces.create(n)), 0) },
        { title: tr('Rename workspace …'), sub: workspaces.current().name, icon: 'workspace', run: () => win.setTimeout(() => this.askName(tr('New name'), (n) => workspaces.rename(workspaces.active, n), workspaces.current().name), 0) },
        { title: t.features.autohide ? tr('Turn off compact mode') : tr('Turn on compact mode'), sub: tr('Show toolbars only when the mouse is at the top'), icon: 'eye', run: () => win.Prism.theme.update({ features: { autohide: !t.features.autohide } }) },
        { title: tr('Translate page'), sub: tr('Locally on this computer, without Google · {0}', keyLabel('translate')), icon: 'translate', run: () => translate.open() },
        { title: notes.isOpen() ? tr('Close notes') : tr('Open notes'), sub: tr('Sidebar on the right · {0}', keyLabel('notes')), icon: 'note', run: () => notes.toggle() },
        { title: tr('Create tab group'), sub: tr('Group the current or selected tabs · {0}', keyLabel('group')), icon: 'group', run: () => groups.create() },
        gBrowser.selectedTab.group ? { title: tr('Remove tab from group'), sub: gBrowser.selectedTab.group.label || tr('Group'), icon: 'group', run: () => groups.ungroup() } : null,
        { title: tr('Put other tabs to sleep'), sub: tr('Frees memory · {0}', keyLabel('sleep')), icon: 'moon', run: () => sleep.others() },
        { title: tr('Free up memory'), sub: tr('Puts other tabs to sleep and releases unused memory'), icon: 'moon', run: () => {
          const n = win.Prism.performance.freeMemory();
          hint(n ? tr(n > 1 ? '{0} tabs put to sleep, memory released' : '{0} tab put to sleep, memory released', n) : tr('Memory released'));
        } },
        ...Object.entries(win.Prism.performance.MODES).map(([id, m]) => ({
          title: tr('Performance mode: {0}', m.label) + (win.Prism.performance.mode() === id ? ' ✓' : ''), sub: m.lead, icon: 'command',
          run: () => { win.Prism.performance.setMode(id); hint(win.Prism.performance.needsRestart() ? tr('Performance mode: {0} · restart Prism to finish', m.label) : tr('Performance mode: {0}', m.label)); },
        })),
        { title: t.tabs.position === 'side' ? tr('Show tabs on top') : tr('Show tabs on the side'), sub: tr('Vertical tabs'), icon: 'tabsSide', run: () => win.Prism.theme.update({ tabs: { position: t.tabs.position === 'side' ? 'top' : 'side' } }) },
        { title: t.features.gestures ? tr('Turn off mouse gestures') : tr('Turn on mouse gestures'), sub: tr('Hold the right mouse button and drag'), icon: 'command', run: () => win.Prism.theme.update({ features: { gestures: !t.features.gestures } }) },
        { title: tr('Customize Prism'), sub: tr('Theme, colors, fonts, New Tab'), icon: 'settings', run: () => win.PrismWindow.openSettings() },
        { title: tr('Settings'), sub: tr('Search, privacy, websites, network, features, extensions'), icon: 'settings', run: () => win.PrismWindow.openPrefs() },
        { title: tr('Privacy mode'), sub: tr('Null, Normal or Ultra: what Prism keeps and how strictly it protects'), icon: 'settings', run: () => win.PrismWindow.openPrefs('privacy') },
        { title: tr('Website permissions'), sub: tr('Camera, location, pop-ups … per site'), icon: 'settings', run: () => win.PrismWindow.openPrefs('sites') },
        { title: tr('Network'), sub: tr('DNS, proxy, certificates'), icon: 'settings', run: () => win.PrismWindow.openPrefs('network') },
        { title: tr('Install Chrome extension …'), sub: tr('Link from the Chrome Web Store'), icon: 'puzzle', run: () => win.PrismWindow.openSettings('extensions') },
        { title: tr('Manage extensions'), icon: 'puzzle', run: () => win.BrowserAddonUI.openAddonsMgr('addons://list/extension') },
        { title: tr('Manage bookmarks'), icon: 'bookmark', run: () => win.PlacesCommandHook.showPlacesOrganizer('AllBookmarks') },
        { title: tr('Downloads'), sub: tr('Ctrl+J'), icon: 'command', run: () => win.DownloadsPanel.showDownloadsHistory() },
        { title: tr('Run setup'), sub: tr('Appearance, default browser, passwords'), icon: 'settings', run: () => win.openTrustedLinkIn('chrome://prism/content/welcome/index.html', 'tab') },
        { title: tr('History'), sub: tr('Visited pages · Ctrl+H'), icon: 'clock', run: () => win.openTrustedLinkIn('chrome://prism/content/history/index.html', 'tab') },
      ];
      if (workspaces.list().length > 1) {
        cmds.push({ title: tr('Delete workspace …'), sub: tr('“{0}” – its tabs move to another workspace', workspaces.current().name), icon: 'trash', run: () => workspaces.remove(workspaces.active) });
        for (const ws of workspaces.list()) {
          if (ws.id === workspaces.active) continue;
          cmds.push({ title: tr('Move tab to: {0}', ws.name), icon: 'workspace', run: () => workspaces.moveTab(gBrowser.selectedTab, ws.id) });
        }
      }
      const store = /^https:\/\/chromewebstore\.google\.com\/detail\//.test(gBrowser.currentURI.spec);
      if (store) {
        cmds.unshift({ title: tr('Add this Chrome extension to Prism'), sub: tr('Gets converted and installed'), icon: 'puzzle', run: () => win.PrismWindow.installChromeExtension(gBrowser.currentURI.spec) });
      }
      for (const identity of containers.list()) {
        cmds.push({ title: tr('New tab in container: {0}', containers.label(identity)), sub: tr('Separate cookies and logins'), icon: 'container', run: () => containers.openIn(identity.userContextId) });
      }
      return cmds.filter(Boolean).map((c) => ({ ...c, kind: tr('Command') }));
    },

    tabs() {
      const out = [];
      for (const w of S.wm.getEnumerator('navigator:browser')) {
        for (const tab of w.gBrowser.tabs) {
          if (tab === gBrowser.selectedTab) continue;
          const ws = workspaces.get(tab.getAttribute('prism-ws'));
          out.push({
            kind: tr('Tab'), icon: 'tab', image: tab.getAttribute('image') || '',
            title: tab.label || tr('Tab'),
            sub: [ws && workspaces.list().length > 1 ? ws.name : '', tab.linkedBrowser.currentURI.spec].filter(Boolean).join(' · '),
            run: () => { w.focus(); w.gBrowser.selectedTab = tab; },
          });
        }
      }
      return out;
    },

    workspaceItems() {
      return workspaces.list().map((ws, i) => ({
        kind: tr('Workspace'), icon: 'workspace', color: ws.color,
        title: ws.name + (ws.id === workspaces.active ? `  (${tr('active')})` : ''),
        sub: tr(workspaces.tabsOf(ws.id).length === 1 ? '{0} tab' : '{0} tabs', workspaces.tabsOf(ws.id).length) + (i < 9 ? ` · Alt+${i + 1}` : ''),
        run: () => workspaces.switchTo(ws.id),
      }));
    },

    async bookmarks(query) {
      if (!query || query.length < 2) return [];
      try {
        const results = await win.PlacesUtils.bookmarks.search({ query });
        return results.filter((b) => b.url).slice(0, 6).map((b) => ({
          kind: tr('Bookmark'), icon: 'bookmark', title: b.title || b.url.href, sub: b.url.href,
          run: () => openUrl(b.url.href),
        }));
      } catch (e) {
        return [];
      }
    },

    askName(placeholder, action, prefill = '') {
      this.open('name', { placeholder, onName: action, prefill });
    },

    async update() {
      const token = ++this.token;
      const query = this.input.value.trim();
      let items = [];

      if (this.mode === 'name') {
        items = [{ kind: tr('Input'), icon: 'command', title: query ? tr('Use “{0}”', query) : tr('Type a name …'), run: () => query && this.nameAction && this.nameAction(query) }];
        // run() schliesst zuerst und löscht nameAction → Funktion vorher festhalten
        const action = this.nameAction;
        items[0].run = () => query && action && action(query);
        this.render(items);
        return;
      }

      if (this.mode === 'ws') {
        items = this.workspaceItems().filter((i) => this.score(i.title, query) > 0);
        if (query) items.push({ kind: tr('New'), icon: 'plus', title: tr('New workspace “{0}”', query), run: () => workspaces.create(query) });
        this.render(items);
        return;
      }

      const pool = [...this.commands(), ...this.workspaceItems(), ...this.tabs()];
      items = pool
        .map((item) => ({ item, s: Math.max(this.score(item.title, query), query ? this.score(item.sub || '', query) * 0.6 : 0) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .map((x) => x.item);
      if (!query) items = [...this.commands().slice(0, 7), ...this.tabs().slice(0, 6), ...this.workspaceItems()];
      items = items.slice(0, 14);

      if (query) {
        const go = looksLikeUrl(query)
          ? { kind: tr('Open'), icon: 'globe', title: query, sub: tr('Open address'), run: () => openUrl(/^[a-z]+:\/\//i.test(query) ? query : 'https://' + query) }
          : { kind: tr('Search'), icon: 'search', title: tr('Search for “{0}”', query), sub: tr('With DuckDuckGo'), run: async () => openUrl(await searchUrl(query)) };
        if (looksLikeUrl(query)) items.unshift(go); else items.push(go);
      }
      this.render(items);

      const marks = await this.bookmarks(query);
      if (token !== this.token || !marks.length) return;
      const last = items[items.length - 1];
      this.render([...items.slice(0, -1), ...marks, last].slice(0, 18));
    },

    render(items) {
      this.items = items;
      this.index = 0;
      const rows = items.map((item, n) => {
        let lead;
        if (item.image && /^(https?|data|chrome|moz-remote-image|page-icon|cached-favicon):/.test(item.image)) {
          lead = el('img', { class: 'pp-fav', src: item.image, alt: '' });
        } else {
          lead = icon(item.icon);
          if (item.color) lead.style.color = item.color;
        }
        const row = el('div', { class: 'pp-row', role: 'option' },
          lead,
          el('div', { class: 'pp-text' },
            el('div', { class: 'pp-title', text: item.title }),
            item.sub ? el('div', { class: 'pp-sub', text: item.sub }) : null),
          el('span', { class: 'pp-kind', text: item.kind || '' }));
        row.addEventListener('mousemove', () => { if (this.index !== n) this.select(n); });
        row.addEventListener('click', () => this.run(item));
        return row;
      });
      if (!rows.length) rows.push(el('div', { class: 'pp-empty', text: tr('Nothing found') }));
      this.listEl.replaceChildren(...rows);
      this.select(0);
    },
  };

  /* ======================================================================
     5. Kompaktmodus (Leisten automatisch ausblenden)
     ====================================================================== */

  const compact = {
    init() {
      const toolbox = doc.getElementById('navigator-toolbox');
      if (!toolbox) return;
      const root = doc.documentElement;
      const measure = () => root.style.setProperty('--prism-toolbox-h', `${toolbox.getBoundingClientRect().height}px`);
      new win.ResizeObserver(measure).observe(toolbox);
      measure();
      // Adressleiste aktiv (Strg+L, neuer Tab) → Leisten zeigen. Die Adressleiste liegt dann in einer
      // eigenen Ebene, deshalb reicht :focus-within im CSS allein nicht.
      const urlbar = doc.getElementById('urlbar');
      if (urlbar) {
        const sync = () => toolbox.toggleAttribute('prism-reveal-focus', urlbar.hasAttribute('focused') || urlbar.hasAttribute('open'));
        new win.MutationObserver(sync).observe(urlbar, { attributes: true, attributeFilter: ['focused', 'open'] });
        sync();
      }
      // Solange ein Menü/Panel aus den Leisten offen ist, Leisten sichtbar lassen
      let open = 0;
      doc.addEventListener('popupshown', (e) => {
        if (e.target.localName === 'tooltip') return;
        open++;
        toolbox.setAttribute('prism-reveal', 'true');
      });
      doc.addEventListener('popuphidden', (e) => {
        if (e.target.localName === 'tooltip') return;
        open = Math.max(0, open - 1);
        if (!open) toolbox.removeAttribute('prism-reveal');
      });
    },
  };

  /* ======================================================================
     6. Tab-Schlafmodus (inaktive Tabs entladen, sie laden beim Anklicken neu)
     ====================================================================== */

  const sleep = {
    canSleep(tab) {
      return tab && !tab.selected && !tab.closing && !tab.hasAttribute('pending')
        && !tab.soundPlaying && !tab.hasAttribute('sharing') && tab.linkedBrowser?.isRemoteBrowser;
    },
    put(tab) {
      try { return this.canSleep(tab) && gBrowser.discardBrowser(tab); } catch (e) { return false; }
    },
    others(quiet = false) {
      let n = 0;
      // Tabs einer geteilten Ansicht sind beide sichtbar und bleiben wach
      const visible = new Set(gBrowser.selectedTab.splitview ? gBrowser.selectedTab.splitview.tabs : [gBrowser.selectedTab]);
      for (const tab of gBrowser.tabs) if (!visible.has(tab) && this.put(tab)) n++;
      if (!quiet) hint(n ? tr(n > 1 ? '{0} tabs put to sleep' : '{0} tab put to sleep', n) : tr('No tabs to put to sleep'));
      return n;
    },
    // „Speicher sparen“: auch im Vordergrund aufräumen, wenn 3 Minuten niemand Maus oder Tastatur benutzt
    idleTrimmed: false,
    idleTrim() {
      if (!S.prefs.getBoolPref('prism.performance.memorySaver', false)) return;
      let idle = 0;
      try { idle = win.Cc['@mozilla.org/widget/useridleservice;1'].getService(win.Ci.nsIUserIdleService).idleTime; } catch (e) { return; }
      if (idle < 60000) { this.idleTrimmed = false; return; }
      if (idle < 180000 || this.idleTrimmed) return;
      this.idleTrimmed = true;
      win.Prism.performance.trimMemory().catch((e) => log(tr('Free up memory'), e));
    },
    tick() {
      this.idleTrim();
      const minutes = Number(theme().features.sleepAfter) || 0;
      if (!minutes) return;
      const limit = Date.now() - minutes * 60000;
      for (const tab of gBrowser.tabs) if (tab.lastAccessed && tab.lastAccessed < limit) this.put(tab);
    },
    // Leistungsmodus „Gaming“: ist Prism eine Weile im Hintergrund (z. B. während eines Spiels),
    // schlafen alle Tabs ausser den sichtbaren (features.backgroundSleep Minuten, 0 = aus)
    bgTimer: 0,
    onDeactivate() {
      const minutes = Number(theme().features.backgroundSleep) || 0;
      win.clearTimeout(this.bgTimer);
      if (minutes) this.bgTimer = win.setTimeout(() => this.others(true), minutes * 60000);
      this.scheduleTrim();
    },
    // Speicher an Windows zurückgeben, solange kein Prism-Fenster vorne ist (features.backgroundTrim Sekunden)
    trimTimer: 0,
    scheduleTrim(delay) {
      const f = theme().features;
      const seconds = f.backgroundTrim === undefined ? 30 : Number(f.backgroundTrim) || 0;
      win.clearTimeout(this.trimTimer);
      if (!seconds) return;
      this.trimTimer = win.setTimeout(() => {
        if (S.focus.activeWindow) return; // Prism ist wieder vorne
        win.Prism.performance.trimMemory().catch((e) => log(tr('Free up memory'), e));
        this.scheduleTrim(5 * 60000); // im Hintergrund wächst der Speicher langsam wieder
      }, delay || seconds * 1000);
    },
    init() {
      const id = win.setInterval(() => this.tick(), 60000);
      const off = () => this.onDeactivate();
      const on = () => { win.clearTimeout(this.bgTimer); win.clearTimeout(this.trimTimer); };
      win.addEventListener('deactivate', off);
      win.addEventListener('activate', on);
      win.addEventListener('unload', () => { win.clearInterval(id); win.clearTimeout(this.bgTimer); win.clearTimeout(this.trimTimer); }, { once: true });
    },
  };

  /* ======================================================================
     7. Tab-Gruppen & Übersetzen (beides eingebaute Firefox-Funktionen)
     ====================================================================== */

  const groups = {
    create() {
      const marked = gBrowser.selectedTabs.filter((t) => !t.pinned && !t.group);
      const tabs = marked.length ? marked : [gBrowser.selectedTab].filter((t) => !t.pinned);
      if (!tabs.length) { hint(tr('Pinned tabs can’t be grouped')); return null; }
      return gBrowser.addTabGroup(tabs, { insertBefore: tabs[0], isUserTriggered: true });
    },
    ungroup() {
      const tab = gBrowser.selectedTab;
      if (tab.group) gBrowser.ungroupTab(tab);
    },
  };

  const translate = {
    open() {
      if (theme().features.translate === false) {
        hint(tr('Translation is turned off (Settings → Language & Translation)'));
        return;
      }
      if (!/^https?:/.test(gBrowser.currentURI.spec)) { hint(tr('Only regular websites can be translated')); return; }
      try {
        win.FullPageTranslationsPanel.open(new win.CustomEvent('command'));
      } catch (e) {
        log(tr('Translation'), e);
      }
    },
  };

  /* ======================================================================
     8. Notizen (Seitenleiste rechts). Datei im Profil, wird nie gelöscht und nie verschickt.
     ====================================================================== */

  const notes = {
    file: PathUtils.join(PathUtils.profileDir, 'prism-notes.txt'),
    token: Math.random().toString(36).slice(2),
    panel: null,
    area: null,
    timer: 0,

    build() {
      this.area = el('textarea', { class: 'pn-area', placeholder: tr('Notes … They stay on this computer.'), 'aria-label': tr('Notes') });
      this.area.addEventListener('input', () => {
        win.clearTimeout(this.timer);
        this.timer = win.setTimeout(() => this.save(), 400);
      });
      this.area.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.toggle(false); });
      const close = el('button', { class: 'pn-close', title: tr('Close'), 'aria-label': tr('Close notes'), onclick: () => this.toggle(false) }, icon('x'));
      this.panel = el('div', { id: 'prism-notes', hidden: 'true' },
        el('div', { class: 'pn-head' }, icon('note'), el('span', { text: tr('Notes') }), close),
        this.area);
      (doc.getElementById('browser') || doc.documentElement).append(this.panel);
      // Andere Fenster haben geschrieben → neu laden (ausser man tippt hier gerade)
      const observer = (subject, topic, data) => { if (data !== this.token && this.isOpen() && doc.activeElement !== this.area) this.load(); };
      S.obs.addObserver(observer, 'prism-notes-changed');
      win.addEventListener('unload', () => S.obs.removeObserver(observer, 'prism-notes-changed'), { once: true });
    },
    async load() {
      try { this.area.value = await IOUtils.readUTF8(this.file); } catch (e) { this.area.value = ''; }
    },
    async save() {
      this.timer = 0;
      try {
        await IOUtils.writeUTF8(this.file, this.area.value, { tmpPath: this.file + '.tmp' });
        S.obs.notifyObservers(null, 'prism-notes-changed', this.token);
      } catch (e) {
        log(tr('Save notes'), e);
      }
    },
    isOpen() {
      return !!this.panel && !this.panel.hidden;
    },
    async toggle(force) {
      if (!this.panel) this.build();
      const open = typeof force === 'boolean' ? force : !this.isOpen();
      if (open) {
        await this.load();
        this.panel.hidden = false;
        this.area.focus();
      } else {
        if (this.timer) { win.clearTimeout(this.timer); await this.save(); }
        this.panel.hidden = true;
        gBrowser.selectedBrowser.focus();
      }
    },
  };

  /* ======================================================================
     9. Mausgesten: rechte Maustaste halten und ziehen
        ← zurück · → vor · ↑ neuer Tab · ↓→ Tab schliessen · ↑↓ neu laden · ←↑ geschlossenen Tab zurück
     ====================================================================== */

  const GESTURES = {
    L: [tr('← Back'), () => gBrowser.goBack()],
    R: [tr('→ Forward'), () => gBrowser.goForward()],
    U: [tr('↑ New tab'), () => { gBrowser.selectedTab = gBrowser.addTrustedTab(NEW_TAB); }],
    DR: [tr('↓→ Close tab'), () => gBrowser.removeTab(gBrowser.selectedTab, { animate: true })],
    UD: [tr('↑↓ Reload'), () => gBrowser.reload()],
    LU: [tr('←↑ Reopen closed tab'), () => win.SessionStore.undoCloseTab(win, 0)],
  };

  const gestures = {
    run(dirs) {
      if (!theme().features.gestures) return false;
      const g = GESTURES[dirs];
      if (!g) { hint(tr('Unknown gesture {0}', dirs.replace(/L/g, '←').replace(/R/g, '→').replace(/U/g, '↑').replace(/D/g, '↓'))); return false; }
      hint(g[0]);
      try { g[1](); } catch (e) { log('Mausgeste', e); }
      return true;
    },
  };

  /** Kurzer Hinweis unten in der Mitte (Geste erkannt, Tabs schlafen …) */
  let hintEl = null;
  let hintTimer = 0;
  function hint(text) {
    if (!hintEl) {
      hintEl = el('div', { id: 'prism-hint', role: 'status' });
      doc.documentElement.append(hintEl);
    }
    hintEl.textContent = text;
    hintEl.setAttribute('shown', 'true');
    win.clearTimeout(hintTimer);
    hintTimer = win.setTimeout(() => hintEl.removeAttribute('shown'), 1200);
  }

  /* ======================================================================
     10. Tastenkürzel
     ====================================================================== */

  function keyLabel(id) {
    try { return win.Prism.keys.label(win.Prism.keys.get()[id]); } catch (e) { return ''; }
  }

  const KEY_ACTIONS = {
    palette: () => { if (theme().features.palette) palette.toggle(); },
    split: () => split.toggle(),
    disposable: () => containers.openDisposable(),
    notes: () => notes.toggle(),
    translate: () => translate.open(),
    sleep: () => sleep.others(),
    group: () => groups.create(),
  };

  function addKeys() {
    const keyset = doc.getElementById('mainKeyset');
    if (!keyset) return;
    // Firefox' Strg+K (Suchleiste fokussieren) durch die Befehlspalette ersetzen
    for (const id of ['key_search', 'key_search2']) {
      const k = doc.getElementById(id);
      if (k && /^k$/i.test(k.getAttribute('key') || '')) k.setAttribute('disabled', 'true');
    }
    for (const old of keyset.querySelectorAll('key[id^="prism-key-"]')) old.remove();
    const add = (id, key, modifiers, action) => {
      const k = doc.createElementNS(XUL, 'key');
      k.id = id;
      k.setAttribute(key.length > 1 ? 'keycode' : 'key', key);
      k.setAttribute('modifiers', modifiers);
      k.addEventListener('command', (e) => { e.stopPropagation(); action(); });
      keyset.append(k);
    };
    const combos = win.Prism.keys.get();
    for (const [id, action] of Object.entries(KEY_ACTIONS)) add(`prism-key-${id}`, combos[id].key, combos[id].modifiers, action);
    for (let i = 1; i <= 9; i++) {
      // Nur Alt: Strg+Alt ist unter Windows AltGr (Schweizer Tastatur: AltGr+2 = @).
      // Auf dem Mac schreibt ⌥+Zahl Zeichen (¡, ™ …), dort deshalb Ctrl+Zahl.
      add(`prism-key-ws${i}`, String(i), S.appinfo.OS === 'Darwin' ? 'control' : 'alt', () => {
        const ws = workspaces.list()[i - 1];
        if (ws) workspaces.switchTo(ws.id);
      });
    }
    // Firefox-Tasten mit derselben Kombination abschalten, sonst gewinnen sie
    // (z. B. Strg+Alt+Z = Seitenleiste). Nach einer Änderung wieder einschalten.
    const norm = (mods) => (mods || '').split(/[,\s]+/).filter(Boolean)
      .map((m) => (m === 'accel' ? 'control' : m)).sort().join(',');
    const ours = new Set([...keyset.querySelectorAll('key[id^="prism-key-"]')]
      .map((k) => `${norm(k.getAttribute('modifiers'))}:${(k.getAttribute('key') || k.getAttribute('keycode') || '').toLowerCase()}`));
    for (const k of doc.querySelectorAll('key:not([id^="prism-key-"])')) {
      const combo = `${norm(k.getAttribute('modifiers'))}:${(k.getAttribute('key') || k.getAttribute('keycode') || '').toLowerCase()}`;
      if (ours.has(combo)) {
        if (!k.hasAttribute('disabled')) { k.setAttribute('disabled', 'true'); k.setAttribute('prism-disabled', 'true'); }
      } else if (k.hasAttribute('prism-disabled')) {
        k.removeAttribute('disabled');
        k.removeAttribute('prism-disabled');
      }
    }
    // Keysets werden gecacht: einmal neu einhängen, damit die neuen Tasten greifen
    const parent = keyset.parentNode;
    const next = keyset.nextSibling;
    keyset.remove();
    parent.insertBefore(keyset, next);
  }

  function watchKeys() {
    const observer = () => { try { addKeys(); } catch (e) { log(tr('Keyboard shortcuts'), e); } };
    S.prefs.addObserver(win.Prism.keys.PREF, observer);
    win.addEventListener('unload', () => S.prefs.removeObserver(win.Prism.keys.PREF, observer), { once: true });
  }

  /* ======================================================================
     Blockierte Seiten vergessen
     Lädt eine Seite nicht, weil sie blockiert wurde (kein HTTPS bei „HTTPS only“, Phishing-Sperre,
     Verbindung vom Virenschutz abgebrochen), merkt Prism sie nirgends: nicht in der Chronik, nicht
     bei „Tabs behalten“, nicht unter den geschlossenen Tabs. So ruft Prism sie beim nächsten Start
     nicht wieder auf. Bei „HTTPS only“ und Sperrseiten kommen auch Cookies und Website-Daten weg.
     ====================================================================== */

  const blocked = {
    // Fehler, die typischerweise eine Sperre bedeuten (Offline, DNS usw. zählen nicht)
    NET_ERRORS: new Set(['netReset', 'netInterrupt', 'nssFailure2', 'connectionFailure']),

    init() {
      const Ci = win.Ci;
      gBrowser.addTabsProgressListener({
        onLocationChange: (browser, webProgress, request, location, flags) => {
          if (!webProgress.isTopLevel) return;
          const tab = gBrowser.getTabForBrowser(browser);
          if (!tab) return;
          if (!(flags & Ci.nsIWebProgressListener.LOCATION_CHANGE_ERROR_PAGE)) {
            if (!(flags & Ci.nsIWebProgressListener.LOCATION_CHANGE_SAME_DOCUMENT)) tab.removeAttribute('prism-blocked');
            return;
          }
          // documentURI ist erst nach dem Wechsel gesetzt
          win.setTimeout(() => safe(tr('Blocked sites'), () => this.check(tab, browser, location)), 0);
        },
      });
      gBrowser.tabContainer.addEventListener('TabClose', (e) => {
        const url = e.target.getAttribute('prism-blocked');
        // SessionStore trägt den geschlossenen Tab etwas verzögert ein
        if (url) for (const ms of [0, 500, 2000]) win.setTimeout(() => safe(tr('Blocked sites'), () => this.forgetClosed(url)), ms);
      });
    },

    kind(browser) {
      const doc = browser.documentURI && browser.documentURI.spec;
      if (!doc) return null;
      if (doc.startsWith('about:httpsonlyerror') || doc.startsWith('about:blocked')) return 'all';
      if (doc.startsWith('about:certerror')) return 'page';
      const m = /^about:neterror\?e=([^&]+)/.exec(doc);
      return m && this.NET_ERRORS.has(m[1]) ? 'page' : null;
    },

    check(tab, browser, location) {
      if (!location || !/^https?$/.test(location.scheme)) return;
      const kind = this.kind(browser);
      if (!kind) return;
      const url = location.spec;
      tab.setAttribute('prism-blocked', url);
      tab.removeAttribute('prism-url');
      this.forgetHistory(url, kind === 'all' ? location.host : null);
      if (kind === 'all' && location.host) {
        const C = win.Ci.nsIClearDataService;
        S.clearData.deleteDataFromHost(location.host, true, C.CLEAR_COOKIES_AND_SITE_DATA | C.CLEAR_ALL_CACHES, () => {});
      }
    },

    forgetHistory(url, host) {
      const P = win.PlacesUtils;
      if (!P) return;
      const done = (e) => { if (e) log(tr('Blocked sites'), e); };
      // Gleich und nach dem Speichern des Besuchs (Places schreibt verzögert)
      const run = () => (host ? P.history.removeByFilter({ host }) : P.history.remove(url)).catch(done);
      run();
      win.setTimeout(run, 3000);
    },

    forgetClosed(url) {
      const SS = win.SessionStore;
      if (!SS) return;
      const list = SS.getClosedTabDataForWindow(win);
      for (let i = list.length - 1; i >= 0; i--) {
        const entries = list[i].state && list[i].state.entries;
        const last = entries && entries[entries.length - 1];
        if (last && last.url === url) SS.forgetClosedTab(win, i);
      }
    },
  };

  /* ======================================================================
     Start
     ====================================================================== */

  const safe = (name, fn) => { try { fn(); } catch (e) { log(name, e); } };
  safe(tr('Workspaces'), () => workspaces.init());
  safe(tr('Containers'), () => containers.init());
  safe(tr('Compact mode'), () => compact.init());
  safe('Tab-Schlafmodus', () => sleep.init());
  safe(tr('Blocked sites'), () => blocked.init());
  // Anpassen-Seite: „Themes verwalten“ öffnet Prism anpassen statt Firefox' Theme-Liste
  safe(tr('Customize Prism'), () => {
    // Die Anpassen-Seite entsteht erst beim ersten Öffnen → Klick auf Fensterebene abfangen
    win.addEventListener('click', (e) => {
      if (!e.target.closest?.('#customization-lwtheme-link')) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      win.PrismWindow.openSettings();
    }, true);
  });
  safe(tr('Keyboard shortcuts'), () => {
    S.scriptloader.loadSubScript('chrome://prism/content/shared/keys.js', win);
    addKeys();
    watchKeys();
    // Firefox setzt seine Tasten über die Übersetzung erst später → Konflikte danach nochmals prüfen
    doc.l10n?.ready.then(() => win.setTimeout(() => safe(tr('Keyboard shortcuts'), addKeys), 500));
  });

  // Lesezeichen-Leiste: Firefox beachtet die Einstellung erst beim nächsten Seitenwechsel → in jedem Fenster sofort umschalten
  safe(tr('Bookmarks toolbar'), () => {
    const BAR = 'browser.toolbars.bookmarks.visibility';
    // Kurz warten: Firefox liest denselben Wert über einen eigenen Beobachter
    const observer = () => win.setTimeout(() => safe(tr('Bookmarks toolbar'), () => win.updateBookmarkToolbarVisibility()), 0);
    S.prefs.addObserver(BAR, observer);
    win.addEventListener('unload', () => S.prefs.removeObserver(BAR, observer), { once: true });
  });

  // Tabs von der Seite zurück nach oben: Firefox lässt sonst links eine leere Leiste stehen
  safe(tr('Tabs'), () => {
    const SIDE = 'sidebar.verticalTabs';
    const observer = () => win.setTimeout(() => safe(tr('Tabs'), () => {
      const bar = win.SidebarController;
      if (!S.prefs.getBoolPref(SIDE, false) && !bar.isOpen) bar._state.updateVisibility(false);
    }), 300);
    S.prefs.addObserver(SIDE, observer);
    win.addEventListener('unload', () => S.prefs.removeObserver(SIDE, observer), { once: true });
  });

  win.PrismWindow = {
    workspaces, containers, split, palette, sleep, groups, translate, notes, gestures, hint,
    openSettings: () => {},
    openPrefs: () => {},
    installChromeExtension: () => {},
  };
})(this);
