<template>
  <BasicCard :title="$t('outreach.results.title')" gap data-testid="template-results">
    <ResultsPeriod v-model="period" />
    <Loader v-if="loading && !data" block />
    <EmptyState v-else-if="unavailable" icon="empty" size="sm" :title="$t('outreach.results.unavailable')" data-testid="results-unavailable" />
    <p v-else-if="error" class="t-negative m-0" role="alert" data-testid="results-error">{{ error }}</p>
    <ResultsTable
      v-if="data && !unavailable"
      :rows="rows"
      :total="data.total"
      :label-header="$t('outreach.results.col_version')"
      :empty-text="$t('outreach.results.empty')"
    />
  </BasicCard>
</template>

<script setup>
import { computed } from "vue";
import { GET_TemplateResults } from "@/api/communicator/api";
import ResultsPeriod from "@/components/OutreachResults/ResultsPeriod.vue";
import ResultsTable from "@/components/OutreachResults/ResultsTable.vue";
import { versionRows } from "@/components/OutreachResults/results";
import { useResults } from "@/components/OutreachResults/useResults";

// Sales funnel F5: the template screen's Results tab — one row per version, newest first, for the picked period.
const props = defineProps({
  templateId: { type: [String, Number], required: true },
});
const { period, data, loading, error, unavailable } = useResults((params) => GET_TemplateResults(props.templateId, params));
const rows = computed(() => versionRows(data.value?.results, { withTemplate: false }));
</script>
