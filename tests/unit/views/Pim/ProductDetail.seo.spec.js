// The product's SEO tab: og_image by the type its feature has in the shop. Edits go through `w.vm.$.proxy`: test-utils' `w.vm` hands back raw data, whose writes no watcher sees.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

const api = vi.hoisted(() => ({
  GET_Product: vi.fn(),
  PATCH_Product: vi.fn(),
  DELETE_Product: vi.fn(),
  POST_ToggleOverride: vi.fn(),
  GET_FeatureSetsGlobal: vi.fn(() => Promise.resolve({ data: { results: [] } })),
}));
const channel = vi.hoisted(() => ({}));
vi.mock("@/api/pim/api", () => api);
vi.mock("@/api/atlas/api", () => ({ GET_BulkHasChanges: vi.fn().mockResolvedValue({ data: {} }) }));
vi.mock("@/stores/loader", () => ({ useLoaderStore: () => ({ loaderStart() {}, loaderFinish() {} }) }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));
vi.mock("@/stores/pimChannel", () => ({ usePimChannelStore: () => channel }));
vi.mock("@/views/Pim/components/enrichment/useAiWorkers", () => ({
  useAiWorkers: () => ({ workers: [], enabled: false, usable: false }),
}));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isPanelEnabled: () => false }) }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ can: () => true }) }));

import ProductDetail from "@/views/Pim/ProductDetail.vue";
import FormField from "@/boots/FormField/index.vue";
import BasicInput from "@/boots/BasicInput/index.vue";

const PRODUCT = { sku: "CHAIR-001", ean: "", weight: "", visibility: 4, is_enabled: true, og_image: "", attributes: [], categories: [] };
const OLD = "https://shop.test/old.jpg";
const NEW = "https://shop.test/new.jpg";
const VARCHAR = 3;
const VARCHAR_T9N = 4;
const ogImage = (feature_type, values) => ({ og_image: values.value_txt || "", attributes: [{ feature_idx: "og_image", feature_type, ...values }] });

const answer = (data) => ({ data: structuredClone({ ...PRODUCT, ...data }) });

async function mountSeo(data = {}) {
  api.GET_Product.mockImplementation(() => Promise.resolve(answer(data)));
  const wrapper = mount(ProductDetail, {
    global: {
      mocks: { $route: { params: { sku: PRODUCT.sku }, query: {}, hash: "#seo" } },
      stubs: {
        Teleport: true, BasicTabs: true, PimChannelSelect: true, MediaGallery: true, ConfirmDialog: true,
        FormField, BasicInput, BasicTooltip: true, Tag: { props: ["label"], template: "<i class='tag'>{{ label }}</i>" },
        BasicButton: { template: "<button @click=\"$emit('click')\"><slot /></button>", emits: ["click"] },
      },
    },
  });
  await flushPromises();
  return { wrapper, vm: wrapper.vm.$.proxy };
}

const field = (wrapper, label) => wrapper.findAllComponents(FormField).find((f) => f.props("label") === label);
const sent = () => api.PATCH_Product.mock.lastCall[2];

beforeEach(() => {
  vi.clearAllMocks();
  api.PATCH_Product.mockResolvedValue({ data: {} });
  Object.assign(channel, {
    activeChannelIdx: "default", channels: [], activeChannel: { default_language: "pl" }, activeChannelLanguages: ["pl", "en"], isDefaultChannel: true,
  });
});

describe("ProductDetail — og_image by the type of its feature", () => {
  // Since 3.12 PIM also answers one language's URL as the product's own `og_image`; before, that was empty.
  it.each([["before 3.12", ""], ["3.12", OLD]])("translated (a CSV import), PIM %s: edited per language, the other languages stay", async (_, own) => {
    const stored = ogImage(VARCHAR_T9N, { value_txt_t9n: { pl: OLD, en: "https://shop.test/en.jpg" } });
    const { wrapper, vm } = await mountSeo({ ...stored, og_image: own });
    expect(field(wrapper, "pim.og_image_url")).toBeUndefined();
    const input = field(wrapper, "pim.og_image_url (PL)").get("input");
    expect(input.element.value).toBe(OLD);
    expect(vm.isDirty).toBe(false);
    await input.setValue(NEW);
    await vm.saveProduct();
    expect(sent()).toEqual({ attributes: [{ feature_idx: "og_image", value_txt_t9n: { pl: NEW, en: "https://shop.test/en.jpg" } }] });
  });

  it("plain: one field, written as plain text", async () => {
    const { wrapper, vm } = await mountSeo(ogImage(VARCHAR, { value_txt: OLD }));
    const input = field(wrapper, "pim.og_image_url").get("input");
    expect(input.element.value).toBe(OLD);
    await input.setValue(NEW);
    await vm.saveProduct();
    expect(sent()).toEqual({ attributes: [{ feature_idx: "og_image", value_txt: NEW }] });
  });

  it("never stored on the product, so of unknown type: both values go, for every language", async () => {
    const { wrapper, vm } = await mountSeo();
    await field(wrapper, "pim.og_image_url").get("input").setValue(NEW);
    await vm.saveProduct();
    expect(sent()).toEqual({ attributes: [{ feature_idx: "og_image", value_txt: NEW, value_txt_t9n: { pl: NEW, en: NEW } }] });
  });

  it("the first save tells the type is translated: what was typed meanwhile moves to the translated field", async () => {
    const { wrapper, vm } = await mountSeo();
    let finish;
    vm.form.og_image = OLD;
    api.GET_Product.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const saving = vm.saveProduct();
    await flushPromises();
    vm.form.og_image = NEW;
    finish(answer(ogImage(VARCHAR_T9N, { value_txt_t9n: { pl: OLD, en: OLD } })));
    await saving;
    await flushPromises();
    expect(field(wrapper, "pim.og_image_url (PL)").get("input").element.value).toBe(NEW);
    expect(vm.isDirty).toBe(true);
    await vm.saveProduct();
    expect(sent()).toEqual({ attributes: [{ feature_idx: "og_image", value_txt_t9n: { pl: NEW, en: NEW } }] });
  });
});
