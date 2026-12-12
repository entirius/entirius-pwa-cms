import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import en from "@/i18n/locales/en.json";
import pl from "@/i18n/locales/pl.json";

const keys = (node, path = "") =>
  Object.entries(node).flatMap(([key, value]) => (value && typeof value === "object" ? keys(value, `${path}${key}.`) : [`${path}${key}`]));

// Every key written out whole in a `$t("…")` or `t("…")` call of the source, as [key, file].
const SRC = join(__dirname, "../../../src");
const usedKeys = () =>
  readdirSync(SRC, { recursive: true })
    .filter((file) => /\.(vue|js)$/.test(file))
    .flatMap((file) => [...readFileSync(join(SRC, file), "utf8").matchAll(/(?<![\w.])(?:this\.)?\$?t\(\s*(["'`])([\w-]+(?:\.[\w-]+)+)\1\s*[,)]/g)].map(([, , key]) => [key, file]));

// A key missing in pl reads in English there; one missing in en shows its raw name.
describe("locale files", () => {
  it("en and pl hold the same keys", () => {
    const [english, polish] = [new Set(keys(en)), new Set(keys(pl))];
    expect([...english].filter((key) => !polish.has(key))).toEqual([]);
    expect([...polish].filter((key) => !english.has(key))).toEqual([]);
  });

  it("every key the screens name exists", () => {
    const used = usedKeys();
    const english = new Set(keys(en));
    expect(used.length).toBeGreaterThan(1000);
    expect(used.filter(([key]) => !english.has(key)).map(([key, file]) => `${key} (${file})`)).toEqual([]);
  });
});
