<template>
  <!-- Lejek without deal stages (empty state A): the pipeline it could be, dashed and muted; the header offers to create it -->
  <div class="flex-column gap-4" data-testid="pipeline-sketch">
    <p class="t-muted m-0" data-testid="pipeline-sketch-caption">{{ canCreate ? $t("leads.pipeline.sketch_caption") : $t("leads.pipeline.sketch_admin") }}</p>
    <ol v-if="isDesktop" class="board-grid">
      <li v-for="stage in SKETCH_STAGES" :key="stage.key" class="sketch__column" :class="`sketch--${stage.kind}`" :data-stage="stage.key">
        <strong>{{ sketchLabel(stage.key) }}</strong>
        <span v-if="stage.kind === 'open'" class="sketch__slot" />
      </li>
    </ol>
    <!-- a phone: the stage chips Lejek shows there, not yet pickable -->
    <div v-else class="filter-chip-row" role="group" :aria-label="$t('leads.pipeline.stages')">
      <FilterChip
        v-for="stage in SKETCH_STAGES"
        :key="stage.key"
        class="sketch__chip"
        :class="`sketch--${stage.kind}`"
        :label="sketchLabel(stage.key)"
        disabled
        :data-stage="stage.key"
      />
    </div>
  </div>
</template>

<script setup>
import { useIsDesktop } from "@/composables/useIsDesktop";
import { SKETCH_STAGES, sketchLabel } from "./deals";

defineProps({
  // the person may set the stages up (write on Leads settings): else the caption names the administrator
  canCreate: { type: Boolean, default: false },
});
// The board's breakpoint (DealsBoard): columns from 1024 px, the stage chips below.
const isDesktop = useIsDesktop();
</script>

<style lang="scss" scoped>
@import "./board";

// The board's columns drawn as outlines.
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

.sketch__slot {
  height: var(--space-12);
  border: 1px dashed var(--border-subtle);
  border-radius: var(--radius-base);
}

.sketch__chip {
  border-style: dashed;
  color: var(--text-muted);
  cursor: default;
}

.sketch--won {
  color: var(--positive);
}

.sketch--lost {
  color: var(--negative);
}
</style>
