/*
  Prism – Updates über GitHub Releases
  ------------------------------------
  Prism fragt NIE von selbst nach Updates. Erst ein Klick auf „Nach Updates suchen“
  ruft die GitHub-API ab:  https://api.github.com/repos/<repo>/releases/latest
  Ist dort eine höhere Version (Tag z. B. „v0.5.0“) mit einer .exe als Anhang,
  lädt Prism den Installer in den Download-Ordner und startet ihn.

  Das Repo (z. B. „erik/prism-browser“) steht in der Einstellung prism.update.repo.
  Releases erstellt scripts/release.ps1.
*/
(function (global) {
  'use strict';
  const tr = (s, ...a) => (global.Prism && global.Prism.tr ? global.Prism.tr(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => String(a[i]))); // Sprache: shared/i18n.js

  const REPO_PREF = 'prism.update.repo';
  const REPO_RE = /^[\w.-]+\/[\w.-]+$/;

  async function currentVersion() {
    try {
      const info = await (await fetch('chrome://prism/content/version.json')).json();
      return info;
    } catch (e) {
      return { prism: '0.0.0-dev', engine: '' };
    }
  }

  function repo() {
    return Services.prefs.getStringPref(REPO_PREF, '').trim();
  }

  function setRepo(value) {
    const clean = String(value || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
    if (clean && !REPO_RE.test(clean)) throw new Error(tr('Format: owner/repo'));
    Services.prefs.setStringPref(REPO_PREF, clean);
    return clean;
  }

  /** "v1.2.10" > "1.2.9" → 1 */
  function compare(a, b) {
    const parse = (v) => String(v).replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
    const pa = parse(a);
    const pb = parse(b);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return Math.sign(d);
    }
    return 0;
  }

  /** @returns {Promise<{update:boolean, current, latest, asset, notes, url}>} */
  async function check() {
    const name = repo();
    if (!name) throw new Error(tr('No GitHub repository set'));
    const response = await fetch(`https://api.github.com/repos/${name}/releases/latest`, {
      credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/vnd.github+json' },
    });
    if (response.status === 404) throw new Error(tr('Repository or release not found'));
    if (!response.ok) throw new Error(tr('GitHub responded with {0}', response.status));
    const release = await response.json();
    const current = (await currentVersion()).prism;
    const mac = Services.appinfo.OS === 'Darwin';
    const asset = (release.assets || []).find((a) => (mac ? /\.dmg$/i : /\.exe$/i).test(a.name));
    return {
      update: compare(release.tag_name, current) > 0 && !!asset,
      current,
      latest: String(release.tag_name || '').replace(/^v/i, ''),
      asset: asset ? { name: asset.name, url: asset.browser_download_url, size: asset.size } : null,
      notes: String(release.body || '').slice(0, 2000),
      url: release.html_url,
    };
  }

  /** Installer herunterladen und starten. Prism sollte danach geschlossen werden. */
  async function downloadAndRun(asset, progress = () => {}) {
    if (!asset || !/^https:\/\/github\.com\//.test(asset.url)) throw new Error(tr('Invalid download'));
    progress(tr('Downloading installer …'));
    const response = await fetch(asset.url, { credentials: 'omit' });
    if (!response.ok) throw new Error(tr('Download failed ({0})', response.status));
    const bytes = new Uint8Array(await response.arrayBuffer());
    const dir = Services.dirsvc.get('DfltDwnld', Ci.nsIFile).path;
    const safeName = asset.name.replace(/[^\w.-]/g, '_');
    const target = PathUtils.join(dir, safeName);
    await IOUtils.write(target, bytes);
    progress(tr('Starting installer …'));
    (await IOUtils.getFile(target)).launch();
    return target;
  }

  global.Prism = global.Prism || {};
  global.Prism.updater = { currentVersion, repo, setRepo, compare, check, downloadAndRun };
})(this);
