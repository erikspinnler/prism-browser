"""Erzeugt die Regeln für Prisms Cookie-Banner-Erweiterung am Handy aus der EasyList Cookie List.

  python scripts/make-cookie-rules.py            # lädt die Liste (CI-Build)
  python scripts/make-cookie-rules.py liste.txt  # nimmt eine Datei (Test)

Die Liste wird nicht ins Repo eingecheckt; der Android-Build auf GitHub ruft dieses Skript vor jedem Build auf.
Übernommen werden nur Ausblend-Regeln (##), keine Netzwerk- oder Skript-Regeln:
  - allgemeine Regeln ohne Ausnahme  → generic.css
  - allgemeine Regeln mit Ausnahmen  → guarded.json  {selektor: [domains ohne diese Regel]}
  - Regeln für bestimmte Domains     → sites/NN.json {domain: [selektoren]}, 32 Teile nach Hash (wie content.js)
"""
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("PRISM_COOKIE_OUT") or os.path.join(HERE, "..", "android", "app", "src", "main", "assets", "extensions", "cookies")
LICENSES = os.path.join(OUT, "..", "..", "licenses")
SOURCES = [
    "https://secure.fanboy.co.nz/fanboy-cookiemonster.txt",
    "https://easylist-downloads.adblockplus.org/fanboy-cookiemonster.txt",
]
BUCKETS = 32
# Erweiterte Syntax, die nur Werbeblocker verstehen, kein CSS
UNSUPPORTED = (":-abp-", ":has-text(", ":xpath(", ":matches-css", ":upward(", ":remove(", ":style(",
               ":min-text-length(", ":watch-attr(", ":matches-path(", ":matches-attr(", ":others(", ":remove-attr(",
               ":remove-class(", ":contains(", ":-ext-")


def bucket(name):
    h = 5381
    for ch in name:
        h = ((h << 5) + h + ord(ch)) & 0xFFFFFFFF
    return h % BUCKETS


def fetch():
    for url in SOURCES:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Prism build"})
            with urllib.request.urlopen(req, timeout=60) as r:
                text = r.read().decode("utf-8", "replace")
            if "##" in text:
                print("Liste von", url)
                return text
        except Exception as e:  # nächste Quelle versuchen
            print("Fehler bei", url, e)
    sys.exit("EasyList Cookie List nicht erreichbar")


def norm(domain):
    d = domain.strip().lower()
    return d[4:] if d.startswith("www.") else d


def parse(text):
    generic = set()          # ##sel
    generic_except = {}      # sel → Domains, auf denen die Regel nicht gilt
    sites = {}               # domain → set(sel)
    site_except = {}         # domain → set(sel) (#@#)
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("!") or line.startswith("["):
            continue
        if "#@#" in line:
            domains, sel = line.split("#@#", 1)
            if any(u in sel for u in UNSUPPORTED):
                continue
            if not domains:
                generic.discard(sel)  # überall aufgehoben
                continue
            for d in domains.split(","):
                if d and not d.startswith("~"):
                    site_except.setdefault(norm(d), set()).add(sel)
            continue
        if "##" not in line or "#?#" in line or "#$#" in line or "#%#" in line or "##+js" in line or "##^" in line:
            continue
        domains, sel = line.split("##", 1)
        sel = sel.strip()
        if not sel or any(u in sel for u in UNSUPPORTED) or "{" in sel or "}" in sel:
            continue
        if not domains:
            generic.add(sel)
            continue
        include = [norm(d) for d in domains.split(",") if d and not d.startswith("~")]
        exclude = [norm(d[1:]) for d in domains.split(",") if d.startswith("~")]
        if include:
            for d in include:
                sites.setdefault(d, set()).add(sel)
        elif exclude:
            generic_except.setdefault(sel, set()).update(exclude)

    # #@#-Ausnahmen: bei Domain-Regeln streichen, bei allgemeinen Regeln als Ausnahme-Domain merken
    for d, sels in site_except.items():
        for sel in sels:
            if d in sites:
                sites[d].discard(sel)
            if sel in generic:
                generic.discard(sel)
                generic_except.setdefault(sel, set()).add(d)
            elif sel in generic_except:
                generic_except[sel].add(d)
    return generic, generic_except, {d: s for d, s in sites.items() if s}


def write(generic, generic_except, sites, source_text):
    os.makedirs(os.path.join(OUT, "sites"), exist_ok=True)
    head = "/* Prism: aus der EasyList Cookie List erzeugt (scripts/make-cookie-rules.py). Lizenz: GPLv3 oder CC BY-SA 3.0 */\n"
    # Jede Regel einzeln, damit ein ungültiger Selektor nicht die ganze Gruppe kippt
    css = head + "\n".join(f"{s}{{display:none!important}}" for s in sorted(generic)) + "\n"
    with open(os.path.join(OUT, "generic.css"), "w", encoding="utf-8", newline="\n") as f:
        f.write(css)
    with open(os.path.join(OUT, "guarded.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump({s: sorted(d) for s, d in sorted(generic_except.items())}, f, separators=(",", ":"))
    parts = [{} for _ in range(BUCKETS)]
    for d, sels in sites.items():
        parts[bucket(d)][d] = sorted(sels)
    for i, part in enumerate(parts):
        with open(os.path.join(OUT, "sites", f"{i:02d}.json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump(part, f, separators=(",", ":"))
    version = next((l.split(":", 1)[1].strip() for l in source_text.splitlines() if l.startswith("! Version:")), "unbekannt")
    os.makedirs(LICENSES, exist_ok=True)
    with open(os.path.join(LICENSES, "easylist-cookie.txt"), "w", encoding="utf-8", newline="\n") as f:
        f.write("Prism hides cookie notices with rules derived from the EasyList Cookie List\n"
                f"(version {version}), https://easylist.to, by the EasyList authors.\n"
                "License: GNU GPL v3 (https://www.gnu.org/licenses/gpl-3.0.html) or\n"
                "Creative Commons Attribution-ShareAlike 3.0 (https://creativecommons.org/licenses/by-sa/3.0/).\n"
                "Only element hiding rules are used; they were converted to CSS and JSON.\n")
    size = len(css.encode()) + sum(len(json.dumps(p).encode()) for p in parts)
    print(f"Regeln: {len(generic)} allgemein, {len(generic_except)} mit Ausnahmen, {sum(len(s) for s in sites.values())} für {len(sites)} Domains, {size // 1024} KB")


if __name__ == "__main__":
    text = open(sys.argv[1], encoding="utf-8").read() if len(sys.argv) > 1 else fetch()
    write(*parse(text), text)
