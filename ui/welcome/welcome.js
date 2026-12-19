/**
 * Prism — Ersteinrichtung. Erscheint einmal beim ersten Start (prism.cfg, Pref prism.welcome.done).
 * Drei Schritte: Darstellung, Standardbrowser, Passwörter. Privilegierte Seite: kein innerHTML.
 */
(function () {
  'use strict';
  const tr = (s, ...a) => (window.Prism && window.Prism.tr ? window.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js

  const { theme, assets, defaultBrowser } = window.Prism;
  const root = document.documentElement;
  const S = theme.services;
  const HOME = '../home/index.html';
  const PROTON_PASS = 'https://addons.mozilla.org/firefox/addon/proton-pass/';
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, style) => { const n = document.createElement(tag); if (cls) n.className = cls; if (style) n.style.cssText = style; return n; };

  async function applyPage(t) {
    theme.applyVars(root, t);
    root.style.setProperty('--wallpaper', await assets.wallpaperCss(t.home.wallpaper));
    assets.applyFonts(root, t);
  }
  applyPage(theme.get());
  const unsubscribe = theme.subscribe(applyPage);
  window.addEventListener('unload', unsubscribe, { once: true });

  /* Schritte */
  const steps = [...document.querySelectorAll('.step')];
  let current = 0;
  function show(i) {
    if (i >= steps.length) { location.href = HOME; return; }
    current = Math.max(0, i);
    steps.forEach((s, n) => s.classList.toggle('is-active', n === current));
    $('count').textContent = tr('Step {0} of {1}', current + 1, steps.length);
    $('progress').style.width = `${((current + 1) / steps.length) * 100}%`;
    $('back').hidden = current === 0;
    $('skip').hidden = current === 0 || current === steps.length - 1;
    $('next').textContent = current === steps.length - 1 ? tr('Done') : tr('Next');
  }
  $('next').addEventListener('click', () => show(current + 1));
  $('skip').addEventListener('click', () => show(current + 1));
  $('back').addEventListener('click', () => show(current - 1));

  /* 1. Darstellung: Mini-Fenster je Vorlage */
  const list = $('themes');
  const active = theme.get().name;
  for (const preset of theme.PRESETS) {
    const c = preset.colors;
    const btn = el('button', 'theme');
    btn.type = 'button';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(active === preset.name));
    const preview = el('span', 'theme__preview', `background:${c.base}`);
    const bar = el('span', 'theme__bar', `background:${c.surface};color:${c.accent}`);
    bar.append(el('i'), el('i'));
    const page = el('span', 'theme__page');
    page.append(el('span', 'theme__search', `background:${c.surface};box-shadow:inset 0 0 0 1px ${c.accent}55`));
    preview.append(bar, page);
    const name = el('span', 'theme__name');
    name.textContent = preset.name;
    btn.append(preview, name);
    btn.addEventListener('click', () => {
      theme.replace(preset);
      list.querySelectorAll('.theme').forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
    });
    list.append(btn);
  }

  /* 2. Standardbrowser */
  const setBtn = $('set-default');
  const status = $('default-status');
  function markDone() {
    setBtn.disabled = true;
    setBtn.textContent = tr('Done');
    status.textContent = tr('Prism is your default browser.');
    status.classList.add('is-ok');
  }
  if (!defaultBrowser) setBtn.disabled = true;
  else if (defaultBrowser.isDefault()) markDone();
  setBtn.addEventListener('click', async () => {
    setBtn.disabled = true;
    const result = await defaultBrowser.set().catch(() => 'settings');
    if (result === 'done') { markDone(); return; }
    setBtn.disabled = false;
    status.textContent = tr('Windows Settings is open: click “Set default” at the top.');
  });
  // Zurück aus den Windows-Einstellungen → Status prüfen
  window.addEventListener('focus', () => { if (defaultBrowser && defaultBrowser.isDefault()) markDone(); });

  /* 3. Passwörter */
  $('proton').addEventListener('click', () => S.wm.getMostRecentWindow('navigator:browser')?.openTrustedLinkIn(PROTON_PASS, 'tab'));

  show(0);

  /* Intro „Welcome to Prism“ → Schritte */
  const intro = $('intro');
  const setup = $('setup');
  const motion = window.Prism.motion;
  const gsap = motion && !motion.calm() ? window.gsap : null;
  const figure = motion ? motion.figure($('figure'), { label: tr('A glass prism that splits one ray of light into five. Move the mouse to turn it.') }) : null;
  $('start').focus();

  // Auftritt: Figur, Titel, Satz, Knopf, kurz nacheinander
  if (gsap) {
    gsap.timeline({ defaults: { ease: motion.EASE, duration: 0.6 } })
      .from('#figure', { opacity: 0, y: 12, duration: 0.9 })
      .from('#intro-title', { opacity: 0, y: 10 }, '-=0.6')
      .from('#intro-lead', { opacity: 0, y: 8 }, '-=0.45')
      .from('#start', { opacity: 0, y: 6, clearProps: 'transform,opacity' }, '-=0.4');
  }

  $('start').addEventListener('click', () => {
    const go = () => {
      intro.hidden = true;
      if (figure) figure.destroy(); // die Figur rechnet danach nicht mehr
      setup.hidden = false;
      if (gsap) gsap.from(setup, { opacity: 0, y: 8, duration: 0.36, ease: motion.EASE, clearProps: 'transform,opacity' });
      $('next').focus();
    };
    if (!gsap) { go(); return; }
    gsap.to(intro, { opacity: 0, scale: 0.98, duration: 0.26, ease: 'power2.in', onComplete: go });
  });
})();
