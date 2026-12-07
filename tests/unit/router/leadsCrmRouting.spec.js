import { describe, it, expect, vi, beforeEach } from "vitest";
import en from "@/i18n/locales/en.json";
import pl from "@/i18n/locales/pl.json";

const mockIsModuleAtLeast = vi.fn();
vi.mock("@/stores/access", () => ({
  useAccessStore: () => ({ can: () => true, canAny: () => true, ensureLoaded: () => Promise.resolve(), available: false, isStaff: true }),
}));
vi.mock("@/stores/munin", () => ({
  useMuninStore: () => ({ loaded: true, isPanelEnabled: () => true, isModuleEnabled: () => true, isModuleAtLeast: mockIsModuleAtLeast, ensureLoaded: vi.fn() }),
}));
vi.mock("@/stores/user", () => ({ useUserStore: () => ({ isAuth: true }) }));

import router from "@/router";
import { panels } from "@/configs/access";
import { AREAS } from "@/configs/areas";
import { LEADS_SETTINGS_SECTIONS } from "@/components/Navigation/nav-routes";
import { companyIdFromSubjectRef, companySubjectRef, contactIdFromRef, contactSubjectRef, routeForSubjectRef } from "@/utils/subjectRef";

// Plan 15 (Leads CRM screens): routes, the todo.tasks area, the settings sections, the subject refs.
describe("Leads CRM routing and access", () => {
  beforeEach(() => mockIsModuleAtLeast.mockReturnValue(true));

  it.each([
    ["/leads", "/crm/deals/board"],
    ["/leads/today", "/crm/today"],
    ["/leads/companies/7?tab=tasks", "/crm/companies/7?tab=tasks"],
    ["/leads/companies?stage=won&page=2", "/crm/companies?stage=won&page=2"],
    ["/leads/settings/templates/3", "/outreach/sequences/templates/3"],
    ["/leads/companies/a%20b%3Fc?tab=tasks#notes", "/crm/companies/a%20b%3Fc?tab=tasks#notes"],
  ])("the old address %s redirects to %s, path and query kept", async (from, to) => {
    await router.push(from);
    expect(router.currentRoute.value.fullPath).toBe(to);
  });

  it("the pipeline is the panel root; Tasks, the fallback, gates its own blocks (no area, no module)", async () => {
    const leads = panels.find((p) => p.idx === "leads");
    expect(leads).toMatchObject({ root: "/crm/deals/board", fallback: "/crm/today" });
    expect(leads.areas).toContain(AREAS.TODO_TASKS);
    expect(leads.areas.some((area) => area.startsWith("communicator."))).toBe(false);
    await router.push("/crm");
    expect(router.currentRoute.value.name).toBe("LeadsDealsBoard");
    expect(router.resolve("/crm/today").meta).toMatchObject({ page: true, panel: "leads" });
    expect(router.resolve("/crm/today").meta.area).toBeUndefined();
  });

  it("Companies is a full-width page; Reports a desk page on leads 0.5.0", () => {
    expect(router.resolve("/crm/companies").meta).toMatchObject({ page: true, area: AREAS.LEADS_COMPANIES });
    expect(router.resolve("/crm/reports").meta).toMatchObject({ desktop: true, moduleVersion: "0.5.0", area: AREAS.LEADS_COMPANIES });
    expect(router.resolve("/crm/history").meta).toMatchObject({ desktop: true, moduleVersion: "0.5.0", area: AREAS.LEADS_COMPANIES });
    expect(router.resolve("/crm/companies/5").meta.crumbParent).toBe("LeadsCompanies");
  });

  it("Custom fields, Scoring and Rules are sections of Settings on leads 0.5.0", async () => {
    ["custom-fields", "scoring", "rules"].forEach((key) => {
      const section = LEADS_SETTINGS_SECTIONS.find((s) => s.key === key);
      expect(section).toMatchObject({ module: "leads", minVersion: "0.5.0" });
      expect(router.resolve({ name: section.route }).meta).toMatchObject({ area: AREAS.LEADS_SETTINGS, moduleVersion: "0.5.0" });
    });
    await router.push("/crm/companies");
    mockIsModuleAtLeast.mockReturnValue(false);
    await router.push("/crm/settings/scoring");
    expect(router.currentRoute.value.path).toBe("/crm/today");
  });

  it("the todo.tasks area is named in both languages", () => {
    expect(en.access.areas.todo.tasks).toBeTruthy();
    expect(pl.access.areas.todo.tasks).toBeTruthy();
  });

  it("subject refs: a company task opens its card; contact refs both ways", () => {
    expect(routeForSubjectRef(companySubjectRef(5))).toEqual({ name: "LeadsThread", params: { id: 5 }, query: { tab: "timeline" } });
    expect(companyIdFromSubjectRef(companySubjectRef(9))).toBe(9);
    expect(contactIdFromRef(contactSubjectRef(3))).toBe(3);
    expect(contactIdFromRef("leads.Deal:3")).toBeNull();
    expect(contactSubjectRef(null)).toBe("");
  });
});

// Plan 16 (Leads CRM deals): the deal routes, the nav entry, the Deal stages section, the deal ref of the bell.
describe("Leads CRM deals routing", () => {
  beforeEach(() => mockIsModuleAtLeast.mockReturnValue(true));

  it("Deals list, board and card ride leads.companies on leads 0.5.0; the board (the panel root) works on every width", () => {
    expect(router.resolve("/crm/deals").meta).toMatchObject({ page: true, area: AREAS.LEADS_COMPANIES, moduleVersion: "0.5.0" });
    expect(router.resolve("/crm/deals").meta.desktop).toBeUndefined();
    expect(router.resolve("/crm/deals").meta.crumbParent).toBeUndefined();
    const board = router.resolve("/crm/deals/board").meta;
    expect(board).toMatchObject({ page: true, titleKey: "leads.pipeline.title", area: AREAS.LEADS_COMPANIES });
    expect(board.desktop).toBeUndefined();
    expect(board.desktopBack).toBeUndefined();
    expect(board.crumbParent).toBeUndefined();
    expect(router.resolve("/crm/deals/5")).toMatchObject({ name: "LeadsDeal", meta: { crumbParent: "LeadsDealsBoard", area: AREAS.LEADS_COMPANIES } });
  });

  it("an older backend: every deal route goes to the panel root", async () => {
    await router.push("/crm/companies");
    mockIsModuleAtLeast.mockReturnValue(false);
    await router.push("/crm/deals/5");
    expect(router.currentRoute.value.path).toBe("/crm/today");
  });

  it("Deal stages is a Sales process section on leads.settings", () => {
    const section = LEADS_SETTINGS_SECTIONS.find((s) => s.key === "deal-stages");
    expect(section).toMatchObject({ group: "sales", module: "leads", minVersion: "0.5.0" });
    expect(router.resolve({ name: section.route }).meta).toMatchObject({ area: AREAS.LEADS_SETTINGS, crumbParent: "LeadsSettings" });
    expect(en.nav.leads_deal_stages).toBeTruthy();
    expect(pl.nav.leads_deal_stages).toBeTruthy();
  });

  it("the bell opens a deal ref on the deal card", () => {
    expect(routeForSubjectRef("leads.Deal:12")).toEqual({ name: "LeadsDeal", params: { id: 12 } });
    expect(companyIdFromSubjectRef("leads.Deal:12")).toBeNull();
  });
});
