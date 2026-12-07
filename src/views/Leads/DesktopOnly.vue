<template>
  <!-- the app content column clips (overflow: hidden): the screen's PageLayout is its one scroll box -->
  <div v-if="isDesktop" class="h-100" data-testid="desktop-page">
    <slot />
  </div>
  <EmptyState
    v-else
    icon="columns"
    :title="$t('leads.desktop_only.title')"
    :message="$t('leads.desktop_only.message')"
    data-testid="desktop-only"
  >
    <BasicButton size="lg" data-testid="desktop-only-back" @click="router.push({ name: back.name })">{{ $t(back.labelKey) }}</BasicButton>
  </EmptyState>
</template>

<script setup>
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useIsDesktop } from "@/composables/useIsDesktop";

// Below 1024 px a desktop screen says so and leads back, with a button, to its phone screen (Reports: the pipeline) or its
// panel's list — never a broken layout.
const isDesktop = useIsDesktop();
const route = useRoute();
const router = useRouter();
// A route may name its phone screen (`meta.desktopBack` = { name, labelKey }); else its panel's list: the Inbox in
// Outreach, the companies in CRM.
const PANEL_BACK = {
  outreach: { name: "LeadsInbox", labelKey: "leads.desktop_only.back" },
  leads: { name: "LeadsCompanies", labelKey: "leads.desktop_only.back_companies" },
};
const back = computed(() => route.meta.desktopBack || PANEL_BACK[route.meta.panel] || PANEL_BACK.leads);
</script>
