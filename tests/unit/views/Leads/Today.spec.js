import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises } from "@vue/test-utils";

const todo = vi.hoisted(() => ({
  GET_Today: vi.fn(),
  GET_Tasks: vi.fn(),
  POST_Task: vi.fn(),
  PATCH_Task: vi.fn(),
  POST_TaskDone: vi.fn(() => Promise.resolve({ data: {} })),
  POST_TaskCancel: vi.fn(),
  POST_TaskReopen: vi.fn(() => Promise.resolve({ data: {} })),
}));
const comm = vi.hoisted(() => ({ GET_Conversations: vi.fn(), GET_Replies: vi.fn() }));
const modules = vi.hoisted(() => ({ todo: true, communicator: true, leads: true }));
const nav = vi.hoisted(() => ({ route: { query: {} }, replace: vi.fn(), push: vi.fn() }));
vi.mock("vue-router", async (importOriginal) => ({ ...(await importOriginal()), useRoute: () => nav.route, useRouter: () => ({ replace: nav.replace, push: nav.push }) }));
vi.mock("@/api/todo/api", () => todo);
vi.mock("@/api/communicator/api", () => comm);
vi.mock("@/api/leads/api", () => ({ GET_AssignableUsers: () => Promise.resolve([]), GET_Companies: vi.fn(), GET_Company: vi.fn() }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));
vi.mock("@/stores/munin", () => ({
  useMuninStore: () => ({ isModuleInstalled: (key) => modules[key], isModuleEnabled: (key) => modules[key], isModuleAtLeast: () => true }),
}));
const desk = vi.hoisted(() => ({ value: false }));
vi.mock("@/composables/useIsDesktop", () => ({ useIsDesktop: () => desk }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ can: () => true, me: { user: { id: 7 } } }) }));

import Today from "@/views/Leads/Today.vue";
import { setControl } from "./leadsFrame";
import { byTestid, mountOutbound } from "./outboundFrame";
import { crmStubs } from "./crmFrame";

const past = new Date(Date.now() - 3 * 86400000).toISOString();
const task = (extra = {}) => ({ id: 1, subject_ref: "leads.Company:5", subject_label: "Acme Ltd", kind: "phone", title: "Call back", due_at: past, owner: null, status: "open", ...extra });
const mounted = async (options = {}) => {
  const wrapper = mountOutbound(Today, { area: "todo.tasks", stubs: crmStubs, ...options });
  await flushPromises();
  return wrapper;
};

// Plan 15: Today — the panel root.
describe("Leads → Today", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.route.query = {};
    Object.assign(modules, { todo: true, communicator: true, leads: true });
    todo.GET_Today.mockResolvedValue({ data: { overdue: 1, today: 0, upcoming_7d: 3, results: [task()] } });
    todo.GET_Tasks.mockResolvedValue({ data: { count: 0, results: [] } });
    comm.GET_Conversations.mockResolvedValue({ data: { counts: { draft: 4 } } });
    comm.GET_Replies.mockResolvedValue({ data: { count: 0 } });
  });

  // P7 (walk 3): on a phone the whole row opens the task's company; at a desk the row is no target
  it("a phone row opens the task's company, a desk row does not", async () => {
    desk.value = false;
    const wrapper = await mounted();
    wrapper.findComponent('[data-testid="today-tasks"]').vm.$emit("row-click", wrapper.findComponent('[data-testid="today-tasks"]').props("rows")[0]);
    expect(nav.push).toHaveBeenCalledWith({ name: "LeadsThread", params: { id: 5 }, query: { tab: "tasks" } });
    nav.push.mockClear();
    desk.value = true;
    wrapper.findComponent('[data-testid="today-tasks"]').vm.$emit("row-click", wrapper.findComponent('[data-testid="today-tasks"]').props("rows")[0]);
    expect(nav.push).not.toHaveBeenCalled();
    desk.value = false;
  });

  it("an overdue task: the red relative due, a link to its company's Tasks tab, Mark done", async () => {
    const wrapper = await mounted();
    expect(byTestid(wrapper, "task-row").exists()).toBe(true);
    const due = wrapper.findComponent('[data-testid="task-due"]');
    expect(due.props("tone")).toBe("negative");
    expect(due.props("label")).toBe("Overdue 3 days");
    expect(byTestid(wrapper, "task-done").exists()).toBe(true);
  });

  it("counts the drafts and says when no reply waits", async () => {
    const wrapper = await mounted();
    expect(byTestid(wrapper, "today-drafts").text()).toContain("4 drafts to approve");
    expect(byTestid(wrapper, "today-replies").text()).toBe("No replies to review");
  });

  it("the replies counter opens the Inbox on Replies, only those that need review", async () => {
    comm.GET_Replies.mockResolvedValue({ data: { count: 3 } });
    const wrapper = await mounted();
    expect(wrapper.findComponent('[data-testid="today-replies"]').props("to")).toEqual({
      name: "LeadsInbox",
      query: { filter: "replied", review: "1" },
    });
  });

  // Acceptance CM18: at a desk the drafts counter opens Approvals, the sidebar's place for that work; a phone the Inbox
  it("the drafts counter opens Approvals at a desk, the Inbox's drafts on a phone", async () => {
    const link = (wrapper) => wrapper.findComponent('[data-testid="today-drafts"]').props("to");
    expect(link(await mounted())).toEqual({ name: "LeadsInbox", query: { filter: "draft" } });
    desk.value = true;
    expect(link(await mounted())).toEqual({ name: "LeadsApprovals" });
    desk.value = false;
  });

  it("zero tasks due: the empty state names the upcoming count", async () => {
    todo.GET_Today.mockResolvedValue({ data: { overdue: 0, today: 0, upcoming_7d: 3, results: [] } });
    const wrapper = await mounted();
    expect(byTestid(wrapper, "today-empty").text()).toContain("leads.today.empty_title");
  });

  it("the chips and the owner filter ask the tasks list", async () => {
    const wrapper = await mounted();
    await byTestid(wrapper, "today-chip-done").trigger("click");
    await flushPromises();
    expect(todo.GET_Tasks).toHaveBeenLastCalledWith({ owner: "me", status: "done", page: 1, page_size: 20 });
    todo.GET_Tasks.mockResolvedValue({ data: { count: 1, results: [task({ status: "done" })] } });
    await byTestid(wrapper, "today-chip-upcoming").trigger("click");
    await flushPromises();
    expect(wrapper.findComponent('[data-testid="task-due"]').props("tone")).toBe("positive");
    expect(byTestid(wrapper, "task-reopen").exists()).toBe(true);
    wrapper.findComponent('[data-testid="today-owner"]').vm.$emit("update:modelValue", "all");
    await flushPromises();
    expect(todo.GET_Tasks.mock.lastCall[0]).not.toHaveProperty("owner");
  });

  // U18: a role that cannot write tasks (viewer) owns none — Today opens on All; its pick holds
  it("read-only tasks: the owner filter starts on All and keeps the pick", async () => {
    const wrapper = await mounted({ write: false });
    expect(wrapper.findComponent('[data-testid="today-owner"]').props("modelValue")).toBe("all");
    expect(todo.GET_Today).not.toHaveBeenCalled();
    expect(todo.GET_Tasks.mock.calls.every(([query]) => !("owner" in query))).toBe(true);
    wrapper.findComponent('[data-testid="today-owner"]').vm.$emit("update:modelValue", "me");
    await flushPromises();
    expect(wrapper.findComponent('[data-testid="today-owner"]').props("modelValue")).toBe("me");
    expect(todo.GET_Today).toHaveBeenCalled();
  });

  // F16: a picked kind filters every list; the Due chip of "me" then reads the task lists (`today/` has no kind)
  it("the kind filter goes into the task queries", async () => {
    const wrapper = await mounted();
    todo.GET_Today.mockClear();
    wrapper.findComponent('[data-testid="today-kind"]').vm.$emit("update:modelValue", "phone");
    await flushPromises();
    expect(todo.GET_Today).not.toHaveBeenCalled();
    expect(todo.GET_Tasks.mock.calls.slice(-2).map(([query]) => [query.kind, query.due])).toEqual([["phone", "overdue"], ["phone", "today"]]);
  });

  // U5: the Cancelled chip lists cancelled tasks with who, when and why; they reopen, never edit
  it("Cancelled lists cancelled tasks with who, when and why", async () => {
    const wrapper = await mounted();
    todo.GET_Tasks.mockResolvedValue({
      data: { count: 1, results: [task({ status: "cancelled", done_by: "manager", done_at: past, outcome: "urgent" })] },
    });
    await byTestid(wrapper, "today-chip-cancelled").trigger("click");
    await flushPromises();
    expect(todo.GET_Tasks).toHaveBeenLastCalledWith({ owner: "me", status: "cancelled", page: 1, page_size: 20 });
    expect(byTestid(wrapper, "task-cancelled-line").text()).toMatch(/^Cancelled by manager · .+ — urgent$/);
    expect(byTestid(wrapper, "task-reopen").exists()).toBe(true);
    expect(byTestid(wrapper, "task-edit").exists()).toBe(false);
    expect(byTestid(wrapper, "task-done").exists()).toBe(false);
  });

  // k2 (walk 4): the Done chip says how it fills; a reopened task counts under Due now at once
  it("Done says how it fills; Reopen refreshes the Due now count", async () => {
    const wrapper = await mounted();
    await byTestid(wrapper, "today-chip-done").trigger("click");
    await flushPromises();
    expect(wrapper.findComponent('[data-testid="today-tasks"]').props("emptyText")).toBe("leads.today.empty_done");
    todo.GET_Tasks.mockResolvedValue({ data: { count: 1, results: [task({ status: "done" })] } });
    await byTestid(wrapper, "today-chip-upcoming").trigger("click");
    await byTestid(wrapper, "today-chip-done").trigger("click");
    await flushPromises();
    todo.GET_Today.mockResolvedValue({ data: { overdue: 2, today: 0, upcoming_7d: 3, results: [] } });
    await byTestid(wrapper, "task-reopen").trigger("click");
    await flushPromises();
    expect(wrapper.findComponent('[data-testid="today-chip-due"]').props("count")).toBe(2);
  });

  it("the active chip goes into the URL and is read back from it", async () => {
    const wrapper = await mounted();
    await byTestid(wrapper, "today-chip-done").trigger("click");
    expect(nav.replace).toHaveBeenLastCalledWith({ query: { chip: "done" } });
    await byTestid(wrapper, "today-chip-due").trigger("click");
    expect(nav.replace).toHaveBeenLastCalledWith({ query: { chip: undefined } });
    nav.route.query = { chip: "none" };
    const back = await mounted();
    await flushPromises();
    expect(todo.GET_Tasks).toHaveBeenLastCalledWith({ owner: "me", status: "open", due: "none", page: 1, page_size: 20 });
    expect(back.find('[data-testid="today-chip-none"]').exists()).toBe(true);
  });

  it("Edit opens the task in the edit dialog, a Cancel task is offered", async () => {
    const wrapper = await mounted();
    await byTestid(wrapper, "task-edit").trigger("click");
    await flushPromises();
    expect(byTestid(wrapper, "task-cancel-task").exists()).toBe(true);
    // N11: the dialog shows what is stored — the kind, not the row's word for it
    expect(wrapper.findComponent({ name: "TaskDialog" }).props("task")).toMatchObject({ kind: "phone", owner: null });
  });

  // F15: a phone task on todo >= 0.2.0 is closed with its result (none = refused before any call)
  it("Mark done of a call asks for the result and the outcome, then closes the task", async () => {
    const wrapper = await mounted();
    await byTestid(wrapper, "task-done").trigger("click");
    await flushPromises();
    expect(byTestid(wrapper, "task-outcome").exists()).toBe(true);
    await byTestid(wrapper, "task-submit").trigger("click");
    expect(todo.POST_TaskDone).not.toHaveBeenCalled();
    setControl(wrapper, "call-result", "answered");
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(todo.POST_TaskDone).toHaveBeenCalledWith(1, { outcome: "", result: "answered", next_attempt_at: null });
  });

  it("without the todo module: the counters only and the note", async () => {
    modules.todo = false;
    const wrapper = await mounted();
    expect(todo.GET_Today).not.toHaveBeenCalled();
    expect(byTestid(wrapper, "today-tasks").exists()).toBe(false);
    expect(byTestid(wrapper, "today-add-task").exists()).toBe(false);
    expect(byTestid(wrapper, "today-no-tasks").exists()).toBe(true);
    expect(byTestid(wrapper, "today-waiting").exists()).toBe(true);
  });

  it("neither todo nor communicator: nothing to show", async () => {
    Object.assign(modules, { todo: false, communicator: false });
    expect(byTestid(await mounted(), "today-empty").text()).toContain("leads.today.nothing");
  });

  it("read-only tasks: no Add task, no Mark done", async () => {
    const wrapper = await mounted({ write: false });
    expect(byTestid(wrapper, "today-add-task").exists()).toBe(false);
    expect(byTestid(wrapper, "task-done").exists()).toBe(false);
  });
});
