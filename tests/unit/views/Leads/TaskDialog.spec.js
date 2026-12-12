import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises } from "@vue/test-utils";

const todo = vi.hoisted(() => ({
  POST_Task: vi.fn(() => Promise.resolve({ data: { id: 9 } })),
  PATCH_Task: vi.fn(() => Promise.resolve({ data: {} })),
  POST_TaskDone: vi.fn(() => Promise.resolve({ data: {} })),
  POST_TaskCancel: vi.fn(() => Promise.resolve({ data: {} })),
}));
vi.mock("@/api/todo/api", () => todo);
const leads = vi.hoisted(() => ({ GET_AssignableUsers: () => Promise.resolve([{ id: 7, username: "anna", name: "Anna" }]), GET_Companies: vi.fn(), GET_Company: vi.fn() }));
vi.mock("@/api/leads/api", () => leads);
const notify = vi.hoisted(() => ({ spawnNotification: vi.fn(), hideNotification: vi.fn(), notifications: [] }));
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => notify }));
vi.mock("@/stores/access", () => ({ useAccessStore: () => ({ me: { user: { id: 7 } } }) }));
const todoVersion = vi.hoisted(() => ({ at: false }));
vi.mock("@/stores/munin", () => ({ useMuninStore: () => ({ isModuleAtLeast: (key) => key === "todo" && todoVersion.at }) }));

import TaskDialog from "@/views/Leads/TaskDialog.vue";
import { setControl } from "./leadsFrame";
import { byTestid, mountOutbound } from "./outboundFrame";
import { crmStubs } from "./crmFrame";

const company = { id: 5, name: "Acme Ltd", contacts: [{ id: 3, first_name: "Jan", last_name: "Nowak", email: "jan@acme.test" }] };
const opened = async (props) => {
  const wrapper = mountOutbound(TaskDialog, { area: "todo.tasks", stubs: crmStubs, props: { open: false, ...props } });
  await wrapper.setProps({ open: true });
  await flushPromises();
  return wrapper;
};

// Plan 15: one dialog for every task action.
describe("Leads → task dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    todoVersion.at = false;
  });

  it("Add task needs a title, then posts the company's subject, the contact and the caller as owner", async () => {
    const wrapper = await opened({ mode: "add", company });
    await byTestid(wrapper, "task-submit").trigger("click");
    expect(todo.POST_Task).not.toHaveBeenCalled();
    setControl(wrapper, "task-title", "Call back");
    setControl(wrapper, "task-contact", 3);
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(todo.POST_Task).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Call back", subject_ref: "leads.Company:5", subject_label: "Acme Ltd", contact_ref: "leads.Contact:3", owner_id: 7, kind: "todo" })
    );
    expect(todo.POST_TaskDone).not.toHaveBeenCalled();
    expect(wrapper.emitted("saved")).toHaveLength(1);
  });

  // Plan 33: Log call asks one thing — Outcome; the Note (and every other field) leaves it.
  it("Log call has the Outcome field only, needs it, then creates a done phone task by the caller", async () => {
    const wrapper = await opened({ mode: "call", company });
    const fields = ["task-title", "task-note", "task-kind", "task-due-at", "task-owner", "task-contact", "task-already-done"];
    fields.forEach((id) => expect(byTestid(wrapper, id).exists()).toBe(false));
    expect(wrapper.findAll('[data-testid="task-outcome"]')).toHaveLength(1);
    await byTestid(wrapper, "task-submit").trigger("click");
    expect(todo.POST_Task).not.toHaveBeenCalled();
    setControl(wrapper, "task-outcome", "Interested");
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(todo.POST_Task).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Call", kind: "phone", due_at: null, note: "", owner_id: 7, subject_ref: "leads.Company:5" })
    );
    expect(todo.POST_TaskDone).toHaveBeenCalledWith(9, { outcome: "Interested" });
  });

  // F15 (todo >= 0.2.0): a call says its result; Log call is one request, Mark done sends whom it reached and when next
  it("Log call needs the result and creates the done call in one request", async () => {
    todoVersion.at = true;
    const wrapper = await opened({ mode: "call", company });
    await byTestid(wrapper, "task-submit").trigger("click");
    expect(todo.POST_Task).not.toHaveBeenCalled();
    setControl(wrapper, "call-result", "not_answered");
    setControl(wrapper, "call-next-attempt", "2026-12-10 09:00");
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(todo.POST_Task).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "phone", done: { outcome: "", result: "not_answered", next_attempt_at: new Date("2026-12-10T09:00").toISOString() } })
    );
    expect(todo.POST_TaskDone).not.toHaveBeenCalled();
  });

  it("Mark done of a phone task sends the result and the contact reached", async () => {
    const task = { id: 4, kind: "phone", title: "Call", result: "", subject_ref: "leads.Company:5", contact_ref: "" };
    const wrapper = await opened({ mode: "done", task, company });
    setControl(wrapper, "call-result", "meeting_booked");
    setControl(wrapper, "call-contact", 3);
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(todo.POST_TaskDone).toHaveBeenCalledWith(4, { outcome: "", result: "meeting_booked", next_attempt_at: null, contact_ref: "leads.Contact:3" });
  });

  it("Log call refused on a field it does not show closes with the API's message, never stuck open", async () => {
    todo.POST_Task.mockRejectedValueOnce({ response: { status: 400, data: { error: "validation_error", message: "Owner cannot take tasks", details: [{ field: "owner_id", description: "not assignable" }] } } });
    const wrapper = await opened({ mode: "call", company });
    setControl(wrapper, "task-outcome", "Interested");
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(notify.spawnNotification).toHaveBeenCalledWith(expect.objectContaining({ type: "negative" }));
    expect(wrapper.emitted("update:open")?.at(-1)).toEqual([false]);
  });

  it("from Today a company must be picked", async () => {
    const wrapper = await opened({ mode: "add" });
    setControl(wrapper, "task-title", "Call back");
    await byTestid(wrapper, "task-submit").trigger("click");
    expect(todo.POST_Task).not.toHaveBeenCalled();
    expect(byTestid(wrapper, "task-company").exists()).toBe(true);
  });

  it("from Today the picked company's name goes with the create as subject_label", async () => {
    const wrapper = await opened({ mode: "add" });
    leads.GET_Company.mockResolvedValue({ data: { contacts: [] } });
    const picker = wrapper.findComponent('[data-testid="task-company"]');
    picker.vm.$emit("update:modelValue", "5");
    picker.vm.$emit("update:displayValue", "Acme Ltd");
    await flushPromises();
    setControl(wrapper, "task-title", "Call back");
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(todo.POST_Task).toHaveBeenCalledWith(expect.objectContaining({ subject_ref: "leads.Company:5", subject_label: "Acme Ltd" }));
  });

  // F15: the meeting a call booked, opened from the task list
  it("a new task that follows a call starts on its company and contact; another company drops the contact", async () => {
    const acme = { data: { contacts: company.contacts } };
    leads.GET_Company.mockResolvedValue(acme);
    const task = { kind: "meeting", title: "Meeting", subject_ref: "leads.Company:5", subject_label: "Acme Ltd", contact_ref: "leads.Contact:3" };
    const submitted = async (wrapper) => {
      await byTestid(wrapper, "task-submit").trigger("click");
      await flushPromises();
      return todo.POST_Task.mock.lastCall[0];
    };
    const same = await opened({ mode: "add", task });
    expect(same.findComponent('[data-testid="task-company"]').props()).toMatchObject({ modelValue: "5", displayValue: "Acme Ltd" });
    expect(same.findComponent('[data-testid="task-contact"]').props("modelValue")).toBe(3);
    expect(await submitted(same)).toMatchObject({ subject_ref: "leads.Company:5", subject_label: "Acme Ltd", contact_ref: "leads.Contact:3" });
    const other = await opened({ mode: "add", task });
    other.findComponent('[data-testid="task-company"]').vm.$emit("update:modelValue", "6");
    await flushPromises();
    expect(await submitted(other)).toMatchObject({ subject_ref: "leads.Company:6", contact_ref: "" });
  });

  it("edit from Today needs no company, emits the saved task and Cancel task is hidden for a done task", async () => {
    todo.PATCH_Task.mockResolvedValueOnce({ data: { id: 4, title: "Old" } });
    const task = { id: 4, title: "Old", kind: "mail", note: "", due_at: null, owner: { id: 7 }, contact_ref: "" };
    const wrapper = await opened({ mode: "edit", task });
    expect(byTestid(wrapper, "task-company").exists()).toBe(false);
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(todo.PATCH_Task).toHaveBeenCalled();
    expect(wrapper.emitted("saved")[0]).toEqual([{ id: 4, title: "Old" }]);
    const done = await opened({ mode: "edit", task: { ...task, status: "done" } });
    expect(byTestid(done, "task-cancel-task").exists()).toBe(false);
  });

  // U6: Add task from Today — the caller's companies first, and with nothing typed how many of how many are shown
  it("the company picker asks for my companies first and says under the field how many it shows", async () => {
    const rows = Array.from({ length: 20 }, (_, n) => ({ id: n + 1, name: `Shop ${n + 1}`, domain: `shop${n + 1}.test` }));
    leads.GET_Companies.mockResolvedValue({ data: { count: 131, results: rows } });
    const wrapper = await opened({ mode: "add" });
    const picker = wrapper.findComponent('[data-testid="task-company"]');
    const options = await picker.props("fetchFn")("");
    await flushPromises();
    expect(leads.GET_Companies).toHaveBeenLastCalledWith({ search: "", page: 1, mine_first: true });
    expect(options[0]).toEqual({ value: "1", label: "Shop 1", secondary: "shop1.test" });
    expect(byTestid(wrapper, "task-company-count").text()).toBe("Type a name to search — showing 20 of 131");
    leads.GET_Companies.mockResolvedValue({ data: { count: 9, results: rows.slice(0, 9) } });
    await picker.props("fetchFn")("Shop");
    await flushPromises();
    expect(byTestid(wrapper, "task-company-count").exists()).toBe(false);
  });

  it("opening takes away a live success toast, not an error one", async () => {
    notify.notifications = [{ uuid: "a", type: "positive" }, { uuid: "b", type: "negative" }];
    await opened({ mode: "done", task: { id: 4, title: "Old" } });
    expect(notify.hideNotification).toHaveBeenCalledTimes(1);
    expect(notify.hideNotification).toHaveBeenCalledWith("a");
    notify.notifications = [];
  });

  it("edit saves the whitelisted fields; Cancel task asks first", async () => {
    const task = { id: 4, title: "Old", kind: "mail", note: "", due_at: null, owner: { id: 7 }, contact_ref: "" };
    const wrapper = await opened({ mode: "edit", company, task });
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(todo.PATCH_Task).toHaveBeenCalledWith(4, { title: "Old", kind: "mail", note: "", due_at: null, owner_id: 7 });
    await wrapper.setProps({ open: false });
    await wrapper.setProps({ open: true });
    await byTestid(wrapper, "task-cancel-task").trigger("click");
    await byTestid(wrapper, "task-cancel-confirm").trigger("click");
    await flushPromises();
    expect(todo.POST_TaskCancel).toHaveBeenCalledWith(4, "");
  });

  // Plan 34: the button that leaves without doing anything is Cancel in every mode; Keep task stays beside Cancel task
  it.each(["add", "edit", "call", "done"])("the %s dialog leaves with Cancel", async (mode) => {
    const task = { id: 4, title: "Old", kind: "mail", note: "", due_at: null, owner: { id: 7 }, contact_ref: "", status: "open" };
    const wrapper = await opened({ mode, company, task });
    const actions = wrapper.findComponent({ name: "BasicModal" }).props("actions");
    expect(actions.find((action) => action.testid === "task-close").label).toBe("Cancel");
  });

  // A develop todo reports 0.1.0 but wants a result: its 400 turns the dialog into the result form, input kept.
  // Last in the file: what it teaches `callResults` (this todo takes results) holds for the rest of the module.
  it("Log call refused for a missing result asks for it in place and then closes the task it created", async () => {
    todo.POST_TaskDone.mockRejectedValueOnce({ response: { status: 400, data: { error: "validation_error", message: "A phone task needs a result.", details: [{ field: "result", description: "required" }] } } });
    const wrapper = await opened({ mode: "call", company });
    setControl(wrapper, "task-outcome", "Interested");
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(wrapper.emitted("update:open")).toBeUndefined();
    expect(notify.spawnNotification).not.toHaveBeenCalledWith(expect.objectContaining({ type: "negative" }));
    expect(byTestid(wrapper, "call-result").exists()).toBe(true);
    setControl(wrapper, "call-result", "answered");
    await byTestid(wrapper, "task-submit").trigger("click");
    await flushPromises();
    expect(todo.POST_Task).toHaveBeenCalledTimes(1);
    expect(todo.POST_TaskDone).toHaveBeenLastCalledWith(9, { outcome: "Interested", result: "answered", next_attempt_at: null });
  });
});
