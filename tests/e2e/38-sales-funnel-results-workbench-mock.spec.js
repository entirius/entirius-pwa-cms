// @ts-check
/**
 * Results per template version (F5) and the prompt workbench (F9) on the mocked API (`tests/helpers/api-mock.js`; the
 * CRM and Outreach answers are written here): the Results tab of Sequences and of a template, and drafts for picked or
 * drawn companies side by side on the unsaved prompt. Nothing reaches a backend; the spec asserts what the screens send.
 * Serve the CMS for the mocked API: `VUE_APP_API_URL=http://api.mock.test VUE_APP_CHANNEL=sloik-pl npm run serve -- --port 8190`,
 * then `CMS_MOCK_API=1 CMS_BASE_URL=http://localhost:8190 npx playwright test tests/e2e/38-sales-funnel-results-workbench-mock.spec.js`.
 * Without `CMS_MOCK_API=1` it skips.
 */
const { test, expect } = require("@playwright/test");
const { installApiMock } = require("../helpers/api-mock");
const en = require("../../src/i18n/locales/en.json");

test.skip(!process.env.CMS_MOCK_API, "needs a CMS built for the mocked API (CMS_MOCK_API=1, see the header)");

const CH = "sloik-pl";
const COMM = `/api/communicator/v2/admin/${CH}`;
const LEADS = `/api/leads/v2/admin/${CH}`;
const at = (path) => new RegExp(`^GET ${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\?.*)?$`);
const list = (results) => ({ count: results.length, next: null, previous: null, results });

const counts = (extra = {}) => ({ sent: 0, replied: 0, reply_rate: null, replies: {}, rejected: 0, reject_reasons: {}, bounces: 0, optouts: 0, ...extra });
const resultRow = (template_id, template_key, version_number, extra = {}) => ({
  template_id,
  template_key,
  language: "pl",
  audience: "",
  version_id: template_id * 100 + version_number,
  version_number,
  counts: counts(extra),
});
const V1 = resultRow(5, "intro", 1, {
  sent: 40,
  replied: 6,
  reply_rate: 0.15,
  replies: { INTERESTED: 4, NOT_NOW: 2 },
  rejected: 3,
  reject_reasons: { tone: 2, "": 1 },
  bounces: 1,
});
const V2 = resultRow(5, "intro", 2, { sent: 12, replied: 1, reply_rate: 0.083, replies: { INTERESTED: 1 } });
const AUDIT = resultRow(6, "audit", 1, { sent: 8 });
const results = (rows) => ({
  date_from: "2026-11-09",
  date_to: "2026-12-08",
  results: rows,
  total: counts({ sent: rows.reduce((n, row) => n + row.counts.sent, 0) }),
});

const TEMPLATE = {
  id: 5,
  key: "intro",
  kind: "ai_prompt",
  language: "pl",
  audience: "",
  subject: "Hello {{ company_name }}",
  body: "Write a short first mail to {{ company_name }} about {{ hooks }}.",
  model: "fake-chat",
  json_schema: null,
  requires_legal_footer: true,
  auto_approve: false,
  is_active: true,
  version_number: 2,
};
const company = (id) => ({
  id,
  name: `Example Shop ${id}`,
  domain: `example-shop-${id}.test`,
  stage: { key: "new", label: "New", kind: "open" },
  contact_mode: "personal",
});
const preview = (id) => ({
  subject: `Hello Example Shop ${id}`,
  body_text: `Hi team of Example Shop ${id},\n\nwe looked at your shop.`,
  rendered_prompt: `Write a short first mail to Example Shop ${id} about slow pages.`,
  model: "fake-chat",
  usage: { input_tokens: 120, output_tokens: 80, cost: 0.00022 },
});

// a static follow-up template has `{{ body }}`, which only a sequence step gives: the card names the missing value
const REFUSED = {
  error: "VALIDATION_ERROR",
  message: "Request validation failed.",
  details: [{ field: "context", location: "body", issue: "INVALID", description: "missing placeholders: body" }],
};

const OVERRIDES = [
  [at(`${COMM}/results/`), results([V1, V2, AUDIT])],
  [at(`${COMM}/templates/5/results/`), results([V1, V2])],
  [at(`${COMM}/templates/5/`), TEMPLATE],
  [at(`${COMM}/models/`), { results: [{ provider: "fake", model_id: "fake-chat" }] }],
  [at(`${LEADS}/companies/sample/`), list([company(7), company(8), company(9)])],
  [at(`${LEADS}/companies/`), list([company(7), company(8)])],
  [at(`${LEADS}/stages/`), list([{ id: 1, key: "new", label: "New", kind: "open", order: 0 }])],
];

let mock;

async function signIn(page) {
  await page.clock.setFixedTime(new Date("2026-12-08T10:00:00"));
  await page.addInitScript(() => {
    localStorage.setItem("cms_lang", "EN");
    localStorage.setItem("leads:lastSelectedChannel", "sloik-pl");
  });
  mock = await installApiMock(page, {
    cmsOrigin: new URL(test.info().project.use.baseURL || "http://localhost:8080").origin,
    overrides: OVERRIDES,
  });
  // a draft preview names its company (answered here, before the mock's echo); company 9 is refused
  await page.route(/\/companies\/(\d+)\/draft-preview\/$/, (route) => {
    const id = Number(
      route
        .request()
        .url()
        .match(/companies\/(\d+)\//)[1]
    );
    mock.calls.push({ method: "POST", path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() });
    if (id === 9) return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify(REFUSED) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(preview(id)) });
  });
  await page.goto("/");
  await page.fill('input[name="username"], input[type="text"]', "admin");
  await page.fill('input[type="password"]', "x");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".page-layout", { timeout: 15000 });
}

const sent = (method, path) => mock.calls.filter((call) => call.method === method && call.path.endsWith(path));
const sentTo = (method, pattern) => mock.calls.filter((call) => call.method === method && pattern.test(call.path));

test.describe("Results and prompt workbench (mocked API)", () => {
  test.beforeEach(async ({ page }) => signIn(page));

  test("Sequences → Results: every template, newest version first, compact breakdowns", async ({ page }) => {
    await page.goto("/outreach/sequences/results");
    await expect(page.getByTestId("results-period")).toBeVisible();
    const rows = page.getByTestId("results-row");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText("audit");
    await expect(rows.nth(1)).toContainText("v2");
    await expect(rows.nth(2)).toContainText("v1");
    await expect(rows.nth(2).getByTestId("results-breakdown-item").first()).toContainText("4");
    await expect(page.getByTestId("results-total")).toContainText("60");
    await rows.nth(2).getByRole("link").click();
    await expect(page).toHaveURL(/\/outreach\/sequences\/templates\/5\?tab=results/);
    await expect(page.getByTestId("template-results").getByTestId("results-row")).toHaveCount(2);
  });

  test("template → Workbench: drafts for drawn companies side by side on the unsaved prompt, a failed one on its card, nothing saved", async ({ page }) => {
    await page.goto("/outreach/sequences/templates/5");
    await page.getByTestId("template-tab-workbench").click();
    const bench = page.getByTestId("template-workbench");
    await bench.getByTestId("workbench-draw").click();
    await expect(bench.getByTestId("workbench-picked")).toContainText("Example Shop 9");
    // the unsaved prompt: change the body in the Template tab
    await page.getByTestId("template-tab-template").click();
    await page.getByTestId("template-body").locator("textarea").fill("Write one sentence to {{ company_name }}.");
    await page.getByTestId("template-tab-workbench").click();
    await bench.getByTestId("workbench-generate").click();
    await expect(bench.getByTestId("workbench-card")).toHaveCount(3);
    await expect(bench.getByTestId("workbench-subject")).toHaveText(["Hello Example Shop 7", "Hello Example Shop 8"]);
    await expect(bench.getByTestId("workbench-card").nth(2).getByTestId("workbench-card-error")).toHaveText("missing placeholders: body");
    await expect(bench.getByTestId("workbench-usage").first()).toContainText("fake-chat");
    await expect(bench.getByTestId("workbench-usage").first()).toContainText("120");
    const previews = sentTo("POST", /\/draft-preview\/$/);
    expect(previews.map((call) => call.path).sort()).toEqual([7, 8, 9].map((id) => `${LEADS}/companies/${id}/draft-preview/`));
    expect(previews[0].body).toEqual({ template_id: 5, version: { body: "Write one sentence to {{ company_name }}." } });
    expect(sent("PUT", "/templates/5/")).toEqual([]);
  });
});
