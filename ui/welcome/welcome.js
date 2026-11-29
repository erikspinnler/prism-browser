/**
 * Prism — Willkommen. Erscheint einmal beim ersten Start (prism.cfg, Pref prism.welcome.done).
 * Drei Schritte: Look wählen, Standardbrowser, Proton Pass. Privilegierte Seite: kein innerHTML.
 */
(function () {
  'use strict';

  const { theme, assets, defaultBrowser } = window.Prism;
  const root = document.documentElement;
  const S = theme.services;
  const HOME = '../home/index.html';
  const PROTON_PASS = 'https://addons.mozilla.org/firefox/addon/proton-pass/';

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
  const dots = [...document.querySelectorAll('.steps__dot')];
  let current = 0;
  function show(i) {
    current = Math.min(i, steps.length - 1);
    steps.forEach((s, n) => s.classList.toggle('is-active', n === current));
    dots.forEach((d, n) => d.classList.toggle('is-active', n <= current));
  }
  document.querySelectorAll('[data-next]').forEach((b) => b.addEventListener('click', () => show(current + 1)));

  /* 1. Look */
  const looks = document.getElementById('looks');
  for (const preset of theme.PRESETS) {
    const btn = document.createElement('button');
    btn.className = 'look';
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(theme.get().name === preset.name));
    const swatch = document.createElement('span');
    swatch.className = 'look__swatch';
    swatch.style.background = `radial-gradient(circle at 35% 30%, ${preset.colors.accent}, ${preset.colors.surface} 70%)`;
    const label = document.createElement('span');
    label.textContent = preset.name;
    btn.append(swatch, label);
    btn.addEventListener('click', () => {
      theme.replace(preset);
      looks.querySelectorAll('.look').forEach((l) => l.setAttribute('aria-pressed', String(l === btn)));
    });
    looks.append(btn);
  }

  /* 2. Standardbrowser */
  const setBtn = document.getElementById('set-default');
  const status = document.getElementById('default-status');
  const markDone = () => { setBtn.disabled = true; setBtn.textContent = '✓ Prism ist dein Standardbrowser'; };
  if (defaultBrowser && defaultBrowser.isDefault()) markDone();
  setBtn.addEventListener('click', async () => {
    if (!defaultBrowser) return;
    setBtn.disabled = true;
    const result = await defaultBrowser.set().catch(() => 'settings');
    if (result === 'done') { markDone(); status.textContent = ''; } else {
      setBtn.disabled = false;
      status.textContent = 'Windows hat die Einstellungen geöffnet: dort oben auf „Als Standard festlegen“ klicken.';
    }
  });

  /* 3. Proton Pass + fertig */
  const browserWindow = () => S.wm.getMostRecentWindow('navigator:browser');
  document.getElementById('proton').addEventListener('click', () => browserWindow()?.openTrustedLinkIn(PROTON_PASS, 'tab'));
  document.getElementById('finish').addEventListener('click', () => { location.href = HOME; });
})();
