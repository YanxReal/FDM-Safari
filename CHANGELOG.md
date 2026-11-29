# Changelog

All notable changes to this port are documented here.

## [1.0.1] — 2026-11-29

### Fixed

- Popup could throw
  `TypeError: undefined is not an object (evaluating 'this.settings.browser')`
  when it was opened before the FDM native settings handshake completed.
  The popup now retries the settings, build-version and pause-state queries,
  waits for both settings and build version before showing the controls, and
  shows a loading state instead of crashing.
- Background settings responses now return `null` instead of `undefined` when
  the native host is not ready yet.

## [1.0.0] — 2026-11-29

Initial public release of the Safari port, based on the Free Download Manager
Chrome extension 3.3.14.

### Added

- Native FDM bridge: sandboxed appex ↔ non-sandboxed container app ↔
  `wenativehost` over validated Chrome native-messaging frames.
- `declarativeNetRequest` capture for 62 file extensions and the common
  `download=`, `dl=`, `attachment=`, `export=` and `filename=` query flags,
  including upper-case matching.
- Extension handoff page with the full original URL and “Open in Safari instead”
  using a temporary DNR allow rule.
- Click/middle-click/form capture with cookies, referrer, POST data and
  user-agent.
- Popup control panel: FDM status/version, auto-capture indicator, download
  current page, manual URL, pause and per-site skip.
- Support card in the Safari popup and container app: **Star on GitHub**,
  **Report an issue** and the public repository URL.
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
