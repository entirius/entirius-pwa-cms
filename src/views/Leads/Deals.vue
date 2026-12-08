<template>
  <PageLayout data-testid="leads-deals">
    <template #header>
      <!-- Lejek's List view: a sibling of the board under the one nav entry, so the board's title and no crumbs or back -->
      <PageHeader :title="archivedView ? $t('leads.deals.archived_title') : $t('leads.pipeline.title')" :crumbs="[]">
        <template #meta>
          <PipelineViewSwitch value="list" :owner="query.owner" />
        </template>
        <template #actions>
          <ActionBar :actions="pageActions" />
        </template>
      </PageHeader>
    </template>
    <template v-if="!noStages" #toolbar>
      <!-- U7: Active and Archived as tabs under the header, as on the company card (`?archived=1` stays the state) -->
      <BasicTabs id-prefix="deals" :options="tabOptions" :model-value="archivedView ? 'archived' : 'active'" data-testid="deals-tabs" @update:model-value="openTab" />
      <DealFilters :query="query" :stages="stages" :archived="archivedView" @set="setFilter" />
    </template>

    <div :id="`deals-panel-${archivedView ? 'archived' : 'active'}`" class="flex-column gap-4" role="tabpanel" :aria-labelledby="`deals-tab-${archivedView ? 'archived' : 'active'}`">
      <OwnerFallbackNote v-if="owners.fellBack.value" />
      <Loader v-if="loading && !deals.length" block />
      <!-- no deal stages: the board's empty state A, the sketch with "Create these stages" in the header -->
      <PipelineSketch v-else-if="noStages" :can-create="canSetUp" />
      <EmptyState v-else-if="!deals.length && archivedView && !narrowed" icon="empty" size="md" :title="$t('leads.deals.none_archived')" data-testid="deals-empty-archived" />
      <!-- Mine is empty while the channel has deals: say so and offer them all (N18) -->
      <EmptyState v-else-if="!deals.length && !filtered && othersExist" icon="empty" size="md" :title="$t('leads.deals.none_mine')" data-testid="deals-empty-mine">
        <BasicButton data-testid="deals-show-all" @click="setFilter({ owner: 'all' })">{{ $t("leads.deals.show_all_deals") }}</BasicButton>
      </EmptyState>
      <!-- the next step ("open one from a company card") only for a role that may open one -->
      <EmptyState v-else-if="!deals.length && !filtered" icon="empty" size="md" :title="$t('leads.deals.empty_title')" :message="readonly ? '' : $t('leads.deals.empty_message')" data-testid="deals-empty">
        <ActionBar :actions="pageActions.filter((action) => action.key === 'open').map((action) => ({ ...action, role: 'secondary' }))" />
      </EmptyState>
      <EmptyState v-else-if="!deals.length" icon="empty" size="md" :title="$t('leads.deals.none_match')" data-testid="deals-empty">
        <BasicButton data-testid="deals-clear-filters" @click="clearFilters">{{ $t("leads.deals.clear_filters") }}</BasicButton>
      </EmptyState>
      <div v-else class="flex-column gap-4">
        <p v-if="stagesLoaded && !closable" class="t-warning m-0" data-testid="deals-cannot-close">{{ $t("leads.deals.cannot_close") }}</p>
        <DataTable :columns="columns" :rows="rows" row-key="id" :row-attrs="rowAttrs" sortable data-testid="deals-table" @sort="sortBy" @row-click="openDeal">
          <template #cell-title="{ row }">
            <span class="flex-column gap-1">
              <router-link class="fw-600 t-accent" :to="{ name: 'LeadsDeal', params: { id: row.id } }" :title="row.title" @click.stop>{{ row.title }}</router-link>
              <span class="t-muted fs-200">{{ row.summary }}</span>
            </span>
          </template>
          <template #cell-stage="{ row }">
            <StatusBadge v-if="closedFilter" :tone="dealKindTone(row.stage.kind)" :label="row.stage.label" />
            <BasicSelect
              v-else
              :model-value="row.stage.key"
              :options="options"
              :aria-label="$t('leads.deals.stage')"
              :disabled="readonly"
              data-testid="deal-row-stage"
              @click.stop
              @update:model-value="move(row, $event)"
            />
          </template>
          <template #cell-tasks="{ row }">
            <CountBadge :count="row.open_tasks" />
          </template>
        </DataTable>
      </div>
    </div>
    <LostReasonDialog :move="lost" :stages="stages" @submit="submitLost" @cancel="cancelLost" />
    <DealDialog v-model:open="dialogOpen" />
    <template #footer>
      <Pagination :page="page" :pages="pages" :disabled="loading" @update:page="setFilter({ page: String($event) })" />
    </template>
  </PageLayout>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { t } from "@/i18n";
import { GET_DealStages, GET_Deals } from "@/api/leads/api";
import { notifyApiError } from "@/composables/useNotify";
import { useMediaQuery } from "@/composables/useMediaQuery";
import { usePageReadonly } from "@/composables/useReadonly";
import { useOwnerFilter } from "@/composables/useOwnerFilter";
import { useAccessStore } from "@/stores/access";
import { useMuninStore } from "@/stores/munin";
import { useNotifyStore } from "@/stores/notify";
import { MAX_TABLET_QUERY } from "@/utils/breakpoints";
import { formatDay } from "@/utils/format";
import DealDialog from "./DealDialog.vue";
import DealFilters from "./DealFilters.vue";
import OwnerFallbackNote from "./OwnerFallbackNote.vue";
import LostReasonDialog from "./LostReasonDialog.vue";
import PipelineSketch from "./PipelineSketch.vue";
import PipelineViewSwitch from "./PipelineViewSwitch.vue";
import {
  DEFAULT_DEAL_KIND,
  canClose,
  canSetUpStages,
  dealKindTone,
  dealValue,
  newDealAction,
  oneOffText,
  recurringValueText,
  stageOptions,
  useCreateStagesAction,
} from "./deals";
import { useDealMove } from "./useDealMove";

// Lejek's List view (ux/screens/deals.md): the list on every width (the board's phone view is its stage chips); filters,
// sort and page in the URL. The row's stage select moves a deal; a lost stage asks the reason. No deal stage yet: the
// board's sketch.
const PAGE_SIZE = 20;
const SORTS = { close: "expected_close_date", one_off: "value_one_off", recurring: "value_recurring" };
const DEFAULT_SORT = "expected_close_date";
const FILTER_KEYS = ["stage", "close_from", "close_to", "search", "archived"];

const route = useRoute();
const router = useRouter();
const notify = useNotifyStore();
const access = useAccessStore();
const munin = useMuninStore();
const readonly = usePageReadonly();
const deals = ref([]);
const count = ref(0);
const loading = ref(true);
const stages = ref([]);
const stagesLoaded = ref(false);
const dialogOpen = ref(false);
const { lost, move, submitLost, cancelLost } = useDealMove(stages, { moved: load });

const owners = useOwnerFilter("deals", readonly);
const ownerDefault = owners.ownerDefault;
const query = computed(() => ({ owner: ownerDefault.value, kind: DEFAULT_DEAL_KIND, ...route.query }));
const page = computed(() => Number(query.value.page) || 1);
const pages = computed(() => Math.max(1, Math.ceil(count.value / PAGE_SIZE)));
// The defaults (Mine, or All for a read-only role; Open) are no filter: a channel without a deal of mine shows the first-run empty state.
const filtered = computed(() => Object.keys(route.query).some((key) => FILTER_KEYS.includes(key)) || query.value.owner !== ownerDefault.value || query.value.kind !== DEFAULT_DEAL_KIND);
// The Archived button lists the archived deals (`?archived=1`): won or lost, so no status filter applies.
// a search, stage or dates on top of the archive: an empty answer is "nothing matches", not "no archived deal"
const narrowed = computed(() => Object.keys(route.query).some((key) => key !== "archived" && FILTER_KEYS.includes(key)));
const archivedView = computed(() => query.value.archived === "1");
const closedFilter = computed(() => archivedView.value || ["won", "lost"].includes(query.value.kind));
const closable = computed(() => canClose(stages.value));
const options = computed(() => stageOptions(stages.value));
const canSetUp = computed(() => canSetUpStages(access));
const noStages = computed(() => stagesLoaded.value && !stages.value.length);
const tasksOn = computed(() => munin.isModuleInstalled("todo"));
const openAction = () => newDealAction(() => (dialogOpen.value = true));
const createAction = useCreateStagesAction(notify, () => Promise.all([loadStages().catch(() => {}), load()]));
// The tabs only read: a read-only role sees them too. Active brings the list back with its filters as they were.
const tabOptions = computed(() => [
  { value: "active", label: t("leads.deals.tab_active"), testid: "deals-tab-active" },
  { value: "archived", label: t("leads.deals.archived"), testid: "deals-tab-archived" },
]);
const openTab = (value) => setFilter({ archived: value === "archived" ? "1" : undefined });
const pageActions = computed(() => {
  if (readonly.value) return [];
  if (noStages.value) return canSetUp.value ? [createAction()] : [];
  return [openAction()];
});
const columns = computed(() =>
  [
    { key: "title", label: t("leads.deals.col_deal"), width: "1fr", truncate: false },
    { key: "stage", label: t("leads.deals.col_stage"), width: "max-content" },
    { key: "one_off", label: t("leads.deals.col_one_off"), numeric: true, priority: 2, sortable: true },
    { key: "recurring", label: t("leads.deals.col_recurring"), numeric: true, priority: 3, sortable: true },
    { key: "close", label: t("leads.deals.expected_close"), priority: 2, sortable: true },
    { key: "owner", label: t("leads.deals.col_owner"), width: "max-content", priority: 3 },
    tasksOn.value && { key: "tasks", label: t("leads.deals.col_tasks"), priority: 3 },
  ].filter(Boolean)
);
const rows = computed(() => deals.value.map(toRow));
const rowAttrs = (row) => ({ "data-testid": "deal-row", "data-deal": row.id });

const closeText = (deal) => deal.expected_close_date && t("leads.deals.close_on", { date: formatDay(deal.expected_close_date) });

// A phone has no value column: the value rides on the row's second line, as the design draws it (N20).
const isPhone = useMediaQuery(MAX_TABLET_QUERY);

function toRow(deal) {
  return {
    ...deal,
    summary: [deal.company.name || deal.company.domain, isPhone.value && dealValue(deal), closeText(deal)].filter(Boolean).join(" · "),
    one_off: oneOffText(deal) || "—",
    recurring: recurringValueText(deal) || "—",
    close: deal.expected_close_date ? formatDay(deal.expected_close_date) : "—",
    owner: deal.owner ? deal.owner.name || deal.owner.username : t("leads.companies.unassigned"),
  };
}

// The URL is the state: every change replaces the query (page back to 1 unless the page itself changed).
function setFilter(changes) {
  if ("owner" in changes) owners.remember(changes.owner);
  const next = { ...route.query, ...Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, value || undefined])) };
  if (!("page" in changes)) delete next.page;
  router.replace({ query: next });
}

const clearFilters = () => router.replace({ query: { owner: "all", kind: "all", ...(archivedView.value && { archived: "1" }) } });
const openDeal = (row) => router.push({ name: "LeadsDeal", params: { id: row.id } });

function sortBy({ key, direction }) {
  const field = SORTS[key];
  setFilter({ sort: field && direction ? `${direction === "desc" ? "-" : ""}${field}` : undefined });
}

const kindScope = (kind) => {
  if (archivedView.value) return { archived: true };
  return kind === "all" ? {} : { kind };
};

function params() {
  const { owner, kind, archived, ...rest } = query.value;
  const scope = { ...(owner === "all" ? {} : { owner }), ...kindScope(kind) };
  return { ...rest, ...scope, sort: rest.sort || DEFAULT_SORT, page: page.value, page_size: PAGE_SIZE };
}

// Every load numbers itself: the answer of an older query (a slower, earlier filter) is dropped.
let latest = 0;

async function load() {
  const run = ++latest;
  loading.value = true;
  try {
    const { data } = await GET_Deals(params());
    if (run === latest && owners.fallBack(!data.results.length, filtered.value)) return await load(); // the loader stays up
    const others = !data.results.length && !filtered.value && query.value.owner === "me" && (await anyOpenDeal().catch(() => false));
    if (run !== latest) return;
    deals.value = data.results;
    count.value = data.count ?? data.results.length;
    othersExist.value = others;
  } catch (err) {
    notifyApiError(notify, err, t("leads.common.error"));
  } finally {
    if (run === latest) loading.value = false;
  }
}

// Whether any open deal of anybody exists — asked only when Mine came back empty.
const othersExist = ref(false);
async function anyOpenDeal() {
  const { data } = await GET_Deals({ kind: "open", page_size: 1 });
  return Boolean(data.count ?? data.results.length);
}

// A failed stages call leaves the set-up state off (it would replace the deals): the selects stay empty.
async function loadStages() {
  stages.value = (await GET_DealStages()).data.results;
  stagesLoaded.value = true;
}

watch(() => route.query, () => route.name === "LeadsDeals" && load());
onMounted(() => {
  load();
  loadStages().catch(() => {});
});
</script>
