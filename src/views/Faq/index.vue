<template>
  <div class="faq-panel h-100">
    <!-- Create and edit share one component: keyed by the address, so another record never opens in the last one's form. -->
    <router-view :key="$route.path" />
  </div>
</template>

<script>
export default {
  name: "FaqPanel",
};
</script>

<style lang="scss" scoped>
.faq-panel {
  display: flex;
  flex-direction: column;
}
</style>
