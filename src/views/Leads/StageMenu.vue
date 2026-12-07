<template>
  <BasicMenu v-if="!readonly" class="stage-menu" :items="items" :label="$t(labelKey)" placement="bottom-start" @select="$emit('move', $event.key)">
    <template #trigger>
      <BasicButton size="sm" :data-testid="`${testid}-stage`">{{ $t(labelKey) }}</BasicButton>
    </template>
  </BasicMenu>
</template>

<script setup>
import { computed } from "vue";
import { useReadonly } from "@/composables/useReadonly";

// A board card's "Change stage" (deals and companies boards): the keyboard alternative to dragging, a menu of the
// other stages — a select in a narrow column cut the stage name and repeated the column's own (N16). A read-only
// page shows none. `testid` names the card: the trigger is `${testid}-stage`, an item `${testid}-move-<stage key>`.
const props = defineProps({
  stages: { type: Array, default: () => [] }, // [{ key, label }]
  current: { type: String, required: true },
  testid: { type: String, required: true }, // the card's, e.g. `deal-card`
  labelKey: { type: String, default: "leads.board.move_to" }, // the company board says "Change status"
});
defineEmits(["move"]);
const readonly = useReadonly();
const items = computed(() =>
  props.stages
    .filter((stage) => stage.key !== props.current)
    .map((stage) => ({ key: stage.key, label: stage.label, testid: `${props.testid}-move-${stage.key}` }))
);
</script>

<style lang="scss" scoped>
@import "@/assets/scss/utils/touch-target";

// A phone: the small trigger takes a 40 px hit area (its span opens the menu; the button clips its own `::after`, so
// the area sits on the span, under the button), and the items are 40 px tall.
.stage-menu :deep(.basic-menu__trigger) {
  @include touch-target;

  // under the button: a tap on the button itself reaches the button
  &::after {
    z-index: -1;
  }
}

@include max-tablet {
  .stage-menu :deep(.basic-menu__item) {
    min-height: var(--space-10);
  }
}
</style>
