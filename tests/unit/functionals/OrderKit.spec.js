// A touch screen reorders sections and tiles one tap at a time (the arrows next to the drag handle), and the list
// names each type as the type picker does.
import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { useHandyStore } from "@/stores/handy";
import IconButton from "@/boots/IconButton/index.vue";
import OrderKit from "@/functionals/Handy-kit/kits/order-kit/index.vue";

const INSERTS = {
  a: { core_type: "section-text", title: "First" },
  b: { core_type: "section-banner", title: "Second" },
  c: { core_type: "section-unknown-kind", title: "Third" },
};

const mountKit = () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  Object.assign(useHandyStore(), { handyType: { id: "order-kit", label: "" }, defaults: { order: ["a", "b", "c"], inserts: INSERTS } });
  return mount(OrderKit, {
    global: {
      plugins: [pinia],
      components: { IconButton },
      stubs: { draggable: { props: ["modelValue"], template: "<div><slot v-for='(el, i) in modelValue' name='item' :element='el' :index='i' /></div>" } },
      mocks: { $t: (key) => ({ "config_option.section-text": "Tekst", "config_option.section-banner": "Baner" })[key] ?? key },
    },
  });
};

describe("order-kit", () => {
  it("names the types as the picker does, else reads the core_type out", () => {
    const wrapper = mountKit();
    const names = wrapper.findAll(".order-kit__item .fw-600").map((p) => p.text());
    expect(names).toEqual(["Tekst", "Baner", "Unknown Kind"]);
  });

  it("moves an item up and down one place; the ends cannot move further", async () => {
    const wrapper = mountKit();
    const ups = () => wrapper.findAll('[data-testid="order-up"]');
    const downs = () => wrapper.findAll('[data-testid="order-down"]');
    expect(ups()[0].attributes("disabled")).toBeDefined();
    expect(downs()[2].attributes("disabled")).toBeDefined();

    await downs()[0].trigger("click");
    expect(wrapper.vm.order).toEqual(["b", "a", "c"]);
    await ups()[2].trigger("click");
    expect(wrapper.vm.order).toEqual(["b", "c", "a"]);
  });
});
