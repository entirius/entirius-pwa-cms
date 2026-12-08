<template>
  <p v-if="draw" class="m-0" data-testid="timeline-ab">
    <StatusBadge size="sm" tone="accent" :dot="false" :label="$t('leads.rules.arms.badge', { template: draw.template_key, rule: draw.rule_id })" />
  </p>
</template>

<script setup>
import { toRef } from "vue";
import { useAbDraw } from "@/utils/leadsAb";

// Sales funnel F6: "A/B: <template> (rule #<id>)" on a mail a rule drafted under an A/B test; nothing otherwise.
const props = defineProps({ messageId: { type: [Number, String], default: null } });
const draw = useAbDraw(toRef(props, "messageId"));
</script>
