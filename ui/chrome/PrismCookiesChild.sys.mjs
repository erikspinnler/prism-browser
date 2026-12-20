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
        utils.loadSheetUsingURIString('data:text/css;charset=utf-8,' + encodeURIComponent(css), utils.AUTHOR_SHEET);
      }
      if (local) this.#unlockLater(win);
    } catch (e) {}
  }

  /* Manche Seiten sperren das Scrollen, solange ihr Banner offen ist. Nur wo eine Seitenregel
     einen Banner ausgeblendet hat und die Seite trotzdem gesperrt bleibt, wird Scrollen wieder erlaubt. */
  #unlockLater(win) {
    win.addEventListener('load', () => win.setTimeout(() => {
      const doc = win.document;
      for (const el of [doc.documentElement, doc.body]) {
        if (el && win.getComputedStyle(el).overflowY === 'hidden') el.style.setProperty('overflow', 'auto', 'important');
      }
    }, 1500), { once: true });
  }
}
