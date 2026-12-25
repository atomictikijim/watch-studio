'use strict';

/* True-size printing for the build sheet and the dial template.
 *
 * The page lays the sheet out with CSS millimetres and a 50 mm calibration bar. This module
 * checks the sheet carries that bar and an A4 page rule, builds the warning shown before the
 * printer dialog opens, and sends the finished sheet to Electron's native print dialog from a
 * hidden window. Keeping the checks and options here lets the main-process checks hold them
 * without opening a printer. */

const PRINT_MAX_HTML = 8 * 1024 * 1024;

const PRINT_SCALE_TITLE = 'Print at 100% (actual size)';

const PRINT_SCALE_WARNING = 'In the printer dialog set Scale to 100% or Actual size. Do not choose ' +
  '"Fit to page". After printing, measure the 50 mm bar on the sheet: it must be exactly 50 mm. ' +
  'If it is not, the sheet was scaled and the dial is not true size.';

/* A printing payload is finished HTML from the page: { html, title, design }. Only a sheet with
 * an @page rule and a 50 mm bar is printed at true size; anything else is refused rather than
 * sent to a printer without a way to check the scale. */
function checkPrintSheet(payload) {
  const data = payload || {};
  const html = String(data.html == null ? '' : data.html);
  const title = String(data.title || 'Print sheet').trim() || 'Print sheet';
  const design = String(data.design || '').trim();
  if (!html || html.length > PRINT_MAX_HTML) return { ok: false, error: 'unsupported sheet' };
  if (!/@page\b/i.test(html) || !/\b50\s*mm\b/.test(html)) return { ok: false, error: 'sheet has no true-size bar' };
  return { ok: true, html: html, title: title, design: design };
}

/* The confirmation shown before the native print dialog. "Fit to page" is a printer default
 * on many Windows drivers and shrinks a true-scale dial without saying so. */
function printWarningBox(what) {
  return {
    type: 'warning',
    title: PRINT_SCALE_TITLE,
    message: 'Set the printer to 100% / Actual size',
    detail: String(what || 'This sheet') + ' is drawn at true size. ' + PRINT_SCALE_WARNING,
    buttons: ['Continue to print', 'Cancel'],
    defaultId: 0,
    cancelId: 1,
    noLink: true
  };
}

/* A4, portrait, at 100%, with colours and backgrounds. No header or footer text is added to
 * the sheet; the page's own CSS carries its margins and the 50 mm bar. */
function printOptions() {
  return {
    silent: false,
    printBackground: true,
    scaleFactor: 100,
    pageSize: 'A4',
    landscape: false,
    margins: { marginType: 'default' },
    header: '',
    footer: ''
  };
}

function printResult(success, reason) {
  if (success) return { printed: true, canceled: false };
  const why = String(reason == null ? '' : reason).trim();
  const canceled = /cancel/i.test(why);
  return {
    printed: false,
    canceled: canceled,
    error: canceled ? 'cancelled' : 'print failed',
    detail: why
  };
}

/* Load the sheet in a hidden window and hand it to webContents.print. The caller supplies the
 * window factory, file writes and temp path, so a check runs the whole path with a fake
 * printer and removes the temp file afterwards. */
async function printDocument(html, io) {
  let win = null;
  try {
    await io.writeFile(io.tempPath, html);
    win = io.makeWindow();
    await win.loadFile(io.tempPath);
    return await new Promise((resolve) => {
      let done = false;
      const finish = (success, reason) => {
        if (done) return;
        done = true;
        resolve(printResult(success, reason));
      };
      try {
        win.webContents.print(printOptions(), finish);
      } catch (err) {
        finish(false, String((err && err.message) || err));
      }
    });
  } catch (err) {
    return { printed: false, canceled: false, error: 'print failed', detail: String((err && err.message) || err) };
  } finally {
    try {
      if (win && typeof win.isDestroyed === 'function' && !win.isDestroyed()) win.destroy();
    } catch (err) { /* the window is already gone */ }
    try { await io.removeFile(io.tempPath); } catch (err) { /* the OS sweeps its own temp */ }
  }
}

module.exports = {
  PRINT_MAX_HTML, PRINT_SCALE_TITLE, PRINT_SCALE_WARNING, checkPrintSheet,
  printWarningBox, printOptions, printResult, printDocument
};
