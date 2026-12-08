import { t } from "@/i18n";
import { GET_RejectReasons } from "@/api/communicator/api";
import { useLeadsChannelStore } from "@/stores/leadsChannel";

// Sales funnel F18: why a draft was skipped or rejected. The codes the panel knows read in its own words (the API
// labels are English); any other code keeps the API's label.
const KNOWN = ["off_tone", "wrong_facts", "wrong_person", "not_a_fit", "duplicate", "other"];
const cache = new Map(); // per channel: the reasons, or null on a communicator without them

export function loadRejectReasons() {
  const channel = useLeadsChannelStore().activeChannelIdx;
  if (!cache.has(channel)) cache.set(channel, GET_RejectReasons().then(({ data }) => data.results || null, () => null));
  return cache.get(channel);
}

export const rejectReasonLabel = (code, apiLabel = "") => (KNOWN.includes(code) ? t(`leads.reject_reason.${code}`) : apiLabel || code);

// "Not a fit — the note" for a stored `reject_reason` (an older row may hold free text, shown as it is).
export const rejectReasonLine = (code, note = "") => [code && rejectReasonLabel(code), note].filter(Boolean).join(" — ");

export const clearRejectReasons = () => cache.clear();
