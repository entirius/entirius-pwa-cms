import { clearRejectReasons } from "@/utils/rejectReasons";
import RejectReasonDialog from "@/views/Leads/RejectReasonDialog.vue";
import { SUITE_CHANNEL } from "../../../fixtures/dataset";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises, enableAutoUnmount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createApiClient } from "@/api/createClient";
import { useConfigHealthStore } from "@/stores/configHealth";
import { useLeadsReviewStore } from "@/stores/leadsReview";
import { applyPolicy, channelTimeZone } from "@/utils/leadsTime";

const draft = { id: 5, status: "review_required", subject: "Audit", body_text: "Hello", thread: { subject_ref: "leads.Company:153", recipient_email: "anna@example-shop-1.test" }, render_context: { company_name: "Example Shop 1", hooks: [] } };
const api = vi.hoisted(() => ({
  GET_ReviewList: vi.fn(),
  GET_ReviewMessage: vi.fn(),
  GET_ReviewNext: vi.fn(),
  POST_ReviewAccept: vi.fn(),
  POST_ReviewSkip: vi.fn(),
  POST_ReviewSkipCompany: vi.fn(),
  POST_ReviewRewrite: vi.fn(),
  POST_ReviewEdit: vi.fn(),
  GET_WaitingMessages: vi.fn(),
  GET_Approvals: vi.fn(),
  GET_Replies: vi.fn(),
  GET_Conversations: vi.fn(),
  GET_Thread: vi.fn(),
  GET_RejectReasons: vi.fn(() => Promise.reject({ httpStatus: 404 })), // F18: an older communicator
}));
vi.mock("@/api/communicator/api", () => api);
const munin = vi.hoisted(() => ({ isModuleEnabled: () => true, isModuleAtLeast: () => false }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => munin }));
const spawnNotification = vi.fn();
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification }) }));
const route = vi.hoisted(() => ({ current: null }));
const replace = vi.fn();
const guards = vi.hoisted(() => ({ leave: null }));
vi.mock("vue-router", async () => {
  const { reactive } = await import("vue");
  route.current = reactive({ params: { id: "5" } });
  return {
    useRoute: () => route.current,
    useRouter: () => ({ replace }),
    onBeforeRouteLeave: (guard) => (guards.leave = guard),
    onBeforeRouteUpdate: () => {},
  };
});

import Review from "@/views/Leads/Review.vue";
import BasicButton from "@/boots/BasicButton/index.vue";
import BasicInput from "@/boots/BasicInput/index.vue";
import BasicMenu from "@/boots/BasicMenu/index.vue";
import RealBasicModal from "@/boots/BasicModal/index.vue";
import BasicTextarea from "@/boots/BasicTextarea/index.vue";
import { leadsFrame } from "./leadsFrame";

enableAutoUnmount(afterEach);
import ReviewActions from "@/views/Leads/ReviewActions.vue";

const ok = (data = {}) => Promise.resolve({ data });
// A request through the real token-refresh client, answered by the service's 409 body with the given code.
const conflictClient = (error, message) => {
  const client = createApiClient("http://service.test", { tokenRefresh: true });
  client.defaults.adapter = (config) =>
    Promise.reject(
      Object.assign(new Error("409"), {
        config,
        response: { status: 409, config, data: { error, message, debug_id: "a08a83ef", details: [] } },
      })
    );
  return client;
};
// The rewrite dialog renders its body and actions in place while open (no Teleport); buttons and fields are real.
const BasicModal = { name: "BasicModal", props: ["open", "title", "actions"], template: '<div v-if="open"><slot /><ActionBar :actions="actions" /></div>' };
const mountReview = async () => {
  const wrapper = mount(Review, {
    global: {
      components: { ...leadsFrame.components, BasicMenu },
      stubs: {
        ...leadsFrame.stubs,
        BasicButton,
        BasicInput,
        BasicTextarea,
        BasicModal,
        IntelCard: true,
        EmptyState: { props: ["title"], template: "<div><slot /></div>" },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  });
  await flushPromises();
  return wrapper;
};

describe("Leads Review", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRejectReasons();
    munin.isModuleAtLeast = () => false;
    setActivePinia(createPinia());
    api.GET_ReviewMessage.mockResolvedValue(draft);
    api.GET_ReviewList.mockResolvedValue({ data: { results: [{ id: 5 }] } });
    api.GET_Conversations.mockResolvedValue({ data: { results: [] } });
    api.GET_ReviewNext.mockRejectedValue({ response: { status: 404 } });
    api.GET_WaitingMessages.mockResolvedValue([]);
  });
  afterEach(() => vi.useRealTimers());

  // FIX-17 item 5: the confirmation stays readable (>= 4 s), it is not gone before the eye reaches it.
  // FIX-17b item 13: the slot is the waiting list's `next_slot`, the one the Inbox reads, not `scheduled_at`.
  // T2/T4 (walk 4): no full-screen panel — the next draft opens at once, the line stands above it (or above the empty
  // state when the queue is empty) for 4 s, in a status region.
  it("after Send the next draft opens at once with one line above it for 4 s", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-21T06:00:00Z"));
    channelTimeZone.value = "UTC";
    api.POST_ReviewAccept.mockReturnValue(ok({ id: 5, status: "approved", scheduled_at: "2026-09-21T07:00:00Z" }));
    api.GET_WaitingMessages.mockResolvedValue([{ id: 5, next_slot: "2026-09-21T08:07:00Z" }]);
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    await flushPromises();
    expect(api.POST_ReviewAccept).toHaveBeenCalledWith(5);
    expect(api.GET_ReviewNext).toHaveBeenCalled();
    const line = wrapper.get('[data-testid="review-confirmation"]');
    expect(line.attributes("role")).toBe("status");
    expect(line.text()).toBe("Accepted — goes out at 08:07");
    expect(wrapper.find('[data-testid="review-empty"]').exists()).toBe(true);
    expect(replace).not.toHaveBeenCalled();
    vi.advanceTimersByTime(4000);
    await flushPromises();
    expect(wrapper.get('[data-testid="review-confirmation"]').text()).toBe("");
  });

  it("after Send in an open window the line says the mail goes out within minutes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-21T06:00:00Z"));
    api.POST_ReviewAccept.mockReturnValue(ok({ id: 5, status: "approved" }));
    api.GET_WaitingMessages.mockResolvedValue([{ id: 5, next_slot: "2026-09-21T06:00:00Z" }]);
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 6 } });
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="review-confirmation"]').text()).toBe("Accepted — goes out within minutes");
    expect(replace).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 6 } });
    expect(spawnNotification).not.toHaveBeenCalled();
  });

  // FIX-17c item 1: a closed window says so with its hours and the real next slot, in one sentence.
  it("after Send a held mail names the window and the next slot", async () => {
    vi.setSystemTime(new Date("2026-09-16T20:00:00Z"));
    applyPolicy({ timezone: "UTC", sent_today: 0, daily_cap: 10, windows: [{ start_time: "08:00:00", end_time: "17:00:00" }] });
    api.POST_ReviewAccept.mockReturnValue(ok({ id: 5, status: "approved" }));
    api.GET_WaitingMessages.mockResolvedValue([{ id: 5, next_slot: "2026-09-17T08:00:00Z" }]);
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="review-confirmation"]').text()).toBe(
      "Accepted — waiting for the send window (08:00–17:00), next slot 17.09 08:00"
    );
    applyPolicy(null);
  });

  // FIX-17c item 2: a schedule the screen could not fetch is not stated as a fact.
  it.each([
    ["the waiting list fails", () => api.GET_WaitingMessages.mockRejectedValue(new Error("500"))],
    ["the mail is not in the waiting list", () => api.GET_WaitingMessages.mockResolvedValue([{ id: 99, next_slot: "" }])],
  ])("after Send, when %s, the confirmation says the schedule is unknown", async (_, arrange) => {
    arrange();
    api.POST_ReviewAccept.mockReturnValue(ok({ id: 5, status: "approved" }));
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="review-confirmation"]').text()).toBe("Accepted — could not check when it goes out");
  });

  // Acceptance CM18: a draft opened from Approvals keeps Approvals as its way back, also on the next draft.
  it("from Approvals: Approvals in the crumbs and as the way back", async () => {
    route.current.query = { from: "approvals" };
    api.POST_ReviewSkip.mockReturnValue(ok());
    api.GET_ReviewNext.mockResolvedValueOnce({ data: { id: 6 } }).mockRejectedValueOnce({ httpStatus: 404 });
    const wrapper = await mountReview();
    const crumbs = wrapper.findComponent({ name: "PageHeader" }).props("crumbs");
    expect(crumbs.map((crumb) => crumb.to?.name)).toEqual(["LeadsToday", "LeadsApprovals", undefined]);
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    expect(replace).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 6 }, query: { from: "approvals" } });
    // the router opens draft 6
    api.GET_ReviewMessage.mockResolvedValue({ ...draft, id: 6 });
    route.current.params.id = "6";
    await flushPromises();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    // the queue is empty: the confirmation stands above the empty state, whose way on is Approvals
    await wrapper.get('[data-testid="review-empty-inbox"]').trigger("click");
    expect(replace).toHaveBeenLastCalledWith({ name: "LeadsApprovals" });
    delete route.current.query;
    route.current.params.id = "5";
    api.GET_ReviewMessage.mockResolvedValue(draft);
  });

  it("Skip is named for what it does, says the mail will not be sent and moves to the next draft", async () => {
    vi.useFakeTimers();
    api.POST_ReviewSkip.mockReturnValue(ok());
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 6 } });
    const wrapper = await mountReview();
    expect(wrapper.get('[data-testid="review-skip"]').text()).toBe("leads.review.skip");
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="review-confirmation"]').text()).toBe("Skipped — this mail will not be sent");
    expect(replace).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 6 } });
    // U1: the skip reaches the service once its Undo time is over
    expect(api.POST_ReviewSkip).not.toHaveBeenCalled();
    vi.advanceTimersByTime(4000);
    await flushPromises();
    expect(api.POST_ReviewSkip).toHaveBeenCalledWith(5, undefined);
    expect(spawnNotification).not.toHaveBeenCalled();
  });

  // F18: with reasons from the communicator Skip asks why first; the reason rides the delayed skip
  it("Skip asks the reason first and sends it with the skip", async () => {
    api.GET_RejectReasons.mockResolvedValueOnce({ data: { results: [{ code: "not_a_fit", label: "Not a fit", requires_note: false }] } });
    vi.useFakeTimers();
    api.POST_ReviewSkip.mockReturnValue(ok());
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    const dialog = wrapper.findComponent(RejectReasonDialog);
    expect(dialog.props("open")).toBe(true);
    expect(api.POST_ReviewSkip).not.toHaveBeenCalled();
    dialog.vm.$emit("confirm", { reason: "not_a_fit", note: "" });
    await flushPromises();
    vi.advanceTimersByTime(4000);
    await flushPromises();
    expect(api.POST_ReviewSkip).toHaveBeenCalledWith(5, { reason: "not_a_fit", note: "" });
  });

  it("rewrite with a note calls rewrite/ and opens the new version", async () => {
    api.POST_ReviewRewrite.mockReturnValue(ok({ id: 9 }));
    const wrapper = await mountReview();
    wrapper.findComponent(ReviewActions).vm.$emit("rewrite");
    await flushPromises();
    await wrapper.get('[data-testid="rewrite-notes"] textarea').setValue("shorter");
    await wrapper.get('[data-testid="rewrite-submit"]').trigger("click");
    await flushPromises();
    expect(api.POST_ReviewRewrite).toHaveBeenCalledWith(5, { notes: "shorter" });
    expect(replace).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 9 } });
  });

  it("a new version beyond the first review page is shown from the action's answer, not looked up", async () => {
    api.POST_ReviewRewrite.mockReturnValue(ok({ ...draft, id: 9, subject: "Rewritten", status: "review_required" }));
    const wrapper = await mountReview();
    wrapper.findComponent(ReviewActions).vm.$emit("rewrite");
    await flushPromises();
    await wrapper.get('[data-testid="rewrite-notes"] textarea').setValue("shorter");
    await wrapper.get('[data-testid="rewrite-submit"]').trigger("click");
    route.current.params.id = "9";
    await flushPromises();
    expect(api.GET_ReviewMessage).toHaveBeenCalledTimes(1);
    expect(api.GET_ReviewNext).not.toHaveBeenCalled();
    expect(wrapper.get('[data-testid="review-subject"]').text()).toBe("Rewritten");
    route.current.params.id = "5";
  });

  // Plan 56b: the dialog stays mounted (its leave transition runs) and focus goes back to the more button.
  // Plan 61c: the real BasicMenu and BasicModal, in the order a user meets them — the pick hands focus back to the menu
  // trigger, the dialog's focus trap takes it as its opener and restores it on close.
  it("the rewrite dialog closes through v-model:open and hands focus back to the more button", async () => {
    const wrapper = mount(Review, {
      attachTo: document.body,
      global: {
        components: { ...leadsFrame.components, BasicMenu, BasicModal: RealBasicModal },
        stubs: { ...leadsFrame.stubs, BasicButton, BasicInput, BasicTextarea, IntelCard: true, RouterLink: true },
      },
    });
    await flushPromises();
    await wrapper.get('[data-testid="review-more"]').trigger("click");
    await flushPromises();
    const item = document.querySelector('[data-testid="review-rewrite"]');
    item.focus();
    item.click();
    await flushPromises();
    const modal = wrapper.findComponent(RealBasicModal);
    expect(modal.props("open")).toBe(true);
    expect(document.querySelector('[data-testid="rewrite-modal"]').contains(document.activeElement)).toBe(true);
    document.querySelector('[data-testid="rewrite-cancel"]').click();
    await flushPromises();
    expect(wrapper.findComponent(RealBasicModal).exists()).toBe(true);
    expect(wrapper.findComponent(RealBasicModal).props("open")).toBe(false);
    expect(document.activeElement.getAttribute("data-testid")).toBe("review-more");
    wrapper.unmount();
  });

  it("a failed rewrite shows its reason with Retry and Back, never another draft", async () => {
    api.POST_ReviewRewrite.mockReturnValue(ok({ ...draft, id: 9, status: "failed", failure_code: "upstream", failure_detail: "ToolboxError: 503" }));
    const wrapper = await mountReview();
    wrapper.findComponent(ReviewActions).vm.$emit("rewrite");
    await flushPromises();
    await wrapper.get('[data-testid="rewrite-notes"] textarea').setValue("shorter");
    await wrapper.get('[data-testid="rewrite-submit"]').trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="review-failed"]').text()).toContain("ToolboxError: 503");
    expect(replace).not.toHaveBeenCalled();
    expect(api.GET_ReviewNext).not.toHaveBeenCalled();
    await wrapper.get('[data-testid="failed-retry"]').trigger("click");
    expect(wrapper.find('[data-testid="rewrite-notes"]').exists()).toBe(true);
    await wrapper.get('[data-testid="rewrite-cancel"]').trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="review-subject"]').text()).toBe("Audit");
  });

  it("edit saves subject and body through edit/", async () => {
    api.POST_ReviewEdit.mockReturnValue(ok({ id: 10 }));
    const wrapper = await mountReview();
    wrapper.findComponent(ReviewActions).vm.$emit("edit");
    await flushPromises();
    await wrapper.get('[data-testid="edit-subject"] input').setValue("New subject");
    await wrapper.get('[data-testid="edit-save"]').trigger("click");
    await flushPromises();
    expect(api.POST_ReviewEdit).toHaveBeenCalledWith(5, { subject: "New subject", body_text: "Hello" });
  });

  it("skip company calls skip-company/", async () => {
    api.POST_ReviewSkipCompany.mockReturnValue(ok());
    const wrapper = await mountReview();
    wrapper.findComponent(ReviewActions).vm.$emit("skip-company");
    await flushPromises();
    expect(api.POST_ReviewSkipCompany).toHaveBeenCalledWith(5, undefined);
  });

  it("more menu holds rewrite, edit and skip company; rewrite is disabled without a toolbox", async () => {
    useConfigHealthStore().checks = [{ code: "toolbox.status", state: "unconfigured", severity: "medium", scope: "" }];
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-more"]').trigger("click");
    expect(wrapper.get('[data-testid="review-rewrite"]').attributes("disabled")).toBeDefined();
    expect(wrapper.find('[data-testid="review-edit"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="ai-toolbox-hint"]').attributes("data-state")).toBe("unconfigured");
  });

  it.each([
    ["disabled", true],
    ["unreachable", false],
  ])("toolbox %s: the hint shows and rewrite disabled is %s", async (state, blocked) => {
    useConfigHealthStore().checks = [{ code: "toolbox.status", state, severity: "", scope: "" }];
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-more"]').trigger("click");
    expect(wrapper.get('[data-testid="review-rewrite"]').attributes("disabled") !== undefined).toBe(blocked);
    expect(wrapper.get('[data-testid="ai-toolbox-hint"]').attributes("data-state")).toBe(state);
  });

  it("a more-menu item runs its action: Edit opens the edit form", async () => {
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-more"]').trigger("click");
    await wrapper.get('[data-testid="review-edit"]').trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="edit-subject"] input').element.value).toBe("Audit");
    expect(wrapper.find('[data-testid="review-actions"]').exists()).toBe(false);
  });

  it("a channel without outgoing mail is named on the Review screen before any send", async () => {
    useConfigHealthStore().checks = [
      { code: "communicator.smtp", state: "unconfigured", severity: "high", scope: SUITE_CHANNEL, fix_url: "https://docs.test/smtp" },
    ];
    const wrapper = await mountReview();
    const banner = wrapper.get('[data-code="communicator.smtp"]');
    expect(banner.text()).toContain(SUITE_CHANNEL);
    expect(banner.get("a").attributes("href")).toBe("https://docs.test/smtp");
    expect(wrapper.get('[data-testid="review-send"]').attributes("disabled")).toBeUndefined();
  });

  it("409 ALREADY_REVIEWED from the real client shape moves to next", async () => {
    api.POST_ReviewAccept.mockImplementation(() => conflictClient("ALREADY_REVIEWED", "Message is approved.").post("/accept/"));
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 6 } });
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    await flushPromises();
    expect(spawnNotification).toHaveBeenCalledWith({ msg: "This draft was already handled — loading the next one", type: "warning" });
    expect(useLeadsReviewStore().changes).toBe(1);
    expect(replace).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 6 } });
  });

  it("409 REVIEW_REFUSED shows the service's message and keeps the reviewer on the draft", async () => {
    api.POST_ReviewRewrite.mockImplementation(() => conflictClient("REVIEW_REFUSED", "Only AI drafts can be rewritten.").post("/rewrite/"));
    const wrapper = await mountReview();
    wrapper.findComponent(ReviewActions).vm.$emit("rewrite");
    await flushPromises();
    await wrapper.get('[data-testid="rewrite-notes"] textarea').setValue("shorter");
    await wrapper.get('[data-testid="rewrite-submit"]').trigger("click");
    await flushPromises();
    expect(api.GET_ReviewMessage).toHaveBeenCalledTimes(1);
    expect(spawnNotification).toHaveBeenCalledWith({ msg: "Only AI drafts can be rewritten.", type: "negative" });
    expect(api.GET_ReviewNext).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(useLeadsReviewStore().changes).toBe(0);
    expect(wrapper.get('[data-testid="review-subject"]').text()).toBe("Audit");
  });

  it("the action buttons are disabled while a request is in flight", async () => {
    let resolve;
    api.POST_ReviewAccept.mockReturnValue(new Promise((r) => (resolve = r)));
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="review-skip"]').attributes("disabled")).toBeDefined();
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    expect(api.POST_ReviewAccept).toHaveBeenCalledTimes(1);
    resolve({ data: {} });
    await flushPromises();
  });

  // U1: Skip → Undo for a few seconds; after Undo the draft is back and nothing was sent to the service.
  it("Undo after Skip cancels the skip and reopens the draft", async () => {
    vi.useFakeTimers();
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 6 } });
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    expect(replace).toHaveBeenLastCalledWith({ name: "LeadsReview", params: { id: 6 } });
    const undo = wrapper.get('[data-testid="review-undo"]');
    expect(undo.text()).toBe("leads.review.undo");
    await undo.trigger("click");
    // the address never changed in this test (replace is a mock): the draft is read again in place
    expect(api.GET_ReviewMessage).toHaveBeenLastCalledWith("5");
    vi.advanceTimersByTime(10000);
    await flushPromises();
    expect(api.POST_ReviewSkip).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="review-undo"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="review-confirmation"]').text()).toBe("");
  });

  it("Undo goes back to the skipped draft's address once the next draft is open", async () => {
    vi.useFakeTimers();
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 6 } });
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    route.current.params.id = "6";
    await flushPromises();
    await wrapper.get('[data-testid="review-undo"]').trigger("click");
    expect(replace).toHaveBeenLastCalledWith({ name: "LeadsReview", params: { id: 5 } });
    route.current.params.id = "5";
    await flushPromises();
  });

  it("the Undo time over, the skip is sent and Undo is gone; a Send meanwhile sends the skip first", async () => {
    vi.useFakeTimers();
    api.POST_ReviewSkip.mockReturnValue(ok());
    api.POST_ReviewAccept.mockReturnValue(ok({ id: 5 }));
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 6 } });
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    await flushPromises();
    expect(api.POST_ReviewSkip).toHaveBeenCalledWith(5, undefined);
    expect(api.POST_ReviewSkip.mock.invocationCallOrder[0]).toBeLessThan(api.POST_ReviewAccept.mock.invocationCallOrder[0]);
    expect(wrapper.find('[data-testid="review-undo"]').exists()).toBe(false);
    vi.advanceTimersByTime(10000);
    await flushPromises();
    expect(api.POST_ReviewSkip).toHaveBeenCalledTimes(1);
  });

  it("Skip A then Send the last draft B: the skipped A is not the next draft, the queue is empty", async () => {
    vi.useFakeTimers();
    api.GET_ReviewList.mockResolvedValue({ data: { results: [{ id: 5 }, { id: 6 }] } });
    api.POST_ReviewSkip.mockReturnValue(ok());
    api.POST_ReviewAccept.mockReturnValue(ok({ id: 6 }));
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    expect(replace).toHaveBeenLastCalledWith({ name: "LeadsReview", params: { id: 6 } });
    api.GET_ReviewMessage.mockResolvedValue({ ...draft, id: 6 });
    route.current.params.id = "6";
    await flushPromises();
    expect(wrapper.text()).toContain('"index":1,"count":1');
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    await flushPromises();
    expect(replace).toHaveBeenCalledTimes(1);
    expect(wrapper.find('[data-testid="review-empty"]').exists()).toBe(true);
    route.current.params.id = "5";
    api.GET_ReviewMessage.mockResolvedValue(draft);
  });

  it("a second Skip before the router moves on does not skip the same draft twice", async () => {
    vi.useFakeTimers();
    api.POST_ReviewSkip.mockReturnValue(ok());
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 6 } });
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    expect(api.POST_ReviewSkip).not.toHaveBeenCalled();
    expect(api.GET_ReviewNext).toHaveBeenCalledTimes(1);
  });

  // Skip 5 waits; the next action on draft 6 sends it first. While that POST is in flight a second action must not
  // run: the screen moves on to 7 meanwhile, and a late action would hit a draft nobody has read.
  const openSixAfterSkippingFive = async () => {
    vi.useFakeTimers();
    api.GET_ReviewList.mockResolvedValue({ data: { results: [{ id: 5 }, { id: 6 }, { id: 7 }, { id: 8 }] } });
    api.POST_ReviewAccept.mockReturnValue(ok({ id: 6 }));
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    api.GET_ReviewMessage.mockResolvedValue({ ...draft, id: 6 });
    route.current.params.id = "6";
    await flushPromises();
    let release;
    api.POST_ReviewSkip.mockReturnValue(new Promise((resolve) => (release = () => resolve({ data: {} }))));
    const moveToSeven = async () => {
      api.GET_ReviewMessage.mockResolvedValue({ ...draft, id: 7 });
      route.current.params.id = "7";
      await flushPromises();
    };
    return { wrapper, release: () => release(), moveToSeven };
  };

  it("a second Skip while the previous skip is still being sent does not skip the next, unread draft", async () => {
    const { wrapper, release, moveToSeven } = await openSixAfterSkippingFive();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await moveToSeven();
    release();
    await flushPromises();
    vi.advanceTimersByTime(60000);
    await flushPromises();
    expect(api.POST_ReviewSkip.mock.calls.map(([id]) => id)).toEqual([5]);
    route.current.params.id = "5";
    api.GET_ReviewMessage.mockResolvedValue(draft);
  });

  it("Skip while a Send waits for the previous skip does not send the next, unread draft", async () => {
    const { wrapper, release, moveToSeven } = await openSixAfterSkippingFive();
    await wrapper.get('[data-testid="review-send"]').trigger("click");
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await moveToSeven();
    release();
    await flushPromises();
    expect(api.POST_ReviewAccept).not.toHaveBeenCalledWith(7);
    route.current.params.id = "5";
    api.GET_ReviewMessage.mockResolvedValue(draft);
  });

  it("leaving the screen sends a skip that still waits", async () => {
    api.POST_ReviewSkip.mockReturnValue(ok());
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 6 } });
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    wrapper.unmount();
    expect(api.POST_ReviewSkip).toHaveBeenCalledWith(5, undefined);
  });

  it("the last draft skipped: the next one asked is that draft, so the queue reads as empty", async () => {
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 5 } });
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    expect(replace).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="review-empty"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="review-undo"]').exists()).toBe(true);
  });

  it("swipe right on the draft sends", async () => {
    api.POST_ReviewAccept.mockReturnValue(ok({ scheduled_at: null }));
    const wrapper = await mountReview();
    const card = wrapper.get('[data-testid="review-draft"]');
    await card.trigger("pointerdown", { pointerType: "touch", clientX: 0, clientY: 0 });
    await card.trigger("pointermove", { pointerType: "touch", clientX: 120, clientY: 0 });
    await card.trigger("pointerup", { pointerType: "touch", clientX: 120, clientY: 0 });
    await flushPromises();
    expect(api.POST_ReviewAccept).toHaveBeenCalledWith(5);
  });

  it("a mouse drag across the draft text does not send", async () => {
    const wrapper = await mountReview();
    const card = wrapper.get('[data-testid="review-draft"]');
    await card.trigger("pointerdown", { pointerType: "mouse", clientX: 0, clientY: 0 });
    await card.trigger("pointermove", { pointerType: "mouse", clientX: 300, clientY: 0 });
    await card.trigger("pointerup", { pointerType: "mouse", clientX: 300, clientY: 0 });
    await flushPromises();
    expect(api.POST_ReviewAccept).not.toHaveBeenCalled();
  });

  // FIX-17 item 9: the in-app sheet asks, never the browser's confirm().
  it("leaving Edit with unsaved changes asks in the app sheet before discarding", async () => {
    // happy-dom has no window.confirm: stub it so a call would be seen.
    const confirm = vi.fn();
    vi.stubGlobal("confirm", confirm);
    const wrapper = await mountReview();
    wrapper.findComponent(ReviewActions).vm.$emit("edit");
    await flushPromises();
    await expect(guards.leave()).resolves.toBe(true);
    expect(wrapper.find('[data-testid="confirm-dialog-cancel"]').exists()).toBe(false);

    await wrapper.get('[data-testid="edit-body"] textarea').setValue("Changed");
    await wrapper.get('[data-testid="edit-cancel"]').trigger("click");
    await wrapper.get('[data-testid="confirm-dialog-cancel"]').trigger("click");
    expect(wrapper.find('[data-testid="edit-body"]').exists()).toBe(true);

    await wrapper.get('[data-testid="edit-cancel"]').trigger("click");
    await wrapper.get('[data-testid="confirm-dialog-confirm"]').trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="edit-body"]').exists()).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  // N9: the address of a draft that left the queue says what happened to it and offers the next one — no other draft
  // opens under it unasked.
  it.each([
    [{ ...draft, status: "approved" }, "This draft no longer waits for review: Scheduled."],
    [{ ...draft, status: "rejected" }, "This draft was skipped — this mail will not be sent."],
    [null, "This draft no longer exists."],
  ])("a draft that left the queue says what happened to it (%#)", async (found, text) => {
    api.GET_ReviewMessage.mockResolvedValue(found);
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 6 } });
    const wrapper = await mountReview();
    expect(wrapper.get('[data-testid="review-handled"]').text()).toContain(text);
    expect(wrapper.find('[data-testid="review-draft"]').exists()).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    await wrapper.get('[data-testid="review-handled-next"]').trigger("click");
    await flushPromises();
    expect(replace).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 6 } });
  });

  // Code review: the sent draft is never on screen (nor under Send) while the next one loads; a late answer is dropped
  it("shows no draft while the next one loads, and an older answer never replaces a newer one", async () => {
    const wrapper = await mountReview();
    let slow;
    api.GET_ReviewMessage.mockReturnValueOnce(new Promise((resolve) => (slow = resolve))).mockResolvedValueOnce({ ...draft, id: 7, subject: "Seven" });
    route.current.params.id = "6";
    await flushPromises();
    expect(wrapper.find('[data-testid="review-draft"]').exists()).toBe(false);
    route.current.params.id = "7";
    await flushPromises();
    slow({ ...draft, id: 6, subject: "Six" });
    await flushPromises();
    expect(wrapper.get('[data-testid="review-subject"]').text()).toBe("Seven");
    route.current.params.id = "5";
  });

  // N7: after an action the next draft is the one below in the Inbox order, not the service's oldest
  it("after Skip the next draft is the one below in the Inbox order", async () => {
    api.GET_ReviewList.mockResolvedValue({ data: { results: [{ id: 3 }, { id: 4 }, { id: 5 }] } }); // Inbox: 5, 4, 3
    api.POST_ReviewSkip.mockReturnValue(ok());
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    expect(replace).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 4 } });
    expect(api.GET_ReviewNext).not.toHaveBeenCalled();
  });

  it("a Skip pressed before the queue is read waits for it and opens the next draft", async () => {
    let answerQueue;
    api.GET_ReviewList.mockReturnValue(new Promise((resolve) => (answerQueue = resolve)));
    api.GET_ReviewNext.mockResolvedValue({ data: { id: 5 } }); // the service's oldest draft is the skipped one
    api.POST_ReviewSkip.mockReturnValue(ok());
    const wrapper = await mountReview();
    await wrapper.get('[data-testid="review-skip"]').trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="review-empty"]').exists()).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    answerQueue({ data: { results: [{ id: 4 }, { id: 5 }] } }); // Inbox: 5, 4
    await flushPromises();
    expect(replace).toHaveBeenCalledWith({ name: "LeadsReview", params: { id: 4 } });
    expect(api.GET_ReviewNext).not.toHaveBeenCalled();
  });

  // FIX-17 item 4: after a send the next draft is visibly another one.
  // k6 (walk 4): the number counts in the Inbox's order — its Drafts rows first (newest activity), then the drafts no
  // row shows
  it("the queue position counts in the Inbox's order", async () => {
    api.GET_Conversations.mockResolvedValue({ data: { results: [{ id: 30, draft: { id: 5 } }, { id: 31, draft: { id: 4 } }] } });
    api.GET_ReviewList.mockResolvedValue({ data: { results: [{ id: 4 }, { id: 5 }, { id: 6 }] } });
    const wrapper = await mountReview();
    expect(api.GET_Conversations).toHaveBeenCalledWith({ state: "draft", page_size: 100 });
    expect(wrapper.get('[data-testid="review-position"]').text()).toContain('{"index":1,"count":3}');
  });

  it("the draft header says where it sits in the review queue", async () => {
    api.GET_ReviewList.mockResolvedValue({ data: { results: [{ id: 4 }, { id: 6 }, { id: 5 }] } });
    const wrapper = await mountReview();
    expect(api.GET_ReviewList).toHaveBeenCalledWith({ status: "review_required", page_size: 100 });
    expect(wrapper.get('[data-testid="review-position"]').text()).toContain('{"index":1,"count":3}'); // the API lists oldest first, the Inbox newest first: 5 is the newest
  });

  it("the disabled Rewrite button renders disabled", async () => {
    const wrapper = await mountReview();
    wrapper.findComponent(ReviewActions).vm.$emit("rewrite");
    await flushPromises();
    const submit = wrapper.get('[data-testid="rewrite-submit"]');
    expect(submit.attributes("disabled")).toBeDefined();
    await submit.trigger("click");
    expect(api.POST_ReviewRewrite).not.toHaveBeenCalled();
  });
});

// Plan 14 (communicator >= 0.5.0): a draft that cannot go out says why before Send; the thread's last reply type.
describe("Leads Review — problem and last reply", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    munin.isModuleAtLeast = () => true;
    api.GET_ReviewMessage.mockResolvedValue({ ...draft, thread: { ...draft.thread, id: 9 } });
    api.GET_ReviewList.mockResolvedValue({ data: { results: [{ id: 5 }] } });
    api.GET_Conversations.mockResolvedValue({ data: { results: [] } });
    api.GET_Replies.mockResolvedValue({ data: { results: [{ id: 1, intent: "not_now" }] } });
    api.GET_Thread.mockResolvedValue({ data: { timeline: [] } });
  });

  // Plan 33: the draft names the mailbox it will leave from beside its recipient, as its bubble does in History.
  it("the draft says which mailbox it leaves from beside the recipient; an older backend leaves the line out", async () => {
    api.GET_Thread.mockResolvedValue({ data: { timeline: [{ message_id: 4, from_email: "old@agency.test" }, { message_id: 5, from_email: "sales@agency.test" }] } });
    const wrapper = await mountReview();
    expect(api.GET_Thread).toHaveBeenCalledWith(9);
    expect(wrapper.get('[data-testid="review-from"]').text()).toContain("sales@agency.test");
    expect(wrapper.get('[data-testid="review-to"]').text()).toContain("anna@example-shop-1.test");
    api.GET_Thread.mockResolvedValue({ data: { timeline: [{ message_id: 5, from_email: "" }] } });
    expect((await mountReview()).find('[data-testid="review-from"]').exists()).toBe(false);
    api.GET_Thread.mockRejectedValue(new Error("down"));
    expect((await mountReview()).find('[data-testid="review-from"]').exists()).toBe(false);
  });

  it("a blocked draft shows the problem and Send is disabled with the reason", async () => {
    api.GET_Approvals.mockResolvedValue({ data: { results: [{ id: 5, blocker: "the mailbox anna@firma.test cannot send (paused)" }] } });
    const wrapper = await mountReview();
    expect(wrapper.get('[data-testid="review-problem"]').text()).toContain("leads.review.problem");
    expect(wrapper.get('[data-testid="review-send"]').attributes("disabled")).toBeDefined();
    expect(wrapper.get('[data-testid="review-last-reply"]').find('[data-testid="reply-type"]').exists()).toBe(true);
    expect(api.GET_Replies).toHaveBeenCalledWith({ thread: 9 });
  });

  it("a draft that may go shows no problem line; an older backend asks nothing", async () => {
    api.GET_Approvals.mockResolvedValue({ data: { results: [{ id: 5, blocker: null }] } });
    const wrapper = await mountReview();
    expect(wrapper.find('[data-testid="review-problem"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="review-send"]').attributes("disabled")).toBeUndefined();
    munin.isModuleAtLeast = () => false;
    api.GET_Approvals.mockClear();
    await mountReview();
    expect(api.GET_Approvals).not.toHaveBeenCalled();
  });
});
