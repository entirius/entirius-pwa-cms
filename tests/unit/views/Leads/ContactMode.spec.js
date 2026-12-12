import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises, enableAutoUnmount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const FACTS = { data: { results: [{ name: "stage", kind: "select" }, { name: "contact_mode", kind: "select" }, { name: "phones_count", kind: "number" }] } };
const leads = vi.hoisted(() => ({
  GET_Companies: vi.fn(),
  GET_Company: vi.fn(),
  PATCH_Company: vi.fn(),
  GET_Fields: vi.fn(),
  GET_Stages: vi.fn(() => Promise.resolve({ data: { results: [{ key: "new", label: "New", id: 1 }] } })),
  GET_LeadTypes: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  GET_Attributes: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  GET_Funnel: vi.fn(() => Promise.resolve({ data: { origins: [] } })),
  GET_AssignableUsers: vi.fn(() => Promise.resolve([])),
  POST_AssignOwner: vi.fn(),
  POST_CompaniesAttribute: vi.fn(),
  POST_CompaniesContactMode: vi.fn(() => Promise.resolve({ data: { updated: 2 } })),
  POST_Transition: vi.fn(),
  GET_RetentionNextBatch: vi.fn(() => Promise.reject({ httpStatus: 404 })),
}));
vi.mock("@/api/leads/api", () => leads);
vi.mock("@/api/todo/api", () => ({ GET_Tasks: () => Promise.resolve({ data: { count: 0, results: [] } }) }));
vi.mock("@/api/communicator/api", () => ({ GET_Templates: vi.fn() }));
const notify = vi.hoisted(() => ({ spawnNotification: vi.fn() }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => notify }));
vi.mock("@/stores/munin", () => ({
  useMuninStore: () => ({ isModuleAtLeast: () => true, isModuleEnabled: () => true, isModuleInstalled: () => false }),
}));
const route = vi.hoisted(() => ({ name: "LeadsCompanies", params: { id: "7" }, query: {} }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), options: { history: { state: {} } } }));
vi.mock("vue-router", async (original) => ({ ...(await original()), useRoute: () => route, useRouter: () => router }));

import { t } from "@/i18n";
import Company from "@/views/Leads/Company.vue";
import CompanyList from "@/views/Leads/CompanyList.vue";
import { contactModeEffect, resetContactModeProbe } from "@/utils/contactMode";
import { activityText } from "@/utils/leadsLabels";
import { control, leadsFrame, setControl } from "./leadsFrame";
import { byTestid, mountOutbound } from "./outboundFrame";
import { crmStubs } from "./crmFrame";

enableAutoUnmount(afterEach);

const company = (id, extra = {}) => ({
  id,
  name: `Shop ${id}`,
  domain: `shop${id}.test`,
  stage: { key: "new", label: "New", kind: "open" },
  owner: null,
  attributes: {},
  contact_mode: "personal",
  contact_mode_changed_at: null,
  phone: "",
  ...extra,
});
const mountList = async () => {
  const wrapper = mountOutbound(CompanyList, { area: "leads.companies", stubs: crmStubs });
  await flushPromises();
  return wrapper;
};
const table = (wrapper) => wrapper.findComponent('[data-testid="companies-table"]');
const columnKeys = (wrapper) => table(wrapper).props("columns").map((column) => column.key);

beforeEach(() => {
  vi.clearAllMocks();
  setActivePinia(createPinia());
  resetContactModeProbe();
  route.name = "LeadsCompanies";
  route.query = {};
  leads.GET_Fields.mockResolvedValue(FACTS);
});

// Sales funnel F1: what a change of the mode does is said before it is made.
describe("contact mode effect", () => {
  it.each([
    ["ai", "personal", "effect_to_ai"],
    ["phone", "ai", "effect_from_ai"],
    ["personal", "phone", "effect_person"],
    ["phone", null, "effect_bulk_away"],
    ["ai", null, "effect_to_ai"],
  ])("to %s from %s says %s", (to, from, key) => {
    expect(contactModeEffect(to, from)).toBe(t(`leads.contact_mode.${key}`));
  });

  it("the company timeline reads the mode events in words", () => {
    expect(activityText({ kind: "note", data: { event: "contact_mode_changed", from: "personal", to: "ai" } })).toBe("Contact mode: Personal → AI");
    expect(activityText({ kind: "note", data: { event: "automation_stopped", sequences_stopped: 1, drafts_withdrawn: 2 } })).toBe(
      "Automation stopped: 1 sequences, 2 drafts withdrawn"
    );
    expect(activityText({ kind: "rule", data: { event: "handover_skipped", reason: "no_rule" } })).toContain("no active rule");
    expect(activityText({ kind: "blocked", message: "blocked: contact_mode" })).toContain("not in AI mode");
  });
});

describe("Companies — contact mode and phone (F1, F3)", () => {
  beforeEach(() => {
    leads.GET_Companies.mockResolvedValue({
      data: { count: 2, results: [company(1, { contact_mode: "ai", phone: "+48 600 100 200" }), company(2)] },
    });
  });

  it("shows the mode column, the phone column (a line under the name on a phone) and both filters", async () => {
    const wrapper = await mountList();
    expect(columnKeys(wrapper)).toEqual(expect.arrayContaining(["contact_mode", "phone"]));
    const phone = table(wrapper).props("columns").find((column) => column.key === "phone");
    expect(phone.mobile).toBe("sub");
    expect(byTestid(wrapper, "companies-filter-mode").exists()).toBe(true);
    expect(byTestid(wrapper, "companies-filter-phone").exists()).toBe(true);
    expect(wrapper.find('[data-testid="phone-number-value"]').text()).toBe("+48 600 100 200");
  });

  it("writes the filters to the URL: modes comma-joined, has_phone as a flag", async () => {
    const wrapper = await mountList();
    setControl(wrapper, "companies-filter-mode", ["ai", "phone"]);
    expect(router.replace.mock.lastCall[0].query.contact_mode).toBe("ai,phone");
    control(wrapper, "companies-filter-phone").vm.$emit("update:modelValue", true);
    expect(router.replace.mock.lastCall[0].query.has_phone).toBe("true");
  });

  it("reads the filters from the URL into the request", async () => {
    route.query = { owner: "all", contact_mode: "phone", has_phone: "true" };
    await mountList();
    expect(leads.GET_Companies).toHaveBeenCalledWith(expect.objectContaining({ contact_mode: "phone", has_phone: "true" }));
  });

  it("changes the mode of the selection after a confirmation that says what it does", async () => {
    const wrapper = await mountList();
    table(wrapper).vm.$emit("select", [company(1, { contact_mode: "ai" }), company(2, { contact_mode: "ai" })]);
    await flushPromises();
    const bar = wrapper.findComponent('[data-testid="companies-bulk"]');
    expect(bar.props("actions").find((action) => action.key === "contact_mode").options.map((option) => option.value)).toEqual(["phone", "ai", "personal"]);
    bar.vm.$emit("action", "contact_mode", "phone");
    await flushPromises();
    expect(leads.POST_CompaniesContactMode).not.toHaveBeenCalled();
    const dialog = wrapper.findComponent({ name: "ConfirmDialog" });
    expect(dialog.props("message")).toBe(t("leads.contact_mode.effect_from_ai"));
    dialog.vm.$emit("confirm");
    await flushPromises();
    expect(leads.POST_CompaniesContactMode).toHaveBeenCalledWith([1, 2], "phone");
    expect(notify.spawnNotification).toHaveBeenCalledWith({ msg: "2 companies changed to Phone.", type: "positive" });
  });

  it("an older backend (no mode among the facts, none on the rows) has no mode column, filters or bulk change", async () => {
    leads.GET_Fields.mockResolvedValue({ data: { results: [{ name: "stage" }] } });
    leads.GET_Companies.mockResolvedValue({ data: { count: 1, results: [{ ...company(1), contact_mode: undefined, phone: undefined }].map(({ contact_mode, phone, ...rest }) => rest) } });
    const wrapper = await mountList();
    expect(columnKeys(wrapper)).not.toContain("contact_mode");
    expect(columnKeys(wrapper)).not.toContain("phone");
    expect(byTestid(wrapper, "companies-filter-mode").exists()).toBe(false);
  });
});

describe("Company card — contact mode (F1)", () => {
  const mountCard = async () => {
    const stubs = {
      ...leadsFrame.stubs, CompanyActions: true, Thread: true, OverviewTab: true, IntelTab: true, ContactsTab: true,
      CompanyDetails: true, ScoreCard: true, TasksTab: true, ComposeDialog: true, AiToolboxHint: true,
      EmptyState: { props: ["title"], template: "<div>{{ title }}<slot /></div>" }, RouterLink: true,
    };
    const wrapper = mount(Company, { global: { components: leadsFrame.components, stubs } });
    await flushPromises();
    return wrapper;
  };

  beforeEach(() => {
    route.name = "LeadsThread";
    leads.GET_Company.mockResolvedValue({ data: { ...company(7), stage: { key: "new" }, contacts: [], activities: [] } });
  });

  it("asks before the change, says what it does, and patches only on confirm", async () => {
    leads.PATCH_Company.mockResolvedValue({ data: { ...company(7, { contact_mode: "ai" }), stage: { key: "new" }, contacts: [], activities: [] } });
    const wrapper = await mountCard();
    const select = control(wrapper, "company-contact-mode");
    expect(select.props("modelValue")).toBe("personal");
    setControl(wrapper, "company-contact-mode", "ai");
    await flushPromises();
    const dialog = wrapper.findComponent({ name: "ConfirmDialog" });
    expect(dialog.props("message")).toBe(t("leads.contact_mode.effect_to_ai"));
    expect(leads.PATCH_Company).not.toHaveBeenCalled();
    dialog.vm.$emit("confirm");
    await flushPromises();
    expect(leads.PATCH_Company).toHaveBeenCalledWith(7, { contact_mode: "ai" });
    expect(control(wrapper, "company-contact-mode").props("modelValue")).toBe("ai");
  });

  it("Cancel keeps the mode; a card without the field has no mode select", async () => {
    const wrapper = await mountCard();
    setControl(wrapper, "company-contact-mode", "phone");
    await flushPromises();
    wrapper.findComponent({ name: "ConfirmDialog" }).vm.$emit("cancel");
    await flushPromises();
    expect(leads.PATCH_Company).not.toHaveBeenCalled();
    expect(control(wrapper, "company-contact-mode").props("modelValue")).toBe("personal");
    wrapper.unmount();
    const { contact_mode, ...old } = company(7);
    leads.GET_Company.mockResolvedValue({ data: { ...old, stage: { key: "new" }, contacts: [], activities: [] } });
    expect(control(await mountCard(), "company-contact-mode").exists()).toBe(false);
  });
});
