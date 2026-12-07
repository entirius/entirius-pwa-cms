<template>
  <!-- Lejek without deal stages (empty state A): the pipeline it could be, dashed and muted; the header offers to create it -->
  <div class="flex-column gap-4" data-testid="pipeline-sketch">
    <p class="t-muted m-0" data-testid="pipeline-sketch-caption">{{ canCreate ? $t("leads.pipeline.sketch_caption") : $t("leads.pipeline.sketch_admin") }}</p>
    <ol class="sketch">
      <li v-for="stage in SKETCH_STAGES" :key="stage.key" class="sketch__column" :class="`sketch__column--${stage.kind}`" :data-stage="stage.key">
        <strong>{{ sketchLabel(stage.key) }}</strong>
        <span v-if="stage.kind === 'open'" class="sketch__slot" />
      </li>
    </ol>
  </div>
</template>

<script setup>
import { SKETCH_STAGES, sketchLabel } from "./deals";

defineProps({
  // the person may set the stages up (write on Leads settings): else the caption names the administrator
  canCreate: { type: Boolean, default: false },
});
</script>

<style lang="scss" scoped>
@import "@/assets/scss/utils/media-query";

// The board's grid (DealsBoard.vue) with the columns drawn as outlines.
.sketch {
  display: grid;
  margin: 0;
  padding: 0;
  grid-auto-flow: column;
  grid-auto-columns: minmax(7rem, 1fr);
  gap: var(--space-3);
  list-style: none;
}

.sketch__column {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-height: var(--space-30);
  padding: var(--space-3);
  border: 1px dashed var(--border-default);
  border-radius: var(--radius-lg);
  color: var(--text-muted);
}

.sketch__column--won {
  color: var(--positive);
}

.sketch__column--lost {
  color: var(--negative);
}

.sketch__slot {
  height: var(--space-12);
  border: 1px dashed var(--border-subtle);
  border-radius: var(--radius-base);
}

// A phone: the stages as the chips Lejek shows there, one row that scrolls sideways.
@include max-shell {
  .sketch {
    grid-auto-columns: max-content;
    overflow-x: auto;
  }

  .sketch__column {
    min-height: 0;
    padding: var(--space-1) var(--space-3);
    border-radius: var(--radius-full);
    font-size: var(--fs-200);
  }

  .sketch__slot {
    display: none;
  }
}
</style>
