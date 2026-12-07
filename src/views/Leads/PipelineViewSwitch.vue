<template>
  <ReadonlyOff>
    <SegmentedControl class="pipeline-view-switch" :options="options" :model-value="value" :aria-label="$t('leads.pipeline.view')" data-testid="pipeline-view-switch" @update:model-value="open" />
  </ReadonlyOff>
</template>

<script setup>
import { computed } from "vue";
import { useRouter } from "vue-router";
import { t } from "@/i18n";
import { ReadonlyOff } from "@/composables/useReadonly";

// Lejek's Board · List switch (DealsBoard and Deals): the other view opens with the same owner chip.
const ROUTES = { board: "LeadsDealsBoard", list: "LeadsDeals" };
const props = defineProps({
  value: { type: String, required: true }, // board | list
  owner: { type: String, default: undefined },
});
const router = useRouter();
const options = computed(() => [
  { value: "board", label: t("leads.pipeline.view_board") },
  { value: "list", label: t("leads.pipeline.view_list") },
]);

function open(value) {
  if (value === props.value) return;
  router.push({ name: ROUTES[value], query: { owner: props.owner } });
}
</script>

<style lang="scss" scoped>
@import "@/assets/scss/utils/media-query";

// A phone: 40 px options. The control scrolls inside itself and would clip a touch-target `::after`, so it grows.
@include max-tablet {
  .pipeline-view-switch {
    --seg-height: var(--space-10);
    --seg-pad: 0; // the options fill the control: a tap on its padding would hit nothing
  }
}
</style>
