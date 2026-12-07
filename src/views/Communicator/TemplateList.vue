<template>
  <PageLayout data-testid="communicator-templates">
    <template #header>
      <!-- T9 (walk 4): why there is no Add -->
      <PageHeader :title="$t('nav.communicator_sequences')" :description="$t('communicator.templates.description')" :crumbs="[]">
        <template #tabs>
          <RouteTabs :tabs="OUTREACH_SEQUENCES_TABS" />
        </template>
      </PageHeader>
    </template>
    <div v-bind="tabPanel">
      <!-- C-13: the whole row opens the template; the key stays a link for the keyboard -->
      <DataTable
        :columns="columns"
        :rows="rows"
        row-key="id"
        :row-attrs="() => ({ 'data-testid': 'template-row' })"
        :empty-text="$t('communicator.templates.empty')"
        empty-size="md"
        @row-click="open"
      >
        <template #cell-key="{ row }">
          <router-link class="t-accent" :to="editRoute(row)" @click.stop>{{ row.key }}</router-link>
        </template>
        <template #cell-audience="{ row }">
          <span data-testid="template-audience">{{ row.audience ? leadTypes.label(row.audience) : $t("communicator.template.audience_all") }}</span>
        </template>
        <template #cell-is_active="{ row }">
          <StatusBadge v-if="row.is_active" tone="positive" size="sm" :label="$t('communicator.template.is_active')" />
        </template>
      </DataTable>
    </div>
  </PageLayout>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { t, uiLocale } from "@/i18n";
import { GET_Templates } from "@/api/communicator/api";
import { useLeadTypesStore } from "@/stores/leadTypes";
import { useMuninStore } from "@/stores/munin";
import { templateKindLabel } from "@/utils/leadsLabels";
import RouteTabs from "@/components/Navigation/RouteTabs.vue";
import { OUTREACH_SEQUENCES_TABS, routeTabPanel } from "@/components/Navigation/nav-routes";

const tabPanel = routeTabPanel(OUTREACH_SEQUENCES_TABS, "CommunicatorTemplates");

const columns = [
  { key: "key", label: t("communicator.template.key"), width: "1.5fr", truncate: true },
  { key: "kindText", label: t("communicator.template.kind"), width: "max-content" },
  { key: "languageText", label: t("communicator.template.language"), width: "max-content", priority: 2 },
  { key: "audience", label: t("communicator.template.audience"), width: "1fr", truncate: true, priority: 2 },
  { key: "is_active", label: t("communicator.template.is_active"), width: "max-content" },
];

const router = useRouter();
const templates = ref([]);
const leadTypes = useLeadTypesStore();
// N25: the language by its name in the UI language ("Polish" / "Polski"), the code when the browser has no name for it.
const languageNames = new Intl.DisplayNames([uiLocale()], { type: "language" });
const languageText = (code) => {
  const name = (code && languageNames.of(code)) || code || "";
  return name.charAt(0).toUpperCase() + name.slice(1);
};
const rows = computed(() => templates.value.map((tpl) => ({ ...tpl, kindText: templateKindLabel(tpl.kind), languageText: languageText(tpl.language) })));

const editRoute = (row) => ({ name: "CommunicatorTemplateEdit", params: { id: row.id } });
const open = (row) => router.push(editRoute(row));

onMounted(async () => {
  if (useMuninStore().isModuleEnabled("leads")) leadTypes.load();
  templates.value = (await GET_Templates()).data.results;
});
</script>
