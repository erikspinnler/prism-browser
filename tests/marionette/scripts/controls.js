// Auswahllisten, Segmente, Regler, Farben und Textfelder in „Prism anpassen“ und „Einstellungen“:
// pro Bereich jedes Element ändern, Seite neu laden und prüfen, ob der Wert geblieben ist.
// Bei „Prism anpassen“ zusätzlich: Hat sich in der Startseite oder im Fenster sichtbar etwas geändert?
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const g = win.gBrowser;
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const res = { checked: 0, notSaved: [], noEffect: [], skipped: [], errors: [] };
  // Folgen ausserhalb des Profils, Download nötig oder Neustart
  const SKIP = /uBlock|Ad block|Language of Prism|Interface language/i;

  const homeTab = g.addTrustedTab('chrome://prism/content/home/index.html');
  await wait(1500);
  function look(doc, root) {
    if (!root) return '';
    const view = doc.defaultView;
    let out = '';
    for (const el of [root, ...root.querySelectorAll('*')].slice(0, 900)) {
      const s = view.getComputedStyle(el);
      if (s.display === 'none') { out += '-'; continue; }
      const b = el.getBoundingClientRect();
      out += [el.localName, Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height), s.color, s.backgroundColor, s.backgroundImage, s.backdropFilter,
        s.filter, s.opacity, s.fontFamily, s.fontSize, s.fontWeight, s.letterSpacing, s.borderRadius, s.borderColor, s.boxShadow, s.animationName, s.transitionDuration, el.childElementCount ? '' : el.textContent].join('|') + '\n';
    }
    return out;
  }
  const seen = () => look(homeTab.linkedBrowser.contentDocument, homeTab.linkedBrowser.contentDocument.documentElement)
    + look(win.document, win.document.getElementById('navigator-toolbox')) + look(win.document, win.document.getElementById('browser'));

  // Element → { key, get, change }
  function controls(doc) {
    const list = [];
    const count = {};
    const label = (el) => el.getAttribute('aria-label') || el.closest('.row')?.querySelector('.row__label span')?.textContent || '?';
    const add = (kind, el, get, change) => {
      if (el.disabled || el.closest('[hidden]') || !el.getClientRects().length) return;
      const base = `${kind} ${label(el)}`;
      count[base] = (count[base] || 0) + 1;
      list.push({ key: count[base] > 1 ? `${base} #${count[base]}` : base, get, change });
    };
    const fire = (el, ...types) => types.forEach((t) => el.dispatchEvent(new doc.defaultView.Event(t, { bubbles: true })));
    for (const el of doc.querySelectorAll('#content select, #content .segmented, #content input')) {
      if (el.localName === 'select') {
        add('select', el, () => el.value, () => { const o = [...el.options].filter((x) => !x.disabled && x.value !== el.value); if (!o.length) return null; el.value = o[0].value; fire(el, 'input', 'change'); return el.value; });
      } else if (el.classList.contains('segmented')) {
        const at = () => [...el.querySelectorAll('button')].findIndex((b) => b.getAttribute('aria-pressed') === 'true');
        add('segment', el, at, () => { const n = el.querySelectorAll('button').length; const i = (at() + 1) % n; el.querySelectorAll('button')[i].click(); return i; });
      } else if (el.type === 'range') {
        add('range', el, () => el.value, () => { const v = el.value; el.value = el.max; if (el.value === v) el.value = el.min; fire(el, 'input', 'change'); return el.value; });
      } else if (el.type === 'color') {
        add('color', el, () => el.value, () => { el.value = el.value === '#ff3366' ? '#3366ff' : '#ff3366'; fire(el, 'input', 'change'); return el.value; });
      } else if (el.type === 'text' && el.maxLength > 0 && !/https?:|search/i.test(el.placeholder)) {
        add('text', el, () => el.value, () => { el.value = 'Prism Test'; fire(el, 'input', 'change'); return el.value; });
      }
    }
    return list;
  }

  for (const page of ['index.html', 'prefs.html']) {
    let tab = g.addTrustedTab(`chrome://prism/content/settings/${page}`);
    g.selectedTab = tab;
    await wait(1800);
    let doc = tab.linkedBrowser.contentDocument;
    const n = doc.querySelectorAll('#nav button').length;
    for (let s = 0; s < n; s++) {
      doc.querySelectorAll('#nav button')[s].click();
      await wait(500);
      const id = doc.location.hash.slice(1);
      const keys = controls(doc).map((c) => c.key);
      for (const key of keys) {
        if (SKIP.test(key)) { res.skipped.push(`${id}: ${key}`); continue; }
        const c = controls(doc).find((x) => x.key === key);
        if (!c) { res.skipped.push(`${id}: ${key} (nicht mehr sichtbar)`); continue; }
        const before = page === 'index.html' ? seen() : '';
        const want = c.change();
        if (want === null) { res.skipped.push(`${id}: ${key} (nur eine Wahl)`); continue; }
        await wait(page === 'index.html' ? 450 : 250);
        if (page === 'index.html' && seen() === before) res.noEffect.push(`${id}: ${key} → ${want}`);
        res.checked++;
        // Neu aufbauen lassen (anderer Bereich und zurück) und Wert frisch aus dem Speicher lesen
        doc.querySelectorAll('#nav button')[s ? 0 : 1].click(); await wait(60);
        doc.querySelectorAll('#nav button')[s].click(); await wait(180);
        const now = controls(doc).find((x) => x.key === key);
        if (!now) res.skipped.push(`${id}: ${key} (danach ausgeblendet)`);
        else if (String(now.get()) !== String(want)) res.notSaved.push(`${id}: ${key}: wollte ${want}, ist ${now.get()}`);
      }
    }
    g.removeTab(tab);
  }
  res.errors = Services.console.getMessageArray().map((m) => m.message || String(m))
    .filter((x) => /chrome:\/\/prism/.test(x) && /Error|undefined|not defined/.test(x)).slice(-10);
  cb(res);
})().catch((e) => cb('ERR ' + e + ' ' + e.stack));
