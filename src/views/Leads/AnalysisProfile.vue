<template>
  <PageLayout data-testid="leads-analysis-profile">
    <template #header>
      <PageHeader :title="$t('leads.analysis.title')" :description="$t('leads.analysis.description')" :back="{ name: 'LeadsSettings' }">
        <template v-if="loaded" #actions>
          <StatusBadge v-if="dirty" tone="warning" :dot="false" :label="$t('unsaved.changes')" data-testid="analysis-unsaved" />
          <ActionBar :actions="actions" />
        </template>
      </PageHeader>
    </template>
    <Loader v-if="!loaded && !loadError" block />
    <p v-else-if="loadError" class="t-negative m-0" role="alert" data-testid="analysis-load-error">{{ loadError }}</p>
    <form v-else :id="FORM_ID" class="analysis flex-column gap-8" @submit.prevent="save">
      <BasicCard :title="$t('leads.analysis.prompt_card')" gap>
        <AiToolboxHint />
        <p v-if="!profileId" class="t-muted m-0" data-testid="analysis-new">{{ $t("leads.analysis.none_yet") }}</p>
        <div class="form-grid">
          <FormField :label="$t('leads.analysis.key')" :hint="$t('leads.analysis.key_hint')" required :error="fieldError('key')">
            <BasicInput v-model="form.key" :maxlength="64" data-testid="analysis-key" />
          </FormField>
          <FormField :label="$t('communicator.template.model')" required :error="fieldError('model')">
            <BasicSelect v-if="modelOptions.length" v-model="form.model" :options="modelOptions" data-testid="analysis-model" />
            <BasicInput v-else v-model="form.model" :maxlength="128" data-testid="analysis-model" />
          </FormField>
          <FormField
            class="form-grid__wide"
            :label="$t('leads.analysis.prompt')"
            :hint="$t('leads.analysis.prompt_hint')"
            required
            :error="fieldError('prompt_text')"
          >
            <BasicTextarea v-model="form.prompt_text" :rows="12" data-testid="analysis-prompt" />
          </FormField>
          <FormField class="form-grid__wide" :label="$t('communicator.template.json_schema')" :error="schemaError || fieldError('json_schema')">
            <BasicTextarea v-model="schemaText" :rows="6" data-testid="analysis-schema" />
          </FormField>
        </div>
        <BasicSwitch v-model="form.is_active" :label="$t('leads.analysis.active')" data-testid="analysis-active" />
      </BasicCard>
      <!-- Sales funnel F8: the audit's findings as company attributes -->
      <BasicCard v-if="fillsOn" :title="$t('leads.analysis.fills_card')" gap data-testid="analysis-fills-card">
        <FormField :label="$t('leads.analysis.fills')" :hint="$t('leads.analysis.fills_hint')" hint-level="important" :error="fieldError('fills_attributes')">
          <BasicSelect
            v-model="form.fills_attributes"
            multiple
            searchable
            :options="attributeOptions"
            :placeholder="$t('leads.analysis.fills_none')"
            data-testid="analysis-fills"
          />
        </FormField>
        <p v-if="!attributes.length" class="t-muted m-0" data-testid="analysis-no-attributes">
          {{ $t("leads.analysis.no_attributes") }}
          <router-link class="t-accent" :to="{ name: 'LeadsCustomFields' }">{{ $t("leads.fields.title") }}</router-link>
        </p>
      </BasicCard>
      <p v-if="saveError" class="t-negative m-0" role="alert" data-testid="analysis-error">{{ saveError }}</p>
    </form>
  </PageLayout>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { t } from "@/i18n";
import { GET_Models } from "@/api/communicator/api";
import { GET_AnalysisProfile, GET_AnalysisProfiles, GET_Attributes, PATCH_AnalysisProfile, POST_AnalysisProfile } from "@/api/leads/api";
import AiToolboxHint from "@/components/ConfigHealth/AiToolboxHint.vue";
import { extractApiMessage, useFormErrors } from "@/composables/useFormErrors";
import { useConfigHealthStore } from "@/stores/configHealth";
import { useMuninStore } from "@/stores/munin";
import { useNotifyStore } from "@/stores/notify";
import { contactModeOn } from "@/utils/contactMode";
import { fieldText } from "@/utils/leadsForm";
import { withStoredOption } from "@/utils/options";

// CRM → Settings → Site analysis: the prompt profile the intel analysis runs on (`leads.analysis`), and (sales funnel
// F8) the company attributes it may fill from its findings. The channel's profile with the default key is edited
// here; without one, Save creates it. Leads before F8 answers no `fills_attributes` and refuses a save that carries it:
// the card and the field stay out there (with no profile to read, the contact modes of the same release tell). A person's attribute value is never overwritten by the audit.
const DEFAULT_KEY = "leads.analysis";
const FORM_ID = "analysis-profile-form";
const FIELDS = ["key", "model", "prompt_text", "is_active"];
const notify = useNotifyStore();
const configHealth = useConfigHealthStore();
const formErrors = useFormErrors();
const form = reactive({ key: DEFAULT_KEY, model: "", prompt_text: "", is_active: true, fills_attributes: [] });
const schemaText = ref("");
const profileId = ref(null);
const fillsOn = ref(false);
const attributes = ref([]);
const models = ref([]);
const loaded = ref(false);
const loadError = ref("");
const saveError = ref("");
const saving = ref(false);
const stored = ref("");

const state = () => JSON.stringify({ ...form, schema: schemaText.value });
const dirty = computed(() => loaded.value && state() !== stored.value);
const fieldError = (name) => fieldText(formErrors.getFieldError(name)?.msg, name);

// Empty = {}; otherwise the textarea must hold a JSON object.
function parseSchema(text) {
  if (!text.trim()) return { value: {} };
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? { value } : { error: t("communicator.template.schema_object") };
  } catch (err) {
    return { error: `${t("communicator.template.schema_invalid")}: ${err.message}` };
  }
}
const schemaError = computed(() => parseSchema(schemaText.value).error || "");

const modelOptions = computed(() => {
  const options = models.value.map((m) => ({ value: m.model_id, label: `${m.model_id} (${m.provider})` }));
  return options.length ? withStoredOption(options, form.model) : [];
});
// Active company attributes; a key the profile names that is gone or inactive stays listed under its key.
const attributeOptions = computed(() => {
  const options = attributes.value.filter((attr) => attr.is_active !== false).map((attr) => ({ value: attr.key, label: attr.label || attr.key }));
  return form.fills_attributes.reduce((list, key) => withStoredOption(list, key), options);
});

const actions = computed(() => [
  {
    key: "save",
    label: t("leads.analysis.save"),
    role: "primary",
    testid: "analysis-save",
    disabled: Boolean(schemaError.value),
    loading: saving.value,
    form: FORM_ID,
  },
]);

function fill(profile) {
  FIELDS.filter((field) => field in profile).forEach((field) => (form[field] = profile[field]));
  form.fills_attributes = [...(profile.fills_attributes || [])];
  schemaText.value = profile.json_schema && Object.keys(profile.json_schema).length ? JSON.stringify(profile.json_schema, null, 2) : "";
  profileId.value = profile.id;
  stored.value = state();
}

async function save() {
  if (saving.value || schemaError.value) return;
  saving.value = true;
  saveError.value = "";
  formErrors.clearErrors();
  const body = {
    ...Object.fromEntries(FIELDS.map((field) => [field, form[field]])),
    json_schema: parseSchema(schemaText.value).value,
    ...(fillsOn.value && { fills_attributes: form.fills_attributes }),
  };
  try {
    const { data } = await (profileId.value ? PATCH_AnalysisProfile(profileId.value, body) : POST_AnalysisProfile(body));
    fill(data);
    notify.spawnNotification({ msg: t("leads.analysis.saved") });
  } catch (err) {
    formErrors.handleApiError(err);
    if (!formErrors.hasErrors.value) saveError.value = extractApiMessage(err, t("leads.common.error"));
  } finally {
    saving.value = false;
  }
}

async function loadProfile() {
  const list = (await GET_AnalysisProfiles()).data.results || [];
  const current = list.find((profile) => profile.key === DEFAULT_KEY) || list[0];
  const profile = current && (await GET_AnalysisProfile(current.id)).data;
  if (profile) fill(profile);
  else stored.value = state();
  fillsOn.value = profile ? "fills_attributes" in profile : await contactModeOn();
}

// The model list comes from the toolbox through communicator: none while either is off (the field takes the id).
async function loadModels() {
  if (!useMuninStore().isModuleEnabled("communicator") || !configHealth.aiUsable) return;
  models.value = (await GET_Models().catch(() => ({ data: { results: [] } }))).data.results || [];
}

watch([form, schemaText], () => formErrors.clearErrors(), { deep: true });

onMounted(async () => {
  try {
    const [, attrs] = await Promise.all([loadProfile(), GET_Attributes("company"), loadModels()]);
    attributes.value = attrs.data.results || [];
    loaded.value = true;
  } catch (err) {
    loadError.value = extractApiMessage(err, t("leads.common.error"));
  }
});
</script>

<style scoped>
.analysis {
  max-width: 960px;
}
</style>
