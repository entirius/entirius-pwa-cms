import { t } from "@/i18n";
import { GET_Fields } from "@/api/leads/api";
import { useLeadsChannelStore } from "@/stores/leadsChannel";

// Sales funnel F1: the contact mode of a company says who works it — `phone` (a person calls), `ai` (the automation:
// audit, draft for review, follow-ups) or `personal` (a person writes). Automation acts only on `ai` companies.
// A backend without the mode answers companies without the field: every screen asks `hasContactMode` first.
export const CONTACT_MODES = ["phone", "ai", "personal"];
export const DEFAULT_CONTACT_MODE = "personal";

const TONES = { phone: "info", ai: "accent", personal: "neutral" };

export const hasContactMode = (company) => Boolean(company) && "contact_mode" in company;

// A screen without a company at hand (Add company, Import, the list before its rows) asks the facts once per channel:
// a backend with modes lists `contact_mode` among them. Only an answer is remembered; a failed call asks again.
const known = new Map();

export async function contactModeOn(channel = useLeadsChannelStore().activeChannelIdx) {
  if (known.has(channel)) return known.get(channel);
  try {
    const { data } = await GET_Fields();
    known.set(channel, (data.results || []).some((fact) => fact.name === "contact_mode"));
  } catch {
    return false;
  }
  return known.get(channel);
}

// For specs: forget what the probes learnt.
export const resetContactModeProbe = () => known.clear();
export const contactModeLabel = (mode) => (CONTACT_MODES.includes(mode) ? t(`leads.contact_mode.${mode}`) : mode || "");
export const contactModeTone = (mode) => TONES[mode] || "neutral";

// The options of every mode picker (card, list filter, bulk change, Add company, Import), one line each on what it means.
export const contactModeOptions = ({ describe = false } = {}) =>
  CONTACT_MODES.map((value) => ({
    value,
    label: contactModeLabel(value),
    ...(describe && { description: t(`leads.contact_mode.${value}_hint`) }),
  }));

// What a change does, said before it is made: to `ai` the automation takes over; away from `ai` it stops; between
// the two person modes only the label changes. `from` unknown (a bulk change over mixed rows) names both sides.
export function contactModeEffect(to, from = null) {
  if (to === "ai") return t("leads.contact_mode.effect_to_ai");
  if (from === "ai") return t("leads.contact_mode.effect_from_ai");
  if (from === null) return t("leads.contact_mode.effect_bulk_away");
  return t("leads.contact_mode.effect_person");
}
