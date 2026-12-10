<div align="center">

<img src="branding/prism-logo.png" alt="Prism logo" width="112">

# Prism

**A private, fully customizable web browser for Windows — built on Firefox ESR.**

[![Latest release](https://img.shields.io/github/v/release/erikspinnler/prism-browser?label=release&color=8b9dff)](https://github.com/erikspinnler/prism-browser/releases/latest)
[![License: MPL 2.0](https://img.shields.io/badge/license-MPL%202.0-34d399)](LICENSE)
![Platform: Windows](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-60a5fa)
![Engine: Firefox ESR 153](https://img.shields.io/badge/engine-Firefox%20ESR%20153-fb923c)

[Download](#-installation) · [Features](#-features) · [Shortcuts](#%EF%B8%8F-keyboard-shortcuts) · [Build](#%EF%B8%8F-building-from-source) · [Privacy](#-privacy)

<img src=".github/screenshots/home.png" alt="Prism start page with clock, search and shortcuts" width="820">

</div>

---

## 💡 About

Prism keeps the Gecko engine of Firefox — no Chromium — and replaces everything around it: the interface, the start page and the settings are its own, data collection is removed, and privacy protection is on from the first start. The browser interface is in German.

## ✨ Features

<table>
<tr>
<td width="33%" valign="top">

### 🛡️ Privacy
- No telemetry, studies or crash reports
- DuckDuckGo and uBlock Origin built in
- Strict tracking protection, HTTPS-only, encrypted DNS
- Three privacy modes — Null (keep everything, relaxed like Chrome), Normal (keep everything, strict protection like Brave) and Ultra (clear everything on exit, every protection on) — or pick each item yourself
- Cookie banners rejected automatically
- No password storage; Proton Pass recommended instead

</td>
<td width="33%" valign="top">

### 🎨 Customization
- Themes with live preview, import and export
- Accent colours, glass effects, corner radius and density
- Custom fonts and wallpapers
- Tabs on top or at the side
- Start page with clock, greeting and shortcuts
- Guided setup on first launch

</td>
<td width="33%" valign="top">

### ⚡ Productivity
- Command palette for tabs, bookmarks and commands
- Workspaces with their own sets of tabs
- Disposable tabs that forget everything when closed
- Split view, tab groups, sleeping tabs
- Local page translation without cloud services
- Notes sidebar, mouse gestures, history page
- Installs Firefox add-ons and Chrome Web Store extensions

</td>
</tr>
</table>

<div align="center">
<img src=".github/screenshots/settings.png" alt="Prism settings" width="49%">
<img src=".github/screenshots/setup.png" alt="Prism first-run setup" width="49%">
</div>

## 📥 Installation

1. Download `Prism-Setup-<version>.exe` from the [latest release](https://github.com/erikspinnler/prism-browser/releases/latest).
2. Run it and confirm the Windows administrator prompt. Prism installs to `C:\Program Files\Prism` for all users, like Firefox or Chrome. Older versions in `%LOCALAPPDATA%\Programs\Prism` are removed automatically; your profile is kept.
3. On first launch, the setup guides you through theme, default browser and password manager.

> [!NOTE]
> Releases are not code-signed yet (see [Code signing policy](#%EF%B8%8F-code-signing-policy)). Windows SmartScreen may show a warning — choose **More info → Run anyway**. Some antivirus products flag new, unsigned programs based on reputation alone — see [Antivirus flags Prism](#-antivirus-flags-prism).

**Updates:** *Einstellungen → Über Prism → Nach Updates suchen* finds new releases on GitHub. **Uninstall:** via Windows *Settings → Apps*; your profile is kept.

## 🦠 Antivirus flags Prism

Some antivirus products (Bitdefender in particular) report `prism.exe` as something like `Trojan.GenericKD.…`, move it to quarantine, or silently block its internet access. **This is a false positive.** Detections with a generic name like this come from *reputation*, not from malicious code: Prism is new, not yet code-signed, has few users, and every release is a brand-new file.

**Typical symptoms**
- The installer or `prism.exe` disappears right after download or install (quarantine).
- Prism starts, but **no website loads at all**. The error page says *Verbindung fehlgeschlagen* (connection failed), and Prism shows a hint about firewalls below it. The antivirus firewall has created a block rule for Prism, often after a quarantine you might not have noticed.

**How to fix it (Bitdefender; other products are similar)**
1. *Protection → Antivirus → Settings → Manage exceptions*: add `C:\Program Files\Prism\` (before 0.9.0: `%LOCALAPPDATA%\Programs\Prism\`) and restore `prism.exe` from quarantine if needed.
2. *Protection → Firewall → Settings → Rules → Applications*: delete every entry for `…\Prism\prism.exe`, or set it to **Allow**. Exceptions from step 1 do **not** remove firewall rules.
3. Restart Prism.

**Don't want to take our word for it?** Everything is open source: check the code in this repository, build Prism yourself (see [Building from source](#%EF%B8%8F-building-from-source)), or upload the installer to [VirusTotal](https://www.virustotal.com). If your antivirus flags Prism, reporting it to the vendor as a false positive helps every other user too. Code signing is the real fix and is in progress (see [Code signing policy](#%EF%B8%8F-code-signing-policy)).

## ⌨️ Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd> + <kbd>K</kbd> | Command palette |
| <kbd>Alt</kbd> + <kbd>1</kbd> … <kbd>9</kbd> | Switch workspace |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>D</kbd> | New disposable tab |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>S</kbd> | Split view on/off |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>G</kbd> | Group tabs |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>Z</kbd> | Put other tabs to sleep |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>T</kbd> | Translate page |
| <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>N</kbd> | Notes on/off |
| <kbd>Ctrl</kbd> + <kbd>H</kbd> | History |

All shortcuts except workspaces can be reassigned in *Einstellungen → Funktionen*.
**Mouse gestures** (hold the right button and drag): ← back · → forward · ↑ new tab · ↓→ close tab · ↑↓ reload · ←↑ reopen closed tab.

## 🛠️ Building from source

**Requirements:** Windows 10/11 x64, about 60 GB of free disk space, [Inno Setup 6](https://jrsoftware.org/isinfo.php) for the installer. The first build takes 1–2 hours; later builds only recompile what changed.

```powershell
.\scripts\setup-toolchain.ps1 -SkipBootstrap   # 1. MozillaBuild
.\scripts\get-source.ps1                       # 2. Firefox ESR source (version from engine/ESR_VERSION)
.\scripts\setup-toolchain.ps1                  # 3. Compilers and SDKs (Mozilla bootstrap)
.\scripts\build-engine.ps1                     # 4. Apply branding + patches, compile prism.exe
.\scripts\package.ps1                          # 5. Add the Prism layer, build dist\Prism-Setup.exe
```

<details>
<summary><b>📁 Repository layout</b></summary>

| Path | Contents |
| --- | --- |
| `engine/` | Pinned ESR version, build options (`mozconfig`), branding and patches applied to the Firefox source |
| `config/` | Locked preferences (`prism.cfg`), enterprise policies and the chrome manifest |
| `ui/` | Prism interface: window features, start page, settings, setup, history |
| `branding/` | Logo source and generated icons |
| `scripts/` | Toolchain setup, build, packaging, installer and release scripts |

</details>

## 🔒 Privacy

Prism collects no data. It only connects to other systems when a feature you use needs it:

- 🌐 Websites you open and the search engine you choose (default: DuckDuckGo)
- 🔐 Encrypted DNS lookups via Mullvad DNS (changeable in the settings)
- 🧱 Filter list updates for uBlock Origin
- 🈯 Language models for translation, downloaded on first use
- 🧩 addons.mozilla.org and the Chrome Web Store, only when you open them or install an extension
- 🔄 GitHub, only when you check for updates or switch on automatic checks
- 🛡️ Firefox security services that send no personal data: Safe Browsing lists, certificate revocation checks, Wi-Fi login page detection and blocklists for harmful add-ons

## ✍️ Code signing policy

Prism releases are currently **unsigned**. An application for free code signing with the [SignPath Foundation](https://signpath.org) is pending; once approved, release binaries will be signed with: *Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org)*.

| Role | Members |
| --- | --- |
| Committers and reviewers | [@erikspinnler](https://github.com/erikspinnler) |
| Approvers | [@erikspinnler](https://github.com/erikspinnler) |

## 📜 License

Prism is licensed under the [Mozilla Public License 2.0](LICENSE), like the Firefox source code it is based on. Prism is an independent project and is not affiliated with or endorsed by Mozilla. *Firefox* is a trademark of the Mozilla Foundation.
