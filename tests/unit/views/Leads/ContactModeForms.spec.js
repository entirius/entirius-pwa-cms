import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises, enableAutoUnmount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), options: { history: { state: {} } } }) }));
const api = vi.hoisted(() => ({
  GET_Fields: vi.fn(),
  GET_LeadTypes: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  GET_Companies: vi.fn(),
  POST_Company: vi.fn(() => Promise.resolve({ data: { id: 200 } })),
  POST_Contact: vi.fn(() => Promise.resolve({ data: { id: 300 } })),
  POST_Import: vi.fn(() => Promise.resolve({ data: { id: 9, status: "done", report: [] } })),
  POST_ImportPreview: vi.fn(),
  GET_Import: vi.fn(),
  GET_AssignableUsers: vi.fn(() => Promise.resolve([])),
  GET_Attributes: vi.fn(() => Promise.resolve({ data: { results: [] } })),
}));
vi.mock("@/api/leads/api", () => api);
const notify = vi.hoisted(() => ({ spawnNotification: vi.fn() }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => notify }));

import CompanyNew from "@/views/Leads/CompanyNew.vue";
import Import from "@/views/Leads/Import.vue";
import PhoneNumber from "@/views/Leads/PhoneNumber.vue";
import { useMuninStore } from "@/stores/munin";
import { resetContactModeProbe } from "@/utils/contactMode";
import { control, leadsFrame, setControl } from "./leadsFrame";
import { clientError } from "../../helpers/clientError";

enableAutoUnmount(afterEach);

const WITH_MODE = { data: { results: [{ name: "stage" }, { name: "contact_mode" }] } };
const global = { components: leadsFrame.components, stubs: { ...leadsFrame.stubs, RouterLink: true } };
const mounted = async (component) => {
  const wrapper = mount(component, { global });
  await flushPromises();
  return wrapper;
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  resetContactModeProbe();
  api.GET_Fields.mockResolvedValue(WITH_MODE);
});

// Sales funnel F1/F3: a company is created in a mode, with a phone a person can call.
describe("Add company — contact mode and phone", () => {
  it("sends the picked mode with the company and the phone with its contact", async () => {
    const wrapper = await mounted(CompanyNew);
    expect(control(wrapper, "add-lead-mode").props("modelValue")).toBe("personal");
    setControl(wrapper, "add-lead-mode", "phone");
    setControl(wrapper, "add-lead-domain", "new-shop.test");
    setControl(wrapper, "add-lead-phone", "+48 600 100 200");
    setControl(wrapper, "add-lead-basis", "legitimate_interest");
    await wrapper.get('[data-testid="add-lead"]').trigger("submit");
    await flushPromises();
    expect(api.POST_Company).toHaveBeenCalledWith({ domain: "new-shop.test", lead_type: "UNKNOWN", contact_mode: "phone" });
    expect(api.POST_Contact).toHaveBeenCalledWith({ company_id: 200, phone: "+48 600 100 200", legal_basis: "legitimate_interest" });
  });

  it("an older backend gets no mode and shows no picker", async () => {
    api.GET_Fields.mockResolvedValue({ data: { results: [{ name: "stage" }] } });
    const wrapper = await mounted(CompanyNew);
    expect(control(wrapper, "add-lead-mode").exists()).toBe(false);
    setControl(wrapper, "add-lead-domain", "new-shop.test");
    await wrapper.get('[data-testid="add-lead"]').trigger("submit");
    await flushPromises();
    expect(api.POST_Company).toHaveBeenCalledWith({ domain: "new-shop.test", lead_type: "UNKNOWN" });
  });
});

describe("Import — contact mode", () => {
  // the Import's CRM part (owner, rules, mode) shows on a leads backend with outbound
  beforeEach(() => Object.assign(useMuninStore(), { loaded: true, modules: [{ key: "leads", version: "0.5.0", enabled_in_cms: true }] }));

  const importFile = async (wrapper) => {
    const input = wrapper.find('[data-testid="import-file"]');
    Object.defineProperty(input.element, "files", { value: [new File(["x"], "baza.csv")], configurable: true });
    await input.trigger("change");
    await wrapper.find('[data-testid="import-check"]').trigger("click");
    await flushPromises();
  };

  it("imports new companies in the picked mode, saying existing ones keep theirs", async () => {
    api.POST_ImportPreview.mockRejectedValue(await clientError(404, { error: "NOT_FOUND" }));
    const wrapper = await mounted(Import);
    const field = wrapper.findAllComponents({ name: "FormField" }).find((entry) => entry.props("label") === "leads.contact_mode.title");
    expect(field.attributes("hint")).toBe("leads.import.mode_hint");
    setControl(wrapper, "import-mode", "ai");
    await importFile(wrapper);
    expect(api.POST_Import.mock.calls[0].at(-1)).toBe("ai");
  });

  it("an older backend: no picker, the call as before", async () => {
    api.GET_Fields.mockResolvedValue({ data: { results: [] } });
    api.POST_ImportPreview.mockRejectedValue(await clientError(404, { error: "NOT_FOUND" }));
    const wrapper = await mounted(Import);
    expect(control(wrapper, "import-mode").exists()).toBe(false);
    await importFile(wrapper);
    expect(api.POST_Import.mock.calls[0]).toHaveLength(3); // file, run rules, owner: the call before modes
  });
});

describe("Phone number", () => {
  it("is text to copy, never a link to dial", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const wrapper = mount(PhoneNumber, { props: { number: "+48 600 100 200" }, global });
    expect(wrapper.find("a").exists()).toBe(false);
    expect(wrapper.get('[data-testid="phone-number-value"]').text()).toBe("+48 600 100 200");
    wrapper.findComponent('[data-testid="phone-number-copy"]').vm.$emit("click", new MouseEvent("click"));
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith("+48 600 100 200");
    expect(notify.spawnNotification).toHaveBeenCalledWith(expect.objectContaining({ type: "positive" }));
  });
});
