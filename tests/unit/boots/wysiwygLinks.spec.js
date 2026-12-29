import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import BasicWysiwyg from "@/boots/BasicWysiwyg/index.vue";

// The editor makes a link only with the Link button, and a new link carries neither nofollow nor a new tab.
const mountEditor = async (modelValue) => {
  setActivePinia(createPinia());
  const wrapper = mount(BasicWysiwyg, { props: { modelValue }, attachTo: document.body, global: { stubs: { BasicSelect: true, IconButton: true, BasicTooltip: true } } });
  await flushPromises();
  await vi.waitFor(() => expect(wrapper.find(".ProseMirror").exists()).toBe(true));
  return { wrapper, editor: wrapper.find(".ProseMirror").element.editor };
};

describe("BasicWysiwyg — links", () => {
  let wrapper;
  afterEach(() => wrapper?.unmount());

  it("leaves a dotted abbreviation and a pasted domain as text", async () => {
    let editor;
    ({ wrapper, editor } = await mountEditor("<p></p>"));
    editor.view.pasteHTML("<p>Filters e.g. m.in. and example.com or https://example.com/a</p>");
    editor.commands.insertContent(" next ");
    expect(editor.getHTML()).not.toContain("<a");
    expect(editor.getText()).toContain("https://example.com/a");
  });

  it("a new link has no target and no rel", async () => {
    let editor;
    ({ wrapper, editor } = await mountEditor("<p>word</p>"));
    editor.chain().selectAll().setLink({ href: "/c/test" }).run();
    expect(editor.getHTML()).toContain('<a href="/c/test">word</a>');
  });

  it("a stored link keeps its own target and rel", async () => {
    let editor;
    ({ wrapper, editor } = await mountEditor('<p><a target="_blank" rel="nofollow" href="/x">word</a></p>'));
    expect(editor.getHTML()).toContain('target="_blank"');
    expect(editor.getHTML()).toContain('rel="nofollow"');
  });
});
