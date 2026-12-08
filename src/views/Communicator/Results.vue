<template>
  <PageLayout data-testid="communicator-results">
    <template #header>
      <PageHeader :title="$t('nav.communicator_sequences')" :description="$t('outreach.results.description')" :crumbs="[]">
        <template #tabs>
          <RouteTabs :tabs="OUTREACH_SEQUENCES_TABS" />
        </template>
      </PageHeader>
    </template>
    <template #toolbar>
      <ResultsPeriod v-model="period" />
    </template>
    <div v-bind="tabPanel">
      <Loader v-if="loading && !data" block />
      <EmptyState v-else-if="unavailable" icon="empty" :title="$t('outreach.results.unavailable')" data-testid="results-unavailable" />
      <div v-else class="flex-column gap-4">
        <p v-if="error" class="t-negative m-0" role="alert" data-testid="results-error">{{ error }}</p>
        <EmptyState v-if="data && !rows.length" icon="empty" :title="$t('outreach.results.empty')" data-testid="results-empty" />
        <ResultsTable v-else-if="data" :rows="rows" :total="data.total" :label-header="$t('outreach.results.col_template')" />
      </div>
    </div>
  </PageLayout>
</template>

<script setup>
import { computed } from "vue";
import RouteTabs from "@/components/Navigation/RouteTabs.vue";
import { OUTREACH_SEQUENCES_TABS, routeTabPanel } from "@/components/Navigation/nav-routes";
import { GET_Results } from "@/api/communicator/api";
import ResultsPeriod from "@/components/OutreachResults/ResultsPeriod.vue";
import ResultsTable from "@/components/OutreachResults/ResultsTable.vue";
import { versionRows } from "@/components/OutreachResults/results";
import { useResults } from "@/components/OutreachResults/useResults";

// Sales funnel F5: Outreach → Sequences → Results — every template version with activity in the period: what was sent,
// how people replied (by class), what reviewers rejected and why. A row opens its template on the Results tab.
const tabPanel = routeTabPanel(OUTREACH_SEQUENCES_TABS, "CommunicatorResults");
const { period, data, loading, error, unavailable } = useResults(GET_Results);
const rows = computed(() =>
  versionRows(data.value?.results).map((row) => ({
    ...row,
    to: {
      name: "CommunicatorTemplateEdit",
      params: { id: row.templateId },
      query: { tab: "results" },
    },
  }))
);
</script>
