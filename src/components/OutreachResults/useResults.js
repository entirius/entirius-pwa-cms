import { onMounted, ref, watch } from "vue";
import { t } from "@/i18n";
import { extractApiMessage } from "@/composables/useFormErrors";
import { DEFAULT_DAYS, defaultPeriod, periodParams } from "./results";

// One report answer for a picked period: `fetch(params)` is the API call ({ date_from, date_to }). The period starts
// at the last `days` days (30 by default) and every change reloads. A backend without the endpoint (404) sets
// `unavailable`; another failure (a refused period) keeps the last answer and sets `error`, which the view shows above
// it. An answer of an earlier period that arrives late is dropped.
export function useResults(fetch, { days = DEFAULT_DAYS } = {}) {
  const period = ref(defaultPeriod(Date.now(), days));
  const data = ref(null);
  const loading = ref(true);
  const error = ref("");
  const unavailable = ref(false);
  let asked = 0;

  async function load() {
    const ask = ++asked;
    loading.value = true;
    try {
      const { data: answer } = await fetch(periodParams(period.value));
      if (ask !== asked) return;
      data.value = answer;
      error.value = "";
      unavailable.value = false;
    } catch (err) {
      if (ask !== asked) return;
      unavailable.value = (err?.httpStatus ?? err?.response?.status) === 404;
      error.value = extractApiMessage(err, t("leads.common.error"));
    } finally {
      if (ask === asked) loading.value = false;
    }
  }

  watch(period, load);
  onMounted(load);
  return { period, data, loading, error, unavailable, load };
}
