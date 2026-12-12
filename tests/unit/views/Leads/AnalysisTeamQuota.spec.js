import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const leads = vi.hoisted(() => ({
  GET_AnalysisProfiles: vi.fn(),
  GET_AnalysisProfile: vi.fn(),
  POST_AnalysisProfile: vi.fn(),
  PATCH_AnalysisProfile: vi.fn(),
  GET_Attributes: vi.fn(),
  GET_Fields: vi.fn(),
  GET_TeamActivity: vi.fn(),
  GET_DraftsWaiting: vi.fn(),
}));
const comm = vi.hoisted(() => ({ GET_Models: vi.fn(), GET_DraftQuota: vi.fn(), GET_Channel: vi.fn(), PATCH_ChannelDraftQuota: vi.fn() }));
const modules = vi.hoisted(() => new Set(["leads", "communicator"]));
vi.mock("@/api/leads/api", () => leads);
vi.mock("@/api/communicator/api", () => comm);
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleEnabled: (key) => modules.has(key) }) }));

import AnalysisProfile from "@/views/Leads/AnalysisProfile.vue";
import TeamActivity from "@/views/Leads/TeamActivity.vue";
import CompanyDetails from "@/views/Leads/CompanyDetails.vue";
import DraftQuota from "@/components/DraftQuota/DraftQuota.vue";
import SettingsDraftQuota from "@/views/Communicator/settings/SettingsDraftQuota.vue";
import { loadDraftQuota, quotaText } from "@/components/DraftQuota/draftQuota";
import { resetContactModeProbe } from "@/utils/contactMode";
import { byTestid, mountOutbound } from "./outboundFrame";
import { crmStubs } from "./crmFrame";

const profile = {
  id: 2,
  key: "leads.analysis",
  model: "fake-chat",
  prompt_text: "Analyse {audit}",
  json_schema: {},
  is_active: true,
  fills_attributes: ["speed"],
};
const attributes = [
  { key: "speed", label: "Shop speed", is_active: true },
  { key: "size", label: "Size", is_active: true },
  { key: "gone", label: "Gone", is_active: false },
];
const select = (wrapper, testid) => wrapper.findComponent(`[data-testid="${testid}"]`);

describe("CRM → Settings → Site analysis (sales funnel F8)", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    leads.GET_Attributes.mockResolvedValue({ data: { results: attributes } });
    comm.GET_Models.mockResolvedValue({ data: { results: [] } });
    leads.GET_Fields.mockResolvedValue({ data: { results: [{ name: "contact_mode" }] } });
    resetContactModeProbe();
  });

  // leads 0.5.1 answers no `fills_attributes` and refuses a body that names it (extra="forbid")
  it("an older leads: no fields-to-fill card, and neither an edit nor a create sends the field", async () => {
    const { fills_attributes, ...old } = profile;
    const save = async () => {
      const wrapper = mountOutbound(AnalysisProfile, { area: "leads.settings", stubs: crmStubs });
      await flushPromises();
      expect(byTestid(wrapper, "analysis-fills-card").exists()).toBe(false);
      await wrapper.get("form").trigger("submit");
      await flushPromises();
    };
    leads.GET_AnalysisProfiles.mockResolvedValue({ data: { results: [{ id: 2, key: "leads.analysis" }] } });
    leads.GET_AnalysisProfile.mockResolvedValue({ data: old });
    leads.PATCH_AnalysisProfile.mockResolvedValue({ data: old });
    await save();
    expect(leads.PATCH_AnalysisProfile.mock.calls[0][1]).not.toHaveProperty("fills_attributes");
    leads.GET_AnalysisProfiles.mockResolvedValue({ data: { results: [] } });
    leads.GET_Fields.mockResolvedValue({ data: { results: [{ name: "stage" }] } });
    leads.POST_AnalysisProfile.mockResolvedValue({ data: old });
    await save();
    expect(leads.POST_AnalysisProfile.mock.calls[0][0]).not.toHaveProperty("fills_attributes");
  });

  it("edits the channel's analysis profile with the attributes the audit fills", async () => {
    leads.GET_AnalysisProfiles.mockResolvedValue({ data: { results: [{ id: 2, key: "leads.analysis" }] } });
    leads.GET_AnalysisProfile.mockResolvedValue({ data: profile });
    leads.PATCH_AnalysisProfile.mockResolvedValue({ data: { ...profile, fills_attributes: ["speed", "size"] } });
    const wrapper = mountOutbound(AnalysisProfile, { area: "leads.settings", stubs: crmStubs });
    await flushPromises();
    expect(leads.GET_Attributes).toHaveBeenCalledWith("company");
    const fills = select(wrapper, "analysis-fills");
    expect(fills.props("modelValue")).toEqual(["speed"]);
    expect(fills.props("options").map((option) => option.value)).toEqual(["speed", "size"]);
    fills.vm.$emit("update:modelValue", ["speed", "size"]);
    await flushPromises();
    expect(byTestid(wrapper, "analysis-unsaved").exists()).toBe(true);
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(leads.PATCH_AnalysisProfile).toHaveBeenCalledWith(
      2,
      expect.objectContaining({ fills_attributes: ["speed", "size"], json_schema: {}, key: "leads.analysis" })
    );
    expect(byTestid(wrapper, "analysis-unsaved").exists()).toBe(false);
  });

  it("without a profile, Save creates one; an unknown attribute stands on its field", async () => {
    leads.GET_AnalysisProfiles.mockResolvedValue({ data: { results: [] } });
    leads.POST_AnalysisProfile.mockRejectedValue({
      response: {
        status: 400,
        data: { error: "VALIDATION_ERROR", message: "Invalid", details: [{ field: "fills_attributes", description: "unknown attribute: x" }] },
      },
    });
    const wrapper = mountOutbound(AnalysisProfile, { area: "leads.settings", stubs: crmStubs });
    await flushPromises();
    expect(byTestid(wrapper, "analysis-new").exists()).toBe(true);
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(leads.POST_AnalysisProfile).toHaveBeenCalledWith(expect.objectContaining({ key: "leads.analysis", fills_attributes: [] }));
    const field = wrapper
      .findAllComponents({ name: "FormField" })
      .find((one) => one.props("label") === "leads.analysis.fills" || one.props("label") === "Fields the audit fills");
    expect(field.props("error")).toBe("Check this field");
    expect(byTestid(wrapper, "analysis-error").exists()).toBe(false);
  });

  it("marks a value the audit filled on the company card", () => {
    const company = { owner: null, origin: "", attributes: { speed: "slow", size: "10" }, attribute_sources: { speed: "audit" } };
    const fields = [
      { key: "speed", label: "Shop speed", kind: "text" },
      { key: "size", label: "Size", kind: "text" },
    ];
    const wrapper = mountOutbound(CompanyDetails, { area: "leads.companies", props: { company, fields }, stubs: crmStubs });
    expect(byTestid(wrapper, "custom-field-speed").find('[data-testid="attribute-from-audit"]').exists()).toBe(true);
    expect(byTestid(wrapper, "custom-field-size").find('[data-testid="attribute-from-audit"]').exists()).toBe(false);
  });
});

describe("CRM → Reports → Team (sales funnel F13)", () => {
  beforeEach(() => vi.clearAllMocks());

  const answer = {
    date_from: "2026-12-02",
    date_to: "2026-12-08",
    timezone: "Europe/Warsaw",
    rows: [
      {
        user_id: 2,
        user: "Junior",
        day: "2026-12-08",
        calls: 3,
        tasks_done: 0,
        meetings: 1,
        handovers_ai: 2,
        drafts_accepted: 0,
        drafts_edited: 0,
        drafts_rejected: 0,
        drafts_escalated: 1,
      },
      {
        user_id: 2,
        user: "Junior",
        day: "2026-12-03",
        calls: 5,
        tasks_done: 1,
        meetings: 0,
        handovers_ai: 0,
        drafts_accepted: 4,
        drafts_edited: 1,
        drafts_rejected: 0,
        drafts_escalated: 0,
      },
    ],
    totals: [
      {
        user_id: 2,
        user: "Junior",
        calls: 8,
        tasks_done: 1,
        meetings: 1,
        handovers_ai: 2,
        drafts_accepted: 4,
        drafts_edited: 1,
        drafts_rejected: 0,
        drafts_escalated: 1,
        calls_by_result: { meeting_booked: 1, not_answered: 7 },
      },
      {
        user_id: 1,
        user: "Admin",
        calls: 0,
        tasks_done: 0,
        meetings: 0,
        handovers_ai: 0,
        drafts_accepted: 1,
        drafts_edited: 0,
        drafts_rejected: 1,
        drafts_escalated: 0,
      },
    ],
  };

  it("asks for the last 7 days and lists the totals per person, the days of a person on expand", async () => {
    leads.GET_TeamActivity.mockResolvedValue({ data: answer });
    const wrapper = mountOutbound(TeamActivity, {
      area: "leads.companies",
      stubs: { ...crmStubs, RouteTabs: true, FormField: { props: ["label", "hint"], template: "<div><slot /></div>" } },
    });
    await flushPromises();
    const [params] = leads.GET_TeamActivity.mock.calls[0];
    expect((Date.parse(params.date_to) - Date.parse(params.date_from)) / 86400000).toBe(6);
    const rows = wrapper.findAll('[data-testid="team-row"]');
    expect(rows.map((row) => row.find('[data-column="user"]').text())).toEqual(["Admin", "Junior"]);
    // calls by result in the picker's order, drafts summed with their review actions; zeros and missing results left out
    const keys = (row, column) => row.findAll(`[data-column="${column}"] [data-testid="results-breakdown-item"]`).map((item) => item.attributes("data-key"));
    expect(rows[1].find('[data-column="calls"]').text()).toMatch(/^8/);
    expect(keys(rows[1], "calls")).toEqual(["not_answered", "meeting_booked"]);
    expect(rows[1].find('[data-column="drafts"]').text()).toMatch(/^6/);
    expect(keys(rows[0], "calls")).toEqual([]);
    expect(keys(rows[0], "drafts")).toEqual(["accepted", "rejected"]);
    await rows[1].find(".data-table__expand-toggle").trigger("click");
    const days = wrapper.findAll('[data-testid="team-day"]');
    expect(days.map((day) => day.find('[data-column="calls"]').text())).toEqual(["5", "3"]);
  });

  it("says a refused period above the table", async () => {
    leads.GET_TeamActivity.mockRejectedValue({ response: { status: 400, data: { error: "VALIDATION_ERROR", message: "at most 92 days" } } });
    const wrapper = mountOutbound(TeamActivity, { area: "leads.companies", stubs: { ...crmStubs, RouteTabs: true } });
    await flushPromises();
    expect(byTestid(wrapper, "team-error").text()).toContain("at most 92 days");
  });
});

describe("Draft quota (sales funnel F10)", () => {
  const quota = { cap: 20, open_day: true, percent: 125, quota: 25, used: 12, remaining: 13 };
  beforeEach(() => vi.clearAllMocks());

  it("reads the CRM's answer when its companies are readable, communicator's otherwise", async () => {
    leads.GET_DraftsWaiting.mockResolvedValue({ data: { waiting: 4, quota } });
    comm.GET_DraftQuota.mockResolvedValue({ data: quota });
    const munin = { isModuleEnabled: (key) => modules.has(key) };
    expect(await loadDraftQuota({ munin, access: { can: () => true } })).toEqual({ waiting: 4, quota });
    expect(await loadDraftQuota({ munin, access: { can: (area) => area === "communicator.review" } })).toEqual({ waiting: null, quota });
    expect(await loadDraftQuota({ munin, access: { can: () => false } })).toBeNull();
    expect(quotaText(quota)).toBe("Drafts today: 12 / 25 (125 % of the sending cap 20)");
    expect(quotaText({ ...quota, open_day: false })).toBe("Closed today: no drafts");
  });

  it("the widget links to the companies waiting; nothing on an older backend", async () => {
    setActivePinia(createPinia());
    leads.GET_DraftsWaiting.mockResolvedValue({ data: { waiting: 4, quota } });
    const stubs = {
      StatusBadge: { props: ["label"], template: "<span>{{ label }}</span>" },
      RouterLink: { props: ["to"], template: "<a :data-to='JSON.stringify(to)'><slot /></a>" },
    };
    const wrapper = mount(DraftQuota, { global: { stubs } });
    await flushPromises();
    expect(wrapper.get('[data-testid="draft-quota-today"]').text()).toBe("Drafts today: 12 / 25 (125 % of the sending cap 20)");
    expect(JSON.parse(wrapper.get('[data-testid="draft-quota-waiting"]').attributes("data-to")).query).toEqual({ draft_waiting: "true", owner: "all" });
    leads.GET_DraftsWaiting.mockRejectedValue({ response: { status: 404 } });
    const old = mount(DraftQuota, { global: { stubs } });
    await flushPromises();
    expect(old.find('[data-testid="draft-quota"]').exists()).toBe(false);
  });

  it("the sending settings card saves the percent when the channel carries it", async () => {
    comm.GET_Channel.mockResolvedValue({ data: { mode: "sandbox", draft_quota_percent: 125 } });
    comm.GET_DraftQuota.mockResolvedValue({ data: quota });
    comm.PATCH_ChannelDraftQuota.mockResolvedValue({ data: { draft_quota_percent: 150 } });
    const wrapper = mountOutbound(SettingsDraftQuota, { area: "communicator.settings" });
    await flushPromises();
    expect(byTestid(wrapper, "draft-quota-now").text()).toBe("Drafts today: 12 / 25 (125 % of the sending cap 20)");
    expect(wrapper.vm.dirty).toBe(false);
    wrapper.findComponent('[data-testid="draft-quota-percent"]').vm.$emit("update:modelValue", 150);
    await flushPromises();
    expect(wrapper.vm.dirty).toBe(true);
    expect(await wrapper.vm.save()).toBe(true);
    expect(comm.PATCH_ChannelDraftQuota).toHaveBeenCalledWith(150);
    comm.GET_Channel.mockResolvedValue({ data: { mode: "sandbox" } });
    const old = mountOutbound(SettingsDraftQuota, { area: "communicator.settings" });
    await flushPromises();
    expect(byTestid(old, "settings-draft-quota").exists()).toBe(false);
  });
});
