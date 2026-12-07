import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { reactive } from "vue";
import { useLeadsReviewStore } from "@/stores/leadsReview";
import { useLeadsThreadStore } from "@/stores/leadsThread";

const route = vi.hoisted(() => ({ current: null }));
vi.mock("vue-router", () => ({ useRoute: () => route.current }));
const modules = vi.hoisted(() => new Set());
const outbound = vi.hoisted(() => ({ on: false }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleEnabled: (key) => modules.has(key), isModuleAtLeast: () => outbound.on }) }));
const approvals = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn() }));
vi.mock("@/stores/approvals", () => ({ useApprovalsStore: () => approvals }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ can: () => true }) }));

const GET_Policy = vi.hoisted(() => vi.fn(() => Promise.resolve({ data: { timezone: "Europe/Warsaw" } })));
vi.mock("@/api/communicator/api", () => ({ GET_Policy }));

import Layout from "@/views/Leads/index.vue";

const mountLayout = () =>
  mount(Layout, {
    global: {
      stubs: {
        Inbox: { template: "<div data-testid='inbox' />" },
        Companies: { template: "<div data-testid='companies' />" },
        RouterView: { template: "<div data-testid='detail' />" },
      },
    },
  });
const enable = (...keys) => keys.forEach((key) => modules.add(key));

// One layout for both panels: the route's panel picks the column (Outreach: the Inbox; CRM: the companies).
const at = (name, panel = "outreach") => {
  route.current.name = name;
  route.current.meta = { panel };
};

describe("Leads layout", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    modules.clear();
    outbound.on = false;
    approvals.start.mockClear();
    approvals.stop.mockClear();
    route.current = reactive({ name: "LeadsInbox", params: {}, meta: { panel: "outreach" } });
  });

  it("on the inbox route renders only the inbox column", () => {
    enable("leads", "communicator", "notifications");
    route.current.name = "LeadsInbox";
    const wrapper = mountLayout();
    expect(wrapper.find('[data-testid="inbox"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="detail"]').exists()).toBe(false);
    expect(wrapper.classes()).not.toContain("leads--detail");
  });

  // FIX-17 item 8: nothing to pick, no "Pick a draft to review" — the empty state of the Inbox says it once.
  // FIX-17b item 5: the empty right pane is not blank — it points at the pipeline instead.
  it("the desktop pane asks to pick a draft only while drafts wait, else points at the board", () => {
    enable("leads", "communicator");
    route.current.name = "LeadsInbox";
    const empty = mountLayout();
    expect(empty.text()).not.toContain("leads.inbox.pick");
    expect(empty.find('[data-testid="leads-detail-empty"]').exists()).toBe(true);
    useLeadsReviewStore().setCount(2);
    const waiting = mountLayout();
    expect(waiting.text()).toContain("leads.inbox.pick");
    expect(waiting.find('[data-testid="leads-detail-empty"]').exists()).toBe(false);
  });

  // k5 (walk 4): on the Replies chip the empty pane asks for a reply, never a draft
  it("the empty pane speaks of the chip the column shows", () => {
    enable("leads", "communicator");
    route.current.name = "LeadsInbox";
    useLeadsReviewStore().setCount(2);
    useLeadsThreadStore().inboxFilter = "replied";
    const wrapper = mountLayout();
    expect(wrapper.get('[data-testid="leads-detail-pick"]').text()).toBe("leads.inbox.pick_replied");
  });

  it("leads + communicator: a draft or thread open renders both columns and marks the detail state", () => {
    enable("leads", "communicator", "notifications");
    route.current.name = "LeadsReview";
    const wrapper = mountLayout();
    expect(wrapper.find('[data-testid="inbox"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="detail"]').exists()).toBe(true);
    expect(wrapper.classes()).toContain("leads--detail");
  });

  // N21: below 1440 px a company card and a conversation hide the column (CSS); a draft keeps it
  it("a company card and a conversation are focus screens, a draft is not", () => {
    enable("leads", "communicator");
    for (const [name, focus] of [["LeadsConversation", true], ["LeadsReview", false]]) {
      route.current.name = name;
      const wrapper = mountLayout();
      expect(wrapper.classes().includes("leads--focus")).toBe(focus);
      expect(wrapper.find('[data-testid="inbox"]').exists()).toBe(true); // mounted: its chip survives
    }
  });

  it("CRM: a company card has the company list as its column, never the Inbox", () => {
    enable("leads", "communicator");
    at("LeadsThread", "leads");
    const wrapper = mountLayout();
    expect(wrapper.find('[data-testid="inbox"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="companies"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="detail"]').exists()).toBe(true);
    expect(wrapper.classes()).toEqual(expect.arrayContaining(["leads--detail", "leads--focus"]));
  });

  it("CRM without leads (kept on by VUE_APP_PANELS): the detail takes the whole width", () => {
    enable("communicator");
    at("LeadsCompanyNew", "leads");
    const wrapper = mountLayout();
    expect(wrapper.find('[data-testid="companies"]').exists()).toBe(false);
    expect(wrapper.classes()).toContain("leads--solo");
  });

  it("Outreach without communicator: no column, the detail alone", () => {
    enable("leads");
    at("LeadsConversation");
    const wrapper = mountLayout();
    expect(wrapper.find('[data-testid="inbox"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="companies"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="detail"]').exists()).toBe(true);
  });

  it("notifications-absent: leads + communicator still render the inbox and the detail", () => {
    enable("leads", "communicator");
    route.current.name = "LeadsConversation";
    const wrapper = mountLayout();
    expect(wrapper.find('[data-testid="inbox"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="detail"]').exists()).toBe(true);
  });

  // UX-002d: Settings and its sections take the full width in one scroller — no Inbox column, no DesktopOnly wall.
  // Plan 57: a section's way back is its PageHeader's; the layout adds no second back control.
  it("a settings page renders alone, without a back control of the layout", () => {
    enable("leads", "communicator");
    route.current.name = "LeadsSettings";
    route.current.meta = { page: true, panel: "leads" };
    const hub = mountLayout();
    expect(hub.find('[data-testid="leads-page"]').exists()).toBe(true);
    expect(hub.find('[data-testid="inbox"]').exists()).toBe(false);
    route.current.name = "CommunicatorSequences";
    const section = mountLayout().get('[data-testid="leads-page"]');
    expect([...section.element.children].map((el) => el.dataset.testid)).toEqual(["detail"]);
  });

  // The Conversations | Companies toggle is gone: each panel has its own list in the column.
  it("no list toggle in either panel", () => {
    enable("leads", "communicator");
    expect(mountLayout().find('[data-testid="leads-list-toggle"]').exists()).toBe(false);
    at("LeadsThread", "leads");
    expect(mountLayout().find('[data-testid="leads-list-toggle"]').exists()).toBe(false);
  });

  // The Approvals badge sits on the Outreach entry: its poll runs while Outreach is open, never in CRM.
  it("polls the approvals count in Outreach only, and stops it on the way to CRM", async () => {
    enable("leads", "communicator");
    outbound.on = true;
    const wrapper = mountLayout();
    expect(approvals.start).toHaveBeenCalledTimes(1);
    at("LeadsThread", "leads");
    await wrapper.vm.$nextTick();
    expect(approvals.stop).toHaveBeenCalled();
    approvals.start.mockClear();
    mountLayout();
    expect(approvals.start).not.toHaveBeenCalled();
  });
});
