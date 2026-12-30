<template>
  <div class="lesson-text rounded-lg border border-grey-100 bg-grey-50 text-on-surface" lang="en">
    <div ref="viewport" class="reading-area">
      <div ref="copy" class="copy">
        <p v-for="(paragraph, index) in paragraphs" :key="index">{{ paragraph }}</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

const props = defineProps({ text: String });
const paragraphs = computed(() => props.text.split(/\n\s*\n/));
const viewport = ref(null);
const copy = ref(null);
let observer;

// Measure the actual wrapping, including the loaded font and paragraph breaks.
function fitText() {
  const area = viewport.value;
  const content = copy.value;
  if (!area?.clientHeight || !area.clientWidth) return;

  const height = area.getBoundingClientRect().height;
  const step = 0.5;
  let low = 1;
  let high = 20 / step;
  while (low < high) {
    const size = Math.ceil((low + high) / 2);
    content.style.fontSize = `${size * step}px`;
    if (content.getBoundingClientRect().height <= height) low = size;
    else high = size - 1;
  }
  content.style.fontSize = `${low * step}px`;
}

watch(paragraphs, fitText, { flush: "post" });
onMounted(() => {
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(fitText);
    observer.observe(viewport.value);
  }
  document.fonts?.addEventListener("loadingdone", fitText);
  fitText();
});
onBeforeUnmount(() => {
  observer?.disconnect();
  document.fonts?.removeEventListener("loadingdone", fitText);
});
</script>

<style scoped>
.lesson-text {
  flex: 1;
  min-height: 0;
  padding: clamp(8px, 1.6dvh, 16px);
}

.reading-area {
  display: flex;
  align-items: center;
  height: 100%;
  overflow: hidden;
}

.copy {
  width: 100%;
  font-size: 16px;
  line-height: 1.4;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.copy p + p { margin-top: 0.65em; }
.copy p:first-child:not(:only-child) { font-weight: 600; }

@media (max-height: 600px) {
  .lesson-text { padding: 5px 6px; }
  .copy { line-height: 1.3; }
  .copy p + p { margin-top: 0.4em; }
}

@media (orientation: landscape) and (max-height: 500px) {
  .copy { columns: 2; column-gap: 1.25em; }
}
</style>
