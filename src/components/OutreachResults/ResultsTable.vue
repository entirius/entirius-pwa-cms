<template>
  <DataTable :columns="columns" :rows="tableRows" row-key="key" :row-attrs="rowAttrs" :empty-text="emptyText" data-testid="results-table">
    <template #cell-label="{ row }">
      <span class="results-table__name flex-column">
        <router-link v-if="row.to" class="t-accent" :to="row.to">{{ row.label }}</router-link>
        <span v-else :class="{ 'fw-600': row.isTotal }">{{ row.label }}</span>
        <span v-if="row.sub" class="t-muted fs-200">{{ row.sub }}</span>
      </span>
    </template>
    <template #cell-replies="{ row }">
      <ResultsBreakdown :items="replyItems(row.counts.replies)" :label="$t('outreach.results.col_replies')" />
    </template>
    <template #cell-rejected="{ row }">
      <span class="results-table__phone-label">{{ $t("outreach.results.col_rejected") }}: </span>{{ row.counts.rejected }}
    </template>
    <template #cell-reasons="{ row }">
      <ResultsBreakdown :items="reasonItems(row.counts.reject_reasons)" :label="$t('outreach.results.col_reasons')" />
    </template>
  </DataTable>
</template>

<script setup>
import { computed } from "vue";
import { t } from "@/i18n";
import ResultsBreakdown from "./ResultsBreakdown.vue";
import { reasonItems, repliedText, replyItems } from "./results";

// Sales funnel F5: one row per template version (or per A/B arm, sales funnel F6) with its counts, and the total under
// them. `rows` [{ key, label, sub?, to?, counts, ...lead values }]; `leadColumns` [{ key, label }] are numeric columns
// shown after the name (an arm's weight and draws), read from the row. On a phone the name, Sent and Replied stay; the
// reply classes, rejects and reasons are lines under the name.
const props = defineProps({
  rows: { type: Array, required: true },
  total: { type: Object, default: null },
  labelHeader: { type: String, required: true },
  leadColumns: { type: Array, default: () => [] },
  emptyText: { type: String, default: "" },
});

const columns = computed(() => [
  {
    key: "label",
    label: props.labelHeader,
    width: "minmax(10rem, 1.4fr)",
    truncate: false,
    mobile: "title",
  },
  ...props.leadColumns.map((column) => ({
    ...column,
    numeric: true,
    priority: 2,
  })),
  { key: "sent", label: t("outreach.results.col_sent"), numeric: true },
  { key: "replied", label: t("outreach.results.col_replied"), numeric: true },
  {
    key: "replies",
    label: t("outreach.results.col_replies"),
    width: "minmax(9rem, 1.3fr)",
    truncate: false,
    mobile: "sub",
  },
  {
    key: "rejected",
    label: t("outreach.results.col_rejected"),
    numeric: true,
    mobile: "sub",
  },
  {
    key: "reasons",
    label: t("outreach.results.col_reasons"),
    width: "minmax(9rem, 1.3fr)",
    truncate: false,
    mobile: "sub",
  },
  {
    key: "bounces",
    label: t("outreach.results.col_bounces"),
    numeric: true,
    priority: 3,
  },
  {
    key: "optouts",
    label: t("outreach.results.col_optouts"),
    numeric: true,
    priority: 3,
  },
]);

const flat = (row) => ({
  ...row,
  sent: row.counts.sent,
  replied: repliedText(row.counts),
  bounces: row.counts.bounces,
  optouts: row.counts.optouts,
});

// The total row only under more than one row: under one it repeats it.
const tableRows = computed(() => {
  const rows = props.rows.map(flat);
  if (!props.total || rows.length < 2) return rows;
  return [
    ...rows,
    flat({
      key: "total",
      label: t("outreach.results.total"),
      counts: props.total,
      isTotal: true,
    }),
  ];
});

const rowAttrs = (row) => ({
  "data-testid": row.isTotal ? "results-total" : "results-row",
  "data-key": row.key,
});
</script>

<style lang="scss" scoped>
@import "@/assets/scss/utils/media-query";

.results-table__name {
  min-width: 0;
}

.results-table__phone-label {
  display: none;
}

@include max-tablet {
  .results-table__phone-label {
    display: inline;
  }
}
</style>
