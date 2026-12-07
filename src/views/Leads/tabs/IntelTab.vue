<template>
  <!-- the site audit, a card of the Overview right below Details -->
  <BasicCard :title="$t('leads.intel.audit_title')" gap data-testid="company-intel">
    <EmptyState v-if="!audit" icon="empty" size="sm" :title="$t('leads.intel.no_audit')" data-testid="intel-no-audit" />
    <template v-else>
      <p class="m-0">{{ $t("leads.intel.audit_status") }}: <strong data-testid="intel-audit-status">{{ label("status", audit.status) }}</strong></p>
      <DataTable :columns="columns" :rows="scoreRows" row-key="strategy" data-testid="intel-scores">
        <template #cell-score="{ row }">
          <span :data-testid="`intel-score-${row.strategy}`">{{ row.score }}</span>
        </template>
      </DataTable>
      <h3 class="fs-400 fw-600 m-0">{{ $t("leads.intel.sources") }}</h3>
      <ul class="intel__sources m-0">
        <li v-for="report in audit.reports" :key="report.source" data-testid="intel-source">
          {{ label("source_names", report.source) }} — {{ label("status", report.status) }}
        </li>
      </ul>
    </template>
  </BasicCard>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { t } from "@/i18n";
import { GET_LatestAudit } from "@/api/siteintel/api";
import { AREAS } from "@/configs/areas";
import { useAccessStore } from "@/stores/access";
import { useMuninStore } from "@/stores/munin";

// The latest site audit of the company: its status, lighthouse performance per strategy and every source.
const props = defineProps({ company: { type: Object, required: true } });
const audit = ref(null);

const strategies = computed(() => {
  const lighthouse = audit.value?.reports.find((report) => report.source === "lighthouse");
  return lighthouse?.processed?.strategies || {};
});

const columns = computed(() => [
  { key: "label", label: t("leads.intel.test"), width: "1fr" },
  { key: "score", label: t("leads.intel.score"), width: "max-content", numeric: true },
]);
const scoreRows = computed(() =>
  Object.entries(strategies.value).map(([strategy, summary]) => ({
    strategy,
    label: t(`leads.intel.strategy.${strategy}`),
    score: scoreText(summary),
  }))
);

// django-siteintel values (audit and report statuses, source names) read in the UI language; a new value shows as is.
function label(group, value) {
  const key = `leads.intel.${group}.${value}`;
  const text = t(key);
  return text === key ? value : text;
}

function scoreText(summary) {
  const score = summary?.scores?.performance;
  return typeof score === "number" ? `${Math.round(score * 100)} / 100` : t("leads.intel.unavailable");
}

// Part of the Overview, opened with every card: no siteintel, no read on the audits (the client would toast the
// refusal) or a failed call reads as "no audit".
onMounted(async () => {
  if (!useMuninStore().isModuleEnabled("siteintel") || !useAccessStore().can(AREAS.SITEINTEL_AUDITS)) return;
  try {
    audit.value = await GET_LatestAudit(props.company.domain);
  } catch {
    audit.value = null;
  }
});
</script>

<style scoped>
.intel__sources {
  padding-left: var(--space-4);
}
</style>
