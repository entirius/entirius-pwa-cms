import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises, enableAutoUnmount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const draft = {
  id: 5,
  status: "review_required",
  subject: "Audit",
  body_text: "Hello",
  thread: { id: 3, subject_ref: "leads.Company:153", recipient_email: "anna@example-shop-1.test" },
  render_context: { company_name: "Example Shop 1" },
  escalation: null,
};
const ESCALATION = { id: 2, escalated_by_id: 5, escalated_by: "Jan Junior", escalated_to_id: 7, escalated_to: "Anna Mid", note: "Is this tone right?", created_at: "2026-12-08T10:00:00Z" };
const api = vi.hoisted(() => ({
  GET_ReviewList: vi.fn(),
  GET_ReviewMessage: vi.fn(),
  GET_ReviewNext: vi.fn(),
  POST_ReviewAccept: vi.fn(),
  POST_ReviewSkip: vi.fn(),
  POST_ReviewEscalate: vi.fn(),
  GET_EscalationTargets: vi.fn(),
  GET_WaitingMessages: vi.fn(),
  GET_Approvals: vi.fn(),
  GET_Replies: vi.fn(),
  GET_Conversations: vi.fn(),
  GET_Thread: vi.fn(),
  GET_RejectReasons: vi.fn(() => Promise.reject({ httpStatus: 404 })), // F18: an older communicator
}));
vi.mock("@/api/communicator/api", () => api);
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleEnabled: () => false, isModuleAtLeast: () => false }) }));
const spawnNotification = vi.fn();
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification }) }));
const denied = vi.hoisted(() => ({ area: "" }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ me: { user: { id: 5 } }, can: (area) => area !== denied.area }) }));
const route = vi.hoisted(() => ({ current: null }));
const replace = vi.fn();
vi.mock("vue-router", async () => {
  const { reactive } = await import("vue");
  route.current = reactive({ params: { id: "5" }, query: {} });
  return { useRoute: () => route.current, useRouter: () => ({ replace }), onBeforeRouteLeave: () => {}, onBeforeRouteUpdate: () => {} };
});

import { t } from "@/i18n";
import BasicButton from "@/boots/BasicButton/index.vue";
import BasicMenu from "@/boots/BasicMenu/index.vue";
import StatusBadge from "@/boots/StatusBadge/index.vue";
import EscalatedToMe from "@/views/Leads/EscalatedToMe.vue";
import EscalateDialog from "@/views/Leads/EscalateDialog.vue";
import Review from "@/views/Leads/Review.vue";
import ThreadTimeline from "@/views/Leads/ThreadTimeline.vue";
import { escalationLine } from "@/utils/leadsEscalation";
import { threadSubject } from "@/utils/leadsThread";
import { routeForSubjectRef } from "@/utils/subjectRef";
import { leadsFrame } from "./leadsFrame";

enableAutoUnmount(afterEach);

const ok = (data = {}) => Promise.resolve({ data });
const actionButtons = `<button v-for="a in actions || []" :key="a.key" :data-testid="a.testid || a.key" @click="a.onClick && a.onClick()" />`;
const BasicModal = { name: "BasicModal", props: ["open", "title", "actions"], template: `<div v-if="open"><slot />${actionButtons}</div>` };
const BasicTextarea = { name: "BasicTextarea", props: ["modelValue"], emits: ["update:modelValue"], template: "<textarea @input=\"$emit('update:modelValue', $event.target.value)\" />" };
const stubs = {
  ...leadsFrame.stubs,
  BasicButton,
  BasicModal,
  BasicTextarea,
  IntelCard: true,
  EmptyState: { props: ["title"], template: "<div><slot /></div>" },
  RouterLink: { template: "<a><slot /></a>" },
};
const mountDialog = async (props = {}) => {
  const wrapper = mount(EscalateDialog, { props: { open: true, messageId: 5, ...props }, global: { components: leadsFrame.components, stubs } });
  await flushPromises();
  return wrapper;
};
const mountReview = async () => {
  const wrapper = mount(Review, { global: { components: { ...leadsFrame.components, BasicMenu }, stubs } });
  await flushPromises();
  return wrapper;
};
const target = (wrapper) => wrapper.findComponent('[data-testid="escalate-target"]');

beforeEach(() => {
  vi.clearAllMocks();
  setActivePinia(createPinia());
  route.current.params.id = "5";
  route.current.query = {};
  api.GET_EscalationTargets.mockResolvedValue({
    data: { results: [{ id: 5, username: "jan", name: "Jan Junior" }, { id: 7, username: "anna", name: "Anna Mid" }, { id: 9, username: "owner", name: "" }], default_id: 7 },
  });
});

describe("Drafts escalated to me (Inbox, Approvals)", () => {
  const mountLine = async () => {
    const wrapper = mount(EscalatedToMe, { global: { stubs } });
    await flushPromises();
    return wrapper;
  };
  beforeEach(() => api.GET_ReviewList.mockResolvedValue({ data: { count: 2, results: [draft] } }));
  afterEach(() => (denied.area = ""));

  // a 403 raises the global "access denied" toast, whoever catches it
  it("a role without drafts review asks nothing; one with it reads the count", async () => {
    denied.area = "communicator.review";
    expect((await mountLine()).find('[data-testid="escalated-to-me"]').exists()).toBe(false);
    expect(api.GET_EscalationTargets).not.toHaveBeenCalled();
    denied.area = "";
    expect((await mountLine()).find('[data-testid="escalated-to-me"]').exists()).toBe(true);
  });
});

// Sales funnel F4: a doubtful draft goes to a named person with a note.
describe("Escalate dialog", () => {
  it("preselects the channel default and never offers the reviewer", async () => {
    const wrapper = await mountDialog();
    expect(target(wrapper).props("modelValue")).toBe(7);
    expect(target(wrapper).props("options")).toEqual([{ value: 7, label: "Anna Mid" }, { value: 9, label: "owner" }]);
  });

  it("needs a note; sends the target and the note to the draft's channel", async () => {
    api.POST_ReviewEscalate.mockResolvedValue({ data: { ...draft, escalation: ESCALATION } });
    const wrapper = await mountDialog({ channel: "other-eu" });
    await wrapper.get('[data-testid="escalate-submit"]').trigger("click");
    expect(api.POST_ReviewEscalate).not.toHaveBeenCalled();
    expect(wrapper.findAllComponents({ name: "FormField" })[1].props("error")).toBe(t("leads.form.give.note"));
    await wrapper.get("textarea").setValue("  Is this tone right?  ");
    await wrapper.get('[data-testid="escalate-submit"]').trigger("click");
    await flushPromises();
    expect(api.POST_ReviewEscalate).toHaveBeenCalledWith(5, { to_user_id: 7, note: "Is this tone right?" }, "other-eu");
    expect(wrapper.emitted("escalated")[0][0].escalation).toEqual(ESCALATION);
  });

  it("no default: asks for a person first; a refused target stands on its field", async () => {
    api.GET_EscalationTargets.mockResolvedValue({ data: { results: [{ id: 7, name: "Anna Mid" }], default_id: null } });
    api.POST_ReviewEscalate.mockRejectedValue({
      httpStatus: 400,
      error: "VALIDATION_ERROR",
      message: "Invalid input",
      details: [{ field: "to_user_id", description: "user 7 cannot take escalated drafts" }],
    });
    const wrapper = await mountDialog();
    await wrapper.get("textarea").setValue("why");
    await wrapper.get('[data-testid="escalate-submit"]').trigger("click");
    expect(wrapper.findAllComponents({ name: "FormField" })[0].props("error")).toBe(t("leads.escalation.pick_required"));
    target(wrapper).vm.$emit("update:modelValue", 7);
    await wrapper.get('[data-testid="escalate-submit"]').trigger("click");
    await flushPromises();
    expect(wrapper.findAllComponents({ name: "FormField" })[0].props("error")).toContain("cannot take escalated drafts");
    expect(wrapper.emitted("escalated")).toBeUndefined();
  });

  it("a draft somebody handled meanwhile (409) closes the dialog and hands the conflict up", async () => {
    api.POST_ReviewEscalate.mockRejectedValue({ httpStatus: 409, error: "ALREADY_REVIEWED" });
    const wrapper = await mountDialog();
    await wrapper.get("textarea").setValue("why");
    await wrapper.get('[data-testid="escalate-submit"]').trigger("click");
    await flushPromises();
    expect(wrapper.emitted("conflict")).toHaveLength(1);
    expect(wrapper.emitted("update:open")[0]).toEqual([false]);
  });
});

describe("Review — escalation", () => {
  beforeEach(() => {
    api.GET_ReviewMessage.mockResolvedValue(draft);
    api.GET_ReviewList.mockImplementation(({ escalated } = {}) => ok({ results: escalated ? [{ id: 8 }] : [{ id: 5 }, { id: 6 }] }));
    api.GET_Conversations.mockResolvedValue({ data: { results: [{ draft: { id: 8 } }, { draft: { id: 5 } }, { draft: { id: 6 } }] } });
    api.GET_ReviewNext.mockRejectedValue({ httpStatus: 404 });
  });

  it("offers Escalate on a backend that has it, and not on an older one", async () => {
    expect((await mountReview()).find('[data-testid="review-escalate"]').exists()).toBe(true);
    const { escalation, ...old } = draft;
    api.GET_ReviewMessage.mockResolvedValue(old);
    expect((await mountReview()).find('[data-testid="review-escalate"]').exists()).toBe(false);
  });

  it("leaves an escalated draft out of the queue: Draft 1 of 2, not 1 of 3", async () => {
    const wrapper = await mountReview();
    expect(api.GET_ReviewList).toHaveBeenCalledWith({ status: "review_required", escalated: "only", page_size: 100 });
    expect(wrapper.get('[data-testid="review-position"]').text()).toBe('leads.review.queue_position::{"index":1,"count":2}');
  });

  it("after Escalate the next draft opens with one line naming the person", async () => {
    api.POST_ReviewEscalate.mockResolvedValue({ data: { ...draft, escalation: ESCALATION } });
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-escalate"]').trigger("click");
    await flushPromises();
    await wrapper.get("textarea").setValue("Is this tone right?");
    await wrapper.get('[data-testid="escalate-submit"]').trigger("click");
    await flushPromises();
    expect(replace).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 6 } });
    expect(wrapper.get('[data-testid="review-confirmation"]').text()).toBe(t("leads.escalation.done", { name: "Anna Mid" }));
  });

  it("an escalated draft shows who, to whom and the note; `?escalated=me` walks my escalated drafts", async () => {
    route.current.query = { escalated: "me" };
    api.GET_ReviewMessage.mockResolvedValue({ ...draft, escalation: ESCALATION });
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 11 } });
    api.POST_ReviewAccept.mockReturnValue(ok({ id: 5, status: "approved" }));
    api.GET_WaitingMessages.mockResolvedValue([]);
    const wrapper = await mountReview();
    expect(wrapper.get('[data-testid="escalation-line"]').text()).toBe(escalationLine(ESCALATION));
    expect(wrapper.get('[data-testid="escalation-text"]').text()).toBe("Is this tone right?");
    expect(api.GET_ReviewList).toHaveBeenCalledWith({ status: "review_required", escalated: "me", page_size: 100 });
    expect(api.GET_Conversations).not.toHaveBeenCalled();
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    await flushPromises();
    expect(api.GET_ReviewNext).toHaveBeenCalledWith({ escalated: "me" });
    expect(replace).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 11 }, query: { escalated: "me" } });
  });
});

describe("Escalations in the thread", () => {
  const sent = { kind: "message", message_id: 4, at: "2026-12-08T08:00:00Z", direction: "out", status: "sent", subject: "Audit", body_text: "Hello" };
  const escalated = { kind: "escalation", message_id: 5, at: "2026-12-08T10:00:00Z", direction: "", status: "", subject: "", body_text: "", escalated_by: "Jan Junior", escalated_to: "Anna Mid", escalation_note: "Is this tone right?" };

  it("an escalation is a closed line (who → whom) that opens to the note, never a bubble", () => {
    const wrapper = mount(ThreadTimeline, {
      props: { messages: [sent, escalated] },
      global: { components: { StatusBadge, ConfirmDialog: leadsFrame.stubs.ConfirmDialog }, stubs: { StatusBadge: false, ComposeDialog: true } },
    });
    expect(wrapper.findAll(".tl__bubble")).toHaveLength(1);
    expect(wrapper.get('[data-testid="timeline-escalation-line"]').text()).toMatch(/^Escalated by Jan Junior to Anna Mid · /);
    expect(wrapper.get('[data-testid="timeline-escalation"]').text()).toContain("Is this tone right?");
  });

  it("the thread subject skips any entry that is not a mail", () => {
    expect(threadSubject([escalated, { ...sent, subject: "First" }])).toBe("First");
    expect(threadSubject([{ subject: "Old backend", direction: "out" }])).toBe("Old backend");
  });

  it("the bell opens a draft escalated to me in Review on my escalated drafts", () => {
    expect(routeForSubjectRef("communicator.Message:41")).toEqual({ name: "LeadsReview", params: { id: 41 }, query: { escalated: "me" } });
  });
});
