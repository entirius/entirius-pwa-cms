// The product's SEO tab on a live backend (zeno, django-pim 3.12): what is saved is what comes back.
const { test, expect } = require('@playwright/test');
const { login } = require('../helpers/auth');
const { API_URL, ADMIN, CHANNEL, PRODUCT } = require('../fixtures/dataset');

const SKU = PRODUCT.third.sku;
const OG = 'https://shop.example/og/jar.jpg';
const CANONICAL = 'https://shop.example/p/jar';
const URL_PATH = `${API_URL}/api/pim/v2/admin/${CHANNEL}/products/${SKU}/`;

async function apiHeaders(request) {
  const answer = await request.post(`${API_URL}/api/token/`, { data: ADMIN });
  return { Authorization: `Bearer ${(await answer.json()).access}` };
}

async function openSeo(page) {
  await page.goto(`/pim/products/${SKU}`);
  await page.getByRole('tab', { name: 'SEO' }).click();
}

const indexSwitch = (page) => page.getByRole('tabpanel').getByRole('switch').first();
const fieldOf = (page, label) => page.getByRole('tabpanel').getByLabel(label).first();

async function save(page) {
  const done = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes(`/products/${SKU}/`));
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  return done;
}

test.describe('Product SEO tab, live', () => {
  test.afterEach(async ({ request }) => {
    const attributes = [
      { feature_idx: 'noindex', value_bool: false },
      { feature_idx: 'og_image', value_txt: '' },
      { feature_idx: 'canonical_url', value_txt_t9n: {} },
    ];
    await request.patch(URL_PATH, { headers: await apiHeaders(request), data: { attributes } });
  });

  test('the Index switch, the canonical address and the picture survive a save and a reload', async ({ page, request }) => {
    await login(page);
    await openSeo(page);
    await expect(indexSwitch(page)).toHaveAttribute('aria-checked', 'true');

    await indexSwitch(page).click();
    await fieldOf(page, /canonical/i).fill(CANONICAL);
    await fieldOf(page, /OG image|social/i).fill(OG);
    const answer = await save(page);
    expect(answer.status()).toBe(200);

    const stored = await (await request.get(URL_PATH, { headers: await apiHeaders(request) })).json();
    expect(stored.noindex).toBe(true);
    expect(stored.og_image).toBe(OG);
    expect(Object.values(stored.canonical_url_t9n)).toContain(CANONICAL);

    await openSeo(page);
    await expect(indexSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await expect(fieldOf(page, /canonical/i)).toHaveValue(CANONICAL);
    await expect(fieldOf(page, /OG image|social/i)).toHaveValue(OG);
  });
});
