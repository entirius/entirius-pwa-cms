<template>
  <!-- F18: Skip, Skip company and a bulk reject say why: a reason from the list, a note (needed for "Other") -->
  <BasicModal :open="open" :title="title" size="sm" :actions="actions" data-testid="reject-reason-dialog" @update:open="$emit('update:open', $event)">
    <div class="flex-column gap-4">
      <p v-if="message" class="m-0" data-testid="reject-reason-consequence">{{ message }}</p>
      <FormField :label="$t('leads.reject_reason.title')" required :error="errors.reason">
        <BasicRadioGroup v-model="form.reason" :options="options" name="reject-reason" data-testid="reject-reason" />
      </FormField>
      <FormField :label="$t('leads.reject_reason.note')" :required="needsNote" :error="errors.note">
        <BasicTextarea v-model="form.note" :rows="3" :maxlength="1000" data-testid="reject-reason-note" />
      </FormField>
    </div>
  </BasicModal>
</template>

<script setup>
import { computed, reactive, watch } from "vue";
import { t } from "@/i18n";
import { rejectReasonLabel } from "@/utils/rejectReasons";

// `reasons` = `GET review/reject-reasons/` results; confirm hands `{ reason, note }` up, the parent sends it.
const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
  message: { type: String, default: "" },
  confirmLabel: { type: String, required: true },
  reasons: { type: Array, default: () => [] },
});
const emit = defineEmits(["update:open", "confirm"]);
const form = reactive({ reason: null, note: "" });
const errors = reactive({ reason: "", note: "" });

const options = computed(() => props.reasons.map((reason) => ({ value: reason.code, label: rejectReasonLabel(reason.code, reason.label) })));
const needsNote = computed(() => Boolean(props.reasons.find((reason) => reason.code === form.reason)?.requires_note));
const actions = computed(() => [
  { key: "cancel", role: "secondary", label: t("common.cancel"), testid: "reject-reason-cancel", onClick: () => emit("update:open", false) },
  { key: "confirm", role: "danger", label: props.confirmLabel, testid: "reject-reason-confirm", onClick: confirm },
]);

watch(
  () => props.open,
  (open) => {
    if (open) Object.assign(form, { reason: null, note: "" });
  }
);
watch(() => [form.reason, form.note], () => Object.assign(errors, { reason: "", note: "" }));

function confirm() {
  errors.reason = form.reason ? "" : t("leads.reject_reason.required");
  errors.note = needsNote.value && !form.note.trim() ? t("leads.reject_reason.note_required") : "";
  if (errors.reason || errors.note) return;
  emit("confirm", { reason: form.reason, note: form.note.trim() });
  emit("update:open", false);
}
</script>
