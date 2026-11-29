// Gift rules (django-checkout 10.2.0): a gift is offered only through codes. The form never offers "automatic" for a
// gift modifier, shows a stored automatic gift rule's switch (on) so it can be turned off, turns it off with a note when
// the modifier becomes a gift, shows the server's refusal on the switch and `not_offerable_reason` as a warning.
import { SUITE_CHANNEL } from "../../../fixtures/dataset";
import { describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia } from "pinia";
import { isGiftModifier, notOfferableKey } from "@/views/Promo/promo-gift";

const api = vi.hoisted(() => ({
  GET_DiscountMeta: vi.fn(),
  GET_ShippingMethods: vi.fn(),
  GET_Currencies: vi.fn(),
  GET_DiscountRule: vi.fn(),
  GET_DiscountCodes: vi.fn(),
  GET_ProductFilters: vi.fn(),
  GET_CustomerFilters: vi.fn(),
  GET_ThresholdFilters: vi.fn(),
  PATCH_DiscountRule: vi.fn(),
}));
vi.mock("@/api/promo/api", () => api);
vi.mock("@/stores/checkoutChannel", () => ({
  useCheckoutChannelStore: () => ({ channels: [], activeChannelIdx: SUITE_CHANNEL, fetchChannels: vi.fn() }),
}));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));

import PromoEdit from "@/views/Promo/PromoEdit.vue";

const empty = { data: { results: [], count: 0, modifiers: [], targets: [] } };
const FormField = { name: "FormField", props: ["label", "hint", "hintLevel", "required", "error"], template: "<div><slot /></div>" };

const BasicSwitch = { name: "BasicSwitch", props: ["modelValue", "label", "hint", "hintLevel", "disabled"], template: "<div />" };

async function openRule(data) {
  vi.clearAllMocks();
  for (const fn of Object.values(api)) fn.mockResolvedValue(empty);
  api.GET_DiscountRule.mockResolvedValue({ data: { id: 7, name: "Gift", is_active: true, channels: [SUITE_CHANNEL], ...data } });
  const wrapper = mount(PromoEdit, {
    shallow: true,
    global: {
      plugins: [createPinia()],
      components: { FormField, BasicSwitch },
      renderStubDefaultSlot: true,
      mocks: { $route: { params: { id: "7" }, query: {} } },
    },
  });
  await flushPromises();
  return wrapper;
}

const automaticSwitch = (w) => w.findAllComponents({ name: "BasicSwitch" }).find((s) => s.props("label") === "promo.field_automatic");

describe("promo-gift helpers", () => {
  it("knows the gift modifiers and the two reasons", () => {
    expect(isGiftModifier("gratis_stepped")).toBe(true);
    expect(isGiftModifier("gratis_by_sku_in_cart")).toBe(true);
    expect(isGiftModifier("percent")).toBe(false);
    expect(notOfferableKey("gift_without_code")).toBe("promo.not_offerable.gift_without_code");
    expect(notOfferableKey("automatic_gift")).toBe("promo.not_offerable.automatic_gift");
    expect(notOfferableKey(null)).toBeNull();
    expect(notOfferableKey("something_new")).toBeNull();
  });
});

describe("PromoEdit gift rules", () => {
  it("disables the automatic switch of a gift rule that is not automatic", async () => {
    const w = await openRule({ modifier: "gratis_stepped", automatic_applications: false });
    expect(automaticSwitch(w).props("disabled")).toBe(true);
  });

  it("keeps the switch of a stored automatic gift rule usable, so it can be turned off", async () => {
    const w = await openRule({ modifier: "gratis_stepped", automatic_applications: true, not_offerable_reason: "automatic_gift" });
    expect(automaticSwitch(w).props("disabled")).toBe(false);
    expect(automaticSwitch(w).props("modelValue")).toBe(true);
  });

  it("leaves the switch alone for other modifiers", async () => {
    const w = await openRule({ modifier: "percent", automatic_applications: false });
    expect(automaticSwitch(w).props("disabled")).toBe(false);
  });

  it("turns automatic off, with a note, when the modifier becomes a gift", async () => {
    const w = await openRule({ modifier: "percent", automatic_applications: true });
    w.vm.onModifierSelect("gratis_by_sku_in_cart");
    await flushPromises();
    expect(w.vm.form.automatic_applications).toBe(false);
    expect(automaticSwitch(w).props("hint")).toBe("promo.hint_automatic_gift_turned_off");
  });

  it("shows the warning only when the backend gives a reason", async () => {
    const w = await openRule({ modifier: "gratis_stepped", not_offerable_reason: "gift_without_code" });
    expect(w.find("[data-test='promo-not-offerable']").text()).toContain("promo.not_offerable.gift_without_code");
    const ok = await openRule({ modifier: "percent", not_offerable_reason: null });
    expect(ok.find("[data-test='promo-not-offerable']").exists()).toBe(false);
  });

  it("shows the 400 on automatic_applications at the switch", async () => {
    const w = await openRule({ modifier: "percent", automatic_applications: false });
    w.vm.formErrors.handleApiError({
      response: { status: 400, data: { error: "VALIDATION_ERROR", details: [{ field: "automatic_applications", description: "no" }] } },
    });
    expect(w.vm.formErrors.getFieldError("automatic_applications").msg).toBe("no");
  });
});
