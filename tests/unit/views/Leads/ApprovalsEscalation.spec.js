import { SUITE_CHANNEL } from "../../../fixtures/dataset";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const api = vi.hoisted(() => ({
  GET_Approvals: vi.fn(),
  POST_ApprovalsBulk: vi.fn(),
  GET_ApprovalsLog: vi.fn(),
  GET_EscalationTargets: vi.fn(),
  GET_ReviewList: vi.fn(),
  POST_ReviewEscalate: vi.fn(),
  GET_RejectReasons: vi.fn(() => Promise.reject({ httpStatus: 404 })), // F18: an older communicator
}));
vi.mock("@/api/communicator/api", () => api);
vi.mock("@/api/pim/api", () => ({ GET_Channels: vi.fn(() => Promise.resolve({ data: { results: [] } })) }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));
const push = vi.hoisted(() => vi.fn());
vi.mock("vue-router", async (original) => ({ ...(await original()), useRouter: () => ({ push }) }));

import { t } from "@/i18n";
import Approvals from "@/views/Leads/Approvals.vue";
import { resetEscalationProbe } from "@/utils/leadsEscalation";
import { setControl } from "./leadsFrame";
import { byTestid, mountOutbound } from "./outboundFrame";

const ESCALATION = { id: 2, escalated_by: "Jan Junior", escalated_to: "Anna Mid", note: "Tone?", created_at: "2026-12-08T10:00:00Z" };
const row = (id, extra = {}) => ({
  id,
  channel: SUITE_CHANNEL,
  subject_ref: "leads.Company:1",
  subject_label: "Acme Ltd",
  recipient_email: `r${id}@acme.test`,
  subject: `Offer ${id}`,
  body_preview: "Hello",
  age_hours: 5,
  blocker: null,
  escalation: null,
  ...extra,
});
const page = (results) => ({ data: { count: results.length, results, counts: { total: results.length, by_channel: { [SUITE_CHANNEL]: results.length }, by_mailbox: {} } } });
const mountApprovals = async () => {
  const wrapper = mountOutbound(Approvals, { area: "communicator.review" });
  await flushPromises();
  return wrapper;
};

// Sales funnel F4 in Approvals: the Escalated filter, the badge of an escalated row, a refusal in words.
describe("Approvals — escalation", () => {
  beforeEach(() => {
    process.env.VUE_APP_CHANNEL = SUITE_CHANNEL;
    setActivePinia(createPinia());
    vi.clearAllMocks();
    resetEscalationProbe();
    api.GET_EscalationTargets.mockResolvedValue({ data: { results: [], default_id: null } });
    api.GET_ReviewList.mockResolvedValue({ data: { count: 0, results: [] } });
    api.GET_Approvals.mockResolvedValue(page([row(1), row(2, { escalation: ESCALATION })]));
  });

  it("filters to the drafts escalated to me and opens them in Review on that list", async () => {
    const wrapper = await mountApprovals();
    setControl(wrapper, "approvals-escalated", "me");
    await flushPromises();
    expect(api.GET_Approvals).toHaveBeenLastCalledWith(expect.objectContaining({ escalated: "me" }));
    await wrapper.findAll('[data-testid="approval-open"]')[1].trigger("click");
    expect(push).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 2 }, query: { from: "approvals", escalated: "me" } });
  });

  it("badges an escalated row with the person it waits for", async () => {
    const wrapper = await mountApprovals();
    const badges = wrapper.findAll('[data-testid="approval-escalated"]');
    expect(badges).toHaveLength(1);
    expect(badges[0].text()).toContain("leads.escalation.badge");
  });

  it("a bulk refusal of an escalated draft says why in words", async () => {
    api.POST_ApprovalsBulk.mockResolvedValue({ data: { done: [1], failed: { 2: "escalated" } } });
    const wrapper = await mountApprovals();
    wrapper.findComponent('[data-testid="approvals-table"]').vm.$emit("select", [{ id: 1 }, { id: 2 }]);
    await flushPromises();
    wrapper.findComponent('[data-testid="approvals-bulk"]').vm.$emit("action", "approve");
    await flushPromises();
    await byTestid(wrapper, "approvals-approve-confirm").trigger("click");
    await flushPromises();
    expect(byTestid(wrapper, "approval-refused").text()).toBe(t("leads.escalation.refused_bulk"));
  });

  it("a backend without escalation has no Escalated filter", async () => {
    api.GET_EscalationTargets.mockRejectedValue({ httpStatus: 404 });
    const wrapper = await mountApprovals();
    expect(byTestid(wrapper, "approvals-escalated").exists()).toBe(false);
  });
});
