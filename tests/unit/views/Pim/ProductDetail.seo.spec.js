// The product's SEO tab: the index switch (`noindex`, django-pim 3.12) and og_image by the type its feature has in the
// shop. Edits go through `w.vm.$.proxy`: test-utils' `w.vm` hands back raw data, whose writes no watcher sees.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { routeLocationKey } from "vue-router";
import { ACCESS_STORE } from "@/composables/useReadonly";
import { AREAS } from "@/configs/areas";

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
import BasicSwitch from "@/boots/BasicSwitch/index.vue";
import BasicInput from "@/boots/BasicInput/index.vue";

const PRODUCT = { sku: "CHAIR-001", ean: "", weight: "", visibility: 4, is_enabled: true, og_image: "", attributes: [], categories: [] };
const OLD = "https://shop.test/old.jpg";
const NEW = "https://shop.test/new.jpg";
const VARCHAR = 3;
const VARCHAR_T9N = 4;
const ogImage = (feature_type, values) => ({ og_image: values.value_txt || "", attributes: [{ feature_idx: "og_image", feature_type, ...values }] });

const answer = (data) => ({ data: structuredClone({ ...PRODUCT, ...data }) });

async function mountSeo(data = {}, { provide = {} } = {}) {
  api.GET_Product.mockImplementation(() => Promise.resolve(answer(data)));
  const wrapper = mount(ProductDetail, {
    global: {
      provide,
      mocks: { $route: { params: { sku: PRODUCT.sku }, query: {}, hash: "#seo" } },
      components: { BasicSwitch },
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
const indexSwitch = (wrapper) => field(wrapper, "pim.index")?.get('[role="switch"]');
const sent = () => api.PATCH_Product.mock.lastCall[2];

beforeEach(() => {
  vi.clearAllMocks();
  api.PATCH_Product.mockResolvedValue({ data: {} });
  api.POST_ToggleOverride.mockResolvedValue({ data: {} });
  Object.assign(channel, {
    activeChannelIdx: "default", channels: [], activeChannel: { default_language: "pl" }, activeChannelLanguages: ["pl", "en"], isDefaultChannel: true,
  });
});

describe("ProductDetail — the index switch", () => {
  it("is on for an indexed product; switching it off sends noindex: true and nothing else", async () => {
    const { wrapper, vm } = await mountSeo({ noindex: false });
    expect(indexSwitch(wrapper).attributes("aria-checked")).toBe("true");
    await indexSwitch(wrapper).trigger("click");
    expect(indexSwitch(wrapper).attributes("aria-checked")).toBe("false");
    expect(vm.isDirty).toBe(true);
    await vm.saveProduct();
    expect(sent()).toEqual({ attributes: [{ feature_idx: "noindex", value_bool: true }] });
  });

  it("is off for a product kept out of search; switched on and off again the page is clean and sends nothing", async () => {
    const { wrapper, vm } = await mountSeo({ noindex: true });
    expect(indexSwitch(wrapper).attributes("aria-checked")).toBe("false");
    await indexSwitch(wrapper).trigger("click");
    expect(vm.isDirty).toBe(true);
    await indexSwitch(wrapper).trigger("click");
    expect(vm.isDirty).toBe(false);
    await vm.saveProduct();
    expect(api.PATCH_Product).not.toHaveBeenCalled();
  });

  it("an older PIM (no `noindex` on the product): no switch, nothing sent, also after a save", async () => {
    const { wrapper, vm } = await mountSeo();
    expect(indexSwitch(wrapper)).toBeUndefined();
    expect(field(wrapper, "pim.og_image_url")).toBeTruthy(); // the tab itself is there
    vm.form.weight = "2";
    await vm.saveProduct();
    expect(sent()).toEqual({ weight: "2" });
    await flushPromises();
    expect(indexSwitch(wrapper)).toBeUndefined();
  });

  it("switched while the saved product is read again: the switch stays, unsaved", async () => {
    const { wrapper, vm } = await mountSeo({ noindex: false });
    let finish;
    api.GET_Product.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    vm.form.weight = "2";
    const saving = vm.saveProduct();
    await flushPromises();
    await indexSwitch(wrapper).trigger("click");
    finish(answer({ noindex: false, weight: "2.000" }));
    await saving;
    await flushPromises();
    expect(indexSwitch(wrapper).attributes("aria-checked")).toBe("false");
    expect(vm.isDirty).toBe(true);
    await vm.saveProduct();
    expect(sent()).toEqual({ attributes: [{ feature_idx: "noindex", value_bool: true }] });
  });

  it("inherited from the default channel: locked until overridden, like the other SEO fields", async () => {
    channel.isDefaultChannel = false;
    const { wrapper } = await mountSeo({ noindex: true, inherit_attributes: true });
    const row = field(wrapper, "pim.index");
    expect(row.get(".tag").text()).toBe("pim.inherited");
    expect(indexSwitch(wrapper).attributes("disabled")).toBeDefined();
    await row.findAll("button").find((b) => b.text() === "pim.override").trigger("click");
    await flushPromises();
    expect(api.POST_ToggleOverride).toHaveBeenCalledWith("default", "CHAIR-001", { feature_idx: "noindex", language: "pl", override: true });
    expect(row.get(".tag").text()).toBe("pim.overridden");
    expect(indexSwitch(wrapper).attributes("disabled")).toBeUndefined();
  });

  // PIM marks a whole overridden value with "*" when a product was copied between channels.
  it("an override of the whole value counts whatever its mark", async () => {
    channel.isDefaultChannel = false;
    const attributes = [{ feature_idx: "noindex", feature_type: 1, value_bool: true, overridden_langs: ["*"] }];
    const { wrapper } = await mountSeo({ noindex: true, inherit_attributes: true, attributes });
    expect(field(wrapper, "pim.index").get(".tag").text()).toBe("pim.overridden");
    expect(indexSwitch(wrapper).attributes("disabled")).toBeUndefined();
  });

  it("going back to the inherited value shows it at once and drops the unsaved edit of that field only", async () => {
    channel.isDefaultChannel = false;
    const own = [{ feature_idx: "noindex", feature_type: 1, value_bool: true, overridden_langs: ["pl"] }];
    const { wrapper } = await mountSeo({ noindex: true, inherit_attributes: true, attributes: own });
    wrapper.vm.form.ean = "5901234123457";
    api.POST_ToggleOverride.mockResolvedValue({ data: {} });
    const { data: shown } = await api.GET_Product.mock.results[0].value;
    const inherited = [{ ...own[0], value_bool: false, overridden_langs: [] }];
    api.GET_Product.mockResolvedValue({ data: { ...shown, noindex: false, attributes: inherited } });

    await wrapper.vm.onToggleOverride({ featureIdx: "noindex", language: "pl", override: false });
    await flushPromises();

    expect(indexSwitch(wrapper).attributes("aria-checked")).toBe("true");
    expect(field(wrapper, "pim.index").get(".tag").text()).toBe("pim.inherited");
    expect(wrapper.vm.form.ean).toBe("5901234123457");
  });

  it("a page the user may only read shows the switch disabled", async () => {
    const provide = {
      [ACCESS_STORE]: { available: true, can: (area, action) => action !== "write" },
      [routeLocationKey]: { meta: { area: AREAS.PIM_PRODUCTS } },
    };
    const { wrapper } = await mountSeo({ noindex: true }, { provide });
    expect(indexSwitch(wrapper).attributes("disabled")).toBeDefined();
    expect(indexSwitch(wrapper).attributes("aria-checked")).toBe("false");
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
