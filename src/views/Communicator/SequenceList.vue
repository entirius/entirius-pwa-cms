<template>
  <PageLayout data-testid="communicator-sequences">
    <template #header>
      <PageHeader
        :title="$t('nav.communicator_sequences')"
        :description="outbound ? $t('leads.sequences.description') : ''"
        :crumbs="[]"
      >
        <template #tabs>
          <RouteTabs :tabs="OUTREACH_SEQUENCES_TABS" />
        </template>
      </PageHeader>
    </template>
    <div class="flex-column gap-8" v-bind="tabPanel">
      <BasicCard
        v-for="sequence in sequences"
        :key="sequence.id"
        :title="sequence.key"
        gap
        :class="{ 'sequence--inactive': outbound && !sequence.is_active }"
        data-testid="sequence"
      >
        <template v-if="!sequence.is_active || sequence.autostart" #actions>
          <StatusBadge v-if="!sequence.is_active" tone="neutral" size="sm" :dot="false" :label="$t('communicator.sequences.inactive')" />
          <StatusBadge
            v-if="outbound && sequence.autostart"
            tone="accent"
            size="sm"
            :label="$t('leads.sequences.autostart')"
            data-testid="sequence-autostart-badge"
          />
        </template>
        <!-- communicator >= 0.5.0: both switches save on change; a second autostart is refused (409) and flips back -->
        <div v-if="outbound" class="flex ai-ct flex-wrap gap-8">
          <BasicSwitch
            :model-value="sequence.is_active"
            :label="activeLabel(sequence.is_active)"
            data-testid="sequence-active"
            @update:model-value="toggle(sequence, { is_active: $event })"
          />
          <BasicSwitch
            :model-value="sequence.autostart"
            :label="$t('leads.sequences.autostart')"
            :disabled="!sequence.is_active"
            data-testid="sequence-autostart"
            @update:model-value="toggle(sequence, { autostart: $event })"
          />
        </div>
        <p v-if="switchErrors[sequence.id]" class="t-negative m-0" role="alert" data-testid="sequence-autostart-error">
          {{ switchErrors[sequence.id] }}
        </p>
        <DataTable :columns="stepColumns" :rows="sequence.steps" row-key="id" />
      </BasicCard>
      <BasicCard v-if="!readonly" :title="$t('communicator.sequences.add')" data-testid="sequence-add">
        <form class="flex-column gap-4" @submit.prevent="addSequence">
          <FormField class="sequence__key" :label="$t('communicator.template.key')" :error="keyError" required>
            <BasicInput v-model="draft.key" :maxlength="64" data-testid="sequence-key" />
          </FormField>
          <BasicSwitch v-if="outbound" v-model="draft.autostart" :label="$t('leads.sequences.autostart')" data-testid="sequence-new-autostart" />
          <div v-for="(step, i) in draft.steps" :key="i" class="flex ai-fe flex-wrap gap-5" data-testid="sequence-step">
            <span class="sequence__number">#{{ i + 1 }}</span>
            <FormField :label="$t('communicator.sequences.days')" required>
              <NumberInput v-model.number="step.days_after_previous" :min="0" :max="365" />
            </FormField>
            <FormField :label="$t('communicator.template.key')" required>
              <BasicInput v-model="step.template_key" :maxlength="128" />
            </FormField>
          </div>
          <p v-if="errors.add" class="t-negative m-0" role="alert" data-testid="sequence-error">{{ errors.add }}</p>
          <div class="flex jc-fe flex-wrap gap-3">
            <BasicButton mutates @click="draft.steps.push(emptyStep())">{{ $t("communicator.sequences.add_step") }}</BasicButton>
            <BasicButton variant="primary" type="submit" mutates data-testid="sequence-save">{{ $t("communicator.sequences.save") }}</BasicButton>
          </div>
        </form>
      </BasicCard>
    </div>
  </PageLayout>
</template>

<script setup>
import { activeLabel } from "@/utils/leadsLabels";
import { computed, onMounted, reactive, ref } from "vue";
import { t } from "@/i18n";
import { GET_Sequences, PATCH_Sequence, POST_Sequence } from "@/api/communicator/api";
import RouteTabs from "@/components/Navigation/RouteTabs.vue";
import { OUTREACH_SEQUENCES_TABS, routeTabPanel } from "@/components/Navigation/nav-routes";
import { extractApiMessage } from "@/composables/useFormErrors";
import { usePageReadonly } from "@/composables/useReadonly";
import { useMuninStore } from "@/stores/munin";
import { outboundOn } from "@/utils/leadsOutbound";

// Sequences: steps (create only — the API has no step edit) and the switches; the follow-up texts are the Texts tab.
const KEY_PATTERN = /^[-a-zA-Z0-9_]+$/;
const stepColumns = [
  { key: "number", label: "#", numeric: true },
  { key: "days_after_previous", label: t("communicator.sequences.days"), numeric: true },
  { key: "template_key", label: t("communicator.sequences.step_template"), width: "1fr" },
];
const tabPanel = routeTabPanel(OUTREACH_SEQUENCES_TABS, "CommunicatorSequences");
const readonly = usePageReadonly();
const sequences = ref([]);
const errors = reactive({}); // `add` → the new sequence's error
// On the key field itself, live after the first refused create (as SettingsPolicy): it clears while the key is fixed.
const keyChecked = ref(false);
const keyError = computed(() => (keyChecked.value && !KEY_PATTERN.test(draft.key) ? t("leads.stages.key_invalid") : ""));
const emptyStep = () => ({ days_after_previous: 3, template_key: "" });
const draft = reactive({ key: "", autostart: false, steps: [emptyStep()] });
const outbound = computed(() => outboundOn(useMuninStore(), "communicator"));
const switchErrors = reactive({}); // sequence id → why its switch was refused

async function load() {
  sequences.value = (await GET_Sequences()).data.results;
}

async function attempt(key, call) {
  errors[key] = "";
  try {
    await call();
    await load();
    return true;
  } catch (err) {
    errors[key] = extractApiMessage(err, t("leads.review.error"));
    return false;
  }
}

// A switch saves on change. The one autostart sequence of the channel is named in the refusal of a second one.
async function toggle(sequence, body) {
  switchErrors[sequence.id] = "";
  try {
    await PATCH_Sequence(sequence.id, body);
  } catch (err) {
    const holder = sequences.value.find((other) => other.autostart && other.id !== sequence.id);
    const taken = (err?.httpStatus ?? err?.response?.status) === 409;
    switchErrors[sequence.id] = taken && holder && body.autostart
      ? t("leads.sequences.autostart_taken", { name: holder.key })
      : extractApiMessage(err, t("leads.review.error"));
  }
  await load();
}

async function addSequence() {
  keyChecked.value = true;
  if (keyError.value) {
    errors.add = ""; // the field error stands alone, no older API error next to it
    return;
  }
  const steps = draft.steps.map((step, i) => ({ ...step, number: i + 1 }));
  const body = outbound.value ? { key: draft.key, autostart: draft.autostart, steps } : { key: draft.key, steps };
  if (!(await attempt("add", () => POST_Sequence(body)))) return;
  Object.assign(draft, { key: "", autostart: false, steps: [emptyStep()] });
  keyChecked.value = false;
}

onMounted(load);
</script>

<style scoped>
.sequence--inactive {
  opacity: 0.6;
}
.sequence__key {
  max-width: 24rem;
}
.sequence__number {
  line-height: var(--elem-height);
}
</style>
