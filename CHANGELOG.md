# Changelog

All notable changes to this port are documented here.

## [3.3.16] — 2026-11-29

### Fixed

- Container app window was too small. It now opens at **760 × 820** with a
  **640 × 700** minimum, and the support card uses the extra width.
- Version alignment for the app, appex and Safari extension (`3.3.16`).

## [3.3.15] — 2026-11-29

### Added

- Support card in the Safari popup: **Star on GitHub**, **Report an issue** and
  the public repository URL.
- Matching support section in the container app, with native `NSWorkspace`
  opening of the repository and issue tracker.
- Bilingual README support section, `SUPPORT.md`, stars badge and release
  metadata for the public GitHub repository.

### Changed

- Port version bumped to **3.3.15** (still based on upstream FDM extension
  3.3.14).
- Release asset and package script now use `FDM-Safari-3.3.15-macOS.zip`.

## [3.3.14] — 2026-11-29

### Added

- Safari port of the Free Download Manager Chrome extension (upstream 3.3.14).
- Native FDM bridge: sandboxed appex ↔ non-sandboxed container app ↔
  `wenativehost` over validated Chrome native-messaging frames.
- `declarativeNetRequest` capture for 62 file extensions and the common
  `download=`, `dl=`, `attachment=`, `export=` and `filename=` query flags,
  including upper-case matching.
- Extension handoff page with full original URL and “Open in Safari instead”
  using a temporary DNR allow rule.
- Click/middle-click/form capture with cookies, referrer, POST data and
  user-agent.
- Popup control panel: FDM status/version, auto-capture indicator, download
  current page, manual URL, pause and per-site skip.
- Safari-only context menus: “Download with FDM (Safari)” and “Download this
  page with FDM”.
- English-only extension locale (`_locales/en`).
- Xcode shared scheme with automatic web-extension worker pre-action.
- `Scripts/package_release.sh`, `Makefile`, GitHub checks workflow, docs and
  bilingual README (EN/ES).

### Fixed

- Duplicate context-menu creation after service-worker restarts.
- Unsupported `alarms.create` callback on Safari.
- Safari appex registration by keeping App Sandbox on the extension and the
  container app outside the sandbox (required to execute FDM's native host).
- Stale plugin registrations from local build directories.
- Swift capture warnings in the bridge.

### Known limitations

- Safari cannot cancel an already-started download.
- `Content-Disposition` downloads with no URL hint must use the manual URL
  field.
- Safari does not expose `HttpOnly` cookies.
- No `notifications` API; cookie consent opens a tab.
- Container app is non-sandboxed by design; not App Store-distributable.
