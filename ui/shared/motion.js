/*
  Prism – Bewegung auf Prisms eigenen Seiten
  ------------------------------------------
  Ein Ort für alle Animationen: GSAP (ui/vendor/gsap.min.js) für Auftritte und Wechsel, Lenis
  (ui/vendor/lenis.min.js) für weiches Scrollen, Hairline für die Prisma-Figur.

  Spar-Regeln (RAM/CPU):
    - Nur Prisms Seiten laden das, nie das Browserfenster.
    - Ruhig ist ruhig: Lenis rechnet nur, solange gescrollt wird; GSAP-Tweens enden und der Ticker schläft.
    - Im Leistungsmodus „Gaming“ und bei „Bewegung reduzieren“ (Windows) gibt es keine Animationen
      und kein weiches Scrollen. Alles steht sofort an seinem Platz.
  Animiert werden nur transform und opacity.
*/
(function (global) {
  'use strict';

  const EASE = 'power3.out';           // eine Kurve für alles (entspricht --ease-out)
  const DUR = { press: 0.14, swap: 0.24, enter: 0.56 };

  function prefs() {
    try { return global.Prism.theme.services.prefs; } catch (e) { return null; }
  }

  /** Keine Bewegung: Windows-Einstellung „Animationen“ aus, oder Gaming-Modus */
  function calm() {
    if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    const p = prefs();
    try { return !!p && p.getStringPref('prism.performance.mode', '') === 'gaming'; } catch (e) { return false; }
  }

  const gsap = () => (calm() ? null : global.gsap || null);

  /** Erster Auftritt: kurz einblenden und ein paar Pixel steigen, mit kleinem Versatz */
  function enter(targets, opts = {}) {
    if (calm() || !targets || targets.length === 0) return null;
    const g = gsap();
    if (!g) {
      // Ohne GSAP (Startseite: wird bei jedem neuen Tab geladen, deshalb ohne Bibliothek)
      Array.from(targets).forEach((el, i) => el.animate(
        [{ opacity: 0, transform: `translateY(${opts.y ?? 8}px)` }, { opacity: 1, transform: 'none' }],
        { duration: (opts.duration ?? DUR.enter) * 1000, delay: ((opts.delay ?? 0) + i * (opts.stagger ?? 0.05)) * 1000, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }));
      return null;
    }
    return g.from(targets, {
      opacity: 0, y: opts.y ?? 8, duration: opts.duration ?? DUR.enter, ease: EASE,
      stagger: opts.stagger ?? 0.05, delay: opts.delay ?? 0, clearProps: 'transform,opacity',
    });
  }

  /** Bereichswechsel: neuer Inhalt blendet in 240 ms ein */
  function swap(el) {
    const g = gsap();
    if (!g || !el) return null;
    return g.fromTo(el, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: DUR.swap, ease: EASE, clearProps: 'transform,opacity' });
  }

  /** Eine Zahl weich hochzählen (z. B. Arbeitsspeicher) */
  function count(el, to, format) {
    const g = gsap();
    const from = Number(el.dataset.value || to);
    el.dataset.value = String(to);
    if (!g || from === to) { el.textContent = format(to); return; }
    const o = { v: from };
    g.to(o, { v: to, duration: 0.5, ease: EASE, onUpdate: () => { el.textContent = format(o.v); } });
  }

  /**
   * Weiches Scrollen in einem Bereich. Lenis rechnet nur, solange sich etwas bewegt: Ein Rad-, Tasten-
   * oder Touch-Ereignis startet die Schleife, sie hält an, sobald das Scrollen fertig ist.
   */
  function smoothScroll(wrapper, content) {
    if (calm() || !global.Lenis || !wrapper) return null;
    // naiveDimensions: Höhe immer frisch lesen. Sonst merkt sich Lenis die Höhe des ersten Bereichs (wrapper = content,
    // dessen Grösse ändert sich nie) und längere Bereiche lassen sich nicht zu Ende scrollen.
    // allowNestedScroll: Listen in der Seite (z. B. der Lesezeichen-Baum) scrollen selbst.
    const lenis = new global.Lenis({ wrapper, content: content || wrapper.firstElementChild || wrapper, autoRaf: false, lerp: 0.12, smoothWheel: true, anchors: true, naiveDimensions: true, allowNestedScroll: true });
    let frame = 0;
    const loop = (t) => {
      lenis.raf(t);
      frame = lenis.isScrolling ? global.requestAnimationFrame(loop) : 0;
    };
    const wake = () => { if (!frame) frame = global.requestAnimationFrame(loop); };
    for (const type of ['wheel', 'touchstart', 'keydown']) wrapper.addEventListener(type, wake, { passive: true });
    lenis.on('scroll', wake);
    global.addEventListener('unload', () => { global.cancelAnimationFrame(frame); lenis.destroy(); }, { once: true });
    return { lenis, wake, top: () => { lenis.scrollTo(0, { immediate: true }); } };
  }

  /** Die Prisma-Figur (Hairline) in ein Element setzen. Gibt { destroy } zurück. */
  function figure(el, opts = {}) {
    if (!el || !global.PrismFigure) return null;
    return global.PrismFigure.mount(el, Object.assign({ still: calm() }, opts));
  }

  global.Prism = global.Prism || {};
  global.Prism.motion = { calm, enter, swap, count, smoothScroll, figure, EASE, DUR };
})(this);
