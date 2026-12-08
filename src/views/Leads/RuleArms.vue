<template>
  <div class="flex-column gap-4" data-testid="rule-arms">
    <div v-for="(arm, index) in modelValue" :key="index" class="rule-arms__row" data-testid="rule-arm">
      <FormField class="rule-arms__template" :label="armLabel(index)" required :error="index === 0 ? error : ''">
        <BasicSelect
          :model-value="arm.template_key"
          :options="templateOptions"
          :disabled="disabled"
          data-testid="rule-arm-template"
          @update:model-value="set(index, { template_key: $event })"
        />
      </FormField>
      <FormField v-if="testing" class="rule-arms__weight" :label="$t('leads.rules.arms.weight')" :hint="$t('leads.rules.arms.weight_hint')">
        <NumberInput
          :model-value="arm.weight"
          :min="1"
          :max="1000"
          :disabled="disabled"
          data-testid="rule-arm-weight"
          @update:model-value="set(index, { weight: $event })"
        />
      </FormField>
      <p v-if="testing" class="rule-arms__share t-muted fs-250 m-0" data-testid="rule-arm-share">{{ shareText(arm) }}</p>
      <IconButton
        v-if="testing && !disabled"
        mutates
        icon="delete"
        variant="danger"
        size="sm"
        :label="$t('leads.rules.arms.remove')"
        data-testid="rule-arm-remove"
        @click="remove(index)"
      />
    </div>
    <div v-if="!disabled && modelValue.length < MAX_ARMS" class="flex">
      <BasicButton size="sm" data-testid="rule-arm-add" @click="add">{{ $t(testing ? "leads.rules.arms.add_more" : "leads.rules.arms.add") }}</BasicButton>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { t } from "@/i18n";
import { armShare, MAX_ARMS } from "./ruleArms";

// Sales funnel F6: the templates of a "Draft from template" rule. One arm is a plain rule; two to five are an A/B test,
// each arm drawn by its weight (1–1000) per company, the draw kept on the company. `v-model` [{ template_key, weight }].
const props = defineProps({
  modelValue: { type: Array, required: true },
  templateOptions: { type: Array, required: true },
  disabled: { type: Boolean, default: false },
  error: { type: String, default: "" },
});
const emit = defineEmits(["update:modelValue"]);

const testing = computed(() => props.modelValue.length > 1);
const armLabel = (index) => (testing.value ? t("leads.rules.arms.variant", { letter: String.fromCharCode(65 + index) }) : t("leads.rules.template"));
const shareText = (arm) => t("leads.rules.arms.share", { n: armShare(arm, props.modelValue) });

const set = (index, change) =>
  emit(
    "update:modelValue",
    props.modelValue.map((arm, i) => (i === index ? { ...arm, ...change } : arm))
  );
const add = () => emit("update:modelValue", [...props.modelValue, { template_key: "", weight: 1 }]);
const remove = (index) =>
  emit(
    "update:modelValue",
    props.modelValue.filter((_, i) => i !== index)
  );
</script>

<style scoped>
.rule-arms__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  align-items: flex-end;
}

.rule-arms__template {
  flex: 1 1 16rem;
  min-width: 0;
}

.rule-arms__weight {
  width: 8rem;
}

.rule-arms__share {
  min-width: 3rem;
  padding-bottom: var(--space-2);
}
</style>
