<div align="center">

<img src=".github/assets/banner.svg" alt="Prism: a private, fully customizable web browser for Windows, built on Firefox ESR" width="100%">

<br><br>

![Release](https://img.shields.io/github/v/release/erikspinnler/prism-browser?label=release&labelColor=0b1510&color=34d399&style=for-the-badge)
![License: MPL 2.0](https://img.shields.io/badge/license-MPL%202.0-10b981?labelColor=0b1510&style=for-the-badge)
![Platform: Windows 10 and 11, macOS, Android](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Android-0d9488?labelColor=0b1510&style=for-the-badge)
![Engine: Firefox ESR 153](https://img.shields.io/badge/engine-Firefox%20ESR%20153-14b8a6?labelColor=0b1510&style=for-the-badge)

<br>

[![Download](https://img.shields.io/badge/Download-34d399?style=for-the-badge&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMDUyZTE2IiBzdHJva2Utd2lkdGg9IjIuNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMTIgM3YxMm0wIDBsLTUtNW01IDVsNS01TTQgMjFoMTYiLz48L3N2Zz4=&logoColor=052e16&labelColor=34d399)](https://github.com/erikspinnler/prism-browser/releases/latest)
[![Features](https://img.shields.io/badge/Features-166534?style=for-the-badge)](#features)
[![Installation](https://img.shields.io/badge/Installation-166534?style=for-the-badge)](#installation)
[![Settings](https://img.shields.io/badge/Settings-166534?style=for-the-badge)](#where-to-find-what)
[![Shortcuts](https://img.shields.io/badge/Shortcuts-166534?style=for-the-badge)](#keyboard-shortcuts)
[![Privacy](https://img.shields.io/badge/Privacy-166534?style=for-the-badge)](#privacy)
[![Build](https://img.shields.io/badge/Build-166534?style=for-the-badge)](#building-from-source)

<br>

<img src=".github/screenshots/home.png" alt="Prism new tab page with the Forest theme" width="880">

</div>

<br>

<a name="about"></a>

## <img src=".github/assets/icons/about.svg" width="22" height="22" align="top" alt=""> About

Prism keeps the Gecko engine of Firefox (no Chromium) and replaces everything around it. The interface, the new tab page and the settings are its own, data collection is removed, and privacy protection is on from the first start. Prism is in English by default; German can be selected under *Settings → Language & Translation*.

Windows is the main platform. The **macOS** version is built from the same code. The **Android** app shares Prism's look, privacy defaults and new tab page, but not every desktop feature.

<a name="features"></a>

## <img src=".github/assets/icons/globe.svg" width="22" height="22" align="top" alt=""> Features

<table>
<tr>
<td width="33%" valign="top">

<a name="private-by-default"></a>

### <img src=".github/assets/icons/shield.svg" width="20" height="20" align="top" alt=""> Private by default

- No telemetry, studies or crash reports
- DuckDuckGo built in, ad blocking with uBlock Origin or the lighter uBlock Origin Lite
- Strict tracking protection, HTTPS-only, encrypted DNS (Mullvad)
- Three privacy modes: **Null** (keeps everything, like Chrome), **Normal** (keeps everything, strict protection, like Brave) and **Ultra** (clears everything on exit), or set each item yourself
- Cookie banners rejected automatically
- Containers keep logins apart, disposable tabs forget everything when closed
- Blocked sites (HTTPS-only, phishing, cut off by your antivirus) are forgotten: no history entry, not reopened at the next start
- No password storage; Proton Pass recommended instead

</td>
<td width="33%" valign="top">

<a name="customization"></a>

### <img src=".github/assets/icons/palette.svg" width="20" height="20" align="top" alt=""> Customization

- Five themes (Prism Dark, Midnight, Sunset, Forest, Graphite), your own themes with import and export
- Accent and colors, glass effects, corner radius, spacing and fonts
- Tabs on top or at the side, compact mode
- New tab page: drag clock, greeting, search, shortcuts and bookmarks to where you want them, as a grid, list or dock
- Your bookmarks and folders on the new tab; a folder opens as a small window
- Bookmarks toolbar, import from Chrome, Edge, Brave, Opera, Firefox or an HTML file
- Guided setup on first launch

</td>
<td width="33%" valign="top">

<a name="productivity"></a>

### <img src=".github/assets/icons/bolt.svg" width="20" height="20" align="top" alt=""> Productivity

- Command palette for tabs, bookmarks and commands (<kbd>Ctrl</kbd> + <kbd>K</kbd>)
- Workspaces with their own sets of tabs
- Split view, tab groups, sleeping tabs
- Performance modes Speed, Working and Gaming (software rendering and uBlock Origin Lite keep the graphics card and memory free for games), with live memory usage
- Frees memory while Prism is in the background: about 30 MB while you play
- Local page translation without cloud services
- Notes sidebar, history page, mouse gestures (off by default)
- Keyboard shortcuts can be reassigned
- Installs Firefox add-ons and Chrome Web Store extensions

</td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src=".github/screenshots/bookmarks.png" alt="New tab with bookmarks; the folder Work is open"><p align="center"><sub><b>Bookmarks on the new tab</b> · Customize Prism → Bookmarks</sub></p></td>
<td width="50%"><img src=".github/screenshots/palette.png" alt="Command palette"><p align="center"><sub><b>Command palette</b> · <kbd>Ctrl</kbd> + <kbd>K</kbd></sub></p></td>
</tr>
<tr>
<td width="50%"><img src=".github/screenshots/customize.png" alt="Customize Prism: themes"><p align="center"><sub><b>Themes</b> · Customize Prism → Themes</sub></p></td>
<td width="50%"><img src=".github/screenshots/privacy.png" alt="Privacy settings with the modes Null, Normal and Ultra"><p align="center"><sub><b>Privacy modes</b> · Settings → Privacy</sub></p></td>
</tr>
</table>

<a name="installation"></a>

## <img src=".github/assets/icons/download.svg" width="22" height="22" align="top" alt=""> Installation

### Windows 10 and 11

1. Download `Prism-Setup-<version>.exe` from the [latest release](https://github.com/erikspinnler/prism-browser/releases/latest).
2. Run it and confirm the Windows administrator prompt. Prism installs to `C:\Program Files\Prism` for all users, like Firefox or Chrome. Older versions in `%LOCALAPPDATA%\Programs\Prism` are removed automatically and your profile is taken over.
3. On first launch, the setup guides you through theme, search, shortcuts, bookmarks, default browser and password manager. To make Prism your default browser, Windows opens its own settings; click **Set default** there.

> [!NOTE]
> Prism is not code-signed. Windows SmartScreen may show a warning: choose **More info → Run anyway**. Some antivirus products flag new, unsigned programs based on reputation alone, see [Antivirus flags Prism](#antivirus-flags-prism).

**Updates:** *Settings → About Prism → Check for updates* finds new releases on GitHub. **Uninstall:** Windows *Settings → Apps*; your profile is kept.

### macOS

Download `Prism-<version>-mac.dmg` (Apple silicon), open it and drag Prism into *Applications*. Prism is not notarized by Apple, so macOS blocks the first start: open *System Settings → Privacy & Security* and click **Open Anyway** next to the note about Prism. This is only needed once.

### Android

Download `Prism-Android-<version>.apk` on your phone and open it. Android asks once to allow installing apps from your browser or file manager. Android 8 or newer.

<a name="antivirus-flags-prism"></a>

## <img src=".github/assets/icons/alert.svg" width="22" height="22" align="top" alt=""> Antivirus flags Prism


Some antivirus products (Bitdefender in particular) report `prism.exe` as something like `Trojan.GenericKD.…`, move it to quarantine, or silently block its internet access. **This is a false positive.** Detections with a generic name like this come from *reputation*, not from malicious code: Prism is new, not code-signed, has few users, and every release is a brand-new file.

**Typical symptoms**
- The installer or `prism.exe` disappears right after download or install (quarantine).
- Prism starts, but **no website loads at all**. The error page says *Unable to connect*, and Prism shows a hint about firewalls below it. The antivirus firewall has created a block rule for Prism, often after a quarantine you might not have noticed.

**How to fix it (Bitdefender; other products are similar)**
1. *Protection → Antivirus → Settings → Manage exceptions*: add `C:\Program Files\Prism\` (before 0.9.0: `%LOCALAPPDATA%\Programs\Prism\`) and restore `prism.exe` from quarantine if needed.
2. *Protection → Firewall → Settings → Rules → Applications*: delete every entry for `…\Prism\prism.exe`, or set it to **Allow**. Exceptions from step 1 do **not** remove firewall rules.
3. Restart Prism.

**Don't want to take our word for it?** Everything is open source: check the code in this repository, build Prism yourself (see [Building from source](#building-from-source)), or upload the installer to [VirusTotal](https://www.virustotal.com). If your antivirus flags Prism, reporting it to the vendor as a false positive helps every other user too.

<a name="where-to-find-what"></a>

## <img src=".github/assets/icons/folder.svg" width="22" height="22" align="top" alt=""> Where to find what

Prism has two pages, both open from the ☰ menu or <kbd>Ctrl</kbd> + <kbd>K</kbd>. **Customize Prism** is about how Prism looks, **Settings** about what it does. Every option exists in exactly one place; related areas link to it.

<table>
<tr>
<td width="50%" valign="top">

**Customize Prism**

| Area | What you set there |
| --- | --- |
| ***Appearance*** | |
| Themes | Presets, your own themes, import and export |
| Colors & Glass | Accent and colors, glass effect, corner radius, spacing |
| Fonts | Five built-in fonts, upload your own (TTF, OTF, WOFF, WOFF2) |
| Tabs & Toolbars | Tabs on top or at the side, tab style, compact mode, workspace button |
| ***New tab*** | |
| Arrangement | Drag the elements into place, layout, grid / list / dock |
| Background | Gradients or your own uploaded images, dimming, blur |
| Clock & Greeting | Clock, greeting, their fonts and texts |
| Search Field | Style, width, placeholder |
| Shortcuts | Your tiles: sites, shape, size, names |
| Bookmarks | Which bookmarks and folders appear, names, import, bookmarks toolbar |

</td>
<td width="50%" valign="top">

**Settings**

| Area | What you set there |
| --- | --- |
| ***General*** | |
| General | Default browser, startup, passwords, backup, setup |
| Features | Mouse gestures, command palette, workspaces, containers, keyboard shortcuts |
| Search | Search engine, address bar suggestions |
| ***Privacy & Security*** | |
| Privacy | Privacy mode, what is kept on exit, protection, ad blocker |
| Websites | Notifications, location, camera, microphone, autoplay, pop-ups, exceptions, stored data |
| Extensions | Firefox add-ons, Chrome Web Store extensions |
| ***System*** | |
| Performance | Performance mode, memory, sleeping tabs, hardware acceleration |
| Browsing | Zoom, page fonts, scrolling, keyboard, media, warnings |
| Downloads & Files | Download folder, PDFs |
| Language & Translation | Prism language, website languages, spell checking, translation |
| Network | Encrypted DNS, proxy, certificates |
| About Prism | Version and updates |

</td>
</tr>
</table>

<a name="keyboard-shortcuts"></a>

## <img src=".github/assets/icons/keyboard.svg" width="22" height="22" align="top" alt=""> Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd> + <kbd>K</kbd> | Command palette |
| <kbd>Alt</kbd> + <kbd>1</kbd> … <kbd>9</kbd> | Switch workspace |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>D</kbd> | New disposable tab |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>S</kbd> | Split view on/off |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>G</kbd> | Create tab group |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>Z</kbd> | Put other tabs to sleep |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>T</kbd> | Translate page |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>N</kbd> | Notes on/off |
| <kbd>Ctrl</kbd> + <kbd>H</kbd> | History |

All shortcuts except workspaces can be reassigned in *Settings → Features → Keyboard shortcuts*.

**Mouse gestures** are off by default; turn them on in *Settings → Features → Mouse gestures*. Hold the right button and drag: ← back · → forward · ↑ new tab · ↓→ close tab · ↑↓ reload · ←↑ reopen closed tab.

<a name="privacy"></a>

## <img src=".github/assets/icons/lock.svg" width="22" height="22" align="top" alt=""> Privacy

Prism collects no data. It only connects to other systems when a feature you use needs it:

| Service | When |
| --- | --- |
| Websites and your search engine (default: DuckDuckGo) | When you open or search them |
| Mullvad DNS (encrypted DNS, changeable) | Name lookups for the sites you open |
| uBlock Origin filter lists | Regular list updates (uBlock Origin Lite: with extension updates) |
| addons.mozilla.org | Once, when you switch to uBlock Origin Lite |
| Translation language models | Downloaded on first use of a language |
| addons.mozilla.org, Chrome Web Store | Only when you open them or install an extension |
| GitHub | Only when you check for updates or turn on automatic checks |
| Firefox security services | Safe Browsing lists, certificate revocation, captive portal detection and add-on blocklists; no personal data |

<a name="building-from-source"></a>

## <img src=".github/assets/icons/wrench.svg" width="22" height="22" align="top" alt=""> Building from source


**Requirements:** Windows 10/11 x64, about 60 GB of free disk space, [Inno Setup 6](https://jrsoftware.org/isinfo.php) for the installer. The first build takes 1–2 hours; later builds only recompile what changed.

```powershell
.\scripts\setup-toolchain.ps1 -SkipBootstrap   # 1. MozillaBuild
.\scripts\get-source.ps1                       # 2. Firefox ESR source (version from engine/ESR_VERSION)
.\scripts\setup-toolchain.ps1                  # 3. Compilers and SDKs (Mozilla bootstrap)
.\scripts\build-engine.ps1                     # 4. Apply branding + patches, compile prism.exe
.\scripts\package.ps1                          # 5. Add the Prism layer, build dist\Prism-Setup-<version>.exe
```

<details>
<summary><b>Repository layout</b></summary>

| Path | Contents |
| --- | --- |
| `engine/` | Pinned ESR version, build options (`mozconfig`), branding and patches applied to the Firefox source |
| `config/` | Locked preferences (`prism.cfg`), enterprise policies and the chrome manifest |
| `ui/` | Prism interface: window features, start page, settings, setup, history |
| `android/` | Prism for Android: native app on GeckoView |
| `branding/` | Logo source and generated icons |
| `scripts/` | Toolchain setup, build (Windows and macOS), packaging, installer and release scripts |
| `.github/workflows/` | Builds for macOS and Android |
| `tests/marionette/` | Automated tests, memory measurement and README screenshots against an installed Prism (`python tests/marionette/run.py scripts/perf.js`, `mem.py --mode gaming`, `screenshots.py`) |

</details>

<a name="license"></a>

## <img src=".github/assets/icons/scale.svg" width="22" height="22" align="top" alt=""> License

Prism is licensed under the [Mozilla Public License 2.0](LICENSE), like the Firefox source code it is based on. Prism is an independent project and is not affiliated with or endorsed by Mozilla. *Firefox* is a trademark of the Mozilla Foundation.

Prism's own pages use these libraries, bundled in `ui/vendor/` and loaded only on those pages:
- [GSAP](https://gsap.com) for animations, under the free [GSAP Standard License](https://gsap.com/standard-license).
- [Lenis](https://github.com/darkroomengineering/lenis) for smooth scrolling, MIT.
- Nunito, Inter, Oswald, Lora and JetBrains Mono, all under the [SIL Open Font License](ui/fonts/OFL.txt).
- The [Hairline](https://github.com/lucasmarkes/hairline) kernel for the line-drawn prism figure, MIT.
