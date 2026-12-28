"""Schalter, die einen Neustart oder das Internet brauchen (in switches.js und clicks.js übersprungen).

  python tests/marionette/restart_switches.py acceleration|update|adblock

acceleration  Schalter aus → Neustart → Software-Darstellung → an → Neustart (braucht ein sichtbares Fenster)
update        „Check at startup“: echte Abfrage bei GitHub nach dem Neustart, höchstens einmal am Tag, Hinweis bei neuer Version
adblock       zuerst addons.mozilla.org dreimal neu verbinden (blieb mit TLS 0-RTT leer), dann uBlock Origin ↔ Lite über die Knöpfe in den Einstellungen (lädt Lite von addons.mozilla.org), Neustart, blockt es?
"""
import http.server, json, sys, threading
from prism import Prism

HEAD = """
const cb = arguments[arguments.length - 1];
const win = Services.wm.getMostRecentWindow('navigator:browser');
const g = win.gBrowser;
const wait = (ms) => new Promise((r) => win.setTimeout(r, ms));
const until = async (f, ms = 60000) => { for (let t = 0; t < ms; t += 250) { const v = await f(); if (v) return v; await wait(250); } return null; };
const open = async (page) => { const t = g.addTrustedTab('chrome://prism/content/settings/' + page); g.selectedTab = t; await wait(2500); return t.linkedBrowser.contentWindow; };
const byLabel = (d, re) => [...d.querySelectorAll('[role=switch], input[type=checkbox]')].find((e) => re.test(e.getAttribute('aria-label') || (e.closest('.row') || e).textContent));
(async () => {
"""
TAIL = "\n})().then(cb, (e) => cb({ error: String(e) + ' ' + (e.stack || '').slice(0, 300) }));"
js = lambda p, body: p.m.js(HEAD + body + TAIL)


def acceleration():
    state = """
      const info = await new Promise((r) => ChromeUtils.importESModule('resource://gre/modules/Troubleshoot.sys.mjs').Troubleshoot.snapshot().then(r));
      const out = { renderer: info.graphics.windowLayerManagerType, pref: Services.prefs.getBoolPref('layers.acceleration.disabled', false) };
    """
    click = """
      const w = await open('prefs.html#performance');
      const sw = byLabel(w.document, /Hardware acceleration/);
      if (!sw) return { error: 'Schalter fehlt' };
      out.shown = sw.getAttribute('aria-checked') || String(sw.checked);
      sw.click(); await wait(500);
      out.after = Services.prefs.getBoolPref('layers.acceleration.disabled', false);
    """
    res = []
    for keep in (False, True, True):
        with Prism("acceleration", port=2851, headless=False, keep=keep) as p:
            res.append(js(p, state + click + "return out;"))
    return res


def update():
    res = {}
    with Prism("update", port=2852) as p:
        res["switch"] = js(p, """
          const out = { lastBefore: Services.prefs.getIntPref('prism.update.lastCheck', 0) };
          const w = await open('prefs.html#updates');
          const sw = byLabel(w.document, /Check at startup/);
          if (!sw) return { error: 'Schalter fehlt' };
          sw.click(); await wait(500);
          out.on = JSON.parse(Services.prefs.getStringPref('prism.theme')).features.updateCheck;
          const btn = [...w.document.querySelectorAll('button')].find((b) => /Check for updates/.test(b.textContent));
          btn.click();
          out.button = await until(() => { const t = w.document.querySelector('.install-status').textContent; return /Checking/.test(t) ? '' : t; }, 20000);
          return out;""")
    with Prism("update", port=2852, keep=True) as p:
        res["restart"] = js(p, """
          const out = {};
          out.checked = Services.prefs.getIntPref('prism.update.lastCheck', 0) > Date.now() / 1000 - 120;
          await wait(16000);
          out.noticeForOldRelease = !!win.gNotificationBox.getNotificationWithValue('prism-update');
          Services.prefs.setIntPref('prism.update.lastCheck', 0);
          Services.prefs.setStringPref('prism.update.repo', 'git-for-windows/git'); // fremdes Repo mit höherer Version und .exe, wird nur abgefragt
          return out;""")
    notice = """
          await wait(18000);
          const n = win.gNotificationBox.getNotificationWithValue('prism-update');
          const out = { notice: n ? String(n.label || n.messageText?.textContent || n.message || 'ja') : null };
          const b = n && n.buttonContainer && n.buttonContainer.querySelector('button');
          if (b) { b.click(); await wait(2500); out.opens = g.currentURI.spec; }
          return out;"""
    for name in ("newVersion", "sameDay"):
        with Prism("update", port=2852, keep=True) as p:
            res[name] = js(p, notice)
    return res


class AdPage(http.server.BaseHTTPRequestHandler):
    """Testseite mit zwei Werbe-Skripten"""
    def do_GET(self):
        body = b"<!doctype html><title>Ads</title><p>Test</p>" + b"".join(b"<script async src='https://%s'></script>" % u for u in (
            b"pagead2.googlesyndication.com/pagead/js/adsbygoogle.js", b"securepubads.g.doubleclick.net/tag/js/gpt.js"))
        self.send_response(200); self.send_header("Content-Type", "text/html"); self.send_header("Content-Length", str(len(body))); self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a): pass


def adblock():
    threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 8791), AdPage).serve_forever, daemon=True).start()
    probe = """
      const AB = {}; Services.scriptloader.loadSubScript('chrome://prism/content/shared/adblock.js', AB);
      const A = AB.Prism.adblock;
      const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
      const addons = async () => { const f = await AddonManager.getAddonByID(A.FULL_ID), l = await AddonManager.getAddonByID(A.LITE_ID); return `${A.current()}: full=${f ? f.isActive : 'fehlt'} lite=${l ? l.isActive : 'fehlt'}`; };
      Services.prefs.setBoolPref('privacy.trackingprotection.enabled', false); Services.prefs.setIntPref('network.trr.mode', 5); Services.dns.clearCache(true); // nur der Werbeblocker soll blocken (Mullvads DNS filtert auch)
      // „raus“ = der Blocker hat die Anfrage durchgelassen (auch wenn danach das DNS die Adresse sperrt)
      const reached = async () => {
        const asked = new Set(), sent = new Set();
        const obs = (s, topic) => { try { const c = s.QueryInterface(Ci.nsIHttpChannel), h = c.URI.host;
          if (!/googlesyndication|doubleclick/.test(h)) return;
          if (topic === 'http-on-modify-request') asked.add(h); else if (!(c.status >>> 0) || (c.status >>> 0) === 0x804b001e) sent.add(h); } catch (e) {} };
        const T = ['http-on-modify-request', 'http-on-stop-request'];
        T.forEach((t) => Services.obs.addObserver(obs, t));
        const t = g.addTrustedTab('http://127.0.0.1:8791/?' + Math.random()); g.selectedTab = t; await wait(7000);
        T.forEach((x) => Services.obs.removeObserver(obs, x)); g.removeTab(t);
        return { angefragt: asked.size, raus: sent.size };
      };
      const choose = async (re, mode) => {
        const w = await open('prefs.html#privacy');
        const b = [...w.document.querySelectorAll('button')].find((x) => re.test(x.textContent.trim()));
        if (!b) return 'Knopf fehlt';
        b.click();
        const ok = await until(() => A.current() === mode, 60000); await wait(2500);
        g.removeCurrentTab(); return ok ? 'ok' : 'nicht umgeschaltet';
      };
      const out = {};
    """
    res = {}
    with Prism("adblock", port=2853) as p:
        res["start"] = js(p, probe + """
          await until(async () => { const f = await AddonManager.getAddonByID(A.FULL_ID); return f && f.isActive; }, 60000);
          await wait(15000); // Filterlisten laden
          out.addons = await addons(); out.full = await reached();
          out.amo = [];
          for (let i = 0; i < 3; i++) {
            Services.obs.notifyObservers(null, 'net:prune-all-connections'); await wait(800);
            const t = g.addTrustedTab('https://addons.mozilla.org/en-US/firefox/'); await wait(6000);
            out.amo.push(t.linkedBrowser.documentURI.spec); g.removeTab(t);
          }
          out.toLite = await choose(/^uBlock Origin Lite$/, 'lite'); await wait(8000);
          out.addonsLite = await addons(); out.lite = await reached();
          const l = await AddonManager.getAddonByID(A.LITE_ID); if (l) { await l.disable(); await wait(1500); out.control = await reached(); await l.enable(); }
          return out;""")
    with Prism("adblock", port=2853, keep=True) as p:
        res["restart"] = js(p, probe + """
          await wait(5000); out.addons = await addons(); out.lite = await reached();
          out.toFull = await choose(/^uBlock Origin$/, 'full'); await wait(12000);
          out.addonsFull = await addons(); out.full = await reached();
          return out;""")
    return res


sys.stdout.reconfigure(encoding="utf-8")
print(json.dumps({"acceleration": acceleration, "update": update, "adblock": adblock}[sys.argv[1]](), indent=1, ensure_ascii=False))
