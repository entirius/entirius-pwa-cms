import { t } from "@/i18n";

// Sales funnel F6: the A/B arms of a "Draft from template" rule — `[{ template_key, weight }]`, 1–5 arms, weight
// 1–1000, keys unique. A backend before arms answers rules without `arms`: the rule edits its one `template_key`.
export const MAX_ARMS = 5;

export const hasArms = (rule) => Boolean(rule) && Array.isArray(rule.arms);

// The arms of a stored rule; a rule without them (or saved before them) is one arm of its template.
export const armsOf = (rule) => (hasArms(rule) && rule.arms.length ? rule.arms.map((arm) => ({ ...arm })) : [{ template_key: rule?.template_key || "", weight: 1 }]);

// An arm's share of the draws in whole percent.
export function armShare(arm, arms) {
  const total = arms.reduce((sum, one) => sum + (Number(one.weight) || 0), 0);
  return total ? Math.round(((Number(arm.weight) || 0) * 100) / total) : 0;
}

// The list's "Do" text of an A/B rule: `Draft from template "a" / "b" (A/B)`.
export const armsText = (arms) => `${arms.map((arm) => `"${arm.template_key}"`).join(" / ")} (${t("leads.rules.arms.ab")})`;

// Two arms on one template are refused by the API; the dialog says it on the field before the request.
export function armsProblem(arms) {
  const keys = arms.map((arm) => arm.template_key).filter(Boolean);
  if (keys.length < arms.length) return t("leads.rules.arms.pick_each");
  return new Set(keys).size < keys.length ? t("leads.rules.arms.unique") : "";
}
