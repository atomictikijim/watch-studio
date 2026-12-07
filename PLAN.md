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

The prototype is plain HTML, CSS, SVG and JavaScript with no build step and no dependencies. Electron wraps exactly that in Chromium, so the renderer runs unchanged: the 43 fit checks load its `catalog.js` and `engine.js` directly, and the 93 window checks drive the same renderer inside Electron (`npm test` runs both). Downloads come from the **electron-builder** config as an NSIS installer.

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

- **Installer**: NSIS, per-user (`perMachine: false`), choose-install-folder allowed, desktop shortcut optional, `appId studio.watch.app`. Builds `Watch-Studio-Setup-<version>.exe` — `Watch-Studio-Setup-0.11.0-beta.1.exe` at this version. The app is in beta, so versions carry a `-beta.N` suffix and releases are marked prerelease; see `RELEASING.md`.
- **Architecture**: x64 first; arm64 is one config line and adds a second artefact.
- **SmartScreen**: an unsigned installer shows "Windows protected your PC" until it earns reputation. Options: (a) accept it and document "More info → Run anyway", (b) buy an OV/EV code-signing certificate, (c) publish through the Microsoft Store. Signing needs a certificate the project does not have yet.
- **Offline first**: everything (catalogue, dial engine, fonts fall back to system) ships in the package. No network calls at runtime.
- **True scale on screen**: 1 mm is drawn as 1 CSS pixel at 100% zoom; Windows display scaling changes that. v1 keeps the on-screen preview as a proportional guide, and the exported SVG is the authority for real size. A "check scale with a ruler" calibration screen is a nice v1.1 addition if measuring on screen turns out to matter.
- **Printing**: not in v1. When added, print the SVG at 100% ("actual size"), never "fit to page" — the proof sheet already carries its Ø callout.
- **File locations**: exports default to `Documents` with a maker-friendly name (`dial-aurora.svg`, `dial-spec-aurora.txt`). Nothing is written without the user picking a place.

## Phases and acceptance

**Phase 0 — scaffold (done)**
Project skeleton, main/preload/renderer split, save dialog wiring, menu, icon, build config, syntax checks. *Acceptance: files are in place and every JavaScript file parses.*

**Phase 1 — first runnable build (done)**
`npm install`, run under Electron on a Windows machine, check: window opens at the saved size, all builds render, logo upload works, Save dialogs write a valid SVG and spec, state survives restart, menu accelerators fire, single-instance focus works. *Acceptance: a signed-off manual checklist on Windows 11 — the app has been run from this machine since, and the window checks below drive the same flows automatically.*

**Phase 2 — installer (built and installed; acceptance still open)**
`npm run dist`, install per-user, launch from the shortcut, uninstall cleanly, confirm `%APPDATA%` handling and no leftover processes. *Acceptance: installer runs on a clean Windows 11 VM without admin rights.* The installer exists and has been installed per-user here, with the desktop shortcut, `%APPDATA%` handling and no admin prompt confirmed; the clean-VM run and the uninstall are still to do.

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

## Status of the work

Built: `npm run dist` writes the per-user NSIS installer, `dist\Watch-Studio-Setup-0.11.0-beta.1.exe` (116 MB), and the same file is attached to the `v0.11.0-beta.1` prerelease on GitHub. The 0.1.0-beta.1 installer has been installed on Windows 11 from this machine and launched from the desktop shortcut, then rebuilt and installed again after changes; the copy in `%LOCALAPPDATA%\Programs\Watch Studio` is 0.11.0-beta.1, installed over 0.10.0-beta.1 with the saved build unchanged. It installs without an admin prompt, adds the desktop and Start-menu shortcuts, and keeps the build and the window in `%APPDATA%\Watch Studio` (`build-state.json`, `window-state.json`).

Checked by `npm test` (325 checks, about 60 s):

- **`npm run test:fit` - 159 checks, no window.** Loads the same `catalog.js` and `engine.js` the app loads: the six starting styles and the three quartz builds fit end to end and price to the expected total, each style offers the movements it should, a movement only accepts its own family of dials and hands, a bore 0.30 mm off blocks while 0.02 mm off only warns, an extra hand only warns, and the NH34 height note does not follow other movements. It also holds the expanded catalogue together: every style offers at least three cases, three dials and four straps that fit its own build, every case has a crystal that seats, an insert where it has a bezel recess, a dial of its footprint and a strap for its lugs, and a part added from a supplier link keeps its listing in the parts list. The chapter ring is held to its seat there too: a matching ring fits, a 30 mm ring is blocked by a 31.5 mm seat, a ring 0.2 mm off only warns, a ring that would cover the dial print blocks, one that leaves daylight warns, a 24-hour ring warns without a GMT hand, the ring prices into the parts list, every case has a ring that seats in it, every strap names the drawing it gets, the 22 straps cover 13 different drawings, and every strap declares a buckle width no wider than its lugs, a thickness and whether it takes quick-release bars, with the parts list spelling those out. The hand stack is checked too, and from the makers' figures: clearance is the case height less a 0.8 mm caseback floor, the movement, a 0.4 mm dial, the movement's published hand stack (2.267 mm on the NH35/36/38, 2.667 on the NH34, 2.10 on the Miyota 9015, 2.05 on the ST19 and 1.50 assumed for the quartz calibres) and the crystal seat, and anything under 0.4 mm warns. A 12.4 mm diver leaves 2.41 mm, the two slim dress cases were raised to 10.4 and 10.8 mm so the Dress style clears its NH38 by 0.41 mm, and the 34 mm vintage case at 8.6 mm still reports −1.39 mm with an NH35 and warns. The crown is checked there too: every crown declares a `dia` and a `fitting` (screw-down or push), a case may declare `guards` and its `crownTube`, an 8 mm crown warns against a guarded case, a push-pull crown on a screw tube warns and a screw-down crown on a push-pull case warns. The insert is checked there as well: every bezel names a material and a profile, a sloped insert warns under a flat crystal, and the parts list reads `ceramic · sloped insert`. The dial artwork's font contract is checked there too: the built-in stacks stay generic, an installed family is quoted as one CSS family, the SVG names it, and a base64 `@font-face` appears only when a face is embedded. The subsetting contract is checked there too: the characters the lettering sets come back out of the SVG with entities decoded and markup skipped, and the main process's subsetter cuts a real Georgia face down to a fraction of its size (and returns nothing to cut when no characters are named, so the whole face goes instead). The dial surface is checked there too: every engine-turned field is clipped to the dial, drawn in two passes, free of NaN and under the markers, a full-dial print is cropped to the circle (`xMidYMid slice`) and switches the field and grain off, and the spec's `Surface` row names whichever the dial carries. The print's framing is checked there too: at rest the image square covers the dial exactly, the zoom scales it about the centre, the shift moves it, a shift past the print's headroom stops before the image leaves the circle, a zoom past 300% is held to it, and the spec's `Print crop` row reports the zoom and the shift as a percentage of the dial's radius. The marker layouts are checked there too: each preset lands its numerals on the right slots, a dial saved before the layout existed still numbers every position, and a 6 o'clock window is drawn below the centre, steps the 6 marker aside and warns about the date-wheel overlay rather than blocking.
- **`npm run test:ui` - 166 checks in the real app.** Starts Electron on a throwaway profile and drives it with real mouse and key events over the DevTools protocol: the style → movement → quartz flow and the parts the tray blocks, the dial library (Save as new, Use this dial, two-step delete by mouse and by Enter, Escape returning focus, Tab held inside the designer), the designer waiting for style, movement and case, a design saved to disk and loaded back, saves from the earlier dial format still finding their dial, and the build sheet — dated and timed filenames, the `(2)` suffix on a clash, three rapid copies each keeping a sheet, dial artwork at true scale (30.50 mm), supplier links, dial specs — the Text at 12 row naming the installed face the lettering is set in, not just serif or sans-serif — and case opening — and a strap added from a supplier link: the dialog, the supplier read out of the host, the fitted card, the listing in the sheet, the part written to `build-state.json` and the two-step delete — and a click beside the dial designer, which used to close it and throw the draft away, now leaving both the dialog and the typed draft in place — and the font picker: every installed family is listed, choosing one offers to embed it, and the artwork comes back carrying that face, cut down to the dial's own glyphs — under a quarter of the whole face, the file well under 200 KB — and every character on the dial drawn with the whole face and with the shipped subset must come out with identical pixels, which is what says the maker sees the same lettering. It also covers the dial surface: the five fields are listed by name, choosing one cuts it into the preview with spacing and contrast sliders that change how deep it reads, and an uploaded image is printed across the dial, named beside the control, takes over from the field and comes back off; the shift sliders stay closed until the zoom gives them room, the zoom slider enlarges the image and reads back, the shift moves it while it still covers the circle, and Reset framing returns it to the centre at full size; the three linked bracelets draw three different ways (a mesh weave, three Oyster links, five Jubilee links) and no two share a drawing, the chapter ring has its own tab and starts bare, a 31.5 mm ring fits the diver case and draws a 60-tick track, the 05–60 ring draws twelve numbers, a 33 mm ring is blocked without displacing the fitted one, and the sheet carries the ring with its sizes and price, every strap in the catalogue is fitted on a case of its own lug width and drawn as the product it names, and no two of the 13 drawings match, every strap's drawing ends at the buckle width the part declares, the build sheet carries a Strap section with the taper, thickness and spring-bar type (Clasp width on a bracelet, Buckle width on a strap), a slim case shows the hand-clearance warning in the fit panel and the sheet, and a roomier case drops it, the sheet's Bezel section carries the insert's material and profile, and the sloped insert's warning is seen to clear under a domed crystal, and the quartz build picks a plain crown so its bench stays clean, the six marker layouts are listed, 3-6-9 and the quarters layout change the numerals in the preview, the sheet names the layout, and a 6 o'clock window moves below the centre and reaches the sheet with its overlay note.
- A commit is pushed only when that run is green (`.githooks/pre-push`, with the post-commit hook doing the push); GitHub Actions runs the same `npm ci` + `npm test` on windows-latest for every push as a backstop.

Dial lettering is set in any font installed on the PC. The main process reads the Windows font registry, takes the family name out of each file's own `name` table (only the table directory and that table are read, never the whole file), and hands the renderer one entry per family; a chosen family is written into the artwork as `font-family`, and with embedding on the face itself is base64'd into a `@font-face` in the exported SVG, so the maker sees the design without installing it. What travels is only the glyphs that artwork sets: the renderer reads the characters back out of its own SVG (`dialSvgChars`) and `fonts:data` cuts the face down to them with HarfBuzz (`src/main/font-subset.js`, the `subset-font` dependency) — about 30 KB for Arial instead of 1 MB. A face that will not cut down ships whole, so lettering never breaks. The build sheet carries no face of its own and needs none: it is printed here, where the font is installed, and Chromium embeds its own subset of the face in the PDF — a sheet printed from a custom Arial dial comes out carrying `AAAAAA+ArialMT` with a `FontFile2` stream, so the maker sees the same lettering without the font. The designer's note says exactly that rather than promising the sheet embeds the face the way the SVG does. Only `.ttf`/`.otf` faces are listed and embeddable — a `.ttc` collection cannot be embedded by face — and `fonts:data` reads nothing outside the system and per-user font folders.

The dial surface is a plain colour, one of five engine-turned fields, or a UV-printed image. The fields are generated in `dial.js` (`dialPatternRays`, `dialPatternWaves`, `dialPatternHobnail`, `dialPatternBarleycorn`, `dialPatternBasket`) as one path each in millimetres, clipped to the dial circle and drawn twice — a dark pass and a light pass 0.09 mm off it — so the lines read as cut rather than printed; spacing runs 2–9 mm and contrast 20–90%. The field is drawn over the base colour and under the sheen, track, markers, date window, lettering and logo, so the watch still reads on top of it. An uploaded image is drawn with `preserveAspectRatio="xMidYMid slice"` inside a circle clip, so it fills the dial and crops rather than letterboxing; it sits under the same furniture and switches the field and the brushed grain off, since a print covers them. A photograph is scaled to 1200 px and stored as a JPEG in the build; an SVG stays vector. The print's framing is part of the design: `face.zoom` (1–3, the slider offers 100–300%) grows the image square about the dial centre, and `face.x` / `face.y` shift it as a percentage of the dial's radius. `dialFaceFrame` in `dial.js` holds both the zoom and the shift, and it clamps the shift to the headroom the zoom leaves (`radius × (zoom − 1)`), so the print can never uncover the circle — at 100% the shift sliders are disabled because there is no room. The shifts are stored in percent rather than millimetres so a saved design frames the same way on a dial of another footprint. Markers are per position: `indices` says what a plain position looks like (applied baton, printed baton, dot or nothing), `numerals` whether numbers appear at all, and `layout` which positions take one — `full`, `quarter` (3-6-9-12), `explorer` (3-6-9), `even`, `six12`, `twelve` or `california`. `dialMarkerSlots` returns the twelve slots and `dialMarkerStyle` resolves them, so a position with no numeral simply falls back to the marker style. A design saved before the layout existed carries only `indices`; roman or arabic there still means numerals everywhere. `datePos` moves the window to 6 for the plain date movements, which is a dial cut with a date-wheel overlay (the movement's disc stays at 3) — the spec says so and the tray warns. The maker's spec and the build sheet's dial table gain a `Surface` row — `Clous de Paris (hobnail) · 4.0 mm spacing`, `Full-dial UV print · aurora.jpg (embedded)` or `Plain colour` — plus a `Print crop` row for an image (`Zoom 140% · shifted +20% / -10% of the radius`, or `Zoom 100% · centred`), and the spec tells the maker to send the original image file with the artwork.

Chapter rings are a part of their own: `chapter` is a category in `engine.js` and `chapters` is a list in `catalog.js`, each ring carrying `od` (against the case's `crystalDia`), `inner` (against the dial's diameter), a `scale` (`minutes`, `0560`, `24h` or `plain`), a `face` colour and an optional lume. A ring laps a few tenths over the dial edge by design, so only one that would cover the dial print blocks, one that leaves daylight warns, and the outside must meet the seat to within 0.1 mm or it is a stop; a 24-hour ring also warns without a GMT hand to read it. `chapterSvg` draws whichever ring is fitted — ticks, numerals or lume pips on its own flange — tagged `data-chapter`, and with no ring fitted the canvas keeps the plain rehaut it always drew.

Parts added from a supplier link are ordinary catalogue entries once loaded: they are kept in `build-state.json` under `customParts`, merged into `catalog.js`'s lists at startup, priced and fit-checked like the rest, and **Open** hands the URL to the default browser through the main process because the page itself cannot navigate.

Not done yet: the first-run checklist below has not been signed off item by item — the flows it covers have been used on this machine and most of them are now also driven by the window checks — the uninstall has not been exercised, and the installer has not been run on a clean Windows 11 VM (Phase 2's acceptance). There is no code signature, so SmartScreen still warns on first run.

## Installing on your PC — first run

The installer is built: `watch-studio-win\dist\Watch-Studio-Setup-0.11.0-beta.1.exe` (not committed, so a fresh clone or the repo's Releases page is where it comes from). To put the app on another PC, copy that `.exe` across and do step 4; to build it yourself, do steps 2–3 first. It is unsigned, so Windows shows "Windows protected your PC" until it is code-signed.

**Part A — get it installed (about 10 minutes)**

1. Extract this bundle to a folder you can find again, e.g. `Documents\Watch Studio`. Extract the inner `watch-studio-win` folder too — it already contains the project.
2. Install **Node.js LTS**: open https://nodejs.org, download the LTS Windows installer (`.msi`), run it and accept the defaults. Do not tick any extra build tools. *(Not needed if you already have the built installer.)*
3. Open the `watch-studio-win` folder and double-click **SETUP-WINDOWS.bat**. A black window runs two steps (downloading tools, then building the installer) and opens the `dist` folder when it finishes. First run takes a few minutes.
4. In `dist`, double-click **Watch-Studio-Setup-0.11.0-beta.1.exe**. Windows may show "Windows protected your PC" because the installer is unsigned: click **More info → Run anyway**.
5. In the wizard: choose **Only for me**, keep or change the folder, tick **Create a desktop shortcut**, then **Install**. Launch it from the desktop shortcut or Start menu → **Watch Studio**.

**Part B — what to check the first time it opens**

1. A dark window titled **Watch Studio** appears at about 1440 × 900, with six build buttons (Diver, Dress, Field, GMT, Chrono, Daytona), the parts tray on the left, the watch in the middle, and Build / Fit check on the right.
2. Drag a finger around the watch face: hour and minute hands follow, the `10:10` label at the top right changes. **Set 10:10** puts it back.
3. Click **GMT** then **Chrono**: the watch, hands and bezel change; Fit check reads *Everything on the bench fits — about … mm thick on the wrist*; the parts list total updates.
4. Open the **Dial** tab → **Design your own dial**: the designer opens with a live true-scale preview. A click beside the dialog leaves it open with your work — it closes only from **Close**, **Escape** or **Use this dial**. The **Font** list holds the two built-in stacks and then every font installed on the PC; pick one and the lettering changes, with **Embed … in the exported SVG** ticked so the artwork carries the face with it. Change the colour, finish and indices, type a name, and upload a logo (SVG under 800 KB, or PNG/JPG under 1.2 MB).
5. **Save spec…** → a Windows save dialog opens in **Documents** with `dial-spec-….txt`. Save it and open it in Notepad. It must contain DESIGN, **COLOUR REFERENCES** (Pantone + RAL lines), LOGO, FIT, **DIAL FEET** (12:08 / 12:38 and 12:12 / 12:42 with angles), ARTWORK, BUDGET GUIDE and CONFIRM BEFORE PRODUCTION.
6. **Save SVG…** → save the `.svg` and double-click it: it opens in Edge as a white proof sheet, true-scale dial, dashed trim and centre-hole guides, numbered foot marks, Ø callout underneath.
7. **Use this dial** → the designer closes, the parts list shows the dial as `quote`, and the total reads `$… + dial quote`.
8. **Strap** tab → **Add a strap from a supplier link**: paste a product page (for example `https://www.aliexpress.com/item/…`), name it, leave the price blank for `quote` or type one, then **Add part**. The strap joins the top of the Strap tab with its own Open and Delete; it fits when its width matches the lugs, and the build sheet links straight to that listing. The Case and Dial tabs carry the same card.
9. **Copy build sheet** → the first time it asks for a folder, then writes `Watch build sheet - <design> - 2026-12-07 14-32-05.pdf` into it, opens the folder, and remembers it for next time; a name already taken gets a `(2)`. **Build sheet PDF…** asks where to save instead. Either way the sheet carries the design at true scale, the parts list with a supplier link per part, the dial specs and the case opening.
10. Close the window and reopen from the shortcut: the same build and dial are still there, and the window returns at the size you left it.
11. Press **Ctrl+E**: the File menu's spec export fires (opening the designer first if it was closed) and asks where to save.
12. Start Watch Studio a second time while it is open: the existing window comes to the front instead of a second one opening. **Help → About** shows version 0.7.0-beta.2.

**If something goes wrong**

- *SETUP-WINDOWS.bat says Node.js is not installed* — install Node LTS, then double-click the `.bat` again.
- *A red npm error appears* — copy the last ~20 lines; delete the `node_modules` folder before retrying.
- *SmartScreen blocks the installer* — More info → Run anyway. This disappears only once the installer is code-signed.
- *The window is blank* — View → Force Reload; check View → Toggle Developer Tools → Console.
- *Just want a look without installing* — after step 2, open the `watch-studio-win` folder in File Explorer's address bar, type `cmd` and press Enter, then run `npm install` once and `npm start` thereafter. That launches the same app without the installer until you close the console window.
