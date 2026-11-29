# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| 3.3.15 Safari port | ✅ |
| Older builds | ❌ |

## Reporting a vulnerability

Please **do not** open a public issue for a security problem.

Send a private report to the repository owner through GitHub's **Security →
Report a vulnerability** tab, or contact the maintainer listed on the GitHub
profile. Include:

- the affected version/build;
- macOS and Safari versions;
- steps to reproduce;
- impact and any suggested fix;
- whether the issue involves the app extension, the container app, the native
  bridge, DNR rules or FDM's own native host.

You should receive an acknowledgement within a few days. Please allow time for
a fix before public disclosure.

## Security model

- **Safari app extension:** sandboxed. It can access only its own container and
  uses `runtime.sendNativeMessage` to reach the containing app extension.
- **Container app:** intentionally **not sandboxed**. It must execute FDM's
  existing `wenativehost`, connect to FDM's local `QLocalSocket`, and read/write
  the app extension's bridge queue. It does not listen on any network port.
- **Bridge:** local JSON files in the app extension container plus stdio to
  `wenativehost`. No remote service, account or cloud storage is involved.
- **Cookies:** read from Safari only when a download is handed to FDM. Native
  requests from FDM go through the per-origin cookie consent tab before a
  snapshot is shared. The extension does not persist cookies.
- **Network:** downloads are performed by the installed FDM application, not by
  the extension.
- **Third-party code:** Free Download Manager and its extension are property of
  FreeDownloadManager.ORG. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Known limitations (not vulnerabilities)

- Safari cannot cancel a download that has already started.
- Safari does not expose `HttpOnly` cookies.
- `Content-Disposition` downloads with no URL hint cannot be detected by DNR;
  use the manual URL field.
- The container app is non-sandboxed by design. This build is for local /
  Developer ID use, not the Mac App Store.
