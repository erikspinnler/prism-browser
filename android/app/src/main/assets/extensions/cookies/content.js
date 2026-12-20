/*
 * Prism: Cookie-Banner ausblenden.
 * generic.css (vom Manifest eingesetzt) blendet die allgemeinen Banner aus. Dieses Skript ergänzt die Regeln
 * für die aktuelle Seite: sites/NN.json enthält die Regeln aller Domains mit diesem Hash (32 Teile), so wird
 * pro Seite nur ein kleiner Teil geladen. Beides erzeugt scripts/make-cookie-rules.py aus der EasyList Cookie List.
 * Keine Hintergrundseite, keine Daten ausser der eigenen Regeln, nichts verlässt das Gerät.
 */
(() => {
  'use strict';
  const BUCKETS = 32;
  const host = location.hostname.replace(/^www\./, '').replace(/\.$/, '').toLowerCase();
  if (!host) return;

  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h % BUCKETS; };

  // a.b.example.co.uk → a.b.example.co.uk, b.example.co.uk, example.co.uk, … und dazu „example.*“-Formen
  const labels = host.split('.');
  const names = new Set();
  for (let i = 0; i < labels.length - 1; i++) {
    const rest = labels.slice(i);
    names.add(rest.join('.'));
    if (rest.length >= 2) names.add(rest.slice(0, -1).join('.') + '.*');
    if (rest.length >= 3) names.add(rest.slice(0, -2).join('.') + '.*');
  }
  names.add('www.' + host);

  const buckets = new Map();
  for (const n of names) { const b = hash(n); if (!buckets.has(b)) buckets.set(b, []); buckets.get(b).push(n); }

  const add = (css) => {
    const style = document.createElement('style');
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  };

  const fetchJson = (path, empty) => fetch(browser.runtime.getURL(path)).then((r) => r.json()).catch(() => empty);
  // Allgemeine Regeln mit Ausnahmen: gelten überall ausser auf den genannten Domains
  const guarded = fetchJson('guarded.json', {}).then((data) => {
    const out = [];
    for (const [sel, except] of Object.entries(data)) if (!except.some((d) => names.has(d))) out.push(sel);
    return { hide: out, local: false };
  });

  Promise.all([guarded, ...[...buckets].map(([b, list]) =>
    fetchJson(`sites/${String(b).padStart(2, '0')}.json`, {}).then((data) => {
      const hide = [];
      for (const n of list) if (data[n]) hide.push(...data[n]);
      return { hide, local: true };
    }))])
    .then((parts) => {
      const hide = parts.flatMap((p) => p.hide);
      // Jede Regel einzeln: ein ungültiger Selektor soll nicht alle anderen kippen
      if (hide.length) add(hide.map((s) => `${s}{display:none!important}`).join('\n'));
      if (parts.some((p) => p.local && p.hide.length)) unlockLater();
    });

  /* Manche Seiten sperren das Scrollen, solange ihr Banner offen ist. Nur dort, wo wir einen Banner
     ausgeblendet haben und die Seite trotzdem gesperrt bleibt, wird das Scrollen wieder erlaubt. */
  function unlockLater() {
    const check = () => {
      for (const el of [document.documentElement, document.body]) {
        if (el && getComputedStyle(el).overflowY === 'hidden') el.style.setProperty('overflow', 'auto', 'important');
      }
    };
    if (document.readyState === 'complete') setTimeout(check, 1500);
    else addEventListener('load', () => setTimeout(check, 1500), { once: true });
  }
})();
