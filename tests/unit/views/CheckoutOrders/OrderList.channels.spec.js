import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

// The channel dropdown lists the backend's channels (the checkout channel store), never two literal ids.
const mockGetOrders = vi.fn();
const store = { channels: [], activeChannelIdx: "", fetchChannels: vi.fn() };
const access = { can: vi.fn(), ensureLoaded: vi.fn() };

vi.mock("@/api/orders/api", () => ({ GET_Orders: (...a) => mockGetOrders(...a), GET_Order: vi.fn() }));
vi.mock("@/stores/checkoutChannel", () => ({ useCheckoutChannelStore: () => store }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => access }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));

import OrderList from "@/views/CheckoutOrders/OrderList.vue";

const SHOPS = [{ idx: "shop-a", name: "Shop A" }, { idx: "shop-b", name: "Shop B" }];

function mountList(query = {}) {
  return mount(OrderList, {
    global: {
      mocks: { $route: { query }, $router: { replace: vi.fn(), push: vi.fn() } },
      stubs: { PageLayout: true, PageHeader: true, DataTable: true, BasicInput: true, SegmentedControl: true },
    },
  });
}

describe("OrderList channel", () => {
  beforeEach(() => {
    mockGetOrders.mockReset().mockResolvedValue({ data: { results: [], count: 0 } });
    Object.assign(store, { channels: SHOPS, activeChannelIdx: "shop-a" });
    store.fetchChannels.mockReset();
    access.can.mockReset().mockReturnValue(true);
  });

  it("offers the backend's channels", async () => {
    const wrapper = mountList();
    await flushPromises();
    expect(wrapper.vm.channelOptions).toEqual([
      { label: "Shop A", value: "shop-a" },
      { label: "Shop B", value: "shop-b" },
    ]);
  });

  it("?channel= wins over the store's channel", async () => {
    mountList({ channel: "shop-b" });
    await flushPromises();
    expect(mockGetOrders).toHaveBeenCalledWith("shop-b", expect.anything());
  });

  it("without ?channel= it uses the store's current channel", async () => {
    mountList();
    await flushPromises();
    expect(mockGetOrders).toHaveBeenCalledWith("shop-a", expect.anything());
  });

  it("fetches the channel list when discounts are readable", async () => {
    mountList();
    await flushPromises();
    expect(access.can).toHaveBeenCalledWith("checkout.discounts");
    expect(store.fetchChannels).toHaveBeenCalled();
  });

  it("without the discounts area it does not request the channel list and still loads the orders", async () => {
    access.can.mockReturnValue(false);
    store.channels = [];
    mountList();
    await flushPromises();
    expect(store.fetchChannels).not.toHaveBeenCalled();
    expect(mockGetOrders).toHaveBeenCalledWith("shop-a", expect.anything());
  });
});
