<template>
  <BasicModal
    :open="open"
    :title="title"
    size="md"
    :persistent="saving"
    :actions="actions"
    data-testid="task-dialog"
    @update:open="close"
  >
    <!-- Mark done and Log call ask what came of it (a logged call is a phone task created done); F15: a call also
         asks its result, who was called and, if needed, when to call again -->
    <div v-if="outcomeOnly" class="flex-column gap-4">
      <FormField v-if="asksResult" :label="$t('leads.call_result.title')" required :error="errorOf('result')">
        <BasicRadioGroup v-model="form.result" :options="resultOptions" name="call-result" data-testid="call-result" />
      </FormField>
      <FormField v-if="asksResult && contacts.length" :label="$t('leads.task.contact')" :error="errorOf('contact_ref')">
        <BasicSelect v-model="form.contactId" :options="contacts" clearable data-testid="call-contact" />
      </FormField>
      <FormField :label="$t(asksResult ? 'leads.task.note' : 'leads.task.outcome')" :hint="$t('leads.task.outcome_hint')" :required="mode === 'call' && !asksResult" :error="errorOf('outcome')">
        <BasicTextarea v-model="form.outcome" :maxlength="2000" data-testid="task-outcome" />
      </FormField>
      <FormField v-if="asksResult" :label="$t('leads.call_result.next_attempt')" :hint="$t('leads.call_result.next_attempt_hint')" :error="errorOf('next_attempt_at')">
        <BasicDatePicker v-model="form.nextAttempt" :config="{ enableTime: true, time_24hr: true }" fixed data-testid="call-next-attempt" />
      </FormField>
    </div>
    <div v-else class="form-grid">
      <FormField class="task-dialog__wide" :label="$t('leads.task.title_field')" required :error="errorOf('title')">
        <BasicInput v-model="form.title" :maxlength="255" data-testid="task-title" />
      </FormField>
      <FormField v-if="form.alreadyDone" class="task-dialog__wide" :label="$t('leads.task.outcome')" :hint="$t('leads.task.outcome_hint')">
        <BasicTextarea v-model="form.outcome" :maxlength="2000" data-testid="task-outcome" />
      </FormField>
      <FormField v-if="asksResult" class="task-dialog__wide" :label="$t('leads.call_result.title')" required :error="errorOf('result')">
        <BasicRadioGroup v-model="form.result" :options="resultOptions" name="call-result" data-testid="call-result" />
      </FormField>
      <FormField class="task-dialog__wide" :label="$t('leads.task.kind')">
        <BasicRadioGroup v-model="form.kind" :options="kinds" name="task-kind" data-testid="task-kind" />
      </FormField>
      <FormField :label="$t('leads.task.due')" :error="errorOf('due_at')">
        <BasicDatePicker v-model="form.due" :config="{ enableTime: true, time_24hr: true }" fixed data-testid="task-due-at" />
      </FormField>
      <FormField :label="$t('leads.task.owner')" :error="errorOf('owner_id')">
        <BasicSelect v-model="form.ownerId" :options="owners" searchable clearable data-testid="task-owner" />
      </FormField>
      <FormField v-if="!company && mode !== 'edit'" :label="$t('leads.task.company')" required :error="errorOf('subject_ref')">
        <EntitySearchPicker
          v-model="form.companyId"
          v-model:display-value="form.companyName"
          :fetch-fn="findCompanies"
          :placeholder="$t('leads.task.company_search')"
          data-testid="task-company"
          @update:model-value="pickCompany"
        />
        <p v-if="companyCount" class="task-dialog__count t-muted m-0" data-testid="task-company-count">{{ companyCount }}</p>
      </FormField>
      <FormField v-if="contacts.length" :label="$t('leads.task.contact')">
        <BasicSelect v-model="form.contactId" :options="contacts" clearable data-testid="task-contact" />
      </FormField>
      <FormField class="task-dialog__wide" :label="$t('leads.task.note')" :hint="$t('leads.task.note_hint')">
        <BasicTextarea v-model="form.note" :maxlength="5000" data-testid="task-note" />
      </FormField>
      <BasicCheckbox v-if="mode === 'add'" v-model="form.alreadyDone" class="task-dialog__wide" data-testid="task-already-done">
        {{ $t("leads.task.already_done") }}
      </BasicCheckbox>
    </div>
    <ConfirmDialog
      :open="cancelling"
      tone="danger"
      :title="$t('leads.task.cancel_task')"
      :confirm-label="$t('leads.task.cancel_task')"
      :cancel-label="$t('leads.task.keep')"
      :loading="saving"
      confirm-testid="task-cancel-confirm"
      @confirm="cancelTask"
      @cancel="cancelling = false"
    >
      <div class="flex-column gap-4">
        <p class="m-0">{{ $t("leads.task.cancel_confirm") }}</p>
        <FormField :label="$t('leads.task.cancel_reason')">
          <BasicInput v-model="form.reason" :maxlength="255" data-testid="task-cancel-reason" />
        </FormField>
      </div>
    </ConfirmDialog>
  </BasicModal>
</template>

<script setup>
import { computed, reactive, ref, watch } from "vue";
import { t } from "@/i18n";
import { GET_AssignableUsers, GET_Companies, GET_Company } from "@/api/leads/api";
import { PATCH_Task, POST_Task, POST_TaskCancel, POST_TaskDone } from "@/api/todo/api";
import { useFormErrors } from "@/composables/useFormErrors";
import { notifyApiError } from "@/composables/useNotify";
import { useNotifyStore } from "@/stores/notify";
import { useAccessStore } from "@/stores/access";
import { useMuninStore } from "@/stores/munin";
import { callResultOptions, callResultsOn, learnCallResults } from "@/utils/callResults";
import { companyIdFromSubjectRef, companySubjectRef, contactIdFromRef, contactSubjectRef } from "@/utils/subjectRef";
import { defaultDue, isoToPicker, kindOptions, pickerToIso } from "./tasks";

// One dialog for every task action (ux/screens/task-dialog.md): add, edit, log a call, mark done. It never asks what
// the page knows: `company` ({ id, name, contacts }) is the page's; without it (Today) a company picker shows.
// `subject` ({ ref, label }) names what a new task is about when that is not the company itself (a deal).
const props = defineProps({
  open: { type: Boolean, default: false },
  mode: { type: String, default: "add" }, // add | edit | call | done
  task: { type: Object, default: null },
  company: { type: Object, default: null },
  subject: { type: Object, default: null },
});
const emit = defineEmits(["update:open", "saved"]);
const notify = useNotifyStore();
const access = useAccessStore();
const { handleApiError, getFieldError, clearErrors } = useFormErrors();
const kinds = kindOptions();
const saving = ref(false);
const cancelling = ref(false);
const owners = ref([]);
const picked = ref(null); // the company picked on Today, with its contacts
const form = reactive({});
const localErrors = reactive({});

const TITLES = { add: "leads.task.add", edit: "leads.task.edit", call: "leads.task.log_call" };
const title = computed(() =>
  props.mode === "done" ? t("leads.task.mark_done_title", { title: props.task?.title }) : t(TITLES[props.mode])
);
const SUBMIT = { add: "leads.task.add", edit: "leads.task.save", call: "leads.task.log_call", done: "leads.task.mark_done" };
const actions = computed(() =>
  [
    props.mode === "edit" && props.task?.status !== "done" && { key: "cancel-task", label: t("leads.task.cancel_task"), role: "danger", testid: "task-cancel-task", onClick: () => (cancelling.value = true) },
    { key: "cancel", label: t("common.cancel"), role: "secondary", disabled: saving.value, testid: "task-close", onClick: () => close(false) },
    { key: "submit", label: t(SUBMIT[props.mode]), role: "primary", loading: saving.value, testid: "task-submit", onClick: submit },
  ].filter(Boolean)
);
const subject = computed(() => props.company || picked.value);
// Log call opens only on a company card (its company is the subject); its title is fixed, its owner the caller.
const outcomeOnly = computed(() => props.mode === "done" || props.mode === "call");
const contacts = computed(() =>
  (subject.value?.contacts || [])
    .filter((contact) => !contact.anonymised_at)
    .map((contact) => ({ value: contact.id, label: contactLabel(contact) }))
);
// F15: a call is made to a number, so the contact names it
function contactLabel(contact) {
  const name = `${contact.first_name} ${contact.last_name}`.trim() || contact.email;
  return contact.phone ? `${name} · ${contact.phone}` : name;
}
// F15: a phone task closed on todo >= 0.2.0 needs its result (Log call, Mark done, a phone task added already done)
const munin = useMuninStore();
const resultOptions = callResultOptions();
const phoneTask = computed(() => (props.mode === "done" ? props.task?.kind : form.kind) === "phone");
const asksResult = computed(() => {
  if (!phoneTask.value) return false;
  if (props.mode === "done") return "result" in (props.task || {}) || callResultsOn(munin);
  return (props.mode === "call" || (props.mode === "add" && form.alreadyDone)) && callResultsOn(munin);
});
const errorOf = (name) => localErrors[name] || getFieldError(name)?.msg || "";
const ownerLabel = (owner) => owner.name || owner.username;

function reset() {
  const task = props.task || {};
  // a new task that follows another one (a booked meeting) starts on that task's company
  const companyId = props.mode === "add" && !props.company ? companyIdFromSubjectRef(task.subject_ref) : null;
  Object.assign(form, {
    title: props.mode === "call" ? t("leads.task.call_title") : task.title || "",
    kind: props.mode === "call" ? "phone" : task.kind || "todo",
    due: props.mode === "call" ? "" : task.id ? isoToPicker(task.due_at) : defaultDue(),
    ownerId: task.id ? task.owner?.id ?? null : access.me?.user?.id ?? null,
    contactId: contactIdFromRef(task.contact_ref) ?? (props.mode === "call" ? primaryContact() : null),
    companyId: companyId && String(companyId),
    companyName: (companyId && task.subject_label) || "",
    note: task.note || "",
    outcome: "",
    result: null,
    nextAttempt: "",
    reason: "",
    alreadyDone: props.mode === "call",
  });
  createdId.value = null;
  picked.value = null;
  Object.keys(localErrors).forEach((key) => delete localErrors[key]);
  clearErrors();
}

async function loadOwners() {
  try {
    owners.value = (await GET_AssignableUsers()).map((owner) => ({ value: owner.id, label: ownerLabel(owner) }));
  } catch {
    owners.value = [];
  }
}

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    dismissToasts();
    reset();
    if (!outcomeOnly.value) loadOwners();
    if (form.companyId) loadContacts(form.companyId).catch(() => {}); // no contact pick, the task keeps its contact
    else if (asksResult.value && !props.company) loadTaskCompany();
  }
);

// A live success toast sits over a phone sheet's footer buttons: a sheet that opens takes it away.
function dismissToasts() {
  (notify.notifications || []).filter((toast) => toast.type === "positive").forEach((toast) => notify.hideNotification(toast.uuid));
}

// U6: the caller's companies first (`mine_first`, ignored by an older leads); with nothing typed the hint says how
// many of how many are shown, so a missing name reads as "type to search", not as "not there". A live value, so it is
// a line under the picker, never a hint (docs/ui-rules.md: hints can be turned off).
const companyCount = ref("");
async function findCompanies(search) {
  const { data } = await GET_Companies({ search, page: 1, mine_first: true });
  const shown = data.results.length;
  companyCount.value = !search && data.count > shown ? t("leads.task.company_hint", { shown, total: data.count }) : "";
  return data.results.map((row) => ({ value: String(row.id), label: row.name || row.domain, secondary: row.domain }));
}

const primaryContact = () => (props.company?.contacts || []).find((contact) => contact.is_primary && !contact.anonymised_at)?.id ?? null;

// Mark done of a phone task on the task list: its company's contacts, so the caller can say whom they reached.
async function loadTaskCompany() {
  const id = companyIdFromSubjectRef(props.task?.subject_ref);
  if (!id) return;
  try {
    picked.value = { id, contacts: (await GET_Company(id)).data.contacts || [] };
  } catch {
    picked.value = null; // no contact pick, the task keeps its contact
  }
}

// Another company: the contact picked so far is not its own.
function pickCompany(id) {
  form.contactId = null;
  return loadContacts(id);
}

async function loadContacts(id) {
  picked.value = id ? { id: Number(id), name: form.companyName, contacts: [] } : null;
  if (!id) return;
  const { contacts } = (await GET_Company(id)).data;
  if (picked.value?.id === Number(id)) picked.value = { ...picked.value, contacts: contacts || [] };
}

function close(value = false) {
  if (!value && !saving.value) emit("update:open", false);
}

function validate() {
  Object.keys(localErrors).forEach((key) => delete localErrors[key]);
  if (asksResult.value && !form.result) localErrors.result = t("leads.call_result.required");
  if (props.mode === "done") return !Object.keys(localErrors).length;
  if (props.mode === "call" && !asksResult.value && !form.outcome.trim()) localErrors.outcome = t("leads.task.required");
  if (!form.title.trim()) localErrors.title = t("leads.task.required");
  if (props.mode !== "edit" && !subject.value) localErrors.subject_ref = t("leads.task.required");
  return !Object.keys(localErrors).length;
}

const body = () => ({
  title: form.title.trim(),
  kind: form.kind,
  note: form.note,
  due_at: pickerToIso(form.due),
  owner_id: form.ownerId,
});

// How the task ended: the note, and for a call its result and the next attempt (todo >= 0.2.0 only).
const completion = () => ({
  outcome: form.outcome,
  ...(asksResult.value ? { result: form.result, next_attempt_at: pickerToIso(form.nextAttempt) } : {}),
});

// A task added already done (Log call, "Already done"): one request on todo >= 0.2.0 (`done`), else create + close.
// A close refused for its missing result leaves the task created (`createdId`): the next submit only closes it.
const createdId = ref(null);
async function create() {
  if (createdId.value) return POST_TaskDone(createdId.value, doneBody()).then(saved(props.mode === "call" ? "leads.task.call_logged_toast" : "leads.task.done_toast"));
  const inline = form.alreadyDone && callResultsOn(munin);
  const { data } = await POST_Task({
    ...body(),
    subject_ref: props.subject?.ref || companySubjectRef(subject.value.id),
    subject_label: props.subject?.label ?? (props.company ? props.company.name || "" : form.companyName),
    contact_ref: contactSubjectRef(form.contactId),
    ...(inline ? { done: completion() } : {}),
  });
  if (form.alreadyDone && !inline) {
    createdId.value = data.id;
    await POST_TaskDone(data.id, { outcome: form.outcome });
  }
  const toast = props.mode === "call" ? "leads.task.call_logged_toast" : form.alreadyDone ? "leads.task.done_toast" : "leads.task.added_toast";
  return { toast, task: data };
}

// Mark done: the completion, and for a call whom it reached (omitted = the task's contact stays).
const doneBody = () => ({ ...completion(), ...(asksResult.value && form.contactId ? { contact_ref: contactSubjectRef(form.contactId) } : {}) });

const saved = (toast) => (response) => ({ toast, task: response.data });

async function run() {
  if (props.mode === "done") return POST_TaskDone(props.task.id, doneBody()).then(saved("leads.task.done_toast"));
  if (props.mode === "edit") return PATCH_Task(props.task.id, body()).then(saved("leads.task.saved_toast"));
  return create();
}

async function submit() {
  if (!validate()) return;
  saving.value = true;
  clearErrors();
  try {
    const { toast, task } = await run();
    notify.spawnNotification({ msg: t(toast), type: "positive" });
    finish(task);
  } catch (err) {
    fail(err);
  } finally {
    saving.value = false;
  }
}

function finish(task) {
  emit("saved", task);
  emit("update:open", false);
}

// A 400 on a field keeps the dialog open with the error under the field; any other failure closes it with a toast.
function fail(err) {
  handleApiError(err);
  if (askForResult(err)) return;
  // only a field on screen holds the error (Log call and Mark done show Outcome alone)
  const calls = asksResult.value ? ["result", "next_attempt_at", "contact_ref"] : [];
  const shown = outcomeOnly.value ? calls : ["title", "due_at", "owner_id", "subject_ref", ...calls];
  const onField = shown.some((name) => getFieldError(name));
  if (onField) return;
  notifyApiError(notify, err, t("leads.task.error"));
  emit("update:open", false);
}

// A todo whose version hides call results (a develop build reports 0.1.0) answers 400 on `result`: the dialog turns
// into the result form in place, everything typed kept, and asks for the result.
function askForResult(err) {
  const message = err?.message || err?.response?.data?.message || "";
  if (!phoneTask.value || asksResult.value || !(getFieldError("result") || /\bresult\b/i.test(message))) return false;
  learnCallResults();
  localErrors.result = t("leads.call_result.required");
  return true;
}

async function cancelTask() {
  cancelling.value = false;
  saving.value = true;
  try {
    const { data } = await POST_TaskCancel(props.task.id, form.reason);
    notify.spawnNotification({ msg: t("leads.task.cancelled_toast"), type: "positive" });
    finish(data);
  } catch (err) {
    fail(err);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.task-dialog__wide {
  grid-column: 1 / -1;
}
.task-dialog__count {
  margin-top: var(--space-1);
  font-size: var(--fs-200);
}
</style>
