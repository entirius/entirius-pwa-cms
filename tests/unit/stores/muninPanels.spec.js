import { describe, it, expect, vi, beforeEach } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const api = vi.hoisted(() => ({ GET_Modules: vi.fn() }));
vi.mock("@/api/munin/api", () => api);

import { useMuninStore, parseEnvPanels } from "@/stores/munin";

// CRM (panel `leads`) and Outreach follow their backend modules: leads → CRM, communicator → Outreach. Neither module
// turns the other panel on, and Outreach needs no VUE_APP_PANELS entry.
async function panelsFor(modules) {
  api.GET_Modules.mockResolvedValue({
    data: { modules: Object.fromEntries(Object.entries(modules).map(([key, on]) => [key, { enabled_in_cms: on }])) },
  });
  const munin = useMuninStore();
  await munin.fetchModules();
  return ["leads", "outreach"].filter((idx) => munin.isPanelEnabled(idx));
}

describe("munin: the CRM and Outreach panels", () => {
  beforeEach(() => setActivePinia(createPinia()));

  it.each([
    [{ leads: true, communicator: true }, ["leads", "outreach"]],
    [{ leads: true }, ["leads"]],
    [{ communicator: true }, ["outreach"]],
    [{ leads: true, communicator: false }, ["leads"]],
    [{ leads: false, communicator: true }, ["outreach"]],
    [{ siteintel: true, notifications: true }, []],
  ])("modules %o enable %o", async (modules, expected) => {
    expect(await panelsFor(modules)).toEqual(expected);
  });
});

describe("munin: the VUE_APP_PANELS fallback", () => {
  it("leads brings Outreach along (deploys never list it)", () => {
    expect([...parseEnvPanels("pim, leads")]).toEqual(["pim", "leads", "outreach"]);
  });

  it("without leads there is no Outreach", () => {
    expect([...parseEnvPanels("pim")]).toEqual(["pim"]);
  });
});
