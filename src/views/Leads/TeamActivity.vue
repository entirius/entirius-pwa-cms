<template>
  <PageLayout data-testid="leads-team-activity">
    <template #header>
      <PageHeader :title="$t('nav.leads_reports')" :description="$t('leads.team.description')" :crumbs="[]">
        <template #tabs>
          <RouteTabs :tabs="LEADS_REPORTS_TABS" />
        </template>
      </PageHeader>
    </template>
    <template #toolbar>
      <FormField class="team__period" :label="$t('leads.team.period')" :hint="$t('leads.team.period_hint')">
        <BasicDatePicker v-model="period" :config="{ mode: 'range', locale: { rangeSeparator: RANGE_SEPARATOR } }" data-testid="team-period" />
      </FormField>
    </template>
    <div v-bind="tabPanel" class="flex-column gap-4">
      <Loader v-if="loading && !data" block />
      <EmptyState v-else-if="unavailable" icon="empty" :title="$t('leads.team.unavailable')" data-testid="team-unavailable" />
      <p v-else-if="error" class="t-negative m-0" role="alert" data-testid="team-error">{{ error }}</p>
      <template v-if="data && !unavailable">
        <EmptyState v-if="!people.length" icon="empty" :title="$t('leads.team.empty')" data-testid="team-empty" />
        <!-- a phone: one card per person, the days inside it -->
        <div v-else-if="phone" class="flex-column gap-4">
          <BasicCard v-for="person in people" :key="person.user_id" :title="person.user" gap data-testid="team-card">
            <dl class="team__counts m-0">
              <template v-for="column in COUNT_COLUMNS" :key="column">
                <dt class="t-muted fs-200">{{ $t(`leads.team.col.${column}`) }}</dt>
                <dd class="m-0" :data-column="column">{{ person[column] }}</dd>
                <dd v-if="breakdown(person, column).length" class="team__breakdown m-0">
                  <ResultsBreakdown :items="breakdown(person, column)" :max="6" :label="$t(`leads.team.col.${column}`)" />
                </dd>
              </template>
            </dl>
            <details v-if="daysOf(person).length" data-testid="team-card-days">
              <summary class="t-accent fs-250">{{ $t("leads.team.by_day") }}</summary>
              <ul class="team__days m-0 mt-2 flex-column gap-2">
                <li v-for="day in daysOf(person)" :key="day.day" data-testid="team-card-day">
                  <span class="fw-600">{{ day.dayText }}</span> · {{ dayLine(day) }}
                </li>
              </ul>
            </details>
          </BasicCard>
        </div>
        <DataTable v-else :columns="columns" :rows="people" row-key="user_id" :row-attrs="personAttrs" expandable data-testid="team-table">
          <template v-for="column in COUNT_COLUMNS" :key="column" #[`header-${column}`]="{ column: col }">
            <span class="inline-flex ai-ct gap-1">
              {{ col.label }}
              <BasicTooltip variant="help" :text="$t(`leads.team.hint.${column}`)" />
            </span>
          </template>
          <template v-for="column in BROKEN_DOWN" :key="column" #[`cell-${column}`]="{ row }">
            <CountCell :person="row" :column="column" />
          </template>
          <template #expand="{ row }">
            <DataTable :columns="dayColumns" :rows="daysOf(row)" row-key="day" :row-attrs="() => ({ 'data-testid': 'team-day' })" data-testid="team-days">
              <template v-for="column in BROKEN_DOWN" :key="column" #[`cell-${column}`]="{ row: day }">
                <CountCell :person="day" :column="column" />
              </template>
            </DataTable>
          </template>
        </DataTable>
      </template>
    </div>
  </PageLayout>
</template>

<script setup>
import { computed, h } from "vue";
import RouteTabs from "@/components/Navigation/RouteTabs.vue";
import { LEADS_REPORTS_TABS, routeTabPanel } from "@/components/Navigation/nav-routes";
import { t } from "@/i18n";
import { GET_TeamActivity } from "@/api/leads/api";
import ResultsBreakdown from "@/components/OutreachResults/ResultsBreakdown.vue";
import { useResults } from "@/components/OutreachResults/useResults";
import { useMediaQuery } from "@/composables/useMediaQuery";
import { MAX_TABLET_QUERY } from "@/utils/breakpoints";
import { formatDay } from "@/utils/format";
import { CALL_RESULTS, callResultLabel, callResultTone } from "@/utils/callResults";
import { RANGE_SEPARATOR } from "@/utils/leadsTime";

// Sales funnel F13: what each person did in the period — calls, tasks, meetings, handovers to AI and review actions on
// drafts — the totals per person, each row opening its days (days without a count are left out). The period defaults
// to the last 7 days, at most 92 (the API refuses more on `date_to`, said above the table). Calls and drafts carry
// their breakdown under the number: calls by result, drafts by review action.
const COUNT_COLUMNS = ["calls", "tasks_done", "meetings", "handovers_ai", "drafts"];
const BROKEN_DOWN = ["calls", "drafts"];
const DRAFT_ACTIONS = { accepted: "positive", edited: "info", rejected: "negative", escalated: "warning" };
const tabPanel = routeTabPanel(LEADS_REPORTS_TABS, "LeadsTeamActivity");
const phone = useMediaQuery(MAX_TABLET_QUERY);
const { period, data, loading, error, unavailable } = useResults(GET_TeamActivity, { days: 7 });

const countColumn = (key) => ({
  key,
  label: t(`leads.team.col.${key}`),
  numeric: true,
  ...(BROKEN_DOWN.includes(key) && { width: "minmax(9rem, auto)" }),
});
const columns = [{ key: "user", label: t("leads.team.col.person"), width: "minmax(10rem, 1fr)" }, ...COUNT_COLUMNS.map(countColumn)];
const dayColumns = [
  { key: "dayText", label: t("leads.team.col.day"), width: "minmax(8rem, 1fr)" },
  ...COUNT_COLUMNS.map((key) => ({ ...countColumn(key), priority: 1 })),
];

// The four review actions summed as `drafts`.
const withDrafts = (row) => ({ ...row, drafts: Object.keys(DRAFT_ACTIONS).reduce((sum, action) => sum + (row[`drafts_${action}`] || 0), 0) });
const people = computed(() => (data.value?.totals || []).map(withDrafts).sort((a, b) => (a.user || "").localeCompare(b.user || "")));
const daysOf = (person) =>
  (data.value?.rows || [])
    .filter((row) => row.user_id === person.user_id)
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((row) => ({ ...withDrafts(row), dayText: formatDay(`${row.day}T12:00:00`) }));
const dayLine = (day) =>
  COUNT_COLUMNS.filter((column) => day[column])
    .map((column) => `${t(`leads.team.col.${column}`)} ${day[column]}`)
    .join(" · ");
const personAttrs = (row) => ({ "data-testid": "team-row", "data-user": row.user_id });

// The calls by what came of them (`calls_by_result`, results without a call left out; {} on a todo before results),
// in the order of the call-result picker; the drafts by review action. Zeros are left out.
const callItems = (person) =>
  CALL_RESULTS.filter((result) => person.calls_by_result?.[result]).map((result) => ({
    key: result,
    label: callResultLabel(result),
    count: person.calls_by_result[result],
    tone: callResultTone(result),
  }));
const draftItems = (person) =>
  Object.entries(DRAFT_ACTIONS)
    .filter(([action]) => person[`drafts_${action}`])
    .map(([action, tone]) => ({ key: action, label: t(`leads.team.col.drafts_${action}`), count: person[`drafts_${action}`], tone }));
const breakdown = (person, column) => (column === "calls" ? callItems(person) : column === "drafts" ? draftItems(person) : []);
const CountCell = (props) =>
  h("div", { class: "flex-column ai-fe gap-1" }, [
    h("span", props.person[props.column]),
    breakdown(props.person, props.column).length
      ? h(ResultsBreakdown, { items: breakdown(props.person, props.column), max: 2, label: t(`leads.team.col.${props.column}`) })
      : null,
  ]);
CountCell.props = ["person", "column"];
</script>

<style scoped>
.team__period {
  width: 18rem;
  max-width: 100%;
}

.team__counts {
  display: grid;
  grid-template-columns: 1fr max-content;
  gap: var(--space-2) var(--space-4);
  font-variant-numeric: tabular-nums;
}

.team__breakdown {
  grid-column: 1 / -1;
}

.team__days {
  padding-left: var(--space-5);
}

summary {
  cursor: pointer;
}
</style>
