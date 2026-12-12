/*
  Prism – Werbeblocker
  --------------------
  Zwei Varianten vom selben Entwickler (Raymond Hill), wählbar unter Einstellungen → Datenschutz:

    full  uBlock Origin: bestes Blocken, eigene Filter-Engine, braucht ~130 MB RAM
          (wird per policies.json installiert, deaktiviert statt entfernt)
    lite  uBlock Origin Lite: Firefox filtert selbst (declarativeNetRequest), braucht nur wenige MB.
          Wird erst beim Umschalten von addons.mozilla.org geladen (Klick = Zustimmung), beim
          Zurückschalten wieder entfernt.

  Pref prism.adblock (full | lite). prism.cfg ruft ensure() beim Start auf, damit nie beide laufen.
*/
(function (global) {
  'use strict';
  const tr = (s, ...a) => (global.Prism && global.Prism.tr ? global.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js
  // eslint-disable-next-line no-undef
  const S = global.Services || (typeof Services !== 'undefined' ? Services : null);
  // eslint-disable-next-line no-undef
  const CU = global.ChromeUtils || (typeof ChromeUtils !== 'undefined' ? ChromeUtils : null);
  if (!S || !S.prefs || !CU) return;

  const PREF = 'prism.adblock';
  const FULL_ID = 'uBlock0@raymondhill.net';
  const LITE_ID = 'uBOLiteRedux@raymondhill.net';
  const LITE_URL = 'https://addons.mozilla.org/firefox/downloads/latest/ublock-origin-lite/latest.xpi';

  const OPTIONS = {
    full: { label: tr('uBlock Origin'), hint: tr('Blocks the most, including special filters. Uses about 130 MB of memory.') },
    lite: { label: tr('uBlock Origin Lite'), hint: tr('Prism filters with its built-in engine. Blocks almost as well and uses only a few MB.') },
  };

  const AM = () => CU.importESModule('resource://gre/modules/AddonManager.sys.mjs').AddonManager;
  const current = () => (S.prefs.getStringPref(PREF, 'full') === 'lite' ? 'lite' : 'full');

  async function allowEverywhere(addon) {
    // Seitenzugriff und private Fenster gleich erlauben, sonst filtert Lite erst nach einer Rückfrage
    try {
      const { ExtensionPermissions } = CU.importESModule('resource://gre/modules/ExtensionPermissions.sys.mjs');
      // eslint-disable-next-line no-undef
      const policy = (global.WebExtensionPolicy || WebExtensionPolicy).getByID(addon.id);
      await ExtensionPermissions.add(addon.id, { permissions: ['internal:privateBrowsingAllowed'], origins: ['<all_urls>'] }, policy && policy.extension);
    } catch (e) { /* bleibt bei Firefox' Standard */ }
  }

  /** Umschalten. onStatus(text) meldet Zwischenschritte. */
  async function set(mode, onStatus = () => {}) {
    const am = AM();
    const full = await am.getAddonByID(FULL_ID);
    let lite = await am.getAddonByID(LITE_ID);
    if (mode === 'lite') {
      if (!lite) {
        onStatus(tr('Downloading uBlock Origin Lite …'));
        const install = await am.getInstallForURL(LITE_URL, { telemetryInfo: { source: 'prism' } });
        lite = await install.install();
      }
      await allowEverywhere(lite);
      if (lite.userDisabled) await lite.enable();
      if (full && !full.userDisabled) await full.disable();
    } else {
      if (full && full.userDisabled) await full.enable();
      if (lite) await lite.uninstall();
    }
    S.prefs.setStringPref(PREF, mode === 'lite' ? 'lite' : 'full');
  }

  /** Beim Start: nie beide gleichzeitig. Fehlt Lite (z. B. von Hand entfernt), zurück zu uBlock Origin. */
  async function ensure() {
    const am = AM();
    const full = await am.getAddonByID(FULL_ID);
    const lite = await am.getAddonByID(LITE_ID);
    if (current() === 'lite' && lite) {
      if (lite.userDisabled) await lite.enable();
      if (full && !full.userDisabled) await full.disable();
    } else if (current() === 'lite' || (lite && full)) {
      await set('full');
    }
  }

  global.Prism = global.Prism || {};
  global.Prism.adblock = { OPTIONS, FULL_ID, LITE_ID, current, set, ensure };
})(this);
