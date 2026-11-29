/**
 * The one place the suites name the test dataset: Słoik Chwil, the jar shop of the platform's test harness
 * (zeno `entirius-test-package-1`: `package/demo/dataset.toml`, `package/test-overlay/dataset.toml`).
 * Live specs, helpers, the mocks of the mocked suites and the unit specs import from here; a spec holds no channel
 * idx, SKU, product name, FAQ group or customer of its own.
 *
 * The values are the package's dataset roles. The ones a run may point elsewhere keep their environment variable
 * (`VUE_APP_API_URL`, `VUE_APP_CHANNEL`, `VUE_APP_LEADS_CHANNEL`, `VUE_APP_USERNAME` / `_PASSWORD`, `ACCESS_*`); the
 * rest are facts of the seed. CommonJS: Playwright specs `require` it, Vitest specs `import` it.
 */
const env = process.env;

// The harness: the service API of the zeno stack and the superuser its seed creates (a dev default, never real).
const API_URL = env.VUE_APP_API_URL || 'http://localhost:8100';
const ADMIN = { username: env.VUE_APP_USERNAME || 'admin', password: env.VUE_APP_PASSWORD || 'admin123' };

// Channels. `sloik-eu` is the suite's channel (role `bdd_channel`: the BDD overlay's products, four languages, EUR);
// `sloik-pl` is the demo shop and the one the zeno CMS is built for; `sloik-firmy` is the B2B demo with the demo CRM;
// `sloik-bdd` is the hidden one (en only, EUR) that holds the overlay's content drafts and discount rules.
const SUITE_CHANNEL = 'sloik-eu';

// The channel the live specs call the API for: the CMS build's `VUE_APP_CHANNEL`, else the suite's. The Leads family
// has its own build variable. A spec that writes (companies, deals, drafts) belongs on the suite's channel, never on
// the demo CRM of `sloik-firmy`, which people look at.
const CHANNEL = env.VUE_APP_CHANNEL || SUITE_CHANNEL;
const LEADS_CHANNEL = env.VUE_APP_LEADS_CHANNEL || SUITE_CHANNEL;

// Products of the BDD overlay (sold in `sloik-eu` and `sloik-bdd`) a spec or a mock needs by name: the first four
// simple products (`BDD-S001`..`S004`; the third carries a special price, the fourth is out of stock) and the cart and
// order anchors (`BDD-C001` costs 549 EUR).
const PRODUCT = {
  first: { sku: 'BDD-S001', name: 'Testjar Amber', urlKey: 'testjar-amber' }, // simple, in stock, no supplier linked
  second: { sku: 'BDD-S002', name: 'Testjar Birch' },
  third: { sku: 'BDD-S003', name: 'Testjar Cedar' },
  fourth: { sku: 'BDD-S004', name: 'Testjar Dune' },
  cart: { sku: 'BDD-C001', name: 'Testjar Grove' },
  order: { sku: 'BDD-C002', name: 'Testjar Harbor' },
};

// A category a search for its English name finds flat (demo layer, sold in `sloik-eu`) and reveals in the tree.
const CATEGORY_SEARCH = { term: 'Silence', idx: 'cisza' };

// FAQ rows of the overlay: a group on the suite channel.
const FAQ = { group: 'bdd-shipping' };

// Staff of the seed (zeno AGENTS.md): the superuser `admin` and the role users, password `<username>123`. Each pair
// keeps its environment override (`ACCESS_<ROLE>_USERNAME` / `ACCESS_<ROLE>_PASSWORD`; the superuser's is `ACCESS_SUPERUSER_*`).
const staff = (role, username) => [env[`ACCESS_${role}_USERNAME`] || username, env[`ACCESS_${role}_PASSWORD`] || `${username}123`];
const STAFF = {
  admin: staff('SUPERUSER', 'admin'),
  viewer: staff('VIEWER', 'viewer'),
  editor: staff('EDITOR', 'editor'),
  manager: staff('MANAGER', 'manager'),
  norole: staff('NOROLE', 'norole'),
  accessadmin: staff('ADMIN', 'accessadmin'),
};

// The demo storefront customer (package README § seed steps): a non-staff account with a Customer row, who logs in on
// every channel; the CMS shows it the no-access wall.
const CUSTOMER = [env.ACCESS_CUSTOMER_USERNAME || 'demo@example.com', env.ACCESS_CUSTOMER_PASSWORD || 'Demo1234!!'];

module.exports = {
  API_URL,
  ADMIN,
  SUITE_CHANNEL,
  CHANNEL,
  LEADS_CHANNEL,
  PRODUCT,
  CATEGORY_SEARCH,
  FAQ,
  STAFF,
  CUSTOMER,
};
