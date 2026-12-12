<template>
  <FormField class="results-period" :label="$t('outreach.results.period')" :hint="$t('outreach.results.period_hint')" hint-level="important">
    <BasicDatePicker
      :model-value="modelValue"
      :config="{ mode: 'range', locale: { rangeSeparator: RANGE_SEPARATOR } }"
      data-testid="results-period"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </FormField>
</template>

<script setup>
import { RANGE_SEPARATOR } from "@/utils/leadsTime";

// Sales funnel F5: the period of a results view; the hint says which day each number is counted on.
defineProps({ modelValue: { type: String, default: "" } });
defineEmits(["update:modelValue"]);
</script>

<style scoped>
.results-period {
  width: 18rem;
  max-width: 100%;
}
</style>
