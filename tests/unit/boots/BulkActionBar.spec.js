import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";

import BulkActionBar from "@/boots/BulkActionBar/index.vue";

const buttonAction = { key: "enable", labelKey: "pim.enable_all", variant: "primary" };
const dropdownAction = {
  key: "visibility",
  labelKey: "pim.change_visibility",
  options: [
    { label: "Catalog & Search", value: 4 },
    { label: "Not visible", value: 1 },
  ],
};

const stubs = {
  BasicSelect: {
    name: "BasicSelect",
    props: ["options", "placeholder", "modelValue"],
    emits: ["update:modelValue"],
    template:
      "<div class='stub-dropdown' @click=\"$emit('update:modelValue', options[0].value)\">{{ placeholder }}</div>",
  },
  BasicButton: {
    name: "BasicButton",
    props: ["text", "variant"],
    template:
      "<button class='stub-button' :data-variant='variant' @click=\"$emit('click')\">{{ text }}<slot /></button>",
  },
};

describe("BulkActionBar boot", () => {
  it("renders count + 'selected' label using selectedLabelKey", () => {
    const wrapper = mount(BulkActionBar, {
      props: { count: 5, actions: [buttonAction], selectedLabelKey: "pim.products_selected" },
      global: { stubs },
    });
    expect(wrapper.text()).toContain("5");
    expect(wrapper.text()).toContain("pim.products_selected");
  });

  it("emits 'action' with key when a button action is clicked", async () => {
    const wrapper = mount(BulkActionBar, {
      props: { count: 3, actions: [buttonAction] },
      global: { stubs },
    });
    const button = wrapper.find(".stub-button");
    await button.trigger("click");
    expect(wrapper.emitted("action")).toBeTruthy();
    expect(wrapper.emitted("action")[0]).toEqual(["enable"]);
  });

  it("emits 'action' with key + value when a dropdown action selects an option", async () => {
    const wrapper = mount(BulkActionBar, {
      props: { count: 2, actions: [dropdownAction] },
      global: { stubs },
    });
    await wrapper.find(".stub-dropdown").trigger("click");
    expect(wrapper.emitted("action")).toBeTruthy();
    expect(wrapper.emitted("action")[0]).toEqual(["visibility", 4]);
  });

  it("emits 'clear' when the clear button is clicked", async () => {
    const wrapper = mount(BulkActionBar, {
      props: { count: 4, actions: [buttonAction], clearLabelKey: "pim.clear_selection" },
      global: { stubs },
    });
    const buttons = wrapper.findAll(".stub-button");
    const clearButton = buttons.find((b) => b.text() === "pim.clear_selection");
    expect(clearButton).toBeTruthy();
    await clearButton.trigger("click");
    expect(wrapper.emitted("clear")).toBeTruthy();
  });

  it("passes each action's variant to its button; secondary without one", () => {
    const legacy = { key: "old", labelKey: "pim.old" };
    const wrapper = mount(BulkActionBar, {
      props: { count: 3, actions: [buttonAction, legacy] },
      global: { stubs },
    });
    const [enable, old] = wrapper.findAll(".stub-button");
    expect(enable.attributes("data-variant")).toBe("primary");
    expect(enable.text()).toBe("pim.enable_all");
    expect(old.attributes("data-variant")).toBe("secondary");
  });

  it("renders multiple actions in order (buttons + dropdown)", () => {
    const wrapper = mount(BulkActionBar, {
      props: {
        count: 1,
        actions: [
          buttonAction,
          { key: "disable", labelKey: "pim.disable_all", variant: "danger" },
          dropdownAction,
        ],
      },
      global: { stubs },
    });
    expect(wrapper.findAll(".stub-button").length).toBe(3);
    expect(wrapper.findAll(".stub-dropdown").length).toBe(1);
  });
});

// 00015 T2: a fully ticked page of a longer list offers every matching row; taken, the bar says so.
describe("BulkActionBar — select all matching", () => {
  const bar = (props) => mount(BulkActionBar, { props: { actions: [buttonAction], ...props }, global: { stubs } });
  const offer = (wrapper) => wrapper.find('[data-testid="bulk-select-all-matching"]');

  it("offers all matching only when the whole page is ticked and the list has more", async () => {
    expect(offer(bar({ count: 3 })).exists()).toBe(false); // no total: a list without the option
    expect(offer(bar({ count: 2, total: 45, pageCount: 20 })).exists()).toBe(false);
    expect(offer(bar({ count: 20, total: 20, pageCount: 20 })).exists()).toBe(false);
    const wrapper = bar({ count: 20, total: 45, pageCount: 20 });
    expect(offer(wrapper).text()).toBe('common.bulk_select_all_matching::{"total":45}');
    await offer(wrapper).trigger("click");
    expect(wrapper.emitted("update:allMatching")[0]).toEqual([true]);
  });

  it("taken, it names the scope instead of the offer", () => {
    const wrapper = bar({ count: 45, total: 45, pageCount: 20, allMatching: true });
    expect(offer(wrapper).exists()).toBe(false);
    expect(wrapper.get('[data-testid="bulk-all-matching"]').text()).toBe("common.bulk_all_matching");
  });
});

// A bulk call in flight: one status line, and nothing in the bar takes a second click.
describe("BulkActionBar — busy", () => {
  it("disables every action and Clear and says it works", () => {
    const wrapper = mount(BulkActionBar, {
      props: { count: 2, actions: [buttonAction, dropdownAction], busy: true },
      global: {
        stubs: {
          Loader: true,
          BasicSelect: { name: "BasicSelect", props: ["disabled"], template: "<div class='stub-dropdown' />" },
          BasicButton: { name: "BasicButton", props: ["disabled"], template: "<button :disabled='disabled'><slot /></button>" },
        },
      },
    });
    expect(wrapper.get('[data-testid="bulk-busy"]').text()).toContain("common.bulk_working");
    expect(wrapper.findAll("button")).toHaveLength(2); // the action and Clear
    expect(wrapper.findAll("button").every((button) => button.attributes("disabled") !== undefined)).toBe(true);
    expect(wrapper.findComponent({ name: "BasicSelect" }).props("disabled")).toBe(true);
  });
});
