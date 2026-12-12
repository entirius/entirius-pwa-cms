import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const api = vi.hoisted(() => ({ POST_SendNow: vi.fn(), GET_Replies: vi.fn() }));
vi.mock("@/api/communicator/api", () => ({ ...api, GET_ReplyClassPlans: () => Promise.resolve({ data: {} }) }));
vi.mock("@/api/leads/api", () => ({ GET_Mailable: () => Promise.resolve({ data: { eligible: true, reasons: [] } }), POST_Compose: vi.fn() }));
const notify = vi.hoisted(() => ({ spawnNotification: vi.fn() }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => notify }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleAtLeast: () => false, isModuleEnabled: () => false }) }));

import { t } from "@/i18n";
import BasicButton from "@/boots/BasicButton/index.vue";
import StatusBadge from "@/boots/StatusBadge/index.vue";
import ForceSendButton from "@/views/Leads/ForceSendButton.vue";
import ThreadTimeline from "@/views/Leads/ThreadTimeline.vue";
import { POST_SendNow } from "@/api/communicator/api";
import { useAccessStore } from "@/stores/access";
import { leadsFrame } from "./leadsFrame";

const global = { components: { StatusBadge, ConfirmDialog: leadsFrame.stubs.ConfirmDialog }, stubs: { StatusBadge: false, BasicButton, ComposeDialog: true } };
const mountButton = () => mount(ForceSendButton, { props: { messageId: 12 }, global });
const ask = async (wrapper) => {
  await wrapper.get('[data-testid="force-send"]').trigger("click");
  await wrapper.get('[data-testid="force-send-confirm"]').trigger("click");
  await flushPromises();
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
});

// F11: a hand-written waiting mail leaves outside the queue, after a confirmation that it still counts toward today.
describe("Send now, ignore window and limits", () => {
  it("asks first, then forces the mail and says when it leaves", async () => {
    POST_SendNow.mockResolvedValue({ data: { id: 12, forced_at: "2026-12-08T10:00:00Z" } });
    const wrapper = mountButton();
    await wrapper.get('[data-testid="force-send"]').trigger("click");
    expect(wrapper.text()).toContain("leads.force.message");
    expect(POST_SendNow).not.toHaveBeenCalled();
    await wrapper.get('[data-testid="force-send-confirm"]').trigger("click");
    await flushPromises();
    expect(POST_SendNow).toHaveBeenCalledWith(12, { force: true });
    expect(notify.spawnNotification).toHaveBeenCalledWith({ msg: t("leads.force.done"), type: "positive" });
    expect(wrapper.emitted("forced")).toHaveLength(1);
  });

  it("a refusal (409 NOT_WAITING) is said in words and the screen reads the mail again", async () => {
    POST_SendNow.mockRejectedValue({ httpStatus: 409, error: "NOT_WAITING", message: "NOT_WAITING" });
    const wrapper = mountButton();
    await ask(wrapper);
    expect(notify.spawnNotification).toHaveBeenCalledWith({ msg: t("leads.force.not_waiting"), type: "negative" });
    expect(wrapper.emitted("forced")).toHaveLength(1);
  });
});

describe("Forced sends in the thread", () => {
  const waitingMail = (extra) => ({ kind: "message", message_id: 7, at: "2026-12-08T09:00:00Z", direction: "out", status: "scheduled", subject: "Offer", body_text: "Hi", ...extra });
  const forced = { kind: "forced", message_id: 7, at: "2026-12-08T09:30:00Z", direction: "out", status: "", subject: "", body_text: "", forced_by: "Anna Mid" };
  // the waiting list names the author; 7 is the logged-in user
  const mine = { id: 7, next_slot: null, created_by_id: 7, forced_at: null };
  const mountTl = (messages, waiting = [mine]) => {
    useAccessStore().me = { user: { id: 7 } };
    return mount(ThreadTimeline, { props: { messages, waiting }, global });
  };

  it("a waiting hand-written mail offers the forced send; an automated one does not", () => {
    expect(mountTl([waitingMail({ composed: true })]).find('[data-testid="force-send"]').exists()).toBe(true);
    expect(mountTl([waitingMail({ composed: false })]).find('[data-testid="force-send"]').exists()).toBe(false);
    expect(mountTl([waitingMail({ composed: true, status: "sent" })]).find('[data-testid="force-send"]').exists()).toBe(false);
  });

  // communicator 0.5.1 names no author and answers 200 to a force it ignores: the toast would promise a send
  it("an older communicator (no author on the waiting mail) and a colleague's mail offer no forced send", () => {
    const { created_by_id, forced_at, ...old } = mine;
    const composed = [waitingMail({ composed: true })];
    expect(mountTl(composed, [old]).find('[data-testid="force-send"]').exists()).toBe(false);
    expect(mountTl(composed, []).find('[data-testid="force-send"]').exists()).toBe(false);
    expect(mountTl(composed, [{ ...mine, created_by_id: 8 }]).find('[data-testid="force-send"]').exists()).toBe(false);
  });

  it("a forced send is one line with who, never a bubble, and its mail offers no second force", () => {
    const wrapper = mountTl([waitingMail({ composed: true }), forced]);
    expect(wrapper.get('[data-testid="timeline-forced"]').text()).toMatch(/^Sent outside the queue by Anna Mid · /);
    expect(wrapper.findAll(".tl__bubble")).toHaveLength(1);
    expect(wrapper.find('[data-testid="force-send"]').exists()).toBe(false);
  });
});
