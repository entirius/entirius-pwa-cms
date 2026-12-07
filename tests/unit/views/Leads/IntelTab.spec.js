import { describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { t } from "@/i18n";

const siteintel = vi.hoisted(() => ({ GET_LatestAudit: vi.fn() }));
vi.mock("@/api/siteintel/api", () => siteintel);
const modules = vi.hoisted(() => ({ siteintel: true }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleEnabled: (key) => Boolean(modules[key]) }) }));
const readable = vi.hoisted(() => ({ areas: new Set(["siteintel.audits"]) }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ can: (area) => readable.areas.has(area) }) }));

import IntelTab from "@/views/Leads/tabs/IntelTab.vue";
import { leadsFrame } from "./leadsFrame";

const audit = {
  status: "completed",
  reports: [
    { source: "lighthouse", status: "ok", processed: { strategies: { desktop: { scores: { performance: 0.91 } }, mobile: { scores: {} } } } },
    { source: "heuristic", status: "partial" },
    { source: "newsource", status: "failed" },
  ],
};

async function mountTab(latest, failing = false) {
  siteintel.GET_LatestAudit.mockReset();
  if (failing) siteintel.GET_LatestAudit.mockRejectedValue(new Error("down"));
  else siteintel.GET_LatestAudit.mockResolvedValue(latest);
  const wrapper = mount(IntelTab, { props: { company: { domain: "shop.test" } }, global: { mocks: { $t: t }, components: leadsFrame.components } });
  await flushPromises();
  return wrapper;
}

describe("Leads Intel tab", () => {
  it("renders an audit with translated labels only", async () => {
    const wrapper = await mountTab(audit);
    expect(wrapper.find('[data-testid="intel-score-desktop"]').text()).toContain("91 / 100");
    expect(wrapper.findAll('[data-testid="intel-source"]')).toHaveLength(3);
    expect(wrapper.text()).not.toMatch(/leads\.intel\./);
  });

  it("translates the audit status, report statuses and source names; an unknown source shows as is", async () => {
    const wrapper = await mountTab({ ...audit, status: "expired" });
    expect(wrapper.find('[data-testid="intel-audit-status"]').text()).toBe(t("leads.intel.status.expired"));
    const sources = wrapper.findAll('[data-testid="intel-source"]').map((li) => li.text());
    expect(sources[1]).toBe(`${t("leads.intel.source_names.heuristic")} — ${t("leads.intel.status.partial")}`);
    expect(sources[2]).toBe(`newsource — ${t("leads.intel.status.failed")}`);
  });

  it("without read on the audits it asks nothing (no access-denied toast) and shows no audit", async () => {
    readable.areas.clear();
    const wrapper = await mountTab(audit);
    expect(siteintel.GET_LatestAudit).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="intel-no-audit"]').exists()).toBe(true);
    readable.areas.add("siteintel.audits");
  });

  it("renders the no-audit state translated", async () => {
    const wrapper = await mountTab(null);
    expect(wrapper.find('[data-testid="intel-no-audit"]').exists()).toBe(true);
    expect(wrapper.text()).not.toMatch(/leads\.intel\./);
  });

  // On the Overview of every card now: no siteintel module asks nothing, a failed call reads as "no audit".
  it("without siteintel it asks nothing and shows no audit", async () => {
    modules.siteintel = false;
    const wrapper = await mountTab(audit);
    expect(siteintel.GET_LatestAudit).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="intel-no-audit"]').exists()).toBe(true);
    modules.siteintel = true;
  });

  it("a failed audit call reads as no audit", async () => {
    const wrapper = await mountTab(null, true);
    expect(wrapper.find('[data-testid="intel-no-audit"]').exists()).toBe(true);
  });
});
