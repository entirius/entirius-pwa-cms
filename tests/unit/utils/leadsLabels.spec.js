import { describe, it, expect } from "vitest";
import { activeLabel, activityText, legalBasisLabel, replyNextLine, ruleRunText, sendStateLabel, sendStateSentence, stageKindLabel } from "@/utils/leadsLabels";
import { pluralKey } from "@/utils/plural";

// FIX-17 items 14-16: enum values, statuses and counts read as words on every leads screen.
describe("leads labels", () => {
  it("names legal bases and stage kinds", () => {
    expect(legalBasisLabel("legitimate_interest")).toBe("Legitimate interest");
    expect(stageKindLabel("won")).toBe("won");
  });

  // P3 (walk 3): the word beside a row's switch follows the switch
  it("names a switch by its state", () => {
    expect(activeLabel(true)).toBe("Active");
    expect(activeLabel(false)).toBe("Off");
  });

  it("falls back to the raw value for a value it does not know", () => {
    expect(legalBasisLabel("franchise")).toBe("franchise");
  });

  it("translates the status of a draft activity", () => {
    expect(activityText("draft review_required")).toBe("Draft waiting for review");
    expect(activityText("")).toBe("");
  });

  // FIX-17b item 1: activity lines are sentences built from labels, never raw codes.
  it("builds sentences for stage, legal basis and blocked activities", () => {
    expect(activityText("stage new -> contacted")).toBe("Status: new → contacted");
    expect(activityText("legal basis None -> legitimate_interest")).toBe("Legal basis set to legitimate interest");
    expect(activityText("legal basis  -> consent")).toBe("Legal basis set to consent");
    expect(activityText("legal basis consent -> contract")).toBe("Legal basis changed from consent to contract");
    expect(activityText("blocked: no_eligible_contact")).toBe("Blocked: no eligible contact");
    expect(activityText("blocked: some_new_reason")).toBe("Blocked: some new reason");
  });

  it("any other message keeps its words without snake_case or ASCII arrows", () => {
    expect(activityText("reply received")).toBe("Reply received");
    expect(activityText("rule error: value_error -> retry")).toBe("Rule error: value error → retry");
  });

  it("a held state names the window hours when known", () => {
    expect(sendStateLabel({ state: "held", window: "08:00–17:00" })).toBe("waiting for the send window (08:00–17:00)");
    expect(sendStateLabel({ state: "held", window: "" })).toBe("waiting for the send window");
  });

  // FIX-17c item 1: one sentence, no jargon — a held or capped mail names the slot it waits for.
  it("the send sentence adds the next slot of a held mail and never says send run", () => {
    expect(sendStateSentence({ state: "held", window: "08:00–17:00", next: "17.09 08:00" })).toBe(
      "waiting for the send window (08:00–17:00), next slot 17.09 08:00"
    );
    expect(sendStateSentence({ state: "cap", next: "17.09 08:00" })).toBe(
      "daily cap reached, next slot 17.09 08:00"
    );
    expect(sendStateSentence({ state: "at", time: "14:00" })).toBe("goes out at 14:00");
    expect(sendStateSentence({ state: "due" })).not.toMatch(/send run|^due/);
  });

  it("picks the plural form: one, few (2-4 outside the teens) and many", () => {
    expect([1, 2, 5, 12, 22, 25].map(pluralKey)).toEqual(["one", "few", "many", "many", "few", "many"]);
  });

  it("reads a rule run in words, without ids", () => {
    expect(ruleRunText({ outcome: "skipped", detail: "skipped: no hooks" })).toBe("Skipped — the audit found no hooks");
    expect(ruleRunText({ outcome: "fired", detail: "message 60 review_required" })).toBe("Ran — draft written, waiting for review");
    expect(ruleRunText({ outcome: "fired", detail: "score S2 (40 points)" })).toBe("Ran — segment S2, 40 points");
    expect(ruleRunText({ outcome: "blocked", detail: "blocked: do_not_contact" })).toBe("Blocked — marked do not contact");
    expect(ruleRunText({ outcome: "skipped", detail: "skipped: condition attr.size" }, () => "Size")).toBe("Skipped — a condition did not hold: Size");
    expect(ruleRunText({ outcome: "fired", detail: "something new 7" })).toBe("Ran");
    expect(ruleRunText({ outcome: "", detail: "claimed" })).toBe("Running");
  });
});

// B3 / B9: an activity is rendered from its `data.event` in the panel's own words; the stored message is the fallback.
describe("activityText of an activity", () => {
  const at = (event, data = {}, rest = {}) => activityText({ message: "stored English message", kind: "note", data: { event, ...data }, ...rest });

  it("builds every known event from translations", () => {
    expect(at("reply", { class: "interested" })).toBe("Reply received: Interested");
    expect(at("reply")).toBe("Reply received");
    expect(at("composed")).toBe("Mail written by hand");
    expect(at("sequence_stopped")).toBe("Sequence stopped");
    expect(at("sequence_paused")).toBe("Sequence paused");
    expect(at("sequence_paused", { resume_at: "2026-12-01" })).toMatch(/^The sequence resumes on /);
    expect(at("task_created", { title: "Call" })).toBe("Task added: Call");
    expect(at("task_done", { title: "Call", outcome: "agreed demo" })).toBe("Task done: Call — agreed demo");
    expect(at("task_cancelled", { title: "Call", reason: "wrong date" })).toBe("Task cancelled: Call — wrong date");
    expect(at("task_reopened", { title: "Call" })).toBe("Task reopened: Call");
    expect(at("deal_opened", { title: "Shop" })).toBe("Deal opened: Shop");
    expect(at("deal_moved", { title: "Shop", from_stage: "new", to_stage: "won_stage", to_label: "Proposal" })).toBe("Deal Shop: New → Proposal");
    expect(at("deal_won", { title: "Shop" })).toBe("Deal won: Shop");
    expect(at("deal_lost", { title: "Shop", reason: "price" })).toBe("Deal lost: Shop — price");
    expect(at("deal_reopened", { title: "Shop" })).toBe("Deal reopened: Shop");
    expect(at("deal_deleted", { title: "Shop" })).toBe("Deal deleted: Shop");
    expect(at("deal_archived", { title: "Shop" })).toBe("Deal archived: Shop");
    expect(at("deal_restored", { title: "Shop" })).toBe("Deal restored: Shop");
    expect(at("owner_set", { owner_name: "Anna Kowalska" })).toBe("Owner: Anna Kowalska");
    expect(at("owner_cleared")).toBe("Owner cleared");
  });

  it("a stage move uses the channel's stage labels, else the key's label", () => {
    const stage = (data) => activityText({ kind: "stage", message: "stage new -> replied", data });
    expect(stage({ from: "new", to: "replied", from_label: "New lead", to_label: "Replied" })).toBe("Status: New lead → Replied");
    expect(stage({ from: "new", to: "replied" })).toBe("Status: New → Replied");
  });

  it("a line without a known event keeps its message", () => {
    expect(activityText({ message: "blocked: no_email", data: { event: "unknown_thing" } })).toBe("Blocked: the contact has no email");
    expect(activityText({ message: "Imported", data: {} })).toBe("Imported");
  });

  // T1, T3 (walk 4): one function, five phrases — "paused" only for something that resumes
  describe("replyNextLine", () => {
    it("a confirmed opt-out: no more mail", () => {
      expect(replyNextLine({ optout: { optout_confirmed_at: "2026-11-12T09:00:00Z" }, step: "pause" })).toBe("Next: no more mail to this contact");
      expect(replyNextLine({ step: "optout" })).toBe("Next: no more mail to this contact");
    });
    it("a possible opt-out: nothing is sent until a person decides", () => {
      const text = "Next: nothing is sent until you confirm the opt-out or mark it as not one";
      expect(replyNextLine({ optout: { optout_confirmed_at: null }, step: "pause" })).toBe(text);
      expect(replyNextLine({ possibleOptout: true, step: "pause" })).toBe(text);
    });
    it("a stopped sequence", () => {
      expect(replyNextLine({ step: "stop" })).toBe("Next: the sequence is stopped");
    });
    it("a pause with a return date resumes the day after it", () => {
      expect(replyNextLine({ step: "pause_until_return", returnDate: "2026-10-05" })).toBe("Next: the sequence resumes on 06/10/2026");
    });
    it("a pause without a date waits for a person", () => {
      const text = "Next: the sequence is paused until you resume it";
      expect(replyNextLine({ step: "pause" })).toBe(text);
      expect(replyNextLine({ step: "pause_until_return" })).toBe(text);
    });
    it("no known step: no line", () => {
      expect(replyNextLine({})).toBe("");
    });
  });
});
