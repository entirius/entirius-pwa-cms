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
    <section v-if="selected" class="flex-column gap-2" :data-stage="selected.stage.key" data-testid="pipeline-stage-deals">
      <DealStageBody :column="selected" :owner="owner" :addable="addable && selected === columns[0]" @add="$emit('add', $event)">
        <DealCard v-for="deal in selected.deals" :key="deal.id" :deal="deal" :stages="stages" @move="(row, key) => $emit('move', row, key)" />
      </DealStageBody>
    </section>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import DealCard from "./DealCard.vue";
import DealStageBody from "./DealStageBody.vue";

// `columns` = the board's (GET deals/board/). The first time it shows the first stage with deals (else the first one),
// then that stage stays picked across reloads — a card moved away never makes the screen jump to another stage. A
// picked stage that is gone falls back the same way.
const props = defineProps({
  columns: { type: Array, required: true },
  stages: { type: Array, default: () => [] },
  owner: { type: String, default: "me" },
  // the board holds no deal and the person may open one: "+ Add deal" in the first stage
  addable: { type: Boolean, default: false },
});
defineEmits(["move", "add"]);
const picked = ref(null);
const firstShown = () => props.columns.find((column) => column.deals.length) || props.columns[0];
const selected = computed(() => props.columns.find((column) => column.stage.key === picked.value) || firstShown());
watch(selected, (column) => column && (picked.value = column.stage.key), { immediate: true });
</script>
