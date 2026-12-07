<template>
  <PageLayout data-testid="communicator-texts">
    <template #header>
      <PageHeader :title="$t('nav.communicator_sequences')" :description="$t('communicator.sequences.texts_random')" :crumbs="[]">
        <template #tabs>
          <RouteTabs :tabs="OUTREACH_SEQUENCES_TABS" />
        </template>
      </PageHeader>
    </template>
    <div class="flex-column gap-8" v-bind="tabPanel">
      <Loader v-if="!loaded" block />
      <EmptyState
        v-else-if="!sequences.length"
        icon="empty"
        size="md"
        :title="$t('outreach.texts.empty')"
        data-testid="texts-empty"
      />
      <BasicCard
        v-for="sequence in sequences"
        :key="sequence.id"
        :title="sequence.key"
        gap
        :data-sequence="sequence.id"
        data-testid="sequence-texts"
      >
        <TextPool :sequence-id="sequence.id" :texts="texts[sequence.id] || []" @changed="load" />
        <form v-if="!readonly" class="flex ai-fe flex-wrap gap-5" @submit.prevent="addText(sequence.id)">
          <FormField class="texts__new" :label="$t('communicator.sequences.new_text')" required>
            <BasicTextarea v-model="newText[sequence.id]" :rows="2" :maxlength="SEQUENCE_TEXT_MAX_LENGTH" data-testid="sequence-new-text" />
          </FormField>
          <BasicButton type="submit" mutates data-testid="sequence-add-text">{{ $t("communicator.sequences.add_text") }}</BasicButton>
        </form>
        <p v-if="errors[sequence.id]" class="t-negative m-0" role="alert">{{ errors[sequence.id] }}</p>
      </BasicCard>
    </div>
  </PageLayout>
</template>

<script setup>
import { onMounted, reactive, ref } from "vue";
import { t } from "@/i18n";
import { GET_SequenceTexts, GET_Sequences, POST_SequenceText } from "@/api/communicator/api";
import RouteTabs from "@/components/Navigation/RouteTabs.vue";
import { OUTREACH_SEQUENCES_TABS, routeTabPanel } from "@/components/Navigation/nav-routes";
import { extractApiMessage } from "@/composables/useFormErrors";
import { notifyApiError } from "@/composables/useNotify";
import { usePageReadonly } from "@/composables/useReadonly";
import { useNotifyStore } from "@/stores/notify";
import { SEQUENCE_TEXT_MAX_LENGTH } from "./sequenceTexts";
import TextPool from "./TextPool.vue";

// Outreach → Sequences → Texts: the follow-up text pool of every sequence (add, edit, remove), one card each; a
// follow-up takes one of its sequence's texts at random.
const tabPanel = routeTabPanel(OUTREACH_SEQUENCES_TABS, "CommunicatorTexts");
const readonly = usePageReadonly();
const notify = useNotifyStore();
const loaded = ref(false);
const sequences = ref([]);
const texts = reactive({});
const newText = reactive({});
const errors = reactive({}); // sequence id → its add-text error

// A failed read says so and leaves what was there (the first one: the empty state), never an endless loader.
async function load() {
  try {
    const list = (await GET_Sequences()).data.results;
    const pools = await Promise.all(list.map((sequence) => GET_SequenceTexts(sequence.id)));
    list.forEach((sequence, i) => (texts[sequence.id] = pools[i].data.results));
    sequences.value = list;
  } catch (err) {
    notifyApiError(notify, err, t("leads.common.error"));
  } finally {
    loaded.value = true;
  }
}

async function addText(id) {
  errors[id] = "";
  try {
    await POST_SequenceText(id, { body: newText[id] });
    newText[id] = "";
    await load();
  } catch (err) {
    errors[id] = extractApiMessage(err, t("communicator.sequences.add_text_error"));
  }
}

onMounted(load);
</script>

<style scoped>
.texts__new {
  flex: 1 1 24rem;
}
</style>
