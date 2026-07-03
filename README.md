# TPG Skills — Desktop App

A Windows desktop client (Electron + React) for the TPG Skills registry. It reuses
the same logic as the `tpg` CLI via the shared [`@tpg/core`](../core) package, so
both clients speak to the identical WordPress REST API and share the same
`%APPDATA%\tpg\config.json` (log in once, both work).

## Architecture

```
core/  ── shared logic (api, installer, archive, manifest, config, hash) ──┐
                                                                            ├─► used by both
cli/   ── the tpg command (unchanged)                                       │
desktop/                                                                    ┘
  src/main/      Node/main process — window + IPC handlers over @tpg/core
    index.ts     hardened BrowserWindow (contextIsolation, sandbox, no nodeIntegration)
    ipc.ts       ipcMain.handle wrappers (auth, skills, resolve, install, projects…)
    projects.ts  desktop-only project registry (projects.json)
  src/preload/   contextBridge → typed window.tpg
  src/shared/    api.ts — the main⇄preload⇄renderer type contract
  src/renderer/  React UI (project sidebar, site/login, remote browser, installed view)
```

All privileged work (filesystem, network, archive extraction) runs in the main
process. The renderer is sandboxed and reaches the backend only through the preload
bridge. `@tpg/core` and its pure-JS deps are **bundled** into the main process, so
the packaged app is self-contained.

## Model

- **Multi-project:** add project folders via the native picker; skills install into
  each project's `skills/` folder with its own `.tpg-installed.json` — the same
  layout the CLI produces (so `tpg list` in that folder is cross-compatible).
- **Multi-site:** switch the active backend site and log in per site.

## Develop

From this folder (or use the `desktop:*` scripts at the repo root):

```bash
npm run dev         # electron-vite dev server + window (HMR)
npm run typecheck   # tsc for main/preload (node) and renderer (web)
npm run build       # bundle main/preload/renderer into out/
```

## Package (Windows)

```bash
npm run pack        # unpacked app → release/win-unpacked/ (fast sanity build)
npm run dist        # NSIS installer + portable exe → release/
```

Produces:
- `release/TPG Skills-<version>-Setup.exe` (NSIS installer)
- `release/TPG Skills-<version>-portable.exe`

> **POC note:** builds are **unsigned**. On first launch Windows SmartScreen shows an
> "unknown publisher" warning — choose *More info → Run anyway*. Add an Authenticode
> certificate (and later `electron-updater`) before wider distribution.

## Not yet included (future)
Code signing / notarization, auto-update, macOS/Linux targets (the code is
platform-agnostic — a later `electron-builder` target change), and skill publishing
(remains an admin function in the WordPress plugin).
