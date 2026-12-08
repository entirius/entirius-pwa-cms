<template>
  <!-- the CMS never dials (sales funnel F3): the number as text, selectable, and one button that copies it -->
  <span class="phone-number inline-flex ai-ct gap-1" data-testid="phone-number">
    <span class="phone-number__value" data-testid="phone-number-value">{{
      number
    }}</span>
    <IconButton
      icon="duplicate"
      size="sm"
      :label="$t('leads.phone.copy', { number })"
      data-testid="phone-number-copy"
      @click="copy"
    />
  </span>
</template>

<script setup>
import { t } from "@/i18n";
import { useNotifyStore } from "@/stores/notify";

// A phone number on the company list and the contacts tab. IconButton stops the click, so a list row does not open.
const props = defineProps({ number: { type: String, required: true } });
const notify = useNotifyStore();

async function copy() {
  try {
    await navigator.clipboard.writeText(props.number);
    notify.spawnNotification({
      msg: t("leads.phone.copied", { number: props.number }),
      type: "positive",
    });
  } catch {
    notify.spawnNotification({
      msg: t("leads.phone.copy_failed"),
      type: "warning",
    });
  }
}
</script>

<style scoped>
.phone-number__value {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  user-select: all;
}
</style>
