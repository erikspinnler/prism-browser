"""
Erzeugt branding/prism.ico (Prisma-Logo) ohne Zusatzpakete, nur mit der Python-Standardbibliothek.
Zeichnet ein Dreieck mit Farbverlauf (Indigo -> Violett -> Pink) und hellem Glanz, 4x Supersampling.

Aufruf:  python -I scripts/make-icon.py branding/prism.ico
"""
import struct
import sys
import zlib

SIZES = [16, 24, 32, 48, 64, 128, 256]
SS = 4  # Supersampling pro Achse


def lerp(a, b, t):
    return a + (b - a) * t


def gradient(t):
    stops = [(0.0, (165, 180, 252)), (0.5, (139, 92, 246)), (1.0, (236, 72, 153))]
    for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
        if t <= t1:
            k = (t - t0) / (t1 - t0)
            return tuple(lerp(c0[i], c1[i], k) for i in range(3))
    return stops[-1][1]


def edge(ax, ay, bx, by, px, py):
    return (bx - ax) * (py - ay) - (by - ay) * (px - ax)


def inside(px, py, tri):
    (ax, ay), (bx, by), (cx, cy) = tri
    d1 = edge(ax, ay, bx, by, px, py)
    d2 = edge(bx, by, cx, cy, px, py)
    d3 = edge(cx, cy, ax, ay, px, py)
    neg = d1 < 0 or d2 < 0 or d3 < 0
    pos = d1 > 0 or d2 > 0 or d3 > 0
    return not (neg and pos)


def render(size):
    """PNG (als Bytes) des Logos in size x size."""
    rows = [b"\0" + r for r in render_rgba(size)]  # PNG-Filter "None" pro Zeile
    return png(size, size, b"".join(rows))


def render_rgba(size):
    """Logo als Liste von RGBA-Zeilen (ohne PNG-Filterbyte)."""
    # Koordinaten im 64er-Raster wie prism-mark.svg
    outer = ((32, 6), (58, 54), (6, 54))
    shine = ((32, 6), (45, 54), (6, 54))
    rows = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            r = g = b = a = 0.0
            for sy in range(SS):
                for sx in range(SS):
                    px = (x + (sx + 0.5) / SS) * 64 / size
                    py = (y + (sy + 0.5) / SS) * 64 / size
                    if not inside(px, py, outer):
                        continue
                    cr, cg, cb = gradient(min(1.0, max(0.0, (px + py) / 116)))
                    if inside(px, py, shine):
                        k = 0.55 - 0.5 * (py - 6) / 48  # Glanz oben stark, unten schwach
                        cr, cg, cb = (lerp(cr, 255, k), lerp(cg, 255, k), lerp(cb, 255, k))
                    r += cr; g += cg; b += cb; a += 1
            n = SS * SS
            if a:
                row += bytes((int(r / a), int(g / a), int(b / a), int(255 * a / n)))
            else:
                row += b"\0\0\0\0"
        rows.append(bytes(row))
    return rows


def png(width, height, raw):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def ico(images):
    header = struct.pack("<HHH", 0, 1, len(images))
    offset = 6 + 16 * len(images)
    entries, blobs = b"", b""
    for size, data in images:
        dim = 0 if size >= 256 else size
        entries += struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
        blobs += data
    return header + entries + blobs


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "prism.ico"
    with open(out, "wb") as f:
        f.write(ico([(s, render(s)) for s in SIZES]))
    print(f"{out} geschrieben ({', '.join(map(str, SIZES))} px)")
