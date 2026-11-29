# Contributing to FDM Safari

Thanks for taking the time to improve the port. Please keep changes focused,
testable and Safari-specific.

## Before you start

1. Read [README.md](README.md) and [SECURITY.md](SECURITY.md).
2. Make sure Free Download Manager is installed at
   `/Applications/Free Download Manager.app`.
3. Use Xcode 27.2+ and open `FDM Safari.xcodeproj`; the shared scheme is
   **FDM Safari**.
4. Do not commit `Dist/` or `Reference/` (both are git-ignored).

## Development workflow

```bash
# regenerate the service worker if you do not build through the Xcode scheme
./Scripts/build_web_extension.sh

# Debug build
xcodebuild -project "FDM Safari.xcodeproj" \
  -scheme "FDM Safari" -configuration Debug \
  -derivedDataPath Build build

# checks
make check
```

The Xcode scheme has a Build pre-action that runs the worker generator, so
after editing `Resources/src/js` you can press Run again.

## Project rules

- **English extension UI only.** `FDM Safari Extension/Resources/_locales` must
  contain only `en`. Documentation may be English/Spanish.
- **Keep the Safari boundary explicit.** If a change needs a new entitlement,
  native helper or DNR permission, explain it in the PR and update
  `SECURITY.md` / `README.md`.
- **No silent capture regressions.** New capture paths must keep the
  “Open in Safari instead” fallback working and must not create redirect loops.
- **Do not remove the sandbox from the app extension.** Safari/PlugInKit
  requires `com.apple.security.app-sandbox` on the appex.
- **Do not commit generated releases.** Use GitHub Releases for
  `Dist/FDM-Safari-*.zip`.

## Pull requests

Include:

- what changed and why;
- macOS/Safari/Xcode versions tested;
- capture paths tested (DNR direct URL, click, form, fallback, pause/skip);
- screenshots for UI changes;
- any new limitations.

Before opening the PR:

```bash
make check
```

and verify both Debug and Release builds succeed in Xcode.

## Reporting bugs

Use the bug report template and include:

- macOS, Safari, Xcode and FDM versions;
- whether the extension is enabled and has “Always Allow on Every Website”;
- the URL type that failed (direct file, link, form, content-disposition);
- relevant lines from
  `~/Library/Containers/org.freedownloadmanager.safari.Extension/Data/Library/Application Support/FDM-Safari-Bridge/appex.log`.
