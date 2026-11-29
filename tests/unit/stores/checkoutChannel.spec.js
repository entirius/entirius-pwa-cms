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

  it("currentChannelIdx is the first channel the backend lists when none is active", async () => {
    process.env.VUE_APP_CHANNEL = "boot";
    mockGetChannels.mockResolvedValue({ data: { results: [{ idx: "shop-a" }, { idx: "shop-b" }] } });
    const store = await freshStore();
    await store.fetchChannels();
    expect(mockGetChannels).toHaveBeenCalledWith("boot");
    // the env channel does not exist on this backend: the store moves to the first real one
    expect(store.currentChannelIdx).toBe("shop-a");
  });

  it("keeps a stored channel that exists", async () => {
    window.localStorage.setItem("checkout:lastSelectedChannel", "shop-b");
    mockGetChannels.mockResolvedValue({ data: { results: [{ idx: "shop-a" }, { idx: "shop-b" }] } });
    const store = await freshStore();
    await store.fetchChannels();
    expect(store.currentChannelIdx).toBe("shop-b");
  });

  it("with no stored or env channel it does not call the API and stays empty", async () => {
    const store = await freshStore();
    await store.fetchChannels();
    expect(mockGetChannels).not.toHaveBeenCalled();
    expect(store.currentChannelIdx).toBe("");
  });

  it("with a backend that lists no channel it stays empty", async () => {
    window.localStorage.setItem("checkout:lastSelectedChannel", "gone");
    mockGetChannels.mockResolvedValue({ data: { results: [] } });
    const store = await freshStore();
    await store.fetchChannels();
    expect(store.channels).toEqual([]);
  });
});
