import { computed, inject, provide, ref, watch } from "vue";
import { GET_CompanyActivities } from "@/api/leads/api";

// Sales funnel F6: a draft a rule wrote with an A/B test carries the draw in its DRAFT activity (`data.ab`:
// { rule_id, template_key, arms }); `arms` > 1 = a real test. The conversation names it on the mail's bubble.
const AB_DRAWS = Symbol("abDraws");

// { [message_id]: { rule_id, template_key } } of the drafts written under an A/B test.
export function abDraws(activities = []) {
  const tested = activities.filter((activity) => activity.data?.ab?.arms > 1 && activity.data.message_id);
  return Object.fromEntries(tested.map(({ data }) => [data.message_id, { rule_id: data.ab.rule_id, template_key: data.ab.template_key }]));
}

// The company's conversation provides the draws: a company that drew an arm (`rule_draws`, leads with A/B) has its
// DRAFT activities read once more per change; a company without draws (or an older CRM) costs no request.
export function provideAbDraws(company) {
  const drafts = ref([]);
  watch(
    () => [company.value?.id, company.value?.rule_draws?.length || 0],
    async ([id, draws]) => {
      drafts.value = [];
      if (!id || !draws) return;
      const answer = await GET_CompanyActivities(id, { kind: "draft", page_size: 100 }).catch(() => null);
      drafts.value = answer?.data?.results || [];
    },
    { immediate: true }
  );
  provide(AB_DRAWS, computed(() => abDraws(drafts.value)));
}

// A bubble asks for its message; outside a conversation that provides the draws it is always null.
export function useAbDraw(messageId) {
  const draws = inject(AB_DRAWS, null);
  return computed(() => (messageId.value && draws?.value[messageId.value]) || null);
}
