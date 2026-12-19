"""Gemeinsame Hilfen für die Marionette-Tests: Prism mit frischem Testprofil starten und steuern.

Prism-Pfad: Umgebungsvariable PRISM_EXE, sonst das installierte Prism. Testprofile liegen in tests/.profiles
(nie in %APPDATA%\\Prism). Beispiel:  python tests/marionette/run.py scripts/perf.js
"""
import base64, json, os, shutil, socket, subprocess, time

HERE = os.path.dirname(os.path.abspath(__file__))
PROFILES = os.path.join(HERE, "..", ".profiles")
EXE = os.environ.get("PRISM_EXE", r"C:\Program Files\Prism\prism.exe")

BASE_PREFS = {
    "prism.welcome.done": True,
    "prism.defaultBrowser.ask": False,
    "intl.locale.requested": "en-US",
    "browser.aboutwelcome.enabled": False,
}


class Marionette:
    def __init__(self, port):
        for _ in range(90):
            try:
                self.s = socket.create_connection(("127.0.0.1", port)); break
            except OSError:
                time.sleep(0.5)
        else:
            raise RuntimeError("Prism antwortet nicht (Marionette-Port %d). Blockiert Windows den Start?" % port)
        self.id = 0
        self._read()
        self.cmd("WebDriver:NewSession", {"capabilities": {}})
        self.cmd("Marionette:SetContext", {"value": "chrome"})
        self.cmd("WebDriver:SetTimeouts", {"script": 600000})

    def _read(self):
        buf = b""
        while b":" not in buf:
            buf += self.s.recv(1)
        n, data = buf.split(b":", 1)
        while len(data) < int(n):
            data += self.s.recv(int(n) - len(data))
        return json.loads(data)

    def cmd(self, name, params=None):
        self.id += 1
        msg = json.dumps([0, self.id, name, params or {}]).encode()
        self.s.sendall(str(len(msg)).encode() + b":" + msg)
        while True:
            r = self._read()
            if r[0] == 1 and r[1] == self.id:
                if r[2]: raise RuntimeError(f"{name}: {r[2]}")
                return r[3]

    def js(self, script):
        return self.cmd("WebDriver:ExecuteAsyncScript", {"script": script, "args": []})["value"]

    def shot(self, path):
        open(path, "wb").write(base64.b64decode(self.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))


class Prism:
    """with Prism('name') as p: p.m.js(...)   keep=True behält das Profil (zweiter Start)."""

    def __init__(self, name, port=2840, headless=True, keep=False, prefs=None, extra_userjs=""):
        self.profile = os.path.abspath(os.path.join(PROFILES, name))
        if not keep: shutil.rmtree(self.profile, ignore_errors=True)
        os.makedirs(self.profile, exist_ok=True)
        all_prefs = dict(BASE_PREFS, **{"marionette.port": port}, **(prefs or {}))
        lines = ["user_pref(%s, %s);" % (json.dumps(k), json.dumps(v)) for k, v in all_prefs.items()]
        open(os.path.join(self.profile, "user.js"), "w", encoding="utf-8").write("\n".join(lines) + "\n" + extra_userjs)
        args = [EXE, "-marionette", "-no-remote", "-profile", self.profile, "-width", "1400", "-height", "900"]
        if headless: args.append("-headless")
        self.proc = subprocess.Popen(args, env=dict(os.environ, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS="1"))
        self.port = port

    def __enter__(self):
        try:
            self.m = Marionette(self.port)
        except Exception:
            self.close(); raise
        time.sleep(8)  # Prism-Fenster fertig aufbauen lassen
        return self

    def close(self):
        try: self.m.cmd("Marionette:Quit", {"flags": ["eForceQuit"]})
        except Exception: pass
        time.sleep(2)
        if self.proc.poll() is None:
            if os.name == "nt":
                subprocess.run(["taskkill", "/PID", str(self.proc.pid), "/T", "/F"], capture_output=True)
            else:
                self.proc.kill()

    def __exit__(self, *a):
        self.close()


def task_manager_mb(pids):
    """Privater Arbeitssatz pro Prozess, wie die Spalte „Arbeitsspeicher“ im Task-Manager"""
    ps = "Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Select-Object IDProcess, WorkingSetPrivate | ConvertTo-Json"
    data = json.loads(subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True).stdout)
    return {d["IDProcess"]: round(d["WorkingSetPrivate"] / 1048576) for d in data if d["IDProcess"] in pids}
