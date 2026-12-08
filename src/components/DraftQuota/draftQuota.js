import { t } from "@/i18n";
import { GET_DraftQuota } from "@/api/communicator/api";
import { GET_DraftsWaiting } from "@/api/leads/api";
import { AREAS } from "@/configs/areas";

// Sales funnel F10: drafting is paced as a percentage of the sending cap; what is left of an "ai" batch waits its day.
// `quota` = { cap, open_day, percent, quota, used, remaining } | null (no policy).

// Where the numbers come from: the CRM answers the quota with the companies waiting (`leads.companies`), communicator
// the quota alone (`communicator.review`); null = neither is readable. A backend without the endpoint answers 404.
export async function loadDraftQuota({ munin, access }) {
  if (munin.isModuleEnabled("leads") && access.can(AREAS.LEADS_COMPANIES)) return (await GET_DraftsWaiting()).data;
  if (munin.isModuleEnabled("communicator") && access.can(AREAS.COMMUNICATOR_REVIEW)) return { waiting: null, quota: (await GET_DraftQuota()).data };
  return null;
}

// "Drafts today: 12 / 25 (125 % of the sending cap 20)"; a closed day says so instead.
export function quotaText(quota) {
  if (!quota) return "";
  if (!quota.open_day) return t("leads.quota.closed");
  return t("leads.quota.today", { used: quota.used, quota: quota.quota, percent: quota.percent, cap: quota.cap });
}

export const waitingText = (waiting) => t("leads.quota.waiting", { n: waiting });
