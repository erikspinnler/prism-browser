// Bedienung mit der Maus: jeden Bereich über die Seitenleiste anklicken, mit dem Mausrad zu jedem Schalter und Segment
// scrollen und ihn mit echten (vertrauenswürdigen) Mausereignissen hin und zurück schalten.
// Meldet Elemente, die man nicht erreicht, die verdeckt sind oder nicht reagieren.
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const g = win.gBrowser;
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const res = { sections: 0, clicked: 0, failed: [], skipped: [], errors: [] };
  // Neustart, Download oder Folgen ausserhalb des Profils
  const SKIP = /Hardware acceleration|Check at startup|Ad blocker|uBlock/i;

  function press(view, el) {
    const b = el.getBoundingClientRect();
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const hit = view.document.elementFromPoint(x, y);
    if (!hit || !(el.contains(hit) || hit.contains(el) && hit.closest('button,label') === el.closest('button,label'))) return `verdeckt durch ${hit ? hit.className || hit.localName : 'nichts'}`;
    for (const t of ['mousemove', 'mousedown', 'mouseup']) view.synthesizeMouseEvent(t, x, y, { button: 0, clickCount: t === 'mousemove' ? 0 : 1 });
    return '';
  }
  // Mit dem Rad drehen, bis das Element im sichtbaren Teil liegt
  async function wheelTo(view, box, el) {
    for (let i = 0; i < 25; i++) {
      const a = box.getBoundingClientRect(), b = el.getBoundingClientRect();
      const off = b.top + b.height / 2 - (a.top + a.height / 2);
      if (b.top >= a.top + 10 && b.bottom <= a.bottom - 10) return true;
      const top = box.scrollTop;
      view.windowUtils.sendWheelEvent(a.left + a.width / 2, a.top + a.height / 2, 0, off, 0, 0, 0, 0, 0, 0);
      let last = -1;
      for (let k = 0; k < 20 && Math.abs(box.scrollTop - last) > 0.5; k++) { last = box.scrollTop; await wait(60); }
      if (box.scrollTop === top && i > 3) return false;
    }
    return false;
  }

  for (const page of ['index.html', 'prefs.html']) {
    const tab = g.addTrustedTab(`chrome://prism/content/settings/${page}`);
    g.selectedTab = tab;
    await wait(2000);
    const view = tab.linkedBrowser.contentWindow, doc = view.document, box = doc.getElementById('content');
    const nav = () => [...doc.querySelectorAll('#nav button')];
    const find = () => [...doc.querySelectorAll('#content .switch, #content .segmented')].filter((e) => e.getClientRects().length && !e.disabled);
    const name = (e) => e.getAttribute('aria-label') || e.closest('.row')?.querySelector('.row__label span')?.textContent || '?';
    const state = (e) => e.classList.contains('switch') ? e.getAttribute('aria-checked') : String([...e.querySelectorAll('button')].findIndex((b) => b.getAttribute('aria-pressed') === 'true'));
    for (let s = 0; s < nav().length; s++) {
      const title = nav()[s].textContent.trim();
      nav()[s].scrollIntoView({ block: 'nearest' });
      const bad = press(view, nav()[s]);
      await wait(350);
      if (bad || nav()[s].getAttribute('aria-current') === null && !nav()[s].matches('.active,[aria-selected="true"],[aria-current]')) res.failed.push(`${page} › ${title}: Navigation ${bad || 'nicht aktiv'}`);
      res.sections++;
      const n = find().length;
      for (let i = 0; i < n; i++) {
        let el = find()[i];
        if (!el) { res.skipped.push(`${title}: #${i} (Liste geändert)`); continue; }
        const label = name(el);
        if (SKIP.test(label)) { res.skipped.push(`${title}: ${label}`); continue; }
        const same = () => find().filter((e) => name(e) === label);
        const nth = same().indexOf(el);
        const before = state(el);
        for (const round of ['hin', 'zurück']) {
          el = same()[nth];
          if (!el) { res.failed.push(`${title}: ${label} ${round}: verschwunden`); break; }
          const sw = el.classList.contains('switch');
          const target = sw ? el : el.querySelectorAll('button')[round === 'hin' ? (Number(before) + 1) % el.querySelectorAll('button').length : Math.max(0, Number(before))];
          if (!sw && round === 'zurück' && before === '-1') break;
          const was = state(el);
          if (!await wheelTo(view, box, target)) { res.failed.push(`${title}: ${label} ${round}: nicht erreichbar`); break; }
          const why = press(view, target);
          await wait(250);
          res.clicked++;
          const now = same()[nth];
          if (why || !now || state(now) === was) { res.failed.push(`${title}: ${label} ${round}: ${why || (now ? 'reagiert nicht' : 'verschwunden')}`); break; }
        }
      }
    }
    g.removeTab(tab);
  }
  res.errors = Services.console.getMessageArray().map((m) => m.message || String(m))
    .filter((x) => /chrome:\/\/prism/.test(x) && /Error|undefined|not defined/.test(x)).slice(-10);
  cb(res);
})().catch((e) => cb('ERR ' + e + ' ' + e.stack));
