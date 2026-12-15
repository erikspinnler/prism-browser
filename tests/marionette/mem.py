"""RAM-Messung wie im Task-Manager: 1 Tab (Standard: github.com), im Vordergrund und nach der Hintergrund-Freigabe.

  python tests/marionette/mem.py --mode working|speed|gaming [--lite] [--url URL] [--runs 2]

Der erste Start eines frischen Profils misst mehr (Caches werden aufgebaut). Deshalb startet mem.py
das Profil zuerst einmal ohne Messung und misst danach (--runs Messungen).
"""
import argparse, json, time
from prism import Prism, task_manager_mb

ap = argparse.ArgumentParser()
ap.add_argument("--mode", default="working")
ap.add_argument("--lite", action="store_true")
ap.add_argument("--url", default="https://github.com/erikspinnler/prism-browser")
ap.add_argument("--runs", type=int, default=1)
ap.add_argument("--headful", action="store_true")
a = ap.parse_args()

SETUP = r"""
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  if (LITE) { const AB = { Prism: {} }; Services.scriptloader.loadSubScript('chrome://prism/content/shared/adblock.js', AB); await AB.Prism.adblock.set('lite'); }
  const done = win.Prism.performance.setMode(MODE);
  await done;
  cb({ mode: win.Prism.performance.mode(), restart: win.Prism.performance.needsRestart() });
})().catch((e) => cb('ERR ' + e));
""".replace("LITE)", "true)" if a.lite else "false)").replace("MODE", json.dumps(a.mode))

MEASURE = r"""
const cb = arguments[arguments.length - 1];
(async () => {
  const win = Services.wm.getMostRecentWindow('navigator:browser');
  const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
  const g = win.gBrowser, sys = Services.scriptSecurityManager.getSystemPrincipal();
  const t = g.addTab(URL, { triggeringPrincipal: sys });
  g.selectedTab = t;
  for (const x of [...g.tabs]) if (x !== t) g.removeTab(x);
  await wait(20000);
  const procs = async () => { const i = await ChromeUtils.requestProcInfo(); return [[i.pid, 'parent']].concat(i.children.map((c) => [c.pid, c.type + (c.origin ? ' ' + c.origin.slice(0, 20) : '')])); };
  const front = await procs();
  if (PHASE === 'front') return cb({ procs: front });
  if (win.Prism.performance.trimMemory) await win.Prism.performance.trimMemory(); // ab 0.9.3
  else await new Promise((r) => Cc['@mozilla.org/memory-reporter-manager;1'].getService(Ci.nsIMemoryReporterManager).minimizeMemoryUsage(r));
  await wait(3000);
  cb({ procs: await procs() });
})().catch((e) => cb('ERR ' + e));
""".replace("URL", json.dumps(a.url))

name = "mem-" + a.mode + ("-lite" if a.lite else "")
with Prism(name, headless=not a.headful) as p:
    print("setup", p.m.js(SETUP))
for run in range(a.runs):
    for phase in ("front", "background"):
        with Prism(name, keep=True, headless=not a.headful) as p:
            r = p.m.js(MEASURE.replace("PHASE", json.dumps(phase)))
            pids = {pid: label for pid, label in r["procs"]}
            tm = task_manager_mb(pids)
            rows = {pids[pid]: mb for pid, mb in tm.items()}
            print(f"{a.mode}{' +lite' if a.lite else ''} {phase:10s} TOTAL {sum(tm.values()):4d} MB  {json.dumps(rows)}")
