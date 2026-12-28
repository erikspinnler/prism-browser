/*
  Prism – Cookie-Banner ausblenden am PC (läuft im Prozess der Webseite, in jedem Frame)
  Dieselben Regeln wie am Handy (EasyList Cookie List), erzeugt beim Bauen von scripts/make-cookie-rules.py --pc
  nach chrome://prism/content/cookies/:
    generic.css       allgemeine Regeln, als geteiltes Stylesheet (einmal geparst, kaum RAM pro Seite)
    guarded.mjs       allgemeine Regeln mit Ausnahme-Domains
    sites/NN.mjs      Regeln für bestimmte Domains, 32 Teile nach Hash; geladen wird nur der passende Teil
  Schalter: cookiebanners.service.mode (Einstellungen → Datenschutz, „Cookie-Banner ablehnen“).
  Liest nichts von der Seite ausser ihrer Adresse, schickt nichts weg.
*/
const BASE = 'chrome://prism/content/cookies/';
const BUCKETS = 32;

const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h % BUCKETS; };

function load(path) {
  try { return ChromeUtils.importESModule(BASE + path).default || {}; } catch (e) { return {}; } // ohne Regeln (Build ohne Netz)
}

// a.b.example.co.uk → a.b.example.co.uk, b.example.co.uk, example.co.uk … und „example.*“-Formen (wie content.js am Handy)
function names(host) {
  const labels = host.split('.');
  const out = new Set();
  for (let i = 0; i < labels.length - 1; i++) {
    const rest = labels.slice(i);
    out.add(rest.join('.'));
    if (rest.length >= 2) out.add(rest.slice(0, -1).join('.') + '.*');
    if (rest.length >= 3) out.add(rest.slice(0, -2).join('.') + '.*');
  }
  out.add('www.' + host);
  return out;
}

export class PrismCookiesChild extends JSWindowActorChild {
  handleEvent(event) {
    const doc = event.target;
    const win = doc?.defaultView;
    if (!win || doc.documentURIObject?.schemeIs?.('about')) return;
    try {
      if (Services.prefs.getIntPref('cookiebanners.service.mode', 0) === 0) return;
      const uri = doc.documentURIObject;
      if (!uri || !(uri.schemeIs('http') || uri.schemeIs('https'))) return;
      const host = uri.host.replace(/^www\./, '').replace(/\.$/, '').toLowerCase();
      if (!host) return;
      const utils = win.windowUtils;

      try { utils.loadSheetUsingURIString(BASE + 'generic.css', utils.AUTHOR_SHEET); } catch (e) { return; }

      const all = names(host);
      const hide = [];
      for (const [sel, except] of Object.entries(load('guarded.mjs'))) if (!except.some((d) => all.has(d))) hide.push(sel);
      const sheets = [BASE + 'generic.css'];
      let local = false;
      const buckets = new Map();
      for (const n of all) { const b = hash(n); if (!buckets.has(b)) buckets.set(b, []); buckets.get(b).push(n); }
      for (const [b, list] of buckets) {
        const data = load(`sites/${String(b).padStart(2, '0')}.mjs`);
        for (const n of list) if (data[n]) { hide.push(...data[n]); local = true; }
      }
      // Jede Regel einzeln: ein ungültiger Selektor soll nicht alle anderen kippen
      if (hide.length) {
        const css = hide.map((s) => `${s}{display:none!important}`).join('\n');
        sheets.push('data:text/css;charset=utf-8,' + encodeURIComponent(css));
        utils.loadSheetUsingURIString(sheets[1], utils.AUTHOR_SHEET);
      }
      if (win === win.top) this.#unlockLater(win, local, sheets);
    } catch (e) {}
  }

  /* Manche Seiten sperren das Scrollen, solange ihr Banner offen ist. Ist die Seite nach dem Laden
     gesperrt und länger als das Fenster, wird Scrollen wieder erlaubt: immer bei einer Regel für genau
     diese Seite, sonst nur, wenn wirklich ein schwebender Banner ausgeblendet wurde. */
  #unlockLater(win, local, sheets) {
    win.addEventListener('load', () => win.setTimeout(() => {
      try {
        const doc = win.document;
        const locked = [doc.documentElement, doc.body].filter((el) => el && win.getComputedStyle(el).overflowY === 'hidden');
        if (!locked.length || Math.max(doc.documentElement.scrollHeight, doc.body?.scrollHeight || 0) <= win.innerHeight) return;
        if (!local && !this.#hidBanner(win, sheets)) return;
        for (const el of locked) el.style.setProperty('overflow', 'auto', 'important');
      } catch (e) {}
    }, 1500), { once: true });
  }

  /* Regeln kurz wegnehmen und schauen, ob dadurch etwas Schwebendes erscheint. Läuft in einem Zug,
     auf dem Bildschirm ist davon nichts zu sehen. Nur auf gesperrten Seiten, also selten. */
  #hidBanner(win, sheets) {
    const utils = win.windowUtils;
    const hidden = [...win.document.querySelectorAll('body *')].filter((el) => win.getComputedStyle(el).display === 'none');
    if (!hidden.length) return false;
    const each = (fn) => { for (const s of sheets) { try { utils[fn](s, utils.AUTHOR_SHEET); } catch (e) {} } };
    each('removeSheetUsingURIString');
    try {
      return hidden.some((el) => {
        if (win.getComputedStyle(el).display === 'none') return false;
        return [el, ...el.querySelectorAll('*')].some((n) => win.getComputedStyle(n).position === 'fixed' && n.getBoundingClientRect().height > 0);
      });
    } finally { each('loadSheetUsingURIString'); }
  }
}
