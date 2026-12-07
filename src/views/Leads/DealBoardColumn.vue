<template>
  <section class="column" :class="`column--${column.stage.kind}`" :data-stage="column.stage.key" data-testid="deals-column">
    <header class="flex-column gap-1">
      <span class="flex ai-ct flex-wrap gap-2">
        <strong>{{ column.stage.label }}</strong>
        <CountBadge :count="column.count" data-testid="deals-column-count" />
      </span>
      <span class="column__totals flex-column" data-testid="deals-column-totals">
        <span v-for="line in totals" :key="line">{{ line }}</span>
      </span>
    </header>
    <!-- the whole body below the header takes a drop, also an empty one; the empty text sits over it, never in the list -->
    <div class="column__body">
      <draggable
        :list="column.deals"
        :disabled="readonly"
        :force-fallback="true"
        fallback-class="drag-ghost"
        ghost-class="deal-slot"
        group="deals"
        item-key="id"
        class="column__cards"
        @change="onChange"
      >
        <template #item="{ element }">
          <DealCard :deal="element" :stages="stages" @move="(deal, key) => $emit('move', deal, key, false)" />
        </template>
      </draggable>
      <div v-if="!column.deals.length" class="column__empty">
        <BasicButton v-if="addable" class="column__add" size="sm" variant="ghost" mutates data-testid="pipeline-add-deal" @click="$emit('add', column.stage)">
          {{ $t("leads.pipeline.add_deal") }}
        </BasicButton>
        <p v-else class="t-muted fs-200 m-0" data-testid="deals-column-empty">{{ $t("leads.deals.column_empty") }}</p>
      </div>
    </div>
    <router-link
      v-if="column.count > column.deals.length"
      class="t-accent fs-200"
      :to="{ name: 'LeadsDeals', query: { stage: column.stage.key, kind: 'all', owner } }"
      data-testid="deals-column-all"
    >
      {{ $t("leads.deals.show_all", { count: column.count }) }}
    </router-link>
  </section>
</template>

<script setup>
import { computed } from "vue";
import draggable from "vuedraggable";
import { useReadonly } from "@/composables/useReadonly";
import DealCard from "./DealCard.vue";
import { totalLines } from "./deals";

// One deal stage of the board (one shape with BoardColumn.vue, board.scss): label, count, totals per currency (the
// outcome's colour in a won or lost stage), the first 25 deals; an empty one shows a dashed slot.
const props = defineProps({
  column: { type: Object, required: true },
  stages: { type: Array, default: () => [] },
  owner: { type: String, default: "me" },
  // the board holds no deal: the first column offers "+ Add deal" in its empty slot (Lejek, empty state B)
  addable: { type: Boolean, default: false },
});
const emit = defineEmits(["move", "add"]);
// The board page's read-only mode: a viewer drags no card (the card's stage select follows it on its own).
const readonly = useReadonly();
// An open stage without a deal still reads its sum: 0 (a won or lost stage stays blank).
const totals = computed(() => {
  const lines = totalLines(props.column.totals);
  return lines.length || props.column.stage.kind !== "open" ? lines : ["0"];
});

// vuedraggable already put the card into this column's list; the board confirms or snaps it back.
function onChange(event) {
  if (event.added) emit("move", event.added.element, props.column.stage.key, true);
}
</script>

<style lang="scss" scoped>
@import "./board";

// The column's sum is the board's headline number: body size, bold, coloured as the cards' values below it.
.column__totals {
  color: var(--text-strong);
  font-size: var(--fs-300);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.column--won .column__totals {
  color: var(--positive);
}
.column--lost .column__totals {
  color: var(--negative);
}
.column__body {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 80px;
}
/* The card's place in the column under the pointer while dragging: a faint dashed slot, not a second card. */
.column__cards :deep(.deal-slot) {
  border-style: dashed;
  opacity: 0.4;
}
// The empty column's slot: a dashed card place with a muted line, or "+ Add deal" in the first one of an empty board.
.column__empty {
  position: absolute;
  inset: 0 0 auto;
  display: flex;
  justify-content: center;
  padding: var(--space-3);
  border: 1px dashed var(--border-subtle);
  border-radius: var(--radius-base);
  text-align: center;
  pointer-events: none;
}
.column__add {
  pointer-events: auto;
}
/* A card hovering over the empty column sits in the list already: the text steps aside. */
.column__cards:has(> *) + .column__empty {
  display: none;
}
</style>
