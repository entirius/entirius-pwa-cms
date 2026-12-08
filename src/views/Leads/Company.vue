<template>
  <!-- One card on a phone and at a desk (ux/screens/company-card.md); a phone opens it on History -->
  <PageLayout data-testid="company-card">
    <template #header>
      <PageHeader :title="company?.name || $t('leads.company.title')" wrap-title :back="goBack">
        <template v-if="company" #meta>
          <span class="t-muted" data-testid="company-domain">{{ company.domain }}</span>
          <span class="visually-hidden" data-testid="thread-company">{{ company.name }}</span>
          <StatusBadge
            v-if="company.do_not_contact"
            tone="negative"
            :label="$t('leads.company.do_not_contact')"
            data-testid="company-dnc-badge"
          />
        </template>
        <template v-if="company" #actions>
          <CompanyActions :company="company" @changed="reload" @compose="composeOpen = true" />
        </template>
      </PageHeader>
    </template>
    <EmptyState v-if="loadError" icon="empty" size="md" :title="loadError" data-testid="company-load-error">
      <router-link class="t-accent" :to="{ name: 'LeadsCompanies' }">{{ $t("leads.companies.title") }}</router-link>
    </EmptyState>
    <Loader v-else-if="!company" block />
    <template v-else>
      <AiToolboxHint />
      <!-- below the title, not in its row: the labelled selects have their own line, so no label sits on the domain -->
      <div class="company__selects" data-testid="company-selects">
        <BasicSelect
          class="company__select"
          :model-value="company.stage.key"
          :options="stageOptions"
          :floating-label="$t('leads.company.stage')"
          :aria-label="$t('leads.company.stage')"
          :disabled="readonly"
          data-testid="company-stage"
          @update:model-value="transition"
        />
        <BasicSelect
          class="company__select"
          :model-value="company.lead_type"
          :options="typeOptions"
          :floating-label="$t('leads.company.type')"
          :aria-label="$t('leads.company.type')"
          :disabled="readonly"
          data-testid="company-lead-type"
          @update:model-value="retype"
        />
        <!-- F1: who works the company; a change says what it does to the automation first -->
        <BasicSelect
          v-if="hasContactMode(company)"
          class="company__select"
          :model-value="company.contact_mode"
          :options="modeOptions"
          :floating-label="$t('leads.contact_mode.title')"
          :aria-label="$t('leads.contact_mode.title')"
          :disabled="readonly"
          data-testid="company-contact-mode"
          @update:model-value="askMode"
        />
      </div>
      <ConfirmDialog
        :open="Boolean(pendingMode)"
        :title="pendingMode ? $t('leads.contact_mode.confirm_title', { mode: contactModeLabel(pendingMode) }) : ''"
        :message="pendingMode ? contactModeEffect(pendingMode, company.contact_mode) : ''"
        :confirm-label="$t('leads.contact_mode.confirm')"
        :cancel-label="$t('common.cancel')"
        confirm-testid="company-contact-mode-confirm"
        @confirm="changeMode"
        @cancel="pendingMode = null"
      />
      <BasicTabs class="company__tabs" wrap id-prefix="company" :options="tabOptions" :model-value="tab" @update:model-value="openTab" />
      <div :id="`company-panel-${tab}`" class="company__panel" role="tabpanel" :aria-labelledby="`company-tab-${tab}`">
        <section v-if="tab === 'overview'" class="flex-column gap-8">
          <CompanyDetails v-if="crm" :company="company" :fields="fields" @saved="company = $event" />
          <IntelTab :key="`audit-${company.id}`" :company="company" />
          <ScoreCard v-if="crm" :key="`score-${company.id}`" :company="company" />
          <OverviewTab :company="company" />
          <IntelCard :context="company" expanded />
        </section>
        <DealsTab v-else-if="tab === 'deals'" :key="company.id" :company="company" />
        <ContactsTab v-else-if="tab === 'contacts'" :company="company" @changed="reload" />
        <ReadonlyArea v-else-if="tab === 'tasks'" :area="AREAS.TODO_TASKS">
          <TasksTab :key="company.id" :company="company" @count="taskCount = $event" @changed="reload" />
        </ReadonlyArea>
        <section v-else class="flex-column gap-6">
          <Thread :refresh="company" @changed="reload" />
          <ul v-if="company.activities.length" class="company__events flex-column gap-2 m-0" data-testid="company-events">
            <li v-for="activity in company.activities" :key="activity.id" data-testid="timeline-event">
              <span class="t-muted">{{ formatTime(activity.created_at) }}</span> {{ activityText(activity) }}
              <span class="t-muted" data-testid="timeline-actor">· {{ activityActor(activity.actor) }}</span>
            </li>
          </ul>
        </section>
      </div>
      <ComposeDialog v-if="crm" v-model:open="composeOpen" :company="company" @sent="reload" />
    </template>
  </PageLayout>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { t } from "@/i18n";
import { goBackTo } from "@/composables/useNav";
import { GET_Attributes, GET_Company, GET_Stages, PATCH_Company, POST_Transition } from "@/api/leads/api";
import { extractApiMessage } from "@/composables/useFormErrors";
import { useIsDesktop } from "@/composables/useIsDesktop";
import { ReadonlyArea, usePageReadonly } from "@/composables/useReadonly";
import { AREAS } from "@/configs/areas";
import { useAccessStore } from "@/stores/access";
import { useMuninStore } from "@/stores/munin";
import { activityActor, activityText } from "@/utils/leadsLabels";
import { outboundOn } from "@/utils/leadsOutbound";
import { contactModeEffect, contactModeLabel, contactModeOptions, hasContactMode } from "@/utils/contactMode";
import { formatTime } from "@/utils/leadsTime";
import { companySubjectRef } from "@/utils/subjectRef";
import { GET_Tasks } from "@/api/todo/api";
import { useLeadTypesStore } from "@/stores/leadTypes";
import { useNotifyStore } from "@/stores/notify";
import AiToolboxHint from "@/components/ConfigHealth/AiToolboxHint.vue";
import CompanyActions from "./CompanyActions.vue";
import CompanyDetails from "./CompanyDetails.vue";
import ComposeDialog from "./ComposeDialog.vue";
import { fieldsFromDefinitions } from "./customFields";
import ScoreCard from "./ScoreCard.vue";
import DealsTab from "./tabs/DealsTab.vue";
import TasksTab from "./tabs/TasksTab.vue";
import Thread from "./Thread.vue";
import ContactsTab from "./tabs/ContactsTab.vue";
import IntelCard from "./IntelCard.vue";
import IntelTab from "./tabs/IntelTab.vue";
import OverviewTab from "./tabs/OverviewTab.vue";

// Company card: the page frame (name as H1, domain, stage and lead-type selects in the meta, actions), the tabs. Leads
// CRM (leads >= 0.5.0): Details and Score on Overview, Tasks (django-todo), Write mail; History = the mail thread and
// the company's events; Deals (its deals, Open deal). Intel sits on Overview below the company data; an old
// `?tab=intel` link opens Overview (TAB_ALIASES).
const TABS = ["overview", "timeline", "deals", "tasks", "contacts"];
const TAB_ALIASES = { intel: "overview" };
const route = useRoute();
const router = useRouter();
const notify = useNotifyStore();
const isDesktop = useIsDesktop();
const company = ref(null);
const loadError = ref("");
const stages = ref([]);
const leadTypes = useLeadTypesStore();
// The active types, plus the company's own type when it was deactivated since (it still reads, it is not offered).
const typeOptions = computed(() => {
  const code = company.value?.lead_type;
  const own = code && code !== "UNKNOWN" && !leadTypes.active.some((type) => type.code === code);
  const types = own ? [...leadTypes.active, { code, label: leadTypes.label(code) }] : leadTypes.active;
  return [
    { value: "UNKNOWN", label: t("leads.lead_types.unknown") },
    ...types.map((type) => ({ value: type.code, label: type.label })),
  ];
});
const stageOptions = computed(() => stages.value.map((stage) => ({ value: stage.key, label: stage.label })));

const munin = useMuninStore();
const access = useAccessStore();
const readonly = usePageReadonly();
const crm = computed(() => outboundOn(munin, "leads"));
const tasksOn = computed(() => crm.value && munin.isModuleInstalled("todo") && access.can(AREAS.TODO_TASKS));
const definitions = ref([]);
const fields = computed(() => fieldsFromDefinitions(definitions.value));
const composeOpen = ref(false);
const taskCount = ref(null);
const TAB_GATES = { tasks: () => tasksOn.value, deals: () => crm.value };
const tabs = computed(() => TABS.filter((value) => TAB_GATES[value]?.() ?? true));
const tabCount = (value) =>
  ({ tasks: taskCount.value, deals: company.value?.deals?.open ?? null })[value] ?? null;
const tab = computed(() => {
  const asked = TAB_ALIASES[route.query.tab] || route.query.tab;
  if (tabs.value.includes(asked)) return asked;
  return isDesktop.value ? "overview" : "timeline";
});
const tabOptions = computed(() =>
  tabs.value.map((value) => ({
    value,
    label: t(`leads.company.tabs.${value}`),
    count: tabCount(value),
    testid: `company-tab-${value}`,
  }))
);

// Back goes where the person came from (Today, an Inbox row, a deal); a card opened by URL has no such place.
function goBack() {
  goBackTo(router, { name: "LeadsCompanies" }, { fromAnywhere: true });
}

function openTab(value) {
  router.replace({ query: { ...route.query, tab: value } });
}

// Every open() numbers the card (plan 61c): an answer of an earlier open — another company, or this one opened again
// meanwhile — is dropped, so it never shows or acts under the URL the user is on now.
let opened = 0;
const isCurrent = (opening) => opening === opened;

async function load() {
  const opening = opened;
  const [companyRes, stageRes] = await Promise.all([GET_Company(route.params.id), GET_Stages(), leadTypes.load()]);
  if (!isCurrent(opening)) return;
  company.value = companyRes.data;
  stages.value = stageRes.data.results;
  if (crm.value) loadFields();
  if (tasksOn.value) countTasks();
}

// The Tasks tab's badge: the open tasks of the company (one row asked, the count read).
async function countTasks() {
  try {
    taskCount.value = (await GET_Tasks({ subject_ref: companySubjectRef(route.params.id), status: "open", page_size: 1 })).data.count;
  } catch {
    taskCount.value = null;
  }
}

// Custom field definitions: without them the Details card shows owner and origin only.
async function loadFields() {
  try {
    definitions.value = (await GET_Attributes("company")).data.results;
  } catch {
    definitions.value = [];
  }
}

// A reload of the open card (after an action or a refused change): a failure leaves the card as it was and says the
// card could not be refreshed — the action itself went through.
async function reload() {
  const opening = opened;
  try {
    await load();
  } catch (err) {
    if (!isCurrent(opening)) return;
    notify.spawnNotification({ msg: extractApiMessage(err, t("leads.company.refresh_failed")), type: "negative" });
  }
}

// A stage move or a type change: its answer replaces the card while the card is still open; a refusal reloads it.
async function change(request, failedMessage) {
  const opening = opened;
  try {
    const { data } = await request();
    if (isCurrent(opening)) company.value = data;
  } catch (err) {
    if (!isCurrent(opening)) return;
    notify.spawnNotification({ msg: extractApiMessage(err, failedMessage), type: "negative" });
    await reload();
  }
}

function transition(stageKey) {
  if (stageKey === company.value.stage.key) return; // the current stage picked again: no move
  return change(() => POST_Transition(company.value.id, stageKey), t("leads.board.move_failed"));
}

// F1: the contact mode changes after the confirmation (to AI the company enters the mail queue, away from AI its
// automation stops); the answer replaces the card, its timeline says what happened.
const modeOptions = contactModeOptions({ describe: true });
const pendingMode = ref(null);

function askMode(mode) {
  if (mode !== company.value.contact_mode) pendingMode.value = mode;
}

function changeMode() {
  const mode = pendingMode.value;
  pendingMode.value = null;
  return change(() => PATCH_Company(company.value.id, { contact_mode: mode }), t("leads.review.error"));
}

function retype(code) {
  if (code === company.value.lead_type) return;
  return change(() => PATCH_Company(company.value.id, { lead_type: code }), t("leads.review.error"));
}

// The header stands while the card loads and when it fails; only its actions wait for the company.
// Another company: the previous one's card and header actions go until the new one arrives.
async function open() {
  const opening = ++opened;
  company.value = null;
  loadError.value = "";
  // 00015 T4: an address that is no company id (`/crm/companies/abc`) is a missing company, not a failed action
  if (!/^\d+$/.test(String(route.params.id))) {
    loadError.value = t("leads.company.not_found");
    return;
  }
  try {
    await load();
  } catch (err) {
    if (!isCurrent(opening)) return;
    loadError.value = (err?.httpStatus ?? err?.response?.status) === 404 ? t("leads.company.not_found") : extractApiMessage(err, t("leads.review.error"));
  }
}

watch(
  () => route.params.id,
  (id) => {
    taskCount.value = null;
    if (id) open();
  },
  { immediate: true }
);
</script>

<style scoped>
.company__selects {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-5);
  padding-top: var(--space-4);
  margin-bottom: var(--space-4);
}
.company__select {
  flex: 1 1 10rem;
  max-width: 14rem;
}
/* A narrow phone (480 px has no breakpoint mixin: written out) stacks the two selects at full width: side by side
   they would cut the status and type names. */
@media (max-width: 479px) {
  .company__select {
    flex-basis: 100%;
    max-width: none;
  }
}
/* The tabs wrap onto a second line instead of running past the edge (no hidden Deals / Intel) */
.company__tabs {
  margin-bottom: var(--space-6);
}
.company__panel {
  min-width: 0;
}
.company__events {
  padding-left: var(--space-4);
}
</style>
