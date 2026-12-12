import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, ref } from "vue";

const leads = vi.hoisted(() => ({
  GET_Fields: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  GET_ScoringProfiles: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  GET_Rules: vi.fn(),
  POST_Rule: vi.fn(() => Promise.resolve({ data: {} })),
  PATCH_Rule: vi.fn(() => Promise.resolve({ data: {} })),
  DELETE_Rule: vi.fn(),
  GET_RuleRuns: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  GET_RuleResults: vi.fn(),
  GET_Company: vi.fn(),
  GET_CompanyActivities: vi.fn(),
  GET_Stages: vi.fn(() => Promise.resolve({ data: { results: [{ id: 1, key: "new", label: "New" }] } })),
}));
vi.mock("@/api/leads/api", () => leads);
const templates = [
  { key: "intro", language: "en", is_active: true },
  { key: "audit", language: "en", is_active: true },
];
vi.mock("@/api/communicator/api", () => ({ GET_Templates: () => Promise.resolve({ data: { results: templates } }) }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleEnabled: () => true }) }));

import Rules from "@/views/Leads/Rules.vue";
import AbDrawBadge from "@/views/Leads/AbDrawBadge.vue";
import { armShare, armsOf, armsProblem } from "@/views/Leads/ruleArms";
import { abDraws, provideAbDraws } from "@/utils/leadsAb";
import { byTestid, mountOutbound } from "./outboundFrame";
import { crmStubs } from "./crmFrame";

const rule = (extra = {}) => ({
  id: 4,
  trigger: "stage_entered",
  stage_id: 1,
  action: "communicate",
  template_key: "intro",
  contact_strategy: "primary",
  require_hooks: false,
  require_email: false,
  conditions: [],
  is_active: true,
  ...extra,
});
const counts = (sent) => ({ sent, replied: 0, reply_rate: null, replies: {}, rejected: 0, reject_reasons: {}, bounces: 0, optouts: 0 });
const stubs = {
  ...crmStubs,
  ResultsPeriod: { name: "ResultsPeriod", props: ["modelValue"], template: "<div />" },
  ReadonlyOff: { template: "<div><slot /></div>" },
};

async function openRule(rules) {
  leads.GET_Rules.mockResolvedValue({ data: { results: rules } });
  const wrapper = mountOutbound(Rules, { area: "leads.settings", stubs });
  await flushPromises();
  await byTestid(wrapper, "rule-edit").trigger("click");
  await flushPromises();
  return wrapper;
}

const arms = (wrapper) => wrapper.findComponent({ name: "RuleArms" });

describe("Rules → A/B arms (sales funnel F6)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    leads.GET_RuleResults.mockResolvedValue({
      data: {
        rule_id: 4,
        arms: [
          { template_key: "intro", weight: 3, draws: 9, drafted: 8, total: counts(7), versions: [] },
          { template_key: "old", weight: null, draws: 2, drafted: 2, total: counts(2), versions: [] },
        ],
      },
    });
  });

  it("a backend without arms keeps the one template select and sends no arms", async () => {
    const wrapper = await openRule([rule()]);
    expect(arms(wrapper).exists()).toBe(false);
    expect(wrapper.findComponent('[data-testid="rule-template"]').exists()).toBe(true);
    await byTestid(wrapper, "rule-save").trigger("click");
    await flushPromises();
    expect(leads.PATCH_Rule.mock.calls[0][1]).not.toHaveProperty("arms");
    expect(leads.GET_RuleResults).not.toHaveBeenCalled();
  });

  it("the first rule of a channel: variants where the facts list contact modes (the same leads), one template before", async () => {
    leads.GET_Rules.mockResolvedValue({ data: { results: [] } });
    const add = async () => {
      const wrapper = mountOutbound(Rules, { area: "leads.settings", stubs });
      await flushPromises();
      await byTestid(wrapper, "rules-add").trigger("click");
      await flushPromises();
      return wrapper;
    };
    expect(arms(await add()).exists()).toBe(false);
    leads.GET_Fields.mockResolvedValueOnce({ data: { results: [{ name: "contact_mode", kind: "select" }] } });
    expect(arms(await add()).exists()).toBe(true);
  });

  it("edits the arms, sends them with the first arm as the template, and lists the rule as A/B", async () => {
    const wrapper = await openRule([rule({ arms: [{ template_key: "intro", weight: 1 }] })]);
    expect(arms(wrapper).props("modelValue")).toEqual([{ template_key: "intro", weight: 1 }]);
    arms(wrapper).vm.$emit("update:modelValue", [
      { template_key: "audit", weight: 3 },
      { template_key: "intro", weight: 1 },
    ]);
    await byTestid(wrapper, "rule-save").trigger("click");
    await flushPromises();
    expect(leads.PATCH_Rule).toHaveBeenCalledWith(
      4,
      expect.objectContaining({
        template_key: "audit",
        arms: [
          { template_key: "audit", weight: 3 },
          { template_key: "intro", weight: 1 },
        ],
      })
    );
  });

  it("refuses two arms on one template before the request", async () => {
    const wrapper = await openRule([rule({ arms: [{ template_key: "intro", weight: 1 }] })]);
    arms(wrapper).vm.$emit("update:modelValue", [
      { template_key: "intro", weight: 1 },
      { template_key: "intro", weight: 1 },
    ]);
    await byTestid(wrapper, "rule-save").trigger("click");
    await flushPromises();
    expect(leads.PATCH_Rule).not.toHaveBeenCalled();
    expect(arms(wrapper).props("error")).toBe("Each variant needs a different template");
  });

  it("shows the results per arm, a removed arm marked", async () => {
    const wrapper = await openRule([rule({ arms: [{ template_key: "intro", weight: 3 }] })]);
    expect(leads.GET_RuleResults).toHaveBeenCalledWith(4, expect.objectContaining({ date_from: expect.any(String) }));
    const rows = wrapper.findAll('[data-testid="results-row"]');
    expect(rows.map((row) => row.find('[data-column="draws"]').text())).toEqual(["9", "2"]);
    expect(rows[0].find('[data-column="label"]').text()).toContain("100 % of companies");
    expect(rows[1].find('[data-column="label"]').text()).toContain("Removed from the rule");
  });

  it("names an A/B rule's arms in the list", async () => {
    leads.GET_Rules.mockResolvedValue({
      data: {
        results: [
          rule({
            arms: [
              { template_key: "intro", weight: 1 },
              { template_key: "audit", weight: 1 },
            ],
          }),
        ],
      },
    });
    const wrapper = mountOutbound(Rules, { area: "leads.settings", stubs });
    await flushPromises();
    expect(byTestid(wrapper, "rule-row").text()).toContain('Draft from template "intro" / "audit" (A/B)');
  });
});

describe("arm helpers", () => {
  it("reads a rule before arms as one arm and shares the draws by weight", () => {
    expect(armsOf({ template_key: "intro" })).toEqual([{ template_key: "intro", weight: 1 }]);
    const list = [
      { template_key: "a", weight: 3 },
      { template_key: "b", weight: 1 },
    ];
    expect(armShare(list[0], list)).toBe(75);
    expect(armsProblem([{ template_key: "a" }, { template_key: "" }])).toBe("Pick a template for every variant");
    expect(armsProblem(list)).toBe("");
  });
});

describe("A/B draw on the conversation", () => {
  beforeEach(() => vi.clearAllMocks());

  it("only drafts of a real test (more than one arm) are named", () => {
    expect(
      abDraws([
        { data: { message_id: 7, ab: { rule_id: 2, template_key: "audit", arms: 2 } } },
        { data: { message_id: 8, ab: { rule_id: 3, template_key: "intro", arms: 1 } } },
        { data: { message_id: 9 } },
      ])
    ).toEqual({ 7: { rule_id: 2, template_key: "audit" } });
  });

  it("the badge reads the draws of a company with draws; a company without them costs no request", async () => {
    leads.GET_CompanyActivities.mockResolvedValue({ data: { results: [{ data: { message_id: 7, ab: { rule_id: 2, template_key: "audit", arms: 2 } } }] } });
    const company = ref({ id: 5, rule_draws: [{ rule_id: 2 }] });
    const Host = defineComponent({
      setup() {
        provideAbDraws(company);
        return () => h("div", [h(AbDrawBadge, { messageId: 7 }), h(AbDrawBadge, { messageId: 8 })]);
      },
    });
    const wrapper = mount(Host, { global: { stubs: { StatusBadge: { props: ["label"], template: "<span>{{ label }}</span>" } } } });
    await flushPromises();
    expect(leads.GET_CompanyActivities).toHaveBeenCalledWith(5, { kind: "draft", page_size: 100 });
    expect(wrapper.findAll('[data-testid="timeline-ab"]').map((badge) => badge.text())).toEqual(['leads.rules.arms.badge::{"template":"audit","rule":2}']);
    company.value = { id: 6, rule_draws: [] };
    await flushPromises();
    expect(leads.GET_CompanyActivities).toHaveBeenCalledTimes(1);
    expect(wrapper.find('[data-testid="timeline-ab"]').exists()).toBe(false);
  });
});
