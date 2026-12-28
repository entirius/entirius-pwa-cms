import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { config, mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";

// Create and edit under a real router: one request per save, no unsaved-changes dialog after it, and every address
// opens its own record.
const api = vi.hoisted(() => {
  const list = () => vi.fn().mockResolvedValue({ data: { results: [] } });
  return {
    GET_FaqItem: vi.fn(), POST_FaqItem: vi.fn(), PATCH_FaqItem: vi.fn(), DELETE_FaqItem: vi.fn(),
    GET_FaqItemTranslations: list(), POST_FaqItemTranslation: vi.fn(), PATCH_FaqItemTranslation: vi.fn(),
    GET_FaqGroups: vi.fn(), GET_FaqChannels: list(), GET_FaqItems: list(), PATCH_FaqItemsReorder: vi.fn(),
    GET_FaqGroup: vi.fn(), POST_FaqGroup: vi.fn(), PATCH_FaqGroup: vi.fn(), DELETE_FaqGroup: vi.fn(),
    GET_FaqGroupTranslations: list(), POST_FaqGroupTranslation: vi.fn(), PATCH_FaqGroupTranslation: vi.fn(),
  };
});
vi.mock("@/api/faq/api", () => api);
const authors = vi.hoisted(() => ({ GET_Author: vi.fn(), POST_Author: vi.fn(), PATCH_Author: vi.fn(), GET_Authors: vi.fn() }));
vi.mock("@/api/contentDB/api", async (importOriginal) => ({
  ...(await importOriginal()), ...authors,
  GET_ContentChannels: vi.fn().mockResolvedValue({ data: { data: [] } }),
  GET_Languages: vi.fn().mockResolvedValue({ data: { data: [] } }),
}));

import FaqPanel from "@/views/Faq/index.vue";
import ItemEdit from "@/views/Faq/ItemEdit.vue";
import GroupEdit from "@/views/Faq/GroupEdit.vue";
import AuthorsPanel from "@/views/Authors/index.vue";
import AuthorEdit from "@/views/Authors/AuthorEdit.vue";

const Blank = { template: "<div />" };
const open = async (path) => {
  setActivePinia(createPinia());
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/faq", component: FaqPanel, children: [
        { path: "items", component: Blank },
        { path: "items/create", component: ItemEdit },
        { path: "items/:id", component: ItemEdit },
        { path: "groups/create", component: GroupEdit },
        { path: "groups/:id", component: GroupEdit },
      ] },
      { path: "/pages/authors", component: AuthorsPanel, children: [
        { path: "create", component: AuthorEdit },
        { path: ":uid", component: AuthorEdit },
      ] },
    ],
  });
  await router.push(path);
  const wrapper = mount({ components: { RouterView }, template: "<router-view />" }, {
    shallow: true,
    global: { plugins: [router], stubs: { RouterView: false, FaqPanel: false, AuthorsPanel: false, FaqItemEdit: false, FaqGroupEdit: false, AuthorEdit: false } },
  });
  await flushPromises();
  return { router, path: () => router.currentRoute.value.path, view: (component) => wrapper.findComponent(component).vm };
};
const deferred = () => {
  let settle;
  const promise = new Promise((resolve, reject) => (settle = { resolve, reject }));
  return { promise, ...settle };
};
const item = (id) => ({ id, url_key: `key-${id}`, question: `Question ${id}`, answer: "<p>A</p>", group_idx: null });
const FILLED = { url_key: "k", question: "Q", answer: "<p>A</p>" };

// The suite's $route / $router stubs would hide the real router installed here.
const { $route, $router } = config.global.mocks;
beforeAll(() => ["$route", "$router"].forEach((key) => delete config.global.mocks[key]));
afterAll(() => Object.assign(config.global.mocks, { $route, $router }));

beforeEach(() => {
  vi.clearAllMocks();
  api.GET_FaqItem.mockImplementation(async (_, id) => ({ data: item(id) }));
  api.GET_FaqGroup.mockImplementation(async (_, idx) => ({ data: { idx, name: idx } }));
  api.GET_FaqGroups.mockResolvedValue({ data: { results: [{ idx: "g1", name: "Group one" }] } });
  authors.GET_Author.mockImplementation(async (uid) => ({ data: { uid, name: "Loaded" } }));
  authors.GET_Authors.mockResolvedValue({ data: { results: [] } });
});

describe("creating a record", () => {
  it.each([
    ["item", "/faq/items/create", ItemEdit, "saveItem", api.POST_FaqItem, { id: 7 }, "/faq/items/7", FILLED],
    ["group", "/faq/groups/create", GroupEdit, "saveGroup", api.POST_FaqGroup, { idx: "g9" }, "/faq/groups/g9", { idx: "g9", name: "G" }],
    ["author", "/pages/authors/create", AuthorEdit, "save", authors.POST_Author, { uid: "a7" }, "/pages/authors/a7", { name: "Ann" }],
  ])("%s: two clicks send one request, then its own page opens clean", async (_, url, component, save, post, data, target, form) => {
    const answer = deferred();
    post.mockReturnValue(answer.promise);
    const page = await open(url);
    const vm = page.view(component);
    Object.assign(vm.form, form);
    await flushPromises();
    expect(vm.isDirty).toBe(true);

    vm[save]();
    vm[save]();
    await flushPromises();
    expect(vm.headerActions.find(({ key }) => key === "save").loading).toBe(true);
    answer.resolve({ data });
    await flushPromises();

    expect(post).toHaveBeenCalledTimes(1);
    expect(page.path()).toBe(target);
    expect(page.view(component)).not.toBe(vm);
    expect(page.view(component).isDirty).toBe(false);
  });

  it("a refused save unlocks the button and stays", async () => {
    api.POST_FaqItem.mockRejectedValue(new Error("500"));
    const page = await open("/faq/items/create");
    const vm = page.view(ItemEdit);
    Object.assign(vm.form, FILLED);
    expect(await vm.saveItem()).toBe(false);
    expect(vm.saving).toBe(false);
    expect(page.path()).toBe("/faq/items/create");
  });
});

describe("moving between records", () => {
  it("another address loads its own item, and Create opens empty", async () => {
    const page = await open("/faq/items/1");
    expect(page.view(ItemEdit).form.question).toBe("Question 1");
    await page.router.push("/faq/items/2");
    await flushPromises();
    expect(page.view(ItemEdit).form.question).toBe("Question 2");
    await page.router.push("/faq/items/create");
    await flushPromises();
    expect(page.view(ItemEdit).form.question).toBe("");
  });

  const leaveDirty = async (from, to) => {
    const page = await open(from);
    const vm = page.view(ItemEdit);
    Object.assign(vm.form, FILLED);
    await flushPromises();
    const navigation = page.router.push(to);
    await flushPromises();
    expect(vm.pendingNav).toBeTruthy();
    return { page, vm, navigation };
  };

  it("an edited item asks before the next item opens", async () => {
    const { page, vm, navigation } = await leaveDirty("/faq/items/1", "/faq/items/2");
    vm.cancelLeave();
    await navigation;
    expect(page.path()).toBe("/faq/items/1");
    expect(vm.form.question).toBe("Q");
  });

  it("Save and leave goes to the picked page once saved, also from a new record", async () => {
    api.POST_FaqItem.mockResolvedValue({ data: { id: 7 } });
    const { page, vm, navigation } = await leaveDirty("/faq/items/create", "/faq/items");
    await vm.saveAndLeave();
    await navigation;
    expect(page.path()).toBe("/faq/items");
  });

  it("Save and leave stays with the edits when the save fails", async () => {
    api.PATCH_FaqItem.mockRejectedValue(new Error("500"));
    const { page, vm, navigation } = await leaveDirty("/faq/items/1", "/faq/items");
    await vm.saveAndLeave();
    await navigation;
    expect(page.path()).toBe("/faq/items/1");
    expect(vm.pendingNav).toBeNull();
    expect(vm.form.question).toBe("Q");
  });
});

describe("the item's group list", () => {
  it("is locked while it loads, and a failure offers a retry", async () => {
    const answer = deferred();
    api.GET_FaqGroups.mockReturnValueOnce(answer.promise);
    const vm = (await open("/faq/items/create")).view(ItemEdit);
    expect(vm.groupsLoading).toBe(true);
    answer.reject(new Error("500"));
    await flushPromises();
    expect(vm).toMatchObject({ groupsLoading: false, groupsFailed: true });

    await vm.fetchGroups();
    expect(vm.groupsFailed).toBe(false);
    expect(vm.groupOptions.map(({ value }) => value)).toEqual([null, "g1"]);
  });

  it("text typed before the lists arrive counts as unsaved", async () => {
    const answer = deferred();
    api.GET_FaqGroups.mockReturnValueOnce(answer.promise);
    const vm = (await open("/faq/items/create")).view(ItemEdit);
    vm.form.question = "Q";
    answer.resolve({ data: { results: [] } });
    await flushPromises();
    expect(vm.isDirty).toBe(true);
  });
});
