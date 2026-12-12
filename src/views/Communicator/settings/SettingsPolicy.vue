<template>
  <BasicCard :title="$t('communicator.policy.title')" data-testid="settings-policy">
    <div class="flex-column gap-4">
      <p class="t-muted m-0">{{ $t("communicator.policy.zone", { timezone: meta.timezone, country: meta.country }) }}</p>
      <BasicCheckbox v-model="form.business_days_only">{{ $t("communicator.policy.business_days") }}</BasicCheckbox>
      <BasicCheckbox v-model="form.spread">{{ $t("communicator.policy.spread") }}</BasicCheckbox>
      <FormField class="policy__cap" :label="$t('communicator.policy.daily_cap')" required>
        <NumberInput v-model.number="form.daily_cap" :min="0" :max="10000" data-testid="policy-cap" />
      </FormField>
      <div v-for="(window, i) in form.windows" :key="i" class="flex ai-fe flex-wrap gap-5" data-testid="policy-window">
        <FormField :label="$t('communicator.policy.window_start')" :error="timeError(window.start_time)" required>
          <BasicInput v-model="window.start_time" :placeholder="$t('communicator.policy.time_format')" data-testid="policy-window-start" />
        </FormField>
        <FormField :label="$t('communicator.policy.window_end')" :error="timeError(window.end_time)" required>
          <BasicInput v-model="window.end_time" :placeholder="$t('communicator.policy.time_format')" data-testid="policy-window-end" />
        </FormField>
        <IconButton mutates icon="delete" variant="danger" :label="$t('communicator.policy.remove_window')" @click="form.windows.splice(i, 1)" />
      </div>
      <div class="flex jc-fe flex-wrap gap-3">
        <BasicButton mutates data-testid="policy-add-window" @click="form.windows.push({ start_time: '08:00', end_time: '17:00' })">
          {{ $t("communicator.policy.add_window") }}
        </BasicButton>
      </div>

      <!-- F2: closed days next to the windows (a backend whose policy answers `closed_periods`) -->
      <section v-if="closedOn" class="flex-column gap-4" data-testid="policy-closed">
        <h3 class="fs-300 fw-600 m-0">{{ $t("communicator.policy.closed_title") }}</h3>
        <p class="t-muted m-0" data-testid="policy-closed-note">{{ $t("communicator.policy.closed_note") }}</p>
        <p v-if="!closed.length" class="t-muted m-0" data-testid="policy-closed-empty">{{ $t("communicator.policy.closed_empty") }}</p>
        <div v-for="(period, i) in closed" :key="period.key" class="flex ai-fe flex-wrap gap-5" data-testid="policy-closed-period">
          <FormField :label="$t('communicator.policy.closed_from')" :error="periodError(period, 'start_date')" required>
            <BasicDatePicker v-model="period.start_date" data-testid="policy-closed-start" />
          </FormField>
          <FormField :label="$t('communicator.policy.closed_to')" :error="periodError(period, 'end_date')" required>
            <BasicDatePicker v-model="period.end_date" :config="{ minDate: period.start_date || null }" data-testid="policy-closed-end" />
          </FormField>
          <FormField class="policy__label" :label="$t('communicator.policy.closed_label')" :error="periodError(period, 'label')" required>
            <BasicInput v-model="period.label" :maxlength="128" :placeholder="$t('communicator.policy.closed_label_hint')" data-testid="policy-closed-label" />
          </FormField>
          <IconButton mutates icon="delete" variant="danger" :label="$t('communicator.policy.closed_remove')" data-testid="policy-closed-remove" @click="closed.splice(i, 1)" />
        </div>
        <div class="flex jc-fe flex-wrap gap-3">
          <BasicButton mutates data-testid="policy-closed-add" @click="addPeriod">{{ $t("communicator.policy.closed_add") }}</BasicButton>
        </div>
      </section>
      <p v-if="error" class="t-negative m-0" role="alert" data-testid="policy-error">{{ error }}</p>
    </div>
  </BasicCard>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import { t } from "@/i18n";
import { DELETE_ClosedPeriod, GET_Policy, POST_ClosedPeriod, PUT_ClosedPeriod, PUT_Policy } from "@/api/communicator/api";
import { extractApiMessage } from "@/composables/useFormErrors";
import { giveText } from "@/utils/leadsForm";

// Send policy: weekday/holiday skip, daily cap, hour windows in the channel timezone (read-only zone + country).
// The page's one Save (N27) runs `save` when `dirty`; it answers whether the card saved.
const form = reactive({ business_days_only: true, spread: true, daily_cap: 10, windows: [] });
const stored = ref(JSON.stringify(form));
// F2: closed days, each its own row of the API (`policy/closed-periods/`), saved with the same Save: the rows that
// changed, a new row added, a removed row deleted. `key` tells a row on screen apart (a new row has no id yet).
const closed = ref([]);
const closedOn = ref(false);
const storedClosed = ref("[]");
const closedState = () => JSON.stringify(closed.value.map(periodBody));
const dirty = computed(() => JSON.stringify(form) !== stored.value || (closedOn.value && closedState() !== storedClosed.value));
const meta = reactive({ timezone: "", country: "" });
const error = ref("");
// Set by a save the hours refused: from then on every failing start/end field carries its own error.
const timesChecked = ref(false);

const hhmm = (value) => (value || "").slice(0, 5);

// A text field, not `type="time"`: the browser's time picker follows the OS locale and may show "08:00 AM", while
// the panel reads 24 h everywhere. The format is checked here, before the save.
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const badWindow = (w) => !TIME.test(w.start_time) || !TIME.test(w.end_time);
const timeError = (value) => (timesChecked.value && !TIME.test(value) ? t("communicator.policy.time_invalid") : "");

let nextKey = 0;
const periodBody = ({ start_date, end_date, label }) => ({ start_date, end_date, label: (label || "").trim() });
const periodRow = (period) => ({ ...period, ...periodBody(period), key: ++nextKey });
const addPeriod = () => closed.value.push({ id: null, start_date: "", end_date: "", label: "", key: ++nextKey });

// Checked before the save (the API says the same): both dates, an end not before the start, a label. A row the API
// refused carries its message (`problems` by key).
const periodsChecked = ref(false);
const problems = ref({});
function periodProblem(period, field) {
  if (problems.value[period.key]?.[field]) return problems.value[period.key][field];
  if (!periodsChecked.value) return "";
  if (field === "label") return period.label.trim() ? "" : giveText("label");
  if (!period[field]) return t("communicator.policy.closed_date_missing");
  const backwards = field === "end_date" && period.start_date && period.end_date < period.start_date;
  return backwards ? t("communicator.policy.closed_backwards") : "";
}
const periodError = (period, field) => periodProblem(period, field);
const periodInvalid = (period) => ["start_date", "end_date", "label"].some((field) => periodProblem(period, field));

function apply(data) {
  Object.assign(form, {
    business_days_only: data.business_days_only,
    spread: data.spread,
    daily_cap: data.daily_cap,
    windows: data.windows.map((w) => ({ start_time: hhmm(w.start_time), end_time: hhmm(w.end_time) })),
  });
  Object.assign(meta, { timezone: data.timezone, country: data.country });
  stored.value = JSON.stringify(form);
  closedOn.value = Array.isArray(data.closed_periods);
  closed.value = (data.closed_periods || []).map(periodRow);
  storedClosed.value = closedState();
}

// The rows as the API keeps them: removed ones deleted, changed ones replaced, new ones added. Each refusal stays on
// its row; the rows that went through are not sent again (the next Save compares with what was saved).
async function saveClosed(saved) {
  const before = new Map(saved.map((period) => [period.id, JSON.stringify(periodBody(period))]));
  const kept = new Set(closed.value.map((period) => period.id).filter(Boolean));
  const calls = [
    ...saved.filter((period) => !kept.has(period.id)).map((period) => [null, () => DELETE_ClosedPeriod(period.id)]),
    ...closed.value
      .filter((period) => !period.id || before.get(period.id) !== JSON.stringify(periodBody(period)))
      .map((period) => [period, () => (period.id ? PUT_ClosedPeriod(period.id, periodBody(period)) : POST_ClosedPeriod(periodBody(period)))]),
  ];
  const answers = await Promise.allSettled(calls.map(([, call]) => call()));
  problems.value = {};
  answers.forEach((answer, i) => {
    const period = calls[i][0];
    if (answer.status === "rejected") refuse(period, answer.reason);
    else if (period && !period.id) period.id = answer.value?.data?.id ?? null; // stored now: the next Save knows it by its id
  });
  return answers.every((answer) => answer.status === "fulfilled");
}

function refuse(period, err) {
  const message = extractApiMessage(err, t("leads.review.error"));
  if (!period) return (error.value = message);
  const fields = Object.fromEntries((err?.details || []).filter((d) => d?.field).map((d) => [String(d.field).split(".").pop(), d.description || message]));
  problems.value[period.key] = Object.keys(fields).length ? fields : { label: message };
}

async function save() {
  error.value = "";
  problems.value = {};
  timesChecked.value = form.windows.some(badWindow);
  periodsChecked.value = true;
  const periodsBad = closed.value.some(periodInvalid);
  if (timesChecked.value || periodsBad) return false;
  periodsChecked.value = false;
  try {
    const windows = form.windows.map((w, order) => ({ ...w, order }));
    const edited = closed.value;
    const saved = JSON.parse(JSON.stringify((await PUT_Policy({ ...form, windows })).data));
    if (!closedOn.value || closedState() === storedClosed.value) return apply(saved), true;
    closed.value = edited;
    const savedRows = (saved.closed_periods || []).map(periodRow);
    const done = await saveClosed(savedRows);
    return reread(done);
  } catch (err) {
    error.value = extractApiMessage(err, t("leads.review.error"));
    return false;
  }
}

// After the closed days went (or partly went) through, the card shows what the API keeps; refused rows stay as typed.
async function reread(done) {
  if (!done) return false;
  apply((await GET_Policy()).data);
  return true;
}

defineExpose({ dirty, save });

onMounted(async () => {
  try {
    apply((await GET_Policy()).data);
  } catch {
    // 404: the channel has no policy yet — the defaults above create one on save, so they count as a change.
    stored.value = "";
  }
});
</script>

<style scoped>
.policy__cap {
  max-width: 12rem;
}
.policy__label {
  flex: 1 1 14rem;
}
</style>
