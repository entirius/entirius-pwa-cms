<template>
  <!-- an escalated draft says so before anything else: who handed it to whom, when, and why -->
  <div
    class="escalation flex-column gap-2"
    role="note"
    data-testid="escalation-note"
  >
    <p class="escalation__line fw-600 m-0" data-testid="escalation-line">
      {{ escalationLine(escalation) }}
    </p>
    <p
      v-if="escalation.note"
      class="escalation__text m-0"
      data-testid="escalation-text"
    >
      {{ escalation.note }}
    </p>
  </div>
</template>

<script setup>
import { escalationLine } from "@/utils/leadsEscalation";

// The open escalation of a draft (sales funnel F4), in Review and in the Approvals drawer.
defineProps({ escalation: { type: Object, required: true } });
</script>

<style scoped>
.escalation {
  padding: var(--space-5) var(--space-8);
  border-radius: var(--radius-lg);
  background: var(--warning-subtle);
  color: var(--text-body);
}
.escalation__line,
.escalation__text {
  overflow-wrap: anywhere;
}
.escalation__text {
  white-space: pre-wrap;
}
</style>
