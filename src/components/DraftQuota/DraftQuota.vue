<template>
  <p v-if="text" class="draft-quota flex flex-wrap ai-ct gap-2 m-0 fs-250" data-testid="draft-quota">
    <StatusBadge size="sm" :tone="tone" :dot="false" :label="text" data-testid="draft-quota-today" />
    <router-link v-if="answer.waiting" class="t-accent" :to="WAITING_ROUTE" data-testid="draft-quota-waiting">{{ waitingText(answer.waiting) }}</router-link>
  </p>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { useAccessStore } from "@/stores/access";
import { useMuninStore } from "@/stores/munin";
import { loadDraftQuota, quotaText, waitingText } from "./draftQuota";

// Sales funnel F10: one line on a queue — today's drafts against the quota, and the companies whose draft waits for
// another day (a link to the company list filtered by them). Nothing on a backend without the quota, nor on a failure.
const WAITING_ROUTE = { name: "LeadsCompanies", query: { draft_waiting: "true", owner: "all" } };
const munin = useMuninStore();
const access = useAccessStore();
const answer = ref(null);

const text = computed(() => quotaText(answer.value?.quota));
const tone = computed(() => {
  const quota = answer.value?.quota;
  if (!quota?.open_day) return "neutral";
  return quota.remaining > 0 ? "info" : "warning";
});

onMounted(async () => {
  answer.value = await loadDraftQuota({ munin, access }).catch(() => null);
});
</script>
