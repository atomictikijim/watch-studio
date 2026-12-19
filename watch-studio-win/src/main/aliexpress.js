'use strict';

/* AliExpress price lookup — the public search page, read in the main process.
 *
 * AliExpress has no open price API without a seller account, so the lookup reads the same
 * search page a browser opens (`/wholesale?SearchText=…`) and pulls each listing out of the
 * JSON the page embeds for itself. The fetch lives here, not in the renderer: the page's CSP
 * forbids network calls of its own, and a page cannot read another origin. No Electron in
 * this file, so `test/main-check.js` calls it against a fixture page with a fake fetch and a
 * check run never touches the network.
 *
 * Only USD listings are kept: the app prices in dollars, and a request from outside the US
 * can be answered in another currency, which would be read as dollars if it were kept.
 */

const SEARCH_BASE = 'https://www.aliexpress.com/wholesale?SearchText=';
const ITEM_BASE = 'https://www.aliexpress.com/item/';
const MAX_LISTINGS = 6;
const HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'en-US,en;q=0.9'
};

function searchUrl(query) {
  return SEARCH_BASE + encodeURIComponent(String(query == null ? '' : query).trim());
}

function itemUrl(id) {
  return ITEM_BASE + String(id) + '.html';
}

/* A JSON string captured as its own raw text (quotes still escaped), back as plain text. */
function jsonText(raw) {
  try { return JSON.parse('"' + raw + '"'); } catch (err) { return String(raw).replace(/\\(.)/g, '$1'); }
}

/* The page is one blob of scripts and embedded JSON, not a DOM to walk here, so each listing is
 * read from its own `"productId"` marker: its title and sale price follow in the same object,
 * and the next marker ends it. A listing with no price, a non-dollar price, or an id already
 * read is skipped, so a repeated card or an advert cannot fill the list twice. */
function parseListings(html, limit) {
  const text = String(html == null ? '' : html);
  const max = Number(limit) > 0 ? Number(limit) : MAX_LISTINGS;
  const out = [];
  const seen = Object.create(null);
  const re = /"productId":"(\d+)"/g;
  let m;
  while ((m = re.exec(text)) && out.length < max) {
    const id = m[1];
    if (seen[id]) continue;
    const next = text.indexOf('"productId":"', m.index + 1);
    const chunk = text.slice(m.index, next === -1 ? m.index + 6000 : Math.min(next, m.index + 6000));
    const titleMatch = /"displayTitle":"((?:[^"\\]|\\.)*)"/.exec(chunk);
    if (!titleMatch) continue;
    const sale = chunk.indexOf('"salePrice":{');
    if (sale === -1) continue;
    const priceChunk = chunk.slice(sale, sale + 600);
    const currency = /"currencyCode":"([A-Z]{3})"/.exec(priceChunk);
    if (!currency || currency[1] !== 'USD') continue;
    const minMatch = /"minPrice":([0-9]+(?:\.[0-9]+)?)/.exec(priceChunk);
    if (!minMatch) continue;
    const price = Math.round(Number(minMatch[1]) * 100) / 100;
    if (!isFinite(price) || price <= 0) continue;
    const maxMatch = /"maxPrice":([0-9]+(?:\.[0-9]+)?)/.exec(priceChunk);
    const high = maxMatch ? Math.round(Number(maxMatch[1]) * 100) / 100 : price;
    seen[id] = true;
    out.push({
      id: id,
      title: jsonText(titleMatch[1]).slice(0, 200),
      price: price,
      max: high > price ? high : price,
      currency: 'USD',
      url: itemUrl(id)
    });
  }
  return out;
}

/* Ask AliExpress for the listings that match `query` and answer with the ones that carry a
 * dollar price. Never throws: a failure comes back as `{ ok: false, error }` in words the
 * dialog can show as they are. `options` lets the check run pass a fake fetch and a smaller
 * limit — the app passes neither. */
async function lookupPrices(query, options) {
  const opts = options || {};
  const q = String(query == null ? '' : query).trim().slice(0, 200);
  if (!q) return { ok: false, error: 'Name the part to look up.' };
  const url = searchUrl(q);
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return { ok: false, error: 'This app cannot reach AliExpress.', url: url };
  }
  let res;
  try {
    res = await fetchImpl(url, {
      headers: HEADERS,
      redirect: 'follow',
      signal: opts.signal || (typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(opts.timeoutMs || 15000)
        : undefined)
    });
  } catch (err) {
    return { ok: false, error: 'AliExpress could not be reached — check your connection, or open the search in a browser.', url: url };
  }
  if (!res || !res.ok) {
    return { ok: false, error: 'AliExpress answered with status ' + ((res && res.status) || 'unknown') + ' — try again in a moment.', url: url };
  }
  let html = '';
  try { html = await res.text(); } catch (err) {
    return { ok: false, error: 'AliExpress could not be read — try again in a moment.', url: url };
  }
  const listings = parseListings(html, opts.limit);
  if (!listings.length) {
    return { ok: false, error: 'No dollar-priced listings came back — try other words, or open the search in a browser.', url: url, listings: [] };
  }
  return { ok: true, query: q, url: url, listings: listings };
}

module.exports = { searchUrl, itemUrl, parseListings, lookupPrices, MAX_LISTINGS };
