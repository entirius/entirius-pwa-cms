import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { GET_ContentTypes, _METHOD_content } from "@/api/contentDB/api";
import Builder from "@/views/Builder/Builder.vue";

vi.mock("@/api/contentDB/api", async (importOriginal) => ({
  ...(await importOriginal()),
  GET_ContentTypes: vi.fn(),
  GET_ContentChannels: vi.fn().mockResolvedValue({ data: { data: [] } }),
  GET_Languages: vi.fn().mockResolvedValue({ data: { data: [] } }),
  _METHOD_content: vi.fn(),
}));

const DOC = () => ({
  content: {
    sections: { s1: { core_type: "section-x" }, s2: { core_type: "section-y" } },
    sections_order: ["s1", "s2"],
    tiles: { t1: { core_type: "tile-x", title: "One" }, t2: { core_type: "tile-x", title: "Two" } },
    tiles_order: { s1: ["t1", "t2"] },
  },
  language: "EN", name: "Doc", routes: ["doc"], meta: null, content_type: "blog-post",
});
const router = { replace: vi.fn(), push: vi.fn() };

const mountBuilder = async (uid = "doc-1") => {
  setActivePinia(createPinia());
  const wrapper = mount(Builder, {
    shallow: true,
    global: { mocks: { $route: { params: { content_type: "content", type: "blog-post", uid }, query: {} }, $router: router } },
  });
  await vi.waitFor(() => expect(wrapper.vm.loading).toBe(false));
  await flushPromises();
  return wrapper.vm;
};

beforeEach(() => {
  vi.clearAllMocks();
  GET_ContentTypes.mockResolvedValue({ data: { data: [{ slug: "blog-post", supports_authors: true }] } });
  _METHOD_content.mockImplementation(async ({ method }) =>
    method === "get" ? { data: { data: DOC(), meta: {} } } : { data: { data: { uid: "new-1" } } }
  );
});

describe("Builder — copying a section", () => {
  it("copies its tiles in order, as tiles of their own", async () => {
    const vm = await mountBuilder();
    vm.copy_section("s1", 0);
    const [, copy] = vm.sections_order;
    expect(vm.sections_order).toEqual(["s1", copy, "s2"]);
    expect(vm.tiles_order[copy].map((uid) => vm.tiles[uid].title)).toEqual(["One", "Two"]);

    vm.tiles[vm.tiles_order[copy][0]].title = "Changed";
    expect(vm.tiles.t1.title).toBe("One");
    vm.on_delete(copy);
    expect(Object.keys(vm.tiles)).toEqual(["t1", "t2"]);
  });

  it("a section without tiles gets no tile order", async () => {
    const vm = await mountBuilder();
    vm.copy_section("s2", 1);
    expect(Object.keys(vm.tiles_order)).toEqual(["s1"]);
  });
});

describe("Builder — texts", () => {
  it("the tile excerpt keeps a heading and its paragraph apart", async () => {
    const vm = await mountBuilder();
    vm.core_properties = [{ prop: "desc", type: "wysiwyg" }];
    vm.tiles.t1.desc = "<h2>Heading</h2><p>Text <b>bold</b></p><ul><li><p>One</p></li><li>Two</li></ul>";
    expect(vm.tileExcerpt("t1")).toBe("Heading\nText bold\nOne\nTwo");
  });

  it("an untranslated type and option read their config labels", async () => {
    const vm = await mountBuilder();
    vm.core_config = [{ prop: "core_type", _for: { section_configs: [{ value: "section-x", label: "Own section" }] } }];
    vm.optional_config = [{ prop: "look", _for: { section_configs: [{ value: "a", label: "Look A" }] } }];
    expect(vm.typeLabel("section-x")).toBe("Own section");
    expect(vm.typeLabel("section-other")).toBe("Other");
    expect(vm.optionLabel("a", "look")).toBe("Look A");
  });
});

describe("Builder — unsaved state", () => {
  it("a loaded document is clean; a new section, a picked author and the name make it unsaved", async () => {
    const edits = [
      (vm) => vm.set_section({ core_type: "section-x" }),
      (vm) => vm.addAuthor("authors", "a1"),
      (vm) => (vm.custom_doc_name = "Other"),
    ];
    for (const edit of edits) {
      const vm = await mountBuilder();
      expect(vm.isDirty).toBe(false);
      edit(vm);
      await flushPromises();
      expect(vm.isDirty).toBe(true);
    }
  });

  it("an edit made while the save runs stays unsaved", async () => {
    const vm = await mountBuilder();
    vm.custom_doc_name = "Sent";
    const saving = vm.saveDraft();
    await vi.waitFor(() => expect(_METHOD_content).toHaveBeenCalledWith(expect.objectContaining({ method: "put" })));
    vm.routes = ["typed-meanwhile"];
    await saving;
    await flushPromises();
    expect(vm.isDirty).toBe(true);
    await vm.saveDraft();
    await flushPromises();
    expect(vm.isDirty).toBe(false);
  });

  it("a copy of the document opens clean under its new name", async () => {
    const vm = await mountBuilder();
    vm.copy_doc_label = "Copy";
    await vm.copy_content();
    await flushPromises();
    expect(vm).toMatchObject({ custom_doc_name: "Copy", routes: [], uid: "new-1", isDirty: false });
  });
});

describe("Builder — saving", () => {
  const writes = () => _METHOD_content.mock.calls.map(([call]) => call).filter(({ method }) => method !== "get");

  it("two clicks on a new document create one", async () => {
    const vm = await mountBuilder(null);
    await Promise.all([vm.saveDraft(), vm.saveDraft()]);
    expect(writes()).toHaveLength(1);
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it("a new document offers the authors its type supports and sends them", async () => {
    const vm = await mountBuilder(null);
    expect(vm.supportsAuthors).toBe(true);
    vm.addAuthor("authors", "a1");
    await vm.saveDraft();
    expect(writes()[0].payload).toMatchObject({ author_uids: ["a1"], co_author_uids: [] });
  });

  it("Save and leave leaves after a saved draft only", async () => {
    const vm = await mountBuilder();
    vm.custom_doc_name = "Edited";
    await flushPromises();
    let answer = vm.guardNavigation({ path: "/" });
    _METHOD_content.mockRejectedValueOnce(new Error("500"));
    await vm.saveAndLeave();
    expect(await answer).toBe(false);
    expect(vm).toMatchObject({ custom_doc_name: "Edited", isDirty: true });

    answer = vm.guardNavigation({ path: "/" });
    await vm.saveAndLeave();
    expect(await answer).toBe(true);
  });

  it("Save and leave of a new document does not redirect over the held navigation", async () => {
    const vm = await mountBuilder(null);
    vm.custom_doc_name = "New";
    await flushPromises();
    const answer = vm.guardNavigation({ path: "/" });
    await vm.saveAndLeave();
    expect(await answer).toBe(true);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("a refused draft is not published", async () => {
    const vm = await mountBuilder();
    _METHOD_content.mockRejectedValueOnce(new Error("500"));
    await vm.saveAndPublish();
    expect(writes()).toHaveLength(1);
  });
});
