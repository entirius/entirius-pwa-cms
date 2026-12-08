// A saved product card: the toast names a toggle's new state, and the card stays mounted (no gallery reload).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

const mockGetProduct = vi.fn();
const mockPatchProduct = vi.fn();

vi.mock("@/api/pim/api", () => ({
  GET_Product: (...a) => mockGetProduct(...a),
  PATCH_Product: (...a) => mockPatchProduct(...a),
  DELETE_Product: vi.fn(),
  POST_ToggleOverride: vi.fn(),
  GET_FeatureSetsGlobal: vi.fn().mockResolvedValue({ data: { results: [] } }),
}));
vi.mock("@/api/atlas/api", () => ({ GET_BulkHasChanges: vi.fn().mockResolvedValue({ data: {} }) }));
const loaderLog = [];
vi.mock("@/stores/loader", () => ({
  useLoaderStore: () => ({ loaderStart: () => loaderLog.push("start"), loaderFinish: () => loaderLog.push("finish") }),
}));
const mockSpawn = vi.fn();
vi.mock("@/stores/notify", () => ({
  useNotifyStore: () => ({ spawnNotification: mockSpawn }),
}));
vi.mock("@/stores/pimChannel", () => ({
  usePimChannelStore: () => ({ activeChannelIdx: "default", channels: [], activeChannelLanguages: ["pl"] }),
}));
// The AI menu stays dormant here (enrichment module off).
vi.mock("@/views/Pim/components/enrichment/useAiWorkers", () => ({
  useAiWorkers: () => ({ workers: [], enabled: false, usable: false }),
}));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isPanelEnabled: () => false }) }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ can: () => true }) }));
vi.mock("@/composables/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({ isDirty: false, pendingNav: null, snapshot() {}, track() {} }),
}));

import ProductDetail from "@/views/Pim/ProductDetail.vue";
import MediaGallery from "@/views/Pim/components/MediaGallery.vue";

async function mountDetail() {
  mockGetProduct.mockResolvedValue({ data: { sku: "CHAIR-001", ean: "", visibility: "visible", is_enabled: true } });
  const wrapper = mount(ProductDetail, {
    global: {
      mocks: { $route: { params: { sku: "CHAIR-001" }, query: {}, hash: "" } },
      stubs: { Teleport: true, BasicTabs: true, PimChannelSelect: true, MediaGallery: true },
    },
  });
  await flushPromises();
  return wrapper;
}

describe("ProductDetail.saveProduct — after the save", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPatchProduct.mockResolvedValue({ data: {} });
  });

  it("names the new state of a switched-off product, not the field", async () => {
    const wrapper = await mountDetail();
    wrapper.vm.form.is_enabled = false;
    await wrapper.vm.saveProduct();
    const toast = mockSpawn.mock.calls.map(([n]) => n).find((n) => n.type === "positive");
    expect(toast.msg).toBe("pim.product_saved: pim.disabled");
  });

  it("re-reads the product without unmounting the card and its gallery", async () => {
    const wrapper = await mountDetail();
    const gallery = wrapper.findComponent(MediaGallery).vm;
    wrapper.vm.form.is_enabled = false;
    await wrapper.vm.saveProduct();
    await flushPromises();
    expect(mockGetProduct).toHaveBeenCalledTimes(2);
    expect(wrapper.findComponent(MediaGallery).vm).toBe(gallery);
  });

  it("lifts the overlay once the save is done, before the product is read again", async () => {
    const wrapper = await mountDetail();
    let overlayAtReread = null;
    mockGetProduct.mockImplementation(async () => {
      overlayAtReread = loaderLog.at(-1);
      return { data: { sku: "CHAIR-001", ean: "", visibility: "visible", is_enabled: false } };
    });
    loaderLog.length = 0;
    wrapper.vm.form.is_enabled = false;
    await wrapper.vm.saveProduct();
    expect(loaderLog[0]).toBe("start");
    expect(overlayAtReread).toBe("finish");
  });
});
