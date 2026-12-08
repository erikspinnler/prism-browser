"""
Macht aus Mozillas offiziellem Sprachpaket (z. B. de.xpi) ein Prism-Sprachpaket.

- Markendateien (brand.ftl / brand.properties): alle Markennamen und der Hersteller -> "Prism"
- Alle anderen Texte (.ftl, .properties, .dtd): "Mozilla Firefox" / "Firefox" -> "Prism"
  (nur sichtbare Wörter: nicht in IDs, URLs oder Dateinamen; fremde Mozilla-Dienste wie
  "Firefox Relay" oder "Firefox Monitor" bleiben, weil es Produkte von Mozilla sind)
- Die Mozilla-Signatur (META-INF) wird entfernt: Das Paket ist danach verändert und damit
  unsigniert. Prism erlaubt unsignierte Sprachpakete im Programmordner (siehe prism.cfg).

Aufruf (nur Python-Standardbibliothek):
  python -I scripts/make-langpack.py build/cache/langpack-de.xpi build/langpack-de.xpi
"""
import json
import re
import sys
import zipfile

TEXT_EXT = (".ftl", ".properties", ".dtd", ".ini")
KEEP = r"(?!\s+(?:Relay|Monitor|Focus|Send|Klar|Daylight|Private Network|Account))"
# Deutsche Zusammensetzungen wie "Firefox-Startseite" sind gewollt (Bindestrich + Buchstabe),
# Bezeichner wie "firefox-view" oder "DisableFirefoxAccounts" nicht.
WORD = re.compile(
    r"(?<![\w/.\-@{])(?:Mozilla\s+)?Firefox" + KEEP
    + r"(?![\w/@}]|-(?![A-Za-zÄÖÜäöü])|\.(?:com|org|exe))"
)


# Sätze, in denen "Mozilla" als Organisation vorkommt: neutral umformulieren, damit in Prism nirgends
# "Mozilla" erscheint. Inhaltlich bleibt alles richtig (Zertifikats-Datenbank, Add-on-Richtlinien).
PHRASES = [
    ("Prism und die Prism-Logos sind Warenzeichen der Mozilla Foundation.", "Prism ist freie Open-Source-Software."),
    (" wird von der gemeinnützigen Mozilla-Organisation unterstützt, welche eine vollständig offene Datenbank für Zertifizierungsstellen (CA Store) betreibt.",
     " nutzt eine vollständig offene Datenbank für Zertifizierungsstellen (CA Store)."),
    ("verwendet Mozillas Datenbank für Zertifizierungsstellen", "verwendet eine eigene Datenbank für Zertifizierungsstellen"),
    ("nicht in Mozillas Datenbank für Zertifizierungsstellen", "nicht in dieser Datenbank für Zertifizierungsstellen"),
    ("Offizielle Erweiterung von Mozilla. Erfüllt", "Geprüfte Erweiterung. Erfüllt"),
    ("gegen Mozillas Richtlinien", "gegen die Add-on-Richtlinien"),
    ("Verstößen gegen Mozillas Richtlinien", "Verstößen gegen die Add-on-Richtlinien"),
    ("wird automatisch von Mozilla installiert", "wird automatisch installiert"),
    ("Fakespot von Mozilla", "Fakespot"),
    ("die nicht von Mozilla anerkannt wird", "die nicht standardmäßig anerkannt wird"),
    ("welche standardmäßig nicht von Mozilla anerkannt wird", "welche standardmäßig nicht anerkannt wird"),
    ("Mozilla erkennt diese Zertifizierungsstelle standardmäßig nicht an.", "Diese Zertifizierungsstelle ist standardmäßig nicht anerkannt."),
    ("Automatischen Absturzbericht an Mozilla senden, damit solche Probleme von uns behoben werden können",
     "Automatischen Absturzbericht senden"),
    ("Probieren Sie andere Schutzwerkzeuge von Mozilla aus:", "Weitere Schutzwerkzeuge:"),
    (", unterstützt von der Mozilla Foundation.", "."),
    ("Abrufen von Vorschlägen von Mozilla beim Eintippen", "Vorschläge beim Eintippen abrufen"),
    ("z. B. Mozilla Developer Network", "z. B. Wikipedia"),
    ("Mozilla-Location-Service-Schlüssel", "Standortdienst-Schlüssel"),
    ("Mozilla-Inhalt mit zusätzlichen Rechten", "Interne Inhalte mit zusätzlichen Rechten"),
    ("Firefox Language Pack for", "Prism-Sprachpaket für"),
]


def replace_phrases(text):
    for old, new in PHRASES:
        text = text.replace(old, new)
    return text


def rebrand_brand_file(name, text):
    if name.endswith(".ftl"):
        return re.sub(r"^(-brand-[a-z-]*name|-vendor-short-name)\s*=.*$", r"\1 = Prism", text, flags=re.M)
    return re.sub(r"^((?:brand[A-Za-z]*Name)|vendorShortName)\s*=.*$", r"\1=Prism", text, flags=re.M)


def rebrand_text(text):
    out = []
    for line in text.splitlines(keepends=True):
        stripped = line.lstrip()
        # Kommentare und Fluent-IDs/Schlüssel nicht anfassen, nur den Wert nach "=" bzw. Folgezeilen
        if stripped.startswith("#"):
            out.append(line)
            continue
        if "=" in line and not line.startswith((" ", "\t")):
            key, value = line.split("=", 1)
            out.append(key + "=" + WORD.sub("Prism", value))
        else:
            out.append(WORD.sub("Prism", line))
    return "".join(out)


def main(src, dst):
    changed = 0
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            name = item.filename
            if name.startswith("META-INF/"):
                continue  # Signatur entfernen
            data = zin.read(name)
            if name.endswith(TEXT_EXT):
                text = data.decode("utf-8")
                if "/branding/" in name and (name.endswith("brand.ftl") or name.endswith("brand.properties")):
                    new = rebrand_text(rebrand_brand_file(name, text))
                else:
                    new = rebrand_text(text)
                new = replace_phrases(new)
                if new != text:
                    changed += 1
                    data = new.encode("utf-8")
            elif name == "manifest.json":
                manifest = json.loads(data)
                manifest["name"] = manifest["name"].replace("Language:", "Prism-Sprache:")
                if isinstance(manifest.get("description"), str):
                    manifest["description"] = replace_phrases(manifest["description"])
                if isinstance(manifest.get("author"), str):
                    manifest["author"] = "Prism"
                data = json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8")
            zout.writestr(item, data)
    print(f"{dst}: {changed} Textdateien auf Prism umgestellt")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
