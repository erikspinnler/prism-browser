// Alte Profile: nur unbenutzte erscheinen, Löschen nur für diese. Arbeitet in einem Platzhalter-Ordner
// (tests/.profiles/fake-appdata), nie in %APPDATA%\Prism.
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const root = PathUtils.join(PathUtils.parent(PathUtils.profileDir), 'fake-appdata');
  const app = PathUtils.join(root, 'Prism');
  await IOUtils.remove(root, { recursive: true, ignoreAbsent: true });
  for (const dir of [PathUtils.join(app, 'Profiles', 'aaa.old'), PathUtils.join(app, 'Profiles', 'bbb.default'), PathUtils.join(app, 'Profiles', 'ccc.install'), PathUtils.join(root, 'Prism-vor-Umzug-20260101-120000')]) {
    await IOUtils.makeDirectory(dir, { createAncestors: true });
    await IOUtils.writeUTF8(PathUtils.join(dir, 'prefs.js'), '// test');
  }
  await IOUtils.writeUTF8(PathUtils.join(app, 'profiles.ini'), '[Profile0]\nName=default\nIsRelative=1\nPath=Profiles/bbb.default\nDefault=1\n');
  await IOUtils.writeUTF8(PathUtils.join(app, 'installs.ini'), '[ABC]\nDefault=Profiles/ccc.install\nLocked=1\n');
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const t = win.gBrowser.addTab('chrome://prism/content/settings/prefs.html', { triggeringPrincipal: sys });
  win.gBrowser.selectedTab = t;
  await wait(3000);
  const P = t.linkedBrowser.contentWindow.PrismOldProfiles;
  const res = {};
  res.found = (await P.find(app)).map((p) => p.name);
  // Echtes %APPDATA%\Prism nur lesen: das laufende Testprofil darf nie erscheinen
  res.realListHasCurrent = (await P.find()).some((p) => p.path.toLowerCase() === PathUtils.profileDir.toLowerCase());
  res.foundFull = (await P.find(app)).map((p) => [p.name, p.kind]);
  const old = (await P.find(app)).find((p) => p.name === "aaa.old");
  if (!old) return cb(res);
  await P.remove(old, app);
  res.afterDelete = (await P.find(app)).map((p) => p.name);
  res.protectedStillThere = await IOUtils.exists(PathUtils.join(app, 'Profiles', 'bbb.default')) && await IOUtils.exists(PathUtils.join(app, 'Profiles', 'ccc.install'));
  let refused = false;
  try { await P.remove({ path: PathUtils.join(app, 'Profiles', 'bbb.default') }, app); } catch (e) { refused = true; }
  res.protectedDeleteRefused = refused;
  await IOUtils.remove(root, { recursive: true, ignoreAbsent: true });
  cb(res);
})().catch((e) => cb('ERR ' + e));
