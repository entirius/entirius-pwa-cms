/**
 * Authentication Helper
 * Reusable login/logout functions for tests
 */

const { ADMIN, CHANNEL, LEADS_CHANNEL } = require('../fixtures/dataset');

/**
 * Open the CMS on the suite's channel whatever channel the CMS was built for (the zeno CMS is built for the demo
 * shop): the PIM, checkout and leads channel stores read their last pick from these localStorage keys first. A pick
 * a test makes itself is kept. Call once per page, before its first `goto`; `login` does.
 * @param {import('@playwright/test').Page} page
 */
async function selectSuiteChannel(page) {
  const picks = {
    'pim:lastSelectedChannel': CHANNEL,
    'checkout:lastSelectedChannel': CHANNEL,
    'leads:lastSelectedChannel': LEADS_CHANNEL,
  };
  await page.addInitScript((defaults) => {
    try {
      for (const [key, value] of Object.entries(defaults)) {
        if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, value);
      }
    } catch (e) {
      // storage unavailable: the CMS opens on its own channel
    }
  }, picks);
}

/**
 * Login to CMS
 * @param {import('@playwright/test').Page} page
 * @param {string} username - Default from env
 * @param {string} password - Default from env
 */
async function login(page, username = null, password = null) {
  await selectSuiteChannel(page);
  await page.goto('/');

  // Wait for login form
  await page.waitForSelector('input[type="text"], input[name="username"]', {
    timeout: 10000
  });

  // Fill credentials
  const user = username || ADMIN.username;
  const pass = password || ADMIN.password;

  // Try different selectors for username
  const usernameSelector = await page.locator('input[name="username"]').count() > 0
    ? 'input[name="username"]'
    : 'input[type="text"]';

  await page.fill(usernameSelector, user);

  // Try different selectors for password
  const passwordSelector = await page.locator('input[name="password"]').count() > 0
    ? 'input[name="password"]'
    : 'input[type="password"]';

  await page.fill(passwordSelector, pass);

  // Submit (label depends on VUE_APP_LANG: "Zaloguj" (PL) / "Log in" (EN))
  await page.click('button:has-text("Zaloguj"), button:has-text("Log in")');

  // Wait for navigation (adjust based on your app)
  await page.waitForLoadState('networkidle', { timeout: 10000 });
}

/**
 * Logout from CMS
 * @param {import('@playwright/test').Page} page
 */
async function logout(page) {
  // Look for logout button (adjust selector based on your app)
  const logoutButton = page.locator('button:has-text("Logout"), button:has-text("Wyloguj")');

  if (await logoutButton.count() > 0) {
    await logoutButton.click();
    await page.waitForLoadState('networkidle');
  }
}

module.exports = { login, logout, selectSuiteChannel };
