import { ref } from "vue";
import { t } from "@/i18n";

// Sales funnel F15 (django-todo 0.2.0): what came of a phone task. A phone task closed on that backend needs one.
export const CALL_RESULTS = ["not_answered", "answered", "call_back", "wrong_number", "not_interested", "meeting_booked"];
const TONES = { answered: "positive", meeting_booked: "positive", wrong_number: "negative", not_interested: "negative" };

export const callResultLabel = (result) => (CALL_RESULTS.includes(result) ? t(`leads.call_result.${result}`) : result);
export const callResultTone = (result) => TONES[result] || "neutral";
export const callResultOptions = () => CALL_RESULTS.map((value) => ({ value, label: callResultLabel(value) }));

// The backend takes results when munin says todo >= 0.2.0, or when a task it answered carries `result` (a mounted
// clone still reporting 0.1.0).
const seen = ref(false);
export function noteTaskRows(rows) {
  if ((rows || []).some((row) => "result" in row)) seen.value = true;
}
// A todo that refused a phone task for a missing `result` takes results, whatever its version says.
export const learnCallResults = () => (seen.value = true);
export const callResultsOn = (munin) => seen.value || munin.isModuleAtLeast("todo", "0.2.0");
