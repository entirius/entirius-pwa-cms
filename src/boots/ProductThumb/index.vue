<template>
  <div class="product-thumb">
    <img v-if="src" :src="resolveMediaUrl(src)" :alt="alt" class="product-thumb__img" loading="lazy" />
    <FontAwesomeIcon v-else :icon="$icons.image" class="product-thumb__placeholder t-muted" aria-hidden="true" />
  </div>
</template>

<script setup>
// A product's picture in a list row (40 px square): the API's media path or a full URL, else the image placeholder.
// `alt` is the product's name.
import { resolveMediaUrl } from "@/utils/resolveMediaUrl";

defineProps({
  src: { type: String, default: "" },
  alt: { type: String, default: "" },
});
</script>

<style lang="scss" scoped>
.product-thumb {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: var(--space-10);
  height: var(--space-10);
  overflow: hidden;
  border-radius: var(--radius-base);
  background: var(--surface-raised);
}

.product-thumb__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.product-thumb__placeholder {
  font-size: var(--fs-300);
}
</style>
