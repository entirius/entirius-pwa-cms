<template>
  <!-- Lejek on a phone: the stages as chips with their counts, the picked stage's cards under them; a card changes its
       stage through its own menu (no drag below 1024 px) -->
  <div class="flex-column gap-4">
    <div class="filter-chip-row" role="group" :aria-label="$t('leads.pipeline.stages')">
      <FilterChip
        v-for="column in columns"
        :key="column.stage.key"
        :label="column.stage.label"
        :count="column.count"
        :active="column === selected"
        :aria-pressed="String(column === selected)"
        :data-stage="column.stage.key"
        data-testid="pipeline-stage-chip"
        @click="picked = column.stage.key"
      />
    </div>
    <BasicButton v-if="addable" mutates data-testid="pipeline-add-deal" @click="$emit('add', columns[0].stage)">{{ $t("leads.pipeline.add_deal") }}</BasicButton>
    <section v-if="selected" class="flex-column gap-2" :data-stage="selected.stage.key" data-testid="pipeline-stage-deals">
      <DealCard v-for="deal in selected.deals" :key="deal.id" :deal="deal" :stages="stages" @move="(row, key) => $emit('move', row, key)" />
      <p v-if="!selected.deals.length && !addable" class="t-muted fs-200 m-0" data-testid="deals-column-empty">{{ $t("leads.deals.column_empty") }}</p>
      <router-link
        v-if="selected.count > selected.deals.length"
        class="t-accent fs-200"
        :to="{ name: 'LeadsDeals', query: { stage: selected.stage.key, kind: 'all', owner } }"
        data-testid="deals-column-all"
      >
        {{ $t("leads.deals.show_all", { count: selected.count }) }}
      </router-link>
    </section>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import DealCard from "./DealCard.vue";

// `columns` = the board's (GET deals/board/); the picked stage survives a reload by its key, else the first stage
// with deals, else the first one.
const props = defineProps({
  columns: { type: Array, required: true },
  stages: { type: Array, default: () => [] },
  owner: { type: String, default: "me" },
  // the board holds no deal and the person may open one: "+ Add deal" under the chips
  addable: { type: Boolean, default: false },
});
defineEmits(["move", "add"]);
const picked = ref(null);
const selected = computed(
  () => props.columns.find((column) => column.stage.key === picked.value) || props.columns.find((column) => column.deals.length) || props.columns[0]
);
</script>
