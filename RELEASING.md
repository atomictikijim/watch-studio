# Releasing Watch Studio

Watch Studio is in beta. A version with a `-beta.N` suffix is published as a GitHub **prerelease** and never becomes the Releases page's **Latest**, so only testers who deliberately download it get it. A version with no suffix is published as the **Latest** release: that is the build that holds still.

## When a release is cut

A release is cut whenever a change alters what the app can do — a new feature, export or workflow, or a fix a tester needs. Small internal commits ride along with the next release; they do not get one of their own.

| Change | Version |
| --- | --- |
| New functionality (a phase, or a feature inside one) | `0.2.0-beta.1` — bump the minor, restart the counter |
| Fixes or polish on top of the current version | `0.3.0-beta.2` — bump the counter |
| Beta finished | `1.0.0` — no suffix, published as a normal release |

`watch-studio-win/package.json` is the only place the number lives: the installer file name (`Watch-Studio-Setup-<version>.exe`), the Android APK's file name and version (`Watch-Studio-Tablet-Dial-<version>.apk`, versionName `<version>`, versionCode from the same number) and **Help → About** all read it from there. The number goes in the repo's git tag too, prefixed with `v`.

## Cutting a release

1. Set `version` in `watch-studio-win/package.json`.
2. `cd watch-studio-win && npm test` — all three suites green. A red suite means no release.
3. `npm run dist` — writes `dist/Watch-Studio-Setup-<version>.exe` (about 116 MB). To preview the Android app too, run `node tablet-dial/build-android.js` from the repo root: it writes `tablet-dial/android/build/Watch-Studio-Tablet-Dial-<version>.apk`.
4. Update the version named in `README.md` and `PLAN.md` (installer file name, About version) and add the release to the changelog below. **That changelog entry is the release notes** — the workflow reads it out of this file with `watch-studio-win/scripts/changelog-entry.js`, so it is the only place they are written. The `pre-push` hook and CI both run that script with `--check`, so forgetting the entry blocks the push on your machine instead of turning up at tag time.
5. Commit the bump and the docs. The post-commit hook pushes once the suite passes.
6. Tag it and push the tag:

   ```bash
   git tag -a v0.3.0-beta.2 -m "Watch Studio 0.3.0 beta 2"
   git push origin v0.3.0-beta.2
   ```

   Nothing is published by hand. The release, its notes and its assets all come from the
   workflow, so there is no `gh release create` to get wrong and no second copy of the notes
   to fall behind the changelog.

   (The numbers in that block are the ones current when this was written — swap them for the version being cut.)

7. Pushing the tag starts **`.github/workflows/release.yml`**. It checks the tag against `package.json`, takes this version's `### <version> — …` entry out of this file's changelog and uses it as the release notes (a version with no entry, or an entry with nothing under it, fails the run there — before the build), reruns all three suites on a clean `windows-latest` image, then builds `Watch-Studio-Setup-<version>.exe` and `Watch-Studio-Tablet-Dial-<version>.apk` from that tag. If the release does not exist it creates it as a prerelease with those notes; if it already exists it rewrites the notes from the changelog, so re-running the tag after editing the entry is enough to fix published notes. Either way it attaches the `.exe`, the `.apk` and a `.sha256` beside each (`--clobber`, so it replaces files attached by hand). Wait for that run to finish green.
8. Open the release page and confirm all four assets are listed — the `.exe` is the Windows installer, the `.apk` is the Android tablet app, and each `.sha256` is what testers check its file against (the sums are also printed in the run's step summary). A tag without its assets, or a red Release run, is not a release.

To prove the runner can build the release files before committing to a tag, run the same workflow by hand (Actions → **Release** → *Run workflow*): it reruns all three suites, builds the installer and Android APK from the branch you pick, and uploads the `.exe`, the `.apk` and their `.sha256` files as a workflow artifact named `watch-studio-release-<version>`. That path never touches a release, so it is safe to run at any time.

`dist/` is not committed, so the `.exe` exists only on the machine that built it, on the runner that rebuilt it, and as the release asset.

## What testers need to know

- The installer is unsigned, so Windows shows **Windows protected your PC**: click **More info → Run anyway**.
- The Android tablet app is `Watch-Studio-Tablet-Dial-<version>.apk` (Android 8 or newer). Copy it to the tablet, open it and allow installs from this source if Android asks. It needs no internet or desktop app. It is signed with the repo's test key, so Android warns about an unknown developer; later beta APKs use the same key and install over each other.
- It installs per-user with no admin prompt; uninstall from Settings → Apps (or the uninstaller in `%LOCALAPPDATA%\Programs\Watch Studio`).
- A new release installs over the old one and keeps saved builds, which live in `%APPDATA%\Watch Studio`.
- The build on the Releases page marked **Latest** is the stable one. The latest `-beta.N` is newer and may still change.

## The stable channel

How a tag is published is decided by the version alone — no flag to set and nothing to remember. `release.yml` asks `scripts/channel.js`, which reads `src/main/channel.js`, the rule **Help → About** and a report also print:

| `package.json` version | On GitHub |
| --- | --- |
| `0.26.0-beta.3` | prerelease; never Latest |
| `0.26.0` | normal release; takes the Latest badge |

**Help → About** says which one the running build is (`Beta build: a prerelease. …` or `Stable build: …`), and so does the line after `Version:` in a report.

When a beta has proved good, do not mark that beta Latest: cut the stable from it. Set `package.json` to the same number without the suffix, add that version's changelog entry, run `npm test`, tag it and push — the installer, the notes and the Latest badge all follow from the number. A beta that stays a prerelease and a stable beside it is the whole point: a tester can see which build will not move.

## Changelog

### 0.28.0-beta.2 — a transparent dial PNG keeps its transparency

- **A PNG with a transparent background no longer turns black.** The dial image upload redrew every raster image onto a canvas and saved it as a JPEG. JPEG has no transparency, so clear pixels became black over the dial colour. A PNG or other raster image with any clear pixel is now kept as a PNG, so the dial colour shows through it; an opaque image is still saved as a smaller JPEG. Both the desktop designer and the tablet page do this.
- **A check holds it.** The window suite uploads a PNG with a half-transparent red fill and reads the printed dial image back as a PNG.
- Checks: 427 fit + 91 main + 397 window = 915, 168 s.

### 0.28.0-beta.1 — VK64, a numeral-free layout, and number and text size sliders

- **The VK64 meca-quartz chrono joins the catalogue.** The movement takes the VK63 footprint and adds four VK64 dials (panda, reverse-panda, sunray blue and a no-date black face) and three VK64 five-hand sets. Its two registers sit at 3 (24-hour) and 9 (60-minute), and its date window sits at 6 as a standard VK64 cutout, so the spec, the sheet and the exported artwork name it as such.
- **Number layout None clears every hour numeral.** The number layout list gains **None**, which leaves the base markers, the minute track and the 24-hour track in place. The spec reads `<base markers> · no numerals`.
- **The hour numerals and the printed text can each be resized.** Two percent sliders, **Number size** and **Text size**, run from 50% to 200% in 5% steps, with 100% as the standard drawing. Number size scales the hour numerals; Text size scales both the brand text at 12 and the sub text at 6, letter spacing included. Markers, the date window and tracks stay the same. Old designs render at 100%. The spec, the build sheet and the artwork carry the chosen sizes only where the dial draws numerals or text, and the layout check warns when enlarged numerals overlap the batons under them or each other.
- **Both designers have the sliders, and the checks cover them.** The desktop designer and the tablet page share the same sliders and clamping. The fit and window suites check the defaults, the limits, the drawn sizes, the spec text, the overlap warnings and the size rows. The date selector shows a 6 o'clock window, and the subtitle names VK64.
- Checks: 427 fit + 91 main + 396 window = 914, 171 s.

### 0.27.0-beta.2 — the dial follows the movement, and markers clear the registers

- **The dial's date window now follows the movement.** A design carries `dateHidden` (the **Hide date window** checkbox) instead of a stale date setting, so switching between movements always shows the right window: the NH36 day-date, the VK63 4:30 window, the NH35 and NH34 date, and none on the NH38, ST1901 or VH31. Old saved designs whose window was hidden by a no-date movement show the correct window again.
- **Hour markers under a subdial register are left off.** A marker or numeral that would sit under a register disc is not drawn, so the VK63's 3-6-9 face drops its numerals at 3, 6 and 9 and the ST1901's two-register face drops 3 and 9; the 7750's smaller registers leave every hour marker alone. The spec notes where markers are left off. `dialIndexShape` in `dial.js` is the one measurement of each marker, read by the drawing, the register check and the layout warnings, so the three cannot drift apart.
- **The tablet dial designer keeps the look when the movement changes.** Picking a different movement re-cuts the same design: colour, finish, ink, lume, markers, layout, text, logo, image, shape, maker and name stay, while the cut, date window, registers and 24-hour track follow the movement. A 24-hour track turned off on a GMT movement stays off after switching away and back, and the movement change is one undo step.
- **New checks hold all of it.** The window suite loads the tablet page, sets a look with an SVG logo and a dial image, and drives the movement selector through the NH35, NH36, VK63, ST1901 and NH34. The fit suite wraps `dialIndexShape` and confirms the drawing, layout warnings and register check all read it for every hour position.
- Checks: 399 fit + 91 main + 391 window = 881, 171 s.

### 0.27.0-beta.1 — check the layout, not only the colour

**Android tablet app:** This beta includes the Android tablet dial designer. Download `Watch-Studio-Tablet-Dial-0.27.0-beta.1.apk`. It needs Android 8 or newer. It works offline and needs no desktop app.

**What to download and how to install**
- **Windows desktop app:** Download `Watch-Studio-Setup-0.27.0-beta.1.exe` and run it. If Windows shows **Windows protected your PC**, click **More info → Run anyway**.
- **Android tablet:** Copy `Watch-Studio-Tablet-Dial-0.27.0-beta.1.apk` to the tablet and open it. Allow installs from this source if Android asks. The app uses a test signing key, so Android warns about an unknown developer; allow the install. If you installed an earlier test APK, uninstall it first. Later beta APKs use the same key and install over each other.
- **Check a download:** The matching `.sha256` file has the file's SHA-256 sum.

**What changed in this beta**
- **The dial designer warns when lettering runs into the parts around it.** `dialLayoutNotes` in `dial.js` estimates the width of the brand and sub text from the drawn font sizes and spacing, then checks each line against the hour markers, the register discs, the date window and an uploaded logo. A warning names the line, its estimated width and every marker, register, date window or logo it reaches. Both the desktop designer and the tablet page show the list in a live **Layout check** box beside **Readability check** (`#dlayout` on the desktop, `#tlayoutcheck` on the tablet), hidden when clean, polite and redrawn only when the words change.
- **Lume and face images are checked too.** C3 or BGW9 lume warns when it falls below the 3:1 contrast floor against the base colour and the face actually draws lume on its markers. A dial face image under lettering, markers, tracks or registers warns that the base colour cannot show their contrast and asks for a check against the image itself. Nothing is blocked, so a warning never stops an export or a build.
- Checks: 379 fit + 91 main + 382 window = 852, 166 s.

### 0.26.0-beta.1 — the dial designer on a tablet, with undo, warnings and a watch preview

- **The dial designer has a tablet page.** `tablet-dial/index.html` is a standalone touch-sized designer that loads the same `catalog.js`, `engine.js` and `dial.js` as the desktop app. Pick a movement, a case opening and (where the movement takes them) a catalogue dial to start from; edit the same controls; see the dial at true scale; and save a `.watchlib` for the desktop, the SVG artwork, the maker spec or a copy of the spec as a browser download. The page makes no network calls. A movement change starts a fresh blank starter cut for that movement (a day-date window for the NH36, a 24-hour GMT blank for the NH34, registers and a 4:30 window for the VK63, no window for the NH38), and the movement control lists the movement's features as chips.
- **A shelf of saved designs, and a backup for the whole shelf.** The tablet keeps up to 12 designs in `localStorage` under `watch-studio-tablet-dial-v2`, each with a live thumbnail; **New dial** starts a blank starter, clicking a card switches, **Remove** takes two taps, and **Open .watchlib** brings dials from a file through the desktop's own library rules. **Back up shelf** writes one `dial-shelf-YYYY-MM-DD.watchshelf` with every design's movement, case opening, starting dial and draft plus the active design; **Restore shelf** reads it back, skips rows with no design, renames repeated ids and asks in a confirm bar before replacing the shelf. The restored active design opens and browser storage is written at once; a full-storage warning points at a shelf backup. A draft left by the earlier single-draft page moves onto the shelf as its first design.
- **Undo and redo in both designers.** Both the desktop designer and the tablet page keep the last 30 steps in `dialHistory` from `dial.js`, with **Undo** and **Redo** buttons and Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z. Every change is recorded before it happens, typing and sliders fold into one step within 800 ms, a new change clears Redo, and restoring returns the exact draft, colour, movement, opening and seed. Opening the designer, switching shelf designs or importing starts a fresh history.
- **Readability warnings before a maker quote.** `dialReadabilityNotes` in `dial.js` checks print ink on the base, applied markers on the base and register scales on their own plate against the 3:1 contrast floor the text fallback uses. Both designers show the list in a live **Readability check** box under the maker preset, hidden when clean and redrawn only when the words change; each warning gives both colours, the ratio and the floor, and nothing is blocked.
- **An on-the-watch preview.** Both designers have an **On the watch** toggle that draws the true-scale dial in a steel case ring with a dark rehaut and crown, with sample hands at 10:10:30, the dial's own date window, a red GMT arrow where the movement is GMT or the GMT track is on, and the chronograph centre hand at 12 with register hands on the movement's own layout. The meta line names the sample time; flat previews, exports and shelf thumbnails stay the dial alone. The desktop toggle starts flat on each open; the tablet keeps it across shelf switches.
- **More dial choices and a price lookup.** Dial face images zoom from 25% to 300% with shift sliders that lock below 100%; print ink has its own swatch row with metallic families and nearest Pantone/RAL references in the spec; a date or day-date window clears its hour position of markers and numerals. The Recheck dialog gains **Look up on AliExpress**, which searches in the main process, lists up to six USD listings and fills the price, supplier and today's date from a picked listing. A black PVD square case joins the catalogue (64 cases), and the bare-frame check covers the square ring's outline and finish as well as the round one.
- Checks: 372 fit + 91 main + 379 window = 842, 166 s.

### 0.25.0-beta.31 — the front ring is cut from the case's own metal

- **The bare case wore a steel ring.** A case with no insert is drawn with a front frame around the dial, and that frame was painted with the steel tone while the body, the lugs and the pushers carried the case's finish. On a black PVD, titanium or rose gold case it left a bright silver band about 3 mm wide between the dial and the case edge, so the watch did not read as one metal at the front.
- **The frame is painted like the body.** The no-insert branch of `bezelSvg` in `app.js` now paints the ring — and the rounded-square frame a square case uses — with `casePaint(cs)`, so a bare case is drawn in the finish it names, and the dark inner line that marks the glass seat stays. The hint on the bezel tray said leaving a case bare shows "a polished ring"; it now says the ring is in the case's own finish. The sloped insert's bevel, the crown, the bracelet and the buckle still draw in steel, because they belong to the bezel and the strap, not the case.
- **The window suite holds it.** A black PVD case, a titanium one, a rose gold one and a plain steel one are each fitted with no insert, and the frame's fill is read back against the case body's in the drawing. The check compares the two fills it reads out of the page and does not name a gradient id, so a case added later is held by the same rule and a frame left in steel fails it.
- Checks: 330 fit + 86 main + 342 window = 758, 151 s.

### 0.25.0-beta.30 — a finish cannot exist without the tone it is painted in

- **The finish lived in three lists.** A case named its finish in `CASE_FINISHES` in `catalog.js`, the drawing painted it from a separate `CASE_PAINT` map and eight hand-written gradients in `app.js`, and the window check named those same eight gradients again by id. The three agreed because they were kept in step by hand, so a tenth finish added to the catalogue would have been drawn in steel — or in nothing — and no check would have said so.
- **One row now owns the finish.** Each row of `CASE_FINISHES` carries its `id`, its `tone` and the colour stops of that tone, so the catalogue, the drawing and the checks read one list. `finishGradients()` builds one `<linearGradient>` per row when the drawing is set up, and `casePaint(cs)` looks the case's finish up in that list and paints the body, the lugs and the pushers with the row's tone, so a finish that exists is a finish that can be painted. The brushed case's banded stops moved into `catalog.js` beside its row (`CASE_BRUSH_STOPS`), which leaves no finish with a special case in the drawing. Steel keeps the id `steel` because the crown, the buckle and the bracelet also draw with `url(#steel)`, and the other eight keep their old ids, so no other call site moved. A stale save that names a finish the list no longer holds still falls back to steel rather than drawing nothing, and `npm run catalogue:check` keeps such a value from shipping.
- **The checks compare lists instead of naming ids.** The fit suite reads its ids and tones out of `CASE_FINISHES` and holds two rules the old check could not: every finish carries the tone the drawing paints it in, and no two finishes share one — each with a case that must fail (a row with no tone, and two rows painted with one tone). The window suite reads the `id=tone` pairs out of the page and holds every case's `data-finish` and fill against that list, then asks the drawing for a gradient per tone and for no tone drawn twice. Neither suite writes a gradient id any more, so a finish added to the list is checked without the tests being edited.
- **A broken row is refused where it is written.** `npm run catalogue:check` fails on a finish row with no id, no tone, a tone another row already uses, or fewer than two stops that are not `#rrggbb`.
- Checks: 330 fit + 86 main + 338 window = 754, 146 s.

### 0.25.0-beta.29 — a finish on every case, painted in the tone it names

- **The finish was a name, not a look.** Seven finishes were sold — black PVD, bronze, gold plate, titanium, brushed, polished and bead-blasted — and every one of those cases was drawn with the same polished-steel tone, so a black PVD case and a steel one differed only in the words under them. Every case now carries a `finish` from `CASE_FINISHES` in `catalog.js`, and the drawing paints the case body, its lugs and its pushers with that tone.
- **Nine tones, and 18 cases stop reading as plain steel.** Steel 45, black PVD 6, titanium 3, brushed 2, polished 2, bead-blasted 2, bronze 1, gold plate 1, rose gold 1. The crown, strap, bezel and dial keep their own materials: they are separate parts, so a black PVD case with a steel crown is what the build actually is.
- **The wall is the case's own.** A brushed case gets banded metal rather than a highlight, bead-blasted a flat matte, polished a brighter and sharper set of stops, and the five coloured finishes their own metal, so the same lighting reads across the catalogue instead of only on steel.
- **Two slips are refused at the row.** `npm run catalogue:check` now fails on a case with no finish, on a finish the drawing has no paint for, and on a name that claims a finish the row does not carry (`40 mm chrono case, black PVD` carrying steel); the fit suite holds all three rules with the cases that must fail, and the window suite holds a black PVD case, a brushed one, a rose gold one and a steel one drawn in their own tones, with all eight paints present in the drawing.
- Checks: 326 fit + 86 main + 338 window = 750, 146 s.

### 0.25.0-beta.28 — thirty more cases, each one a whole watch

- **Thirty more cases, so every footprint has a range.** The catalogue held 33 cases, and three of the six footprints had almost nothing: one 7750 case, two ST19, two Miyota 9015 and three quartz. It holds **63** now — NH35/36/38 (and the NH34, which mounts the same way) 31, Miyota 9015 6, VK63 8, ST1901 6, 7750 5, quartz 7 — taken from the four shops already in the catalogue: AliExpress, Namoki Mods, Esslinger and Cousins UK.
- **A case is not added until the catalogue can finish it.** A case needs a crystal and a chapter ring that meet its seat, an insert where it has a bezel recess, a dial of the family's size through its opening, a strap for its lugs and a crown for its tube, so the new rows are built from parts that already exist rather than adding a case nobody can assemble: 30.0, 30.5, 30.6 and 31.5 mm seats, 18, 20 and 22 mm lugs, `sii-dt` and `miyota-std` threads, and a 38.0 bezel recess only where a 31.5 mm seat keeps the ring visible under the insert.
- **A new check holds the case as a whole.** The fit suite held each layer on its own; it now also builds every case into a complete watch of its own family — a movement of its footprint, a dial through its opening, its crystal, a hand set for that movement, a strap for its lugs and a crown for its tube — and fails on any part that blocks. All 63 pass, so a new case that only nearly works is caught at the row, not in the tray.
- **The shapes carry over.** The square case has a 36 mm sibling with its own 31.0 square crystal and a 27.0 square dial, and there is a second tonneau at 39 mm, so a square or barrel build no longer has one case to choose from.
- **The 30 new cases carry the day their prices were read**, `2026-12-10`, so the earlier 259 parts keep 8 December and the parts list still reports the oldest date on the bench.
- Checks: 320 fit + 86 main + 333 window = 739, 144 s.

- **Forty more hand sets, so the hands tray is a choice and not a single card per calibre.** The catalogue held 16 sets: six for the NH35/36/38, two for the NH34, two for the VK63 and one each for the Miyota 9015, the ST1901, the 7750, the VH31 and the Ronda 515. It holds **56** now, and every movement has at least five: NH35/36/38 16, NH34 6, Miyota 9015 6, VK63 7, ST1901 5, 7750 5, VH31 5, Ronda 515 6.
- **The six drawings the window already draws, in the finishes the shops stock.** A set is Mercedes, snowflake, baton, dauphine, leaf or pencil, and steel, gilt, blued, black, white or rose gold. Nothing new had to be drawn: `handShape` in `app.js` already has all six, so a set that named a seventh shape would have fallen back to a plain baton and said nothing.
- **Each set is cut for its own pinions before it is listed.** The bores are the movement's own — 1.50/0.90/0.20 for the NH35 family, plus the 2.20 GMT hand on the NH34; 1.52/1.00/0.17 for the Miyota 9015; 1.50/0.90 with a 0.32 subdial and a 0.20 centre seconds for the VK63; 1.40/0.95/0.28 with 0.29 and 0.25 for the ST1901; 2.00/1.20/0.25 with 0.25 and 0.20 for the 7750; 1.20/0.70 with a 0.17 seconds pinion for the VH31 and 0.20 for the Ronda, whose 515.24H also takes a 0.20 GMT hand. A set with a bore off by 0.30 mm blocks, one off by 0.02 warns, and an extra hand warns, so a set that does not belong to the movement it is in says so instead of drawing a hand that cannot sit on the pinion.
- **The 40 new sets and their prices carry the day they were read**, `2026-12-10`, so the earlier 163 parts keep 8 December and the parts list still reports the oldest date on the bench; the prices are the rough estimates the catalogue's header describes.
- Checks: 319 fit + 86 main + 333 window = 738, 143 s.

- **Fifty-six more dials, so every calibre has a real choice.** The catalogue held 42 dials and most were cut for one movement: the 7750 had two, the ST1901 three, the Miyota 9015 three, and the quartz calibres three or four. It now holds **98**, and each movement has between seven and thirty-five: NH35/36/38 35, NH34 10, Miyota 9015 9, VK63 13, ST1901 8, 7750 8, VH31 7, Ronda 515 8. Every style is taken from what the four shops already in the catalogue sell, in their own ranges: Namoki's NH35 line (its S$45–65 band, about $33–48, with its 132 NH35 and 11 NH34 styles), the cheaper AliExpress prints, Esslinger's 7750 and ST19 dials, and Cousins UK for the quartz and dress faces.
- **Each one is cut for its own calibre, so a new dial cannot be a blank cell.** A dial has to name the movement family its feet suit, the register layout its chronograph drives (`369`, `39` or `6912`), a date the movement has or a hidden window where it has none, and a diameter the case opening passes. The adds follow those rules rather than sitting beside them: the GMT faces carry the 24-hour track, the two-register ST19 faces keep the small seconds at 9 and the 30-minute counter at 3, the 7750 faces keep 30 minutes at 12, seconds at 9 and 12 hours at 6, and the VH31 faces are undated because that calibre has no date wheel.
- **The new prices carry the day they were read.** A part may carry its own `checked`, so the 56 dials added here say `2026-12-10` while the 163 parts read before keep `2026-12-08`; `npm run catalogue:check` prints both dates and the oldest five parts, and the parts list still reports the oldest date on the bench. The prices are rough estimates, as the catalogue's header says, and leave out shipping, duties and a maker's labour.
- **Two checks held a number, and now read the catalogue.** The fit suite required the 7750's seed list to be exactly the two dials it had and the ST1901's exactly three, so a dial added to the catalogue would have failed them; both now require every catalogue dial of that movement to appear, which is the rule they were meant to hold. The window suite's version of the same check counted three options and now reads the catalogue too.
- Checks: 319 fit + 86 main + 333 window = 738, 141 s.

- **Two parts cannot share an id any more.** The price check held a part's price, supplier and date; nothing held its id. A repeated id is silent in the app: `partOf` finds the first part with that id, so a build that named the second one opens with the wrong part fitted and no note. Every layer, the six tools and the six starting builds are now walked once, and an id used twice is an error — `163 ids across 9 layers, 6 tools and 6 starting builds — every one its own`.
- **Every reference resolves.** A part names things that are not in the file it is written in, and a name that is not there reads as a blank cell rather than an error: a supplier with no entry in `SUPPLIER_SITES` leaves the part row with no link, a starting build naming a part that has left the catalogue opens with an empty layer, and a `family` no movement declares is a part no movement can take. All of them are checked now, and the `family` rule reads the two senses the engine already uses: a **case** names the movement footprint it is cut for (the quartz cases are `qt25`, a mount), while a **dial** and a **hand set** name the movement family their feet or pinions are made for. The first version of the rule did not, and reported the three quartz cases — the rule was what needed fixing, not the data. Output: `4 suppliers (of the 4 with a shop link), 45 part ids named by a starting build and 102 part families — every one resolves`.
- **One rule, three callers.** `scripts/catalogue-hygiene.js` holds the checks, `npm run catalogue:check` prints and fails on them, `test/fit-check.js` runs the same function with four cases that must fail (a repeated id, a shop with no link, a starting build naming a part that is gone, a family no movement declares, and a case cut for a mount none has), and `.github/workflows/ci.yml` runs the command as its own step, so the script, the suite and CI cannot drift apart.
- Checks: 319 fit + 86 main + 333 window (ten new) = 738, 146 s.

- **The send is a number now.** The save measurement timed what a change costs once the state has landed — the stringify and the write — and left out the hop from the page to the main process, which was assumed to be the biggest part of a change. It is not. The window suite builds the same worst case (eight dials with a 720 px logo and a 1200 px printed face each, forty builds, 7,336,518 bytes) and hands it across the real bridge five times to a handler that counts it and drops it: **14 ms median (13–17 ms)**, every dial's artwork arriving, then the app's own path writes the whole state, 7,336,518 bytes on disk. That is 14 ms against 7.1 ms to stringify and 6.3 ms to write — about 27 ms for a whole change at the caps, which is why the save stays one file.
- **The budget covers the hop.** `BUDGET.hopMs` is 400 ms, beside the 12 MB state, the 400 ms write and the 400 ms stringify, and the window suite fails a hop over it. `npm run save:measure` says on its own line where the hop is timed, because only a window can time it; the window suite reaches it through `desktop.probeState` → `state:probe`, which is registered and exposed only in a check run and stores nothing.
- Checks: 309 fit + 86 main + 333 window (four new) = 728, 145 s.

### 0.25.0-beta.23 — the save, measured before anything was split

- **A number for the whole save.** Every change sends the whole state — the bench, the build library, every saved dial with its logo and printed face — to the main process, which writes it whole; that is why the save is throttled to 150 ms, or 1 s while a drag continues on a large build. Whether to split it was a guess. `scripts/save-measure.js` (`npm run save:measure`) builds the worst case the app's own caps allow — eight dials, each with a 720 px logo and a 1200 px printed face, and forty builds — and writes it through the real store: **7.01 MB of text, `JSON.stringify` 6.9 ms, the write 6.3 ms, the back-up copy 6.3 ms, no temp file left**, against the 16 MB the store will accept. A build with no artwork is 1.1 KB.
- **So it stays one file.** A split would save a few milliseconds of a save that happens at most once a second, and would put the failure modes of a partial write in the way of the one thing that must never break. The decision is held by checks, not by this paragraph: the main suite runs the same measurement and fails on a state over 12 MB, a write over 400 ms or a stringify over 400 ms, and on artwork that does not come back from a save that heavy.
- Checks: 309 fit + 86 main (five new) + 329 window = 724, 142 s.

### 0.25.0-beta.22 — two builds, side by side, read-only

- **The library compares two builds.** Choosing between two specs is the decision a build actually asks for, and the library had no way to show it: **Compare two builds…** beside **Save a copy** opens a read-only view — two pickers over the saved builds, then a column each with the total, the date its prices were checked, how many parts it has chosen, the fit in words (`3 parts block the build.` / `Nothing to fix — everything fits.`) and the notes that block it, named line by line. Nothing is adopted and nothing is saved: the bench, its total, the library and the build it points at are exactly as they were when the view closes.
- The fit check and the comparison say the same words: `fitClauses` in `engine.js` builds the clause list once, `fitSay` turns it into the announcement, and `fitNotes` now takes any bench-shaped object, so a build held in the library is measured by the same rules as the one on the bench.
- Checks: 309 fit + 81 main + 329 window (eight new) = 719, 142 s — the window suite saves two builds with known totals, opens the view, requires both pickers to list the library and nothing in it to be a button that changes a build, checks each column's total against the engine's own maths for that build, the fit words, the notes, the part counts, and that Escape closes it with the library, the entry and the total unchanged.

### 0.25.0-beta.21 — a 50 mm bar on the build sheet, so a scaled print shows itself

- **The sheet carries a bar of known length.** The dial is drawn at 1:1 and the caption says so, but a printer set to "fit to page" shrinks it and says nothing: the maker cuts to a dial that is 4% small. The dial figure now carries a 50 mm bar under it — a bracket 50 mm wide, borders included, with `50 mm` under it and the line `Measure the bar: 50 mm at 100%. If it is not 50 mm, the page was scaled and the dial is not true size.` The figure is 50 mm wide, so the dial sits centred over the bar and the note wraps inside it instead of stretching the spec table beside it.
- Checks: 309 fit + 81 main + 321 window (three new) = 711, 136 s — the window suite renders the sheet's own HTML in a frame at A4 width and measures the bar: 50.00 mm, in the dial figure, with the caption `50 mm` and the sentence word for word. A width in the markup is not a width on paper, so the check measures rather than reads.

### 0.25.0-beta.20 — the fit check says what changed, out loud

- **A blocked or warned build is announced.** The Fit check panel redrew its whole note list on every change, so it was not a live region and nothing was announced: a part that stopped fitting passed in silence for anyone using a screen reader. A hidden line beside the notes now carries one sentence — `Fit check: 2 parts block the build. Dial not chosen yet.`, `Fit check: the hand stack needs a check. Hand clearance: …`, or `Fit check: everything on the bench fits.` — in a `role="status"` region with `aria-live="polite"` and `aria-atomic="true"`, and it is written only when the sentence changes, so a redraw with the same words is not an announcement. The notes themselves stay out of the live region: the list is what the eye reads, not the ear.
- The words are a rule, not a string in the page: `fitSay` in `engine.js` builds the sentence from the notes, so the headless suite holds every wording and the window suite holds the wiring.
- **Corrected after release:** the hand-clearance warning is about the height of four parts together, not one part, so it is named as the stack — `Fit check: the hand stack needs a check.` The beta.20 installer still says `1 part needs a check`; the tree and its checks say the stack, at 309 fit + 81 main + 318 window = 708.
- Checks: 308 fit (five new) + 81 main + 318 window (five new) = 707, 138 s — the fit suite checks the clean sentence, one block, two blocks, a warning, and a block with two warnings naming only the first reason; the window suite checks the live region's role, `aria-live`, `aria-atomic` and that it is 1 × 1 px and clipped, that `#fitnotes` is not itself a live region, the clean sentence on a VH31 build, `Fit check: 2 parts block the build. Dial not chosen yet.` after a calibre change drops the dial and hands, and the clearance warning announced as a check that ends with the panel's own first reason.

### 0.25.0-beta.19 — the release says which channel it is, and the app agrees

- **The version decides the channel.** Every release was a prerelease, so the Releases page had no **Latest** and a tester could not tell which build to use — worse now that `.watchbuild` and `.watchlib` carry a format version. `release.yml` reads the version with `scripts/channel.js` and publishes from it: a `-beta.N` version is a prerelease and never Latest, a version with no suffix takes the Latest badge. A re-run of a tag sets the same flags, so a beta cannot pick the badge up by accident. The rule itself is `src/main/channel.js`, so the workflow, the app and the report read one answer.
- **The app says which one you run.** **Help → About** puts the channel over its detail — `Beta build: a prerelease. The Releases page marks the newest stable build as Latest.` or `Stable build: the Releases page marks it as Latest.` — and **Help → Copy a report** carries `Channel: beta` under the version, so a pasted report says it too. A version the app cannot read gets no channel line rather than a claim.
- Checks: 81 main (four new) + the two other suites, all green at 128 s — the rule over `0.25.0-beta.19`, `1.0.0`, `0.25.0-rc.1`, an empty version and a missing one; the two About lines word for word; `scripts/channel.js` required to print the channel the app would give the version in `package.json`; and a report required to carry `Channel: beta` on its own line and no channel line at all when it has no version.

### 0.25.0-beta.18 — the dial library says how full it is, and makes room

- **The count is on show at every size.** The dial library holds eight designs, because every design can carry a logo and the saved state is sent whole on each change — and the only sign of the limit was a refusal after the fact. The Dial tab's strip now carries `0 of 8` on a fresh copy, `3 of 8` partway and `8 of 8 — full` at the cap, and an empty library says `None saved yet — a design you use from the designer is kept here.` instead of the strip being absent.
- **A design that did not fit is offered a place.** Opening a `.watchbuild` whose dial artwork does not fit used to leave the artwork out with only a line to say so. That line's toast now carries **Replace a dial…** beside **Undo**: one chooser lists the eight saved dials, the one picked keeps its place in the library and takes the new design, and the new dial is fitted — `Replaced “Cap dial 3” with “Ninth dial” and fitted it.` Close, Escape and **Keep the library as it is** leave every design as it stood. A toast can now carry more than one action, which is what puts the offer beside the step back.
- Checks: 303 fit + 77 main + 313 window = 693, 128 s — in the window suite the Dial tab is required to read `0 of 8` on a fresh profile with the empty line, `8 of 8 — full` with eight designs, a build opened with a ninth design to offer both Undo and Replace, the chooser to list all eight dials, the pick to keep eight with the ninth's design at the chosen place and fitted on the bench, and the toast to name the dial it replaced. The existing delete checks now read the count back with the rows, so a delete that leaves the strip at `0 of 8` is the one that passed.

### 0.25.0-beta.17 — the assembled watch as a picture

- **The assembled watch saves as a picture.** The window drew the watch at true scale, but the only ways out were a PDF with a sheet around it and the dial on its own as SVG, so a build could not be posted anywhere without a screenshot of the app. **Save a picture…** under the preview — or File → **Save a picture of the watch…** — writes one PNG of the watch on the stage's dark backdrop: 1323 × 2173 px at 600 dpi, with the dpi written into the file, so a print at 100% comes out at 56 × 92 mm and a 40 mm case measures 40 mm. The strap is drawn longer than any frame, so its ends fade into the backdrop instead of stopping at an edge. The toast names the file, its pixels and the size it prints at.
- **One drawing, so the picture cannot drift.** The canvas and the picture are the same list of parts — `watchPartsSvg()` in `app.js` — with the picture adding only its own frame and backdrop. The page rasterises that SVG on a canvas; the main process writes the bytes, as it writes every file, and checks them by their PNG signature, so a payload that says PNG and is not one never reaches a disk. The dpi is a `pHYs` chunk written after the header, where Windows, macOS and most viewers read it.
- Checks: 303 fit + 77 main + 307 window = 687, 129 s — a name typed without the extension still becomes a `.png`, a picture is taken only when its bytes are one (a JPEG data URL, plain base64, a PNG data URL holding other bytes, an empty one and one over the limit are all refused), the header's own width and height are read back, the `pHYs` chunk sits right after the header with the right pixels per metre and a valid CRC, and a dpi outside 72–1200 is clamped. In the window suite the stage's button is required to read **Save a picture…**, the SVG to be a standalone document in millimetres with the backdrop, the case and the hands in it, the saved file to be a PNG of 1323 × 2173 px at 600 dpi, and the toast to name the file, the pixels and the printed size.

### 0.25.0-beta.16 — an empty export stops, and the import says it once

- **An empty library writes no file.** **Export library…** opened a save dialog and wrote a document with nothing in it, and **Import library…** then refused that same file as "nothing in it" — a round trip that could only fail. The export now stops before the dialog opens, with one line: `Nothing to export yet: the library is empty.` Nothing to send means no saved builds, no saved dials, no parts from links and no price rechecks; one of any of those is enough to export. The rule is `libraryHasSomething` in `src/renderer/library-file.js`, so the headless suite checks it rather than the page.
- **The import toast is one sentence.** A file that added nothing said it four times over: `Imported 0 builds and 0 dials. 1 build was already here. 1 dial was already here. 1 build and 1 dial are here now.` The note now counts only what happened and closes with one full stop — `Imported nothing new — 1 build and 1 dial were already here.` A file that brings something names what came in and what was left alone: `Imported 2 builds and 1 dial — 1 build was already here.` The "N builds and N dials are here now" tail is gone, because the list beside the toast already shows it.
- Checks: 303 fit + 72 main + 303 window = 678, 128 s — an empty library has nothing to send, one build or one dial or one linked part or one recheck is enough, the note for an import that adds nothing is exactly one line, and the note for an import that brings something names only what came in. In the window suite the library is emptied, the export button is pressed, and the toast is required to be the one line with no dialog opened; the state is then put back and a file with a build is required to count as something to send. The import that adds nothing is required to read `Imported nothing new — … already here.` and the `.watchlib` double-click to read `Imported 1 build.`

### 0.25.0-beta.15 — a library opens by double-click

- **A `.watchlib` opens from Explorer.** The whole library could only come in through **Import library…**, so handing one to someone meant telling them which button to press. The installer now claims `.watchlib` beside `.watchbuild`: double-click one and Watch Studio starts on it, or merges it into the window that is already open, with the same toast an import gives. Nothing already in the library is replaced, a dial that arrives is reused rather than duplicated, and a file whose name says library but which is not one is refused by name instead of adding anything. The extension decides — a `.watchbuild` still opens on the bench, a `.watchlib` merges — because the extension is all Windows knows.
- Checks: 300 fit + 72 main + 300 window = 672 — two in the main suite read the arguments Windows hands the app for a double-click: a `.watchlib` in the list is the library to open, and each file is recognised only by its own extension. In the window suite, a launch carrying a library file is required to merge it at startup with the import's own toast, a second launch while the app runs is required to merge into the window that is already there, and a file that is not a library is required to say so and leave the library as it was.

### 0.25.0-beta.14 — the whole library in one file

- **Every build and every dial go out as one file, and one comes back in.** A `.watchbuild` is one build, so moving to a new PC — or handing a season's work to someone else — meant copying `build-state.json` by hand and hoping the format matched. **Export library…** in the Build library (or File → **Export the whole library…**) writes a `.watchlib` document holding every build, every saved dial with its artwork and logo, the parts added from supplier links, and the price rechecks you made. **Import library…** (File → **Import a library…**) reads one back and merges it: a build, a dial or a part that is already here is left alone, so importing the same file twice adds nothing and a library from another machine never replaces your own work. A build whose dial arrives under a different id follows that dial, and a dial that will not fit — the dial library holds eight — leaves its build without artwork rather than pointing at a different design that happens to hold the id. The toast says what came in and what was already here.
- **A file that is not a library is refused before anything moves.** The document carries a format name and a version, refuses a file written by a newer Watch Studio by name, and an empty one says it has nothing in it. The size limit is 48 MB, read in the main process like every other file.
- Checks: 300 fit + 70 main + 297 window = 667 — the file's format, version and contents; a file that is not a library, one from a newer version and an empty one each refused; an import into an empty library bringing a build, a dial, a linked part and a price recheck; a second import of the same file adding nothing and saying what was already here; a dial whose id is taken getting one of its own with its build following it; a full dial library leaving the extra dial out but still bringing its build; a part with no link not imported; and a recheck made here not overwritten by the file. In the main suite the name gains `.watchlib`, a library is read with its own name, and one over the limit is refused by size. In the window suite the panel's two buttons, the export, the read-back through the file handler, an import that adds nothing, an import that adds one build by name and reaches `build-state.json`, and a file that is not a library refused with the library unchanged.

### 0.25.0-beta.13 — the spec knows which job it is, and the panels fit

- **The spec is written for the job the maker does.** A one-off dial is either made to order — the maker cuts, finishes and prints it — or a UV print onto a blank the maker already stocks, and the two ask for different things. The designer now has **Maker preset** beside the design name. Each preset writes its own MAKER PRESET section into the spec — what the maker supplies, what you supply, how the markers are made, whether there is any tooling, and what proof to expect (a physical sample for made to order, a print proof on paper for a blank) — and adds its own lines under CONFIRM BEFORE PRODUCTION, because the questions a maker asks back are exactly where the two differ. A printed blank says plainly that applied indices are not part of it and need the made-to-order preset, in the designer, in the spec and on the build sheet, which now names the preset as well. The choice is kept with the design (`maker`), so it travels in a `.watchbuild` and reaches the maker with the rest.
- **The two new panels were looked at, and tightened.** The proof checklist's rows were long enough to wrap onto a second line and the swatch row left a ragged two-square row at the end. The eight items are now short enough to sit on one line each, with the reason on hover; the swatch grid is fifteen to a row, so the 30 references make two even rows; and the maker preset gets a row of its own instead of squeezing the note beside the name field.
- **A backup list could show the older copy first.** Copies in `%APPDATA%\Watch Studio\backups` were ordered by the file's own timestamp, and Windows gives several files written in one tick the same one, so the names decided the tie — ordered by the system's language rules, which read `…-2.json` as the same word as the plain file and left the earlier copy on top. The twelve kept could then be the wrong twelve. The name now carries the order (its second, then its number), so the list is newest first and pruning drops the old end.
- Checks: 289 fit + 67 main + 289 window = 645 — two presets with ids, wording and confirm lines; an unknown id resolving to made to order; a design naming a preset that reaches its part; a printed blank warning about applied indices while made to order does not (and not for printed indices either); the spec carrying the preset section, the blank's own tooling and sample lines, the made-to-order sample line, and each preset's confirm lines without the other's. In the window: the preset select changes the spec the designer writes and the warning beside it, going back to made to order drops the warning, and the sheet names the preset. The backup order is held by a check that gives two copies the same timestamp and requires the numbered one first.

### 0.25.0-beta.12 — the maker's swatch is chosen, and the proof goes with the build

- **The colour reference is picked, not guessed.** A dial's spec named the nearest Pantone and RAL entry it could find for the screen colour, which is the app guessing at what a maker's swatch book says. The designer now carries a **Pantone / RAL swatch** row beside the base colour with the 30 standard references it knows: pick one and the design keeps it, so the manufacturing spec and the build sheet print that entry with `· chosen swatch` and the note under the colours says the maker matches this reference. A plain swatch or the free colour picker drops the choice again, and a choice that no longer matches the colour — because the colour was changed afterwards — is ignored rather than printed beside the wrong hex.
- **The proof checklist is part of the build, and it reaches the maker.** What has to be confirmed before a one-off dial is ordered lived in the owner's head. Under **Fit check** there is now a **Proof checklist** of eight items — the physical swatch, the 1:1 proof, the dial feet, the centre hole and aperture, the lume, the fit against the drawings, the price and lead time, and the payment and delivery terms. A tick is kept with the build (the library, a `.watchbuild`, and the maker folder), carries the day it was ticked, and is normalised on load, so a hand-edited save cannot invent one. **Send to maker…** now writes `proof-<build>.txt` — every item, ticked or not, with the count and the plain line that an unticked box is not confirmed — and the build sheet carries the same table with ☑ and ☐, so what is still open is on the page the maker reads.
- Checks: 281 fit + 66 main + 285 window = 632 — every swatch carries a Pantone and a RAL name and no hex twice, a swatch hex is its own reference while an off-list colour still gets the nearest, a chosen swatch prints as chosen and a stale choice is dropped, the checklist's eight items are unique, a tick keeps its day and the count follows, an unknown item, a bad day and `2026-02-31` are refused, and the file writes every box either way. In the window: the panel lists all eight and starts at 0 of 8, a real click ticks one and stamps the day, the tick reaches `build-state.json`, the sheet and the bundle's `proof-*.txt`, and unticking drops it; the designer offers the 30 swatches, a pick sets the colour and makes the spec print that reference instead of a nearest guess, and a plain swatch takes it back.

### 0.25.0-beta.11 — a maker folder you can email, and a box whose words are checked

- **The maker folder is something you can send.** **Send to maker…** wrote the build file, the artwork, the spec and the logo into a folder, and left out the build sheet — the one page a maker actually reads. The folder now carries `build-sheet.pdf` as well, printed by the app from the same sheet the PDF button makes, plus a `readme.txt` that says what each file is, and a zip of the whole folder beside it, so one attachment is the whole send. A second send no longer replaces the folder a maker already has: it takes `Diver v1 (2)`. The zip is written by the app itself, with no new dependency.
- **The error box's words are checked now.** The box an uncaught exception puts up was built from text inside the main process, and no check run can click a native box, so nobody had read it back. Its title, message, detail and buttons now come from one function with the same text, which the main checks read — so the box cannot drift from what this changelog says it does. The box a copied report gets is checked the same way.
- Checks: 267 fit + 65 main + 272 window = 604 — the readme naming every file and wording the sheet, build and artwork, the zip as a real archive with an entry per file, a second send getting its own folder with the first untouched, the box's wording and button order, and — in the window — a real send whose folder carries a PDF, the readme and the zip.

### 0.25.0-beta.10 — the report works with a blank window, and a failure says so

- **Help → Copy a report no longer needs the window.** The report used to be assembled by asking the page for the bench and the parts, so the one case it exists for — a window that is blank — was the one case it could not answer. The page now hands the main process a snapshot of the bench and the fitted parts whenever either changes, and the report is built there and copied from there. It also stops asking a page that has stopped: a window that died gets a native box saying the report is on the clipboard, because a toast would be drawn into a page that is not running.
- **An uncaught exception in the main process says so.** It was logged and nothing else, so the app looked like it was working while every click behind the failure did nothing. A box now names the error, says the build is where it was left, and offers **Copy a report** — which puts the report on the clipboard and confirms it — or **Keep working**. A promise nothing handled is still only logged, because a cancelled dialog is not worth a box. The app still keeps running and still writes the build on close.
- Checks: 267 fit + 56 main + 270 window = 593 — the kept snapshot is read for strings, twelve parts, cut lengths and an empty one; the window suite asks for a report with nothing sent from the page and requires the bench and the parts anyway, then raises a real error inside the main process, requires it in the log as `main`'s own with the app still answering, and requires the next report to name it.

### 0.25.0-beta.9 — a crash leaves a log, and a report you can paste

- **A failure is written down instead of vanishing.** A tester who says "it broke" used to leave nothing to look at: nothing wrote a log, and the advice for a blank window was a DevTools console a hobbyist does not open. Every error the app survives is now written to `crash.log` in `%APPDATA%\Watch Studio`, beside the saved build — a throw in the main process, a promise nothing handled, a throw in the page, a window that stops — with the local time, whether it came from the app or the page, and the stack. The same error twice inside two seconds is written once, because a broken redraw can throw on every frame, and the file rolls into two older copies at 256 KB rather than growing without limit. The app keeps running after one: a failed redraw should not take the build on the bench with it, and the close still writes the build out.
- **Help → Copy a report puts the whole story on the clipboard.** One block of text: the version, the Windows build, Electron / Chromium / Node, the saved build's size and path, the name of the build on the bench, the fitted parts with their prices, the newest error, the `…-broken.json` a save that would not read was kept as, and where the log is. It carries no dial artwork and no link from a supplier listing, because it is pasted into a message. Paste it into a report and the failure can be looked at instead of guessed at.
- Checks: 267 fit + 52 main + 267 window = 586 — the log's stamp and source, an error repeated inside the same moment written once and again later, one long stack cut, the roll into two older copies with no third, and a report that names the app, the PC, the bench and the parts, puts the last error on one line, names the rescued save, and keeps out a listing's link and a part with nothing in it. The window suite throws a real error in the page and requires it in that profile's log, then reads the report back from the same call the menu makes.

### 0.25.0-beta.8 — a price can be rechecked without a release

- **Every priced row can be rechecked.** The catalogue's prices are shipped data, so a supplier's change waited for the next beta and the total drifted from what a part actually costs. Each row in the parts list now has a **Recheck** button: it opens that part's price, supplier and the day it was read, and saving the note overrides the catalogue for that part — the row, the total, the suppliers row, the date line and the build sheet all follow it. **Use the catalogue** drops the note again, so a later refresh of the shipped price reaches the part once more.
- **Your own rechecks are named as yours.** The date line under the total says how many of the numbers you checked yourself, so "nobody rechecked this" no longer reads the same as "no refresh has shipped". The notes live in the app's own data (`priceChecks` in `build-state.json`, keyed by part id); a note that is not a price above zero, a supplier and a real day is dropped on load, and a day in the future is refused. `npm run catalogue:check` says in its own output that it reads the shipped catalogue only.
- Checks: 267 fit + 40 main + 263 window = 570 — the row, the total moving by the difference, the date line, the build sheet, the refusal of a zero price, going back to the catalogue, and a broken note being dropped on load.

### 0.25.0-beta.7 — a build that has lost a part says so

- **A saved build whose parts have gone is no longer silent.** Opening a build drops any part the catalogue no longer knows, so an old build never opens with a broken part fitted, but it did that without a word: the bench opened with an empty layer and a build from another machine, or an older version, quietly became a different watch. The toast that opens it now names the parts — `2 parts in this build are no longer in the catalogue: case, hands` — and the same line comes when a library build with a missing part is loaded. The library row carries a **2 gone** marker whose tooltip lists them, so a build that has drifted is visible in the list before it is opened. Nothing else changes: the part is still dropped.
- Checks: 267 fit + 40 main + 257 window = 564 — a file with two gone parts is required to name `case, hands`, a library build with one is required to carry the marker and to say so when it is loaded, and a build save followed by an open in another folder is required to leave that folder in `settings.json`.

### 0.25.0-beta.6 — the build file is a file you keep working in

- **Ctrl+S saves over the file the build came from.** Every save used to ask, so a build opened from a `.watchbuild` could not be saved back to it, and the loop of edit, save, send, edit broke at the save. Open a file or save one, and **Ctrl+S** now writes straight over it with no dialog; **Save build as…** still asks, and a build with no file of its own — a fresh state, or one dropped on the window — asks once and is that file from then on. The save and open dialogs open at the folder the last build file came from, and the toast names the file that was written.
- **A double-click opens the build.** The installer claims `.watchbuild`, so Explorer opens the file in Watch Studio: when the app is closed it starts on that build, and when it is open the running window takes it instead of a second window appearing. A file that is not a build says so. A build opened this way arrives with the same one-step undo a file opened from the menu gets, and stepping back from an open forgets its file, so the next save asks rather than writing the older bench over the newer file.
- Checks: 267 fit + 40 main + 253 window = 560 — the arguments Windows passes for a double-clicked file are read in the main suite, and the window suite drives Ctrl+S as a real key against a file on disk and opens a build from an argument, both at startup and with the app already running.

### 0.25.0-beta.5 — a bench that is replaced can be stepped back from

- **One step back from a style, a library build or an opened file.** Each of those replaces every part on the bench at once, and the bench they replaced was kept nowhere: a style chosen by mistake, the wrong build loaded or the wrong file opened meant rebuilding by hand. Each now leaves a toast that says what happened with an **Undo** button, and Ctrl+Z does the same while that toast is up. The step is the saved state as it stood, so it goes back through the same validation a save read at startup gets, and it brings back the bench, the build it was working on and the library.
- **The step ends with its toast.** Ten seconds after the message goes, the way back goes with it, so Ctrl+Z can never reach past the action just taken and undo an afternoon of part changes. A restore keeps the copy it already takes instead, and a part changed by hand is still changed by hand.
- Checks: 267 fit + 37 main + 246 window = 550 — a style, a library build and an opened file are each required to offer the step, taken once by mouse and once by Ctrl+Z, with the bench read after it.

### 0.25.0-beta.4 — the restore chooser says what is in each copy

- **A backup is offered with its builds, not just a date.** File → **Restore a backup…** listed six copies as a time and a size, so choosing one was a guess between six dates; the builds inside each copy were already in the file. Every button now reads `8 Dec, 16:41 · 231 KB · Diver v1` — the date, the size, then the names in that copy's build library. A longer library is given as `5 builds: Diver v1, GMT traveller, Field 01 +2 more`, a copy taken before anything was saved reads `bench: Diver`, and a copy that will not parse says `contents unreadable` rather than looking empty. The names are read from the copy itself when the dialog opens; nothing new is written into the save.
- Checks: 267 fit + 37 main + 241 window = 545 — the labels are held to a repeated name being named once, three names plus a count for a longer library, the bench for one with nothing saved, and `contents unreadable` for a copy that will not parse; in the window suite the pick's own label must name the builds in the library on the bench.

### 0.25.0-beta.3 — the file work has checks of its own

- **The main process is tested now, not only the page.** Every write the app makes to its own data — the save, the twelve rotating backups, the `-broken` rescue, the copy a restore takes, the `.watchbuild` size and name guards, the maker folder — now lives in `src/main/build-store.js`, a module with no Electron in it. `npm run test:main` runs it against a fresh temp folder 29 times, which is the first time that code has had an assertion of its own: a check run never opens a native dialog, so the writing paths used to run only through the page, and only when the page happened to get there.
- **A same-second pair of copies, a full folder and a broken save are proven.** Two copies inside one second get a name each instead of one replacing the other; the twelve newest are kept and the rest pruned; a save that will not parse is copied aside once, left as it was, and never offered as a restore; a restore's copy exists whether or not the ten-minute gap has passed, twice in a row; a build file over its size limit is refused; and a maker file named `.hidden` or carrying a path never lands outside the folder.
- **The three file handlers run without a dialog.** In a check run — the one place `WS_USER_DATA` is set — the payload may carry the answer a dialog would have returned, so `build:save`, `build:open` and `maker:bundle` are driven through the real code: the name guard, the write and the read back all run as they do for a tester. Nothing changes when the app is used normally.
- Checks: 267 fit + 29 main + 240 window = 536.

### 0.25.0-beta.2 — a restore keeps what it replaces, and a save that will not read says so

- **A restore is always undoable.** The dialog promised the save as it is now was copied aside first, but a restore writes through the same path a change does, and that path only rotates a copy once ten minutes have passed since the last one — so a restore inside that window replaced the save with nothing to go back to. The copy is taken now at the moment of the pick, after the newest change is flushed and before anything is replaced, whatever the gap says; if the copy cannot be written the restore is refused rather than promising an undo it cannot keep. The toast says the earlier build is backed up, and only when a copy really was made. Copies kept from a file that would not parse (`…-broken.json`) are still kept for inspection but are no longer offered as backups to restore, since none of them can be.
- **A save that will not parse is reported, not silently replaced.** The unreadable file was already copied aside, but the app then opened with defaults and said nothing, so a library weeks in the making looked like a fresh install. Startup records what it found and the page shows a line under the top bar: *The saved builds could not be read. Watch Studio opened a fresh bench. The unreadable file is kept as `watch-build-…-broken.json`. Restoring a backup may bring your builds back.* It carries **Restore a backup…** and **Dismiss**, and it stays until dismissed.
- Checks: 267 fit + 237 window = 504 — the pick is required to leave a copy that did not exist before and is byte-equal to the save it replaced, and a relaunch on a `build-state.json` that will not parse is required to show the line, name the kept `…-broken.json`, keep it, and dismiss.

### 0.25.0-beta.1 — a build is a file you can send, and the library keeps backups

- **A build saves to a `.watchbuild` file.** **Save file…** in the Build library — or File → Save build…, Ctrl+Shift+S — writes one JSON document holding the bench's parts, time and toolkit, the dial design with its artwork and logo embedded, and any parts added from a supplier link, so the file stands alone on another PC. It carries a format name and a version: a file that is not a build, or was written by a newer Watch Studio, is refused with a note and the bench untouched.
- **Open one again, or drop it on the window.** **Open file…** (Ctrl+O) puts the saved parts back, reuses the dial design already in the library instead of duplicating it, and leaves the build unnamed on the bench until **Save** is pressed — unless that exact build is already stored, in which case it becomes the one being worked on. Dragging a `.watchbuild` onto the window does the same.
- **Send to maker…** asks for a folder and writes the build file, `dial-<name>.svg`, `dial-spec-<name>.txt` and the logo file into a folder named after the build, so one folder is everything a dial maker needs.
- **The library keeps backups.** Before a write replaces `build-state.json`, a copy as it stood is kept in `%APPDATA%\Watch Studio\backups` — at most once every ten minutes, the newest twelve — and File → **Restore a backup…** offers them by date. A restore goes through the same validation a save read at startup does, so a backup cannot introduce a build the app would not otherwise load. A `build-state.json` that will not parse is copied aside as `…-broken.json` before the first write replaces it.
- Checks: 267 fit + 232 window = 499.

### 0.24.0-beta.1 — builds have names, and every price says when it was checked

- **A build library, not a list you can only add to.** The right-hand panel is now **Build library**, and the build on the bench is one of its entries: the line above the name field reads `"Diver v1" · saved` or `"Diver v1" · unsaved changes`, worked out by comparing the bench with what was stored. **Save** updates that entry instead of adding another copy, a name typed into the field renames it, **Save a copy** starts a variant (and makes the copy the bench, so the original cannot be changed by accident), and **Delete** still asks twice. Loading a build marks it as the one in use. The build's name is now the build sheet's title and the PDF's file name (`Watch build sheet - Diver v1 - 2026-12-08 14-32-05.pdf`). A build still keeps parts, time and toolkit and points at a saved dial rather than copying its artwork; saves from earlier betas open with the bench unnamed and their saved builds intact.
- **Every price carries the day it was checked.** The catalogue's prices are rough estimates for planning — nothing here can order a part — but an estimate with no age on it cannot be judged. The parts list now says so under the total: "Prices are rough estimates, checked 8 December 2026. Shipping, duties and a maker's labour are not included." A part can carry its own `checked` date when it is refreshed on its own; the list reports the oldest date on the bench, each price cell carries its own date on hover, the copy list and the build sheet carry the same line, and a price past six months is called out as worth rechecking instead of passing as fresh.
- **A refresh pass you can run.** `npm run catalogue:check` prints how many priced parts there are, the ages by date and the oldest few (`--list` for every part, oldest first), and exits 1 on a part with no price, no supplier or no date — so a new part cannot ship without the date the note depends on.
- Checks: 267 fit + 215 window = 482.

### 0.23.0-beta.11 — an old save is loaded by the suite, through one shared DevTools client

- **The upgrade is tested, not assumed.** A save written by a version before any strap carried a taper and before inserts carried an `opening` is put into a throwaway profile as `build-state.json`, the app is started on it, and the state it makes of that save is read back. Eight checks hold it: the parts it named come back, so do its time, its toolkit and its saved watch design, an insert from before openings still carries 30.6 mm/slope/ceramic, the chapter-ring rule reads a pairing out of it, and a field added since keeps the page default. The fixture is written out by hand so it stays an older save as the catalogue moves, with a check that every bracelet still declares a `weave` so the premise cannot quietly expire.
- **One DevTools client for both suites.** `test/cdp.js` now holds the client, `launch`, `attach` and `stop`; the window suite and the upgrade check both use it, so the fit suite opens one page and waits for the app's state over a single socket.
- **The suite's own total had a hole.** The fit suite printed its summary and set its exit code before the page-based checks ran, so a failing upgrade would have exited 0; the total and the exit code now wait for that page. Deliberately breaking the save copy makes the run fail with three checks, which is how the hole was found.
- Checks: 260 fit + 203 window = 463.

### 0.23.0-beta.10 — the spring bars follow the strap

- **No bars under a bracelet or a NATO band.** The two spring bars are lines drawn between the lugs by `caseSvg`, which comes after the strap on the canvas, so every style showed them — including the ones that cover them. `springBarsShown(st)` decides now: a bracelet's solid end link clips over the bar and the NATO family threads its band between the bars and the case, so those draw none, while leather, canvas, suede, rally, rubber, tropic and pilot straps keep the bars their ends are pinned by.
- **The drawing says which it did.** `caseSvg` records `data-bars` (`1` or `0`) on its group and three window checks read it — bracelet none, NATO none, leather both — so a strap that starts covering its bars fails the suite instead of quietly drawing them.
- Checks: 252 fit + 203 window = 455.

### 0.23.0-beta.9 — the insert's opening is on the paperwork

- **The parts list and the build sheet print the insert's opening.** The chapter-ring check has been reading a number the paper never showed, so a flagged pairing arrived with nothing to look at. `bezelDetail` now appends the part's own figure — `ceramic · sloped insert · Ø30.6 opening`, `aluminium · flat insert · Ø31.5 opening` — and the sheet's own parts list picks it up with the rest of the detail (the Bezel section above it keeps to the insert's Ø38 outer size, material and how it meets the glass). A bezel with no insert has no opening and prints none.
- **The figure is pinned per part.** The fit suite asserts the sloped insert's 30.6 mm and a flat insert's wider 31.5 mm, so one hard-coded string cannot stand in for both, and the window suite asserts the line reaches the build sheet.
- Checks: 252 fit + 200 window = 452.

### 0.23.0-beta.8 — the chapter ring is checked against the insert that clips over it

- **A ring and an insert that cannot sit together are caught now.** The ring presses into the crystal seat and the insert clips into the bezel above the glass, and nothing compared the two, so an insert whose opening was narrower than the ring hid the whole ring without a note. Every insert carries an `opening` (its inner diameter) — 30.6 mm on the sloped dive insert, 31.5 on the flat ones, the SKX figures — and the chapter check reads it against where the ring's scale starts: an opening at or inside that radius is a stop (*"The insert opening is Ø30.6 mm, inside the ring scale at Ø31 mm — the whole chapter ring would be hidden under the bezel."*), and one that leaves under a millimetre of track warns. A normal dive pairing stays quiet: a 30.6 mm opening under a 31.5 mm ring keeps 2.4 mm of track on show.
- **The catalogue is held to the rule.** A check walks every case with a bezel recess, every insert that fits it and every ring that seats in it — 168 pairings — and fails on a stop. It found the 42 mm GMT case seating a 33 mm crystal under a 38 mm insert, with the 24-hour ring's scale starting exactly at the insert's opening; that case now seats 31.5 mm like the others taking these inserts.
- Checks: 251 fit + 200 window = 451.

### 0.23.0-beta.7 — the registers are placed by the movement's own measurements

- **The 7750's small seconds and 12-hour counter were the wrong way round.** The layout drew them at 9 and 6, but ETA's function list (`1. Hours 2. Minutes 3. Small second 4. Counter 12 h …`) and every reference for the calibre put **small seconds at 9** and the **12-hour counter at 6**, with the 30-minute counter at 12. The drawing, the catalogue spec line, the maker's spec row and the sheet now read `30-min at 12 · small sec at 9 · 12-hr at 6`, and `subHandsSvg` drives the seconds needle from 9 and the hour register from 6.
- **The register centres are now the movement's dimensions.** They were fractions of the dial's radius (0.52 for 3-6-9 and 3-and-9, 0.39 for 6-9-12), so the drawing moved whenever the blank was cut to another diameter. The measured figures are 7.50 mm for the VK63 — the SII VK63A specification's own "Dimensions of small hands away from center 7.50 mm" — and 7.81 mm for the ST1901, measured on a dial at both registers. The 7750 keeps 5.85 mm: ETA's technical communication carries no dial-side drawing (the hand-post positions live in its separate casing information), so that figure is the drawing's own and is labelled as such in `dial.js`. A new `DIAL_REGISTERS` table holds each layout's distance and drawn radius; `dialRegisters` reads it, and the drawing holds still at Ø28.5, Ø30 and Ø30.5.
- **The drawn discs keep their own sizes** — 8.1 mm across at 3-6-9, 8.4 at 3-and-9 and 5.1 at 6-9-12, the last cut back so the lettering keeps its bands. A real 7750 eye is 7 mm (Ofrei's dials), so that layout is documented as a drawing choice rather than a copy of the movement.
- **The 6-9-12 checks now run at Ø30 and Ø30.5**, the movement's blank and the diameter 7750 dials are sold at, instead of Ø28.5 and Ø30: with the centres pinned to the movement, a 28.5 mm blank no longer has room for that layout's text inside the marker ring (0.18 mm against the 0.3 mm margin the check wants), which is a fair reading of a blank no 7750 dial is cut from.
- Checks: 247 fit + 200 window = 447 — two new fit checks (every layout's distance at three diameters, and the angles as 3-6-9 / 3-and-9 / 12-6-9) plus the register roles asserted both ways in the spec and in the catalogue, and the subCentres checks tightened from whole millimetres to the measured figures.
- **Every chronograph layout's hand roles are pinned by the drawing, not the labels.** `subHandsSvg` moved out of `app.js` into `dial.js` as `dialSubHandsSvg(h, dl, time, gmtOffset)` so the fit suite can read the needles it draws; three checks time each face at 3:00:10 and 9:30:45 and require every pinion to turn with the quantity its role names — 7750: small seconds at 9, 12-hour counter at 6, 30-minute needle at 12 still on the chrono colour; VK63: small seconds at 6, the 24-hour hand at 3, the 60-minute counter at 9; ST1901: small seconds at 9, 30-minute counter at 3. Swapping any layout's two roles fails its check at both times. The window draws through the same function, so the preview and the checks cannot drift apart.

### 0.23.0-beta.6 — the text ink follows the base, and every layout caps a centred logo

- **The brand and sub lines are printed in an ink that reads.** They were set in the accent, which is chosen for the markers, so the default light accent on the ivory field left AURORA and AUTOMATIC nearly invisible. `dialTextInk(dl)` keeps the accent when it already clears 3:1 against the base, and otherwise sets a dark ink on a light dial (#20242A) or a light one on a dark dial (#EEF1F4). The maker's spec gains a `Text ink` row when the lettering is not the index ink. Markers, track and numerals keep the accent.
- **The centre cap now covers all three layouts.** It was written for the 6-9-12 face alone; the 3-6-9 and 3-and-9 faces have the same problem, with their registers at 0.52 of the radius and 0.28 across. `dialLogoWidth` reads `dialRegisters(dl)` and caps a centred emblem to `dist - r - 0.1`, so the widths are 4.5 mm (6-9-12), 4.8 mm (3-6-9) and 4.9 mm (3-and-9) for a square mark at Ø30, and the designer's width control stops at whichever applies.
- Checks: 242 fit + 200 window = 442 — one fit check per layout for the cap, one for a top or bottom logo staying untouched, and three for the ink (dark on the ivory face, the accent kept on the black one, and the spec naming the ink only when it differs).
- Looked at on the installed build: the ivory 7750 face with a wide wordmark, `shots/registers/register-6912-logo.png`, now carries AURORA and AUTOMATIC in dark ink, and the dark-base capture `register-6912-logo-dark.png` keeps them light.

### 0.23.0-beta.5 — a centred logo is capped to the clear disc

- **The centre of a 6-9-12 face holds only so much.** With the emblem moved to the dial centre, a wide one could still reach the registers at 12 and 6, whose nearest edge is 0.22 of the radius from the middle. `dialLogoWidth(l, dl)` now cuts a centred logo back so its furthest corner keeps 0.1 mm of ink gap from that edge — 4.5 mm for a square mark at Ø30, 6.2 mm for a 4:1 wordmark — and the width slider stops at the cap instead of offering a size the drawing will not use. A plain face, and a custom position on this one, keep the width they were given.
- Checks: 236 fit + 200 window = 436 — the fit suite asks for a 14 mm mark in both shapes on the 7750 and requires the cap to bite and the corners to clear the registers, while a plain face and a custom position keep 14; the window suite requires the 7750 designer's width control to read 4.5 mm max and 4.5 mm set after an upload.
- Looked at on the installed build: a 7750 face with a 4:1 wordmark, `shots/registers/register-6912-logo.png` (designer) and `register-6912-logo-face.png` (dial tab) — the mark sits at the centre, inside the triangle the three registers leave, clear of the brand and sub text and of both register rings.

### 0.23.0-beta.4 — the logo stays off the 6-9-12 lettering, and the other layouts are measured

- **A logo on a 6-9-12 face goes to the dial centre.** The emblem was drawn at 0.72 of the radius, and with the default 6 mm it covered the brand ink at 0.62 — the band that layout had just been given for its lettering — as well as reaching into the marker ring. Those bands cannot hold both a 6 mm emblem and a line of text, so `dialLogoPlacement(pos, subdials)` now sends a top or bottom logo to the centre on that face, the placement list there offers only the centre and a custom position with a note saying why, and the part carries `pos: 'center'` so the drawing and the spec agree. Other layouts keep the logo exactly where it was put.
- **The two-register layout's text is measured.** The old check was named for 3-6-9 and 3-and-9 but only ever built a 3-6-9 dial. It now builds a real `d_st19_black` face as well and requires the brand and sub text at their own 0.5 and 0.52 radii, at 0.135 and 0.085 of the radius, and clear of the register discs at 3 and 9.
- **The README no longer calls the tight cluster the movement's own proportion** — it is a drawing choice that leaves room for the lettering, and it now says so.
- Checks: 235 fit + 199 window = 434 — three new fit checks (the 3-and-9 lettering, a 6-9-12 logo landing at the centre with its box centred on 0,0, and a plain or 3-6-9 logo staying at 0.72) and one in the window (a 7750 designer offers only the centre and a custom position after a logo is uploaded).

### 0.23.0-beta.3 — no date window at 6 where a register sits

- **The 6-9-12 face keeps its date window at 3.** The designer offered `6 o'clock · overlay` on any plain-date movement, and on the ETA 7750 that aperture was printed straight on top of the small-seconds register. `dialHasRegisterAt(layout, 180)` now decides it, the option is left out on the 6-9-12 face, and the field says in its place that a register sits at 6 so the window stays at 3. A part that asks for 6 anyway comes back as `date3`, so no path can draw the hole on the disc.
- Checks: 232 fit + 198 window = 430 — the fit suite holds the register-at-6 rule across the layouts, requires a 6-9-12 part asked for a window at 6 to stay at 3 (and its drawing to carry no aperture), and requires a plain date movement to still take one; the window suite reads a 7750 designer's date field and requires only 3 to be on offer, with the NH35 designer still offering both.

### 0.23.0-beta.2 — the 7750 dial is cut at Ø30, and the geometry checks bite

- **A one-off 7750 dial is the size it should be.** `DIAL_FIT` had no entry for the ETA 7750, so `customDialPart` fell back to the 28.5 mm default: the designer cut a face 1.5 mm small for a movement whose blank and catalogue dials are Ø30.0, and the maker's spec said `Dial Ø28.50 mm`. `v7750` is now a Ø30.0 blank with a 2.00 mm centre hole and two feet to confirm against the drawing, so the designer, the fit note and the manufacturing spec all say Ø30.00.
- **The 6-9-12 checks can no longer pass on nothing.** The register check was an `.every()` over a filtered match list, which is true when nothing matches, and it compared only the radius. It now requires three circles at the exact positions `dialRegisters` names, at both diameters, and reports what it found. The lettering check requires 0.1 mm of real gap between a line's ink and the register edge — and 0.3 mm inside the marker ring — rather than `> 0`, at Ø28.5 and Ø30 alike.
- Checks: 229 fit + 197 window = 426.

### 0.23.0-beta.1 — the 6-9-12 dial's lettering clears its registers

- **The 7750 face keeps its text off the registers.** On the six-nine-twelve chronograph the registers at 12 and 6 ran up under the brand and sub text, so a contrasting register colour read straight through the lettering. That layout's cluster is now drawn smaller and nearer the centre — registers at 0.17 of the dial's radius with their centres 0.39 out, against 0.28 and 0.52 on the other two layouts — which leaves a band above the 12 register and below the 6 for the text to sit in. The 3-6-9 and 3-and-9 faces are unchanged, word for word.
- **One place decides where a layout's registers go.** `dialRegisters(dl)` returns the radius, the distance and the three angles, and the registers, the lettering and the sub hands all read it instead of each carrying its own numbers.
- **The 6-9-12 sub hands sit on their registers.** They were still being drawn at 3 and 9, left over from the two-register layout, so they pointed at blank dial; they now read 30-minute at 12, small seconds at 6 and 12-hour at 9.
- Checks: 228 fit + 197 window = 425 — the fit suite holds the layout's cluster and requires the lettering to clear it and stay inside the marker ring while the other layouts' text does not move, and the window suite requires the 7750's three needles to sit on the registers at 12, 6 and 9 with none at 3.

### 0.22.0-beta.2 — a style change keeps your place

- **The style picker no longer jumps tabs.** Choosing a style replaces the build's parts, but it also threw the reader back to the movement tab — so someone halfway through the dial tray saw their saved dials disappear. The tray now stays on the tab that was opened (only Reset goes back to movement), and when saved dials exist and another tab is open, the style's toast says which tab they are on.
- **A deleted dial says what it cost.** Deleting a saved dial that is on the bench already cleared the bench; the toast now says "it was on the bench, so the build has no dial now" instead of only that it left the tray.
- Checks: 224 fit + 196 window = 420 — the window suite picks a style with the dial tray open and requires the tab and both saved designs to still be there, and deletes a fitted design and requires the empty bench, the note and the new toast.

### 0.22.0-beta.1 — the registers can be a second colour

- **Register colour.** A chronograph's subdial discs are a plate of their own under their own hands, so the designer now offers a second colour for them: swatches, a picker and **Match the base colour**, on any face whose movement drives registers. It is that face's only second colour — with no subdials there is no control and nothing to colour.
- **It reaches everything a maker sees.** `dialSubdialsSvg` fills all three discs with the colour, the exported SVG carries it, the manufacturing spec gains a `Register colour` row (`#EFE7D8 — separate from the field`, or `Same as the base colour`) plus its own Pantone/RAL reference line, and the sheet's dial table gets the same row. A design stores it as `subColor`; unset follows the field's own shade, so designs saved before this draw exactly as they did.
- Checks: 224 fit + 194 window = 418 — an unset colour is required to follow the field's shade, a set one to fill all three registers while the field colour is untouched, the spec to name it apart from the field, a face with no subdials to have neither drawing nor row, and the window suite to open the control on the 7750 bench and repaint the registers without changing the field.

### 0.21.0-beta.1 — every dial style is a starting design

- **Start from a catalogue dial.** The dial designer now opens with a **Start from** picker listing every catalogue dial the movement takes — the 7750's silver and black twelve-register dials, the ST1901's three, the VK63's panda, and so on — beside **Blank design** and, when the open draft is a saved one, **The saved design on the bench**. Picking a dial copies the look a maker would be copying: base colour, finish, markers, print ink, lume and date. The cut, centre hole, feet, registers and GMT track still come from the movement, so a design started from the 7750's black dial gets the black matte face on a dial cut for 6-9-12 registers.
- Saved designs (`cd_` ids) are left out of the list — they have cards of their own in the tray and open themselves — and the picker shows which seed the draft is on.
- Checks: 220 fit + 192 window = 412 — the choices are listed per movement, a design seeded from the black 7750 dial is required to carry its colour, metal, matte finish, printed indices, date and no GMT track while keeping the movement's `6912` registers, and the window suite opens the designer on the 7750 bench, reads both dials in the picker and reseeds from the black one.

### 0.20.0-beta.1 — two-register and 6-9-12 chronographs

- **The 6-9-12 layout exists at all now.** The drawing only knew 3-6-9 and 3-and-9; `dialSubdialsSvg` gained a third branch putting the 30-minute at 12, the small seconds at 6 and the 12-hour at 9, and both labels (the engine's and the dial's) read `6, 9 and 12`.
- **A movement that really drives it.** The ETA 7750 (clone) — 30.0 × 7.9 mm, stack 2.6, date at 3, pushers at 2 and 4 — arrives as its own `v7750` family with a 42 mm case tall enough for the thicker calibre (`c42champ`, 14.2 mm), two twelve-register dials (silver sunray and black) and a hand set with 7750 bores (2.00/1.20/0.25, sub 0.20).
- **Both options sit on the chronograph styles.** The Chrono and Daytona styles offer the VK63 (3-6-9), the Seagull ST1901 (two registers at 3 and 9, already in the catalogue with its own 40 mm and 42 mm cases and three dials) and the new 7750. A dial cut for one layout is refused by a movement driving another: "Registers are cut at 3-6-9; this movement drives 6, 9 and 12."
- **The spec names the registers.** A 7750 dial's spec line reads `Ø30.0 · 30-min at 12 · small sec at 6 · 12-hr at 9 · date at 3`, matching the ST1901's `small sec at 9 · 30-min at 3`, and the parts list in the sheet now shows a dial's spec under its name (`dialDetail`). A one-off dial's manufacturing spec spells the roles out too: `Registers ... 6, 9 and 12 (per movement) · 30-minute at 12, small seconds at 6, 12-hour at 9`.
- Checks: 217 fit + 190 window = 407 — the three layouts are drawn and their register positions read back (12, 6 and 9; 3 and 9; 3, 6 and 9), both chronograph builds fit end to end, and the window checks the 7750 dial's registers on the canvas and the sheet.

### 0.19.0-beta.3 — the style is a lookup, and every name fits

- **The style strip was six equal-width cards in the tray, and the longer names were cut off:** "Daytona" read as "Dayto…" because `.bname` was a `nowrap` line with an ellipsis inside a 1/6-width box. The choice is now a `<select>` across the tray (`#builds`, labelled **Style**), so all six names show in full at any tray width.
- **The blurb moved out of the hidden span and into a line under the picker,** so the style still says what it is — "39 mm racing case, ice-blue dial, steel tachymeter" — instead of being available only as a tooltip.
- The old `.build` button styles are gone; the picker, its hover and focus ring and its blurb have their own rules.
- Checks: 204 fit + 187 window = 391. The window suite now requires the picker to list all six names unclipped, a choice to set the blurb, and a loaded design to put its style back in the picker.

### 0.19.0-beta.2 — no starting build may open with a fit note

- **A suite rule instead of a one-off look.** The fit checks now ask every starting style and every quartz fixture for the whole note list, not just the blocked parts: a warning on load fails the suite with its text. That is the guard that stops a future catalogue change — a crown rule, a smaller case, a slimmer case for the hand stack — from quietly shipping a preset with something to fix.
- **It immediately found one.** All three quartz fixtures paired the 6.0 mm screw-down crown with the 36 mm quartz case's push-pull tube, which warns that the tube is not threaded. They now carry the 5.5 mm plain crown the case is cut for, and their totals are $152 / $162 / $186 (was $154 / $164 / $188).
- Checks: 204 fit + 185 window = 389.

### 0.19.0-beta.1 — an oversized crown is called out

- **A new crown rule, and it only warns.** A crown past a fifth of the case's own width (`TOL.crownShare` 0.20) now gets a note in the fit panel instead of passing silently: an 8.0 mm crown on a 34 mm case reads `An 8.0 mm crown on a Ø34 mm case is 24% of its width — large for the case, fine if that is the look.` It never blocks, because it still fits and some builds want the look; the guards and fitting notes still take priority where they apply.
- **The line is drawn where it stops being a wristwatch crown.** The same 8 mm crown on a 40 mm case (20%), a 6.5 mm crown on the 34 mm case (19%) and every starting build stay quiet.
- Checks: 195 fit + 185 window = 380, including the size note reaching both the panel and the sheet with the crown left on the bench.

### 0.18.0-beta.2 — the drawn crown is the size it is declared to be

- **The canvas followed a fixed size, not the crown's.** Every crown drew in the same 2.5 × 4.3 mm envelope, so a 5.5 mm plain crown and an 8 mm onion looked alike. The drawing is now as tall as the crown's `dia` in millimetres of the canvas, as deep as 0.42 of it and tucked 0.1 of it under the case edge — 5.5 draws 5.5, 6 draws 6, 8 draws 8 — so the canvas agrees with the parts list.
- **All four profiles scale.** Groove and ridge strokes, the rounded corner and the outer cap are figured against 6 mm, so a coin edge, knurled, onion or diamond reads correctly at 5 mm and at 8 mm instead of keeping 6 mm weights.
- Checks: 190 fit + 185 window = 375 (the window suite measures the crown at 5.5, 6 and 8 mm and compares the profile's stroke at 8 against 6.5).

### 0.18.0-beta.1 — crowns with a shape: coin edge, knurled, onion and diamond

- **A crown now has a `shape`, the way it has a diameter and a fitting.** The four profiles from the research are modelled: coin edge, knurled, onion and diamond. It is drawn on the canvas inside the crown's existing 2.5 × 4.3 mm envelope — a few broad grooves, many fine ridges, a bulb that swells at its middle, or a facet running to a ridge — and worded where the other crown figures are: the parts list reads `6.0 mm · screw-down · coin edge`.
- **A Crown section on the build sheet.** Diameter with its verdict against the guards, the fitting, and the shape spelled out ("diamond — faceted to a ridge, dress style").
- **Shape is a look, not a fit.** It never enters the fit rules: two 6.5 mm screw-down crowns in different profiles get the same verdict on the same case, and an 8 mm onion still warns against guarded cases.
- **Three crowns added** so every profile is available in a normal size: a 6.5 mm coin edge, a 6.5 mm onion and a 6.0 mm diamond, all tap 10 screw-down beside the four existing ones.
- Checks: 190 fit + 183 window = 373.

### 0.17.0-beta.1 — an asymmetric case, with the crown position modelled

- **A case now knows where its crown sits.** `crownAngle` is the orientation, in degrees clockwise from 12: 90 is 3 o'clock and the default, 120 is 4. The crown is drawn at 3 and turned by the case's angle, so an off-centre crown is the same part in a different place rather than a second drawing.
- **The orientation reaches the paperwork.** The 40 mm asymmetric case (`crownAngle: 120`, 11.2 mm thick, 20 mm lugs) reads `Ø40 mm · 11.2 mm thick · crown at 4` in the parts list, and the dial's four cast feet now come with the pair to keep: 12:08 / 12:38 for a crown at 3, 12:12 / 12:42 for a crown at 4. The maker's spec gains a `Feet to keep` row and the build sheet's `Dial feet` row names the pair, so a dial cut for this case is ordered with the right feet.
- **Only the crown moved.** The asymmetric case takes the standard dials, crystal, chapter ring, crown and straps; an NH35 clears its hand stack by 1.21 mm.
- Checks: 187 fit + 179 window = 366.

### 0.16.0-beta.1 — a square case, and dials cut square

- **A square case.** The 38 mm square case (`shape: 'square'`, 13.0 mm thick, 21 mm lugs) draws as a rounded square with its lugs, and its plain bezel frame, rehaut and crystal are the same rounded square, so the case reads as one machined block rather than a square body with round parts inside it.
- **Dials and crystals have a shape.** A square case takes a **27 mm square dial** and a **31 mm square crystal** — two square dials are in the catalogue — and the engine blocks a round dial or crystal in it, a square one in a round case, and any circular chapter ring (a square case's rehaut is cut square). The dial face is drawn as a rounded square: base, print clips, trim guide and the marker ring all follow it, so the markers clear the corners.
- **The dial designer can cut square.** A design carries `shape` and the designer gains **Dial shape**; it opens in square when the bench is a square case, and a one-off square dial is cut to the case opening less 0.4 mm. The maker's spec and the artwork call it square (`27.00 mm square`, `Complete square`).
- Checks: 180 fit + 176 window = 356.

### 0.15.0-beta.1 — a tonneau, drawn as a barrel

- **A second case shape.** The 36 mm pilot tonneau (`shape: 'tonneau'`, 11.2 mm thick, 18 mm lugs, 41.3 mm lug-to-lug, 30.5 mm crystal seat) is drawn as one turned barrel: full width across the middle, drawing in towards 12 and 6, a straight flank over most of the height and a shallow bow across each end, so it is a silhouette rather than a circle with bars on it. The lugs sit inside that outline, and the lugs no longer step past the ends.
- **No new parts were needed.** Unlike a square, a tonneau is narrow at 12 and 6 and round in the middle, so it takes the catalogue's round dials, the 30.5 mm crystal and the 30.5 mm chapter ring; an NH35 clears its hand stack by 1.21 mm. The parts list reads `Ø36 mm · 11.2 mm thick · tonneau`.
- Checks: 168 fit + 172 window = 340.

### 0.14.0-beta.1 — a cushion machined from one piece

- **The lug joint is a real fillet.** A cushion is now drawn as a single silhouette: the body outline runs straight out into each lug through a concave 2.8 mm radius, so the joint curves the way a machined cushion does instead of meeting at a flat taper. The lug sides swell slightly off the fillet and round over the tip, the fill and the bright edge are the same path, and the separate lug shapes are gone.
- Checks: 165 fit + 170 window = 335.

### 0.13.0-beta.1 — no thin NH case left, and a cushion with shoulders

- **The 38 mm rose dress case is raised too.** 8.9 → 10.8 mm, so an NH35 clears it by 0.51 mm. Every NH case in the catalogue can now be built honestly; the two dress cases, the vintage and the rose dress all sit at 10.4–10.8 mm.
- **The warning branch has a genuinely impossible fixture.** A Miyota 9015 in the 8.4 mm ultra-slim case is −0.3 mm and cannot be assembled, so the fit and window checks now warn on that build instead of on a case that only needed raising. The message prints two decimals below 0.1 mm so the near-misses read honestly.
- **Cushion lugs are sculpted, not bars.** Each lug is a tapered path drawn under the body: wide and curved where it meets the case, narrow and rounded at the spring bar. A cushion reads as one case now, and the UI check asserts four lug paths and no circles.
- Checks: 165 fit + 169 window = 334.

### 0.12.0-beta.1 — the last thin case, and a cushion that draws as one

- **The 34 mm vintage case is a real thickness.** 8.6 → 10.4 mm, the same treatment as the two dress cases, so an NH35 clears it by 0.41 mm. The 38 mm rose dress case at 8.9 mm is the one thin NH case left and still warns at −1.39 mm.
- **Cushion is a shape now, not a name.** The 42 mm cushion case draws as a rounded square with the round bezel, dial and crystal sitting inside its corners, and it carries `shape: 'cushion'` so the parts list reads `Ø42 mm · 13.2 mm thick · cushion`. This is the first of the new shapes and the smallest one to land end to end: a cushion takes the existing round dials and crystals, so nothing else had to change. Square, tonneau, asymmetric and pocket are still open.
- Checks: 164 fit + 169 window = 333.

### 0.11.0-beta.1 — honest dress-case heights, and a crown that fits its guards

- **The slim dress cases are a real thickness now.** The 36 mm dress case goes from 9.4 to 10.4 mm and the 39 mm from 9.8 to 10.8 mm, the slimmest heights that still clear an NH38 by 0.4 mm. The Dress style is clean again at 0.41 mm, and a fit check now requires every starting style to clear its own hand stack. The 34 mm vintage case at 8.6 mm is still too thin for an NH35 and says so.
- **Crown diameter and guards.** Every crown declares a diameter (5.0, 5.5, 6.0 mm and a new 8 mm oversize one) and whether it screws down or pushes; three dive cases declare guards and their screw tubes, five more declare screw tubes and eight dress, field and quartz cases declare push tubes. An 8 mm crown warns against a guarded case, a push-pull crown warns on a screw tube, a screw-down crown warns on a push-pull case, and the parts list reads `6.0 mm · screw-down`.
- Checks: 159 fit + 166 window = 325.

### 0.10.0-beta.1 — real clearance figures, and an insert that knows its profile

- **The clearance numbers are the makers' now.** The 1.0 mm caseback allowance, the 0.4 mm dial and the 0.6–1.4 mm hand stacks were guesses. The dial figure was right (0.40 mm is Seiko's spec, ±0.04), the caseback floor drops to 0.8 mm — derived from the slimmest real NH case, 10.0 mm overall less 7.59 mm of movement and stack, a 1.2 mm crystal and the dial — and the hand stack is no longer a property of the hand set at all: it is the movement's published figure, 2.267 mm for the NH35/36/38, 2.667 mm for the NH34, 2.10 mm for the Miyota 9015 and 2.05 mm for the ST19, measured dial seat to seconds-hand top. The quartz calibres publish nothing, so 1.50 mm is the one figure assumed, and it says so in the code.
- **The catalogue gets honest.** A 12.4 mm diver with an NH35 leaves 2.41 mm over the hands. The 9.8 mm and 9.4 mm dress cases now report −0.49 mm and −0.59 mm with an NH movement and warn, because a real NH case bottoms out at about 10.0 mm — the fit panel says so instead of the build looking fine.
- **Inserts have a profile and a material.** Every bezel part now names ceramic, aluminium, steel or glass and a flat or sloped profile. A sloped insert warns under a flat crystal (it is cut to follow a domed or box one); a flat insert under a dome, the common build, needs no note. The sloped insert is drawn with a bevel ring at its edge, the parts list reads `ceramic · sloped insert`, and the build sheet gains a Bezel section with the insert size, material, profile and how it meets the glass.
- Checks: 149 fit + 166 window = 315.

### 0.9.0-beta.1 — a warning when the hands sit too close to the glass

- **Hand stack clearance.** A build now knows how much room the tallest hand leaves under the crystal: case height less the caseback, the movement, the dial (0.4 mm), the hand set's own stack and the part of the crystal that sits in the seat. Under 0.4 mm it warns in the fit panel and the build sheet; it never blocks, because the maker's figures are nominal and a domed crystal buys room. The NH34's fourth pinion counts the same 0.4 mm the case note already mentions. Every hand set gained a `stack` height and every crystal a `t` thickness.
- **A bracelet ends at a clasp.** The build sheet now labels the tapered end `Clasp width` on a bracelet and keeps `Buckle width` for a strap.
- Checks: 143 fit + 162 window = 305.

### 0.8.0-beta.1 — a strap that tapers to its own buckle

- **Taper, thickness and quick release are part of the strap.** Every strap now declares the width it narrows to at the buckle, how thick it is and whether it takes quick-release bars, taken from the part's own spec: the 20 mm leathers narrow to 18, the 18 mm ones to 16, the 22 mm pilot leather and rubber to 20, the NATOs stay straight at their lug width, and the FKM, tropic and 22 mm pilot rubber take quick-release bars.
- **The drawing follows the part.** The canvas used one fixed 1.1 mm inset for every strap; it now tapers from the lug width to that strap's own buckle width, so a 16 mm buckle on 18 mm lugs looks slimmer than an 18 mm buckle on 20 mm lugs, and the bracelets narrow towards their clasp the same way. Woven and mesh bands follow the taper too, and the surface work stays clipped to the leather.
- **It reaches the paperwork.** The parts list row and the copied list say the taper, thickness and fitting (`20 → 18 mm · 2.4 mm thick · quick release`), and the build sheet gains a Strap section with width at the lugs, buckle width and taper, thickness and spring-bar type, with the same line under the strap in the parts table.
- Checks: 137 fit + 158 window = 295.

### 0.7.0-beta.2 — every strap drawn as the strap it is

- **No more one-size strap.** The two-piece straps were one generic band with a dashed stitch, so a canvas strap, a rally strap, a suede strap and a plain leather were the same picture in a different colour. Each part now names its own drawing: leather with grain, a centre crease and saddle stitching; a rally strap with its punched holes; suede with its nap and no stitch line; canvas with a woven grid; a NATO with its keeper and polished bar; the Bond with its grey stripes; perlon with a diagonal weave and no keeper; FKM rubber with a smooth centre rib; tropic with raised chevrons; pilot rubber with horizontal channels. The three bracelets keep their own drawings.
- **The surface work is clipped to the strap.** Grain, weave, perforations and ribs follow the taper to the buckle and stop at the leather edge instead of running past it to the lug width.
- Checks: 133 fit + 153 window = 286.

### 0.7.0-beta.1 — a chapter ring of its own

- **Chapter ring as a part.** The layer between the dial and the glass is now something you choose. Nine rings cover the popular seats — 31.5 / 28.2, 30.5 / 28.2, 30.6 / 28.3, 30.0 / 27.9 and 28.4 / 24.4 mm — in four prints: a minute track, a 05–60 scale, 24 hours, or plain steel, with a lumed minute ring among them. Each is priced, appears in the parts list and the build sheet, and is drawn on the canvas as the ring you bought: a dark flange with its own ticks, numerals or lume pips.
- **The ring is checked against the case.** Its outside has to meet the case's crystal seat (0.4 mm is a stop, 0.1 mm a warning) and its inside has to leave the dial readable — a ring that would cover the print blocks, one that leaves daylight warns. A 24-hour ring warns when the movement has no GMT hand. Nine rings and the whole catalogue still pass the "every case has one that seats" check.
- **The bracelets are drawn as the products again.** The Oyster-style bracelet draws three broad links to a row with a brushed wide centre, and the Jubilee five narrow ones with the middle three polished and the outer two set back, each link with its own bevel rather than a flat tile — so the two no longer read as the same picture, and the Milanese mesh stays the woven band it was.
- Checks: 131 fit + 151 window = 282.

### 0.6.0-beta.2 — the bracelets look like the bracelets

- **Three bracelet drawings.** The Milanese mesh, the Oyster-style bracelet and the Jubilee all drew as the same stack of plain links, so the canvas picture said nothing about what you had chosen. The mesh is now a woven band of fine bright and dark lines with a polished edge, the Oyster three broad links to a row, and the Jubilee five narrow links with a polished centre — each reads at a glance, and the canvas follows the part's own `weave`.
- A linked bracelet of any other kind still draws the Oyster layout, so a strap added from a supplier link has a picture.
- Checks: 123 fit + 140 window = 263.

### 0.6.0-beta.1 — numerals where you want them

- **Marker layouts.** The dial designer gains **Numerals** (none, Arabic, Roman) and **Number layout**: every position, **3-6-9-12**, **3-6-9**, the even numbers, 12 and 6, 12 only, and **California** (Roman 10–2, Arabic 4–8, batons at 3, 6 and 9, triangle at 12). Plain positions keep whatever the Indices list says, so `Indices: None` with `3-6-9` gives numerals at those three positions and nothing between — the request that started the research.
- Designs saved before this release still open as they looked: roman or arabic in the old Indices list means numerals everywhere.
- **A window at 6.** On the plain date movements the designer offers the date window at **3** or **6**. A 6 o'clock window is a dial cut that way with a **date-wheel overlay** (the movement's own disc sits at 3), so the spec and the build sheet say so, and the tray warns about the overlay instead of blocking.
- The maker's spec and the build sheet gain a `Markers` row (`Arabic numerals at 3, 6 and 9 · applied batons between`) and the date rows name the overlay.
- Checks: 123 fit + 136 window = 259.

### 0.5.0-beta.1 — the print can be framed

- **Zoom and shift.** The dial face image is no longer only centre-cropped: the designer gains a **Zoom** slider (100–300%) that scales the image about the dial centre, and **Shift X** / **Shift Y** sliders that move it. Because the print has to cover the dial, the shift only has the room the zoom leaves — `radius × (zoom − 1)` — and the sliders stay disabled at 100%. Whichever way it is framed, the image never uncovers the circle, and **Reset framing** puts it back to the centre at full size.
- **The spec says how it is cropped.** The maker's spec and the build sheet's dial table gain a `Print crop` row under `Surface` — `Zoom 160% · shifted +20% / -10% of the radius`, or `Zoom 100% · centred` — alongside the artwork that already carries the exact frame.
- A saved design carries the framing (`zoom`, `x`, `y` on the face) and the shift is stored as a percentage of the radius, so the same design frames the same way on a dial of another footprint.
- Checks: 103 fit + 129 window = 232.

### 0.4.0-beta.1 — the dial takes a field, or a print

- **Pattern.** The designer gains a Pattern list — Soleil (sunburst), Vagues (waves), Clous de Paris (hobnail), Grain d'orge (barleycorn) and Panier (basketweave) — drawn over the base colour and cut to the dial circle, with spacing (2–9 mm) and engraving contrast (20–90%) sliders. Each field is one path drawn twice, dark then lit, so it reads as cut metal rather than printed ink.
- **Dial face image.** Upload a PNG, JPG or SVG and it is printed across the whole dial: cropped to the circle with `xMidYMid slice`, never letterboxed, and under the track, indices and text. The field and the brushed grain step aside while it is set. A photograph is scaled to 1200 px and kept as a JPEG in the build; an SVG stays vector.
- The maker's spec and the build sheet's dial table gain a `Surface` row — the field and its spacing, or that the face is an embedded UV print — and the spec asks for the original image file to be sent with the artwork.
- Checks: 95 fit + 122 window = 217.

### 0.3.0-beta.4 — the sheet names the face

- The build sheet's **Text at 12** row read `serif` or `sans-serif` whatever the dial was set in, so a dial lettered in Arial reached the maker labelled `sans-serif`. It now goes through `dialFontLabel`, the same helper the maker's spec text uses, so it reads `AURORA (Arial)` — or `Serif` / `Sans-serif` for the two built-in choices.
- The window suite sets the sheet's dial in an installed family and checks the row names it (114 checks now).

### 0.3.0-beta.3 — the designer says where the font actually goes

- The note under **Embed … in the exported SVG** promised the same thing of the build sheet. The sheet carries no face of its own: the SVG embeds it, while the sheet is printed on this PC and Chromium puts its own subset of the face into the PDF. The note now says that instead of promising an embedding the sheet does not do.
- Nothing else changed.

### 0.3.0-beta.2 — the dial's font stays small

- The face carried inside an exported dial SVG is now cut down to the letters the artwork actually uses: only those glyphs travel, so the file that was about 1.4 MB for Arial is now about 80 KB (the face itself about 30 KB of it). Nothing on the dial changes — the same characters draw the same shapes, which the window checks prove character by character.
- A face that will not cut down still ships whole, so a maker never gets artwork in the wrong lettering.

### 0.3.0-beta.1 — the dial lettering uses your fonts

- The designer's **Font** list now holds the two built-in stacks and every font installed on the PC (357 families on this machine), read from the Windows font registry with the family name taken from each file.
- Choosing an installed font sets the dial lettering in it, and the designer offers **Embed in the exported SVG** — on by default for an installed font, so the maker sees the dial as drawn without installing anything. The face is written into the SVG as a base64 `@font-face` (about 1.4 MB for Arial at this version; 0.3.0-beta.2 carries only the glyphs the dial uses).
- The maker spec names the font and says whether the SVG carries it.

### 0.2.0-beta.2 — the designer keeps your work

- A click beside the dial designer used to close it and throw away everything typed into the draft; it now leaves the dialog and the draft alone. It closes from **Close**, **Escape** or **Use this dial**, and the same rule covers the add-a-part dialog.
- Nothing else changed.

### 0.2.0-beta.1 — a deeper catalogue, and parts from a supplier link

- More choice in every style: the catalogue grows by 13 cases, 18 dials and 13 straps, so every style offers at least three fitting cases, three dials and four straps.
- Add a case, dial or strap from a supplier link: paste the product page, name it, set the price (or leave it blank for a quote) and its size. The part joins the tray, is fit-checked like the rest, opens in the browser from the tray, and the build sheet links straight to that listing instead of a search.
- Every style still fits end to end, and the parts list, totals and sheet carry the added parts.

### 0.1.0-beta.1 — first beta

First version testers get. The Windows app plans watch builds and designs dials:

- Six starting styles (Diver, Dress, Field, GMT, Chrono, Daytona), a parts tray with fit checking and pricing, and a true-scale watch preview.
- A dial designer with logo upload, and a spec (`.txt`) and artwork (`.svg`) export through the Windows save dialog.
- A build sheet PDF, plus **Copy build sheet**, which writes a dated-and-timed sheet into a remembered folder.
- The build and dial survive a restart; the app runs offline and installs per-user without admin rights.
