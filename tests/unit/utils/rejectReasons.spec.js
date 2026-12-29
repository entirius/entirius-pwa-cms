import { describe, it, expect, vi, beforeEach } from "vitest";

const api = vi.hoisted(() => ({ GET_RejectReasons: vi.fn() }));
vi.mock("@/api/communicator/api", () => api);
vi.mock("@/stores/leadsChannel", () => ({ useLeadsChannelStore: () => ({ activeChannelIdx: "shop-eu" }) }));

import { clearRejectReasons, loadRejectReasons } from "@/utils/rejectReasons";

const REASONS = [{ code: "not_a_fit", label: "Not a fit", requires_note: false }];

describe("loadRejectReasons", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRejectReasons();
  });

  it("a failed call is asked again, the answer is kept", async () => {
    api.GET_RejectReasons.mockRejectedValueOnce({ httpStatus: 502 }).mockResolvedValue({ data: { results: REASONS } });
    expect(await loadRejectReasons()).toBe(null);
    expect(await loadRejectReasons()).toEqual(REASONS);
    await loadRejectReasons();
    expect(api.GET_RejectReasons).toHaveBeenCalledTimes(2);
  });

  it("a communicator without reasons (404) is asked once", async () => {
    api.GET_RejectReasons.mockRejectedValue({ httpStatus: 404 });
    expect(await loadRejectReasons()).toBe(null);
    expect(await loadRejectReasons()).toBe(null);
    expect(api.GET_RejectReasons).toHaveBeenCalledTimes(1);
  });
});
