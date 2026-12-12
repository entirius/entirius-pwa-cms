import { describe, it, expect } from "vitest";
import en from "@/i18n/locales/en.json";
import pl from "@/i18n/locales/pl.json";

const keys = (node, path = "") =>
  Object.entries(node).flatMap(([key, value]) => (value && typeof value === "object" ? keys(value, `${path}${key}.`) : [`${path}${key}`]));

// A key missing in pl reads in English there; one missing in en shows its raw name.
describe("locale files", () => {
  it("en and pl hold the same keys", () => {
    const [english, polish] = [new Set(keys(en)), new Set(keys(pl))];
    expect([...english].filter((key) => !polish.has(key))).toEqual([]);
    expect([...polish].filter((key) => !english.has(key))).toEqual([]);
  });
});
