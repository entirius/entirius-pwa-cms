<template>
  <div v-if="options.length" class="basic-tabs-frame">
    <div ref="listRef" class="basic-tabs" :class="{ 'basic-tabs--wrap': wrap }" role="tablist" @keydown="onKeydown">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        role="tab"
        :id="`${prefix}-tab-${option.value}`"
        :aria-controls="`${prefix}-panel-${option.value}`"
        class="basic-tabs__tab"
        :class="{ 'basic-tabs__tab--active': modelValue === option.value }"
        :aria-selected="String(modelValue === option.value)"
        :data-testid="option.testid || null"
        :tabindex="isFocusTarget(option) ? 0 : -1"
        :disabled="option.disabled || undefined"
        @click="$emit('update:modelValue', option.value)"
      >
        {{ option.label }}
        <CountBadge v-if="option.count != null" :count="option.count" />
      </button>
    </div>
    <!-- A phone whose row does not hold every tab: the whole list one tap away, as a bottom sheet. -->
    <BasicMenu
      v-if="showAll"
      sheet
      class="basic-tabs__all"
      :items="allItems"
      :label="$t('common.all_sections')"
      placement="bottom-end"
      @select="(item) => $emit('update:modelValue', item.value)"
    >
      <template #trigger>
        <IconButton icon="expand" variant="ghost" :label="$t('common.all_sections')" data-testid="tabs-all" />
      </template>
    </BasicMenu>
  </div>
</template>

<script setup>
// Tabs of one screen (docs/ui-components.md § P3 display): `options` [{ label, value, count?, testid?, disabled? }], a `tablist` with one Tab stop (the active tab); arrow
// keys, Home and End move to a tab and select it, skipping disabled ones. Counts are CountBadges. Tab ids are `<idPrefix>-tab-<value>`; each
// tab controls `<idPrefix>-panel-<value>`, the call site's `role="tabpanel"` element. No options, no tablist. `wrap`
// breaks a row wider than its box onto a second line instead of scrolling it (every tab stays in sight). A scrolling
// row brings the selected tab to its middle (at any width); on a phone, when it does not hold every tab, a button at
// its end opens the whole list as a bottom sheet (BasicMenu `sheet`).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from "vue";
import CountBadge from "@/boots/CountBadge/index.vue";
import IconButton from "@/boots/IconButton/index.vue";
import BasicMenu from "@/boots/BasicMenu/index.vue";
import { useMediaQuery } from "@/composables/useMediaQuery";
import { MAX_TABLET_QUERY } from "@/utils/breakpoints";

const props = defineProps({
  options: { type: Array, required: true },
  modelValue: { type: [String, Number], default: null },
  idPrefix: { type: String, default: null },
  wrap: { type: Boolean, default: false },
});
const autoId = useId();
const prefix = computed(() => props.idPrefix ?? autoId);
const emit = defineEmits(["update:modelValue"]);
const listRef = ref(null);
const phone = useMediaQuery(MAX_TABLET_QUERY);
const overflows = ref(false);
const showAll = computed(() => phone.value && !props.wrap && overflows.value);
const allItems = computed(() =>
  props.options.map((o) => ({
    key: String(o.value),
    value: o.value,
    label: o.count != null ? `${o.label} (${o.count})` : o.label,
    checked: o.value === props.modelValue,
    disabled: o.disabled,
  }))
);

function measure() {
  const list = listRef.value;
  overflows.value = !!list && list.scrollWidth > list.clientWidth + 1;
}

// The selected tab in the middle of a row that scrolls (never the page: scrollLeft of the row only).
function revealActive() {
  const list = listRef.value;
  const tab = list?.querySelector('[aria-selected="true"]');
  if (!list || !tab || props.wrap || list.scrollWidth <= list.clientWidth) return;
  const left = tab.offsetLeft - list.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
  list.scrollTo?.({ left: Math.max(0, left), behavior: "smooth" });
}

let observer = null;
onMounted(() => {
  measure();
  revealActive();
  if (typeof ResizeObserver === "undefined" || !listRef.value) return;
  observer = new ResizeObserver(measure);
  observer.observe(listRef.value);
});
onBeforeUnmount(() => observer?.disconnect());
watch(
  () => [props.modelValue, props.options.length],
  () => nextTick(() => {
    measure();
    revealActive();
  })
);

const STEP = { ArrowRight: 1, ArrowLeft: -1 };

// The one Tab stop: the selected tab, else (none selected, or the selected one disabled) the first enabled one.
const focusTarget = computed(() => {
  const enabled = props.options.filter((o) => !o.disabled);
  return enabled.find((o) => o.value === props.modelValue) ?? enabled[0];
});
const isFocusTarget = (option) => option === focusTarget.value;

function targetIndex(key, current, last) {
  if (key === "Home") return 0;
  if (key === "End") return last;
  if (!STEP[key]) return null;
  return (current + STEP[key] + last + 1) % (last + 1);
}

function onKeydown(event) {
  const enabled = props.options.flatMap((o, index) => (o.disabled ? [] : [index]));
  const current = enabled.indexOf(props.options.findIndex((o) => o.value === props.modelValue));
  const step = targetIndex(event.key, Math.max(current, 0), enabled.length - 1);
  const next = step === null ? undefined : enabled[step];
  if (next === undefined) return;
  event.preventDefault();
  emit("update:modelValue", props.options[next].value);
  listRef.value?.querySelectorAll('[role="tab"]')[next]?.focus();
}
</script>

<style lang="scss">
// The row and, on a phone that needs it, the all-tabs button at its end.
.basic-tabs-frame {
  display: flex;
  flex-shrink: 0;
  align-items: flex-end;
  min-width: 0;
  max-width: 100%;
}

.basic-tabs__all {
  flex: none;
  padding-bottom: var(--space-1);
  border-bottom: 1px solid var(--border-subtle);
}

// Wider than its box (a phone), the tab row scrolls inside itself instead of pushing the page sideways.
.basic-tabs {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  gap: var(--space-2);
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: thin;
  border-bottom: 1px solid var(--border-subtle);

  &--wrap {
    flex-wrap: wrap;
    overflow-x: visible;
  }

  &__tab {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    flex-shrink: 0;
    white-space: nowrap;
    padding: var(--space-2) var(--space-4);
    border: none;
    background: none;
    cursor: pointer;
    font-family: inherit;
    font-size: var(--fs-300);
    font-weight: 500;
    color: var(--text-muted);
    border-bottom: 2px solid transparent;
    transition: color 0.15s, border-color 0.15s;

    &:hover:not(&--active):not(:disabled) {
      color: var(--text-body);
    }

    &:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }

    &--active {
      color: var(--text-accent);
      border-bottom-color: var(--accent);
    }

    // The row scrolls, so it clips an outside ring: the focus ring sits inside the tab.
    &:focus-visible {
      outline-offset: -2px;
    }
  }
}
</style>
