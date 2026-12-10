/*
  Prism – Chrome-Web-Store-Umwandler
  ----------------------------------
  Chrome-Erweiterung (CRX) → Firefox-Erweiterung (XPI) → in Prism installieren.

  Ablauf:
    1. Erweiterungs-ID aus dem Web-Store-Link lesen (32 Buchstaben a–p)
    2. CRX direkt von Googles Update-Server laden (nur auf Klick, nie im Hintergrund)
    3. CRX-Kopf abschneiden → übrig bleibt ein normales ZIP
    4. manifest.json anpassen:
         - Firefox braucht eine eigene ID (browser_specific_settings.gecko.id)
         - Manifest V3: "service_worker" → "scripts" (Firefox nutzt Event-Pages)
         - Chrome-only-Schlüssel entfernen, die Firefox als Fehler wertet
    5. Als XPI ins Profil (prism-extensions/) schreiben und installieren
       (Prism erlaubt unsignierte Erweiterungen, siehe prism.cfg)
    6. Seitenzugriffe aus dem Manifest gleich erlauben (Firefox fragt sonst bei MV3 nach)

  Grenzen: Erweiterungen, die Chrome-only-APIs nutzen (z. B. chrome.offscreen, sidePanel,
  tabGroups), laufen teilweise oder gar nicht. Das ist der „nicht 100 %“-Teil.
*/
(function (global) {
  'use strict';
  const tr = (s, ...a) => (global.Prism && global.Prism.tr ? global.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js

  const CHROME_VERSION = '140.0.0.0';
  const ID_RE = /\b([a-p]{32})\b/;
  const UNSUPPORTED_KEYS = ['update_url', 'minimum_chrome_version', 'key', 'side_panel', 'externally_connectable', 'export', 'import', 'oauth2', 'differential_fingerprint', 'storage', 'event_rules', 'nacl_modules', 'platforms'];
  const UNSUPPORTED_PERMISSIONS = new Set(['offscreen', 'sidePanel', 'tabGroups', 'enterprise.platformKeys', 'fileBrowserHandler', 'documentScan', 'processes', 'readingList', 'search', 'ttsEngine', 'wallpaper', 'debugger', 'declarativeContent', 'fontSettings', 'gcm', 'loginState', 'platformKeys', 'power', 'printerProvider', 'printing', 'printingMetrics', 'signedInDevices', 'system.cpu', 'system.display', 'system.memory', 'system.storage', 'tabCapture', 'desktopCapture', 'favicon', 'identity.email', 'chrome://favicon/']);

  function extractId(text) {
    const match = String(text || '').match(ID_RE);
    return match ? match[1] : null;
  }

  function downloadUrl(id) {
    return 'https://clients2.google.com/service/update2/crx?response=redirect'
      + `&prodversion=${CHROME_VERSION}&acceptformat=crx2,crx3&x=id%3D${id}%26uc`;
  }

  /** CRX2/CRX3 → reine ZIP-Bytes */
  function crxToZip(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (magic === 'PK\u0003\u0004') return bytes; // schon ein ZIP
    if (magic !== 'Cr24') throw new Error(tr('Didn’t receive a Chrome extension (CRX)'));
    const version = view.getUint32(4, true);
    let start;
    if (version === 3) start = 12 + view.getUint32(8, true);
    else if (version === 2) start = 16 + view.getUint32(8, true) + view.getUint32(12, true);
    else throw new Error(tr('Unknown CRX format (version {0})', version));
    return bytes.subarray(start);
  }

  /** Chrome-Manifest → Firefox-tauglich. Gibt { manifest, notes } zurück. */
  function convertManifest(source, id) {
    const m = JSON.parse(JSON.stringify(source));
    const notes = [];

    m.browser_specific_settings = { gecko: { id: `${id}@chrome.prism` } };

    if (m.background && m.background.service_worker) {
      m.background = { scripts: [m.background.service_worker], ...(m.background.type ? { type: m.background.type } : {}) };
      notes.push(tr('Background script converted to a Firefox event page'));
    }

    for (const key of UNSUPPORTED_KEYS) {
      if (key in m) { delete m[key]; }
    }

    for (const field of ['permissions', 'optional_permissions']) {
      if (!Array.isArray(m[field])) continue;
      const removed = m[field].filter((p) => UNSUPPORTED_PERMISSIONS.has(p));
      if (removed.length) {
        m[field] = m[field].filter((p) => !UNSUPPORTED_PERMISSIONS.has(p));
        notes.push(tr('Not supported (a feature may be missing): {0}', removed.join(', ')));
      }
    }

    // Chrome erlaubt "matches": ["<all_urls>"] auch in web_accessible_resources ohne "extension_ids"-Probleme,
    // Firefox lehnt "use_dynamic_url" ab
    if (Array.isArray(m.web_accessible_resources)) {
      for (const entry of m.web_accessible_resources) {
        if (entry && typeof entry === 'object') delete entry.use_dynamic_url;
      }
    }
    return { manifest: m, notes };
  }

  /** Alle Seiten, auf die die Erweiterung zugreifen will (für MV3-Freigabe) */
  function requestedOrigins(manifest) {
    const origins = new Set();
    const isPattern = (p) => p === '<all_urls>' || /^(\*|https?|wss?|file|ftp):\/\//.test(p);
    for (const p of manifest.host_permissions || []) if (isPattern(p)) origins.add(p);
    if (manifest.manifest_version === 2) for (const p of manifest.permissions || []) if (isPattern(p)) origins.add(p);
    for (const cs of manifest.content_scripts || []) for (const p of cs.matches || []) if (isPattern(p)) origins.add(p);
    return [...origins];
  }

  function readZipEntry(file, name) {
    const reader = Cc['@mozilla.org/libjar/zip-reader;1'].createInstance(Ci.nsIZipReader);
    reader.open(file);
    try {
      if (!reader.hasEntry(name)) return null;
      const stream = reader.getInputStream(name);
      const { NetUtil } = ChromeUtils.importESModule('resource://gre/modules/NetUtil.sys.mjs');
      return NetUtil.readInputStreamToString(stream, stream.available(), { charset: 'UTF-8' });
    } finally {
      reader.close();
    }
  }

  function replaceZipEntry(file, name, text) {
    const writer = Cc['@mozilla.org/zipwriter;1'].createInstance(Ci.nsIZipWriter);
    writer.open(file, 0x04 /* PR_RDWR */);
    try {
      if (writer.hasEntry(name)) writer.removeEntry(name, false);
      // UTF-8-Bytes als „Byte-String“ in einen Stream packen (in Blöcken, damit es nie zu gross wird)
      const utf8 = new TextEncoder().encode(text);
      let binary = '';
      for (let i = 0; i < utf8.length; i += 8192) binary += String.fromCharCode(...utf8.subarray(i, i + 8192));
      const stream = Cc['@mozilla.org/io/string-input-stream;1'].createInstance(Ci.nsIStringInputStream);
      stream.setByteStringData(binary);
      writer.addEntryStream(name, Date.now() * 1000, Ci.nsIZipWriter.COMPRESSION_DEFAULT, stream, false);
    } finally {
      writer.close();
    }
  }

  function extensionsDir() {
    return PathUtils.join(PathUtils.profileDir, 'prism-extensions');
  }

  /**
   * Installiert eine Chrome-Erweiterung.
   * @param {string} linkOrId  Web-Store-Link oder ID
   * @param {(text:string)=>void} status  Fortschritt für die Anzeige
   * @returns {Promise<{name, version, id, notes}>}
   */
  async function install(linkOrId, status = () => {}) {
    const id = extractId(linkOrId);
    if (!id) throw new Error(tr('No extension ID found in the link'));

    status(tr('Downloading from the Chrome Web Store …'));
    const response = await fetch(downloadUrl(id), { credentials: 'omit', cache: 'no-store' });
    if (!response.ok) throw new Error(tr('Download failed (HTTP {0})', response.status));
    const zipBytes = crxToZip(new Uint8Array(await response.arrayBuffer()));

    status(tr('Converting for Prism …'));
    await IOUtils.makeDirectory(extensionsDir(), { ignoreExisting: true });
    const xpiPath = PathUtils.join(extensionsDir(), `${id}.xpi`);
    await IOUtils.write(xpiPath, zipBytes);
    const file = await IOUtils.getFile(xpiPath);

    const raw = readZipEntry(file, 'manifest.json');
    if (!raw) throw new Error(tr('manifest.json is missing from the extension'));
    const source = JSON.parse(raw.replace(/^﻿/, ''));
    const { manifest, notes } = convertManifest(source, id);
    replaceZipEntry(file, 'manifest.json', JSON.stringify(manifest, null, 2));

    status(tr('Installing …'));
    const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
    const installer = await AddonManager.getInstallForFile(file, null, { source: 'file-url' });
    if (!installer || installer.error) throw new Error(tr('The file couldn’t be read'));
    const addon = await installer.install();

    // MV3: Seitenzugriffe gleich erlauben, sonst ist die Erweiterung erst mal „stumm“
    const origins = requestedOrigins(manifest);
    if (origins.length && manifest.manifest_version === 3) {
      try {
        const { ExtensionPermissions } = ChromeUtils.importESModule('resource://gre/modules/ExtensionPermissions.sys.mjs');
        const ext = global.WebExtensionPolicy && WebExtensionPolicy.getByID(addon.id);
        await ExtensionPermissions.add(addon.id, { permissions: [], origins }, ext && ext.extension);
      } catch (e) {
        notes.push(tr('Please allow site access in the add-on settings'));
      }
    }

    const list = installed();
    if (!list.includes(addon.id)) save([...list, addon.id]);
    return { name: addon.name, version: addon.version, id: addon.id, notes };
  }

  const PREF = 'prism.chromeExtensions';
  function installed() {
    try { return JSON.parse(Services.prefs.getStringPref(PREF, '[]')); } catch (e) { return []; }
  }
  function save(list) {
    Services.prefs.setStringPref(PREF, JSON.stringify(list));
  }

  async function list() {
    const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
    const out = [];
    for (const id of installed()) {
      const addon = await AddonManager.getAddonByID(id);
      if (addon) out.push(addon);
    }
    if (out.length !== installed().length) save(out.map((a) => a.id));
    return out;
  }

  async function uninstall(addonId) {
    const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
    const addon = await AddonManager.getAddonByID(addonId);
    if (addon) await addon.uninstall();
    save(installed().filter((id) => id !== addonId));
    const storeId = addonId.split('@')[0];
    try { await IOUtils.remove(PathUtils.join(extensionsDir(), `${storeId}.xpi`)); } catch (e) { /* egal */ }
  }

  global.Prism = global.Prism || {};
  global.Prism.crx = { extractId, downloadUrl, crxToZip, convertManifest, requestedOrigins, install, list, uninstall };
})(this);
