<template>
  <!-- the body takes a drop over its whole height, an empty one too: the empty slot sits over it, never in the list -->
  <div class="stage-body">
    <slot />
    <div v-if="!column.deals.length" class="stage-body__empty">
      <BasicButton v-if="addable" class="stage-body__add" size="sm" variant="ghost" mutates data-testid="pipeline-add-deal" @click="$emit('add', column.stage)">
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
</template>

<script setup>
// The deals of one stage under its header, on the board (a column, its list draggable) and on a phone (the picked
// chip's cards): the cards (slot), the empty slot — "+ Add deal" in the first stage of an empty board, else a muted
// line — and "Show all" past the first 25, which opens the list on that stage.
defineProps({
  column: { type: Object, required: true }, // a GET deals/board/ column: { stage, count, deals }
  owner: { type: String, default: "me" },
  addable: { type: Boolean, default: false },
});
defineEmits(["add"]);
</script>

<style lang="scss" scoped>
.stage-body {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-2);
  min-height: var(--space-16);
}

// A dashed card place with a muted line or "+ Add deal"; a drop passes through it to the list below.
.stage-body__empty {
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

.stage-body__add {
  pointer-events: auto;
}

// A card hovering over the empty column sits in the list already: the slot steps aside.
.column__cards:has(> *) + .stage-body__empty {
  display: none;
}
</style>
