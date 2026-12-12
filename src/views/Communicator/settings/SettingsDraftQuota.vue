<template>
  <!-- F10: how many drafts a day, as a percentage of the sending cap (a backend whose channel carries the percent) -->
  <BasicCard v-if="available" :title="$t('communicator.draft_quota.title')" data-testid="settings-draft-quota">
    <div class="flex-column gap-4">
      <FormField
        class="draft-quota__percent"
        :label="$t('communicator.draft_quota.percent')"
        :hint="$t('communicator.draft_quota.hint')"
        hint-level="important"
        :error="error"
      >
        <NumberInput v-model="percent" :min="0" :max="500" data-testid="draft-quota-percent" />
      </FormField>
      <p v-if="todayText" class="t-muted m-0" data-testid="draft-quota-now">{{ todayText }}</p>
    </div>
  </BasicCard>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { t } from "@/i18n";
import { GET_Channel, GET_DraftQuota, PATCH_ChannelDraftQuota } from "@/api/communicator/api";
import { quotaText } from "@/components/DraftQuota/draftQuota";
import { extractApiMessage } from "@/composables/useFormErrors";

// Sales funnel F10: the channel's `draft_quota_percent` (0–500, default 125) and today's quota it gives. The page's
// one Save (N27) runs `save` when `dirty`; it answers whether the card saved.
const available = ref(false);
const percent = ref(125);
const stored = ref(125);
const today = ref(null);
const error = ref("");
const dirty = computed(() => available.value && Number(percent.value) !== stored.value);
const todayText = computed(() => quotaText(today.value));

async function loadToday() {
  today.value = (await GET_DraftQuota().catch(() => null))?.data || null;
}

async function save() {
  error.value = "";
  try {
    const { data } = await PATCH_ChannelDraftQuota(Number(percent.value));
    stored.value = percent.value = data.draft_quota_percent;
    await loadToday();
    return true;
  } catch (err) {
    error.value = extractApiMessage(err, t("leads.review.error"));
    return false;
  }
}

defineExpose({ dirty, save });

// A channel that does not answer, or answers without the percent (an older communicator), leaves the card out.
onMounted(async () => {
  const data = (await GET_Channel().catch(() => null))?.data || {};
  available.value = "draft_quota_percent" in data;
  if (!available.value) return;
  stored.value = percent.value = data.draft_quota_percent;
  await loadToday();
});
</script>

<style scoped>
.draft-quota__percent {
  width: 16rem;
  max-width: 100%;
}
</style>
