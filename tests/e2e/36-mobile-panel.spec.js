// @ts-check
/**
 * The shop panel on a phone (390 × 844, touch), on the mocked API (`tests/helpers/api-mock.js`, answers recorded from
 * the Słoik Chwil demo shop): Save always in reach, lists readable, the product card's tabs, the page builder's order
 * and inserter, the navigation editor without a double click. Nothing reaches a backend. Build or serve the CMS for the
 * demo channel: `VUE_APP_API_URL=http://api.mock.test VUE_APP_CHANNEL=sloik-pl VUE_APP_LANG=PL npm run serve`, then
 * `CMS_MOCK_API=1 CMS_BASE_URL=http://localhost:8080 npx playwright test tests/e2e/36-mobile-panel.spec.js`. Without
 * `CMS_MOCK_API=1` it skips: a build for a live backend or another channel cannot answer from the recording.
 */
const { test, expect, devices } = require('@playwright/test');
const { installApiMock } = require('../helpers/api-mock');
const fixtures = require('../fixtures/mobile-api.json');

const { defaultBrowserType, ...iPhone } = devices['iPhone 14'];
const PHONE = { ...iPhone, viewport: { width: 390, height: 844 } };

const ABOUT = '/pages/content/static-page/ec03a7b5-eda2-5fad-8bce-ec21aff05a01?lg=pl';
const HEADER = '/pages/layout-extender/header/fa79d30d-0831-50d3-96f3-1efcf22f4e00';
const PRODUCT = '/pim/products/SC-JES-001';
// The demo home: one text section holds five tiles where its type allows three (seeded before the cap).
const HOME_PAGE = '/pages/content/static-page/d7682e71-a463-5f03-ba41-03a9c1bc3ef2?lg=pl';
// What QMS answers for an uploaded stock CSV.
const IMPORT_REPORT = { rows_parsed: 120, rows_imported: 118, rows_skipped: 2, errors: [{ row: 7, error: 'unknown SKU' }] };

test.skip(!process.env.CMS_MOCK_API, 'needs a CMS built for the mocked API (CMS_MOCK_API=1, see the header)');

let mock;
let requests;
// A test that leaves the recorded screens (it opens another product) names the requests it does not answer for.
let notRecorded = null;

async function signIn(page) {
  await page.addInitScript(() => {
    localStorage.setItem('cms_lang', 'PL');
    localStorage.setItem('pim:lastSelectedChannel', 'sloik-pl');
  });
  requests = [];
  notRecorded = null;
  page.on('request', (request) => requests.push(request.url()));
  mock = await installApiMock(page, {
    cmsOrigin: new URL(test.info().project.use.baseURL || 'http://localhost:8080').origin,
    writes: [[/^POST \/api\/qms\/v2\/admin\/warehouses\/[^/]+\/stock\/import-csv\/$/, IMPORT_REPORT]],
  });
  await page.goto('/');
  await page.fill('input[name="username"], input[type="text"]', 'editor');
  await page.fill('input[type="password"]', 'x');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.page-layout', { timeout: 15000 });
}

const scrollBody = (page, top) =>
  page.evaluate((y) => {
    const body = document.querySelector('.page-layout');
    if (body) body.scrollTop = y;
  }, top);

// The pinned actions row sits inside the viewport, under the app header, after the page scrolled.
async function expectPinnedActions(page, name) {
  await scrollBody(page, 2000);
  const actions = page.getByTestId('page-actions');
  await expect(actions).toHaveCSS('position', 'sticky');
  const button = actions.getByRole('button', { name });
  await expect(button).toBeInViewport();
  const header = await page.locator('.app-header, header').first().boundingBox();
  const box = await button.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual((header?.y ?? 0) + (header?.height ?? 0) - 1);
}

// A text shown whole: no ellipsis, no clamped line.
async function expectWhole(locator) {
  for (const el of await locator.all()) {
    // A few pixels of height are a descender or an ogonek past the line box; a clamped line is a whole line.
    const cut = await el.evaluate((node) => node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 6);
    expect(cut, `"${await el.textContent()}" is cut`).toBe(false);
  }
}

// The toasts sit above the tab bar, never over it.
async function expectToastsAboveTabBar(page) {
  const bar = await page.locator('.bottom-tab-bar').boundingBox();
  for (const toast of await page.locator('.notification').all()) {
    const box = await toast.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
  }
}

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function expectNoSidewaysScroll(page) {
  const wide = await page.evaluate(() =>
    [document.documentElement, document.querySelector('.page-layout')]
      .filter(Boolean)
      .some((el) => el.scrollWidth > el.clientWidth + 1)
  );
  expect(wide).toBe(false);
}

test.describe('Shop panel on a phone (mocked API)', () => {
  test.use(PHONE);

  test.beforeEach(async ({ page }) => signIn(page));
  test.afterEach(() => {
    const missing = mock.missing.filter((key) => !notRecorded?.test(key));
    expect(missing, 'every request has a recorded answer').toEqual([]);
  });

  test('product card: Save stays in reach; every tab is one tap away', async ({ page }) => {
    await page.goto(PRODUCT);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectPinnedActions(page, 'Zapisz');

    await page.getByTestId('tabs-all').click();
    await page.getByRole('menuitemradio', { name: 'Stany' }).click();
    const stockTab = page.getByRole('tab', { name: 'Stany' });
    await expect(stockTab).toHaveAttribute('aria-selected', 'true');
    await expect(stockTab).toBeInViewport();
    await expectNoSidewaysScroll(page);
  });

  test('products: picture and SKU in the row; a tap opens the product without ticking it', async ({ page }) => {
    await page.goto('/pim/products');
    const row = page.locator('.data-table__row').filter({ hasText: 'SC-AKC-001' }).first();
    await expect(row.locator('.product-thumb img')).toBeVisible();
    await expect(row.locator('.data-table__sub')).toHaveText('SC-AKC-001');

    await row.locator('.data-table__stack-main').click();
    await expect(page).toHaveURL(/\/pim\/products\/SC-AKC-001/);
    await expect(page.locator('.bulk-action-bar')).toHaveCount(0);
    // The opened product's own page is not recorded (only SC-JES-001 is): its requests are not this test's subject.
    notRecorded = /\/products\/SC-AKC-001\//;
  });

  test('stock: names and pictures from one PIM request per page; Save all stays in reach', async ({ page }) => {
    await page.goto('/stock/manage');
    await page.locator('.stock-picker__select [role="combobox"]').first().click();
    await page.getByText('Manual stock (sloik-pl)', { exact: true }).last().click();
    await page.getByPlaceholder('Szukaj po SKU...').fill('SC-');

    const row = page.locator('.data-table__row').filter({ hasText: 'SC-AKC-001' }).first();
    await expect(row).toContainText('Półka na trzy słoiki');
    await expect(row.locator('.product-thumb img')).toBeVisible();
    // One PIM request per stock page the table loaded (the first warehouse, sloik-pl, the SC- search), never one per
    // SKU, each in that warehouse's channel.
    const stockPages = requests.filter((url) => /\/api\/qms\/v2\/admin\/warehouses\/[^/]+\/products\//.test(url));
    const skuRequests = requests.filter((url) => url.includes('sku__in='));
    expect(skuRequests).toHaveLength(stockPages.length);
    expect(skuRequests.at(-1)).toContain('/api/pim/v2/admin/sloik-pl/products/?sku__in=SC-AKC-001,');

    await expectPinnedActions(page, 'Zapisz wszystko');
    await expectNoSidewaysScroll(page);
  });

  test('page builder: Save and publish in reach, the inserter shows, the order moves by arrows', async ({ page }) => {
    await page.goto(ABOUT);
    await expect(page.getByTestId('builder-section-insert').first()).toBeVisible();
    await expect(page.locator('.section-inserter').first()).toHaveCSS('opacity', '1');
    await expectPinnedActions(page, /Zapisz i publikuj|Opublikuj/);

    await page.getByText(/Zarządzaj kolejnością/).first().click();
    const names = page.locator('.order-kit__item .fw-600');
    const first = await names.first().textContent();
    await page.getByTestId('order-down').first().click();
    await expect(names.nth(1)).toHaveText(first ?? '');
    const drawer = await page.locator('.handy-kit-core').boundingBox();
    expect(drawer.y + drawer.height).toBeLessThanOrEqual(PHONE.viewport.height + 1);
    await expectNoSidewaysScroll(page);
  });

  test('navigation editor: a column heading edits with one tap; the add row wraps', async ({ page }) => {
    await page.goto(HEADER);
    await page.locator('.nav-item [aria-expanded="false"]').first().click();
    const column = page.locator('.nav-column').first();
    await column.getByTestId('nav-column-heading-edit').click();
    const input = column.locator('.nav-column__heading-input input');
    await expect(input).toBeVisible();
    await input.fill('Nowa kolumna');
    await input.press('Enter');
    await expect(column.locator('.nav-column__heading-group .fw-600')).toHaveText('Nowa kolumna');

    for (const name of ['Dodaj kolumnę', 'Dodaj baner']) {
      const box = await page.getByRole('button', { name }).first().boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(PHONE.viewport.width);
    }
    await expectNoSidewaysScroll(page);
  });

  test('start: the heading shows whole; the tab bar labels are never cut', async ({ page }) => {
    await expectWhole(page.getByRole('heading', { level: 1 }));
    await page.goto('/pim/products');
    await expect(page.locator('.bottom-tab-bar__label').first()).toBeVisible();
    await expectWhole(page.locator('.bottom-tab-bar__label'));
    await page.goto('/pages/layout-extender');
    await expectWhole(page.locator('.bottom-tab-bar__label'));
  });

  test('lists: the pager clears the FAB; the extension list keeps its actions on screen', async ({ page }) => {
    await page.goto('/pim/products');
    const next = page.getByRole('button', { name: 'next page' });
    await expect(next).toBeInViewport();
    expect(overlaps(await next.boundingBox(), await page.locator('.floating-actions__trigger').boundingBox())).toBe(false);

    await page.goto('/pages/layout-extender');
    const row = page.locator('.data-table__row').filter({ hasText: 'Footer' }).first();
    await expect(row.locator('.data-table__sub')).toContainText(['Opublikowany']);
    for (const button of await row.locator('.data-table__cell[data-column="actions"] button').all()) {
      const box = await button.boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(PHONE.viewport.width);
    }
    await expectNoSidewaysScroll(page);
  });

  test('publish after a drawer change: one toast, above the tab bar', async ({ page }) => {
    await page.goto(ABOUT);
    await page.getByText(/Zarządzaj kolejnością/).first().click();
    await page.getByTestId('order-down').first().click();
    await page.locator('.handy-kit-core').getByRole('button', { name: 'Zapisz' }).click();
    await expect(page.locator('.notification')).toHaveCount(1);
    await expectPinnedActions(page, 'Zapisz i publikuj');
    await page.getByTestId('page-actions').getByRole('button', { name: 'Zapisz i publikuj' }).click();
    await expect(page.locator('.notification').filter({ hasText: 'Dokument zapisany' })).toBeVisible();
    await expect(page.locator('.notification')).toHaveCount(1);
    await expectToastsAboveTabBar(page);
  });

  test('page builder: a section past its tile cap says so and takes no more tiles', async ({ page }) => {
    await page.goto(HOME_PAGE);
    const count = page.getByTestId('tiles-count').filter({ hasText: '5 kafelków' });
    await expect(count).toHaveText('5 kafelków · ponad limit 3');
    await expect(count).toHaveClass(/t-warning/);
    const section = page.locator('.tiles-header').filter({ has: count });
    await expect(section.locator('[data-add-tile] button, button[data-add-tile]').first()).toBeDisabled();
  });

  test('product card: switching it off says "Nieaktywny"; the gallery does not reload', async ({ page }) => {
    await page.goto(PRODUCT);
    await expect(page.locator('.media-gallery img, .product-layout__media img').first()).toBeVisible();
    const pictureLoads = () => requests.filter((url) => url.includes('/SC-JES-001/pictures/')).length;
    const before = pictureLoads();
    await page.getByRole('switch', { name: 'Aktywny' }).click();
    await page.getByTestId('page-actions').getByRole('button', { name: 'Zapisz' }).click();
    await expect(page.locator('.notification')).toContainText('Produkt zapisany: Nieaktywny');
    expect(mock.calls.find((call) => call.method === 'PATCH')?.body).toEqual({ is_enabled: false });
    await expect(page.locator('.loader, .spinner')).toHaveCount(0);
    expect(pictureLoads()).toBe(before);
    await expectToastsAboveTabBar(page);
  });

  test('product SEO tab: the index switch fits the phone and its change is saved', async ({ page }) => {
    // The recorded PIM is older than 3.12 and sends no `noindex`: this one does.
    const recorded = fixtures['GET /api/pim/v2/admin/sloik-pl/products/SC-JES-001/'].body;
    await page.route((url) => url.pathname.endsWith('/sloik-pl/products/SC-JES-001/'), (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: { ...recorded, noindex: false } }) : route.fallback()
    );
    await page.goto(`${PRODUCT}#seo`);
    const index = page.getByRole('switch', { name: 'Indeksowanie' });
    await expect(index).toHaveAttribute('aria-checked', 'true');
    await index.click();
    await expect(index).toHaveAttribute('aria-checked', 'false');
    await expectNoSidewaysScroll(page);
    await page.getByTestId('page-actions').getByRole('button', { name: 'Zapisz' }).click();
    await expect(page.locator('.notification')).toContainText('Produkt zapisany');
    expect(mock.calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      attributes: [{ feature_idx: 'noindex', value_bool: true }],
    });
  });

  test('stock CSV import: the report reads as a column and Done stays in reach', async ({ page }) => {
    await page.goto('/stock/manage');
    await page.locator('.stock-picker__select [role="combobox"]').first().click();
    await page.getByText('Manual stock (sloik-pl)', { exact: true }).last().click();
    await page.getByRole('button', { name: 'Importuj CSV' }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: 'stany.csv', mimeType: 'text/csv', buffer: Buffer.from('sku;quantity\nSC-AKC-001;5\n'),
    });
    await page.getByRole('button', { name: 'Wyślij' }).click();
    const report = page.getByTestId('import-report');
    await expect(report).toContainText('Wierszy pominiętych');
    for (const line of await report.locator('> div').all()) {
      const box = await line.boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(PHONE.viewport.width);
    }
    await expectWhole(report.locator('> div > span'));
    await expect(page.getByRole('button', { name: 'Gotowe' })).toBeInViewport();
  });
});

test.describe('Shop panel on a desktop (mocked API)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => signIn(page));

  test('the actions stay in the title row, nothing pinned', async ({ page }) => {
    await page.goto(PRODUCT);
    const actions = page.getByTestId('page-actions');
    await expect(actions).toBeVisible();
    await expect(actions).not.toHaveCSS('position', 'sticky');
    await expect(page.getByTestId('tabs-all')).toHaveCount(0);
    const title = await page.getByRole('heading', { level: 1 }).boundingBox();
    const save = await actions.getByRole('button', { name: 'Zapisz' }).boundingBox();
    expect(Math.abs(save.y + save.height / 2 - (title.y + title.height / 2))).toBeLessThan(40);
  });
});
