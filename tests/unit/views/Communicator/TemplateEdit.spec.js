import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const api = vi.hoisted(() => ({ GET_Template: vi.fn(), GET_Models: vi.fn(), PUT_Template: vi.fn(), POST_TestGenerate: vi.fn() }));
const leads = vi.hoisted(() => ({
  GET_Companies: vi.fn(),
  GET_Company: vi.fn(),
  GET_LeadTypes: vi.fn(() =>
    Promise.resolve({ data: { results: [{ code: "RETAILER", label: "Retailer", is_active: true }, { code: "OLD", label: "Old", is_active: false }] } })
  ),
}));
const modules = vi.hoisted(() => new Set(["leads", "communicator"]));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleEnabled: (key) => modules.has(key) }) }));
vi.mock("@/api/communicator/api", () => api);
vi.mock("@/api/leads/api", () => leads);
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));
// The tab lives in the URL (`?tab=`): a spec opens one by setting the query, the router's replace is recorded.
const router = vi.hoisted(() => ({ route: null, replace: vi.fn() }));
vi.mock("vue-router", async () => {
  const { reactive } = await import("vue");
  router.route = reactive({ params: { id: "3" }, query: {} });
  return { useRoute: () => router.route, useRouter: () => ({ replace: router.replace }) };
});

import TemplateEdit from "@/views/Communicator/TemplateEdit.vue";
import { useConfigHealthStore } from "@/stores/configHealth";
import { control, setControl } from "../Leads/leadsFrame";
import { mountOptions } from "./communicatorFrame";

const template = { key: "cold", kind: "ai_prompt", language: "pl", subject: "Hi", body: "b", model: "fake-chat", json_schema: null, requires_legal_footer: true, auto_approve: false, is_active: true };

describe("Communicator TemplateEdit", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    api.GET_Template.mockResolvedValue({ data: template });
    api.GET_Models.mockResolvedValue({ data: { results: [{ provider: "fake", model_id: "fake-chat" }] } });
  });

  async function mountEdit() {
    // Attached: the header Save reaches the form through its `form` attribute, a document lookup.
    const wrapper = mount(TemplateEdit, {
      ...mountOptions({
        RouterLink: true,
        SideDrawer: true,
        TemplateWorkbench: true,
        TemplateResults: true,
        PageHeader: { props: ["title", "back"], template: '<header><h1>{{ title }}</h1><slot name="actions" /><slot name="tabs" /></header>' },
      }),
      attachTo: document.body,
    });
    await flushPromises();
    return wrapper;
  }

  afterEach(() => {
    document.body.innerHTML = "";
    router.route.query = {};
  });

  it("refuses invalid JSON schema and a non-object, saves a valid one parsed", async () => {
    api.PUT_Template.mockResolvedValue({ data: template });
    const wrapper = await mountEdit();
    const schema = wrapper.find('[data-testid="template-schema"] textarea');
    await schema.setValue("{oops");
    expect(wrapper.find('[data-testid="template-schema-error"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="template-save"]').attributes("disabled")).toBeDefined();
    expect(wrapper.find('[data-testid="template-versions"]').attributes("disabled")).toBeUndefined();
    await schema.setValue("[1]");
    expect(wrapper.find('[data-testid="template-schema-error"]').exists()).toBe(true);
    await schema.setValue('{"type": "object"}');
    await wrapper.get('[data-testid="template-save"]').trigger("click");
    await flushPromises();
    expect(api.PUT_Template).toHaveBeenCalledWith("3", expect.objectContaining({ json_schema: { type: "object" }, auto_approve: false }));
  });

  it("offers the models from GET models/", async () => {
    const wrapper = await mountEdit();
    expect(control(wrapper, "template-model").props("options").map((option) => option.label)).toEqual(["—", "fake-chat (fake)"]);
  });

  const toolbox = (state) => (useConfigHealthStore().checks = [{ code: "toolbox.status", state, scope: "" }]);
  const workbench = (wrapper) => wrapper.findComponent({ name: "TemplateWorkbench" });

  async function openTab(wrapper, tab) {
    router.route.query = { tab };
    await flushPromises();
  }

  it.each(["disabled", "unconfigured"])("toolbox %s: an AI template asks for no models and the workbench says why it cannot draft", async (state) => {
    toolbox(state);
    const wrapper = await mountEdit();
    expect(api.GET_Models).not.toHaveBeenCalled();
    expect(control(wrapper, "template-model").props("options")).toHaveLength(1);
    expect(control(wrapper, "template-model").attributes("disabled")).toBeDefined();
    expect(wrapper.get('[data-testid="ai-toolbox-hint"]').attributes("data-state")).toBe(state);
    await openTab(wrapper, "workbench");
    expect(workbench(wrapper).props("blocked")).toBe("The AI toolbox is off: an AI template cannot be drafted");
  });

  it("toolbox disabled: a static template keeps the workbench and shows no hint", async () => {
    toolbox("disabled");
    api.GET_Template.mockResolvedValue({ data: { ...template, kind: "static" } });
    const wrapper = await mountEdit();
    await openTab(wrapper, "workbench");
    expect(workbench(wrapper).props("blocked")).toBe("");
    expect(wrapper.find('[data-testid="ai-toolbox-hint"]').exists()).toBe(false);
  });

  it("toolbox unreachable: the models are asked for and the workbench stays available", async () => {
    toolbox("unreachable");
    const wrapper = await mountEdit();
    expect(api.GET_Models).toHaveBeenCalledTimes(1);
    await openTab(wrapper, "workbench");
    expect(workbench(wrapper).props("blocked")).toBe("");
  });

  // Sales funnel F5 / F9: Template | Workbench | Results; a tab mounts on its first visit and stays, the form stays.
  it("the tabs follow ?tab=, the workbench drafts on the edited form against the saved version", async () => {
    const wrapper = await mountEdit();
    expect(wrapper.findComponent('[data-testid="template-kind"]').exists()).toBe(true);
    expect(workbench(wrapper).exists()).toBe(false);
    expect(wrapper.findComponent({ name: "BasicTabs" }).props("options").map((option) => option.value)).toEqual(["template", "workbench", "results"]);
    wrapper.findComponent({ name: "BasicTabs" }).vm.$emit("update:modelValue", "results");
    expect(router.replace).toHaveBeenCalledWith({ query: { tab: "results" } });
    await wrapper.get('[data-testid="template-body"] textarea').setValue("New prompt");
    await wrapper.get('[data-testid="template-schema"] textarea').setValue('{"type": "object"}');
    await openTab(wrapper, "workbench");
    expect(workbench(wrapper).props()).toMatchObject({
      templateId: "3",
      companyMode: true,
      draft: { subject: "Hi", body: "New prompt", model: "fake-chat", json_schema: { type: "object" } },
      saved: { subject: "Hi", body: "b", model: "fake-chat", json_schema: null },
    });
    expect(wrapper.get("form").isVisible()).toBe(false);
    await openTab(wrapper, "results");
    expect(wrapper.findComponent({ name: "TemplateResults" }).props("templateId")).toBe("3");
    expect(workbench(wrapper).exists()).toBe(true);
  });

  it("a broken schema blocks the workbench with the schema error", async () => {
    const wrapper = await mountEdit();
    await wrapper.get('[data-testid="template-schema"] textarea').setValue("[1]");
    await openTab(wrapper, "workbench");
    expect(workbench(wrapper).props("blocked")).toBe("The JSON schema must be an object");
  });

  it("without the CRM the workbench drafts on typed values", async () => {
    modules.delete("leads");
    const wrapper = await mountEdit();
    await openTab(wrapper, "workbench");
    expect(workbench(wrapper).props("companyMode")).toBe(false);
    modules.add("leads");
  });

  it("a save moves the saved version the workbench compares with", async () => {
    api.PUT_Template.mockResolvedValue({ data: { ...template, body: "Saved now" } });
    const wrapper = await mountEdit();
    await wrapper.get('[data-testid="template-body"] textarea').setValue("Saved now");
    await wrapper.get('[data-testid="template-save"]').trigger("click");
    await flushPromises();
    await openTab(wrapper, "workbench");
    expect(workbench(wrapper).props("saved").body).toBe("Saved now");
  });

  // UX-004: a template targets a lead type; blank = every type. Without leads the select is gone and the stored
  // audience travels back unchanged; a communicator without audiences never gets the field.
  it("the Audience select lists the active lead types and saves the choice", async () => {
    api.GET_Template.mockResolvedValue({ data: { ...template, audience: "" } });
    api.PUT_Template.mockResolvedValue({ data: { ...template, audience: "RETAILER" } });
    const wrapper = await mountEdit();
    const select = control(wrapper, "template-audience");
    expect(select.props("options").map((option) => option.label)).toEqual(["All types", "Retailer"]);
    await setControl(wrapper, "template-audience", "RETAILER");
    await wrapper.get('[data-testid="template-save"]').trigger("click");
    await flushPromises();
    expect(api.PUT_Template).toHaveBeenCalledWith("3", expect.objectContaining({ audience: "RETAILER" }));
  });

  // Plan 55: Save sits in the page header, outside the form — it still runs the form's required checks first.
  it("Save refuses an empty body before any request", async () => {
    const wrapper = await mountEdit();
    await wrapper.get('[data-testid="template-body"] textarea').setValue("");
    await wrapper.get('[data-testid="template-save"]').trigger("click");
    await flushPromises();
    expect(api.PUT_Template).not.toHaveBeenCalled();
  });

  // The form is hidden under the other tabs: a refused Save there would show nothing at all.
  it("a Save refused from another tab (an empty field, an API error) opens the Template tab", async () => {
    const wrapper = await mountEdit();
    await openTab(wrapper, "workbench");
    const saveThere = async () => {
      router.replace.mockClear();
      await wrapper.get('[data-testid="template-save"]').trigger("click");
      await flushPromises();
    };
    await wrapper.get('[data-testid="template-body"] textarea').setValue("");
    await saveThere();
    expect(api.PUT_Template).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith({ query: { tab: "template" } });
    await wrapper.get('[data-testid="template-body"] textarea').setValue("Hi");
    api.PUT_Template.mockRejectedValue({ httpStatus: 400, message: "Unknown model" });
    await saveThere();
    expect(router.replace).toHaveBeenCalledWith({ query: { tab: "template" } });
  });

  it("Enter in Language or Subject saves: the header Save is the form's submit button", async () => {
    api.PUT_Template.mockResolvedValue({ data: template });
    const wrapper = await mountEdit();
    const save = wrapper.get('[data-testid="template-save"]').element;
    expect(save.type).toBe("submit");
    expect(save.form).toBe(wrapper.get("form").element);
    wrapper.get("form").element.requestSubmit(save);
    await flushPromises();
    expect(api.PUT_Template).toHaveBeenCalledTimes(1);
  });

  it("a second submit while the save is in flight sends nothing", async () => {
    let answer;
    api.PUT_Template.mockImplementation(() => new Promise((resolve) => (answer = () => resolve({ data: template }))));
    const wrapper = await mountEdit();
    const form = wrapper.get("form").element;
    form.requestSubmit();
    form.requestSubmit();
    await flushPromises();
    expect(api.PUT_Template).toHaveBeenCalledTimes(1);
    answer();
    await flushPromises();
    form.requestSubmit();
    expect(api.PUT_Template).toHaveBeenCalledTimes(2);
  });

  // A disabled default button blocks implicit submission (HTML): with a broken schema Enter does not save either.
  it("with a broken schema the form's submit button is disabled", async () => {
    const wrapper = await mountEdit();
    await wrapper.get('[data-testid="template-schema"] textarea').setValue("{oops");
    const save = wrapper.get('[data-testid="template-save"]').element;
    expect(save.form).toBe(wrapper.get("form").element);
    expect(save.disabled).toBe(true);
  });

  // C-39 (plan 55): the kind reads as words, the raw enum is only the value.
  it("the kind select offers the kinds as labels", async () => {
    const wrapper = await mountEdit();
    const kind = control(wrapper, "template-kind");
    expect(kind.props("modelValue")).toBe("ai_prompt");
    expect(kind.props("options")).toEqual([
      { value: "static", label: "Static text" },
      { value: "ai_prompt", label: "AI prompt" },
    ]);
  });

  it("without the leads module there is no select and the audience goes back unchanged", async () => {
    modules.delete("leads");
    api.GET_Template.mockResolvedValue({ data: { ...template, audience: "OLD" } });
    api.PUT_Template.mockResolvedValue({ data: template });
    const wrapper = await mountEdit();
    expect(wrapper.find('[data-testid="template-audience"]').exists()).toBe(false);
    await wrapper.get('[data-testid="template-save"]').trigger("click");
    await flushPromises();
    expect(api.PUT_Template).toHaveBeenCalledWith("3", expect.objectContaining({ audience: "OLD" }));
    modules.add("leads");
  });

  it("a communicator without audiences never receives the field", async () => {
    api.PUT_Template.mockResolvedValue({ data: template });
    const wrapper = await mountEdit();
    expect(wrapper.find('[data-testid="template-audience"]').exists()).toBe(false);
    await wrapper.get('[data-testid="template-save"]').trigger("click");
    await flushPromises();
    expect(api.PUT_Template.mock.calls[0][1]).not.toHaveProperty("audience");
  });
});
