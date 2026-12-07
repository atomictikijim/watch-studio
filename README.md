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
Installed app: double-click `SETUP-WINDOWS.bat`, then run `dist\Watch-Studio-Setup-0.6.0-beta.1.exe`.
Testers: download the current beta installer from the repo's [Releases](https://github.com/atomictikijim/watch-studio/releases) page — `Watch-Studio-Setup-0.6.0-beta.1.exe` today. Version numbers and the steps for cutting a release are in `RELEASING.md`.

Step-by-step instructions and the first-run checklist are in `PLAN.md` under "Installing on your PC — first run".

## State of the work

- **Built and released.** `npm run dist` writes `dist\Watch-Studio-Setup-0.6.0-beta.1.exe` (per-user NSIS, no admin) and the same file is attached to the `v0.6.0-beta.1` prerelease on the repo's Releases page. Every beta has been installed on Windows 11 from this machine — 0.1.0-beta.1 twice, then 0.2.0-beta.2 over it, each launched from the desktop shortcut with the saved build intact; the copy installed here is 0.6.0-beta.1, installed over 0.5.0-beta.1 with the saved build byte-for-byte unchanged. The installed copy is `%LOCALAPPDATA%\Programs\Watch Studio` (`Watch Studio.exe` plus its uninstaller); the app's own data is `%APPDATA%\Watch Studio` (`build-state.json` for the build, the dial library and any parts added from supplier links, `window-state.json` for the window).
- **Fit rules: 123 checks pass** (`npm run test:fit`). Loads the same `catalog.js` and `engine.js` the window loads, with no window: the six starting styles and the three quartz builds have no blocked part and price to the expected total, each style offers the movements it should (including the quartz GMT on the GMT style and meca-quartz on the chrono), every movement only accepts its own family of dials and hands, a bore 0.30 mm off blocks while 0.02 mm off only warns, an extra hand warns rather than blocks, and the NH34 height note stays on the NH34. It also holds the catalogue together: every style offers at least three cases, three dials and four straps that fit its build, every case has a crystal that seats, an insert when it has a bezel recess, a dial of its footprint and a strap for its lugs, and a part added from a link carries that link into the parts list. It also covers the artwork contract for installed fonts: the two built-in stacks stay generic, an installed family is quoted as one CSS family, the SVG names that family, and an embedded face is written into the file as a base64 `@font-face` only when it is asked for. It also covers what that face is cut down to: the characters the lettering sets are read back out of the exported SVG with their entities decoded and the markup skipped, and the main process's subsetter returns a face a quarter of the original size with no characters named returning the whole file. The dial surface is checked there as well: every engine-turned field is cut to the dial circle, drawn in two passes and still a small file at its tightest spacing, a full-dial print covers the circle cropped rather than letterboxed and sits under the markers, an image switches the field and the brushed grain off, and the maker spec names whichever the dial carries. The print's framing is checked there too: at rest the image square covers the dial exactly, the zoom scales it about the centre, the shift moves it, a shift past the print's headroom stops where the image would leave the circle, a zoom past 300% is held to it, and the spec's `Print crop` row reports the zoom and the shift in a percentage of the dial's radius. The marker layouts are checked there too: every preset puts its numerals on the right slots (the quarters, the Explorer three, the even numbers, 12 and 6, 12 alone, and the California mix of Roman above and Arabic below with batons at 3, 6 and 9 and a triangle at 12), a design saved before the layout existed still numbers every position, and a 6 o'clock window is drawn below the centre, steps the 6 marker aside, names the date-wheel overlay in the spec and warns rather than blocks.
- **The real window: 136 checks pass** (`npm run test:ui`). Starts the app in Electron on a throwaway profile and drives it with real mouse and key events over the DevTools protocol: the style → movement → quartz-build flow and the parts the tray hides or blocks, the dial library (Save as new, Use this dial, two-step delete by mouse and by Enter, Escape returning focus, Tab staying inside the designer), the designer waiting for style and movement and case, a design saved to disk and loaded back, and the build sheet — dated and timed filenames, a `(2)` suffix when copies collide, three rapid copies each keeping a sheet, the dial artwork at true scale (30.50 mm), supplier links, dial specs — including the face the lettering is set in when the dial uses an installed font — and case opening, adding a strap from a supplier link — the supplier read out of the host, the card fitted, the listing in the sheet, the part written to the build file, and the two-step delete — a click beside the dial designer leaving the dialog open with the typed draft intact, and the font picker — the installed families are listed, choosing one offers to embed it, and the exported artwork comes back carrying that face — and only the glyphs the dial sets: the face in the file is under a quarter of the whole one, the artwork is well under 200 KB, and every character on the dial is drawn with the whole face and again with the shipped subset, with the two bitmaps required to be identical. It also covers the dial surface: all five fields are listed by name, choosing one cuts it into the preview and offers spacing and contrast sliders that change how deep it reads, and an uploaded image prints across the whole dial, is named beside the control, takes over from the field and comes back off cleanly; the shift sliders stay closed until the zoom gives them room, the zoom slider enlarges the image and reads back, the shift moves it across the dial while still covering the circle, and Reset framing puts it back to the centre at full size. It covers the marker layouts as well: the six presets are listed by value, 3-6-9 puts numerals at those positions and leaves the 12 to the lettering, the quarters layout brings the 12 back, the build sheet names the layout, and a 6 o'clock window moves below the centre and reaches the sheet with its overlay note. It also covers saves from the earlier dial format still finding their dial. The throwaway profile is why the build saved in your own profile is never read or written.
- `npm test` runs both suites in that order (259 checks, about 60 s). The repo's `.githooks/pre-push` runs it and refuses the push when it fails, so a commit only reaches GitHub when the whole run is green; the post-commit hook pushes automatically. GitHub Actions (`.github/workflows/ci.yml`, windows-latest) runs `npm ci` and `npm test` on every push, so a `--no-verify` push is still checked.
- **Still open from the plan:** the Phase 1 first-run checklist has not been walked through and signed off item by item; Phase 2's acceptance was reasoned about but not run on a clean Windows 11 VM without admin rights, and the uninstall has not been exercised; Phase 3 (`.watchbuild` projects and sharing) is not started.

## Known limitations

- The installer is unsigned, so Windows SmartScreen will warn on first run ("More info → Run anyway").
- On-screen scale is proportional only; the exported SVG is the authoritative real size.
- Miyota 9015 / ST1901 / VK63 dial-feet positions are not published, so the spec states the foot count and defers to the maker's holder drawing (VK63 has no feet).
- Pantone/RAL values are nearest-match suggestions; the spec tells the maker to match a physical swatch.
- Dial lettering uses the fonts installed on the PC: the Font list is read from the Windows font registry (357 families on this machine, about 0.3 s), covering `.ttf` and `.otf` faces. A `.ttc` collection face is not listed, and only the regular face of a family is offered.
- An embedded font carries only the glyphs the dial sets, cut down with HarfBuzz (Arial: about 30 KB rather than 1 MB, so the whole SVG is around 80 KB). Text added to the artwork afterwards in a different face would fall back to a system font, and the maker still benefits from the original font file for anything outside the artwork.
- A date window at 6 o'clock is a dial cut that way: the movement's own date disc sits at 3, so the spec and the build sheet say a date-wheel overlay is needed, and the tray warns instead of blocking. Confirm the overlay with the maker before ordering.
- The engine-turned fields are drawings of guilloché rather than a rose-engine simulation: each is a line path at the dial's true scale that a maker can cut or print, but the cradle counts and cutter geometry of a real engine are not modelled.
- A dial face image is embedded in the save and in the exported artwork, so both grow by the image's size (a photograph is scaled to 1200 px and kept as a JPEG, an SVG stays vector); send the original file to the maker as well. Its framing (zoom 100–300%, shift up to the headroom the zoom leaves) is reported in the spec as a percentage of the dial's radius so the maker can reproduce the crop, but the artwork itself already carries the exact frame.
- Parts added from a supplier link carry the sizes you type: the tray checks them exactly as it checks catalogue sizes, but nothing reads the listing, so confirm them with the seller.
- The desktop project carries its own copy of the renderer files. Keeping the browser prototype and this copy in sync is a known duplication risk (see Risks in `PLAN.md`).
