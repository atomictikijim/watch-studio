'use strict';

/* The only surface the page can reach. Deliberately tiny: no Node, no paths,
 * no arbitrary file reads. Anything a maker export needs goes through saveFile,
 * where the main process owns the dialog and the write.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  /** True only in a check run, which points WS_USER_DATA at a throwaway profile:
   *  the page then lends itself a read-only handle for the checks. */
  testMode: Boolean(process.env.WS_USER_DATA),

  /** A check run only: make the main process throw, so the error box's path is covered. */
  testThrow: process.env.WS_USER_DATA ? () => ipcRenderer.invoke('test:throw') : undefined,

  /** Ask for a save location and write UTF-8 text there. */
  saveFile: (payload) => ipcRenderer.invoke('file:save', {
    name: payload && payload.name,
    kind: payload && payload.kind,
    content: payload && payload.content
  }),

  /** Print a finished sheet or template at true size through the native print dialog. */
  printSheet: (payload) => ipcRenderer.invoke('print:sheet', {
    html: payload && payload.content,
    title: payload && payload.title,
    design: payload && payload.design
  }),

  /** A check run only: read the last true-size print job the page sent. */
  lastPrint: process.env.WS_USER_DATA ? () => ipcRenderer.invoke('print:last') : undefined,

  /** Print a finished sheet or template to PDF, with the save dialog. */
  exportPdf: (payload) => ipcRenderer.invoke('file:pdf', {
    design: payload && payload.design,
    html: payload && payload.content,
    title: payload && payload.title,
    prefix: payload && payload.prefix,
    error: payload && payload.error
  }),

  /** Same sheet, into the remembered folder, with no dialog at all. */
  copyPdf: (payload) => ipcRenderer.invoke('pdf:copy', {
    design: payload && payload.design,
    html: payload && payload.content
  }),

  /** Pick the folder the copy command writes to; remembered for next time. */
  chooseExportFolder: () => ipcRenderer.invoke('folder:choose'),

  /** The saved build as last written to disk, or null. Read once, before first
   *  paint, which is why it is synchronous and the write below is not. */
  loadState: () => {
    try { return ipcRenderer.sendSync('state:read'); } catch (err) { return null; }
  },

  /** Hand the newest build to the main process, which owns the file. */
  saveState: (state) => ipcRenderer.invoke('state:send', state),

  /** Write what is queued right now; resolves true once it is on disk. */
  flushState: () => ipcRenderer.invoke('state:flush'),

  /** A check run only: hand a state over and get a count of what arrived, so the cost of the
   *  page-to-main hop can be timed without a write behind it. */
  probeState: process.env.WS_USER_DATA ? (state) => ipcRenderer.invoke('state:probe', state) : undefined,

  /** Save the build as a `.watchbuild` document. With `inPlace`, write over the file this
   *  build was opened from, and ask only when there is no such file. A check run may pass
   *  `answer`, the path the dialog would have returned. */
  saveBuild: (payload) => ipcRenderer.invoke('build:save', {
    name: payload && payload.name,
    content: payload && payload.content,
    inPlace: !!(payload && payload.inPlace),
    answer: payload && payload.answer
  }),

  /** Choose a `.watchbuild` file and read it, so the page can put it on the bench. */
  openBuild: (payload) => ipcRenderer.invoke('build:open', {
    answer: payload && payload.answer
  }),

  /** Save every build, saved dial and linked part as one `.watchlib` document. A check run
   *  may pass `answer`, the path the dialog would have returned. */
  saveLibrary: (payload) => ipcRenderer.invoke('library:save', {
    content: payload && payload.content,
    answer: payload && payload.answer
  }),

  /** Save the assembled watch as one PNG, drawn on a canvas by the page. A check run may pass
   *  `answer`, the path the dialog would have returned. */
  savePicture: (payload) => ipcRenderer.invoke('picture:save', {
    name: payload && payload.name,
    data: payload && payload.data,
    dpi: payload && payload.dpi,
    answer: payload && payload.answer
  }),

  /** Choose a `.watchlib` file and read it, so the page can merge it into the library. */
  openLibrary: (payload) => ipcRenderer.invoke('library:open', {
    answer: payload && payload.answer
  }),

  /** A `.watchbuild` double-clicked in Explorer before the page was up, read and waiting:
   *  { opened, name, content }, or { opened: false }. */
  incomingBuild: () => ipcRenderer.invoke('build:incoming'),

  /** The same file, when the app was already running: a double-click reaches the window the
   *  app already has instead of opening a second one. */
  onOpenBuild: (handler) => {
    if (typeof handler !== 'function') return;
    ipcRenderer.on('build:open', (_event, read) => handler(read));
  },

  /** A `.watchlib` double-clicked in Explorer before the page was up: the whole library, read
   *  and waiting, or { opened: false }. The page merges it. */
  incomingLibrary: () => ipcRenderer.invoke('library:incoming'),

  /** The same library file, when the app was already running. */
  onOpenLibrary: (handler) => {
    if (typeof handler !== 'function') return;
    ipcRenderer.on('library:open', (_event, read) => handler(read));
  },

  /** Write the build file, dial artwork, spec and logo into one folder for a maker, with the
   *  build sheet printed there too. `sheet` is the sheet's HTML, as the PDF takes it. */
  sendToMaker: (payload) => ipcRenderer.invoke('maker:bundle', {
    name: payload && payload.name,
    files: payload && payload.files,
    sheet: payload && payload.sheet,
    answer: payload && payload.answer
  }),

  /** Earlier copies of the saved build, newest first: [{ name, at, bytes }]. */
  listBackups: () => ipcRenderer.invoke('backups:list'),

  /** One backup's text, by the name the list gave. */
  readBackup: (name) => ipcRenderer.invoke('backups:read', { name: String(name || '') }),

  /** Ask which backup to restore — the newest six, by date — and answer its name or null,
   *  plus `kept`: the copy of the save as it stood that the restore made first. */
  chooseBackup: () => ipcRenderer.invoke('backups:choose'),

  /** What startup found of the save: { unreadable, kept, restorable }. Read once, so a save
   *  that would not parse is reported instead of being quietly replaced by defaults. */
  saveNotice: () => ipcRenderer.invoke('backups:notice'),

  /** Open a supplier listing in the browser. The main process checks the scheme,
   *  and a check run never opens anything. */
  openLink: (url) => ipcRenderer.invoke('link:open', { url: String(url || '') }),

  /** Search AliExpress for a part and answer the dollar listings it found:
   *  { ok, listings: [{ id, title, price, max, currency, url }] } or { ok: false, error }.
   *  The main process does the fetch; a check run answers a fixture list. */
  lookupPrice: (payload) => ipcRenderer.invoke('price:lookup', {
    query: String((payload && payload.query) || '')
  }),

  /** Write one error from the page into `crash.log` beside the saved build. Sent, not asked:
   *  nothing waits for a log line, and a page that has just thrown gets no promise. */
  logError: (payload) => ipcRenderer.send('log:error', {
    message: String((payload && payload.message) || ''),
    stack: String((payload && payload.stack) || '')
  }),

  /** Help → Copy a report: the versions, the PC, the parts sent here and the newest error, on
   *  the clipboard. A check run asks and gets the text back without the clipboard. */
  copyReport: (payload) => ipcRenderer.invoke('report:copy', {
    bench: payload && payload.bench,
    parts: payload && payload.parts
  }),

  /** The bench and its parts, sent whenever either changes, so the main process can make a
   *  report when the window is not there to answer. */
  saveReportSnapshot: (payload) => ipcRenderer.send('report:snapshot', {
    bench: String((payload && payload.bench) || ''),
    parts: Array.isArray(payload && payload.parts) ? payload.parts : []
  }),

  /** Help → Copy a report was answered by the main process: say so here while the page is up. */
  onReportCopied: (handler) => {
    if (typeof handler !== 'function') return;
    ipcRenderer.on('report:copied', (_event, result) => handler(result || {}));
  },

  /** The fonts installed on this PC: [{ family, style, file }], one per family. */
  listFonts: () => ipcRenderer.invoke('fonts:list'),

  /** One font's bytes as base64, so an exported SVG can carry the face itself. Naming
   *  the characters the dial sets cuts the file down to those glyphs; with none named
   *  the whole face comes back. */
  readFont: (file, chars) => ipcRenderer.invoke('fonts:data', {
    file: String(file || ''),
    chars: String(chars == null ? '' : chars)
  }),

  /** Menu items forward here: 'open-build' | 'save-build' | 'save-build-as' | 'maker-bundle' |
   *  'export-library' | 'import-library' | 'restore-backup' | 'export-pdf' | 'copy-pdf' |
   *  'choose-folder' | 'save-picture' | 'export-spec' | 'export-svg' | 'print-build-sheet' |
   *  'print-template'. (Help → Copy a report is handled in the
   *  main process, not here.) */
  onMenu: (handler) => {
    if (typeof handler !== 'function') return;
    ipcRenderer.on('menu', (_event, action) => handler(String(action)));
  }
});
