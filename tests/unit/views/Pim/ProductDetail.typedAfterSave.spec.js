// After a save the card is open while the product is read again: what is typed meanwhile stays (real useUnsavedChanges).
// Edits go through `w.vm.$.proxy`: test-utils' `w.vm` hands back raw data, whose writes no watcher sees.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

const api = vi.hoisted(() => ({
  GET_Product: vi.fn(),
  PATCH_Product: vi.fn(),
  DELETE_Product: vi.fn(),
  POST_ToggleOverride: vi.fn(),
  GET_FeatureSetsGlobal: vi.fn(() => Promise.resolve({ data: { results: [] } })),
}));
vi.mock("@/api/pim/api", () => api);
vi.mock("@/api/atlas/api", () => ({ GET_BulkHasChanges: vi.fn().mockResolvedValue({ data: {} }) }));
vi.mock("@/stores/loader", () => ({ useLoaderStore: () => ({ loaderStart() {}, loaderFinish() {} }) }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));
vi.mock("@/stores/pimChannel", () => ({
  usePimChannelStore: () => ({ activeChannelIdx: "default", channels: [], activeChannelLanguages: ["pl"] }),
}));
vi.mock("@/views/Pim/components/enrichment/useAiWorkers", () => ({
  useAiWorkers: () => ({ workers: [], enabled: false, usable: false }),
}));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isPanelEnabled: () => false }) }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ can: () => true }) }));

import ProductDetail from "@/views/Pim/ProductDetail.vue";

const PRODUCT = { sku: "CHAIR-001", ean: "", weight: "1.000", width: "", visibility: 4, is_enabled: true, attributes: [{ feature_idx: "color", value_txt: "red" }], categories: [] };

async function mountDetail() {
  api.GET_Product.mockImplementation(() => Promise.resolve({ data: structuredClone(PRODUCT) }));
  const wrapper = mount(ProductDetail, {
    global: {
      mocks: { $route: { params: { sku: "CHAIR-001" }, query: {}, hash: "" } },
      stubs: { Teleport: true, BasicTabs: true, PimChannelSelect: true, MediaGallery: true },
    },
  });
  await flushPromises();
  return { wrapper, vm: wrapper.vm.$.proxy };
}

// Saves and stops where the product is being read again; `answer(data)` lets that read finish.
async function saveUntilReread(vm) {
  let answer;
  api.GET_Product.mockImplementationOnce(() => new Promise((resolve) => (answer = (data) => resolve({ data: { ...structuredClone(PRODUCT), ...data } }))));
  const saving = vm.saveProduct();
  await flushPromises();
  return async (data) => {
    answer(data);
    await saving;
    await flushPromises();
  };
}

describe("ProductDetail — typing while the saved product is read again", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.PATCH_Product.mockResolvedValue({ data: {} });
  });

  it("keeps a field typed meanwhile as unsaved; every other field takes the stored value", async () => {
    const { vm } = await mountDetail();
    vm.form.weight = "2";
    const answer = await saveUntilReread(vm);
    expect(vm.isDirty).toBe(false); // stored: leaving now asks nothing
    vm.form.width = "30";
    await answer({ weight: "2.000" });
    expect(vm.form).toMatchObject({ weight: "2.000", width: "30" });
    expect(vm.isDirty).toBe(true);
    await vm.saveProduct();
    expect(api.PATCH_Product.mock.lastCall[2]).toEqual({ width: "30" });
  });

  it("keeps attributes and categories edited meanwhile; the saved ones are not sent again", async () => {
    const { vm } = await mountDetail();
    const blue = [{ feature_idx: "color", value_txt: "blue" }];
    const green = [{ feature_idx: "color", value_txt: "green" }];
    vm.onAttributesChange(blue);
    const answer = await saveUntilReread(vm);
    expect(vm.changedAttributes).toBe(null);
    const shown = vm.product.attributes;
    vm.onAttributesChange(green);
    vm.onCategoryIdxsChange(["chairs"]);
    await answer({ attributes: blue });
    expect(vm.product.attributes).toBe(shown); // the editor keeps its rows with the edit
    expect(vm.isDirty).toBe(true);
    await vm.saveProduct();
    expect(api.PATCH_Product.mock.lastCall[2]).toEqual({ attributes: green, category_idxs: ["chairs"] });
  });

  it("switching an inheritance flag keeps the unsaved edits", async () => {
    const { vm } = await mountDetail();
    vm.form.width = "30";
    await vm._applyInheritanceFlag("name_inherit", false);
    await flushPromises();
    expect(vm.form.width).toBe("30");
    expect(vm.isDirty).toBe(true);
  });

  it("nothing typed: the card shows the fresh product and is clean", async () => {
    const { vm } = await mountDetail();
    vm.form.weight = "2";
    await (await saveUntilReread(vm))({ weight: "2.000", ean: "5901234123457" });
    expect(vm.form).toMatchObject({ weight: "2.000", ean: "5901234123457" });
    expect(vm.isDirty).toBe(false);
  });

  it("a refused save keeps the edits, and Save in the leave dialog then stays on the card", async () => {
    const { vm } = await mountDetail();
    vm.form.weight = "2";
    await flushPromises();
    api.PATCH_Product.mockRejectedValue({ message: "Invalid input" });
    const leaving = vm.guardNavigation("/elsewhere");
    await vm.saveAndLeave();
    expect(await leaving).toBe(false);
    expect(vm.form.weight).toBe("2");
    expect(vm.isDirty).toBe(true);
  });

  it("Save in the leave dialog leaves once stored, without reading the card again", async () => {
    const { vm } = await mountDetail();
    vm.form.weight = "2";
    await flushPromises();
    const leaving = vm.guardNavigation("/elsewhere");
    api.GET_Product.mockClear();
    await vm.saveAndLeave();
    expect(await leaving).toBe(true);
    expect(api.GET_Product).not.toHaveBeenCalled();
  });
});
