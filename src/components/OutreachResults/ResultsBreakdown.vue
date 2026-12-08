<template>
  <span v-if="!items.length" class="t-muted">—</span>
  <ul v-else class="results-breakdown flex flex-wrap gap-1 m-0 p-0" :aria-label="label">
    <li v-for="item in shown" :key="item.key" data-testid="results-breakdown-item" :data-key="item.key">
      <StatusBadge size="sm" :dot="false" :tone="item.tone || 'neutral'" :label="`${item.label} ${item.count}`" />
    </li>
    <li v-if="hidden.length" class="results-breakdown__more t-muted fs-200" :title="hiddenText" data-testid="results-breakdown-more">
      {{ $t("outreach.results.more", { n: hidden.length }) }}
    </li>
  </ul>
</template>

<script setup>
import { computed } from "vue";

// Sales funnel F5: reply classes or reject reasons of one results row as small pills ("Interested 2"), the first `max`
// shown and the rest as "+N more" with their text in its title.
const props = defineProps({
  items: { type: Array, required: true }, // [{ key, label, count, tone? }]
  label: { type: String, default: "" },
  max: { type: Number, default: 3 },
});

const shown = computed(() => props.items.slice(0, props.max));
const hidden = computed(() => props.items.slice(props.max));
const hiddenText = computed(() => hidden.value.map((item) => `${item.label}: ${item.count}`).join("\n"));
</script>

<style scoped>
.results-breakdown {
  min-width: 0;
  list-style: none;
}

.results-breakdown li {
  min-width: 0;
  max-width: 100%;
}

.results-breakdown__more {
  align-self: center;
}
</style>
