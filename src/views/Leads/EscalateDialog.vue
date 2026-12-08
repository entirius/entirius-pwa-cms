<template>
  <BasicModal
    :open="open"
    :title="$t('leads.escalation.title')"
    size="sm"
    :persistent="saving"
    :actions="actions"
    data-testid="escalate-dialog"
    @update:open="close"
  >
    <div class="flex-column gap-5">
      <p class="m-0 t-secondary">{{ $t("leads.escalation.intro") }}</p>
      <FormField
        :label="$t('leads.escalation.to')"
        required
        :error="errorOf('to_user_id')"
      >
        <BasicSelect
          v-model="targetId"
          :options="options"
          :placeholder="$t('leads.escalation.pick')"
          searchable
          data-testid="escalate-target"
        />
      </FormField>
      <FormField
        :label="$t('leads.escalation.note')"
        required
        :hint="$t('leads.escalation.note_hint')"
        :error="errorOf('note')"
      >
        <BasicTextarea
          v-model="note"
          :rows="4"
          :maxlength="2000"
          data-testid="escalate-note"
        />
      </FormField>
      <p
        v-if="error"
        class="t-negative m-0"
        role="alert"
        data-testid="escalate-error"
      >
        {{ error }}
      </p>
    </div>
  </BasicModal>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { t } from "@/i18n";
import { isConflict } from "@/api/createClient";
import {
  GET_EscalationTargets,
  POST_ReviewEscalate,
} from "@/api/communicator/api";
import { extractApiMessage, useFormErrors } from "@/composables/useFormErrors";
import { useAccessStore } from "@/stores/access";
import { giveText } from "@/utils/leadsForm";
import { targetOptions } from "@/utils/leadsEscalation";

// Escalate (sales funnel F4): the person who takes a doubtful draft (the channel's default preselected; the reviewer
// is never offered) and a required note. `escalated` hands up the draft's answer (it now carries `escalation`);
// `conflict` a 409 (the draft no longer waits: the page moves on as after any handled draft).
const props = defineProps({
  open: { type: Boolean, default: false },
  messageId: { type: Number, default: null },
  channel: { type: String, default: "" }, // another channel than the active one (an Approvals row)
});
const emit = defineEmits(["update:open", "escalated", "conflict"]);

const access = useAccessStore();
const { handleApiError, getFieldError, clearErrors } = useFormErrors();
const options = ref([]);
const targetId = ref(null);
const note = ref("");
const saving = ref(false);
const error = ref("");
const missing = ref({});

const errorOf = (name) => missing.value[name] || getFieldError(name)?.msg || "";
const actions = computed(() => [
  {
    key: "cancel",
    label: t("common.cancel"),
    role: "secondary",
    disabled: saving.value,
    testid: "escalate-cancel",
    onClick: () => close(false),
  },
  {
    key: "submit",
    label: t("leads.escalation.submit"),
    role: "primary",
    loading: saving.value,
    mutates: true,
    testid: "escalate-submit",
    onClick: submit,
  },
]);

function close(value) {
  if (!value && !saving.value) emit("update:open", false);
}

async function loadTargets() {
  const me = access.me?.user?.id;
  try {
    const { data } = await GET_EscalationTargets(
      "",
      props.channel || undefined
    );
    const people = (data.results || []).filter((user) => user.id !== me);
    options.value = targetOptions(people);
    if (people.some((user) => user.id === data.default_id))
      targetId.value = data.default_id;
  } catch (err) {
    options.value = [];
    error.value = extractApiMessage(err, t("leads.escalation.targets_error"));
  }
}

function reset() {
  missing.value = {};
  targetId.value = null;
  note.value = "";
  error.value = "";
  clearErrors();
}

function check() {
  missing.value = {
    ...(targetId.value === null && {
      to_user_id: t("leads.escalation.pick_required"),
    }),
    ...(!note.value.trim() && { note: giveText("note") }),
  };
  return !Object.keys(missing.value).length;
}

async function submit() {
  error.value = "";
  clearErrors();
  if (!check() || saving.value) return;
  saving.value = true;
  try {
    const { data } = await POST_ReviewEscalate(
      props.messageId,
      { to_user_id: targetId.value, note: note.value.trim() },
      props.channel || undefined
    );
    emit("update:open", false);
    emit("escalated", data);
  } catch (err) {
    if (isConflict(err)) {
      emit("update:open", false);
      emit("conflict", err);
      return;
    }
    handleApiError(err);
    if (!getFieldError("to_user_id") && !getFieldError("note"))
      error.value = extractApiMessage(err, t("leads.review.error"));
  } finally {
    saving.value = false;
  }
}

// the clean form each time it opens; the error of a typed field goes as soon as it is fixed
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    reset();
    loadTargets();
  },
  { immediate: true }
);
watch([targetId, note], () => (missing.value = {}));
</script>
