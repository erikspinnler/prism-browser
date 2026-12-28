#!/usr/bin/env bash
# Prism für macOS bauen (Apple Silicon). Läuft auf GitHub Actions (.github/workflows/macos.yml)
# oder auf einem eigenen Mac mit Xcode.
#
#   1. Firefox-ESR-Quellcode (engine/ESR_VERSION) holen und zurücksetzen
#   2. Branding, mozconfig (ohne Windows-Optionen) und Patches aus engine/
#   3. ./mach bootstrap, ./mach build, ./mach package  -> obj-prism/dist/prism-*.dmg
#   4. Prism-Schicht in Prism.app/Contents/Resources (wie scripts/prism-layer.ps1 unter Windows)
#   5. Deutsches Sprachpaket, ad-hoc signieren, dist/Prism-<VERSION>-mac.dmg
#
# Aufruf:  ./scripts/build-mac.sh            (alles)
#          ./scripts/build-mac.sh --layer    (nur Schritte 4-5 auf ein vorhandenes Paket)
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
SRC=${PRISM_SRC:-$HOME/prism-src/firefox}
TAG=$(head -n1 "$ROOT/engine/ESR_VERSION" | tr -d '\r\n ')
VERSION=$(head -n1 "$ROOT/VERSION" | tr -d '\r\n ')
DIST="$ROOT/dist"
step() { printf '\n==> %s\n' "$*"; }

# Prism-Logo -> .icns (Programm-Symbol im Dock und im Finder)
make_icns() {
  local png=$1 out=$2 set
  set=$(mktemp -d)/prism.iconset
  mkdir -p "$set"
  for s in 16 32 128 256 512; do
    sips -z $s $s "$png" --out "$set/icon_${s}x${s}.png" >/dev/null
    sips -z $((s * 2)) $((s * 2)) "$png" --out "$set/icon_${s}x${s}@2x.png" >/dev/null
  done
  iconutil -c icns "$set" -o "$out"
}

if [ "${1:-}" != "--layer" ]; then
  step "Quellcode $TAG nach $SRC"
  if [ ! -d "$SRC/.git" ]; then
    mkdir -p "$SRC"
    git -C "$SRC" init -q
    git -C "$SRC" remote add origin https://github.com/mozilla-firefox/firefox
  fi
  git -C "$SRC" fetch --depth 1 origin "refs/tags/$TAG:refs/tags/$TAG"
  git -C "$SRC" checkout -q --force "$TAG"
  git -C "$SRC" clean -fdq -e obj-prism

  step "Branding, mozconfig, Patches"
  rm -rf "$SRC/browser/branding/prism"
  cp -R "$ROOT/engine/branding/prism" "$SRC/browser/branding/prism"
  make_icns "$ROOT/branding/prism-logo.png" "$SRC/browser/branding/prism/firefox.icns"
  # Hinweis: Assets.car (Symbol ab macOS 26) stammt noch aus der Firefox-Vorlage
  # Windows-Optionen weglassen (die gibt es auf dem Mac nicht)
  grep -v 'maintenance-service' "$ROOT/engine/mozconfig" > "$SRC/mozconfig"
  for p in "$ROOT"/engine/patches/*.patch; do
    echo "   Patch $(basename "$p")"
    git -C "$SRC" apply --whitespace=nowarn "$p"
  done

  step "Rust über rustup (Homebrews rustup-Hülle versteht \`rustup which\` nicht)"
  if [ ! -x "$HOME/.cargo/bin/rustup" ]; then
    curl -fsSL https://sh.rustup.rs | sh -s -- -y --no-modify-path --default-toolchain stable
  fi
  export PATH="$HOME/.cargo/bin:$(printf %s "$PATH" | tr ':' '\n' | grep -v '/opt/homebrew/opt/rustup' | paste -sd: -)"
  rustup which rustc

  step "./mach bootstrap"
  (cd "$SRC" && MOZBUILD_STATE_PATH="$HOME/.mozbuild" ./mach --no-interactive bootstrap --application-choice browser)

  step "./mach build (dauert lange)"
  (cd "$SRC" && ./mach build)
  step "./mach package"
  (cd "$SRC" && ./mach package)
fi

DMG=$(ls -t "$SRC"/obj-prism/dist/prism-*.dmg | head -n1)
step "Prism-Schicht auf $(basename "$DMG")"
WORK=$(mktemp -d)
mkdir -p "$WORK/mnt" "$WORK/stage"
hdiutil attach -nobrowse -readonly -mountpoint "$WORK/mnt" "$DMG" >/dev/null
APPNAME=$(cd "$WORK/mnt" && ls -d *.app | head -n1)
ditto "$WORK/mnt/$APPNAME" "$WORK/stage/Prism.app"
hdiutil detach "$WORK/mnt" >/dev/null
APP="$WORK/stage/Prism.app"
RES="$APP/Contents/Resources"

mkdir -p "$RES/distribution" "$RES/defaults/pref" "$RES/prism"
cp "$ROOT/config/policies.json" "$RES/distribution/policies.json"
cp "$ROOT/config/defaults/pref/autoconfig.js" "$RES/defaults/pref/autoconfig.js"
cp "$ROOT/config/prism.cfg" "$RES/prism.cfg"
cp "$ROOT/config/chrome.manifest" "$RES/prism/chrome.manifest"
rm -rf "$RES/prism/ui"
cp -R "$ROOT/ui" "$RES/prism/ui"
rm -rf "$RES/prism/ui/dev" "$RES/prism/ui/assets/fonts" "$RES/prism/ui/assets/backgrounds"
ENGINE=$(grep -m1 '^Version=' "$RES/application.ini" | cut -d= -f2)
printf '{"prism":"%s","engine":"%s"}' "$VERSION" "$ENGINE" > "$RES/prism/ui/version.json"

step "Cookie-Banner-Regeln (EasyList Cookie List)"
python3 -I "$ROOT/scripts/make-cookie-rules.py" --pc "$RES/prism/ui/cookies"

step "Deutsches Sprachpaket (Firefox -> Prism)"
mkdir -p "$ROOT/build/cache" "$RES/browser/extensions"
LP="$ROOT/build/cache/langpack-de-${ENGINE}esr-mac.xpi"
[ -f "$LP" ] || curl -fsSL "https://ftp.mozilla.org/pub/firefox/releases/${ENGINE}esr/mac/xpi/de.xpi" -o "$LP"
python3 -I "$ROOT/scripts/make-langpack.py" "$LP" "$RES/browser/extensions/langpack-de@firefox.mozilla.org.xpi"

step "Ad-hoc signieren (ohne Apple-Entwicklerkonto)"
# Kopierte Dateien tragen erweiterte Attribute (Finder-Infos, Quarantäne); codesign lehnt sie ab
xattr -cr "$APP"
codesign --force --deep --sign - "$APP"
codesign --verify --deep "$APP"

step "dist/Prism-$VERSION-mac.dmg"
mkdir -p "$DIST"
ln -s /Applications "$WORK/stage/Applications"
rm -f "$DIST/Prism-$VERSION-mac.dmg"
hdiutil create -volname "Prism" -srcfolder "$WORK/stage" -ov -format UDZO "$DIST/Prism-$VERSION-mac.dmg" >/dev/null
echo "PRISM_APP=$APP" > "$DIST/mac-app.env"
step "Fertig: $DIST/Prism-$VERSION-mac.dmg"
