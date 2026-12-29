import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const leads = vi.hoisted(() => ({
  GET_Companies: vi.fn(),
  GET_Stages: vi.fn(() => Promise.resolve({ data: { results: [{ key: "new", label: "New" }] } })),
  GET_LeadTypes: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  GET_Attributes: vi.fn(() => Promise.resolve({ data: { results: [{ key: "platform", kind: "select", label: "Platform", order: 0, show_in_list: true, is_active: true, options: [{ value: "m2", label: "Magento" }] }] } })),
  GET_Funnel: vi.fn(() => Promise.resolve({ data: { origins: [{ origin: "fair", companies: 2 }] } })),
  GET_AssignableUsers: vi.fn(() => Promise.resolve([{ id: 7, username: "anna", name: "Anna" }])),
  POST_AssignOwner: vi.fn(() => Promise.resolve({ data: { updated: 2 } })),
  POST_CompaniesAttribute: vi.fn(() => Promise.resolve({ data: { updated: 2 } })),
  // F12: an older backend has no retention endpoint (404): no filter, no notice
  GET_RetentionNextBatch: vi.fn(() => Promise.reject({ httpStatus: 404 })),
}));
const crm = vi.hoisted(() => ({ on: true }));
vi.mock("@/api/leads/api", () => leads);
const notify = vi.hoisted(() => ({ spawnNotification: vi.fn() }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => notify }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleAtLeast: () => crm.on }) }));
const route = vi.hoisted(() => ({ name: "LeadsCompanies", query: {} }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("vue-router", async (original) => ({ ...(await original()), useRoute: () => route, useRouter: () => router }));

import { t } from "@/i18n";
import CompanyList from "@/views/Leads/CompanyList.vue";
import { setControl } from "./leadsFrame";
import { byTestid, mountOutbound } from "./outboundFrame";
import { crmStubs } from "./crmFrame";

const company = (id, extra = {}) => ({ id, name: `Shop ${id}`, domain: `shop${id}.test`, stage: { key: "new", label: "New", kind: "open" }, owner: null, attributes: { platform: "m2" }, score_segment: "S2", score_points: 40, ...extra });
const mounted = async (options = {}) => {
  const wrapper = mountOutbound(CompanyList, { area: "leads.companies", stubs: crmStubs, ...options });
  await flushPromises();
  return wrapper;
};

// Plan 15: Companies — the full list, its state in the URL.
describe("Leads → Companies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    window.localStorage.clear(); // the owner chip a test picked is remembered (00015 T1)
    crm.on = true;
    route.query = {};
    leads.GET_Companies.mockResolvedValue({ data: { count: 45, results: [company(1), company(2, { do_not_contact: true })] } });
  });

  it("asks one server page with Mine as the default owner and the newest activity first", async () => {
    const wrapper = await mounted();
    expect(byTestid(wrapper, "companies-owner-mine").attributes("data-active")).toBe("true");
    expect(leads.GET_Companies).toHaveBeenCalledWith({ owner: "me", sort: "-last_activity_at", page: 1, page_size: 20 });
    expect(wrapper.findAll('[data-testid="companies-item"]')).toHaveLength(2);
    expect(wrapper.findComponent({ name: "Pagination" }).props("pages")).toBe(3);
  });

  // U18: a read-only role (viewer) owns no company — the list opens on All; its pick in the URL still wins
  it("read-only: the default owner is All, an owner in the URL still wins", async () => {
    const wrapper = await mounted({ write: false });
    expect(byTestid(wrapper, "companies-owner-all").attributes("data-active")).toBe("true");
    expect(leads.GET_Companies).toHaveBeenCalledWith({ sort: "-last_activity_at", page: 1, page_size: 20 });
    route.query = { owner: "me" };
    leads.GET_Companies.mockClear();
    const mine = await mounted({ write: false });
    expect(byTestid(mine, "companies-owner-mine").attributes("data-active")).toBe("true");
    expect(leads.GET_Companies).toHaveBeenCalledWith({ owner: "me", sort: "-last_activity_at", page: 1, page_size: 20 });
  });

  it("reads the filters from the URL and writes every change back to it", async () => {
    route.query = { owner: "all", stage: "new", "attr.platform": "m2", page: "2" };
    const wrapper = await mounted();
    expect(leads.GET_Companies).toHaveBeenCalledWith({ stage: "new", "attr.platform": "m2", page: 2, sort: "-last_activity_at", page_size: 20 });
    setControl(wrapper, "companies-filter-segment", "S1");
    expect(router.replace).toHaveBeenLastCalledWith({ query: { owner: "all", stage: "new", "attr.platform": "m2", segment: "S1" } });
    await byTestid(wrapper, "companies-owner-none").trigger("click");
    expect(router.replace.mock.lastCall[0].query.owner).toBe("none");
  });

  // P4 (walk 3): the Company type column names the type; a company without one reads "Unknown", muted, never clipped
  it("a company without a type reads Unknown, muted", async () => {
    leads.GET_Companies.mockResolvedValue({ data: { count: 1, results: [company(1, { lead_type: "UNKNOWN" })] } });
    const wrapper = await mounted();
    const table = wrapper.findComponent('[data-testid="companies-table"]');
    expect(table.props("rows")[0].lead_type).toBe("Unknown");
    expect(table.props("columns").find((column) => column.key === "lead_type")).toMatchObject({ width: "max-content", truncate: false });
  });

  it("sorts only by the allowlisted keys", async () => {
    const wrapper = await mounted();
    const table = wrapper.findComponent('[data-testid="companies-table"]');
    table.vm.$emit("sort", { key: "score", direction: "desc" });
    expect(router.replace.mock.lastCall[0].query.sort).toBe("-score_points");
    table.vm.$emit("sort", { key: "name", direction: "asc" });
    expect(router.replace.mock.lastCall[0].query.sort).toBeUndefined();
  });

  it("assigns the selected companies to an owner in bulk", async () => {
    const wrapper = await mounted();
    wrapper.findComponent('[data-testid="companies-table"]').vm.$emit("select", [company(1), company(2)]);
    await flushPromises();
    wrapper.findComponent('[data-testid="companies-bulk"]').vm.$emit("action", "assign", "7");
    await flushPromises();
    expect(leads.POST_AssignOwner).toHaveBeenCalledWith([1, 2], 7);
  });

  // The generic bulk action: one attribute definition of the company, its value in the input of its kind, or clear.
  it("sets one attribute on the selected companies in bulk, or clears it", async () => {
    const wrapper = await mounted();
    wrapper.findComponent('[data-testid="companies-table"]').vm.$emit("select", [company(1), company(2)]);
    await flushPromises();
    const bar = wrapper.findComponent('[data-testid="companies-bulk"]');
    const action = bar.props("actions").find((entry) => entry.key === "attribute");
    expect(action.options).toEqual([{ value: "platform", label: "Platform" }]);
    bar.vm.$emit("action", "attribute", "platform");
    await flushPromises();
    const modal = wrapper.findComponent({ name: "CompanyAttributeDialog" }).findComponent({ name: "BasicModal" });
    expect(modal.props("open")).toBe(true);
    wrapper.findComponent({ name: "CustomFields" }).vm.$emit("update:modelValue", { platform: "m2" });
    await flushPromises();
    modal.props("actions").find((entry) => entry.key === "apply").onClick();
    await flushPromises();
    expect(leads.POST_CompaniesAttribute).toHaveBeenCalledWith([1, 2], "platform", "m2");
    expect(leads.POST_AssignOwner).not.toHaveBeenCalled();
    wrapper.findComponent('[data-testid="companies-table"]').vm.$emit("select", [company(1)]);
    await flushPromises();
    wrapper.findComponent('[data-testid="companies-bulk"]').vm.$emit("action", "attribute", "platform");
    await flushPromises();
    wrapper.findComponent({ name: "CompanyAttributeDialog" }).findComponent({ name: "BasicModal" }).props("actions").find((entry) => entry.key === "clear").onClick();
    await flushPromises();
    expect(leads.POST_CompaniesAttribute).toHaveBeenLastCalledWith([1], "platform", null);
  });

  it("Apply without a value asks for one and calls nothing", async () => {
    const wrapper = await mounted();
    wrapper.findComponent('[data-testid="companies-table"]').vm.$emit("select", [company(1)]);
    await flushPromises();
    wrapper.findComponent('[data-testid="companies-bulk"]').vm.$emit("action", "attribute", "platform");
    await flushPromises();
    wrapper.findComponent({ name: "CompanyAttributeDialog" }).findComponent({ name: "BasicModal" }).props("actions").find((entry) => entry.key === "apply").onClick();
    await flushPromises();
    expect(leads.POST_CompaniesAttribute).not.toHaveBeenCalled();
    expect(wrapper.findComponent({ name: "CustomFields" }).props("errors").platform).toBeTruthy();
  });

  it("a channel without company attributes has no Set attribute", async () => {
    leads.GET_Attributes.mockResolvedValueOnce({ data: { results: [] } });
    const wrapper = await mounted();
    wrapper.findComponent('[data-testid="companies-table"]').vm.$emit("select", [company(1)]);
    await flushPromises();
    expect(wrapper.findComponent('[data-testid="companies-bulk"]').props("actions").map((action) => action.key)).toEqual(["assign"]);
  });

  // 00015 T1: an unchosen Mine that comes back empty opens the list on All; a filter or a picked chip keeps Mine
  it("an unchosen empty Mine falls back to All with a line saying so", async () => {
    leads.GET_Companies.mockResolvedValueOnce({ data: { count: 0, results: [] } });
    const wrapper = await mounted();
    expect(leads.GET_Companies.mock.calls.map((call) => call[0].owner)).toEqual(["me", undefined]);
    expect(byTestid(wrapper, "owner-fallback").exists()).toBe(true);
    expect(byTestid(wrapper, "companies-owner-all").attributes("data-active")).toBe("true");
    await byTestid(wrapper, "companies-owner-mine").trigger("click");
    expect(window.localStorage.getItem("leads:owner:companies:")).toBe("me");
    route.query = { stage: "new" };
    leads.GET_Companies.mockClear();
    leads.GET_Companies.mockResolvedValueOnce({ data: { count: 0, results: [] } });
    await mounted();
    expect(leads.GET_Companies).toHaveBeenCalledTimes(1);
  });

  // 00015 T2: a ticked page offers every matching company; the bulk calls then send the filter and the count seen
  it("Select all matching sends the list's filter and count; a 409 says the list changed and reads it again", async () => {
    route.query = { owner: "none", stage: "new" };
    const modes = { contact_mode: "personal" }; // bulk by filter came to leads with the contact modes
    leads.GET_Companies.mockResolvedValue({ data: { count: 45, results: [company(1, modes), company(2, modes)] } });
    const wrapper = await mounted();
    wrapper.findComponent('[data-testid="companies-table"]').vm.$emit("select", [company(1), company(2)]);
    await flushPromises();
    const bar = () => wrapper.findComponent('[data-testid="companies-bulk"]');
    expect(bar().props()).toMatchObject({ count: 2, total: 45, pageCount: 2, allMatching: false });
    bar().vm.$emit("update:allMatching", true);
    await flushPromises();
    expect(bar().props("count")).toBe(45);
    bar().vm.$emit("action", "assign", "7");
    await flushPromises();
    expect(leads.POST_AssignOwner).toHaveBeenCalledWith({ filter: { owner: "none", stage: "new" }, expected_count: 45 }, 7);
    wrapper.findComponent('[data-testid="companies-table"]').vm.$emit("select", [company(1), company(2)]);
    await flushPromises();
    bar().vm.$emit("update:allMatching", true);
    leads.POST_AssignOwner.mockRejectedValueOnce({ httpStatus: 409, error: "count_changed" });
    leads.GET_Companies.mockClear();
    bar().vm.$emit("action", "assign", "none");
    await flushPromises();
    expect(notify.spawnNotification).toHaveBeenCalledWith({ msg: t("leads.companies.bulk_changed", { count: 45 }), type: "warning" });
    // the list again, then the new selection's token (the next try is against them)
    expect(leads.GET_Companies.mock.calls.map(([query]) => Boolean(query.selection_token))).toEqual([false, true]);
  });

  // leads 0.5.1 takes `company_ids` only: a body with `filter` is a 400
  it("an older leads (companies without a contact mode) gets no Select all matching", async () => {
    const wrapper = await mounted();
    wrapper.findComponent('[data-testid="companies-table"]').vm.$emit("select", [company(1), company(2)]);
    await flushPromises();
    expect(wrapper.findComponent('[data-testid="companies-bulk"]').props("total")).toBe(null);
  });

  it("a bulk answer names the unchanged companies, and the bar holds its actions while the call runs", async () => {
    route.query = { owner: "all" };
    let answer;
    leads.POST_AssignOwner.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const wrapper = await mounted();
    wrapper.findComponent('[data-testid="companies-table"]').vm.$emit("select", [company(1), company(2)]);
    await flushPromises();
    const bar = () => wrapper.findComponent('[data-testid="companies-bulk"]');
    bar().vm.$emit("action", "assign", "7");
    await flushPromises();
    expect(bar().props("busy")).toBe(true);
    bar().vm.$emit("action", "assign", "7"); // a second click while it runs sends nothing
    expect(leads.POST_AssignOwner).toHaveBeenCalledTimes(1);
    answer({ data: { updated: 1, skipped: 1 } });
    await flushPromises();
    expect(notify.spawnNotification).toHaveBeenCalledWith({ msg: `${t("leads.companies.assigned_one", { count: 1, name: "Anna" })} ${t("leads.companies.bulk_skipped", { count: 1 })}`, type: "positive" });
  });

  // F12: the filter of the companies due for anonymisation and the line about the next run
  it("retention: the filter and the notice of the next anonymisation run", async () => {
    leads.GET_RetentionNextBatch.mockResolvedValue({ data: { date: "2099-01-05", cadence: "monthly", retention_days: 730, contacts: 12, companies: 5 } });
    route.query = { owner: "all" };
    let wrapper = await mounted();
    expect(wrapper.find('[data-testid="retention-notice"]').exists()).toBe(false); // far away: only with the filter
    wrapper.findComponent('[data-testid="companies-filter-retention"]').vm.$emit("update:modelValue", true);
    expect(router.replace).toHaveBeenLastCalledWith({ query: { owner: "all", retention_due: "true" } });
    route.query = { owner: "all", retention_due: "true" };
    wrapper = await mounted();
    expect(byTestid(wrapper, "retention-notice").text()).toContain("leads.retention.notice_many");
    expect(leads.GET_Companies).toHaveBeenLastCalledWith(expect.objectContaining({ retention_due: "true" }));
    leads.GET_RetentionNextBatch.mockResolvedValue({ data: { date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), contacts: 1, companies: 1 } });
    route.query = { owner: "all" };
    wrapper = await mounted();
    expect(byTestid(wrapper, "retention-notice").text()).toContain("leads.retention.notice_one"); // within 14 days: always
  });

  it("filters with no match offer Clear filters", async () => {
    route.query = { owner: "all", stage: "new" };
    leads.GET_Companies.mockResolvedValue({ data: { count: 0, results: [] } });
    const wrapper = await mounted();
    await byTestid(wrapper, "companies-clear-filters").trigger("click");
    expect(router.replace).toHaveBeenCalledWith({ query: { owner: "all" } });
  });

  it("read-only: no Add, no selection; an older backend: no owner chips", async () => {
    const readonly = await mounted({ write: false });
    expect(byTestid(readonly, "companies-add").exists()).toBe(false);
    expect(readonly.findComponent('[data-testid="companies-table"]').props("selectable")).toBe(false);
    crm.on = false;
    const old = await mounted();
    expect(byTestid(old, "companies-owner-mine").exists()).toBe(false);
    expect(leads.GET_Companies).toHaveBeenLastCalledWith({ sort: "-last_activity_at", page: 1, page_size: 20 });
  });

  // Acceptance m15: a column empty on every row of the page is not drawn.
  it("hides Score and Origin when no row of the page has one", async () => {
    const keys = (wrapper) => wrapper.findComponent('[data-testid="companies-table"]').props("columns").map((column) => column.key);
    expect(keys(await mounted())).toContain("score");
    leads.GET_Companies.mockResolvedValue({ data: { count: 1, results: [company(1, { score_segment: null, score_points: null, origin: "" })] } });
    const empty = keys(await mounted());
    expect(empty).not.toContain("score");
    expect(empty).not.toContain("origin");
    expect(empty).toContain("stage");
  });
});
