<template>
  <!-- F16: whom the task is about and their number (copy, never dial); a done call says how it went -->
  <span v-if="task.result || task.contact_name || task.contact_phone" class="flex ai-ct flex-wrap gap-3 fs-200 t-secondary" data-testid="task-contact-line">
    <StatusBadge v-if="task.result" size="sm" :tone="callResultTone(task.result)" :label="callResultLabel(task.result)" data-testid="task-result" />
    <span v-if="task.contact_name" data-testid="task-contact">{{ task.contact_name }}</span>
    <PhoneNumber v-if="task.contact_phone" :number="task.contact_phone" />
  </span>
</template>

<script setup>
import { callResultLabel, callResultTone } from "@/utils/callResults";
import PhoneNumber from "./PhoneNumber.vue";

// A task row's second line on the task list and the company's Tasks tab (todo >= 0.2.0 fills `contact_name`,
// `contact_phone` and `result`; an older todo leaves the line out).
defineProps({ task: { type: Object, required: true } });
</script>
