import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

const api = vi.hoisted(() => ({
  GET_Policy: vi.fn(),
  PUT_Policy: vi.fn(),
  POST_ClosedPeriod: vi.fn(),
  PUT_ClosedPeriod: vi.fn(),
  DELETE_ClosedPeriod: vi.fn(),
  GET_Channel: vi.fn(),
  PATCH_Channel: vi.fn(),
  GET_EscalationTargets: vi.fn(),
}));
vi.mock("@/api/communicator/api", () => api);
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => ({ spawnNotification: vi.fn() }) }));

import { t } from "@/i18n";
import SettingsEscalation from "@/views/Communicator/settings/SettingsEscalation.vue";
import SettingsPolicy from "@/views/Communicator/settings/SettingsPolicy.vue";
import { mountOptions } from "./communicatorFrame";

const DatePicker = { name: "BasicDatePicker", props: ["modelValue", "config"], emits: ["update:modelValue"], template: "<div />" };
const XMAS = { id: 3, start_date: "2026-12-20", end_date: "2027-01-06", label: "Christmas break" };
const policy = (closed) => ({
  timezone: "Europe/Warsaw",
  country: "PL",
  business_days_only: true,
  spread: true,
  daily_cap: 20,
  windows: [{ start_time: "09:00:00", end_time: "15:00:00" }],
  ...(closed && { closed_periods: closed }),
});
const mountPolicy = async (closed = [XMAS]) => {
  api.GET_Policy.mockResolvedValue({ data: policy(closed) });
  const wrapper = mount(SettingsPolicy, mountOptions({ BasicDatePicker: DatePicker }));
  await flushPromises();
  return wrapper;
};
const rows = (wrapper) => wrapper.findAll('[data-testid="policy-closed-period"]');
const pickers = (wrapper) => wrapper.findAllComponents({ name: "BasicDatePicker" });
const errors = (wrapper) => wrapper.findAll(".form-field__error").map((node) => node.text().replace("⚠", "").trim());

// Sales funnel F2: closed days next to the send windows, saved with the page's one Save.
describe("Send policy — closed days", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.PUT_Policy.mockImplementation(() => Promise.resolve({ data: policy([XMAS]) }));
  });

  it("lists the periods with the one line on what a closed day does; an older backend shows no section", async () => {
    const wrapper = await mountPolicy();
    expect(wrapper.get('[data-testid="policy-closed-note"]').text()).toBe("communicator.policy.closed_note");
    expect(rows(wrapper)).toHaveLength(1);
    expect(pickers(wrapper).map((picker) => picker.props("modelValue"))).toEqual(["2026-12-20", "2027-01-06"]);
    expect(wrapper.vm.dirty).toBe(false);
    const old = await mountPolicy(null);
    expect(old.find('[data-testid="policy-closed"]').exists()).toBe(false);
  });

  it("adds, changes and removes periods with one Save, each by its own call", async () => {
    const easter = { id: 4, start_date: "2027-03-28", end_date: "2027-03-29", label: "Easter" };
    const wrapper = await mountPolicy([XMAS, easter]);
    api.PUT_Policy.mockResolvedValue({ data: policy([XMAS, easter]) });
    api.GET_Policy.mockResolvedValue({ data: policy([{ ...XMAS, label: "Holidays" }, { id: 9, start_date: "2027-05-01", end_date: "2027-05-03", label: "May" }]) });
    await rows(wrapper)[0].get('[data-testid="policy-closed-label"] input').setValue("Holidays");
    await rows(wrapper)[1].get('[data-testid="policy-closed-remove"]').trigger("click");
    await wrapper.get('[data-testid="policy-closed-add"]').trigger("click");
    const fresh = rows(wrapper)[1];
    fresh.findAllComponents({ name: "BasicDatePicker" })[0].vm.$emit("update:modelValue", "2027-05-01");
    fresh.findAllComponents({ name: "BasicDatePicker" })[1].vm.$emit("update:modelValue", "2027-05-03");
    await fresh.get('[data-testid="policy-closed-label"] input').setValue("May");
    expect(wrapper.vm.dirty).toBe(true);
    expect(await wrapper.vm.save()).toBe(true);
    expect(api.PUT_Policy.mock.calls[0][0]).not.toHaveProperty("closed_periods");
    expect(api.DELETE_ClosedPeriod).toHaveBeenCalledWith(4);
    expect(api.PUT_ClosedPeriod).toHaveBeenCalledWith(3, { start_date: "2026-12-20", end_date: "2027-01-06", label: "Holidays" });
    expect(api.POST_ClosedPeriod).toHaveBeenCalledWith({ start_date: "2027-05-01", end_date: "2027-05-03", label: "May" });
    await flushPromises();
    expect(rows(wrapper)).toHaveLength(2);
    expect(wrapper.vm.dirty).toBe(false);
  });

  it("an empty date, an end before the start or no label is refused before the save", async () => {
    const wrapper = await mountPolicy([]);
    await wrapper.get('[data-testid="policy-closed-add"]').trigger("click");
    expect(await wrapper.vm.save()).toBe(false);
    expect(api.PUT_Policy).not.toHaveBeenCalled();
    await flushPromises();
    expect(errors(wrapper)).toEqual([t("communicator.policy.closed_date_missing"), t("communicator.policy.closed_date_missing"), t("leads.form.give.label")]);
    pickers(wrapper)[0].vm.$emit("update:modelValue", "2027-01-06");
    pickers(wrapper)[1].vm.$emit("update:modelValue", "2026-12-20");
    await wrapper.get('[data-testid="policy-closed-label"] input').setValue("Break");
    expect(await wrapper.vm.save()).toBe(false);
    await flushPromises();
    expect(errors(wrapper)).toEqual([t("communicator.policy.closed_backwards")]);
  });

  it("a period the API refuses keeps its row and the message; the card stays unsaved", async () => {
    const wrapper = await mountPolicy([]);
    api.PUT_Policy.mockResolvedValue({ data: policy([]) });
    api.POST_ClosedPeriod.mockRejectedValue({ httpStatus: 400, message: "Invalid input", details: [{ field: "label", description: "label too long" }] });
    await wrapper.get('[data-testid="policy-closed-add"]').trigger("click");
    pickers(wrapper)[0].vm.$emit("update:modelValue", "2026-12-20");
    pickers(wrapper)[1].vm.$emit("update:modelValue", "2026-12-24");
    await wrapper.get('[data-testid="policy-closed-label"] input').setValue("Break");
    expect(await wrapper.vm.save()).toBe(false);
    await flushPromises();
    expect(errors(wrapper)).toEqual(["label too long"]);
    expect(rows(wrapper)).toHaveLength(1);
    expect(wrapper.vm.dirty).toBe(true);
  });

  it("a new period stored next to a refused one is neither deleted nor added again by the next Save", async () => {
    const wrapper = await mountPolicy([]);
    api.PUT_Policy.mockResolvedValue({ data: policy([]) });
    const add = async (start, end, label) => {
      await wrapper.get('[data-testid="policy-closed-add"]').trigger("click");
      const row = rows(wrapper).at(-1);
      row.findAllComponents({ name: "BasicDatePicker" })[0].vm.$emit("update:modelValue", start);
      row.findAllComponents({ name: "BasicDatePicker" })[1].vm.$emit("update:modelValue", end);
      await row.get('[data-testid="policy-closed-label"] input').setValue(label);
    };
    await add("2026-12-20", "2027-01-06", "Christmas break");
    await add("2027-05-01", "2027-05-03", "May");
    api.POST_ClosedPeriod.mockResolvedValueOnce({ data: XMAS }).mockRejectedValueOnce({ httpStatus: 400, message: "Invalid input" });
    expect(await wrapper.vm.save()).toBe(false);
    api.PUT_Policy.mockResolvedValue({ data: policy([XMAS]) });
    api.POST_ClosedPeriod.mockReset().mockResolvedValue({ data: { id: 9 } });
    expect(await wrapper.vm.save()).toBe(true);
    expect(api.DELETE_ClosedPeriod).not.toHaveBeenCalled();
    expect(api.POST_ClosedPeriod.mock.calls).toEqual([[{ start_date: "2027-05-01", end_date: "2027-05-03", label: "May" }]]);
  });
});

describe("Send settings — default escalation person (F4)", () => {
  beforeEach(() => vi.clearAllMocks());

  const mountCard = async (channel) => {
    api.GET_Channel.mockResolvedValue({ data: channel });
    api.GET_EscalationTargets.mockResolvedValue({ data: { results: [{ id: 7, name: "Anna Mid" }], default_id: channel.escalation_target_id } });
    const wrapper = mount(SettingsEscalation, mountOptions());
    await flushPromises();
    return wrapper;
  };

  it("picks the default person and saves only that field", async () => {
    const wrapper = await mountCard({ mode: "sandbox", escalation_target_id: null, escalation_target: "" });
    const select = wrapper.findComponent('[data-testid="escalation-target"]');
    expect(select.props("options")).toEqual([{ value: 7, label: "Anna Mid" }]);
    select.vm.$emit("update:modelValue", 7);
    await flushPromises();
    expect(wrapper.vm.dirty).toBe(true);
    api.PATCH_Channel.mockResolvedValue({ data: { escalation_target_id: 7, escalation_target: "Anna Mid" } });
    expect(await wrapper.vm.save()).toBe(true);
    expect(api.PATCH_Channel).toHaveBeenCalledWith({ escalation_target_id: 7 });
    expect(wrapper.vm.dirty).toBe(false);
  });

  it("keeps a current person the list no longer offers; an older backend shows no card", async () => {
    const wrapper = await mountCard({ escalation_target_id: 3, escalation_target: "Old Reviewer" });
    expect(wrapper.findComponent('[data-testid="escalation-target"]').props("options")[0]).toEqual({ value: 3, label: "Old Reviewer" });
    const old = await mountCard({ mode: "sandbox" });
    expect(old.find('[data-testid="settings-escalation"]').exists()).toBe(false);
  });
});
