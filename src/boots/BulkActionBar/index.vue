<template>
  <div
    v-if="!readonly"
    class="bulk-bar bg-accent-subtle flex ai-ct flex-wrap gap-4 rg-3"
  >
    <span class="bulk-bar__count fs-300 fw-600 t-accent">
      {{ count }} {{ $t(selectedLabelKey) }}
    </span>
    <!-- the whole page is ticked and the list has more: offer every row that matches; chosen, say so -->
    <!-- a long bulk call (a mode switch on thousands of rows): one status line, every action held until it answers -->
    <span v-if="busy" class="flex ai-ct gap-3 fs-200 t-secondary" data-testid="bulk-busy">
      <Loader :size="32" />{{ $t("common.bulk_working") }}
    </span>
    <span v-else-if="allMatching" class="fs-200 t-secondary" data-testid="bulk-all-matching">{{ $t("common.bulk_all_matching") }}</span>
    <BasicButton v-else-if="offerAll" variant="ghost" size="sm" data-testid="bulk-select-all-matching" @click="$emit('update:allMatching', true)">
      {{ $t("common.bulk_select_all_matching", { total }) }}
    </BasicButton>
    <div class="bulk-bar__actions">
      <template v-for="action in actions" :key="action.key">
        <BasicSelect
          v-if="action.options"
          :model-value="null"
          :options="action.options"
          :placeholder="$t(action.labelKey)"
          :aria-label="$t(action.labelKey)"
          :disabled="busy"
          class="bulk-bar__dropdown"
          @update:model-value="(val) => $emit('action', action.key, val)"
        />
        <BasicButton v-else :variant="action.variant ?? 'secondary'" :disabled="busy" :data-testid="action.testid" @click="$emit('action', action.key)">
          {{ $t(action.labelKey) }}
        </BasicButton>
      </template>
    </div>
    <BasicButton class="bulk-bar__clear" variant="ghost" :disabled="busy" @click="$emit('clear')">
      {{ $t(clearLabelKey) }}
    </BasicButton>
  </div>
</template>

<script setup>
// actions = [{ key, labelKey, variant?, options?, testid? }]: `variant` is a BasicButton variant (default secondary); an action
// with `options` is an action picker (BasicSelect without a value of its own, `options` = [{ label, value }]). Not
// rendered on a read-only page (useReadonly, plan 19). The row wraps: the count, the actions and "Clear selection"
// stay reachable at any width (the count on one line, the clear action at the row's end).
import { computed } from "vue";
import { useReadonly } from "@/composables/useReadonly";

const readonly = useReadonly();

const props = defineProps({
  count: {
    type: Number,
    required: true,
  },
  selectedLabelKey: {
    type: String,
    default: "common.bulk.items_selected",
  },
  clearLabelKey: {
    type: String,
    default: "common.bulk.clear_selection",
  },
  actions: {
    type: Array,
    required: true,
    validator: (value) =>
      value.every((a) => typeof a === "object" && typeof a.key === "string" && typeof a.labelKey === "string"),
  },
  // Select all matching (optional): `total` rows match the list's filters, `pageCount` are on this page;
  // `v-model:allMatching` is true once the user took every matching row (the parent then passes `count` = `total`).
  total: { type: Number, default: null },
  pageCount: { type: Number, default: null },
  allMatching: { type: Boolean, default: false },
  // a bulk call is in flight: the actions and Clear are disabled (no double submit) and a status line says so
  busy: { type: Boolean, default: false },
});

defineEmits(["action", "clear", "update:allMatching"]);

const offerAll = computed(() => props.total !== null && props.count === props.pageCount && props.total > props.pageCount);
</script>

<style lang="scss" scoped>
@import "@/assets/scss/utils/media-query";

.bulk-bar {
  padding: var(--space-5) var(--space-10);
  border-radius: var(--radius-base);
  margin-bottom: var(--space-4);

  @include max-tablet {
    padding: var(--space-4) var(--space-5);
  }
}
.bulk-bar__count {
  margin-right: var(--space-4);
  white-space: nowrap;
}
// The actions flow in the bar's own wrapping row, next to the count.
.bulk-bar__actions {
  display: contents;
}
.bulk-bar__clear {
  margin-left: auto;
}
.bulk-bar__dropdown {
  min-width: 180px;
}
</style>
