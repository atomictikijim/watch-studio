# Watch Studio — Windows App Plan

The browser prototype becomes a normal Windows program: a window you open, no server, no address bar, with **Save as…** dialogs for the dial spec and artwork, and a standard installer. The watch-building and dial-design work already done carries over; what changes is how it is delivered, where files go, and how settings are stored.

## What v1 must do

| Area | v1 scope |
| --- | --- |
| Build planner | Same catalogue, compatibility checks, parts list and presets as the prototype — offline, no internet needed |
| True-scale preview | Same SVG view, 1 unit = 1 mm, drag to set the time |
| Dial designer | Same controls plus logo upload, live true-scale preview |
| Exports | **Save dial spec (.txt)** and **Save artwork (.svg)** through the Windows save dialog; copy spec to clipboard |
| Saved work | The current build and dial survive closing the app |
| Install | One `.exe` installer, per-user install, Start-menu and desktop shortcuts, no admin prompt |
| Updates | Manual for v1 (download a newer installer); automatic updates are a later phase |

Deliberately **not** in v1: accounts, cloud sync, a parts shop, native printing, multiple projects, macOS/Linux installers. Those are listed as phases rather than built now.

## Stack: Electron + electron-builder

The prototype is plain HTML, CSS, SVG and JavaScript with no build step and no dependencies. Electron wraps exactly that in Chromium, so the renderer runs unchanged and the 67 existing checks still describe the product. Downloads come from the **electron-builder** config as an NSIS installer.

Alternatives considered and why not now:

- **Tauri 2** — a far smaller binary (~10 MB versus ~90 MB installed) and it also reuses the HTML renderer, but building it needs the Rust toolchain on every machine, and the Windows WebView2 dependency adds a support case for non-technical users. Good candidate for a v2 diet if installer size matters.
- **.NET WPF or WinUI 3** — the most "native" result, real Windows controls, trivial signing story. It means rewriting the whole renderer in C#/XAML and re-doing all the millimetre SVG work; not justified while the design is still moving.
- **PWA / installed website** — no installer, but file export and offline storage stay browser-flavoured and it does not feel like a Windows app.

## Architecture

```
watch-studio-win/
  package.json            scripts, pinned tooling, electron-builder config
  src/main/main.js        window, menu, save dialogs, window-state memory
  src/main/preload.js     the only bridge: window.desktop.saveFile / onMenu
  src/renderer/           the app itself (catalog, engine, dial, app, styles)
  build/icon.png          app and installer icon source
  dist/                   installer output (generated, not committed)
```

Three layers, with a hard rule: **the renderer never touches the filesystem**. It asks the bridge to save a blob of text; the main process owns the dialog and the write.

- **Main** — creates the window (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`), builds the menu, handles `file:save`, remembers window size and position in `%APPDATA%\Watch Studio\window-state.json`, and enforces a single running copy (opening the shortcut again focuses the existing window).
- **Preload** — exposes a small, fixed surface: `desktop.saveFile({ name, content, kind })`, `desktop.onMenu(handler)`, `desktop.loadState()`, `desktop.saveState(text)` and `desktop.flushState(text)`. No Node objects cross into the page.
- **Renderer** — the current app, plus a small patch: `downloadText()` prefers `window.desktop.saveFile()` when present and falls back to the browser download path, so the same files still work in a plain browser for development.
- **Menu** — File → Export dial spec… (Ctrl+E) and Export dial artwork… (Ctrl+Shift+E) forward to the same buttons in the designer; Edit and View are the standard roles; Help → About shows the version.

Saved state is written by the main process to `%APPDATA%\Watch Studio\build-state.json` on every change, so a hard kill cannot lose the last one; it is the only copy of the build. A JSON project file (save/open a named build, share it with a maker) is the natural next step but needs a format decision, so it is phase 3.

## Windows details that matter

- **Installer**: NSIS, per-user (`perMachine: false`), choose-install-folder allowed, desktop shortcut optional, `appId studio.watch.app`. Builds `Watch-Studio-Setup-0.1.0.exe`.
- **Architecture**: x64 first; arm64 is one config line and adds a second artefact.
- **SmartScreen**: an unsigned installer shows "Windows protected your PC" until it earns reputation. Options: (a) accept it and document "More info → Run anyway", (b) buy an OV/EV code-signing certificate, (c) publish through the Microsoft Store. Signing needs a certificate the project does not have yet.
- **Offline first**: everything (catalogue, dial engine, fonts fall back to system) ships in the package. No network calls at runtime.
- **True scale on screen**: 1 mm is drawn as 1 CSS pixel at 100% zoom; Windows display scaling changes that. v1 keeps the on-screen preview as a proportional guide, and the exported SVG is the authority for real size. A "check scale with a ruler" calibration screen is a nice v1.1 addition if measuring on screen turns out to matter.
- **Printing**: not in v1. When added, print the SVG at 100% ("actual size"), never "fit to page" — the proof sheet already carries its Ø callout.
- **File locations**: exports default to `Documents` with a maker-friendly name (`dial-aurora.svg`, `dial-spec-aurora.txt`). Nothing is written without the user picking a place.

## Phases and acceptance

**Phase 0 — scaffold (done)**
Project skeleton, main/preload/renderer split, save dialog wiring, menu, icon, build config, syntax checks. *Acceptance: files are in place and every JavaScript file parses; the app is not yet booted on Windows from this machine.*

**Phase 1 — first runnable build**
`npm install`, run under Electron on a Windows machine, check: window opens at the saved size, all builds render, logo upload works, Save dialogs write a valid SVG and spec, state survives restart, menu accelerators fire, single-instance focus works. *Acceptance: a signed-off manual checklist on Windows 11.*

**Phase 2 — installer**
`npm run dist`, install per-user, launch from the shortcut, uninstall cleanly, confirm `%APPDATA%` handling and no leftover processes. *Acceptance: installer runs on a clean Windows 11 VM without admin rights.*

**Phase 3 — projects and sharing**
A `.watchbuild` JSON file holding the build and dial design (logo embedded), File → Open/Save, drag-and-drop onto the window, and a "send to maker" bundle (SVG + spec + logo file) in one folder or zip.

**Phase 4 — maker workflow**
Per-maker presets in the spec (print-on-dial versus made-to-order templates), a Pantone/RAL swatch picker instead of nearest-match text, feet diagrams for Miyota/ST19 once a holder drawing is supplied, and a proof checklist that can be ticked and exported.

**Phase 5 — polish and distribution**
Code signing, arm64, auto-update via `electron-updater`, Windows 11 accent/dark-mode alignment, and a crash log the user can attach to an email.

## Risks

- **Installer size** (~90–120 MB) — the price of shipping Chromium. Fine for a desktop tool; revisit Tauri only if size or memory becomes a complaint.
- **Unsigned builds** trigger SmartScreen; plan the certificate before a public release.
- **Renderer duplication** — the desktop project currently carries its own copy of the six app files. Once the desktop build is the primary product, the browser copy should become the demo or be removed, so there is one source of truth.
- **Electron upgrades** — major versions land roughly every eight weeks; pin one, move deliberately, and re-run the renderer checks after each bump.

## Status of the scaffold

Scaffolded: `package.json` (Electron 45.6.1 / electron-builder 26.18.0 pinned, NSIS config), main process, preload bridge, renderer copy with the save-dialog patch, File-menu exports, icon source (512 px) and a lockfile. Offline checks: every JavaScript file parses, the lockfile installs, and a stubbed-Electron smoke test boots the main process and passes 20 checks (window security flags, menu, save handler sanitiser, text and SVG writes, refusal of unknown kinds, bridge exposure, renderer CSP). The renderer itself passes 67 dial/spec checks, including the Pantone/RAL block and dial-feet positions.

Not verified yet: no Windows runtime has booted the app, so no `.exe` has been produced or installed, and the first-run checklist below has only been reasoned about, not walked through.

## Installing on your PC — first run

The app is unsigned and not yet packaged, so the installer is built on your own PC from the project in this bundle.

**Part A — get it installed (about 10 minutes)**

1. Extract this bundle to a folder you can find again, e.g. `Documents\Watch Studio`. Extract the inner `watch-studio-win` folder too — it already contains the project.
2. Install **Node.js LTS**: open https://nodejs.org, download the LTS Windows installer (`.msi`), run it and accept the defaults. Do not tick any extra build tools.
3. Open the `watch-studio-win` folder and double-click **SETUP-WINDOWS.bat**. A black window runs two steps (downloading tools, then building the installer) and opens the `dist` folder when it finishes. First run takes a few minutes.
4. In `dist`, double-click **Watch-Studio-Setup-0.1.0.exe**. Windows may show "Windows protected your PC" because the installer is unsigned: click **More info → Run anyway**.
5. In the wizard: choose **Only for me**, keep or change the folder, tick **Create a desktop shortcut**, then **Install**. Launch it from the desktop shortcut or Start menu → **Watch Studio**.

**Part B — what to check the first time it opens**

1. A dark window titled **Watch Studio** appears at about 1440 × 900, with five build buttons (Diver, Dress, GMT, Chrono, Daytona), the parts tray on the left, the watch in the middle, and Build / Fit check on the right.
2. Drag a finger around the watch face: hour and minute hands follow, the `10:10` label at the top right changes. **Set 10:10** puts it back.
3. Click **GMT** then **Chrono**: the watch, hands and bezel change; Fit check reads *Everything on the bench fits — about … mm thick on the wrist*; the parts list total updates.
4. Open the **Dial** tab → **Design your own dial**: the designer opens with a live true-scale preview. Change the colour, finish and indices, type a name, and upload a logo (SVG under 800 KB, or PNG/JPG under 1.2 MB).
5. **Save spec…** → a Windows save dialog opens in **Documents** with `dial-spec-….txt`. Save it and open it in Notepad. It must contain DESIGN, **COLOUR REFERENCES** (Pantone + RAL lines), LOGO, FIT, **DIAL FEET** (12:08 / 12:38 and 12:12 / 12:42 with angles), ARTWORK, BUDGET GUIDE and CONFIRM BEFORE PRODUCTION.
6. **Save SVG…** → save the `.svg` and double-click it: it opens in Edge as a white proof sheet, true-scale dial, dashed trim and centre-hole guides, numbered foot marks, Ø callout underneath.
7. **Use this dial** → the designer closes, the parts list shows the dial as `quote`, and the total reads `$… + dial quote`.
8. Close the window and reopen from the shortcut: the same build and dial are still there, and the window returns at the size you left it.
9. Press **Ctrl+E**: the File menu's spec export fires (opening the designer first if it was closed) and asks where to save.
10. Start Watch Studio a second time while it is open: the existing window comes to the front instead of a second one opening. **Help → About** shows version 0.1.0.

**If something goes wrong**

- *SETUP-WINDOWS.bat says Node.js is not installed* — install Node LTS, then double-click the `.bat` again.
- *A red npm error appears* — copy the last ~20 lines; delete the `node_modules` folder before retrying.
- *SmartScreen blocks the installer* — More info → Run anyway. This disappears only once the installer is code-signed.
- *The window is blank* — View → Force Reload; check View → Toggle Developer Tools → Console.
- *Just want a look without installing* — after step 2, open the `watch-studio-win` folder in File Explorer's address bar, type `cmd` and press Enter, then run `npm install` once and `npm start` thereafter. That launches the same app without the installer until you close the console window.
