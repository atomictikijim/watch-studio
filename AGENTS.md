# Watch Studio — notes for agents

This repo is the Watch Studio handover bundle: the Electron app in `watch-studio-win/` is the source of truth, `PLAN.md` says why and how it is built, `README.md` says what the bundle contains.

## Keep PLAN.md current — it records the app as it is

`PLAN.md` is a description of the shipped app, not a wish list. When a change makes any part of it untrue, fix that part in the same commit as the change:

- **Status of the work** — what is built, installed and verified, and what is still open. Take check counts from a real `npm test` run; never carry a number forward from memory or from an older document.
- **Phases and acceptance** — when a phase's acceptance is met, mark it on the heading and say how; when it is only partly met, say which parts are done and name what remains (for example Phase 2: installer built and installed here, clean-VM run and uninstall still to do). Do not leave a phase looking untouched once work in it has shipped.
- **Installing on your PC — first run** — the guide and the Part B checklist must match the UI that ships: button labels, how many starting styles there are, dialogs, export file names, the steps a user actually takes. Add a step when a feature lands, renumber the list instead of parking the new step at the end, and drop a step when its feature goes away.
- **Stack, Architecture, Windows details** — anything there that names a script, path, file name, check count, shortcut or menu command.

`README.md`'s "State of the work" section mirrors this and is updated the same way. If a change invalidates a line you were not asked to touch, fix it or flag it rather than leaving the two documents disagreeing.

## Check facts rather than recalling them

- Check counts and current behaviour: `cd watch-studio-win && npm test` — the fit suite (`test/fit-check.js`) prints a PASS line per check with no window, then the window suite (`test/ui-check.js`) drives the real app over the DevTools protocol. 133 fit + 153 window at the time of writing.
- Installed fonts come from the main process (`fonts:list`, family names read out of each file's `name` table; `fonts:data` returns one face as base64 for embedding, and never reads outside the font folders). The renderer only names the family.
- What is embedded is not the whole face: the renderer reads the characters the artwork sets back out of its own SVG (`dialSvgChars` in `dial.js`) and passes them with the request, and `fonts:data` cuts the face down to those glyphs with HarfBuzz (`src/main/font-subset.js`, the `subset-font` dependency). A face that will not cut down, or a request with no characters, sends the whole file so lettering never breaks.
- The dial surface is a plain colour, one of the engine-turned fields, or a UV-printed image. `DIAL_PATTERNS` and the `dialPattern*` generators in `dial.js` each return one path in millimetres, `dialPatternSvg` clips it to the dial circle and draws it twice (dark pass, then a light pass 0.09 mm off it), and `dialFaceImageSvg` prints a full-dial image inside a circle clip with `xMidYMid slice`. The print is framed by `face.zoom` (1–3) and `face.x` / `face.y` (percent of the dial's radius): `dialFaceFrame` clamps the shift to the headroom the zoom leaves, so the image always covers the circle, and `dialFaceCropText` writes that frame into the spec's `Print crop` row and the sheet's dial table. A design carries `pattern`, `patternSpacing`, `patternDepth` and `face`; an image switches the field and the sunray strokes off, and the field is always drawn before the track, indices and text.

- A linked bracelet's picture comes from its part: `weave` is `mesh`, `oyster` or `jubilee` (`strapSvg` in `app.js`, with `meshSvg` and `braceletRow`), and a bracelet with no `weave` draws the Oyster layout. An Oyster row is three broad links, a Jubilee row five narrow ones with the middle three polished; adding a fourth kind means a row shape in `braceletRow` or a new small drawing function, not another branch in `strapSvg`.
- A two-piece strap is drawn from its `look`: `leather` (grain, centre crease, saddle stitching), `rally` (punched holes), `suede` (nap, no stitch line), `canvas` (woven grid), `nato` (keeper and polished bar), `stripe` (the Bond grey stripes), `perlon` (diagonal weave, no keeper), `rubber` (smooth with a centre rib), `tropic` (raised chevrons) and `pilot` (horizontal channels). `strapLook` falls back to `type` for a save made before `look` existed, and every surface detail is clipped to the tapered strap (`#strapClip`) so nothing runs past the leather into the case.
- The chapter ring is a category of its own: `chapter` holds a `chapters` part whose `od` must meet the case's `crystalDia` (0.4 mm is a stop, 0.1 mm a warning) and whose `inner` is measured against the dial's diameter — a ring laps a few tenths over the dial edge by design, so only one that would cover the print blocks and one that leaves daylight warns, and a `24h` ring warns without a GMT hand. `chapterSvg` in `app.js` draws the fitted ring's `scale` (`minutes`, `0560`, `24h`, `plain`) on its own `face` colour and tags the group `data-chapter`; with no ring fitted the canvas keeps the plain `rehautSvg` it always had.
- Markers are per position, not one style for twelve: `indices` is what a plain position looks like (applied baton, printed baton, dot, none), `numerals` is none/arabic/roman, and `layout` picks the positions — `DIAL_LAYOUTS` (`full`, `quarter`, `explorer`, `even`, `six12`, `twelve`, `california`). `dialMarkerSlots` returns the twelve slots, `dialMarkerStyle` resolves them against a legacy design that only had `indices`, `dialIndexSvg` draws each slot, and `dialMarkersLabel` writes the layout into the spec and the sheet. `datePos` at `'6'` turns a plain date dial into a `date6` cut — a window at 6 needs a date-wheel overlay because the movement's disc sits at 3, so the spec and sheet say so and `compat` warns instead of blocking.
- Parts added from a supplier link live in `build-state.json` under `customParts` and are merged into the catalogue lists at startup; the page cannot navigate, so a listing opens through the main process (`link:open`).
- The window suite owns its profile through `WS_USER_DATA` (`WS_PORT` for the DevTools port). It must never read or write the real `%APPDATA%\Watch Studio\build-state.json`.
- Installer: `npm run dist` writes `watch-studio-win/dist/Watch-Studio-Setup-<version>.exe` (not committed). The installed copy is `%LOCALAPPDATA%\Programs\Watch Studio`; app data is `%APPDATA%\Watch Studio`.
- Starting styles: the six `BUILDS` in `src/renderer/catalog.js`. UI labels and button ids: `src/renderer/index.html`.

## Versioning and releases

The app is in beta: versions carry a `-beta.N` suffix (`0.7.0-beta.2` now) and GitHub releases are marked prerelease. `watch-studio-win/package.json` is the only place the number lives.

A change that alters what the app can do — a new feature, export or workflow, or a fix testers need — gets a release with an installer attached for testers to download. Bump the minor for new functionality (`0.8.0-beta.1`) and the beta counter for fixes on top of the current version (`0.7.0-beta.3`); internal commits ride along with the next release instead of getting one. `RELEASING.md` has the steps; the short version is bump, green `npm test`, `npm run dist`, update the version named in `README.md` and `PLAN.md`, then tag `v<version>` and `gh release create --prerelease` with the `.exe` attached. A tag with no installer asset is not a finished release.

## Commits

Hooks live in `.githooks/` with repo-local `core.hooksPath=.githooks`: `post-commit` pushes `origin main`, and `pre-push` runs `npm test` and blocks the push when it fails. Expect a green commit to take about 40 seconds. Do not use `push --no-verify` to get past a red suite — GitHub Actions runs the same `npm ci` + `npm test` on windows-latest for every push.
