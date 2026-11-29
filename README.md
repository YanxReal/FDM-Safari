# FDM Safari

**Unofficial Safari port of the Free Download Manager Chrome extension** — native FDM integration, declarative download capture, a handoff fallback page, and a fully buildable Xcode project.

[![macOS 27.2+](https://img.shields.io/badge/macOS-27.2%2B-black?logo=apple&logoColor=white)](#-requirements)
[![Safari 27.2](https://img.shields.io/badge/Safari-27.2-006CFF?logo=safari&logoColor=white)](#-requirements)
[![Xcode 27.2](https://img.shields.io/badge/Xcode-27.2-147EFB?logo=xcode&logoColor=white)](#-requirements)
[![Manifest V3](https://img.shields.io/badge/WebExtension-Manifest_V3-4285F4)](#-how-it-works)
[![Swift 5](https://img.shields.io/badge/Swift-5-F05138?logo=swift&logoColor=white)](https://swift.org)
[![Checks](https://github.com/YanxReal/FDM-Safari/actions/workflows/checks.yml/badge.svg)](https://github.com/YanxReal/FDM-Safari/actions/workflows/checks.yml)
[![GitHub stars](https://img.shields.io/github/stars/YanxReal/FDM-Safari?style=social)](https://github.com/YanxReal/FDM-Safari)
[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red.svg)](LICENSE)

> 🌐 **Language:** **English** | [Español](README.es.md)

[Overview](#-overview) • [Features](#-features) • [Screenshots](#-screenshots) • [How it works](#-how-it-works) • [Requirements](#-requirements) • [Download & install](#-download--install) • [Build from source](#-build-from-source) • [Project structure](#-project-structure) • [Safari limitations](#-safari-limitations) • [Troubleshooting](#-troubleshooting) • [Security](#-security) • [Roadmap](#-roadmap) • [Support](#-support) • [Contributing](#-contributing) • [License](#-license)

---

## Table of Contents

1. [Overview](#-overview)
2. [Features](#-features)
3. [Screenshots](#-screenshots)
4. [How it works](#-how-it-works)
5. [Requirements](#-requirements)
6. [Download & install](#-download--install)
7. [Build from source](#-build-from-source)
8. [Project structure](#-project-structure)
9. [Configuration](#-configuration)
10. [Safari limitations](#-safari-limitations)
11. [Troubleshooting](#-troubleshooting)
12. [Security](#-security)
13. [Roadmap](#-roadmap)
14. [Support](#-support)
15. [Contributing](#-contributing)
16. [License](#-license)
17. [Acknowledgements](#-acknowledgements)

---

## 🔭 Overview

FDM Safari brings the **Free Download Manager** browser integration to Safari. It keeps the original extension's toolbar, context menus, cookie handling and FDM native protocol, then adds Safari-specific capture paths for everything Safari does not expose natively.

Safari has no `downloads` API and no blocking `webRequest`. This port solves that with **declarativeNetRequest redirects**, **content-script click/form capture**, and a small **handoff page** that sends the original URL to FDM before Safari can start its own download.

Safari also does not let a web extension launch an external native host. The Xcode app therefore has two parts:

- a **sandboxed Safari app extension** (`FDM Safari Extension.appex`), which Safari registers and enables;
- a **non-sandboxed container app** (`FDM Safari.app`) that owns FDM's real `wenativehost` and exchanges messages with the app extension through a local file queue.

| | |
|---|---|
| 🧲 **Native FDM integration** | Real `wenativehost` process, cookies, referrer, POST data and user-agent |
| 🚦 **DNR download capture** | 62 file extensions + 10 query-flag rules, lower and upper case |
| 🖱️ **Click / form capture** | Links, middle-clicks, `download` attributes, download-text buttons and form POSTs |
| 🪄 **Handoff page** | Original URL + “Open in Safari instead” with a temporary DNR allow rule |
| 🎛️ **Popup control panel** | FDM status, “Download this page”, manual URL field, pause and per-site skip |
| 🧱 **Xcode-native** | Shared scheme, automatic web-worker pre-action, Debug/Release builds |
| 🇬🇧 **English UI** | Only `_locales/en` ships; extension-owned UI is always English |
| 🛡️ **Sandboxed appex** | Safari requires App Sandbox on the extension; the app is non-sandboxed by design |

> **Unofficial project.** Free Download Manager and its extension are property of FreeDownloadManager.ORG. This repository is an interoperability port, not an official FDM release. See [License](#-license) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

## ✨ Features

- **Automatic navigation capture.** `declarativeNetRequest` redirects download-like top-level navigations before Safari starts a download. Covers direct URLs, links, `window.open`, `location` and Safari's own “Download Linked File”.
- **Broad rule set.** 62 file extensions (`zip`, `dmg`, `pkg`, `exe`, `msi`, `apk`, `torrent`, `mp4`, `mkv`, `mp3`, `epub`, …) and the common `download=`, `dl=`, `attachment=`, `export=` and `filename=` query flags. Both lower-case and upper-case variants are installed.
- **Click, middle-click and form capture.** Content scripts catch HTML `download` links, download-like URLs, buttons whose text and path both advertise a download, and form submissions with their body preserved.
- **Handoff page.** Every DNR redirect lands on an extension page showing the original URL and an **Open in Safari instead** button. The button installs a temporary DNR allow rule for that URL so the fallback cannot loop.
- **Popup control panel.** Live FDM connection/version/auto-capture status, a “Download this page with FDM” action, a **manual URL** field, global pause and per-site skip.
- **Context menus.** The original FDM link/image/all/selection/page/video items, plus Safari-only **Download with FDM (Safari)** and **Download this page with FDM**.
- **Cookie consent.** Uses the same per-origin consent tab as the Chrome extension; no cookie snapshot is shared without approval.
- **Native FDM dialog.** Cookies, referrer, POST data and user-agent reach the same FDM add-download dialog used by the Chrome extension.
- **Resilient bridge.** Service-worker restarts are clean (duplicate context menus and the unsupported `alarms.create` callback are fixed), the app is relaunched automatically when needed, and the native host is restarted if it dies.
- **English extension UI.** Only `_locales/en` is shipped, so Safari's language cannot localize the extension.

---

## 📸 Screenshots

| Popup control panel | Download handoff |
|---|---|
| <img src="docs/images/popup.png" width="360" alt="FDM Safari popup" /> | <img src="docs/images/handoff.png" width="620" alt="FDM Safari download handoff" /> |

<p align="center">
  <img src="docs/images/container-app.png" width="520" alt="FDM Safari container app" />
</p>

The popup shows native-host status, FDM version, auto-capture state, the current-page action, a manual URL field, pause/skip controls, FDM options and the GitHub support buttons. The handoff page is what Safari shows instead of starting its own download. The container app starts the bridge and links to the same repository.

---

## 🧠 How it works

```mermaid
flowchart LR
    A[Safari page / link / form] -->|click, form or DNR redirect| B[WebExtension background]
    B -->|runtime.sendNativeMessage| C[Sandboxed SafariWebExtensionHandler]
    C <-->|outbox / inbox JSON files| D[Non-sandboxed container app]
    D -->|Chrome native-messaging frames| E[FDM wenativehost]
    E -->|QLocalSocket| F[Free Download Manager 6]
```

### Capture paths

1. **Content script** — intercepts likely downloads at click, middle-click and form-submit time, gathers cookies, and posts a `create_downloads` task to FDM.
2. **declarativeNetRequest** — for navigations that never reach a click handler (typed URLs, JavaScript navigation, native “Download Linked File”), Safari redirects the request to `download-handoff.html?url=…` before the download starts.
3. **Handoff page** — an extension page parses the original URL, asks the background to send it to FDM, and offers a one-click Safari fallback.
4. **Manual URL** — the popup can submit any `http(s)` URL to FDM when Safari hides the response behind `Content-Disposition` and the URL has no usable hint.

### Why the container app is not sandboxed

The container app must:

- execute `/Applications/Free Download Manager.app/Contents/MacOS/wenativehost`;
- connect to FDM's `QLocalSocket` in the user's temporary directory;
- read/write the app extension's container queue.

App Sandbox blocks all three. Sandboxing the container app would break the handshake, settings, cookies and `create_downloads`; only a basic URL handoff would remain. The **app extension is sandboxed** because Safari/PlugInKit requires it. See [SECURITY.md](SECURITY.md) for the full boundary.

### Native bridge

The app extension runs in Safari's sandbox and cannot spawn FDM's host. It writes requests to an outbox inside its own container; the non-sandboxed container app reads them, forwards Chrome-framed JSON to `wenativehost`, and writes replies to an inbox. The container app is auto-relaunched by the extension if it is not running.

---

## 📦 Requirements

| Requirement | Version | Notes |
|---|---|---|
| **macOS** | 27.2+ | Tested on macOS 27.2.1 |
| **Safari** | 27.2+ | Tested with Safari 27.2; DNR redirect requires modern Safari |
| **Xcode** | 27.2+ | Project uses the Xcode 27 project format |
| **Free Download Manager** | 6.36+ | Expected at `/Applications/Free Download Manager.app`; tested with 6.36.0 |
| **Node.js** | 18+ | Only for `node --check` / CI checks |
| **Architecture** | arm64 | Current FDM `wenativehost` is arm64 |

> `wenativehost` is looked up at the path above. If FDM lives elsewhere, update `fdmHostPath` in `FDM Safari Extension/FDMHostBridge.swift`.

---

## 📥 Download & install

Grab the latest build from [Releases](https://github.com/YanxReal/FDM-Safari/releases/latest):

| Asset | Use |
|---|---|
| `FDM-Safari-3.3.15-macOS.zip` | Portable app bundle — unzip and move `FDM Safari.app` to `/Applications` |
| `SHA256SUMS.txt` | Optional checksum file attached to the release |

1. Unzip the release and move **FDM Safari.app** to `/Applications`.
2. Open the app once. It starts the native bridge and shows Safari extension instructions. You can close the window; the bridge stays running.
3. In Safari, open **Settings → Extensions** and enable **Free Download Manager**.
4. Set website access to **Always Allow on Every Website** so DNR redirects and content scripts work everywhere.
5. Click the FDM toolbar button to open the popup.

### Gatekeeper

The local build is signed with Apple Development, not notarized. If macOS blocks the first launch:

```bash
xattr -cr "/Applications/FDM Safari.app"
open "/Applications/FDM Safari.app"
```

If Safari does not list the extension, quit and reopen Safari or register the appex:

```bash
pluginkit -a "/Applications/FDM Safari.app/Contents/PlugIns/FDM Safari Extension.appex"
```

Then reopen **Settings → Extensions**. For ad-hoc development builds, Safari also has **Settings → Developer → Allow unsigned extensions**.

---

## 🚀 Build from source

```bash
git clone https://github.com/YanxReal/FDM-Safari.git
cd FDM-Safari
open "FDM Safari.xcodeproj"
```

Select the **FDM Safari** scheme and press **Run**. The shared scheme has a **Build pre-action** that regenerates the web-extension service worker automatically.

### Command line

```bash
# optional: rebuild the service worker by hand
./Scripts/build_web_extension.sh

# Debug build
xcodebuild -project "FDM Safari.xcodeproj" \
  -scheme "FDM Safari" \
  -configuration Debug \
  -derivedDataPath Build build

# Release app + zip in Dist/
./Scripts/package_release.sh
```

Or use the `Makefile`:

```bash
make build      # Debug build
make release    # Release + Dist/FDM-Safari-3.3.15-macOS.zip
make check      # rebuild worker + node syntax check
make open       # open the Xcode project
```

The project is configured with `DEVELOPMENT_TEAM = 36ZZP8X3F5` and automatic signing. Change the team in **Signing & Capabilities** if you use another Apple account.

---

## 🗂️ Project structure

```
FDM Safari.xcodeproj          Xcode project + shared “FDM Safari” scheme
FDM Safari/                   macOS container app (Swift, non-sandboxed)
FDM Safari Extension/         Safari app extension (Swift, sandboxed)
  Resources/                  Web extension source: manifest, HTML, CSS, JS, assets, _locales
Scripts/
  build_web_extension.sh      Concatenates Resources/src/js into the service worker
  package_release.sh          Release build + Dist/ app and zip
Tools/
  nativehost_probe.swift      Standalone native-host protocol probe
docs/
  architecture.md             Deep dive: capture paths, bridge, sandbox boundary
  images/                     README screenshots
Dist/                         Generated release output (git-ignored)
Reference/                    Local-only original Chrome extension (git-ignored)
```

The web extension lives directly in `FDM Safari Extension/Resources`, so Xcode shows the actual manifest, scripts, pages, assets and locale. The only generated file is `Resources/dist/js/service_worker_safari.js`; the shared scheme rebuilds it automatically.

---

## ⚙️ Configuration

| Setting | Where | Default |
|---|---|---|
| FDM native host path | `FDM Safari Extension/FDMHostBridge.swift` | `/Applications/Free Download Manager.app/Contents/MacOS/wenativehost` |
| App bundle ID | Xcode target **FDM Safari** | `org.freedownloadmanager.safari` |
| Appex bundle ID | Xcode target **FDM Safari Extension** | `org.freedownloadmanager.safari.Extension` |
| Development team | Xcode target settings | `36ZZP8X3F5` |
| Extension language | `Resources/_locales/en` | English |
| DNR rule set | `Resources/src/js/safari_dnr.js` | 62 extensions + 10 query rules |
| Capture limits | FDM settings → Browser integration | Same as FDM |

The bridge derives the appex container path from the bundle identifier, so changing bundle IDs keeps the queue working as long as the appex ends in `.Extension`.

---

## ⚠️ Safari limitations

Safari's extension surface is smaller than Chromium's. The port is honest about the remaining gaps:

- **No `downloads` API and no blocking `webRequest`.** Once Safari has started a download it cannot be cancelled by an extension. DNR and content scripts prevent the vast majority of cases.
- **Content-Disposition without a URL hint.** A response with `Content-Disposition: attachment` on a URL with no file extension and no `download`/`dl`/`attachment`/`export`/`filename` query flag is invisible to DNR. Use the popup's **manual URL** field for that case.
- **No `HttpOnly` cookies.** Safari does not expose them; FDM receives the cookies Safari makes available.
- **No notifications API.** The cookie consent tab opens directly instead of showing a notification.
- **Synthetic clicks are protected.** Safari may refuse to toggle an extension via automation. Enable the extension manually in Settings.
- **Not App Store-ready.** The container app is intentionally non-sandboxed to execute FDM's host. This is a local/Developer ID build.

---

## 🧰 Troubleshooting

| Symptom | Fix |
|---|---|
| **Extension not listed in Safari** | Quit and reopen Safari; run `pluginkit -a` with the appex path; check **Settings → Extensions** |
| **“FDM is not connected”** | Open `/Applications/FDM Safari.app` once; confirm FDM is installed at the expected path; reopen the popup |
| **Downloads still open in Safari** | Use the popup manual URL or the **Download with FDM (Safari)** context menu; content-disposition URLs without hints cannot be seen by DNR |
| **Popup says “Waiting for FDM native host…”** | Open the container app, check the appex log at `~/Library/Containers/org.freedownloadmanager.safari.Extension/Data/Library/Application Support/FDM-Safari-Bridge/appex.log` |
| **Duplicate FDM entries in Safari** | A build copy is still registered. Run `pluginkit -r` on old `.appex` paths and keep only `/Applications/FDM Safari.app` |
| **Xcode signing error** | Select your team in **Signing & Capabilities** for both targets; the project ships with team `36ZZP8X3F5` |
| **Service worker out of date after editing JS** | The scheme pre-action should rebuild it; or run `./Scripts/build_web_extension.sh` |
| **Gatekeeper blocks the app** | `xattr -cr "/Applications/FDM Safari.app"` |

---

## 🔐 Security

- **No network server.** The bridge uses local files inside the app extension container and stdio to FDM's native host.
- **No credentials stored.** Cookies are read from Safari only when a download is handed to FDM; the extension does not persist them.
- **Sandboxed extension.** Safari requires App Sandbox on `FDM Safari Extension.appex`; it can only access its own container.
- **Non-sandboxed container app.** Required to execute FDM's `wenativehost` and connect to its local socket. It does not listen on any port.
- **Cookie consent.** Native cookie requests from FDM go through a per-origin consent tab before a snapshot is shared.
- **Upstream code is third-party.** FDM and its extension are property of FreeDownloadManager.ORG. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Report security issues privately as described in [SECURITY.md](SECURITY.md).

---

## 🗺️ Roadmap

- [ ] Optional native macOS notification when a download is handed to FDM.
- [ ] Additional capture heuristics for download buttons with unusual URLs.
- [ ] Automated macOS CI build (signed/notarized release pipeline).
- [ ] Installation/uninstallation helper for the appex registration.
- [ ] More granular per-site controls from the popup.
- [ ] Investigate a fully sandboxed helper architecture without losing native FDM features.

---

## 💛 Support

FDM Safari is a free, unofficial port maintained in spare time. If it saves you
time:

- ⭐ **Star the repository:** [github.com/YanxReal/FDM-Safari](https://github.com/YanxReal/FDM-Safari)
- 🐛 **Report a bug:** [open an issue](https://github.com/YanxReal/FDM-Safari/issues/new/choose)
- 📣 **Share it** with another Safari + FDM user.

The Safari popup and the container app both include these links. There is no
paid tier and no donation requirement. See [SUPPORT.md](SUPPORT.md).

## 🤝 Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.

- Keep the extension-owned UI English (`_locales/en` only).
- Do not commit `Dist/` or `Reference/`.
- Run `make check` and a clean Xcode Debug/Release build before submitting.
- Keep the Safari limitations and security model accurate.

---

## 📄 License

**Proprietary — All Rights Reserved.** The original Swift bridge, scripts, documentation and project files are © 2026 Yanx. No rights are granted to the upstream Free Download Manager extension code, assets or application; those remain property of FreeDownloadManager.ORG.

See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). This is an unofficial interoperability project and is not affiliated with or endorsed by FreeDownloadManager.ORG.

---

## 🙏 Acknowledgements

- **FreeDownloadManager.ORG** for Free Download Manager and its native messaging host.
- **Apple / WebKit** for Safari Web Extensions, `declarativeNetRequest` and `SFSafariWebExtensionHandler`.
- **REA** for static analysis of the original JavaScript bundle and `wenativehost`.
- The original FDM extension authors and translators.

---

## 🔬 Technical notes

The original Chrome extension was inspected with REA:

- JavaScript application analysis: `ev_c79fcac203081caf50216113d42c6659f37ef25f04693f1380ae72d85d373307`
- `wenativehost` Mach-O overview: `ev_9a35fe26d1e9c60923986a881993ddba822eed34fc2dd76bd372b96923f0e82f`

The host protocol was confirmed by spawning `wenativehost` with a Chrome extension origin and exchanging length-prefixed JSON handshake/`query_settings` frames; FDM answered with `6.36.0.7128`. See [docs/architecture.md](docs/architecture.md) for details.
