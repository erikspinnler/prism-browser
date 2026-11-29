"""
Erzeugt engine/branding/prism aus der Firefox-Vorlage browser/branding/unofficial.

- Jedes Bild der Vorlage wird durch das Prisma-Logo in GENAU derselben Grösse ersetzt
  (PNG, ICO mit allen enthaltenen Grössen, SVG). So passt das Branding zu jeder ESR-Version,
  auch wenn Mozilla Dateien hinzufügt oder umbenennt.
- In den Textdateien wird der Markenname auf "Prism" gesetzt.

Aufruf (nur Python-Standardbibliothek):
  python -I scripts/make-branding.py C:/prism-src/firefox/browser/branding/unofficial engine/branding/prism
"""
import os
import re
import shutil
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util

_spec = importlib.util.spec_from_file_location("make_icon", os.path.join(os.path.dirname(os.path.abspath(__file__)), "make-icon.py"))
make_icon = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(make_icon)

HERE = os.path.dirname(os.path.abspath(__file__))
MARK_SVG = os.path.join(HERE, "..", "ui", "assets", "prism-mark.svg")

WORDMARK_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 172 42">
  <text x="0" y="33" font-family="Segoe UI Variable Display, Segoe UI, sans-serif" font-size="36" font-weight="700" fill="context-fill #fff">Prism</text>
</svg>
"""


# ---------------------------------------------------------------- Bilder --

def png_size(path):
    with open(path, "rb") as f:
        head = f.read(24)
    return struct.unpack(">II", head[16:24])


def render_canvas(width, height):
    """Logo zentriert auf transparenter Fläche width x height."""
    side = min(width, height, 512)
    icon_rows = make_icon.render_rgba(side)
    left, top = (width - side) // 2, (height - side) // 2
    rows = []
    for y in range(height):
        row = bytearray([0]) + bytearray(4 * width)
        iy = y - top
        if 0 <= iy < side:
            row[1 + 4 * left: 1 + 4 * (left + side)] = icon_rows[iy]
        rows.append(bytes(row))
    return make_icon.png(width, height, b"".join(rows))


def ico_sizes(path):
    with open(path, "rb") as f:
        data = f.read()
    count = struct.unpack("<H", data[4:6])[0]
    sizes = []
    for i in range(count):
        w = data[6 + 16 * i] or 256
        sizes.append(w)
    return sorted(set(sizes)) or make_icon.SIZES


def replace_images(root):
    for dirpath, _, files in os.walk(root):
        for name in files:
            path = os.path.join(dirpath, name)
            ext = name.lower().rsplit(".", 1)[-1]
            if ext == "png":
                w, h = png_size(path)
                with open(path, "wb") as f:
                    f.write(render_canvas(w, h))
            elif ext == "ico":
                sizes = ico_sizes(path)
                with open(path, "wb") as f:
                    f.write(make_icon.ico([(s, make_icon.render(s)) for s in sizes]))
            elif ext == "svg":
                if "wordmark" in name.lower():
                    with open(path, "w", encoding="utf-8") as f:
                        f.write(WORDMARK_SVG)
                else:
                    shutil.copyfile(MARK_SVG, path)


# ----------------------------------------------------------------- Texte --

def rebrand_text(root):
    """Markenname in den Lokalisierungs- und Konfigurationsdateien auf Prism setzen."""
    for dirpath, _, files in os.walk(root):
        for name in files:
            if not name.endswith((".ftl", ".properties", ".sh", ".nsi", ".js", ".inc", ".mn", ".build")):
                continue
            path = os.path.join(dirpath, name)
            with open(path, encoding="utf-8") as f:
                text = f.read()
            new = text
            if name.endswith(".ftl"):
                # -brand-shorter-name = Nightly  ->  Prism   (alle Marken-Begriffe)
                new = re.sub(r"^(-brand-[a-z-]*name|-vendor-short-name)\s*=.*$", r"\1 = Prism", new, flags=re.M)
            elif name.endswith(".properties"):
                new = re.sub(r"^(brand[A-Za-z]*Name)\s*=.*$", r"\1=Prism", new, flags=re.M)
                new = re.sub(r"^(vendorShortName)\s*=.*$", r"\1=Prism", new, flags=re.M)
            elif name == "configure.sh":
                new = re.sub(r"^MOZ_APP_DISPLAYNAME=.*$", "MOZ_APP_DISPLAYNAME=Prism", new, flags=re.M)
                if "MOZ_APP_DISPLAYNAME" not in new:
                    new += "\nMOZ_APP_DISPLAYNAME=Prism\n"
                if "MOZ_MACBUNDLE_ID" in new:
                    new = re.sub(r"^MOZ_MACBUNDLE_ID=.*$", "MOZ_MACBUNDLE_ID=prism", new, flags=re.M)
            elif name.endswith(".nsi"):
                new = re.sub(r'(!define\s+BrandFullNameInternal\s+)".*"', r'\1"Prism"', new)
                new = re.sub(r'(!define\s+BrandShortName\s+)".*"', r'\1"Prism"', new)
                new = re.sub(r'(!define\s+CompanyName\s+)".*"', r'\1"Prism"', new)
                new = re.sub(r'(!define\s+URLInfoAbout\s+)".*"', r'\1"about:blank"', new)
            if new != text:
                with open(path, "w", encoding="utf-8", newline="\n") as f:
                    f.write(new)


def main(template, out):
    if os.path.exists(out):
        shutil.rmtree(out)
    shutil.copytree(template, out)
    replace_images(out)
    rebrand_text(out)
    print(f"Branding erzeugt: {out}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
