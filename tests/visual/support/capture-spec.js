// The capture spec with the dataset's values put in: `capture-spec.json` names a seeded record as `{{dataset.path}}`
// (`{{DEMO_PRODUCT_SKU}}`, `{{DEMO_CATEGORIES.parent.idx}}`), resolved against tests/fixtures/dataset.js, so the one
// module names the dataset. Every visual spec reads the spec through here.
const dataset = require("../../fixtures/dataset");
const raw = require("fs").readFileSync(require("path").join(__dirname, "../capture-spec.json"), "utf8");

const lookup = (path) => path.split(".").reduce((value, key) => value?.[key], dataset);

const text = raw.replace(/\{\{([\w.]+)\}\}/g, (token, path) => {
  const value = lookup(path);
  if (typeof value !== "string") throw new Error(`capture-spec.json: ${token} is not a string of tests/fixtures/dataset.js`);
  return value;
});

module.exports = JSON.parse(text);
