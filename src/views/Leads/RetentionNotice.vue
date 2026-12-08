<template>
  <!-- F12: who the next anonymisation run takes; the notification itself comes from the backend -->
  <p v-if="shown" class="t-secondary fs-200 m-0" role="status" data-testid="retention-notice">
    {{ $t(`leads.retention.notice_${pluralKey(batch.companies)}`, { date: formatDay(batch.date), companies: batch.companies, contacts: batch.contacts }) }}
  </p>
</template>

<script setup>
import { computed } from "vue";
import { formatDay } from "@/utils/format";
import { pluralKey } from "@/utils/plural";

// `batch` = `GET retention/next-batch/` (null = none or an older backend). Shown while the list filters the companies
// due (`active`), else only when the run is at most 14 days away and takes any contact.
const props = defineProps({
  batch: { type: Object, default: null },
  active: { type: Boolean, default: false },
});
const SOON_DAYS = 14;
const DAY_MS = 86400000;

const soon = computed(() => props.batch?.contacts > 0 && new Date(props.batch.date) - Date.now() <= SOON_DAYS * DAY_MS);
const shown = computed(() => Boolean(props.batch?.date) && (props.active || soon.value));
</script>
