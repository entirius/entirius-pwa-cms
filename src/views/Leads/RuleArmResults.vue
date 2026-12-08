<template>
  <BasicCard :title="$t('leads.rules.arms.results')" gap data-testid="rule-arm-results">
    <ReadonlyOff><ResultsPeriod v-model="period" /></ReadonlyOff>
    <Loader v-if="loading && !data" :size="32" />
    <EmptyState v-else-if="unavailable" icon="empty" size="sm" :title="$t('leads.rules.arms.results_unavailable')" data-testid="results-unavailable" />
    <p v-else-if="error" class="t-negative m-0" role="alert" data-testid="results-error">{{ error }}</p>
    <ResultsTable
      v-if="data && !unavailable"
      :rows="rows"
      :label-header="$t('leads.rules.arms.col_arm')"
      :lead-columns="leadColumns"
      :empty-text="$t('outreach.results.empty')"
    />
  </BasicCard>
</template>

<script setup>
import { computed } from "vue";
import { t } from "@/i18n";
import { GET_RuleResults } from "@/api/leads/api";
import ResultsPeriod from "@/components/OutreachResults/ResultsPeriod.vue";
import ResultsTable from "@/components/OutreachResults/ResultsTable.vue";
import { useResults } from "@/components/OutreachResults/useResults";
import { ReadonlyOff } from "@/composables/useReadonly";
import { armShare } from "./ruleArms";

// Sales funnel F6: the numbers of each A/B arm of a rule for a period, in the results table of the template screens
// (F5): companies that drew the arm, drafts written, then sent, replies by type, rejects by reason. An arm that left
// the rule (`weight` null) keeps its row, marked so.
const props = defineProps({ ruleId: { type: [String, Number], required: true } });
const { period, data, loading, error, unavailable } = useResults((params) => GET_RuleResults(props.ruleId, params));

const leadColumns = [
  { key: "draws", label: t("leads.rules.arms.col_draws") },
  { key: "drafted", label: t("leads.rules.arms.col_drafted") },
];

const live = computed(() => (data.value?.arms || []).filter((arm) => arm.weight !== null));
const armSub = (arm) => (arm.weight === null ? t("leads.rules.arms.removed") : t("leads.rules.arms.share", { n: armShare(arm, live.value) }));
const rows = computed(() =>
  (data.value?.arms || []).map((arm) => ({
    key: arm.template_key,
    label: arm.template_key,
    sub: armSub(arm),
    draws: arm.draws,
    drafted: arm.drafted,
    counts: arm.total,
  }))
);
</script>
