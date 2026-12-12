<template>
  <!-- F4: the person a draft was escalated to finds it here (it is in nobody's queue but theirs) -->
  <p
    v-if="count"
    class="escalated-to-me flex ai-ct flex-wrap gap-3 m-0"
    role="status"
    data-testid="escalated-to-me"
  >
    <span class="fw-600">{{
      $t(`leads.escalation.to_me_${pluralKey(count)}`, { count })
    }}</span>
    <router-link
      class="t-accent"
      :to="reviewRoute"
      data-testid="escalated-to-me-open"
      >{{ $t("leads.escalation.to_me_open") }}</router-link
    >
  </p>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { GET_ReviewList } from "@/api/communicator/api";
import { AREAS } from "@/configs/areas";
import { useAccessStore } from "@/stores/access";
import { useLeadsReviewStore } from "@/stores/leadsReview";
import { escalationOn } from "@/utils/leadsEscalation";
import { pluralKey } from "@/utils/plural";

// "2 drafts escalated to you · Review them" above the Inbox and Approvals: opens the oldest one in Review, which walks
// the rest (`?escalated=me`). Nothing shows on a backend without escalation, or when nothing waits for this person; a
// role without drafts review asks nothing (a 403 would raise the global "access denied" toast).
const props = defineProps({ from: { type: String, default: "" } }); // `approvals`: the Review keeps Approvals as its way back
const access = useAccessStore();
const reviewQueue = useLeadsReviewStore();
const count = ref(0);
const firstId = ref(null);

const reviewRoute = computed(() => ({
  name: "LeadsReview",
  params: { id: firstId.value },
  query: { escalated: "me", ...(props.from && { from: props.from }) },
}));

async function load() {
  if (!access.can(AREAS.COMMUNICATOR_REVIEW) || !(await escalationOn())) return;
  try {
    const { data } = await GET_ReviewList({
      status: "review_required",
      escalated: "me",
      page_size: 1,
    });
    count.value = data.count ?? (data.results || []).length;
    firstId.value = data.results?.[0]?.id ?? null;
    if (!firstId.value) count.value = 0;
  } catch {
    count.value = 0;
  }
}

watch(() => reviewQueue.changes, load);
onMounted(load);
</script>

<style scoped>
.escalated-to-me {
  padding: var(--space-4) var(--space-6);
  border-radius: var(--radius-lg);
  background: var(--warning-subtle);
  color: var(--text-body);
}
</style>
