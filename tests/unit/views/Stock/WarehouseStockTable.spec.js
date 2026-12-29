import { describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

vi.mock("@/api/stock/api", () => ({
  GET_WarehouseProducts: vi.fn().mockResolvedValue({
    data: {
      results: [
        { sku: "SKU-1", quantity: 5, has_stock: true, dispatch_resolved: null },
        { sku: "SKU-2", quantity: 0, has_stock: false, dispatch_resolved: null },
      ],
      count: 2,
    },
  }),
  PATCH_WarehouseStock: vi.fn(),
}));
vi.mock("@/api/pim/api", () => ({ GET_Products: vi.fn() }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isPanelEnabled: (panel) => panel === "pim" }) }));
const access = vi.hoisted(() => ({ areas: null }));
vi.mock("@/stores/access", () => ({
  useAccessStore: () => ({ can: (area) => access.areas === null || access.areas.includes(area) }),
}));
vi.mock("@/stores/pimChannel", () => ({ usePimChannelStore: () => ({ activeChannelIdx: "shop-pl" }) }));
vi.mock("@/stores/loader", () => ({ useLoaderStore: () => ({ loaderStart() {}, loaderFinish() {} }) }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification() {} }) }));
vi.mock("@/composables/useFormErrors", () => ({
  useFormErrors: () => ({ handleApiError: vi.fn() }),
  extractApiMessage: (e, fallback) => fallback,
}));

import { GET_Products } from "@/api/pim/api";
import NumberInput from "@/boots/NumberInput/index.vue";
import DataTable from "@/boots/DataTable/index.vue";
import WarehouseStockTable from "@/views/Stock/WarehouseStockTable.vue";

const activeWarehouse = { code: "main", name: "Main", source_type: "manual" };

function mountTable(warehouse = activeWarehouse, extraStubs = {}) {
  return mount(WarehouseStockTable, {
    global: {
      provide: { activeWarehouse: () => warehouse },
      components: { NumberInput, DataTable },
      stubs: { StockWarehousePicker: true, ActionBar: true, Pagination: true, ImportCSVModal: true, ...extraStubs },
    },
  });
}

// Plan 38 review: the DataTable quantity cell wires NumberInput to onQtyChange/getDisplayQty. A shallow render
// (DataTable stubbed) never exercises that binding — mount it for real.
describe("WarehouseStockTable quantity cell", () => {
  it("shows the stored quantity and marks a row dirty on change", async () => {
    const wrapper = mountTable();
    await flushPromises();

    const inputs = wrapper.findAll(".number-input__value");
    expect(inputs).toHaveLength(2);
    expect(inputs[0].element.value).toBe("5");
    expect(inputs[1].element.value).toBe("0");
    expect(wrapper.vm.isDirty("SKU-1")).toBe(false);

    await inputs[0].setValue("9");
    expect(wrapper.vm.isDirty("SKU-1")).toBe(true);
    expect(wrapper.vm.getDisplayQty({ sku: "SKU-1", has_stock: true, quantity: 5 })).toBe("9");
  });

  it("stays dirty once changed, even back at the original digits (pre-existing: onQtyChange compares the emitted string to the numeric quantity)", async () => {
    const wrapper = mountTable();
    await flushPromises();

    const inputs = wrapper.findAll(".number-input__value");
    await inputs[0].setValue("9");
    expect(wrapper.vm.isDirty("SKU-1")).toBe(true);

    await inputs[0].setValue("5");
    expect(wrapper.vm.isDirty("SKU-1")).toBe(true);
  });
});

// Plan 40 review: the picker leads the actions row and the primary Save stays rightmost (R5); an integration
// warehouse has no actions, so no ActionBar (a phone would show its "Actions" label above a lone select).
// The picker is a header control: a phone pins the actions row (PageHeader below 1024 px) and the picker stays out of it.
describe("WarehouseStockTable header", () => {
  const PageHeader = {
    template: '<header><div class="controls"><slot name="controls" /></div><div class="actions"><slot name="actions" /></div></header>',
  };

  it("a manual warehouse: the picker among the controls, the ActionBar alone in the actions", async () => {
    const wrapper = mountTable(activeWarehouse, { PageHeader });
    await flushPromises();
    const tags = (sel) => wrapper.findAll(`${sel} *`).map((el) => el.element.tagName.toLowerCase());
    expect(tags(".controls")).toEqual(["stock-warehouse-picker-stub"]);
    expect(tags(".actions")).toEqual(["action-bar-stub"]);
  });

  it("an integration warehouse: the picker alone", async () => {
    const wrapper = mountTable({ ...activeWarehouse, source_type: "integration" }, { PageHeader });
    await flushPromises();
    expect(wrapper.find("stock-warehouse-picker-stub").exists()).toBe(true);
    expect(wrapper.find("action-bar-stub").exists()).toBe(false);
  });
});

// Names and pictures: one PIM request per page (`sku__in`), in the warehouse's channel; only exact SKUs count.
describe("WarehouseStockTable product names", () => {
  const product = (sku, name) => ({ sku, name, thumbnail_url: `/media/${sku}.jpg` });

  it("asks PIM once for the page's SKUs and shows the names", async () => {
    GET_Products.mockReset().mockResolvedValue({ data: { results: [product("SKU-1", "Jar"), product("SKU-2", "Lamp")] } });
    const wrapper = mountTable({ ...activeWarehouse, channel_idxs: ["shop-eu"] });
    await flushPromises();
    expect(GET_Products).toHaveBeenCalledTimes(1);
    expect(GET_Products).toHaveBeenCalledWith("shop-eu", { sku__in: "SKU-1,SKU-2", page_size: 2 });
    expect(wrapper.text()).toContain("Jar");
    expect(wrapper.text()).toContain("Lamp");
  });

  it("falls back to the active PIM channel for a warehouse with none", async () => {
    GET_Products.mockReset().mockResolvedValue({ data: { results: [] } });
    mountTable();
    await flushPromises();
    expect(GET_Products.mock.calls[0][0]).toBe("shop-pl");
  });

  it("an older PIM that ignores the filter gives no wrong names", async () => {
    GET_Products.mockReset().mockResolvedValue({ data: { results: [product("OTHER-9", "Wrong"), product("SKU-1", "By chance")] } });
    const wrapper = mountTable();
    await flushPromises();
    expect(wrapper.vm.labels).toEqual({});
    expect(wrapper.text()).not.toContain("Wrong");
  });

  it("the picture and name columns show only with names; without them the SKU is the row's title", async () => {
    const column = (wrapper, key) => wrapper.findComponent(DataTable).props("columns").find((col) => col.key === key);
    GET_Products.mockReset().mockResolvedValue({ data: { results: [] } });
    const bare = mountTable();
    await flushPromises();
    expect(column(bare, "thumbnail")).toBeUndefined();
    expect(column(bare, "name")).toBeUndefined();
    expect(column(bare, "sku").mobile).toBeUndefined();
    GET_Products.mockResolvedValue({ data: { results: [product("SKU-1", "Jar")] } });
    const named = mountTable();
    await flushPromises();
    expect(column(named, "name")).toBeDefined();
    expect(column(named, "sku").mobile).toBe("sub");
  });

  it("a role without PIM products asks PIM nothing (no access-denied toast)", async () => {
    GET_Products.mockReset().mockResolvedValue({ data: { results: [] } });
    access.areas = ["qms.stock"];
    try {
      const wrapper = mountTable();
      await flushPromises();
      expect(GET_Products).not.toHaveBeenCalled();
      expect(wrapper.text()).toContain("SKU-1");
    } finally {
      access.areas = null;
    }
  });

  it("a late failure of an older request keeps the newer page's names", async () => {
    let failOld;
    GET_Products.mockReset()
      .mockReturnValueOnce(new Promise((_, reject) => (failOld = reject)))
      .mockResolvedValue({ data: { results: [product("SKU-1", "Jar")] } });
    const wrapper = mountTable();
    await flushPromises();
    await wrapper.vm.fetchLabels(["SKU-1"]);
    failOld(new Error("late"));
    await flushPromises();
    expect(wrapper.vm.labels).toEqual({ "SKU-1": { name: "Jar", thumbnail_url: "/media/SKU-1.jpg" } });
  });

  it("a failed request leaves the SKUs alone", async () => {
    GET_Products.mockReset().mockRejectedValue(new Error("down"));
    const wrapper = mountTable();
    await flushPromises();
    expect(wrapper.text()).toContain("SKU-1");
    expect(wrapper.vm.labels).toEqual({});
  });
});
