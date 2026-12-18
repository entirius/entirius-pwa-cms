<template>
  <div
    v-if="text"
    class="env-banner bg-warning-subtle t-strong fs-300 fw-600 txt-center"
    role="note"
    data-fid="env-banner"
  >
    {{ text }}
  </div>
</template>

<script setup>
// The deployment's VUE_APP_ENV_BANNER over every screen, login included, so a test or staging CMS is never taken for
// production. Nothing renders when it is unset.
import { envBanner } from "@/utils/envBanner";

const text = envBanner();
</script>

<style lang="scss" scoped>
// In the flow above the shell: the document never scrolls (App.vue #app), so the bar stays in view without `sticky`.
// No z-index: a full-screen drawer or menu opens over it, its header and close button stay whole.
.env-banner {
  flex: none;
  padding: var(--space-3) var(--space-5);
  border-bottom: 2px solid var(--warning);
}
</style>
