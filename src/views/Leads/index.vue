<template>
  <DesktopOnly v-if="route.meta?.desktop">
    <router-view />
  </DesktopOnly>
  <!-- Settings and its sections: full width, one scroller, usable on a phone (wide tables scroll in their box) -->
  <div v-else-if="route.meta?.page" class="leads-page h-100 ovy-auto" data-testid="leads-page">
    <router-view />
  </div>
  <div v-else class="leads" :class="{ 'leads--detail': hasDetail, 'leads--solo': !hasColumn, 'leads--focus': isFocus }" data-testid="leads-layout">
    <!-- Outreach: the conversations; CRM: the companies, beside a card at a desk -->
    <aside v-if="hasColumn" class="leads__inbox">
      <Inbox v-if="hasInbox" />
      <Companies v-else embedded />
    </aside>
    <section v-if="hasDetail" class="leads__detail">
      <router-view />
    </section>
    <section v-else-if="pickKey" class="leads__placeholder" data-testid="leads-detail-pick">
      <p>{{ $t(pickKey) }}</p>
    </section>
    <!-- desktop, empty queue: the right pane says why it is empty and where the work is -->
    <section v-else class="leads__placeholder" data-testid="leads-detail-empty">
      <EmptyState
        icon="empty"
        :title="$t('leads.inbox.detail_empty_title')"
        :message="$t('leads.inbox.detail_empty')"
      >
        <router-link
          v-if="isDesktop"
          class="leads__open-board t-accent"
          :to="{ name: 'LeadsBoard' }"
          data-testid="leads-open-board"
        >
          {{ $t("leads.inbox.open_board") }}
        </router-link>
      </EmptyState>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, watch } from "vue";
import { useRoute } from "vue-router";
import { GET_Policy } from "@/api/communicator/api";
import { useIsDesktop } from "@/composables/useIsDesktop";
import { AREAS } from "@/configs/areas";
import { useAccessStore } from "@/stores/access";
import { useApprovalsStore } from "@/stores/approvals";
import { useLeadsReviewStore } from "@/stores/leadsReview";
import { useLeadsThreadStore } from "@/stores/leadsThread";
import { useMuninStore } from "@/stores/munin";
import { applyPolicy } from "@/utils/leadsTime";
import { outboundOn } from "@/utils/leadsOutbound";
import Companies from "./Companies.vue";
import DesktopOnly from "./DesktopOnly.vue";
import Inbox from "./Inbox.vue";

// The layout of both panels. Desktop-only screens (board, import) take the full width, `page` screens too.
// Outreach: the Inbox is the left column; a phone stacks the screens (Inbox, or the open draft/thread), >= 1024 px shows
// both as columns, a conversation only from 1440 px. CRM: a company card (or a new company) with the company list as its
// column from 1440 px. Without the column's module the detail takes the whole width.
const route = useRoute();
const munin = useMuninStore();
const reviewQueue = useLeadsReviewStore();
// k5 (walk 4): the empty detail pane speaks of the chip the column shows; Drafts asks for a draft only while any wait.
const PICK_KEYS = { all: "leads.inbox.pick_all", waiting: "leads.inbox.pick_waiting", replied: "leads.inbox.pick_replied" };
const threadColumn = useLeadsThreadStore();
const pickKey = computed(() => PICK_KEYS[threadColumn.inboxFilter] || (reviewQueue.count ? "leads.inbox.pick" : ""));
const isDesktop = useIsDesktop();
// The same instance may serve both panels (one component on both parent routes): everything follows the route.
const isOutreach = computed(() => route.meta?.panel === "outreach");
const hasInbox = computed(() => isOutreach.value && munin.isModuleEnabled("communicator"));
const hasColumn = computed(() => hasInbox.value || (!isOutreach.value && munin.isModuleEnabled("leads")));
// The Inbox route is the column alone; every other screen is the detail.
const hasDetail = computed(() => !hasInbox.value || route.name !== "LeadsInbox");
// A company card and a conversation need the width: below 1440 px they hide the column (it stays mounted, so its chip
// and scroll survive); from 1440 px the column stays beside them.
const FOCUS_ROUTES = ["LeadsThread", "LeadsConversation"];
const isFocus = computed(() => FOCUS_ROUTES.includes(route.name));

// Times read in the channel's zone (the send policy's); without it they stay in the browser's. The same
// answer says whether today's cap is used up — what a waiting mail needs before it names an hour.
onMounted(async () => {
  if (!munin.isModuleEnabled("communicator")) return;
  try {
    applyPolicy((await GET_Policy()).data);
  } catch {
    applyPolicy(null);
  }
});

// The Approvals nav badge (Outreach): drafts of every channel, polled while that panel is open.
const approvals = useApprovalsStore();
const access = useAccessStore();
// munin and access may still be loading at mount (a hard refresh): start once both say yes.
watch(
  () => isOutreach.value && outboundOn(munin, "communicator") && access.can(AREAS.COMMUNICATOR_REVIEW),
  (on) => (on ? approvals.start() : approvals.stop()),
  { immediate: true }
);
onUnmounted(() => approvals.stop());
</script>

<style scoped>
/* The app content column clips (overflow: hidden) — the layout is its own scroller, so long threads
   and the Review edit form stay reachable and the sticky Review actions pin to its bottom. */
.leads {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  height: 100%;
  overflow-y: auto;
}
.leads__placeholder {
  display: none;
}
@media (max-width: 1023px) {
  .leads--detail .leads__inbox {
    display: none;
  }
  /* A phone shows the open screen alone at the height of the view: its PageLayout scrolls, so the Review actions in
     its footer stay pinned at the bottom (Review keeps the tab bar off, meta.noBottomBar). */
  .leads--detail {
    grid-template-rows: minmax(0, 1fr);
  }
}
@media (min-width: 1024px) {
  .leads {
    grid-template-columns: 360px minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    overflow: hidden;
  }
  .leads--solo {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* 1440 px has no breakpoint mixin: the range is written out (N21) */
@media (min-width: 1024px) and (max-width: 1439px) {
  .leads--focus {
    grid-template-columns: minmax(0, 1fr);
  }
  .leads--focus .leads__inbox {
    display: none;
  }
}
@media (min-width: 1024px) {
  .leads__inbox {
    border-right: 1px solid var(--border-subtle);
  }
  .leads__inbox,
  .leads__detail {
    overflow-y: auto;
  }
  .leads__placeholder {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    align-items: center;
    justify-content: center;
    padding: var(--space-10);
    color: var(--text-secondary);
    text-align: center;
  }
  .leads__placeholder p {
    margin: 0;
  }
  .leads__open-board {
    min-height: 32px;
    display: inline-flex;
    align-items: center;
    text-decoration: underline;
  }
}
</style>
