/**
 * The one place the suites name the test dataset: Słoik Chwil, the jar shop of the platform's test harness
 * (zeno `entirius-test-package-1`: `package/demo/dataset.toml`, `package/test-overlay/dataset.toml`).
 * Live specs, helpers, the docs and visual captures and the mocked suites' stubs import from here; they hold no channel
 * idx, SKU, product name, FAQ group, API address or login of their own. The unit specs take their channel and the SKUs
 * and names of products they name from here; the generic words of their mocks ("sofa", "chair", `CHAIR-001`) are not
 * dataset facts and stay.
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
const LEADS_CHANNEL = env.VUE_APP_LEADS_CHANNEL || env.VUE_APP_CHANNEL || SUITE_CHANNEL;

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
  unpriced: { sku: 'ANV-BLN-5090', name: 'Anvora Blender Edition' }, // an atlas market product: no price row
};

// A category a search for its English name finds flat (demo layer, sold in `sloik-eu`) and reveals in the tree.
const CATEGORY_SEARCH = { term: 'Silence', idx: 'cisza' };

// The demo shop (`sloik-pl`), the channel the zeno CMS is built for and the docs captures show: its SKU prefix and the
// category tree as the CMS draws it (root, a main branch with children, one more branch with a child).
const DEMO_CHANNEL = 'sloik-pl';
const DEMO_SKU_PREFIX = 'SC-';
// The feature set of the demo shop's simple products, as its option reads in the create form.
const FEATURE_SET_LABEL = 'Chwila (chwila)';
// The attribute sets (name column) and attribute codes the demo shop's lists show (`/pim/feature-sets`, `/pim/features`).
const DEMO_FEATURE_SETS = ['Akcesorium', 'Chwila', 'Chwila konfigurowalna', 'Chwila na zamówienie', 'Domyślny', 'Zestaw'];
const DEMO_FEATURE_CODES = (
  'name description short_description url_key badge brand subname subname2 size_table extension meta_title ' +
  'meta_description rich_content canonical_url og_image noindex max_limit_bundle min_limit_bundle nastroj series rozmiar ' +
  'temperatura-chwili waga-wspomnienia wysokosc-sloika kod-partii zapach notatka-zbieracza sklad zebrano ' +
  'parametry-swiatla metryczka options pora-dnia kolor-swiatla czas-trwania z-dzwiekiem recznie-zebrana'
).split(' ');
// What the CMS lists for the content of the seed (the demo shop's own plus the BDD overlay's): the authors (name
// column), the static pages (name column), the navigation documents (name column) and one blog post and one static
// page with sections, by uid (uuid5 of the seed, the same on every seed).
const DEMO_AUTHORS = [
  'Zbieracz Kornel',
  'Babcia Zosia',
  'Zbieracz Tymon',
  'Zbieraczka Lena',
  'Zbieracz Ignacy',
  'Zbieraczka Jagoda',
  'Ewa Lewandowska',
  'Tomasz Kwiatkowski',
  'Maria Wisniewska',
  'Jan Nowak',
  'Anna Kowalska',
];
const DEMO_STATIC_PAGES = [
  'Where courage comes from',
  "Tea at Grandma Zosia's",
  'How we collect the first snow',
  'Terms and conditions',
  'Delivery',
  'Returns',
];
const DEMO_NAVIGATION = ['Main Navigation', 'Header', 'Footer'];
const DEMO_CONTENT = {
  blogPostUid: '2e0914b0-e3df-5eef-bd8e-a55c30d9a97d', // "The advent calendar behind the scenes"
  staticPageUid: 'aaed0bb7-4345-5c21-8825-98613ed364c1', // "Delivery": a short title, as the Figma frames assume
  headerUid: 'c0000017-0001-4000-8000-000000000001', // "Main Navigation" (the overlay's, channel sloik-bdd)
  footerUid: 'c0000019-0001-4000-8000-000000000001',
};
// A simple, in stock product of the demo shop (role `cart_probe_sku`) and its FAQ group about delivery, for the
// screens the docs and the visual captures open by address.
const DEMO_PRODUCT_SKU = 'SC-CIS-002';
const DEMO_PRODUCT_EAN = '9520028070751'; // its EAN: a lookup by it finds the product as an exact match
const DEMO_FAQ_GROUP = 'dostawa';
// The duplicate group of the atlas overlay the merge dialog opens: one EAN on two real products (merge suggested).
const DUPLICATE_GROUP = { ean: '9522000000909', skus: ['FRW-SKL-2001', 'FRWSKL2001'] };
// The Enricher picture checks of the BDD overlay (suite channel): the check and the whitening worker, their labels, the
// template of the check, and the product whose main picture holds a pending derived picture.
const SKU_PREFIX = 'BDD-';
const PICTURE_CHECKS = {
  check: 'bdd.packshot_check',
  whiten: 'bdd.packshot_whiten',
  workerLabel: 'Packshot check (BDD)',
  template: 'Packshot check',
  derivedSku: 'BDD-C005',
};
// The demo storefront (`sloik-pl`, :3100) speaks the primary language: a product by its url key, the checkout methods by
// the names it shows, and its own texts (the package's `storefront_e2e.LABELS`, `pl`) for the guest checkout.
const DEMO_SHOP = {
  language: 'pl',
  productName: 'Spokojny oddech', // DEMO_PRODUCT_SKU
  productUrlKey: 'spokojny-oddech',
  shippingMethod: 'Kurier Chwil',
  paymentMethod: 'Przelew tradycyjny',
  text: {
    addToCart: 'Dodaj do koszyka',
    outOfStock: 'Brak w magazynie',
    toShipping: 'Przejdź do dostawy',
    toPayment: 'Przejdź do płatności',
    toReview: 'Przejdź do podsumowania',
    placeOrder: 'Zamawiam z obowiązkiem zapłaty',
    email: 'E-mail',
    firstName: 'Imię',
    lastName: 'Nazwisko',
    street: 'Ulica i numer',
    postcode: 'Kod pocztowy',
    city: 'Miasto',
    phone: 'Numer telefonu',
  },
};
const DEMO_CATEGORIES = {
  root: 'Słoik Chwil',
  parent: { name: 'Nastroje', idx: 'nastroje' },
  branch: 'Pory roku',
};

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
const CUSTOMER = [env.ACCESS_CUSTOMER_USERNAME ?? 'demo@example.com', env.ACCESS_CUSTOMER_PASSWORD ?? 'Demo1234!!'];

module.exports = {
  API_URL,
  ADMIN,
  SUITE_CHANNEL,
  CHANNEL,
  LEADS_CHANNEL,
  PRODUCT,
  CATEGORY_SEARCH,
  DEMO_CHANNEL,
  DEMO_SKU_PREFIX,
  DEMO_PRODUCT_SKU,
  DEMO_PRODUCT_EAN,
  DEMO_FAQ_GROUP,
  DUPLICATE_GROUP,
  SKU_PREFIX,
  PICTURE_CHECKS,
  DEMO_SHOP,
  DEMO_CATEGORIES,
  FEATURE_SET_LABEL,
  DEMO_AUTHORS,
  DEMO_STATIC_PAGES,
  DEMO_NAVIGATION,
  DEMO_CONTENT,
  DEMO_FEATURE_SETS,
  DEMO_FEATURE_CODES,
  FAQ,
  STAFF,
  CUSTOMER,
};
