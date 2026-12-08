import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const leads = vi.hoisted(() => ({
  GET_Deals: vi.fn(),
  GET_DealStages: vi.fn(),
  POST_DealTransition: vi.fn(),
  POST_DealStage: vi.fn(),
}));
const desktop = vi.hoisted(() => ({ on: true }));
vi.mock("@/api/leads/api", () => leads);
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleAtLeast: () => true, isModuleInstalled: () => true }) }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ can: () => true }) }));
vi.mock("@/composables/useIsDesktop", async () => {
  const { ref } = await import("vue");
  return { useIsDesktop: () => ref(desktop.on) };
});
const route = vi.hoisted(() => ({ name: "LeadsDeals", query: {} }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("vue-router", async (original) => ({ ...(await original()), useRoute: () => route, useRouter: () => router }));

import Deals from "@/views/Leads/Deals.vue";
import { setLang } from "@/i18n";
import { control, setControl } from "./leadsFrame";
import { byTestid, mountOutbound } from "./outboundFrame";
import { crmStubs } from "./crmFrame";

const STAGES = [
  { key: "qualified", label: "Qualified", kind: "open", order: 0 },
  { key: "won", label: "Won", kind: "won", order: 10 },
  { key: "lost", label: "Lost", kind: "lost", order: 20 },
];
const deal = (id, extra = {}) => ({
  id, title: `Deal ${id}`, company: { id: 9, name: "Acme", domain: "acme.test" }, owner: null, stage: STAGES[0],
  value_one_off: "12400.00", value_recurring: null, recurring_period: "month", currency: "PLN", expected_close_date: null, open_tasks: 1, ...extra,
});
const mounted = async (options = {}) => {
  const wrapper = mountOutbound(Deals, { area: "leads.companies", stubs: { ...crmStubs, DealDialog: true }, ...options });
  await flushPromises();
  return wrapper;
};

// Plan 16: Deals — the list on every width, its state in the URL, the stage select on the row.
describe("Leads → Deals list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    window.localStorage.clear(); // the owner chip a test picked is remembered (00015 T1)
    desktop.on = true;
    route.query = {};
    leads.GET_DealStages.mockResolvedValue({ data: { results: STAGES } });
    leads.GET_Deals.mockResolvedValue({ data: { count: 45, results: [deal(1), deal(2)] } });
    leads.POST_DealTransition.mockResolvedValue({ data: deal(1, { stage: STAGES[2] }) });
  });

  it("asks one server page of my open deals, soonest close first", async () => {
    const wrapper = await mounted();
    expect(leads.GET_Deals).toHaveBeenCalledWith({ owner: "me", kind: "open", sort: "expected_close_date", page: 1, page_size: 20 });
    expect(wrapper.findAll('[data-testid="deal-row"]')).toHaveLength(2);
    expect(wrapper.findComponent({ name: "Pagination" }).props("pages")).toBe(3);
  });

  // U18: a read-only role (viewer) owns no deal — the list opens on All, and All is no filter there
  it("read-only: the default owner is All, an owner in the URL still wins", async () => {
    const wrapper = await mounted({ write: false });
    expect(leads.GET_Deals).toHaveBeenCalledWith({ kind: "open", sort: "expected_close_date", page: 1, page_size: 20 });
    expect(byTestid(wrapper, "deals-owner-all").attributes("data-active")).toBe("true");
    route.query = { owner: "me" };
    leads.GET_Deals.mockClear();
    await mounted({ write: false });
    expect(leads.GET_Deals).toHaveBeenCalledWith({ owner: "me", kind: "open", sort: "expected_close_date", page: 1, page_size: 20 });
  });

  it("reads the filters from the URL and writes a close range back as one change", async () => {
    route.query = { owner: "all", kind: "all", stage: "qualified", page: "2" };
    const wrapper = await mounted();
    expect(leads.GET_Deals).toHaveBeenCalledWith({ stage: "qualified", sort: "expected_close_date", page: 2, page_size: 20 });
    setControl(wrapper, "deals-filter-close", "2026-11-01 – 2026-11-30");
    expect(router.replace).toHaveBeenLastCalledWith({ query: { owner: "all", kind: "all", stage: "qualified", close_from: "2026-11-01", close_to: "2026-11-30" } });
    table(wrapper).vm.$emit("sort", { key: "one_off", direction: "desc" });
    expect(router.replace.mock.lastCall[0].query.sort).toBe("-value_one_off");
  });

  it("a move to a lost stage is impossible without a reason", async () => {
    const wrapper = await mounted();
    setControl(wrapper, "deal-row-stage", "lost");
    await flushPromises();
    expect(byTestid(wrapper, "deal-lost-dialog").exists()).toBe(true);
    await byTestid(wrapper, "deal-lost-submit").trigger("click");
    expect(leads.POST_DealTransition).not.toHaveBeenCalled();
    control(wrapper, "deal-lost-reason").vm.$emit("update:modelValue", "Too expensive");
    await byTestid(wrapper, "deal-lost-submit").trigger("click");
    await flushPromises();
    expect(leads.POST_DealTransition).toHaveBeenCalledWith(1, "lost", "Too expensive");
  });

  it("says the stage once: a plain column header, no label in the rows, the value only in its own column", async () => {
    const wrapper = await mounted();
    expect(table(wrapper).props("columns").find((column) => column.key === "stage").label).toBe("Deal stage") // n2: one name for it;
    expect(table(wrapper).props("columns").find((column) => column.key === "owner").width).toBe("max-content");
    const rowSelects = wrapper.findAllComponents({ name: "BasicSelect" }).filter((select) => select.attributes("data-testid") === "deal-row-stage");
    expect(rowSelects.every((select) => !select.props("floatingLabel"))).toBe(true);
    const summary = table(wrapper).props("rows")[0].summary;
    expect(summary).toBe("Acme");
    expect(table(wrapper).props("rows")[0].one_off).toContain("12,400.00");
  });

  // P9 (walk 3): the Board · List switch follows a language switch made while the page is open
  it("the Board · List switch reads the current language and opens the board with the owner chip", async () => {
    desktop.on = true;
    const wrapper = await mounted();
    const labels = () => control(wrapper, "pipeline-view-switch").props("options").map((option) => option.label);
    expect(labels()).toEqual(["Board", "List"]);
    setLang("PL");
    await flushPromises();
    expect(labels()).toEqual(["Tablica", "Lista"]);
    setLang("EN");
    setControl(wrapper, "pipeline-view-switch", "board");
    expect(router.push).toHaveBeenCalledWith({ name: "LeadsDealsBoard", query: { owner: "me" } });
  });

  it("a won stage moves at once", async () => {
    const wrapper = await mounted();
    setControl(wrapper, "deal-row-stage", "won");
    await flushPromises();
    expect(leads.POST_DealTransition).toHaveBeenCalledWith(1, "won", "");
  });

  // Lejek works on a phone: the switch to the board stays at 390 px
  it("at 390 px: the Board · List switch stays, every column but deal and stage gives way (no sideways scroll)", async () => {
    desktop.on = false;
    const wrapper = await mounted();
    expect(byTestid(wrapper, "pipeline-view-switch").exists()).toBe(true);
    const columns = table(wrapper).props("columns");
    expect(columns.filter((column) => !column.priority).map((column) => column.key)).toEqual(["title", "stage"]);
    expect(columns.find((column) => column.key === "title").width).toBe("1fr");
  });

  it("read-only: no Open deal; won and lost filters show the kind badge, not the select", async () => {
    route.query = { kind: "won" };
    const wrapper = await mounted({ write: false });
    expect(byTestid(wrapper, "deals-open").exists()).toBe(false);
    expect(byTestid(wrapper, "deal-row-stage").exists()).toBe(false);
  });

  // Plan 29 + U7: the archive is its own tab under the header (Active · Archived), not a status
  const archivedDeal = deal(1, { stage: STAGES[1], archived_at: "2026-11-14T10:00:00Z" });
  const tabs = (wrapper) => wrapper.findComponent({ name: "BasicTabs" });

  it("the Archived tab asks with archived=true, its title names the archive, the status filter is gone", async () => {
    route.query = { kind: "won", archived: "1", search: "acme" };
    leads.GET_Deals.mockResolvedValue({ data: { count: 1, results: [archivedDeal] } });
    const wrapper = await mounted();
    expect(leads.GET_Deals).toHaveBeenCalledWith({ owner: "me", archived: true, search: "acme", sort: "expected_close_date", page: 1, page_size: 20 });
    expect(tabs(wrapper).props("modelValue")).toBe("archived");
    expect(wrapper.findComponent({ name: "PageHeader" }).props("title")).toBe("leads.deals.archived_title");
    expect(byTestid(wrapper, "deals-filter-kind").exists()).toBe(false);
    expect(byTestid(wrapper, "deal-row-stage").exists()).toBe(false);
    expect(byTestid(wrapper, "deal-row").text()).toContain("Won");
  });

  it("the Archived tab keeps the query; the Active tab restores the list as it was", async () => {
    route.query = { owner: "all", kind: "lost", page: "2" };
    leads.GET_Deals.mockResolvedValue({ data: { count: 1, results: [deal(1, { archived_at: null })] } });
    const wrapper = await mounted();
    expect(tabs(wrapper).props("options").map((option) => [option.value, option.label])).toEqual([
      ["active", "Active"],
      ["archived", "Archived"],
    ]);
    expect(tabs(wrapper).props("modelValue")).toBe("active");
    expect(byTestid(wrapper, "deals-filter-kind").exists()).toBe(true);
    tabs(wrapper).vm.$emit("update:modelValue", "archived");
    expect(router.replace).toHaveBeenLastCalledWith({ query: { owner: "all", kind: "lost", archived: "1" } });
    route.query = { owner: "all", kind: "lost", archived: "1" };
    const archived = await mounted();
    tabs(archived).vm.$emit("update:modelValue", "active");
    expect(router.replace).toHaveBeenLastCalledWith({ query: { owner: "all", kind: "lost" } });
  });

  it("an empty archive says there is no archived deal", async () => {
    route.query = { archived: "1" };
    leads.GET_Deals.mockResolvedValue({ data: { count: 0, results: [] } });
    const wrapper = await mounted();
    expect(byTestid(wrapper, "deals-empty-archived").exists()).toBe(true);
    expect(leads.GET_Deals).toHaveBeenCalledTimes(1);
  });

  it("an empty archive under a search says nothing matches, with Clear filters", async () => {
    route.query = { archived: "1", search: "nothing" };
    leads.GET_Deals.mockResolvedValue({ data: { count: 0, results: [] } });
    const wrapper = await mounted();
    expect(byTestid(wrapper, "deals-empty-archived").exists()).toBe(false);
    expect(byTestid(wrapper, "deals-clear-filters").exists()).toBe(true);
  });

  // Plan 34: the tabs are there whatever the list holds — a salesperson's empty Mine list shows them too
  it("the tabs over an empty list, on every filter; a read-only role sees them", async () => {
    leads.GET_Deals.mockResolvedValue({ data: { count: 0, results: [] } });
    const empty = await mounted();
    expect(byTestid(empty, "deals-empty").exists() || byTestid(empty, "deals-empty-mine").exists()).toBe(true);
    expect(tabs(empty).exists()).toBe(true);
    route.query = { owner: "all", kind: "won", search: "nothing" };
    expect(tabs(await mounted()).exists()).toBe(true);
    expect(tabs(await mounted({ write: false })).exists()).toBe(true);
  });

  it("read-only: the row stage select is disabled", async () => {
    const wrapper = await mounted({ write: false });
    expect(wrapper.findComponent('[data-testid="deal-row-stage"]').props("disabled")).toBe(true);
  });

  it("the default list with no deal shows the first-run empty state, not Clear filters", async () => {
    leads.GET_Deals.mockResolvedValue({ data: { count: 0, results: [] } });
    const wrapper = await mounted();
    expect(byTestid(wrapper, "deals-empty").exists()).toBe(true);
    expect(byTestid(wrapper, "deals-clear-filters").exists()).toBe(false);
  });

  // N18: Mine empty while others have deals — say so, offer them all; 00015 T1: only a Mine the user picked stays Mine
  it("an empty Mine the user picked, with deals under All, offers Show all", async () => {
    window.localStorage.setItem("leads:owner:deals:", "me");
    leads.GET_Deals.mockResolvedValueOnce({ data: { count: 0, results: [] } }).mockResolvedValueOnce({ data: { count: 9, results: [deal(1)] } });
    const wrapper = await mounted();
    expect(leads.GET_Deals).toHaveBeenLastCalledWith({ kind: "open", page_size: 1 });
    expect(byTestid(wrapper, "deals-empty").exists()).toBe(false);
    await byTestid(wrapper, "deals-show-all").trigger("click");
    expect(router.replace).toHaveBeenCalledWith({ query: { owner: "all" } });
  });

  // 00015 T1: a Mine nobody chose that comes back empty opens on All, says so, and a picked chip is remembered
  it("an unchosen empty Mine falls back to All and remembers the next pick", async () => {
    leads.GET_Deals.mockResolvedValueOnce({ data: { count: 0, results: [] } }).mockResolvedValueOnce({ data: { count: 1, results: [deal(1)] } });
    const wrapper = await mounted();
    expect(leads.GET_Deals.mock.calls.map((call) => call[0].owner)).toEqual(["me", undefined]);
    expect(byTestid(wrapper, "owner-fallback").exists()).toBe(true);
    expect(byTestid(wrapper, "deals-owner-all").attributes("data-active")).toBe("true");
    await byTestid(wrapper, "deals-owner-none").trigger("click");
    expect(window.localStorage.getItem("leads:owner:deals:")).toBe("none");
  });

  // N20: a phone has no value column — the value is on the row's second line
  it("on a phone the row's second line carries the value", async () => {
    const matchMedia = vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: query.includes("max-width"), addEventListener() {}, removeEventListener() {} }));
    const wrapper = await mounted();
    expect(wrapper.get('[data-testid="deal-row"]').text()).toContain("Acme · PLN\u00a012,400.00");
    matchMedia.mockRestore();
  });

  it("an older answer never replaces a newer one", async () => {
    let first;
    leads.GET_Deals.mockReturnValueOnce(new Promise((resolve) => (first = resolve)));
    const wrapper = await mounted();
    route.query = { owner: "all" };
    leads.GET_Deals.mockResolvedValueOnce({ data: { count: 1, results: [deal(3)] } });
    wrapper.vm.$.setupState.load?.();
    await flushPromises();
    first({ data: { count: 2, results: [deal(1), deal(2)] } });
    await flushPromises();
    expect(wrapper.findAll('[data-testid="deal-row"]').map((row) => row.attributes("data-deal"))).toEqual(["3"]);
  });

  it("no deal stages: the board's sketch with Create these stages, no deal action and no filters", async () => {
    leads.GET_DealStages.mockResolvedValue({ data: { results: [] } });
    leads.GET_Deals.mockResolvedValue({ data: { count: 0, results: [] } });
    const wrapper = await mounted();
    expect(byTestid(wrapper, "pipeline-sketch").exists()).toBe(true);
    expect(byTestid(wrapper, "pipeline-create-stages").exists()).toBe(true);
    expect(byTestid(wrapper, "deals-open").exists()).toBe(false);
    expect(byTestid(wrapper, "deals-tabs").exists()).toBe(false);
  });

  it("no deal stages: Create these stages posts the sketch and reads the stages and the list again", async () => {
    leads.GET_DealStages.mockResolvedValueOnce({ data: { results: [] } });
    leads.GET_Deals.mockResolvedValue({ data: { count: 0, results: [] } });
    leads.POST_DealStage.mockResolvedValue({ data: {} });
    const wrapper = await mounted();
    await byTestid(wrapper, "pipeline-create-stages").trigger("click");
    await flushPromises();
    expect(leads.POST_DealStage).toHaveBeenCalledTimes(5);
    expect(leads.GET_DealStages).toHaveBeenCalledTimes(2);
    expect(byTestid(wrapper, "pipeline-sketch").exists()).toBe(false);
  });
});

const table = (wrapper) => wrapper.findComponent('[data-testid="deals-table"]');
