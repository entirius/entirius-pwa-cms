const { test, expect } = require('@playwright/test');
const { login } = require('../helpers/auth');
const { SUPERUSER } = require('./helpers/users');

/**
 * CRM and Outreach as two panels: the entries of each in the sidebar (desktop) and the phone tab bar, the old /crm
 * addresses of the communicator screens (and /communicator) redirecting to /outreach with the rest of the path and the
 * query kept, and the Reports tabs (Pipeline | History). Read-only: opens screens, never writes.
 */

const CRM_ENTRIES = ['/crm/deals/board', '/crm/companies', '/crm/today', '/crm/reports', '/crm/settings'];
const OUTREACH_ENTRIES = ['/outreach/inbox', '/outreach/approvals', '/outreach/sequences', '/outreach/settings'];

// The entries of the open (current) panel group of the sidebar, as paths.
const sidebarEntries = (page) =>
  page.getByTestId('app-sidebar').locator('.sidebar-nav-group--open .sidebar-nav-group__list a')
    .evaluateAll((links) => links.map((link) => new URL(link.href).pathname));
const tabBarEntries = (page) =>
  page.locator('.bottom-tab-bar a').evaluateAll((links) => links.map((link) => new URL(link.href).pathname));

test.describe('CRM and Outreach navigation (desktop)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test.beforeEach(async ({ page }) => {
    await login(page, ...SUPERUSER);
  });

  test('CRM: Pipeline, Companies, Tasks, Reports, Settings; the pipeline lit on the panel root', async ({ page }) => {
    await page.goto('/crm');
    await expect(page).toHaveURL(/\/crm\/deals\/board(\?|$)/);
    await expect(page.getByTestId('leads-deals-board')).toBeVisible();
    await expect.poll(() => sidebarEntries(page)).toEqual(CRM_ENTRIES);
    const lit = page.getByTestId('app-sidebar').locator('a[aria-current]');
    await expect(lit).toHaveAttribute('href', /^\/crm\/deals\/board/);
  });

  test('Outreach: Inbox, Approvals, Sequences, Settings; the panel opens on the Inbox', async ({ page }) => {
    await page.goto('/outreach');
    await expect(page).toHaveURL(/\/outreach\/inbox(\?|$)/);
    await expect.poll(() => sidebarEntries(page)).toEqual(OUTREACH_ENTRIES);
    // A template keeps Sequences lit (the entry of its tab bar).
    await page.goto('/outreach/sequences/templates');
    await expect(page.getByTestId('communicator-templates')).toBeVisible();
    await expect(page.getByTestId('app-sidebar').locator('a[aria-current]')).toHaveAttribute('href', /^\/outreach\/sequences/);
  });

  test('Reports: Pipeline | History as two tabs, each its own address', async ({ page }) => {
    await page.goto('/crm/reports');
    await expect(page.getByTestId('leads-reports-tab-pipeline')).toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('leads-reports-tab-history').click();
    await expect(page).toHaveURL(/\/crm\/history$/);
    await expect(page.getByTestId('leads-reports-tab-history')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('app-sidebar').locator('a[aria-current]')).toHaveAttribute('href', /^\/crm\/reports/);
  });

  const MOVED = [
    ['/crm/inbox?filter=waiting', /\/outreach\/inbox\?filter=waiting$/],
    ['/crm/approvals', /\/outreach\/approvals$/],
    ['/crm/settings/sequences', /\/outreach\/sequences$/],
    ['/crm/settings/templates', /\/outreach\/sequences\/templates$/],
    ['/crm/settings/mailboxes', /\/outreach\/settings\/mailboxes$/],
    ['/crm/settings/automatic-moves', /\/outreach\/settings\/automatic-moves$/],
    ['/communicator/settings', /\/outreach\/settings\/sending$/],
    ['/communicator', /\/outreach\/inbox$/],
  ];
  for (const [from, to] of MOVED) {
    test(`the old address ${from} redirects to Outreach`, async ({ page }) => {
      await page.goto(from);
      await expect(page).toHaveURL(to);
      await expect(page.getByTestId('not-found')).toHaveCount(0);
    });
  }

  test('a CRM address that did not move stays: /crm/settings/stages', async ({ page }) => {
    await page.goto('/crm/settings/stages');
    await expect(page).toHaveURL(/\/crm\/settings\/stages$/);
    await expect(page.getByTestId('stage-row').first()).toBeVisible();
  });
});

test.describe('CRM and Outreach navigation (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test.beforeEach(async ({ page }) => {
    await login(page, ...SUPERUSER);
  });

  test('the CRM tab bar: Pipeline, Companies, Tasks', async ({ page }) => {
    await page.goto('/crm');
    await expect(page.locator('.bottom-tab-bar')).toBeVisible();
    await expect.poll(() => tabBarEntries(page)).toEqual(['/crm/deals/board', '/crm/companies', '/crm/today']);
    await expect(page.locator('.bottom-tab-bar a[aria-current="page"]')).toHaveAttribute('href', /^\/crm\/deals\/board/);
  });

  test('the Outreach tab bar: Inbox, Approvals, Sequences', async ({ page }) => {
    await page.goto('/outreach/approvals');
    await expect(page.locator('.bottom-tab-bar')).toBeVisible();
    await expect.poll(() => tabBarEntries(page)).toEqual(['/outreach/inbox', '/outreach/approvals', '/outreach/sequences']);
    await expect(page.locator('.bottom-tab-bar a[aria-current="page"]')).toHaveAttribute('href', /^\/outreach\/approvals/);
  });
});
