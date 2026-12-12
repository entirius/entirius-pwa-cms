<template>
  <PageLayout data-testid="communicator-template-edit">
    <template v-if="loaded" #header>
      <PageHeader :title="form.key" :back="{ name: 'CommunicatorTemplates' }">
        <template #actions>
          <ActionBar :actions="headerActions" />
        </template>
        <template #tabs>
          <BasicTabs id-prefix="template" :options="tabOptions" :model-value="tab" @update:model-value="openTab" />
        </template>
      </PageHeader>
    </template>
    <!-- The form stays mounted on every tab: the workbench drafts on its unsaved values, Save submits it from any tab -->
    <form
      v-if="loaded"
      v-show="tab === 'template'"
      :id="FORM_ID"
      class="template-form flex-column gap-4"
      role="tabpanel"
      aria-labelledby="template-tab-template"
      @submit.prevent="save"
      @invalid.capture="showRefusal"
    >
      <BasicCard :title="$t('communicator.template.title')" gap>
        <AiToolboxHint v-if="form.kind === 'ai_prompt'" />
        <div class="form-grid">
          <FormField :label="$t('communicator.template.kind')">
            <BasicSelect v-model="form.kind" :options="kindOptions" data-testid="template-kind" />
          </FormField>
          <FormField :label="$t('communicator.template.language')" required>
            <BasicInput v-model="form.language" :maxlength="2" data-testid="template-language" />
          </FormField>
          <!-- the lead type this variant is for (audience cascade); without leads the value travels back unchanged -->
          <FormField v-if="hasLeads" :label="$t('communicator.template.audience')" :hint="$t('communicator.template.audience_help')">
            <BasicSelect v-model="form.audience" :options="audienceOptions" data-testid="template-audience" />
          </FormField>
          <FormField :label="$t('communicator.template.model')">
            <BasicSelect v-model="form.model" :options="modelOptions" :disabled="!configHealth.aiUsable" data-testid="template-model" />
          </FormField>
          <FormField class="form-grid__wide" :label="$t('communicator.template.subject')">
            <BasicInput v-model="form.subject" :maxlength="255" data-testid="template-subject" />
          </FormField>
          <FormField class="form-grid__wide" :label="$t('communicator.template.body')" required>
            <BasicTextarea v-model="form.body" :rows="10" data-testid="template-body" />
          </FormField>
          <FormField class="form-grid__wide" :label="$t('communicator.template.json_schema')">
            <BasicTextarea v-model="schemaText" :rows="6" data-testid="template-schema" />
          </FormField>
        </div>
        <p v-if="schemaError" class="t-negative m-0" role="alert" data-testid="template-schema-error">{{ schemaError }}</p>
        <BasicCheckbox v-model="form.requires_legal_footer">{{ $t("communicator.template.requires_legal_footer") }}</BasicCheckbox>
        <BasicCheckbox v-model="form.is_active">{{ $t("communicator.template.is_active") }}</BasicCheckbox>
        <p class="t-muted m-0" data-testid="template-auto-approve">
          {{ $t("communicator.template.auto_approve") }}: {{ form.auto_approve ? "✓" : "✗" }} — {{ $t("communicator.template.grappelli") }}
        </p>
      </BasicCard>
      <p v-if="error" class="t-negative m-0" role="alert">{{ error }}</p>
    </form>
    <div v-if="loaded && visited.has('workbench')" v-show="tab === 'workbench'" id="template-panel-workbench" role="tabpanel" aria-labelledby="template-tab-workbench">
      <TemplateWorkbench :template-id="templateId" :draft="draft" :saved="savedVersion" :company-mode="companyMode" :blocked="workbenchBlocked" />
    </div>
    <div v-if="loaded && visited.has('results')" v-show="tab === 'results'" id="template-panel-results" role="tabpanel" aria-labelledby="template-tab-results">
      <TemplateResults :template-id="templateId" />
    </div>
    <SideDrawer :visible="drawer === 'versions'" :title="$t('communicator.template.versions')" @close="drawer = ''">
      <TemplateVersions v-if="drawer === 'versions'" :template-id="templateId" />
    </SideDrawer>
  </PageLayout>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { t } from "@/i18n";
import { GET_Models, GET_Template, PUT_Template } from "@/api/communicator/api";
import AiToolboxHint from "@/components/ConfigHealth/AiToolboxHint.vue";
import { extractApiMessage } from "@/composables/useFormErrors";
import { AREAS } from "@/configs/areas";
import { useAccessStore } from "@/stores/access";
import { useConfigHealthStore } from "@/stores/configHealth";
import { useLeadTypesStore } from "@/stores/leadTypes";
import { useMuninStore } from "@/stores/munin";
import { useNotifyStore } from "@/stores/notify";
import { templateKindLabel } from "@/utils/leadsLabels";
import TemplateResults from "./TemplateResults.vue";
import TemplateVersions from "./TemplateVersions.vue";
import TemplateWorkbench from "./TemplateWorkbench.vue";

// auto_approve is read-only here (set in Grappelli); it is sent back unchanged.
const FIELDS = ["key", "kind", "language", "audience", "subject", "body", "model", "requires_legal_footer", "auto_approve", "is_active"];
const route = useRoute();
const notify = useNotifyStore();
const leadTypes = useLeadTypesStore();
const configHealth = useConfigHealthStore();
// A communicator before template audiences sends none and refuses the field (extra="forbid") — then it is never shown.
const supportsAudience = ref(false);
const hasLeads = computed(() => supportsAudience.value && useMuninStore().isModuleEnabled("leads"));
// Active lead types, plus the template's own audience when that type was deactivated (it stays selectable).
const audiences = computed(() => {
  const own = form.audience && !leadTypes.active.some((type) => type.code === form.audience);
  return own ? [...leadTypes.active, { code: form.audience, label: leadTypes.label(form.audience) }] : leadTypes.active;
});
const audienceOptions = computed(() => [
  { value: "", label: t("communicator.template.audience_all") },
  ...audiences.value.map((type) => ({ value: type.code, label: type.label })),
]);
const kindOptions = ["static", "ai_prompt"].map((value) => ({ value, label: templateKindLabel(value) }));
const modelOptions = computed(() => [
  { value: "", label: "—" },
  ...models.value.map((m) => ({ value: m.model_id, label: `${m.model_id} (${m.provider})` })),
]);
const templateId = computed(() => route.params.id);
const form = reactive({});
const schemaText = ref("");
const models = ref([]);
const loaded = ref(false);
const drawer = ref("");
const error = ref("");
// Enter saves too: a save in flight turns Save off and ignores the next submit.
const saving = ref(false);

// Empty = no schema; otherwise the textarea must hold a JSON object.
function parseSchema(text) {
  if (!text.trim()) return { value: null };
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? { value } : { error: t("communicator.template.schema_object") };
  } catch (err) {
    return { error: `${t("communicator.template.schema_invalid")}: ${err.message}` };
  }
}
const schemaError = computed(() => parseSchema(schemaText.value).error || "");

// Detail form (plan 33): versions open a side drawer; Save is the one primary, off while the
// schema does not parse. Save sits in the header, outside the form, and submits it through the native `form`
// attribute: the required fields are checked first, and Enter in a field saves (the form's default button).
const FORM_ID = "template-edit-form";
const headerActions = computed(() => [
  { key: "versions", label: t("communicator.template.versions"), role: "secondary", testid: "template-versions", onClick: () => (drawer.value = "versions") },
  { key: "save", label: t("communicator.template.save"), role: "primary", testid: "template-save", disabled: Boolean(schemaError.value), loading: saving.value, form: FORM_ID },
]);

// Sales funnel F5 / F9: Template | Workbench | Results as tabs (`?tab=`), the form kept alive under the other two.
const TABS = ["template", "workbench", "results"];
const router = useRouter();
const tab = computed(() => (TABS.includes(route.query.tab) ? route.query.tab : "template"));
const tabOptions = computed(() => TABS.map((value) => ({ value, label: t(`communicator.template.tabs.${value}`), testid: `template-tab-${value}` })));
const openTab = (value) => router.replace({ query: { ...route.query, tab: value } });
// Save from another tab that the form refuses (an empty required field, an API error): the form comes back to say why.
async function showRefusal() {
  if (tab.value === "template") return;
  await openTab("template");
  await nextTick();
  if (tab.value === "template") document.getElementById(FORM_ID)?.reportValidity(); // a held navigation must not loop
}
// A tab mounts when first opened and then stays, so going back finds the picked companies and drafts as they were.
const visited = reactive(new Set());
watch(tab, (value) => visited.add(value), { immediate: true });

// The workbench drafts on the edited content; what differs from the saved version travels unsaved. With the CRM (and
// its companies readable) it drafts for picked companies, else on a context typed there. A static template renders
// without the toolbox; an AI one cannot be drafted while the toolbox is off, nor on a schema that does not parse.
const VERSION_FIELDS = ["subject", "body", "model", "json_schema"];
const savedVersion = ref({});
const keepSaved = (data) => (savedVersion.value = Object.fromEntries(VERSION_FIELDS.map((field) => [field, data[field] ?? null])));
const draft = computed(() => ({ subject: form.subject, body: form.body, model: form.model, json_schema: parseSchema(schemaText.value).value ?? null }));
const access = useAccessStore();
// Draft previews are calibration (`leads.settings`); picking companies reads them (`leads.companies`).
const companyMode = computed(() => useMuninStore().isModuleEnabled("leads") && access.can(AREAS.LEADS_SETTINGS) && access.can(AREAS.LEADS_COMPANIES));
const workbenchBlocked = computed(() => {
  if (form.kind === "ai_prompt" && !configHealth.aiUsable) return t("communicator.workbench.toolbox_off");
  return schemaError.value;
});

async function save() {
  if (saving.value) return;
  saving.value = true;
  error.value = "";
  try {
    const { data } = await PUT_Template(templateId.value, { ...form, json_schema: parseSchema(schemaText.value).value });
    Object.assign(form, data);
    keepSaved(data);
    notify.spawnNotification({ msg: t("communicator.template.saved") });
  } catch (err) {
    error.value = extractApiMessage(err, t("leads.review.error"));
    showRefusal();
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  const noModels = { data: { results: [] } };
  // The model list comes from the toolbox: no request while it is off or not set up.
  const modelsRequest = configHealth.aiUsable ? GET_Models().catch(() => noModels) : noModels;
  const [tpl, modelRes] = await Promise.all([GET_Template(templateId.value), modelsRequest]);
  supportsAudience.value = "audience" in tpl.data;
  FIELDS.filter((field) => field in tpl.data).forEach((field) => (form[field] = tpl.data[field]));
  if (hasLeads.value) leadTypes.load();
  schemaText.value = tpl.data.json_schema ? JSON.stringify(tpl.data.json_schema, null, 2) : "";
  keepSaved(tpl.data);
  models.value = modelRes.data.results;
  loaded.value = true;
});
</script>

<style scoped>
.template-form {
  max-width: 960px;
}
</style>
