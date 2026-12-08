import { t } from "@/i18n";
import { GET_EscalationTargets } from "@/api/communicator/api";
import { useLeadsChannelStore } from "@/stores/leadsChannel";
import { formatTime } from "@/utils/leadsTime";

// Sales funnel F4: a reviewer hands a doubtful draft to another person with a note; it leaves every review queue but
// that person's (`escalated=me`). The `escalated` filter of `review/`, `review/next/` and `approvals/`:
export const ESCALATED_FILTERS = ["me", "only"]; // "Escalated to me" · "All escalated"; none (the default) = the queue

// A backend without escalation ignores the `escalated` parameter (it would answer the whole queue), so a screen asks
// once per channel whether `review/escalation-targets/` exists. Only an answer is remembered; a failed call asks again.
const known = new Map();

export async function escalationOn(channel = useLeadsChannelStore().activeChannelIdx) {
  if (known.has(channel)) return known.get(channel);
  try {
    await GET_EscalationTargets("", channel);
    known.set(channel, true);
  } catch (err) {
    const status = err?.httpStatus ?? err?.response?.status;
    if (status !== 404) return false;
    known.set(channel, false);
  }
  return known.get(channel);
}

// For specs: forget what the probes learnt.
export const resetEscalationProbe = () => known.clear();

export const escalatedFilterLabel = (value) => t(`leads.escalation.filter_${value}`);

const personName = (user) => user.name || user.username;
export const targetOptions = (users) => users.map((user) => ({ value: user.id, label: personName(user) }));

// "Escalated by Jan to Anna · 8 Dec, 10:00": the one line a draft, an Approvals row and the timeline say it with.
export const escalationLine = ({ escalated_by: by, escalated_to: to, created_at: at }) =>
  t("leads.escalation.line", { by: by || t("leads.escalation.someone"), to: to || t("leads.escalation.someone"), date: formatTime(at) });
