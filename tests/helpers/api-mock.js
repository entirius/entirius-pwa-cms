/**
 * A whole-API mock for browser specs that need no backend: every request to the API host (any origin but the CMS's,
 * paths under `/api/`, `/api-admin/` and `/media/`) is answered here.
 *
 * - GET: PIM's product list by `sku__in` is answered from the fixture's product pages of that channel; the rest from
 *   `tests/fixtures/mobile-api.json` (answers the zeno stack gave for the Słoik Chwil demo shop, `sloik-pl`,
 *   recorded read-only and trimmed of tokens), matched on path + query, then on the path alone; `overrides` win.
 * - Login: `POST …/customer/tokens/` answers an unsigned token that expires in 2099, for the profile the fixture holds.
 * - Any other write answers 200 with its own body (a matching `writes` answer wins) and is kept in `calls`, so a spec
 *   can assert what was sent.
 * - `/media/*` answers the test picture.
 * - A GET the fixture lacks answers 404 and is listed in `missing` (a spec asserts it stays empty).
 *
 * The CMS must be built for the fixture's channel: `VUE_APP_CHANNEL=sloik-pl` (`DEMO_CHANNEL`).
 */
const fs = require('fs');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'mobile-api.json');
const PICTURE = path.join(__dirname, '..', 'fixtures', 'testimg.png');
const API_PATH = /^\/(api|api-admin|media)\//;
// The customer whose profile the fixture holds.
const CUSTOMER_ID = 'eaa9133b-35ef-42d5-afbe-5ec9ba134662';
// The CMS itself (its dev server serves no `/api/`, but its origin is never mocked).
const CMS_ORIGIN = new URL(process.env.CMS_BASE_URL || 'http://localhost:8080').origin;

const fixtures = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const byPath = new Map();
for (const key of Object.keys(fixtures)) {
  const bare = key.split('?')[0];
  if (!byPath.has(bare)) byPath.set(bare, fixtures[key]);
}

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const FAKE_TOKEN = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ exp: 4102444800, user_id: 1 })}.mock`;

function json(route, status, body) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

// PIM's product list by exact SKUs (`sku__in`, django-pim 3.12), answered from every product page the fixture holds
// for that channel.
const PIM_PRODUCTS = /^\/api\/pim\/v2\/admin\/([^/]+)\/products\/$/;

function productsBySku(url) {
  const channel = url.pathname.match(PIM_PRODUCTS)[1];
  const wanted = new Set(url.searchParams.get('sku__in').split(','));
  const seen = new Map();
  for (const [key, { body }] of Object.entries(fixtures)) {
    if (!key.startsWith(`GET /api/pim/v2/admin/${channel}/products/?`)) continue;
    for (const product of body.results || []) if (wanted.has(product.sku)) seen.set(product.sku, product);
  }
  const results = [...seen.values()];
  return { count: results.length, next: null, previous: null, results };
}

function answerGet(route, url, overrides, missing) {
  const key = `GET ${url.pathname}${url.search}`;
  const override = overrides.find(([pattern]) => pattern.test(key));
  if (override) return json(route, 200, typeof override[1] === 'function' ? override[1](url) : override[1]);
  if (PIM_PRODUCTS.test(url.pathname) && url.searchParams.has('sku__in')) return json(route, 200, productsBySku(url));
  const hit = fixtures[key] || byPath.get(`GET ${url.pathname}`);
  if (hit) return json(route, hit.status, hit.body);
  missing.push(key);
  return json(route, 404, { error: 'NOT_FOUND', message: 'not in the mock fixture' });
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ overrides?: Array<[RegExp, object | ((url: URL) => object)]>, writes?: Array<[RegExp, object]>,
 *   cmsOrigin?: string }} [options] GET answers matched on `GET <path>?<query>` before the fixture; write answers
 *   matched on `<METHOD> <path>`; the CMS origin, never mocked.
 * @returns {Promise<{ calls: Array<{ method: string, path: string, body: any }>, missing: string[] }>}
 */
async function installApiMock(page, { overrides = [], writes = [], cmsOrigin = CMS_ORIGIN } = {}) {
  const calls = [];
  const missing = [];
  await page.route(
    (url) => url.origin !== cmsOrigin && API_PATH.test(url.pathname),
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname.startsWith('/media/')) {
        return route.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(PICTURE) });
      }
      const method = request.method();
      if (method === 'GET') return answerGet(route, url, overrides, missing);
      if (/\/customer\/tokens\/$/.test(url.pathname)) {
        return json(route, 200, { data: { access: FAKE_TOKEN, refresh: FAKE_TOKEN, customer_id: CUSTOMER_ID } });
      }
      let body = null;
      try {
        body = request.postDataJSON();
      } catch {
        body = request.postData();
      }
      calls.push({ method, path: url.pathname, body });
      const answer = writes.find(([pattern]) => pattern.test(`${method} ${url.pathname}`));
      if (answer) return json(route, 200, answer[1]);
      return json(route, 200, body && typeof body === 'object' ? body : {});
    }
  );
  return { calls, missing };
}

module.exports = { installApiMock, CUSTOMER_ID };
