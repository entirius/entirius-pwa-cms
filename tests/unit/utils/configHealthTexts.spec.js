// The configuration-health rows of django-agreements (storefront URL), django-checkout (discount codes that clash in a
// channel and currency, PayPal methods without a webhook ID) and django-pim 3.12 (product features that are missing or
// of another type) read in the UI language, never as the backend's English title; the passing grid names each check.
import { SUITE_CHANNEL } from "../../fixtures/dataset";
import { describe, it, expect, afterEach } from "vitest";
import { setLang } from "@/i18n";
import { checkName, checkText } from "@/utils/configHealth";

const ROWS = [
  { code: "agreements.storefront_url", state: "unconfigured", scope: "", title: "Storefront URL not set" },
  {
    code: "checkout.discount_codes",
    state: "unconfigured",
    scope: SUITE_CHANNEL,
    title: "Discount codes shared by rules of one channel and currency",
  },
  {
    code: "django_checkout.W002",
    state: "unconfigured",
    scope: "",
    title: `PayPal payment methods without 'webhook_id' in additional_data: [${SUITE_CHANNEL}] paypal.`,
  },
  { code: "pim.system_features", state: "unconfigured", scope: "canonical_url, noindex", title: "System features are missing" },
  {
    code: "pim.system_feature_types",
    state: "unconfigured",
    scope: "og_image (VARCHAR255_T9N, expected VARCHAR255)",
    title: "System features have another type than the product form expects",
  },
];

describe("configuration health — agreements, checkout and pim checks", () => {
  afterEach(() => setLang("EN"));

  describe.each(["EN", "PL"])("%s", (lang) => {
    it.each(ROWS)("$code has its own text and name", (row) => {
      setLang(lang);
      const text = checkText(row);
      expect(text).not.toBe(row.title);
      expect(text).not.toMatch(/[{}]/);
      expect(checkName(row.code)).not.toBe(row.code);
    });

    it.each(ROWS.filter((row) => row.scope))("$code names what it is about", (row) => {
      setLang(lang);
      expect(checkText(row)).toContain(row.scope);
    });
  });

  it.each(ROWS)("$code is translated, not the English text again", (row) => {
    const en = checkText(row);
    setLang("PL");
    expect(checkText(row)).not.toBe(en);
  });
});
