<template>
  <PageLayout data-testid="leads-companies">
    <template #header>
      <PageHeader :title="$t('leads.companies.title')">
        <template v-if="isDesktop" #meta>
          <SegmentedControl :options="viewOptions" model-value="list" data-testid="companies-view" @update:model-value="openBoard" />
        </template>
        <template #actions>
          <ActionBar :actions="pageActions" />
        </template>
      </PageHeader>
    </template>
    <template #toolbar>
      <div class="flex-column gap-4">
        <BasicInput
          v-model="search"
          type="search"
          icon="search"
          :placeholder="$t('leads.companies.search')"
          data-testid="companies-search"
          @input="debouncedFetch(applySearch)"
        />
        <div class="flex ai-ct flex-wrap gap-5">
          <div v-if="crm" class="filter-chip-row">
            <FilterChip
              v-for="key in OWNERS"
              :key="key"
              :label="$t(`leads.companies.${OWNER_LABELS[key]}`)"
              :active="query.owner === key"
              :data-testid="`companies-owner-${OWNER_TESTIDS[key]}`"
              @click="pickOwner(key)"
            />
          </div>
          <MobileFilterPanel :active-count="activeFilters" :trigger-label="$t('leads.companies.filters')" data-testid="companies-filters">
            <BasicSelect :model-value="query.stage || null" :floating-label="$t('leads.companies.stage')" :options="stageOptions" clearable data-testid="companies-filter-stage" @update:model-value="setFilter('stage', $event)" />
            <BasicSelect v-if="crm" :model-value="query.segment || null" :floating-label="$t('leads.companies.segment')" :options="SEGMENTS" clearable data-testid="companies-filter-segment" @update:model-value="setFilter('segment', $event)" />
            <BasicSelect v-if="crm" :model-value="query.origin || null" :floating-label="$t('leads.companies.origin')" :options="originOptions" clearable data-testid="companies-filter-origin" @update:model-value="setFilter('origin', $event)" />
            <BasicSelect :model-value="query.lead_type || null" :floating-label="$t('leads.companies.lead_type')" :options="typeOptions" clearable data-testid="companies-filter-type" @update:model-value="setFilter('lead_type', $event)" />
            <!-- F1 / F3: who works the company (any of the picked modes) and whether anybody there has a phone -->
            <BasicSelect v-if="modeOn" :model-value="pickedModes" :floating-label="$t('leads.contact_mode.title')" :options="modeOptions" multiple clearable data-testid="companies-filter-mode" @update:model-value="setFilter('contact_mode', $event.join(','))" />
            <BasicCheckbox v-if="modeOn" :model-value="query.has_phone === 'true'" data-testid="companies-filter-phone" @update:model-value="setFlag('has_phone', $event)">
              {{ $t("leads.companies.has_phone") }}
            </BasicCheckbox>
            <!-- F12: the companies whose contacts the next anonymisation run takes (a backend with retention) -->
            <BasicCheckbox v-if="retention" :model-value="query.retention_due === 'true'" data-testid="companies-filter-retention" @update:model-value="setFlag('retention_due', $event)">
              {{ $t("leads.retention.filter") }}
            </BasicCheckbox>
            <BasicCheckbox :model-value="query.has_reply === 'true'" data-testid="companies-filter-reply" @update:model-value="setFlag('has_reply', $event)">
              {{ $t("leads.companies.with_reply") }}
            </BasicCheckbox>
            <BasicCheckbox :model-value="query.do_not_contact === 'true'" data-testid="companies-filter-dnc" @update:model-value="setFlag('do_not_contact', $event)">
              {{ $t("leads.companies.do_not_contact") }}
            </BasicCheckbox>
            <template v-for="field in listFields" :key="field.key">
              <BasicCheckbox v-if="field.kind === 'bool'" :model-value="query[attrParam(field)] === 'true'" :data-testid="`companies-filter-attr-${field.key}`" @update:model-value="setFlag(attrParam(field), $event)">
                {{ field.label }}
              </BasicCheckbox>
              <BasicSelect v-else-if="field.kind === 'select'" :model-value="query[attrParam(field)] || null" :floating-label="field.label" :options="field.options" clearable :data-testid="`companies-filter-attr-${field.key}`" @update:model-value="setFilter(attrParam(field), $event)" />
              <BasicInput v-else-if="field.kind === 'text'" :model-value="query[attrParam(field)] || ''" :placeholder="field.label" :aria-label="field.label" :data-testid="`companies-filter-attr-${field.key}`" @update:model-value="(value) => debouncedFetch(() => setFilter(attrParam(field), value))" />
            </template>
          </MobileFilterPanel>
        </div>
      </div>
    </template>

    <OwnerFallbackNote v-if="crm && owners.fellBack.value" />
    <RetentionNotice :batch="retention" :active="query.retention_due === 'true'" />
    <!-- T2: a bulk call that could not change some companies names how many and sends just those again -->
    <p v-if="retry" class="flex ai-ct flex-wrap gap-3 fs-200 m-0" role="status" data-testid="companies-bulk-failed">
      {{ $t("leads.companies.bulk_failed", { count: retry.ids.length }) }}
      <BasicButton size="sm" mutates :loading="bulkBusy" data-testid="companies-bulk-retry" @click="retryFailed">{{ $t("leads.companies.bulk_retry") }}</BasicButton>
    </p>
    <Loader v-if="loading && !companies.length" block />
    <EmptyState v-else-if="!companies.length && !filtered" icon="empty" size="md" :title="$t('leads.companies.empty_title')" data-testid="companies-empty">
      <ActionBar :actions="pageActions.map((action) => ({ ...action, role: 'secondary' }))" />
    </EmptyState>
    <EmptyState v-else-if="!companies.length" icon="empty" size="md" :title="$t('leads.companies.empty')" data-testid="companies-empty">
      <BasicButton data-testid="companies-clear-filters" @click="clearFilters">{{ $t("leads.companies.clear_filters") }}</BasicButton>
    </EmptyState>
    <div v-else class="flex-column gap-4">
      <DataTable
        ref="table"
        :columns="columns"
        :rows="rows"
        row-key="id"
        :row-attrs="rowAttrs"
        :selectable="bulkOn"
        :multi-select="bulkOn"
        sortable
        data-testid="companies-table"
        @sort="sortBy"
        @select="select"
        @row-click="openCompany"
      >
        <template #cell-name="{ row }">
          <span class="flex-column gap-1">
            <router-link class="fw-600 t-accent" :to="{ name: 'LeadsThread', params: { id: row.id } }" :title="row.name" @click.stop>
              {{ row.name || row.domain }}
            </router-link>
            <span class="t-muted fs-200">{{ row.domain }}</span>
            <StatusBadge v-if="row.do_not_contact" tone="negative" size="sm" :label="$t('leads.companies.do_not_contact')" />
          </span>
        </template>
        <template #cell-stage="{ row }">
          <StatusBadge :tone="stageTone(row.stage)" :label="row.stage?.label" />
        </template>
        <template #cell-lead_type="{ row }">
          <span :class="{ 't-muted': !knownType(row.lead_type_code) }">{{ row.lead_type }}</span>
        </template>
        <template #cell-contact_mode="{ row }">
          <StatusBadge :tone="contactModeTone(row.contact_mode)" size="sm" :dot="false" :label="contactModeLabel(row.contact_mode)" data-testid="company-mode" />
        </template>
        <template #cell-phone="{ row }">
          <PhoneNumber v-if="row.phone" :number="row.phone" />
        </template>
        <template #cell-owner="{ row }">
          <span :class="{ 't-muted': !row.owner }">{{ ownerName(row.owner) }}</span>
        </template>
        <template #cell-score="{ row }">
          <span v-if="row.score_segment" class="flex ai-ct jc-fe gap-2">
            <StatusBadge :tone="SEGMENT_TONES[row.score_segment]" size="sm" :dot="false" :label="row.score_segment" />{{ row.score_points }}
          </span>
        </template>
      </DataTable>
      <BulkActionBar
        v-if="selected.length"
        :all-matching="allMatching"
        @update:all-matching="pickAllMatching"
        :count="bulkCount"
        :total="modeOn ? count : null"
        :page-count="companies.length"
        :busy="bulkBusy"
        selected-label-key="leads.approvals.selected"
        clear-label-key="leads.approvals.clear"
        :actions="bulkActions"
        data-testid="companies-bulk"
        @action="onBulk"
        @clear="clearSelection"
      />
    </div>
    <CompanyAttributeDialog :field="attributeField" @close="attributeField = null" @apply="setAttribute" />
    <ConfirmDialog
      :open="Boolean(pendingMode)"
      :title="pendingMode ? $t(`leads.contact_mode.bulk_title_${pluralKey(bulkCount)}`, { count: bulkCount, mode: contactModeLabel(pendingMode) }) : ''"
      :message="pendingMode ? contactModeEffect(pendingMode, sameMode) : ''"
      :confirm-label="$t('leads.contact_mode.confirm')"
      :cancel-label="$t('common.cancel')"
      confirm-testid="companies-mode-confirm"
      @confirm="setMode"
      @cancel="pendingMode = null"
    />
    <template #footer>
      <Pagination :page="page" :pages="pages" :disabled="loading" @update:page="setFilter('page', String($event))" />
    </template>
  </PageLayout>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { listBoardOptions } from "@/utils/leadsLabels";
import { useRoute, useRouter } from "vue-router";
import { t } from "@/i18n";
import {
  GET_AssignableUsers,
  GET_Attributes,
  GET_Companies,
  GET_Funnel,
  GET_RetentionNextBatch,
  GET_Stages,
  POST_AssignOwner,
  POST_CompaniesAttribute,
  POST_CompaniesContactMode,
} from "@/api/leads/api";
import { notifyApiError } from "@/composables/useNotify";
import { useIsDesktop } from "@/composables/useIsDesktop";
import { useOwnerFilter } from "@/composables/useOwnerFilter";
import { usePageReadonly } from "@/composables/useReadonly";
import { useSearchDebounce } from "@/composables/useSearchDebounce";
import { UNKNOWN_LEAD_TYPE, useLeadTypesStore } from "@/stores/leadTypes";
import { useMuninStore } from "@/stores/munin";
import { useNotifyStore } from "@/stores/notify";
import { formatRelative } from "@/utils/format";
import { bulkAnswer } from "@/utils/leadsBulk";
import { SEGMENT_TONES, outboundOn, stageTone } from "@/utils/leadsOutbound";
import { contactModeEffect, contactModeLabel, contactModeOn, contactModeOptions, contactModeTone, hasContactMode } from "@/utils/contactMode";
import { pluralKey } from "@/utils/plural";
import CompanyAttributeDialog from "./CompanyAttributeDialog.vue";
import OwnerFallbackNote from "./OwnerFallbackNote.vue";
import RetentionNotice from "./RetentionNotice.vue";
import PhoneNumber from "./PhoneNumber.vue";
import { fieldsFromDefinitions, formatValue } from "./customFields";

// Companies (ux/screens/companies.md): the full list, every filter, the sort and the page in the URL, served by the
// API page by page. leads >= 0.5.0 adds owner, score, origin, custom-field columns and filters, and bulk assign
// and bulk "Set attribute".
const PAGE_SIZE = 20;
const OWNERS = ["me", "none", "all"];
const OWNER_LABELS = { me: "mine", none: "unassigned", all: "all" };
const OWNER_TESTIDS = { me: "mine", none: "none", all: "all" };
const SEGMENTS = ["S1", "S2", "S3", "S4"].map((value) => ({ value, label: value }));
// DataTable column → the API's sort key (the allowlist; other headers do not sort).
const SORTS = { last_activity: "last_activity_at", score: "score_points", owner: "owner__username" };
const DEFAULT_SORT = "-last_activity_at";

const route = useRoute();
const router = useRouter();
const notify = useNotifyStore();
const leadTypes = useLeadTypesStore();
const isDesktop = useIsDesktop();
const readonly = usePageReadonly();
const crm = computed(() => outboundOn(useMuninStore(), "leads"));
const bulkOn = computed(() => crm.value && !readonly.value);
const { search, debouncedFetch } = useSearchDebounce();
const table = ref(null);
const companies = ref([]);
const count = ref(0);
const loading = ref(true);
const selected = ref([]);
const stages = ref([]);
const origins = ref([]);
const users = ref([]);
const definitions = ref([]);
const retention = ref(null); // F12: `GET retention/next-batch/`, null on a backend without retention
const attributeField = ref(null);

const owners = useOwnerFilter("companies", readonly);
const query = computed(() => ({ owner: crm.value ? owners.ownerDefault.value : "all", ...route.query }));
const page = computed(() => Number(query.value.page) || 1);
const pages = computed(() => Math.max(1, Math.ceil(count.value / PAGE_SIZE)));
const FILTER_KEYS = ["stage", "segment", "origin", "lead_type", "has_reply", "do_not_contact", "contact_mode", "has_phone", "retention_due", "draft_waiting", "search"];
const narrowed = computed(() => Object.keys(route.query).some((key) => FILTER_KEYS.includes(key) || key.startsWith("attr.")));
const filtered = computed(() => narrowed.value || query.value.owner !== "all");
const activeFilters = computed(() => Object.keys(route.query).filter((key) => key !== "owner" && key !== "page" && key !== "sort" && key !== "search").length);

const attrParam = (field) => `attr.${field.key}`;
const attributeFields = computed(() => fieldsFromDefinitions(definitions.value));
const listFields = computed(() => fieldsFromDefinitions(definitions.value.filter((definition) => definition.show_in_list)));
const stageOptions = computed(() => stages.value.map((stage) => ({ value: stage.key, label: stage.label })));
const typeOptions = computed(() => leadTypes.active.map((type) => ({ value: type.code, label: type.label })));
const originOptions = computed(() => origins.value.filter(Boolean).map((origin) => ({ value: origin, label: origin })));
const viewOptions = computed(listBoardOptions);
// F1 / F3 (leads with contact modes): its facts list `contact_mode`, or a row carries it — then the mode column, the
// mode and phone filters and the bulk change are there; the phone column wherever a row has a number.
const factsHaveMode = ref(false);
const modeOn = computed(() => factsHaveMode.value || companies.value.some(hasContactMode));
const modeOptions = contactModeOptions();
const pickedModes = computed(() => (query.value.contact_mode || "").split(",").filter(Boolean));

const pageActions = computed(() =>
  [
    isDesktop.value && { key: "import", label: t("leads.companies.import"), role: "secondary", testid: "companies-import", onClick: () => router.push({ name: "LeadsImport" }) },
    { key: "add", label: t("leads.companies.add"), role: "primary", testid: "companies-add", onClick: () => router.push({ name: "LeadsCompanyNew" }) },
  ].filter(Boolean)
);
// A column nobody filled on this page is not drawn (a column of dashes names nothing).
const filled = (read) => companies.value.some((company) => ![null, undefined, ""].includes(read(company)));
const columns = computed(() =>
  [
    { key: "name", label: t("leads.companies.col_company"), width: "1fr", truncate: false },
    { key: "stage", label: t("leads.companies.stage"), width: "max-content" },
    modeOn.value && { key: "contact_mode", label: t("leads.contact_mode.title"), width: "max-content", priority: 2, mobile: "sub" },
    filled((company) => company.phone) && { key: "phone", label: t("leads.companies.col_phone"), width: "max-content", truncate: false, mobile: "sub" },
    crm.value && { key: "owner", label: t("leads.companies.col_owner"), priority: 2, sortable: true },
    crm.value && filled((company) => company.score_segment) && { key: "score", label: t("leads.companies.col_score"), numeric: true, priority: 3, sortable: true },
    { key: "last_activity", label: t("leads.companies.col_last_activity"), priority: 2, sortable: true },
    crm.value && filled((company) => company.origin) && { key: "origin", label: t("leads.companies.origin"), priority: 3 },
    { key: "lead_type", label: t("leads.companies.lead_type"), width: "max-content", truncate: false, priority: 3 },
    ...(crm.value ? listFields.value.filter((field) => filled((company) => company.attributes?.[field.key])).map((field) => ({ key: attrParam(field), label: field.label, priority: 3 })) : []),
  ].filter(Boolean)
);
const rows = computed(() =>
  companies.value.map((company) => ({
    ...company,
    last_activity: formatRelative(company.last_activity_at),
    lead_type_code: company.lead_type,
    // the column names the type already: a company without one reads "Unknown", muted
    lead_type: knownType(company.lead_type) ? leadTypes.label(company.lead_type) : t("leads.companies.type_unknown"),
    ...Object.fromEntries(listFields.value.map((field) => [attrParam(field), formatValue(field, company.attributes?.[field.key])])),
  }))
);
const rowAttrs = (row) => ({ "data-testid": "companies-item", "data-company": row.id });
const bulkActions = computed(() => [
  {
    key: "assign",
    labelKey: "leads.companies.assign",
    testid: "companies-assign",
    options: [{ value: "none", label: t("leads.companies.unassigned") }, ...users.value.map((user) => ({ value: String(user.id), label: ownerName(user) }))],
  },
  modeOn.value && { key: "contact_mode", labelKey: "leads.contact_mode.bulk", testid: "companies-set-mode", options: modeOptions },
  attributeFields.value.length && {
    key: "attribute",
    labelKey: "leads.companies.set_attribute",
    testid: "companies-set-attribute",
    options: attributeFields.value.map((field) => ({ value: field.key, label: field.label })),
  },
].filter(Boolean));

const knownType = (code) => Boolean(code) && code !== UNKNOWN_LEAD_TYPE;
const ownerName = (owner) => (owner ? owner.name || owner.username : t("leads.companies.unassigned"));

// The URL is the state: every change replaces the query (page back to 1 unless the page itself changed).
function setFilter(key, value) {
  const next = { ...route.query, [key]: value || undefined };
  if (key !== "page") delete next.page;
  router.replace({ query: next });
}

function pickOwner(key) {
  owners.remember(key);
  setFilter("owner", key);
}

const setFlag = (key, on) => setFilter(key, on ? "true" : undefined);
const applySearch = () => setFilter("search", search.value.trim());
const clearFilters = () => router.replace({ query: crm.value ? { owner: "all" } : {} });
const openBoard = (value) => value === "board" && router.push({ name: "LeadsBoard" });
const openCompany = (row) => router.push({ name: "LeadsThread", params: { id: row.id } });

function sortBy({ key, direction }) {
  const field = SORTS[key];
  setFilter("sort", field && direction ? `${direction === "desc" ? "-" : ""}${field}` : undefined);
}

function params() {
  const { owner, ...rest } = query.value;
  return { ...rest, ...(owner === "all" ? {} : { owner }), sort: rest.sort || DEFAULT_SORT, page: page.value, page_size: PAGE_SIZE };
}

async function load() {
  loading.value = true;
  try {
    const { data } = await GET_Companies(params());
    if (crm.value && owners.fallBack(!data.results.length, narrowed.value)) return await load(); // the loader stays up
    companies.value = data.results;
    count.value = data.count ?? data.results.length;
  } catch (err) {
    notifyApiError(notify, err, t("leads.companies.load_error"));
  } finally {
    loading.value = false;
  }
}

// Filter options; each one only adds to the page, a failure leaves its filter empty.
async function loadOptions() {
  const extras = crm.value ? [GET_Attributes("company"), GET_Funnel({}), GET_AssignableUsers(), GET_RetentionNextBatch()] : [];
  const [stageRes, , attrs, funnel, people, batch] = await Promise.allSettled([GET_Stages(), leadTypes.load(), ...extras]);
  if (batch?.status === "fulfilled" && batch.value.data?.date) retention.value = batch.value.data;
  if (crm.value) factsHaveMode.value = await contactModeOn();
  if (stageRes.status === "fulfilled") stages.value = stageRes.value.data.results;
  if (attrs?.status === "fulfilled") definitions.value = attrs.value.data.results;
  if (funnel?.status === "fulfilled") origins.value = funnel.value.data.origins.map((row) => row.origin);
  if (people?.status === "fulfilled") users.value = people.value;
}

function clearSelection() {
  table.value?.clearSelection();
  selected.value = [];
  allMatching.value = false;
}

// 00015 T2: a ticked page offers every company that matches the filters (bulk by filter came to leads with the contact
// modes: an older one takes ids only, so it gets no offer); the bulk calls then name the filter, the
// count the user saw and the selection's token, and the API refuses (409 `count_changed` / `selection_changed`) when
// the list no longer is that selection.
const allMatching = ref(false);
const selectionToken = ref(null);

// Picking every match reads the token once (32 hex; null over 5000 matches) with the count it stands for.
async function pickAllMatching(on) {
  allMatching.value = on;
  selectionToken.value = null;
  if (!on) return;
  try {
    const { data } = await GET_Companies({ ...params(), page: 1, page_size: 1, selection_token: 1 });
    selectionToken.value = data.selection_token ?? null;
    count.value = data.count ?? count.value;
  } catch (err) {
    allMatching.value = false;
    notifyApiError(notify, err, t("leads.companies.load_error"));
  }
}
const bulkCount = computed(() => (allMatching.value ? count.value : selected.value.length));

function select(rows) {
  selected.value = rows;
  allMatching.value = false;
}

function bulkTarget() {
  if (!allMatching.value) return selected.value.map((row) => row.id);
  const filter = params();
  ["sort", "page", "page_size"].forEach((key) => delete filter[key]);
  return { filter, expected_count: count.value, ...(selectionToken.value ? { expected_token: selectionToken.value } : {}) };
}

// A refused bulk call: the list changed under a select-all (409 `count_changed`, nothing changed) reads the list again
// and says how many match now; anything else is an error.
async function bulkFailed(err) {
  if (!allMatching.value || (err?.httpStatus ?? err?.response?.status) !== 409) return notifyApiError(notify, err, t("leads.common.error"));
  await load();
  await pickAllMatching(true); // still every match, at the new count and token: the next try is against them
  notify.spawnNotification({ msg: t("leads.companies.bulk_changed", { count: count.value }), type: "warning" });
}

// One bulk call at a time: the bar holds its actions and says it works (a mode switch on thousands of rows takes a
// while); the answer names the changed rows and the selected ones that already were so (`skipped`); the ones it
// could not change (`failed` ids) stay offered for a Retry by id.
const bulkBusy = ref(false);
const retry = ref(null); // { ids, call, answer } of the last call's failed companies
async function runBulk(call, answer, target = bulkTarget()) {
  if (bulkBusy.value) return;
  bulkBusy.value = true;
  retry.value = null;
  try {
    const { data } = await call(target);
    const done = bulkAnswer({ ...answer, done: data.updated });
    const skipped = data.skipped ? ` ${t("leads.companies.bulk_skipped", { count: data.skipped })}` : "";
    const failed = data.failed || [];
    if (failed.length) retry.value = { ids: failed, call, answer };
    notify.spawnNotification({ msg: done.msg + skipped, type: failed.length ? "warning" : done.type });
    clearSelection();
    await load();
    return true;
  } catch (err) {
    await bulkFailed(err);
    return false;
  } finally {
    bulkBusy.value = false;
  }
}

const retryFailed = () => runBulk(retry.value.call, retry.value.answer, retry.value.ids);

function onBulk(key, value) {
  if (key === "attribute") return (attributeField.value = attributeFields.value.find((field) => field.key === value));
  if (key === "contact_mode") return (pendingMode.value = value);
  return assign(value);
}

// F1 "Change contact mode": confirmed with what it does (the selection's one current mode, else both sides named);
// `updated` leaves out the companies already in that mode.
const pendingMode = ref(null);
const sameMode = computed(() => {
  if (allMatching.value) return null; // rows of other pages: their modes are not known here
  const modes = new Set(selected.value.map((row) => row.contact_mode));
  return modes.size === 1 ? [...modes][0] : null;
});

async function setMode() {
  const mode = pendingMode.value;
  pendingMode.value = null;
  await runBulk((target) => POST_CompaniesContactMode(target, mode), { doneKey: "leads.contact_mode.bulk_done", params: { mode: contactModeLabel(mode) } });
}

// "Set attribute": the dialog hands the value up (null clears it); one call for the whole selection.
async function setAttribute(value) {
  const field = attributeField.value;
  const doneKey = value === null ? "leads.companies.attribute_cleared" : "leads.companies.attribute_set";
  if (await runBulk((target) => POST_CompaniesAttribute(target, field.key, value), { doneKey, params: { name: field.label } })) attributeField.value = null;
}

async function assign(value) {
  const owner = value === "none" ? null : Number(value);
  const name = owner ? ownerName(users.value.find((user) => user.id === owner)) : t("leads.companies.unassigned");
  // all or nothing: the API refuses the whole batch (409/400) or changes it; `updated` leaves out the unchanged owners
  await runBulk((target) => POST_AssignOwner(target, owner), { doneKey: "leads.companies.assigned", params: { name } });
}

// Only a query change of this page reloads it (a click to a card changes the route before the list unmounts).
watch(() => route.query, () => route.name === "LeadsCompanies" && load());
onMounted(() => {
  search.value = route.query.search || "";
  load();
  loadOptions();
});
</script>
