<template>
  <ReadonlyOff>
    <SegmentedControl :options="options" :model-value="value" :aria-label="$t('leads.pipeline.view')" data-testid="pipeline-view-switch" @update:model-value="open" />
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
