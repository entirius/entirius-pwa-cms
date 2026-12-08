import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const leads = vi.hoisted(() => ({ GET_DealBoard: vi.fn(), POST_DealTransition: vi.fn(), POST_DealStage: vi.fn() }));
const notify = vi.hoisted(() => ({ spawnNotification: vi.fn() }));
// `settings` = write on Leads settings (Create these stages); `desktop` = the shell breakpoint (1024 px) and up
const env = vi.hoisted(() => ({ settings: true, desktop: true }));
vi.mock("@/api/leads/api", () => leads);
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => notify }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ can: (area, level) => area !== "leads.settings" || level !== "write" || env.settings }) }));
vi.mock("@/composables/useIsDesktop", async () => {
  const { ref } = await import("vue");
  return { useIsDesktop: () => ref(env.desktop) };
});
const route = vi.hoisted(() => ({ name: "LeadsDealsBoard", query: {} }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("vue-router", async (original) => ({ ...(await original()), useRoute: () => route, useRouter: () => router }));

import DealsBoard from "@/views/Leads/DealsBoard.vue";
import { byTestid, mountOutbound } from "./outboundFrame";
import { crmStubs } from "./crmFrame";

const stage = (key, kind, order) => ({ id: order, key, label: key, kind, order });
const deal = (id, stageRow) => ({ id, title: `Deal ${id}`, company: { id: 1, name: "Acme" }, owner: null, stage: stageRow, value_one_off: "100.00", currency: "PLN" });
function board() {
  const open = stage("qualified", "open", 0);
  const lost = stage("lost", "lost", 20);
  return [
    { stage: open, count: 30, totals: [{ currency: "EUR", one_off: "500.00", recurring: "0.00" }, { currency: "PLN", one_off: "12400.00", recurring: "800.00" }], deals: [deal(1, open)] },
    { stage: stage("won", "won", 10), count: 0, totals: [], deals: [] },
    { stage: lost, count: 0, totals: [], deals: [] },
  ];
}
const BasicMenu = { name: "BasicMenu", props: ["items", "label", "placement"], emits: ["select"], template: "<div><slot name='trigger' /></div>" };
const mounted = async (options = {}) => {
  const wrapper = mountOutbound(DealsBoard, { area: "leads.companies", stubs: { ...crmStubs, BasicMenu, DealDialog: true }, ...options });
  await flushPromises();
  return wrapper;
};
const column = (wrapper, key) => wrapper.findAllComponents({ name: "DealBoardColumn" }).find((c) => c.props("column").stage.key === key);
// What vuedraggable does on a drop: the card is already in the target list, then `change` says so.
function drop(wrapper, key, card) {
  const target = column(wrapper, key);
  target.props("column").deals.push(card);
  column(wrapper, "qualified").props("column").deals.splice(0, 1);
  target.findComponent({ name: "draggable" }).vm.$emit("change", { added: { element: card } });
}

// Plan 16: the deals board — totals per currency, drag and drop with the lost reason, a refused move snaps back.
describe("Leads → Deals board", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    route.query = {};
    window.localStorage.clear(); // the owner chip a test picked is remembered (00015 T1)
    Object.assign(env, { settings: true, desktop: true });
    leads.GET_DealBoard.mockImplementation(() => Promise.resolve({ data: { results: board() } })); // the server's truth, fresh each read
  });

  it("one totals line per currency, never added across; Show all past the first 25", async () => {
    const wrapper = await mounted();
    expect(leads.GET_DealBoard).toHaveBeenCalledWith({ owner: "me" });
    const lines = byTestid(column(wrapper, "qualified"), "deals-column-totals").findAll("span").map((span) => span.text());
    expect(lines).toEqual(["€500.00", "PLN\u00a012,400.00", "PLN\u00a0800.00 / month"]);
    expect(byTestid(column(wrapper, "qualified"), "deals-column-all").exists()).toBe(true);
    expect(byTestid(column(wrapper, "won"), "deals-column-all").exists()).toBe(false);
  });

  // 00015 T1: a Mine nobody chose with no deal opens the board on All and says so; a Mine the user picked stays
  it("an unchosen empty Mine falls back to All; a picked one stays", async () => {
    const empty = board().map((col) => ({ ...col, count: 0, deals: [] }));
    leads.GET_DealBoard.mockResolvedValueOnce({ data: { results: empty } });
    const wrapper = await mounted();
    expect(leads.GET_DealBoard.mock.calls).toEqual([[{ owner: "me" }], [{ owner: undefined }]]);
    expect(byTestid(wrapper, "owner-fallback").exists()).toBe(true);
    window.localStorage.setItem("leads:owner:deals-board:", "me");
    leads.GET_DealBoard.mockClear();
    leads.GET_DealBoard.mockResolvedValueOnce({ data: { results: empty } });
    const picked = await mounted();
    expect(leads.GET_DealBoard.mock.calls).toEqual([[{ owner: "me" }]]);
    expect(byTestid(picked, "owner-fallback").exists()).toBe(false);
  });

  it("the board has no Archived button, even when the backend archives deals", async () => {
    leads.GET_DealBoard.mockResolvedValue({ data: { results: board().map((col) => ({ ...col, deals: col.deals.map((d) => ({ ...d, archived_at: null })) })) } });
    expect(byTestid(await mounted(), "deals-tabs").exists()).toBe(false);
  });

  it("an empty column keeps a body that takes a drop and says it is empty", async () => {
    const wrapper = await mounted();
    const won = column(wrapper, "won");
    expect(won.findComponent({ name: "draggable" }).exists()).toBe(true);
    expect(byTestid(won, "deals-column-empty").text()).toBe("leads.deals.column_empty");
    expect(byTestid(column(wrapper, "qualified"), "deals-column-empty").exists()).toBe(false);
  });

  // N16: a card moves by "Change stage" (StageMenu), a menu of the other stages — no select with a cut stage name
  it("the card's Change stage menu lists the other stages and moves the deal", async () => {
    leads.POST_DealTransition.mockResolvedValue({ data: { ...deal(1, stage("qualified", "open", 0)), stage: stage("won", "won", 10) } });
    const wrapper = await mounted();
    const menu = column(wrapper, "qualified").findComponent({ name: "BasicMenu" });
    expect(menu.props("items").map((item) => item.key)).toEqual(["won", "lost"]);
    menu.vm.$emit("select", { key: "won" });
    await flushPromises();
    expect(leads.POST_DealTransition).toHaveBeenCalledWith(1, "won", "");
  });

  it("a move with the card's select says so in a toast", async () => {
    leads.POST_DealTransition.mockResolvedValue({ data: { ...deal(1, stage("qualified", "open", 0)), stage: stage("negotiation", "open", 5) } });
    const wrapper = await mounted();
    column(wrapper, "qualified").findComponent({ name: "DealCard" }).vm.$emit("move", column(wrapper, "qualified").props("column").deals[0], "negotiation");
    await flushPromises();
    expect(notify.spawnNotification).toHaveBeenCalledWith({ msg: "Deal moved to negotiation", type: "positive" });
  });

  it("a drop on a lost column asks the reason first; Cancel snaps the card back", async () => {
    const wrapper = await mounted();
    const card = column(wrapper, "qualified").props("column").deals[0];
    drop(wrapper, "lost", card);
    await flushPromises();
    expect(byTestid(wrapper, "deal-lost-dialog").exists()).toBe(true);
    expect(leads.POST_DealTransition).not.toHaveBeenCalled();
    wrapper.findComponent({ name: "LostReasonDialog" }).vm.$emit("cancel");
    await flushPromises();
    // N15: the board reads itself again — the card is where the server has it, on freshly mounted lists
    expect(leads.GET_DealBoard).toHaveBeenCalledTimes(2);
    expect(column(wrapper, "lost").props("column").deals).toHaveLength(0);
    expect(column(wrapper, "qualified").props("column").deals.map((row) => row.id)).toEqual([1]);
  });

  it("a refused move snaps back with the API message", async () => {
    leads.POST_DealTransition.mockRejectedValue({ response: { data: { detail: "Not allowed" } } });
    const wrapper = await mounted();
    drop(wrapper, "won", column(wrapper, "qualified").props("column").deals[0]);
    await flushPromises();
    expect(leads.POST_DealTransition).toHaveBeenCalledWith(1, "won", "");
    expect(column(wrapper, "won").props("column").deals).toHaveLength(0);
    expect(column(wrapper, "qualified").props("column").deals).toHaveLength(1);
    expect(notify.spawnNotification).toHaveBeenCalledWith(expect.objectContaining({ msg: "Not allowed", type: "negative" }));
  });

  it("read-only users cannot drag and get no Open deal", async () => {
    const wrapper = await mounted({ write: false });
    const lists = wrapper.findAllComponents({ name: "draggable" });
    expect(lists.length).toBe(3);
    lists.forEach((list) => expect(list.vm.$attrs.disabled).toBe(true));
    expect(byTestid(wrapper, "deals-open").exists()).toBe(false);
    // U18: a read-only role owns no deal — the board reads them all
    expect(leads.GET_DealBoard).toHaveBeenCalledWith({ owner: undefined });
  });

  it("without a won or a lost stage the board says deals cannot be closed", async () => {
    leads.GET_DealBoard.mockResolvedValue({ data: { results: board().slice(0, 2) } });
    const wrapper = await mounted();
    expect(byTestid(wrapper, "deals-cannot-close").exists()).toBe(true);
  });

  it("a failed first read shows an error with Try again (no blank page); the retry reads the board", async () => {
    leads.GET_DealBoard.mockRejectedValueOnce({ response: { status: 500 } });
    const wrapper = await mounted();
    expect(byTestid(wrapper, "pipeline-load-error").exists()).toBe(true);
    expect(byTestid(wrapper, "pipeline-sketch").exists()).toBe(false);
    await byTestid(wrapper, "pipeline-retry").trigger("click");
    await flushPromises();
    expect(leads.GET_DealBoard).toHaveBeenCalledTimes(2);
    expect(byTestid(wrapper, "pipeline-load-error").exists()).toBe(false);
    expect(wrapper.findAllComponents({ name: "DealBoardColumn" })).toHaveLength(3);
  });

  it("a failed later read keeps the board and says so in a toast", async () => {
    const wrapper = await mounted();
    leads.POST_DealTransition.mockRejectedValue({ response: { data: { detail: "Not allowed" } } });
    leads.GET_DealBoard.mockRejectedValueOnce({ response: { data: { detail: "Down" } } });
    drop(wrapper, "won", column(wrapper, "qualified").props("column").deals[0]);
    await flushPromises();
    expect(leads.GET_DealBoard).toHaveBeenCalledTimes(2);
    expect(wrapper.findAllComponents({ name: "DealBoardColumn" })).toHaveLength(3);
    expect(byTestid(wrapper, "pipeline-load-error").exists()).toBe(false);
    expect(notify.spawnNotification).toHaveBeenCalledWith(expect.objectContaining({ msg: "Down", type: "negative" }));
  });

  it("won and lost columns colour their label (the sketch's colours)", async () => {
    const wrapper = await mounted();
    expect(column(wrapper, "won").classes()).toContain("column--won");
    expect(byTestid(column(wrapper, "won"), "deals-column-count").exists()).toBe(true);
    expect(column(wrapper, "won").find(".column__label").text()).toBe("won");
  });

  it("Lejek: the open deals' count and sums in the toolbar, the switch opens the list with the owner chip", async () => {
    const wrapper = await mounted();
    expect(wrapper.find("h1").text()).toBe("leads.pipeline.title");
    expect(byTestid(wrapper, "pipeline-summary").text()).toBe("Open: 30 · €500.00 · PLN\u00a012,400.00 · PLN\u00a0800.00 / month");
    wrapper.findComponent('[data-testid="pipeline-view-switch"]').vm.$emit("update:modelValue", "list");
    expect(router.push).toHaveBeenCalledWith({ name: "LeadsDeals", query: { owner: "me" } });
  });
});

// Lejek's empty states: (A) no deal stages = a sketch of five, (B) stages without a deal = the columns at zero.
describe("Leads → Lejek empty", () => {
  const sketchKeys = (wrapper) => byTestid(wrapper, "pipeline-sketch").findAll("li").map((item) => item.attributes("data-stage"));

  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    route.query = {};
    Object.assign(env, { settings: true, desktop: true });
    leads.GET_DealBoard.mockResolvedValue({ data: { results: [] } });
    leads.POST_DealStage.mockResolvedValue({ data: {} });
  });

  it("A: no stages shows the sketch and Create these stages, no deal action and no filters", async () => {
    const wrapper = await mounted();
    expect(sketchKeys(wrapper)).toEqual(["new", "offer", "negotiation", "won", "lost"]);
    expect(byTestid(wrapper, "pipeline-sketch-caption").text()).toBe("leads.pipeline.sketch_caption");
    expect(byTestid(wrapper, "pipeline-create-stages").exists()).toBe(true);
    expect(byTestid(wrapper, "deals-open").exists()).toBe(false);
    expect(byTestid(wrapper, "pipeline-summary").exists()).toBe(false);
    expect(byTestid(wrapper, "deals-no-stages").exists()).toBe(false);
  });

  it("A without write on Leads settings: the same sketch, the administrator sets the stages, no button", async () => {
    env.settings = false;
    const wrapper = await mounted();
    expect(sketchKeys(wrapper)).toHaveLength(5);
    expect(byTestid(wrapper, "pipeline-sketch-caption").text()).toBe("leads.pipeline.sketch_admin");
    expect(byTestid(wrapper, "pipeline-create-stages").exists()).toBe(false);
  });

  it("A: Create these stages posts five stages in order, won and lost last, then reads the board", async () => {
    const wrapper = await mounted();
    await byTestid(wrapper, "pipeline-create-stages").trigger("click");
    await flushPromises();
    expect(leads.POST_DealStage.mock.calls.map(([body]) => [body.key, body.kind, body.order])).toEqual([
      ["new", "open", 0],
      ["offer", "open", 10],
      ["negotiation", "open", 20],
      ["won", "won", 30],
      ["lost", "lost", 40],
    ]);
    expect(leads.POST_DealStage.mock.calls[0][0].label).toBe("New");
    expect(leads.GET_DealBoard).toHaveBeenCalledTimes(2);
  });

  it("A: a refusal half way stops the run, says so and shows the stages that exist", async () => {
    leads.POST_DealStage.mockResolvedValueOnce({ data: {} }).mockRejectedValueOnce({ response: { data: { detail: "Taken" } } });
    const wrapper = await mounted();
    leads.GET_DealBoard.mockResolvedValue({ data: { results: [{ stage: stage("new", "open", 0), count: 0, totals: [], deals: [] }] } });
    await byTestid(wrapper, "pipeline-create-stages").trigger("click");
    await flushPromises();
    expect(leads.POST_DealStage).toHaveBeenCalledTimes(2);
    expect(notify.spawnNotification).toHaveBeenCalledWith(expect.objectContaining({ msg: "Taken", type: "negative" }));
    expect(byTestid(wrapper, "pipeline-sketch").exists()).toBe(false);
    expect(wrapper.findAllComponents({ name: "DealBoardColumn" })).toHaveLength(1);
  });

  it("B: stages without a deal stand at zero, + Add deal only in the first column opens the deal dialog", async () => {
    leads.GET_DealBoard.mockResolvedValue({ data: { results: board().map((col) => ({ ...col, count: 0, totals: [], deals: [] })) } });
    const wrapper = await mounted();
    const columns = wrapper.findAllComponents({ name: "DealBoardColumn" });
    expect(columns.map((col) => byTestid(col, "deals-column-totals").text())).toEqual(["0", "", ""]);
    expect(columns.map((col) => byTestid(col, "pipeline-add-deal").exists())).toEqual([true, false, false]);
    expect(byTestid(columns[1], "deals-column-empty").exists()).toBe(true);
    expect(byTestid(wrapper, "pipeline-summary").text()).toBe("Open: 0");
    await byTestid(columns[0], "pipeline-add-deal").trigger("click");
    expect(wrapper.findComponent({ name: "DealDialog" }).props("open")).toBe(true);
  });

  it("B read-only: the columns at zero without + Add deal", async () => {
    leads.GET_DealBoard.mockResolvedValue({ data: { results: board().map((col) => ({ ...col, count: 0, totals: [], deals: [] })) } });
    const wrapper = await mounted({ write: false });
    expect(byTestid(wrapper, "pipeline-add-deal").exists()).toBe(false);
  });
});

// Lejek on a phone (below 1024 px): stage chips with counts, the picked stage's cards, no drag.
describe("Leads → Lejek on a phone", () => {
  const chips = (wrapper) => wrapper.findAll('[data-testid="pipeline-stage-chip"]');

  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    route.query = {};
    Object.assign(env, { settings: true, desktop: false });
    leads.GET_DealBoard.mockImplementation(() => Promise.resolve({ data: { results: board() } }));
  });

  it("one chip per stage with its count; the first stage with deals is picked, a tap picks another", async () => {
    const wrapper = await mounted();
    expect(wrapper.findComponent({ name: "draggable" }).exists()).toBe(false);
    expect(chips(wrapper).map((chip) => [chip.attributes("data-stage"), chip.text()])).toEqual([["qualified", "qualified 30"], ["won", "won 0"], ["lost", "lost 0"]]);
    expect(chips(wrapper)[0].attributes("data-active")).toBe("true");
    expect(byTestid(wrapper, "pipeline-stage-deals").findAll('[data-testid="deal-card"]')).toHaveLength(1);
    await chips(wrapper)[1].trigger("click");
    expect(chips(wrapper)[1].attributes("data-active")).toBe("true");
    expect(byTestid(wrapper, "pipeline-stage-deals").attributes("data-stage")).toBe("won");
    expect(byTestid(wrapper, "deals-column-empty").exists()).toBe(true);
  });

  it("the picked stage stays after a reload, even when its last card moved away", async () => {
    leads.POST_DealTransition.mockResolvedValue({ data: { ...deal(1, stage("qualified", "open", 0)), stage: stage("won", "won", 10) } });
    const wrapper = await mounted();
    expect(byTestid(wrapper, "pipeline-stage-deals").attributes("data-stage")).toBe("qualified");
    const moved = board();
    moved[1] = { ...moved[1], count: 1, deals: [deal(1, moved[1].stage)] };
    moved[0] = { ...moved[0], count: 0, deals: [] };
    leads.GET_DealBoard.mockImplementation(() => Promise.resolve({ data: { results: moved } }));
    byTestid(wrapper, "pipeline-stage-deals").findComponent({ name: "BasicMenu" }).vm.$emit("select", { key: "won" });
    await flushPromises();
    expect(leads.GET_DealBoard).toHaveBeenCalledTimes(2);
    expect(byTestid(wrapper, "pipeline-stage-deals").attributes("data-stage")).toBe("qualified");
    expect(chips(wrapper)[0].attributes("data-active")).toBe("true");
  });

  it("a card's Change stage menu moves the deal", async () => {
    leads.POST_DealTransition.mockResolvedValue({ data: { ...deal(1, stage("qualified", "open", 0)), stage: stage("won", "won", 10) } });
    const wrapper = await mounted();
    byTestid(wrapper, "pipeline-stage-deals").findComponent({ name: "BasicMenu" }).vm.$emit("select", { key: "won" });
    await flushPromises();
    expect(leads.POST_DealTransition).toHaveBeenCalledWith(1, "won", "");
  });

  it("B: chips at zero and + Add deal under them", async () => {
    leads.GET_DealBoard.mockResolvedValue({ data: { results: board().map((col) => ({ ...col, count: 0, totals: [], deals: [] })) } });
    const wrapper = await mounted();
    expect(chips(wrapper).map((chip) => chip.text())).toEqual(["qualified 0", "won 0", "lost 0"]);
    expect(byTestid(wrapper, "pipeline-add-deal").exists()).toBe(true);
  });

  it("A: the sketch shows on a phone too, its stages as disabled chips", async () => {
    leads.GET_DealBoard.mockResolvedValue({ data: { results: [] } });
    const wrapper = await mounted();
    const sketchChips = byTestid(wrapper, "pipeline-sketch").findAll(".filter-chip-row [data-stage]");
    expect(sketchChips.map((chip) => chip.attributes("data-stage"))).toEqual(["new", "offer", "negotiation", "won", "lost"]);
    sketchChips.forEach((chip) => expect(chip.attributes("disabled")).toBeDefined());
  });
});
