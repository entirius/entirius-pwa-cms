<template>
  <PageLayout data-testid="leads-deals-board">
    <template #header>
      <PageHeader :title="$t('leads.pipeline.title')">
        <template v-if="columns.length" #meta>
          <PipelineViewSwitch value="board" :owner="query.owner" />
        </template>
        <template #actions>
          <ActionBar :actions="pageActions" />
        </template>
      </PageHeader>
    </template>
    <template v-if="columns.length" #toolbar>
      <div class="pipeline__toolbar">
        <DealFilters :query="query" :full="false" @set="setFilter" />
        <p class="pipeline__summary" data-testid="pipeline-summary">{{ summary }}</p>
      </div>
    </template>
    <Loader v-if="loading && !columns.length" block />
    <PipelineSketch v-else-if="loaded && !columns.length" :can-create="canSetUp" />
    <div v-else-if="columns.length" class="flex-column gap-4">
      <p v-if="!closable" class="t-warning m-0" data-testid="deals-cannot-close">{{ $t("leads.deals.cannot_close") }}</p>
      <div v-if="isDesktop" class="board" data-testid="deals-board-columns">
        <!-- every load remounts the columns: a drag after a refused move or a closed reason dialog starts on fresh lists (N15) -->
        <DealBoardColumn
          v-for="(column, index) in columns"
          :key="`${column.stage.key}:${version}`"
          :column="column"
          :stages="stages"
          :owner="query.owner"
          :addable="addable && index === 0"
          @move="move"
          @add="openDialog"
        />
      </div>
      <PipelineStages v-else :columns="columns" :stages="stages" :owner="query.owner" :addable="addable" @move="move" @add="openDialog" />
    </div>
    <LostReasonDialog :move="lost" :stages="stages" @submit="submitLost" @cancel="cancelLost" />
    <DealDialog v-model:open="dialogOpen" />
  </PageLayout>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { t } from "@/i18n";
import { GET_DealBoard } from "@/api/leads/api";
import { notifyApiError } from "@/composables/useNotify";
import { useIsDesktop } from "@/composables/useIsDesktop";
import { usePageReadonly } from "@/composables/useReadonly";
import { defaultOwner } from "@/utils/leadsOutbound";
import { AREAS } from "@/configs/areas";
import { useAccessStore } from "@/stores/access";
import { useNotifyStore } from "@/stores/notify";
import DealBoardColumn from "./DealBoardColumn.vue";
import DealDialog from "./DealDialog.vue";
import DealFilters from "./DealFilters.vue";
import LostReasonDialog from "./LostReasonDialog.vue";
import PipelineSketch from "./PipelineSketch.vue";
import PipelineStages from "./PipelineStages.vue";
import PipelineViewSwitch from "./PipelineViewSwitch.vue";
import { canClose, createSketchStages, openSummary } from "./deals";
import { useDealMove } from "./useDealMove";

// Lejek, the CRM's start screen: one column per deal stage from `GET deals/board/`, totals per currency; a drop or the
// card's menu moves the deal, a lost stage asks the reason first, a refused move snaps back. Below 1024 px the stages
// are chips over the picked stage's cards. No stage yet: a sketch of five with "Create these stages" for whoever may
// set them up; stages but no deal: the columns at zero with "+ Add deal" in the first one.
const route = useRoute();
const router = useRouter();
const notify = useNotifyStore();
const access = useAccessStore();
const readonly = usePageReadonly();
const isDesktop = useIsDesktop();
const columns = ref([]);
const loading = ref(true);
const loaded = ref(false); // one read answered: an empty answer is "no stages", not a failed read
const creating = ref(false);
const dialogOpen = ref(false);
const stages = computed(() => columns.value.map((column) => column.stage));
const closable = computed(() => canClose(stages.value));
const canSetUp = computed(() => access.can(AREAS.LEADS_SETTINGS, "write"));
const query = computed(() => ({ owner: defaultOwner(readonly.value), ...route.query }));
const summary = computed(() => openSummary(columns.value));
const addable = computed(() => !readonly.value && columns.value.every((column) => !column.count));
const version = ref(0);
// A refused move or a closed reason dialog reads the board again: the card is back where the server has it.
const { lost, move, submitLost, cancelLost } = useDealMove(stages, { moved: load, refused: load });
const openAction = () => ({ key: "open", label: t("leads.pipeline.new_deal"), icon: "add", role: "primary", mutates: true, testid: "deals-open", onClick: openDialog });
const createAction = () => ({
  key: "create-stages",
  label: t("leads.pipeline.create_stages"),
  role: "primary",
  mutates: true,
  loading: creating.value,
  testid: "pipeline-create-stages",
  onClick: createStages,
});
const pageActions = computed(() => {
  if (readonly.value || !loaded.value) return [];
  if (columns.value.length) return [openAction()];
  return canSetUp.value ? [createAction()] : [];
});

const setFilter = (changes) => router.replace({ query: { ...route.query, ...changes } });
const openDialog = () => (dialogOpen.value = true);

// Only the latest read writes the board (a move and a filter change may overlap); the columns remount after every
// read, a failed one too, so a refused card never stays where it was dropped.
let latest = 0;

async function load() {
  const run = ++latest;
  loading.value = true;
  try {
    const owner = query.value.owner === "all" ? undefined : query.value.owner;
    const results = (await GET_DealBoard({ owner })).data.results;
    if (run !== latest) return;
    columns.value = results;
    loaded.value = true;
  } catch (err) {
    notifyApiError(notify, err, t("leads.common.error"));
  } finally {
    if (run === latest) {
      loading.value = false;
      version.value += 1;
    }
  }
}

// Five POSTs in order; a refusal half way leaves the stages made so far: the board reads them and shows what exists.
async function createStages() {
  creating.value = true;
  try {
    await createSketchStages();
  } catch (err) {
    notifyApiError(notify, err, t("leads.pipeline.create_failed"));
  } finally {
    creating.value = false;
  }
  await load();
}

watch(() => route.query, () => route.name === "LeadsDealsBoard" && load());
onMounted(load);
</script>

<style scoped>
/* The stages share the width (up to six fit 1280 px beside the side nav); only a wider pipeline scrolls. */
.board {
  display: grid;
  padding-bottom: var(--space-5);
  grid-auto-flow: column;
  grid-auto-columns: minmax(7rem, 1fr);
  gap: var(--space-3);
  align-items: stretch;
  overflow-x: auto;
}
/* The owner chips left, the open deals' count and sum right; a narrow screen puts the sum under the chips. */
.pipeline__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3) var(--space-5);
}
.pipeline__summary {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--fs-300);
  font-variant-numeric: tabular-nums;
}
</style>
