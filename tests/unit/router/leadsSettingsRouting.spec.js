import { describe, it, expect, vi, beforeEach } from "vitest";

const mockIsPanelEnabled = vi.fn();
const mockIsModuleEnabled = vi.fn();
const mockIsModuleAtLeast = vi.fn();

// django-access is not under test here: allow-all, as without the module.
vi.mock("@/stores/access", () => ({
  useAccessStore: () => ({ can: () => true, canAny: () => true, ensureLoaded: () => Promise.resolve(), available: false, isStaff: true }),
}));
vi.mock("@/stores/munin", () => ({
  useMuninStore: () => ({
    loaded: true,
    isPanelEnabled: mockIsPanelEnabled,
    isModuleEnabled: mockIsModuleEnabled,
    isModuleAtLeast: mockIsModuleAtLeast,
    ensureLoaded: vi.fn(),
  }),
}));
vi.mock("@/stores/user", () => ({ useUserStore: () => ({ isAuth: true }) }));

import router from "@/router";
import { panels } from "@/configs/access";

// Two panels along the backend modules: CRM (leads, /crm) and Outreach (communicator, /outreach); each its own
// settings hub. Route names did not change, the old addresses redirect.
describe("CRM and Outreach routing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsPanelEnabled.mockReturnValue(true);
    mockIsModuleEnabled.mockReturnValue(true);
    mockIsModuleAtLeast.mockReturnValue(true);
  });

  it("registers Outreach on communicator's areas and no Communicator panel", () => {
    expect(panels.find((p) => p.idx === "communicator")).toBeUndefined();
    const outreach = panels.find((p) => p.idx === "outreach");
    expect(outreach).toMatchObject({ name: "Outreach", root: "/outreach/inbox", labelKey: "panels.outreach" });
    expect(outreach.areas.every((area) => area.startsWith("communicator."))).toBe(true);
  });

  it("the screens resolve under their panel, by their old names", async () => {
    for (const [path, name, panel] of [
      ["/crm/settings", "LeadsSettings", "leads"],
      ["/crm/settings/stages", "LeadsStages", "leads"],
      ["/crm/board", "LeadsBoard", "leads"],
      ["/outreach", "LeadsInbox", "outreach"],
      ["/outreach/approvals", "LeadsApprovals", "outreach"],
      ["/outreach/conversations/4", "LeadsConversation", "outreach"],
      ["/outreach/sequences", "CommunicatorSequences", "outreach"],
      ["/outreach/sequences/templates", "CommunicatorTemplates", "outreach"],
      ["/outreach/sequences/templates/3", "CommunicatorTemplateEdit", "outreach"],
      ["/outreach/sequences/texts", "CommunicatorTexts", "outreach"],
      ["/outreach/settings", "OutreachSettings", "outreach"],
      ["/outreach/settings/sending", "CommunicatorSettings", "outreach"],
      ["/outreach/settings/automatic-moves", "LeadsAutomaticMoves", "outreach"],
    ]) {
      await router.push(path);
      expect(router.currentRoute.value.name, path).toBe(name);
      expect(router.currentRoute.value.meta.panel, path).toBe(panel);
    }
  });

  it.each([
    ["/communicator", "/outreach/inbox"],
    ["/communicator/templates", "/outreach/sequences/templates"],
    ["/communicator/templates/7", "/outreach/sequences/templates/7"],
    ["/communicator/sequences", "/outreach/sequences"],
    ["/communicator/settings", "/outreach/settings/sending"],
    ["/crm/stages", "/crm/settings/stages"],
    ["/crm/settings/lead-types", "/crm/settings/company-types"],
    ["/crm/inbox", "/outreach/inbox"],
    ["/crm/inbox?filter=draft", "/outreach/inbox?filter=draft"],
    ["/crm/inbox/51?from=approvals", "/outreach/inbox/51?from=approvals"],
    ["/crm/conversations", "/outreach/inbox"],
    ["/crm/conversations/23#last", "/outreach/conversations/23#last"],
    ["/crm/approvals?channel=x", "/outreach/approvals?channel=x"],
    ["/crm/settings/sequences", "/outreach/sequences"],
    ["/crm/settings/templates", "/outreach/sequences/templates"],
    ["/crm/settings/templates/3", "/outreach/sequences/templates/3"],
    ["/crm/settings/mailboxes", "/outreach/settings/mailboxes"],
    ["/crm/settings/mailboxes/4?tab=x", "/outreach/settings/mailboxes/4?tab=x"],
    ["/crm/settings/sending", "/outreach/settings/sending"],
    ["/crm/settings/sending-health", "/outreach/settings/sending-health"],
    ["/crm/settings/do-not-contact", "/outreach/settings/do-not-contact"],
    ["/crm/settings/reply-classification", "/outreach/settings/reply-classification"],
    ["/crm/settings/automatic-moves", "/outreach/settings/automatic-moves"],
    ["/leads/inbox/9", "/outreach/inbox/9"],
  ])("the old address %s lands on %s (query and hash kept)", async (from, to) => {
    await router.push(from);
    expect(router.currentRoute.value.fullPath).toBe(to);
  });

  it("the CRM settings sections stay under /crm/settings", async () => {
    for (const key of ["stages", "deal-stages", "company-types", "custom-fields", "scoring", "rules"]) {
      await router.push(`/crm/settings/${key}`);
      expect(router.currentRoute.value.path).toBe(`/crm/settings/${key}`);
    }
  });

  it("a section whose module is off is not reachable", async () => {
    await router.push("/crm/board");
    mockIsModuleEnabled.mockImplementation((m) => m !== "communicator");
    await router.push("/outreach/settings/sending");
    expect(router.currentRoute.value.name).not.toBe("CommunicatorSettings");
  });

  // Plan 14: the outbound screens need communicator / leads 0.5.0; an older backend never reaches them.
  it("the outbound screens resolve on 0.5.0 and stay dormant on an older backend", async () => {
    const screens = [
      ["/outreach/approvals", "LeadsApprovals"],
      ["/outreach/settings/mailboxes", "LeadsMailboxes"],
      ["/outreach/settings/mailboxes/new", "LeadsMailboxEdit"],
      ["/outreach/settings/sending-health", "LeadsSendingHealth"],
      ["/outreach/settings/do-not-contact", "LeadsDoNotContact"],
      ["/outreach/settings/reply-classification", "LeadsReplyClassification"],
      ["/outreach/settings/automatic-moves", "LeadsAutomaticMoves"],
    ];
    for (const [path, name] of screens) {
      await router.push(path);
      expect(router.currentRoute.value.name).toBe(name);
    }
    mockIsModuleAtLeast.mockReturnValue(false);
    for (const [path, name] of screens) {
      await router.push(path);
      expect(router.currentRoute.value.name).not.toBe(name);
    }
    expect(mockIsModuleAtLeast).toHaveBeenCalledWith("communicator", "0.5.0");
  });

  // S5 (walk 3): an unknown address is the not-found page inside the shell of the panel its first segment names.
  it("an unknown address resolves to the not-found page of its panel, outside a panel to none", async () => {
    await router.push("/crm/no-such-page/7");
    expect(router.currentRoute.value.name).toBe("NotFound");
    expect(router.currentRoute.value.meta.panel).toBe("leads");
    await router.push("/outreach/no-such-page");
    expect(router.currentRoute.value.meta.panel).toBe("outreach");
    await router.push("/no-such-panel");
    expect(router.currentRoute.value.name).toBe("NotFound");
    expect(router.currentRoute.value.meta.panel).toBeNull();
  });
});
