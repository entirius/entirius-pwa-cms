<template>
  <!-- F11: a hand-written waiting mail sent outside the queue — asked first, since it still counts toward today -->
  <BasicButton size="sm" variant="secondary" mutates :disabled="busy" data-testid="force-send" @click="asking = true">
    {{ $t("leads.force.action") }}
  </BasicButton>
  <ConfirmDialog
    :open="asking"
    :title="$t('leads.force.title')"
    :message="$t('leads.force.message')"
    :confirm-label="$t('leads.force.confirm')"
    :cancel-label="$t('common.cancel')"
    confirm-testid="force-send-confirm"
    @confirm="force"
    @cancel="asking = false"
  />
</template>

<script setup>
import { ref } from "vue";
import { t } from "@/i18n";
import { POST_SendNow } from "@/api/communicator/api";
import { extractApiMessage } from "@/composables/useFormErrors";
import { useNotifyStore } from "@/stores/notify";

// "Send now, ignore window and limits" on a waiting hand-written (composed) message: Inbox, scheduled mail, thread.
// The parent shows it for composed messages only; the service refuses any other (FORCE_NOT_ALLOWED).
const props = defineProps({ messageId: { type: Number, required: true } });
const emit = defineEmits(["forced"]);
const notify = useNotifyStore();
const asking = ref(false);
const busy = ref(false);
const REFUSALS = { FORCE_NOT_ALLOWED: "leads.force.not_allowed", NOT_WAITING: "leads.force.not_waiting", RETRY_WAIT: "leads.force.retry_wait" };

async function force() {
  asking.value = false;
  busy.value = true;
  try {
    await POST_SendNow(props.messageId, { force: true });
    notify.spawnNotification({ msg: t("leads.force.done"), type: "positive" });
    emit("forced");
  } catch (err) {
    const refusal = REFUSALS[err?.error];
    notify.spawnNotification({ msg: refusal ? t(refusal) : extractApiMessage(err, t("leads.review.error")), type: "negative" });
    if (refusal) emit("forced"); // the message is not what the screen shows any more: read it again
  } finally {
    busy.value = false;
  }
}
</script>
