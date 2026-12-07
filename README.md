# Watch Studio — handover bundle

This bundle is everything about the Watch Studio desktop app: the plan, the source project and one complete set of sample dial exports. Drop the zip into a Code Project and the work can continue there.

## What's inside

```
PLAN.md                        the Windows app plan: scope, stack, architecture, phases, risks, first-run steps
watch-studio-win/              the Electron app (source of truth for the desktop build)
  SETUP-WINDOWS.bat            double-click on Windows: installs tooling, builds the installer, opens the output folder
  package.json                 Electron 45.6.1 + electron-builder 26.18.0, NSIS config, npm scripts
  src/main/main.js             window, menu, save dialogs, window-state memory, single-instance lock
  src/main/preload.js          the only bridge exposed to the page: saveFile / onMenu
  src/renderer/                the app: catalog.js, engine.js, dial.js, app.js, index.html, styles.css
  build/icon.png               512 px app/installer icon source
  package-lock.json            pinned dependency tree
sample-dial-exports/
  aurora-dial.svg              exported dial artwork (true scale, 1 unit = 1 mm, dashed trim/hole guides, numbered foot marks)
  aurora-dial-spec.txt         the written specification that goes with it (Pantone/RAL references, feet positions, etc.)
  aurora-dial-export.png       raster preview of the same dial
  meridian-mark.svg            the sample logo mark used on the dial
```

## Requirements

- Windows 10/11 (x64) to run and package the app. Node.js LTS, installed from nodejs.org.
- Nothing else. The app is offline-first; there are no runtime network calls and no server.

## Run it

Quick look without installing: in `watch-studio-win`, run `npm install` once, then `npm start`.
Installed app: double-click `SETUP-WINDOWS.bat`, then run `dist\Watch-Studio-Setup-0.1.0.exe`.

Step-by-step instructions and the first-run checklist are in `PLAN.md` under "Installing on your PC — first run".

## State of the work

- Renderer: 67 automated checks pass (dial design, spec text, Pantone/RAL nearest-match, dial feet at 12:08/12:38 and 12:12/12:42, SVG export).
- Desktop shell: 20 checks pass against a stubbed Electron (window security flags, menu, save-handler filename sanitiser, text and SVG writes, refusal of unknown kinds, bridge exposure, renderer CSP).
- Every JavaScript file parses and the lockfile installs.
- **Not yet done:** the app has never been launched on Windows, and no installer has been produced or tested. That is Phase 1/2 in `PLAN.md`. The first real boot is the next task.

## Known limitations

- The installer is unsigned, so Windows SmartScreen will warn on first run ("More info → Run anyway").
- On-screen scale is proportional only; the exported SVG is the authoritative real size.
- Miyota 9015 / ST1901 / VK63 dial-feet positions are not published, so the spec states the foot count and defers to the maker's holder drawing (VK63 has no feet).
- Pantone/RAL values are nearest-match suggestions; the spec tells the maker to match a physical swatch.
- The desktop project carries its own copy of the renderer files. Keeping the browser prototype and this copy in sync is a known duplication risk (see Risks in `PLAN.md`).
