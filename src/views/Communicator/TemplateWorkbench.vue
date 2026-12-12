<template>
  <div class="flex-column gap-8" data-testid="template-workbench">
    <BasicCard :title="$t(companyMode ? 'communicator.workbench.companies' : 'communicator.workbench.context')" gap>
      <p class="t-muted m-0" data-testid="workbench-note">
        {{ $t(changes ? "communicator.workbench.note_unsaved" : "communicator.workbench.note_saved") }}
      </p>
      <!-- every control here only reads: a read-only page keeps them (docs/ui-rules.md § Read-only page) -->
      <div v-if="companyMode" class="flex-column gap-4">
        <ReadonlyOff>
          <div class="flex flex-wrap ai-fe gap-5">
            <FormField class="workbench__search" :label="$t('communicator.workbench.add_company')">
              <EntitySearchPicker
                :model-value="null"
                :fetch-fn="findCompanies"
                :placeholder="$t('communicator.test.search')"
                :disabled="picked.length >= MAX_COMPANIES"
                data-testid="workbench-search"
                @update:model-value="addCompany"
              />
            </FormField>
          </div>
          <div class="flex flex-wrap ai-fe gap-5" role="group" :aria-label="$t('communicator.workbench.draw')" data-testid="workbench-draw-row">
            <BasicSelect
              v-model="filters.stage"
              :floating-label="$t('communicator.workbench.stage')"
              :options="stageOptions"
              clearable
              data-testid="workbench-stage"
            />
            <BasicSelect
              v-if="leadTypeOptions.length"
              v-model="filters.lead_type"
              :floating-label="$t('communicator.workbench.lead_type')"
              :options="leadTypeOptions"
              clearable
              data-testid="workbench-lead-type"
            />
            <BasicSelect
              v-model="filters.contact_mode"
              :floating-label="$t('communicator.workbench.contact_mode')"
              :options="contactModeOptions()"
              clearable
              data-testid="workbench-contact-mode"
            />
            <div class="workbench__size">
              <BasicSelect v-model="sampleSize" :floating-label="$t('communicator.workbench.how_many')" :options="sizeOptions" data-testid="workbench-size" />
            </div>
            <BasicButton :mutates="false" :loading="drawing" data-testid="workbench-draw" @click="draw">{{ $t("communicator.workbench.draw") }}</BasicButton>
          </div>
          <p v-if="drawError" class="t-negative m-0" role="alert" data-testid="workbench-draw-error">
            {{ drawError }}
          </p>
          <div v-if="picked.length" class="flex flex-wrap gap-2" data-testid="workbench-picked">
            <Tag
              v-for="company in picked"
              :key="company.id"
              :label="company.name || company.domain"
              removable
              data-testid="workbench-company"
              @remove="removeCompany(company.id)"
            />
          </div>
          <p v-else class="t-muted m-0">
            {{ $t("communicator.workbench.none_picked") }}
          </p>
        </ReadonlyOff>
      </div>
      <ReadonlyOff v-else>
        <FormField :label="$t('communicator.workbench.context_label')" :hint="$t('communicator.workbench.context_hint')" :error="contextError">
          <BasicTextarea v-model="contextText" :rows="6" data-testid="workbench-context" />
        </FormField>
      </ReadonlyOff>
      <div class="flex jc-fe">
        <BasicTooltip v-if="cannotGenerate" :text="cannotGenerate">
          <BasicButton :mutates="false" disabled data-testid="workbench-generate">{{ generateLabel }}</BasicButton>
        </BasicTooltip>
        <BasicButton v-else :mutates="false" :loading="busy" data-testid="workbench-generate" @click="generate">{{ generateLabel }}</BasicButton>
      </div>
    </BasicCard>

    <div v-if="cards.length" class="workbench__grid" data-testid="workbench-results">
      <BasicCard v-for="card in cards" :key="card.key" :title="card.title" gap data-testid="workbench-card" :data-state="card.state">
        <Loader v-if="card.state === 'loading'" :size="32" />
        <p v-else-if="card.state === 'error'" class="t-negative m-0" role="alert" data-testid="workbench-card-error">
          {{ card.error }}
        </p>
        <template v-else>
          <p class="fw-600 m-0" data-testid="workbench-subject">
            {{ card.preview.subject || "—" }}
          </p>
          <div class="workbench__body" data-testid="workbench-body">
            <p v-for="(paragraph, i) in paragraphs(card.preview.body_text)" :key="i" class="m-0">
              {{ paragraph }}
            </p>
          </div>
          <p class="t-muted fs-200 m-0" data-testid="workbench-usage">
            {{ usageText(card.preview) }}
          </p>
          <details v-if="card.preview.rendered_prompt" class="workbench__prompt" data-testid="workbench-prompt">
            <summary class="t-accent fs-250">
              {{ $t("communicator.workbench.rendered_prompt") }}
            </summary>
            <pre class="m-0 mt-2 p-3 rounded-lg bg-sunken fs-200">{{ card.preview.rendered_prompt }}</pre>
          </details>
        </template>
      </BasicCard>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import { t } from "@/i18n";
import { POST_TestGenerate } from "@/api/communicator/api";
import { GET_Companies, GET_Company, GET_CompanySample, GET_Stages, POST_DraftPreview } from "@/api/leads/api";
import { extractApiMessage } from "@/composables/useFormErrors";
import { ReadonlyOff } from "@/composables/useReadonly";
import { useLeadTypesStore } from "@/stores/leadTypes";
import { contactModeOptions } from "@/utils/contactMode";
import {
  contextSkeleton,
  DEFAULT_SAMPLE,
  legacyContext,
  MAX_COMPANIES,
  paragraphs,
  parseContext,
  placeholderNames,
  SAMPLE_SIZES,
  usageText,
  versionChanges,
} from "./workbench";

// Sales funnel F9 (S10): drafts of the template for several companies at once, side by side, on the prompt as edited
// (`draft`; the fields that differ from `saved` travel as `version`, nothing is saved). With the CRM (`companyMode`)
// each company is one `draft-preview/` request, run in parallel, with the context a real draft gets; without it, one
// `test-generate/` with a context typed here. `blocked` names why nothing can be generated now (the toolbox is off,
// the schema does not parse).
const props = defineProps({
  templateId: { type: [String, Number], required: true },
  draft: { type: Object, required: true },
  saved: { type: Object, required: true },
  companyMode: { type: Boolean, default: false },
  blocked: { type: String, default: "" },
});

const leadTypes = useLeadTypesStore();
const picked = ref([]);
const cards = ref([]);
const busy = ref(false);
const drawing = ref(false);
const drawError = ref("");
const stages = ref([]);
const filters = reactive({ stage: null, lead_type: null, contact_mode: null });
const sampleSize = ref(DEFAULT_SAMPLE);
const contextText = ref(contextSkeleton(placeholderNames(props.draft.subject, props.draft.body)));

const changes = computed(() => versionChanges(props.draft, props.saved));
const contextError = computed(() => parseContext(contextText.value).error || "");
const stageOptions = computed(() => stages.value.map((stage) => ({ value: stage.key, label: stage.label })));
const leadTypeOptions = computed(() => leadTypes.active.map((type) => ({ value: type.code, label: type.label })));
const sizeOptions = SAMPLE_SIZES.map((n) => ({ value: n, label: String(n) }));
const generateLabel = computed(() =>
  props.companyMode && picked.value.length ? t("communicator.workbench.generate_n", { n: picked.value.length }) : t("communicator.workbench.generate")
);
const cannotGenerate = computed(() => {
  if (props.blocked) return props.blocked;
  if (props.companyMode) return picked.value.length ? "" : t("communicator.workbench.pick_first");
  return contextError.value;
});

// --- companies ---

let found = new Map();
async function findCompanies(search) {
  const { data } = await GET_Companies({ search, page_size: 10 });
  found = new Map(data.results.map((company) => [String(company.id), company]));
  return data.results.map((company) => ({
    value: String(company.id),
    label: company.name || company.domain,
    secondary: company.domain,
  }));
}

function addCompany(id) {
  const company = found.get(id);
  if (!company || picked.value.some((one) => String(one.id) === id) || picked.value.length >= MAX_COMPANIES) return;
  picked.value = [...picked.value, { id: company.id, name: company.name, domain: company.domain }];
}

const removeCompany = (id) => (picked.value = picked.value.filter((company) => company.id !== id));

const drawParams = () => Object.fromEntries(Object.entries({ ...filters, n: sampleSize.value }).filter(([, value]) => value));

async function draw() {
  drawing.value = true;
  drawError.value = "";
  try {
    const { data } = await GET_CompanySample(drawParams());
    picked.value = data.results;
    if (!data.results.length) drawError.value = t("communicator.workbench.draw_none");
  } catch (err) {
    const missing = (err?.httpStatus ?? err?.response?.status) === 404;
    drawError.value = missing ? t("communicator.workbench.draw_unavailable") : extractApiMessage(err, t("leads.common.error"));
  } finally {
    drawing.value = false;
  }
}

// --- generating ---

const withVersion = (body) => (changes.value ? { ...body, version: changes.value } : body);
const status = (err) => err?.httpStatus ?? err?.response?.status;

// A CRM before `draft-preview/` (404): today's six values from the company card through `test-generate/`.
async function companyPreview(company) {
  try {
    return (await POST_DraftPreview(company.id, withVersion({ template_id: Number(props.templateId) }))).data;
  } catch (err) {
    if (status(err) !== 404) throw err;
    const detail = (await GET_Company(company.id)).data;
    return (await POST_TestGenerate(props.templateId, legacyContext(detail), changes.value)).data;
  }
}

const manualPreview = async () => (await POST_TestGenerate(props.templateId, parseContext(contextText.value).value, changes.value)).data;

// A refused preview says why when the API names it ("missing placeholders: body"), not only "Request validation failed".
// A refusal of `version` itself (its fields would read `version.body`) is a communicator that drafts on the saved prompt
// only. The leads client rejects with the body itself (createClient), axios with it under `response.data`.
function cardError(err) {
  const body = err?.response?.data || err;
  const refused = Array.isArray(body?.details) ? body.details : [];
  if (refused.some((detail) => detail.field === "version")) return t("communicator.workbench.save_first");
  const details = refused.map((detail) => detail.description).filter(Boolean);
  return details.length ? details.join("; ") : extractApiMessage(err, t("leads.review.error"));
}

async function fill(card, request) {
  try {
    Object.assign(card, { preview: await request(), state: "done" });
  } catch (err) {
    Object.assign(card, { error: cardError(err), state: "error" });
  }
}

async function generate() {
  if (busy.value || cannotGenerate.value) return;
  busy.value = true;
  const jobs = props.companyMode
    ? picked.value.map((company) => ({
        key: `c${company.id}`,
        title: company.name || company.domain,
        request: () => companyPreview(company),
      }))
    : [
        {
          key: "manual",
          title: t("communicator.workbench.manual_title"),
          request: manualPreview,
        },
      ];
  cards.value = jobs.map(({ key, title }) => reactive({ key, title, state: "loading", preview: null, error: "" }));
  await Promise.all(jobs.map((job, i) => fill(cards.value[i], job.request)));
  busy.value = false;
}

onMounted(async () => {
  if (!props.companyMode) return;
  leadTypes.load();
  stages.value = (await GET_Stages().catch(() => ({ data: { results: [] } }))).data.results || [];
});
</script>

<style scoped>
.workbench__size {
  min-width: 9rem;
}

.workbench__size :deep(.basic-select) {
  width: 100%;
}

.workbench__search {
  width: 24rem;
  max-width: 100%;
}

.workbench__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
  gap: var(--space-6);
  align-items: start;
}

.workbench__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  overflow-wrap: anywhere;
}

.workbench__prompt pre {
  max-height: 24rem;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.workbench__prompt summary {
  cursor: pointer;
}
</style>
