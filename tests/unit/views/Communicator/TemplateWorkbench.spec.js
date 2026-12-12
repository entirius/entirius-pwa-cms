import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const api = vi.hoisted(() => ({ POST_TestGenerate: vi.fn() }));
const leads = vi.hoisted(() => ({
  GET_Companies: vi.fn(),
  GET_Company: vi.fn(),
  GET_CompanySample: vi.fn(),
  GET_Stages: vi.fn(() => Promise.resolve({ data: { results: [{ key: "new", label: "New" }] } })),
  POST_DraftPreview: vi.fn(),
  GET_LeadTypes: vi.fn(() => Promise.resolve({ data: { results: [] } })),
}));
vi.mock("@/api/communicator/api", () => api);
vi.mock("@/api/leads/api", () => leads);

import TemplateWorkbench from "@/views/Communicator/TemplateWorkbench.vue";
import { versionChanges, placeholderNames, usageText } from "@/views/Communicator/workbench";
import { mountOptions } from "./communicatorFrame";

const saved = { subject: "Hi", body: "Write to {first_name} at {company_name}.", model: "fake-chat", json_schema: null };
const preview = (subject) => ({ subject, body_text: "One\n\nTwo", rendered_prompt: "Write to Anna.", model: "fake-chat", usage: { input_tokens: 120, output_tokens: 80 }, cost: "0.000220" });
const notFound = Object.assign(new Error("404"), { response: { status: 404, data: {} } });
const stubs = {
  EntitySearchPicker: { name: "EntitySearchPicker", props: ["modelValue", "fetchFn", "disabled"], template: "<div />" },
  Tag: { name: "Tag", props: ["label", "removable"], emits: ["remove"], template: "<span class='tag'>{{ label }}</span>" },
  BasicTooltip: { props: ["text"], template: "<span :data-reason='text'><slot /></span>" },
  ReadonlyOff: { template: "<div><slot /></div>" },
};
// The reason on the disabled Generate (its BasicTooltip; a FormField hint is a tooltip too).
const generateReason = (wrapper) => wrapper.findAll("[data-reason]").find((tip) => tip.find('[data-testid="workbench-generate"]').exists())?.attributes("data-reason");

function mountBench(props = {}) {
  return mount(TemplateWorkbench, { props: { templateId: "3", draft: saved, saved, companyMode: true, ...props }, ...mountOptions(stubs) });
}

async function pick(wrapper, companies) {
  leads.GET_Companies.mockResolvedValue({ data: { results: companies } });
  const picker = wrapper.findComponent({ name: "EntitySearchPicker" });
  await picker.props("fetchFn")("shop");
  for (const company of companies) picker.vm.$emit("update:modelValue", String(company.id));
  await flushPromises();
}

describe("Template workbench (sales funnel F9)", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it("drafts every picked company in parallel on the unsaved prompt, each card on its own", async () => {
    const draft = { ...saved, body: "Shorter: {first_name}." };
    const wrapper = mountBench({ draft });
    await pick(wrapper, [{ id: 7, name: "Shop A", domain: "a.test" }, { id: 8, name: "Shop B", domain: "b.test" }]);
    let answerB;
    leads.POST_DraftPreview.mockImplementation((id) =>
      id === 7 ? Promise.resolve({ data: preview("For A") }) : new Promise((resolve) => (answerB = () => resolve({ data: preview("For B") })))
    );
    await wrapper.get('[data-testid="workbench-generate"]').trigger("click");
    await flushPromises();
    expect(leads.POST_DraftPreview).toHaveBeenCalledTimes(2);
    expect(leads.POST_DraftPreview).toHaveBeenCalledWith(7, { template_id: 3, version: { body: "Shorter: {first_name}." } });
    const cards = () => wrapper.findAll('[data-testid="workbench-card"]');
    expect(cards().map((card) => card.attributes("data-state"))).toEqual(["done", "loading"]);
    expect(cards()[0].get('[data-testid="workbench-subject"]').text()).toBe("For A");
    expect(cards()[0].findAll('[data-testid="workbench-body"] p')).toHaveLength(2);
    expect(cards()[0].get('[data-testid="workbench-usage"]').text()).toBe("fake-chat · 120 in / 80 out tokens · $0.00022");
    expect(cards()[0].get('[data-testid="workbench-prompt"] pre').text()).toBe("Write to Anna.");
    answerB();
    await flushPromises();
    expect(cards()[1].get('[data-testid="workbench-subject"]').text()).toBe("For B");
  });

  it("sends no version when the prompt is as saved, and shows each card's own error", async () => {
    const wrapper = mountBench();
    await pick(wrapper, [{ id: 7, name: "Shop A" }, { id: 8, name: "Shop B" }]);
    leads.POST_DraftPreview.mockImplementation((id) =>
      id === 7
        ? Promise.resolve({ data: preview("ok") })
        : Promise.reject({ response: { status: 400, data: { error: "VALIDATION_ERROR", message: "missing placeholders: website" } } })
    );
    await wrapper.get('[data-testid="workbench-generate"]').trigger("click");
    await flushPromises();
    expect(leads.POST_DraftPreview).toHaveBeenCalledWith(7, { template_id: 3 });
    const cards = wrapper.findAll('[data-testid="workbench-card"]');
    expect(cards[0].attributes("data-state")).toBe("done");
    expect(cards[1].get('[data-testid="workbench-card-error"]').text()).toContain("missing placeholders: website");
  });

  it("a CRM without draft-preview falls back to the six browser values through test-generate", async () => {
    const wrapper = mountBench({ draft: { ...saved, model: "other" } });
    await pick(wrapper, [{ id: 7, name: "Shop A" }]);
    leads.POST_DraftPreview.mockRejectedValue(notFound);
    leads.GET_Company.mockResolvedValue({ data: { id: 7, name: "Shop A", domain: "a.test", hooks: [], contacts: [{ is_primary: true, first_name: "Anna" }] } });
    api.POST_TestGenerate.mockResolvedValue({ data: preview("legacy") });
    await wrapper.get('[data-testid="workbench-generate"]').trigger("click");
    await flushPromises();
    expect(api.POST_TestGenerate).toHaveBeenCalledWith("3", expect.objectContaining({ company_name: "Shop A", first_name: "Anna" }), { model: "other" });
    expect(wrapper.get('[data-testid="workbench-subject"]').text()).toBe("legacy");
  });

  // communicator 0.5.1 refuses the `version` field itself (extra="forbid")
  it("a communicator that drafts on the saved prompt only: the card says to save first", async () => {
    const wrapper = mountBench({ companyMode: false, draft: { ...saved, body: "New" } });
    const refused = (field) => ({ httpStatus: 400, message: "Request validation failed.", details: [{ field, description: "Extra inputs are not permitted" }] });
    const error = async () => {
      await wrapper.get('[data-testid="workbench-generate"]').trigger("click");
      await flushPromises();
      return wrapper.get('[data-testid="workbench-card-error"]').text();
    };
    api.POST_TestGenerate.mockRejectedValueOnce(refused("version"));
    expect(await error()).toContain("This server drafts on the saved prompt only");
    api.POST_TestGenerate.mockRejectedValueOnce(refused("version.body"));
    expect(await error()).toContain("Extra inputs are not permitted");
  });

  it("draws companies within the filters; a CRM without the sample says so", async () => {
    const wrapper = mountBench();
    await flushPromises();
    leads.GET_CompanySample.mockResolvedValue({ data: { results: [{ id: 1, name: "R1" }, { id: 2, name: "R2" }] } });
    wrapper.findComponent('[data-testid="workbench-stage"]').vm.$emit("update:modelValue", "new");
    await wrapper.get('[data-testid="workbench-draw"]').trigger("click");
    await flushPromises();
    expect(leads.GET_CompanySample).toHaveBeenCalledWith({ stage: "new", n: 3 });
    expect(wrapper.findAll(".tag").map((tag) => tag.text())).toEqual(["R1", "R2"]);
    leads.GET_CompanySample.mockRejectedValue(notFound);
    await wrapper.get('[data-testid="workbench-draw"]').trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="workbench-draw-error"]').text()).toBe("Drawing companies needs a newer CRM module on the server");
  });

  it("without the CRM drafts once on typed values, the placeholders filled in to start", async () => {
    const wrapper = mountBench({ companyMode: false, draft: { ...saved, subject: "{{literal}} {greeting}" } });
    const context = wrapper.get('[data-testid="workbench-context"] textarea');
    expect(JSON.parse(context.element.value)).toEqual({ greeting: "", first_name: "", company_name: "" });
    await context.setValue("[1]");
    expect(generateReason(wrapper)).toBe("The values must be a JSON object");
    await context.setValue('{"first_name": "Jan"}');
    api.POST_TestGenerate.mockResolvedValue({ data: { subject: "S", body_text: "B", rendered_prompt: "", model: "", usage: {}, cost: null } });
    await wrapper.get('[data-testid="workbench-generate"]').trigger("click");
    await flushPromises();
    expect(api.POST_TestGenerate).toHaveBeenCalledWith("3", { first_name: "Jan" }, { subject: "{{literal}} {greeting}" });
    expect(wrapper.get('[data-testid="workbench-usage"]').text()).toBe("Static template: rendered without AI");
    expect(wrapper.find('[data-testid="workbench-prompt"]').exists()).toBe(false);
    expect(leads.POST_DraftPreview).not.toHaveBeenCalled();
  });

  it("a blocked workbench names its reason on the disabled button", async () => {
    const wrapper = mountBench({ blocked: "toolbox off" });
    expect(generateReason(wrapper)).toBe("toolbox off");
  });
});

describe("workbench helpers", () => {
  it("sends only the changed version fields; a cleared schema is null", () => {
    expect(versionChanges(saved, saved)).toBeNull();
    expect(versionChanges({ ...saved, json_schema: null }, { ...saved, json_schema: { type: "object" } })).toEqual({ json_schema: null });
    expect(versionChanges({ ...saved, subject: "New", model: "" }, saved)).toEqual({ subject: "New", model: "" });
  });

  it("finds the placeholder roots a context needs", () => {
    expect(placeholderNames("Hi {company.name}, {attr[size]} {{x}}", "{hooks[0]} {first_name!r}")).toEqual(["company", "attr", "hooks", "first_name"]);
  });

  it("writes a cost of a fraction of a cent without rounding it away", () => {
    expect(usageText({ model: "m", usage: {}, cost: "0.000220" })).toBe("m · $0.00022");
    expect(usageText({ model: "m", usage: { input_tokens: 1200, output_tokens: 3 }, cost: "1.5" })).toBe("m · 1,200 in / 3 out tokens · $1.50");
  });
});
