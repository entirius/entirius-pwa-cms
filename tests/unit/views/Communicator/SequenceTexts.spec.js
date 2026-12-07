import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const api = vi.hoisted(() => ({ GET_Sequences: vi.fn(), GET_SequenceTexts: vi.fn(), POST_SequenceText: vi.fn() }));
const notify = vi.hoisted(() => ({ spawnNotification: vi.fn() }));
vi.mock("@/api/communicator/api", () => api);
vi.mock("@/stores/notify", () => ({ useNotifyStore: () => notify }));

import { t } from "@/i18n";
import SequenceTexts from "@/views/Communicator/SequenceTexts.vue";
import { SEQUENCE_TEXT_MAX_LENGTH } from "@/views/Communicator/sequenceTexts";
import { byTestid, mountOutbound } from "../Leads/outboundFrame";

const mounted = async () => {
  const wrapper = mountOutbound(SequenceTexts, { area: "communicator.content", stubs: { RouteTabs: true, TextPool: true } });
  await flushPromises();
  return wrapper;
};

// Outreach → Sequences → Texts: a failed read says so and never leaves the loader; an add error has its own words.
describe("Outreach → Sequences → Texts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    api.GET_Sequences.mockResolvedValue({ data: { results: [{ id: 3, key: "followup" }] } });
    api.GET_SequenceTexts.mockResolvedValue({ data: { results: [] } });
  });

  it("a failed read toasts and ends the loading (the empty state, no endless loader)", async () => {
    api.GET_Sequences.mockRejectedValue({ response: { data: { detail: "Down" } } });
    const wrapper = await mounted();
    expect(notify.spawnNotification).toHaveBeenCalledWith(expect.objectContaining({ msg: "Down", type: "negative" }));
    expect(byTestid(wrapper, "loader").exists()).toBe(false);
    expect(byTestid(wrapper, "texts-empty").exists()).toBe(true);
  });

  it("a refused add says the text could not be added, under its sequence", async () => {
    api.POST_SequenceText.mockRejectedValue(new Error("Network Error"));
    const wrapper = await mounted();
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.find('[role="alert"]').text()).toBe(t("communicator.sequences.add_text_error"));
  });

  it("the new text and the pool's edit share one max length", () => {
    expect(SEQUENCE_TEXT_MAX_LENGTH).toBe(4000);
  });
});
