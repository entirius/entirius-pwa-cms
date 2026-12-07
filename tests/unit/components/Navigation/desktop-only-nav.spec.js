import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import { setActivePinia, createPinia } from "pinia";
import { buildNavRoutes, filterNavRoutes } from "@/components/Navigation/nav-routes";
import { useMuninStore } from "@/stores/munin";
import BottomTabBar from "@/boots/BottomTabBar/index.vue";

vi.mock("vue-router", () => ({
  useRoute: () => ({ path: "/crm/companies", meta: { panel: "leads" }, params: {}, query: {} }),
  useRouter: () => null,
}));

const LEADS_MODULES = new Set(["leads", "communicator"]);
const routesFor = (panel, isDesktop, modules = LEADS_MODULES) =>
  filterNavRoutes(buildNavRoutes(), { panel, isDesktop, isModuleEnabled: (key) => modules.has(key) }).map(
    (r) => r.route
  );

const setViewport = (desktop) =>
  vi.stubGlobal("matchMedia", () => ({
    matches: desktop,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

const mountTabBar = () =>
  mount(BottomTabBar, {
    global: { stubs: { RouterLink: { props: ["to"], template: "<a :data-to='to.path'><slot /></a>" } } },
  });

describe("CRM and Outreach nav (two panels along the backend modules)", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    const munin = useMuninStore();
    munin.loaded = true;
    munin.modules = [...LEADS_MODULES].map((key) => ({ key, enabled_in_cms: true }));
  });
  afterEach(() => vi.unstubAllGlobals());

  const atLeast = (panel, isDesktop, modules = LEADS_MODULES) =>
    filterNavRoutes(buildNavRoutes(), {
      panel,
      isDesktop,
      isModuleEnabled: (key) => modules.has(key),
      isModuleAtLeast: () => true,
    }).map((r) => r.route);

  it("CRM at a desk: Pipeline · Companies · Tasks · Reports · Settings; at most five", () => {
    expect(atLeast("leads", true)).toEqual(["/crm/deals/board", "/crm/companies", "/crm/today", "/crm/reports", "/crm/settings"]);
  });

  it("CRM on a phone: Pipeline · Companies · Tasks in the bottom tab bar", () => {
    expect(atLeast("leads", false)).toEqual(["/crm/deals/board", "/crm/companies", "/crm/today"]);
  });

  it("Outreach at a desk: Inbox · Approvals · Sequences · Settings; on a phone without Settings", () => {
    expect(atLeast("outreach", true)).toEqual(["/outreach/inbox", "/outreach/approvals", "/outreach/sequences", "/outreach/settings"]);
    expect(atLeast("outreach", false)).toEqual(["/outreach/inbox", "/outreach/approvals", "/outreach/sequences"]);
  });

  it("an older leads (no 0.5.0): Companies · Tasks, Settings at a desk; no Pipeline or Reports", () => {
    expect(routesFor("leads", true)).toEqual(["/crm/companies", "/crm/today", "/crm/settings"]);
    expect(routesFor("leads", false)).toEqual(["/crm/companies", "/crm/today"]);
    setViewport(false);
    expect(mountTabBar().findAll("a").map((a) => a.attributes("data-to"))).toEqual(["/crm/companies", "/crm/today"]);
  });

  it("an entry whose backend module is off is not listed; no CRM entry needs communicator", () => {
    expect(atLeast("leads", true, new Set(["communicator"]))).toEqual(["/crm/today", "/crm/settings"]);
    expect(atLeast("outreach", true, new Set(["leads"]))).toEqual(["/outreach/settings"]);
    expect(atLeast("leads", true, new Set(["leads"]))).toEqual(atLeast("leads", true));
  });

  // Approvals needs communicator 0.5.0 and carries the badge; usable on a phone now
  it("Approvals shows with communicator >= 0.5.0 on every width and carries the approvals badge", () => {
    const filter = (version, isDesktop = true) =>
      filterNavRoutes(buildNavRoutes(), {
        panel: "outreach",
        isDesktop,
        isModuleEnabled: (key) => LEADS_MODULES.has(key),
        isModuleAtLeast: () => version,
      });
    const approvals = filter(true).find((entry) => entry.route === "/outreach/approvals");
    expect(approvals).toMatchObject({ badge: "approvals" });
    expect(approvals.desktopOnly).toBeUndefined();
    expect(filter(false).map((entry) => entry.route)).not.toContain("/outreach/approvals");
    expect(filter(true, false).map((entry) => entry.route)).toContain("/outreach/approvals");
  });
});

describe("Enricher nav", () => {
  it("three entries on every screen: Review · Studio · Settings (runs and the setup screens are their tabs)", () => {
    const entries = ["/enrichment", "/enrichment/studio", "/enrichment/settings"];
    expect(routesFor("enricher", false)).toEqual(entries);
    expect(routesFor("enricher", true)).toEqual(entries);
  });
});
