<#
  Prism-Logo aus einem Bild (dunkler Hintergrund) erzeugen und überall einsetzen.

  1. -Source <bild.png>: Hintergrund entfernen, Prisma ausschneiden → branding\prism-logo.png (1024 px, transparent).
     Das ist die Vorlage für alles andere und gehört ins Repo.
  2. Danach (immer): aus branding\prism-logo.png erzeugen
       - branding\prism.ico, branding\window-icons\*.ico     (Fenster/Taskleiste)
       - ui\assets\prism-mark.svg, prism-icon-16.svg, prism-illustration.svg, prism-logo.png
       - engine\branding\prism\**  (*.png, *.ico, about-logo.svg …: gleiche Grössen wie vorher)
     Die Engine-Bilder wirken erst nach build-engine.ps1 (inkrementell reicht).

  Aufruf:
    .\scripts\make-logo.ps1 -Source "$env:USERPROFILE\Downloads\logo.png"
    .\scripts\make-logo.ps1            # nur aus der vorhandenen Vorlage neu erzeugen
#>
param(
  [string]$Source
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path $PSScriptRoot -Parent
$Master = Join-Path $Root 'branding\prism-logo.png'

Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class PrismLogo {
  static byte[] Pixels(Bitmap b, out int stride) {
    var d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    stride = d.Stride;
    var px = new byte[d.Stride * b.Height];
    Marshal.Copy(d.Scan0, px, 0, px.Length);
    b.UnlockBits(d);
    return px;
  }

  static Bitmap FromPixels(byte[] px, int w, int h) {
    var b = new Bitmap(w, h, PixelFormat.Format32bppArgb);
    var d = b.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    Marshal.Copy(px, 0, d.Scan0, px.Length);
    b.UnlockBits(d);
    return b;
  }

  static double Clamp(double v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  // Abstand eines Punktes zur Kante a→b (positiv = links der Kante)
  static double Side(double ax, double ay, double bx, double by, double px, double py) {
    double ex = bx - ax, ey = by - ay;
    return ((px - ax) * ey - (py - ay) * ex) / Math.Sqrt(ex * ex + ey * ey);
  }

  /// Dunklen Hintergrund entfernen, Prisma finden, quadratisch zuschneiden.
  public static void Prepare(string src, string dst, int size) {
    using (var input = new Bitmap(src)) {
      int w = input.Width, h = input.Height, stride;
      var px = Pixels(input, out stride);

      // Hintergrundfarbe = Mittel der vier Ecken
      double[] bg = new double[3];
      int[,] corners = { { 2, 2 }, { w - 3, 2 }, { 2, h - 3 }, { w - 3, h - 3 } };
      for (int i = 0; i < 4; i++)
        for (int c = 0; c < 3; c++) bg[c] += px[corners[i, 1] * stride + corners[i, 0] * 4 + c] / 4.0;

      // Deckkraft je Pixel: wie weit hebt er sich vom Hintergrund ab (Glow bleibt weich)
      var alpha = new double[w * h];
      for (int y = 0; y < h; y++)
        for (int x = 0; x < w; x++) {
          int o = y * stride + x * 4;
          double a = 0;
          for (int c = 0; c < 3; c++) a = Math.Max(a, (px[o + c] - bg[c]) / (255 - bg[c]));
          alpha[y * w + x] = Clamp((a - 0.035) / 0.965);
        }

      // Eckpunkte des Prismas: oberster, linkester, rechtester kräftiger Pixel
      int topX = 0, topY = h, leftX = w, leftY = 0, rightX = -1, rightY = 0;
      for (int y = 0; y < h; y++)
        for (int x = 0; x < w; x++) {
          if (alpha[y * w + x] < 0.55) continue;
          if (y < topY) { topY = y; topX = x; }
          if (x < leftX) { leftX = x; leftY = y; }
          if (x > rightX) { rightX = x; rightY = y; }
        }

      // Kanten im Uhrzeigersinn (Bildkoordinaten): Spitze → rechts → links
      double[,] tri = { { topX, topY }, { rightX, rightY }, { leftX, leftY } };

      var outPx = new byte[w * h * 4];
      for (int y = 0; y < h; y++)
        for (int x = 0; x < w; x++) {
          int o = y * stride + x * 4, i = y * w + x;
          double inside = double.MaxValue;
          for (int k = 0; k < 3; k++) {
            int n = (k + 1) % 3;
            inside = Math.Min(inside, -Side(tri[k, 0], tri[k, 1], tri[n, 0], tri[n, 1], x + 0.5, y + 0.5));
          }
          double cover = Clamp(inside + 0.5);          // Prisma selbst: deckend, Kanten geglättet
          double a = Math.Max(alpha[i], cover);
          for (int c = 0; c < 3; c++) {
            double p = px[o + c];
            double glow = alpha[i] > 0 ? bg[c] + (p - bg[c]) / alpha[i] : p;   // Hintergrund herausrechnen
            double v = cover * p + (1 - cover) * glow;
            outPx[i * 4 + c] = (byte)Math.Max(0, Math.Min(255, Math.Round(v)));
          }
          outPx[i * 4 + 3] = (byte)Math.Round(a * 255);
        }

      // Quadratischer Ausschnitt um das Prisma, Rand sanft ausblenden
      double minX = Math.Min(leftX, topX), maxX = Math.Max(rightX, topX);
      double minY = topY, maxY = Math.Max(leftY, rightY);
      double side = Math.Max(maxX - minX, maxY - minY) * 1.10;
      double cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      int sx = (int)Math.Round(cx - side / 2), sy = (int)Math.Round(cy - side / 2), sd = (int)Math.Round(side);
      double fade = sd * 0.035;
      for (int y = 0; y < h; y++)
        for (int x = 0; x < w; x++) {
          double dx = Math.Min(x - sx, sx + sd - 1 - x), dy = Math.Min(y - sy, sy + sd - 1 - y);
          double f = Clamp(Math.Min(dx, dy) / fade);
          int i = (y * w + x) * 4 + 3;
          outPx[i] = (byte)Math.Round(outPx[i] * f);
        }

      using (var cut = FromPixels(outPx, w, h))
      using (var result = Resize(cut, new Rectangle(sx, sy, sd, sd), size))
        result.Save(dst, ImageFormat.Png);
    }
  }

  static Bitmap Resize(Image img, Rectangle srcRect, int size) {
    var b = new Bitmap(size, size, PixelFormat.Format32bppArgb);
    using (var g = Graphics.FromImage(b))
    using (var attr = new ImageAttributes()) {
      g.CompositingMode = CompositingMode.SourceCopy;
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.SmoothingMode = SmoothingMode.HighQuality;
      attr.SetWrapMode(WrapMode.TileFlipXY);
      g.DrawImage(img, new Rectangle(0, 0, size, size), srcRect.X, srcRect.Y, srcRect.Width, srcRect.Height, GraphicsUnit.Pixel, attr);
    }
    return b;
  }

  /// Logo zentriert auf transparenter Fläche width x height (z. B. Kacheln), als PNG-Bytes.
  public static byte[] Png(string master, int width, int height) {
    using (var m = new Bitmap(master))
    using (var canvas = new Bitmap(width, height, PixelFormat.Format32bppArgb)) {
      int s = Math.Min(width, height);
      using (var logo = Resize(m, new Rectangle(0, 0, m.Width, m.Height), s))
      using (var g = Graphics.FromImage(canvas)) {
        g.Clear(Color.Transparent);
        g.CompositingMode = CompositingMode.SourceCopy;
        g.DrawImageUnscaled(logo, (width - s) / 2, (height - s) / 2);
      }
      using (var ms = new MemoryStream()) { canvas.Save(ms, ImageFormat.Png); return ms.ToArray(); }
    }
  }

  /// ICO mit PNG-Einträgen (Windows Vista+), sizes z. B. 16,24,32,48,64,128,256
  public static byte[] Ico(string master, int[] sizes) {
    var images = new byte[sizes.Length][];
    // 256 als PNG, kleinere Grössen als klassisches 32-Bit-Bitmap (liest jedes Windows-Programm)
    for (int i = 0; i < sizes.Length; i++)
      images[i] = sizes[i] >= 256 ? Png(master, sizes[i], sizes[i]) : Dib(master, sizes[i]);
    using (var ms = new MemoryStream())
    using (var bw = new BinaryWriter(ms)) {
      bw.Write((short)0); bw.Write((short)1); bw.Write((short)sizes.Length);
      int offset = 6 + 16 * sizes.Length;
      for (int i = 0; i < sizes.Length; i++) {
        bw.Write((byte)(sizes[i] >= 256 ? 0 : sizes[i]));
        bw.Write((byte)(sizes[i] >= 256 ? 0 : sizes[i]));
        bw.Write((byte)0); bw.Write((byte)0);
        bw.Write((short)1); bw.Write((short)32);
        bw.Write(images[i].Length); bw.Write(offset);
        offset += images[i].Length;
      }
      foreach (var img in images) bw.Write(img);
      bw.Flush();
      return ms.ToArray();
    }
  }

  static byte[] Dib(string master, int s) {
    using (var ms0 = new MemoryStream(Png(master, s, s)))
    using (var bmp = new Bitmap(ms0)) {
      int stride;
      var px = Pixels(bmp, out stride);
      int maskRow = ((s + 31) / 32) * 4;
      using (var ms = new MemoryStream())
      using (var bw = new BinaryWriter(ms)) {
        bw.Write(40); bw.Write(s); bw.Write(s * 2); bw.Write((short)1); bw.Write((short)32);
        bw.Write(0); bw.Write(s * s * 4 + maskRow * s); bw.Write(0); bw.Write(0); bw.Write(0); bw.Write(0);
        for (int y = s - 1; y >= 0; y--) bw.Write(px, y * stride, s * 4);   // BGRA, von unten nach oben
        bw.Write(new byte[maskRow * s]);                                     // AND-Maske leer (Alpha zählt)
        bw.Flush();
        return ms.ToArray();
      }
    }
  }

  public static int[] IcoSizes(string path) {
    var data = File.ReadAllBytes(path);
    int count = BitConverter.ToInt16(data, 4);
    var list = new System.Collections.Generic.SortedSet<int>();
    for (int i = 0; i < count; i++) list.Add(data[6 + 16 * i] == 0 ? 256 : data[6 + 16 * i]);
    var arr = new int[list.Count]; list.CopyTo(arr); return arr;
  }

  public static int[] PngSize(string path) {
    using (var b = new Bitmap(path)) return new[] { b.Width, b.Height };
  }
}
'@

if ($Source) {
  Write-Host "Logo aus $Source vorbereiten ..."
  [PrismLogo]::Prepare((Resolve-Path $Source).Path, $Master, 1024)
}
if (-not (Test-Path $Master)) { throw "Keine Vorlage $Master – zuerst mit -Source aufrufen." }

$icoSizes = [int[]](16, 20, 24, 32, 40, 48, 64, 128, 256)
function Write-Bytes($path, $bytes) { [IO.File]::WriteAllBytes($path, $bytes) }
function Svg-Image($size, $viewW, $viewH, $extra = '', $x = 0, $y = 0, $imgSize = $size, $after = '') {
  $b64 = [Convert]::ToBase64String([PrismLogo]::Png($Master, $size, $size))
  "<svg xmlns=`"http://www.w3.org/2000/svg`" viewBox=`"0 0 $viewW $viewH`" width=`"$viewW`" height=`"$viewH`">`n$extra  <image x=`"$x`" y=`"$y`" width=`"$imgSize`" height=`"$imgSize`" href=`"data:image/png;base64,$b64`"/>`n$after</svg>`n"
}
$utf8 = New-Object System.Text.UTF8Encoding($false)

# Fenster / Taskleiste
Write-Bytes (Join-Path $Root 'branding\prism.ico') ([PrismLogo]::Ico($Master, $icoSizes))
foreach ($f in Get-ChildItem (Join-Path $Root 'branding\window-icons') -Filter *.ico) {
  Write-Bytes $f.FullName ([PrismLogo]::Ico($Master, $icoSizes))
}

# Prism-UI
$assets = Join-Path $Root 'ui\assets'
Write-Bytes (Join-Path $assets 'prism-logo.png') ([PrismLogo]::Png($Master, 512, 512))
[IO.File]::WriteAllText((Join-Path $assets 'prism-mark.svg'), (Svg-Image 128 64 64 '' 0 0 64), $utf8)
[IO.File]::WriteAllText((Join-Path $assets 'prism-icon-16.svg'), (Svg-Image 48 16 16 '' 0 0 16), $utf8)
# Illustration (ersetzt Fuchs-Bilder): Lichtstrahl rein, Farben raus, Prisma in der Mitte
$rays = @'
  <path d="M2 46 28 43" stroke="#fff" stroke-opacity="0.8" stroke-width="2.5" stroke-linecap="round"/>
  <g stroke-width="3" stroke-linecap="round" opacity="0.9">
    <path d="M56 40 98 22" stroke="#f87171"/>
    <path d="M56 42 98 32" stroke="#fbbf24"/>
    <path d="M56 44 98 42" stroke="#34d399"/>
    <path d="M56 46 98 52" stroke="#60a5fa"/>
    <path d="M56 48 98 62" stroke="#a78bfa"/>
  </g>

'@
[IO.File]::WriteAllText((Join-Path $assets 'prism-illustration.svg'), (Svg-Image 192 100 80 '' 10 10 60 $rays), $utf8)

# Schild-Menü (Schutz-Panel): Logo + Status-Abzeichen statt Fuchs
$badges = @{
  'enabled'  = '<circle cx="76" cy="76" r="17" fill="#22c55e" stroke="#0b0d1c" stroke-width="4"/><path d="M68 76.5 73.5 82 84.5 70" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>'
  'warning'  = '<circle cx="76" cy="76" r="17" fill="#f59e0b" stroke="#0b0d1c" stroke-width="4"/><path d="M76 67v11" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><circle cx="76" cy="85" r="2.6" fill="#fff"/>'
  'disabled' = '<circle cx="76" cy="76" r="17" fill="#6b7280" stroke="#0b0d1c" stroke-width="4"/><path d="M70 70l12 12M82 70 70 82" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>'
}
foreach ($state in $badges.Keys) {
  $dim = if ($state -eq 'disabled') { ' opacity="0.45"' } else { '' }
  $svg = (Svg-Image 192 100 100 '' 2 2 84) -replace '<image ', "<image$dim " -replace '</svg>', "  $($badges[$state])`n</svg>"
  [IO.File]::WriteAllText((Join-Path $assets "prism-shield-$state.svg"), $svg, $utf8)
}

# Fehlerseiten: "Keine Verbindung" = graues Prisma ohne Farben, "Sicherheitsproblem" = Prisma mit rotem Warnzeichen
$offlineRays = @'
  <path d="M6 86 64 82" stroke="#a1a1aa" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 9"/>
  <g stroke-width="4" stroke-linecap="round" opacity="0.25">
    <path d="M134 76 194 46" stroke="#f87171"/>
    <path d="M134 79 194 66" stroke="#fbbf24"/>
    <path d="M134 82 194 86" stroke="#34d399"/>
    <path d="M134 85 194 106" stroke="#60a5fa"/>
    <path d="M134 88 194 126" stroke="#a78bfa"/>
  </g>

'@
$svg = (Svg-Image 256 200 160 "  <defs><filter id='grau'><feColorMatrix type='saturate' values='0.08'/></filter></defs>`n" 30 10 140 $offlineRays) -replace '<image ', '<image filter="url(#grau)" opacity="0.7" '
[IO.File]::WriteAllText((Join-Path $assets 'prism-error-offline.svg'), $svg, $utf8)
$warn = '<circle cx="150" cy="120" r="26" fill="#ef4444" stroke="#0b0d1c" stroke-width="5"/><path d="M150 106v17" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="150" cy="133" r="3.6" fill="#fff"/>'
$svg = (Svg-Image 256 200 160 '' 30 0 140) -replace '</svg>', "  $warn`n</svg>"
[IO.File]::WriteAllText((Join-Path $assets 'prism-error-security.svg'), $svg, $utf8)

# Engine-Branding (gleiche Grössen wie die vorhandenen Dateien)
$engine = Join-Path $Root 'engine\branding\prism'
if (Test-Path $engine) {
  foreach ($f in Get-ChildItem $engine -Recurse -File) {
    switch ($f.Extension.ToLower()) {
      '.png' { $s = [PrismLogo]::PngSize($f.FullName); Write-Bytes $f.FullName ([PrismLogo]::Png($Master, $s[0], $s[1])) }
      '.ico' { $s = [PrismLogo]::IcoSizes($f.FullName); Write-Bytes $f.FullName ([PrismLogo]::Ico($Master, $s)) }
      '.svg' { if ($f.Name -notmatch 'wordmark') { [IO.File]::WriteAllText($f.FullName, (Svg-Image 256 64 64 '' 0 0 64), $utf8) } }
    }
  }
}
Write-Host 'Logo ueberall ersetzt.'
