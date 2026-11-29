// Gift rules (django-checkout 10.2.0): a gift is offered only through codes, so the admin API refuses a gift rule
// (`gratis_stepped`, `gratis_by_sku_in_cart`) with `automatic_applications: true`, and reports a rule shoppers cannot
// get as `not_offerable_reason` (`gift_without_code`, `automatic_gift`; null when offerable).
const GIFT_MODIFIERS = ["gratis_stepped", "gratis_by_sku_in_cart"];
const REASON_KEYS = {
  gift_without_code: "promo.not_offerable.gift_without_code",
  automatic_gift: "promo.not_offerable.automatic_gift",
};

export const isGiftModifier = (modifier) => GIFT_MODIFIERS.includes(modifier);

// i18n key of the "not offered to shoppers" sentence; null for no reason or a reason this CMS does not know.
export const notOfferableKey = (reason) => REASON_KEYS[reason] || null;
