<template>
  <PageLayout :data-testid="`${panel}-settings`">
    <template #header>
      <PageHeader :title="$t('nav.leads_settings')" />
    </template>
    <nav class="settings-groups" :aria-label="$t('nav.leads_settings')">
      <BasicCard
        v-for="group in groups"
        :key="group.key"
        :title="$t(`leads.settings.groups.${group.key}`)" gap
        :data-testid="`settings-group-${group.key}`"
      >
        <div class="flex-column gap-3">
          <router-link
            v-for="section in group.sections"
            :key="section.route"
            :to="{ name: section.route }"
            class="settings-row"
            :data-testid="`settings-${section.key}`"
          >
            <FontAwesomeIcon :icon="section.icon" class="settings-row__icon" />
            <span class="settings-row__text flex-column">
              <span class="settings-row__label">{{ $t(section.labelKey) }}</span>
              <span class="t-secondary fs-200" data-testid="settings-section-about">{{ $t(`leads.settings.about.${section.key}`) }}</span>
            </span>
            <FontAwesomeIcon :icon="$icons.next" class="settings-row__go" />
          </router-link>
        </div>
      </BasicCard>
    </nav>
    <EmptyState v-if="!groups.length" icon="empty" :title="$t('leads.settings.none')" />
  </PageLayout>
</template>

<script setup>
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { SETTINGS_HUBS } from "@/components/Navigation/nav-routes";
import { useMuninStore } from "@/stores/munin";
import { useAccessStore } from "@/stores/access";

// The settings hub of CRM (the sales sections) and of Outreach (the sending ones): one screen, the route's panel picks
// its hub (SETTINGS_HUBS). A section whose module is off is not listed, nor one that needs a newer backend
// (`minVersion`), nor one whose area (its route's `meta.area`) the user cannot read: the guard would refuse it. The
// sections sit in one card per group; each says in one line what it changes.

const munin = useMuninStore();
const access = useAccessStore();
const route = useRoute();
const router = useRouter();
const panel = computed(() => (route.meta?.panel === "outreach" ? "outreach" : "leads"));
const hub = computed(() => SETTINGS_HUBS[panel.value]);
const readable = (section) => access.can(router.resolve({ name: section.route }).meta.area);
const present = (section) =>
  munin.isModuleEnabled(section.module) && (!section.minVersion || munin.isModuleAtLeast(section.module, section.minVersion));
const sections = computed(() => hub.value.sections.filter((section) => present(section) && readable(section)));
// One card per group (CRM: Sales process · Automation; Outreach: Sending · Replies); an empty group is not rendered.
const groups = computed(() =>
  hub.value.groups.map((key) => ({ key, sections: sections.value.filter((section) => section.group === key) })).filter(
    (group) => group.sections.length
  )
);
</script>

<style scoped>
/* Each hub has two groups since the CRM / Outreach split: they share the width instead of leaving a third track empty. */
.settings-groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: var(--space-8);
  align-items: start;
}
.settings-row {
  display: flex;
  align-items: center;
  gap: var(--space-8);
  min-height: var(--space-12);
  padding: 0 var(--space-8);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  background: var(--surface-base);
  color: var(--text-body);
  text-decoration: none;
}
.settings-row__icon {
  width: var(--space-5);
  color: var(--text-muted);
}
.settings-row__text {
  flex: 1;
  gap: var(--space-1);
  padding: var(--space-3) 0;
}
.settings-row__label {
  font-weight: 600;
}
.settings-row__go {
  color: var(--text-muted);
}
</style>
