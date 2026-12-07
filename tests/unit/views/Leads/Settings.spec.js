import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";

const modules = vi.hoisted(() => new Set());
const readable = vi.hoisted(() => new Set());
const newer = vi.hoisted(() => ({ on: false }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleEnabled: (key) => modules.has(key), isModuleAtLeast: () => newer.on }) }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ can: (area) => readable.has(area) }) }));
// The areas of the section routes (src/router/index.js).
const AREA = {
  LeadsStages: "leads.settings",
  LeadsDealStages: "leads.settings",
  LeadsLeadTypes: "leads.settings",
  LeadsCustomFields: "leads.settings",
  LeadsScoring: "leads.settings",
  LeadsRules: "leads.settings",
  CommunicatorTemplates: "communicator.content",
  CommunicatorSequences: "communicator.content",
  CommunicatorSettings: "communicator.settings",
  LeadsAutomaticMoves: "leads.settings",
  LeadsReplyClassification: "communicator.content",
  LeadsMailboxes: "communicator.settings",
  LeadsSendingHealth: "communicator.settings",
  LeadsDoNotContact: "communicator.settings",
};
const route = vi.hoisted(() => ({ meta: { panel: "leads" } }));
vi.mock("vue-router", () => ({ useRoute: () => route, useRouter: () => ({ resolve: ({ name }) => ({ meta: { area: AREA[name] } }) }) }));

import Settings from "@/views/Leads/Settings.vue";
import { SETTINGS_HUBS } from "@/components/Navigation/nav-routes";
import { t } from "@/i18n";

const RouterLink = { props: ["to"], template: "<a :data-to='to.name'><slot /></a>" };
const BasicCard = { props: ["title"], template: "<section v-bind='$attrs'><slot /></section>" };
const mountHub = (panel) => {
  route.meta = { panel };
  return mount(Settings, { global: { stubs: { RouterLink, BasicCard, FontAwesomeIcon: true, EmptyState: true } } });
};
const sections = (panel = "leads") =>
  mountHub(panel)
    .findAll("a")
    .map((a) => a.attributes("data-to"));

// One hub component for two panels: CRM lists the sales sections, Outreach the sending ones; a section whose module is
// off is not listed. Templates and sequences are the Sequences entry of Outreach, not settings.
describe("CRM and Outreach settings hubs", () => {
  it("lists the sections of the enabled modules only, each in its own panel", () => {
    Object.values(AREA).forEach((area) => readable.add(area));
    modules.clear();
    ["leads", "communicator"].forEach((key) => modules.add(key));
    expect(sections("leads")).toEqual(["LeadsStages", "LeadsLeadTypes"]);
    expect(sections("outreach")).toEqual(["CommunicatorSettings"]);
    modules.delete("communicator");
    expect(sections("leads")).toEqual(["LeadsStages", "LeadsLeadTypes"]);
    expect(sections("outreach")).toEqual([]);
    modules.clear();
    modules.add("communicator");
    expect(sections("leads")).toEqual([]);
    expect(sections("outreach")).toEqual(["CommunicatorSettings"]);
  });

  // FIX-09 #17: a section the guard would refuse is not offered.
  it("leaves out a section whose area the user cannot read", () => {
    ["leads", "communicator"].forEach((key) => modules.add(key));
    readable.clear();
    ["leads.settings", "communicator.content"].forEach((area) => readable.add(area));
    newer.on = true;
    expect(sections("outreach")).toEqual(["LeadsReplyClassification", "LeadsAutomaticMoves"]);
    newer.on = false;
  });

  // Plan 14: one card per group; the outbound sections only on a 0.5.0 backend.
  it("groups the sections and adds the outbound ones on a 0.5.0 backend", () => {
    Object.values(AREA).forEach((area) => readable.add(area));
    ["leads", "communicator"].forEach((key) => modules.add(key));
    newer.on = true;
    const group = (wrapper, key) => wrapper.findAll(`[data-testid="settings-group-${key}"] a`).map((a) => a.attributes("data-to"));
    const crm = mountHub("leads");
    expect(crm.attributes("data-testid")).toBe("leads-settings");
    expect(group(crm, "sales")).toEqual(["LeadsStages", "LeadsDealStages", "LeadsLeadTypes", "LeadsCustomFields", "LeadsScoring"]);
    expect(group(crm, "automation")).toEqual(["LeadsRules"]);
    const outreach = mountHub("outreach");
    expect(outreach.attributes("data-testid")).toBe("outreach-settings");
    expect(group(outreach, "sending")).toEqual(["LeadsMailboxes", "CommunicatorSettings", "LeadsSendingHealth", "LeadsDoNotContact"]);
    expect(group(outreach, "replies")).toEqual(["LeadsReplyClassification", "LeadsAutomaticMoves"]);
    newer.on = false;
  });

  // Acceptance CM12: each section says in one line what it changes, in both languages.
  it.each(["leads", "outreach"])("%s: one line under each section name", (panel) => {
    Object.values(AREA).forEach((area) => readable.add(area));
    ["leads", "communicator"].forEach((key) => modules.add(key));
    const wrapper = mountHub(panel);
    const { sections: hubSections, groups } = SETTINGS_HUBS[panel];
    expect(wrapper.findAll('[data-testid="settings-section-about"]').map((line) => line.text())).toEqual(
      hubSections.filter((section) => wrapper.find(`[data-testid="settings-${section.key}"]`).exists()).map((section) => `leads.settings.about.${section.key}`)
    );
    hubSections.forEach(({ key }) => expect(t(`leads.settings.about.${key}`)).not.toBe(`leads.settings.about.${key}`));
    groups.forEach((key) => expect(t(`leads.settings.groups.${key}`)).not.toBe(`leads.settings.groups.${key}`));
  });
});
