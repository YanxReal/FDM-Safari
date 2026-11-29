# Architecture

This document describes how the Safari port captures downloads and reaches Free Download Manager (FDM).

## Layers

```mermaid
flowchart TB
    subgraph Safari
        P[Web page]
        CS[Content scripts]
        BG[Extension service worker]
        HP[download-handoff.html]
    end

    subgraph App extension sandbox
        AH[SafariWebExtensionHandler]
        Q[(outbox / inbox)]
    end

    subgraph Container app
        BR[FDMBridgeDaemon]
        HP2[FDMNativeHostProcess]
    end

    subgraph FDM
        NH[wenativehost]
        APP[Free Download Manager 6]
    end

    P -->|click / submit| CS
    CS -->|runtime.sendMessage| BG
    P -->|DNR redirect| HP
    HP -->|runtime.sendMessage| BG
    BG -->|sendNativeMessage| AH
    AH <--> Q
    Q <--> BR
    BR <--> HP2
    HP2 <-->|stdio JSON frames| NH
    NH <-->|QLocalSocket| APP
```

## Capture paths

### 1. Content script

`Resources/src/js/fdmdownloadcatch.js` runs in every frame at `document_start`.

- Capture-phase `click` and `auxclick`.
- `submit` capture for forms.
- Detects:
  - HTML `download` attribute;
  - known file extensions (the same list used by DNR);
  - links/buttons whose visible text says download/descargar/etc. and whose
    path or query looks like a file endpoint.
- Builds an `fdm_download_url` message with URL, page URL, referrer, suggested
  name and optional URL-encoded POST body.
- The background gathers cookies with the `cookies` API and sends
  `create_downloads` with `catchedDownloads=1` and `waitResponse=1`.

If FDM rejects/cancels the task, the Safari path adds a temporary DNR allow rule
and opens the original URL so Safari can handle it without looping.

### 2. declarativeNetRequest

Safari has no blocking `webRequest`, but it supports DNR redirects. The
background installs dynamic rules after the native settings handshake:

- 62 rules, one per file extension. Each uses a small regex with case-insensitive
  character classes:
  `^https?://.*\.[zZ][iI][pP]([?#].*)?$`
- 10 query rules, lower and upper case for:
  `download=`, `dl=`, `attachment=`, `export=`, `filename=`.
- Every redirect action uses:
  `regexSubstitution: <extension-handoff-url>?url=\0`
  so the complete original URL is preserved.
- Only `main_frame` is matched. Subresources, XHR and media segments are not
  redirected.
- Rules are removed when capture is paused or FDM monitoring is disabled.

The URL is handed to an extension page, not to a local server, so the redirect
works offline and does not depend on a listening port.

### 3. Handoff page

`Resources/src/html/download-handoff.html` + `download-handoff.js`:

- parses the raw `?url=` substring (preserving `&` and nested query strings);
- asks the background to send the URL to FDM;
- shows “Sent to Free Download Manager” or the error;
- always offers **Open in Safari instead**;
- that button calls `fdm_handoff_bypass`, which installs a high-priority DNR
  `allow` rule for the exact URL, then navigates to it;
- the allow rule is removed after 15 seconds.

The allow rule is what prevents an infinite handoff loop when the user chooses
Safari or a site is in FDM's skip list.

### 4. Manual URL

The popup sends `fdm_download_manual` with an arbitrary `http(s)` URL. This is
the fallback for `Content-Disposition: attachment` responses whose URL has no
extension and no download-like query flag, which DNR cannot see before the
response.

## Native bridge

### Why the app extension is sandboxed

Safari/PlugInKit only registers a web extension whose appex has
`com.apple.security.app-sandbox`. The appex is therefore sandboxed and can only
access its own container.

### Why the container app is not sandboxed

The container app must:

1. execute FDM's `wenativehost` outside its own bundle;
2. connect to FDM's `QLocalSocket` in the user's temporary directory;
3. access the appex container queue.

App Sandbox blocks all three. A helper/LaunchAgent architecture could isolate
the host process, but the package would still contain a non-sandboxed
component. See [SECURITY.md](../SECURITY.md).

### Queue protocol

Paths inside the appex container:

```text
~/Library/Containers/org.freedownloadmanager.safari.Extension/Data/
  Library/Application Support/FDM-Safari-Bridge/
    outbox/   appex → container app
    inbox/    container app → appex
    state.json heartbeat: { alive, updated, pid, error? }
```

- The appex writes each request as a uniquely named `.json` file atomically.
- The container app polls every 120 ms and forwards messages to
  `wenativehost`.
- Messages from the host are written atomically to `inbox/` and drained by the
  appex poll.
- `state.json` is refreshed every second; if it is older than 5 seconds the
  appex treats the bridge as down and can relaunch the container app via
  `NSWorkspace`.

### Native host framing

`wenativehost` speaks Chrome native messaging on stdio:

```text
4-byte little-endian payload length
UTF-8 JSON object
```

The bridge validates each frame and forwards it unchanged. A handshake and
`query_settings` exchange were used to confirm the protocol against FDM
6.36.0.7128.

## Service worker generation

`Scripts/build_web_extension.sh` concatenates the source files in dependency
order into:

```text
FDM Safari Extension/Resources/dist/js/service_worker_safari.js
```

The Xcode shared scheme runs this script as a **Build pre-action**, so editing
`Resources/src/js` and pressing Run is enough. The generated file is the only
build artifact inside the web extension.

## Permissions

| Permission | Purpose |
|---|---|
| `cookies` | Read cookies for the URL handed to FDM |
| `webRequest` | Observe headers for video sniffer notifications |
| `declarativeNetRequest` | Redirect download-like main-frame URLs |
| `declarativeNetRequestWithHostAccess` | Allow redirects with host access |
| `nativeMessaging` | Reach the appex native handler |
| `contextMenus` | FDM link/page/selection/video menus |
| `activeTab`, `tabs` | Current tab, referrer and fallback navigation |
| `storage`, `alarms`, `scripting` | Settings, cleanup, context-menu scripts |

## Failure modes

- **Bridge down:** handoff page opens Safari instead; popup shows waiting.
- **FDM native host dies:** daemon restarts it every 2 seconds.
- **Native host unavailable:** background falls back to a browser tab with a
  DNR allow rule.
- **Service worker restarts:** context menus are rebuilt from scratch and the
  port reconnects; duplicate menu errors are avoided.
- **DNR rule update failure:** logged to the appex log; content-script capture
  still works.
