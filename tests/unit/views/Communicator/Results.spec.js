import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

const api = vi.hoisted(() => ({ GET_Results: vi.fn(), GET_TemplateResults: vi.fn() }));
vi.mock("@/api/communicator/api", () => api);

import Results from "@/views/Communicator/Results.vue";
import TemplateResults from "@/views/Communicator/TemplateResults.vue";
import { RANGE_SEPARATOR } from "@/utils/leadsTime";
import { mountOptions } from "./communicatorFrame";

const counts = (extra = {}) => ({ sent: 0, replied: 0, reply_rate: null, replies: {}, rejected: 0, reject_reasons: {}, bounces: 0, optouts: 0, ...extra });
const row = (template_id, template_key, version_number, extra = {}) => ({
  template_id,
  template_key,
  language: "pl",
  audience: "",
  version_id: template_id * 100 + version_number,
  version_number,
  counts: counts(extra),
});
const answer = (results) => ({ data: { date_from: "2026-11-09", date_to: "2026-12-08", results, total: counts({ sent: 9 }) } });
const stubs = {
  ResultsPeriod: { name: "ResultsPeriod", props: ["modelValue"], template: "<div />" },
  RouterLink: { props: ["to"], template: "<a :data-to='JSON.stringify(to)'><slot /></a>" },
  EmptyState: { props: ["title"], template: "<p class='empty'>{{ title }}</p>" },
};

describe("Outreach results (sales funnel F5)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists every template version of the last 30 days, each opening its template's Results tab", async () => {
    api.GET_Results.mockResolvedValue(answer([row(1, "intro", 1, { sent: 4 }), row(1, "intro", 2, { sent: 5 })]));
    const wrapper = mount(Results, mountOptions(stubs));
    await flushPromises();
    const [params] = api.GET_Results.mock.calls[0];
    expect(Object.keys(params)).toEqual(["date_from", "date_to"]);
    const rows = wrapper.findAll('[data-testid="results-row"]');
    expect(rows.map((r) => r.find('[data-column="sent"]').text())).toEqual(["5", "4"]);
    expect(JSON.parse(rows[0].get("a").attributes("data-to"))).toEqual({ name: "CommunicatorTemplateEdit", params: { id: 1 }, query: { tab: "results" } });
    expect(wrapper.get('[data-testid="results-total"] [data-column="sent"]').text()).toBe("9");
  });

  it("a picked period reloads; a backend without results/ says it needs an update", async () => {
    api.GET_Results.mockResolvedValue(answer([]));
    const wrapper = mount(Results, mountOptions(stubs));
    await flushPromises();
    expect(wrapper.get(".empty").text()).toBe("outreach.results.empty");
    api.GET_Results.mockRejectedValue({ response: { status: 404, data: {} } });
    wrapper.findComponent({ name: "ResultsPeriod" }).vm.$emit("update:modelValue", `2026-12-01${RANGE_SEPARATOR}2026-12-02`);
    await flushPromises();
    expect(api.GET_Results).toHaveBeenLastCalledWith({ date_from: "2026-12-01", date_to: "2026-12-02" });
    expect(wrapper.get('[data-testid="results-unavailable"]').text()).toBe("outreach.results.unavailable");
  });

  it("the template tab asks for its template and drops an answer of an earlier period", async () => {
    let first;
    api.GET_TemplateResults.mockImplementationOnce(() => new Promise((resolve) => (first = resolve)));
    api.GET_TemplateResults.mockResolvedValueOnce(answer([row(3, "intro", 2, { sent: 7 })]));
    const wrapper = mount(TemplateResults, { props: { templateId: "3" }, ...mountOptions(stubs) });
    wrapper.findComponent({ name: "ResultsPeriod" }).vm.$emit("update:modelValue", "2026-12-01");
    await flushPromises();
    first(answer([row(3, "intro", 1, { sent: 1 })]));
    await flushPromises();
    expect(api.GET_TemplateResults).toHaveBeenLastCalledWith("3", { date_from: "2026-12-01", date_to: "2026-12-01" });
    expect(wrapper.findAll('[data-testid="results-row"]').map((r) => r.find('[data-column="label"]').text())).toEqual(["v2"]);
  });
});
