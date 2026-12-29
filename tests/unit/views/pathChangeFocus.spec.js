import { describe, it, expect, vi, afterEach } from "vitest";
import App from "@/App.vue";

// A path change moves focus to the page, but not out of a field somebody is typing in.
const focusWith = (html, selector) => {
  document.body.innerHTML = html;
  document.querySelector(selector)?.focus();
  const vm = { $refs: { main: document.querySelector("main") }, focusMain: vi.fn() };
  App.methods.focusNewPage.call(vm);
  return vm.focusMain.mock.calls.length;
};

describe("App — focus after a path change", () => {
  afterEach(() => (document.body.innerHTML = ""));

  it("stays in a field of the open page or side panel", () => {
    expect(focusWith("<main><input /></main>", "input")).toBe(0);
    expect(focusWith('<main></main><div class="handy-kit"><input /></div>', "input")).toBe(0);
  });

  it("goes to the page from a link, a button and the header search", () => {
    expect(focusWith('<main></main><a href="#x">x</a>', "a")).toBe(1);
    expect(focusWith("<main><button>x</button></main>", "button")).toBe(1);
    expect(focusWith("<header><input /></header><main></main>", "input")).toBe(1);
  });
});
