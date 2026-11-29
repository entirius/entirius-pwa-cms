import { describe, it, expect, beforeEach, vi } from "vitest";
import { setActivePinia, createPinia } from "pinia";

const mockGetChannels = vi.fn();
vi.mock("@/api/promo/api", () => ({ GET_Channels: (...a) => mockGetChannels(...a) }));

async function freshStore() {
  setActivePinia(createPinia());
  const mod = await import("@/stores/checkoutChannel.js");
  return mod.useCheckoutChannelStore();
}

describe("checkoutChannel store: channel from the backend, never a literal", () => {
  beforeEach(() => {
    vi.resetModules();
    window.localStorage.clear();
    mockGetChannels.mockReset();
    delete process.env.VUE_APP_CHANNEL;
  });

  it("heals an env channel the backend does not list to the first one it does", async () => {
    process.env.VUE_APP_CHANNEL = "boot";
    mockGetChannels.mockResolvedValue({ data: { results: [{ idx: "shop-a" }, { idx: "shop-b" }] } });
    const store = await freshStore();
    await store.fetchChannels();
    expect(mockGetChannels).toHaveBeenCalledWith("boot");
    expect(store.activeChannelIdx).toBe("shop-a");
  });

  it("keeps a stored channel that exists", async () => {
    window.localStorage.setItem("checkout:lastSelectedChannel", "shop-b");
    mockGetChannels.mockResolvedValue({ data: { results: [{ idx: "shop-a" }, { idx: "shop-b" }] } });
    const store = await freshStore();
    await store.fetchChannels();
    expect(store.activeChannelIdx).toBe("shop-b");
  });
});
