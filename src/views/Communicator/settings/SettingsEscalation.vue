<template>
  <!-- F4: the person reviewers escalate a doubtful draft to unless they name another (a backend with escalation) -->
  <BasicCard
    v-if="available"
    :title="$t('communicator.escalation.title')"
    data-testid="settings-escalation"
  >
    <div class="flex-column gap-4">
      <FormField
        class="escalation__target"
        :label="$t('communicator.escalation.target')"
        :hint="$t('communicator.escalation.hint')"
      >
        <BasicSelect
          v-model="targetId"
          :options="options"
          :placeholder="$t('communicator.escalation.none')"
          searchable
          clearable
          data-testid="escalation-target"
        />
      </FormField>
      <p
        v-if="error"
        class="t-negative m-0"
        role="alert"
        data-testid="escalation-error"
      >
        {{ error }}
      </p>
    </div>
  </BasicCard>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { t } from "@/i18n";
import {
  GET_Channel,
  GET_EscalationTargets,
  PATCH_Channel,
} from "@/api/communicator/api";
import { extractApiMessage } from "@/composables/useFormErrors";
import { targetOptions } from "@/utils/leadsEscalation";

// The channel's default escalation target (`escalation_target_id` of `channel/`; null = none, so an Escalate must
// name a person). The page's one Save (N27) runs `save` when `dirty`; it answers whether the card saved.
const available = ref(false);
const options = ref([]);
const targetId = ref(null);
const stored = ref(null);
const error = ref("");
const dirty = computed(
  () => available.value && targetId.value !== stored.value
);

function apply(data) {
  stored.value = data.escalation_target_id ?? null;
  targetId.value = stored.value;
}

// The current target stays a choice even when the list no longer offers it (a person who lost review rights).
function withCurrent(people, data) {
  const id = data.escalation_target_id;
  const known = id === null || people.some((user) => user.id === id);
  return known
    ? people
    : [{ id, name: data.escalation_target || String(id) }, ...people];
}

async function save() {
  error.value = "";
  try {
    apply((await PATCH_Channel({ escalation_target_id: targetId.value })).data);
    return true;
  } catch (err) {
    error.value = extractApiMessage(err, t("leads.review.error"));
    return false;
  }
}

defineExpose({ dirty, save });

onMounted(async () => {
  const data = await GET_Channel().then(
    ({ data: channel }) => channel,
    () => ({})
  ); // the Channel card says why
  if (!("escalation_target_id" in data)) return;
  apply(data);
  available.value = true;
  const people = await GET_EscalationTargets().then(
    ({ data: list }) => list.results || [],
    () => []
  );
  options.value = targetOptions(withCurrent(people, data));
});
</script>

<style scoped>
.escalation__target {
  max-width: 24rem;
}
</style>
