const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  await wait(2500);
  const g = win.gBrowser, PW = win.PrismWindow, PF = win.Prism.performance;
  const res = { initMode: Services.prefs.getStringPref('prism.performance.mode', ''), initState: PF.current() };
  // Split: nur 1 Tab
  for (const t of [...g.tabs]) if (t !== g.selectedTab) g.removeTab(t);
  PW.split.toggle(); await wait(1500);
  const sv = g.selectedTab.splitview;
  res.split1 = { on: !!sv, tabs: sv ? sv.tabs.map((t) => t.linkedBrowser.currentURI.spec) : null, tabCount: g.tabs.length };
  PW.split.toggle(); await wait(800);
  res.split1off = { on: !!g.selectedTab.splitview, tabCount: g.tabs.length };
  // Split mit mehreren Tabs: zuletzt benutzter
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const a = g.addTab('about:robots', { triggeringPrincipal: sys }); const b = g.addTab('about:mozilla', { triggeringPrincipal: sys });
  g.selectedTab = a; await wait(500); g.selectedTab = b; await wait(500); g.selectedTab = g.tabs[0]; await wait(500);
  PW.split.toggle(); await wait(1000);
  res.split2 = g.selectedTab.splitview ? g.selectedTab.splitview.tabs.map((t) => t.linkedBrowser.currentURI.spec) : null;
  // Palette-Eintrag
  res.paletteTitle = PW.palette.commands().find((c) => /split/i.test(c.title)).title;
  PW.palette.commands().find((c) => c.title === 'Exit split view').run(); await wait(800);
  res.split2off = !!g.selectedTab.splitview;
  // Modi
  res.modes = {};
  for (const id of ['speed', 'gaming', 'working']) { PF.setMode(id); res.modes[id] = [PF.mode(), PF.current().software, PF.needsRestart()]; }
  win.Prism.theme.update({ features: { sleepAfter: 15 } }); await wait(300);
  res.afterChange = PF.mode();
  PF.setMode('working');
  res.memGB = ((await PF.memoryUsage()) / 1073741824).toFixed(2);
  res.freed = PF.freeMemory();
  res.palPerf = PW.palette.commands().filter((c) => /Performance mode|Free up/.test(c.title)).map((c) => c.title);
  // Einstellungsseite
  const t = g.addTab('chrome://prism/content/settings/prefs.html#performance', { triggeringPrincipal: sys });
  g.selectedTab = t; await wait(3500);
  const d = t.linkedBrowser.contentDocument;
  res.settings = d.body.innerText.split('\n').filter(Boolean).slice(16, 30);
  res.errors = Services.console.getMessageArray().map((m) => m.message || String(m)).filter((x) => /prism|performance/i.test(x) && /error|not defined|undefined|TypeError/i.test(x)).slice(-8);
  cb(res);
})().catch((e) => cb('ERR ' + e + ' ' + e.stack));
