<template>
  <main class="start-screen" aria-label="TalkyKids 수업">
    <div class="welcome-tutor">
      <div v-if="loadingTopics" class="topic-bubble" role="status">
        수업을 준비하고 있어요
        <span class="loading-dots" aria-hidden="true">
          <i v-for="dot in 3" :key="dot"></i>
        </span>
      </div>
      <Avatar />
    </div>
    <button
      type="button"
      class="start-button flex items-center justify-center rounded-full font-subtitle disabled:opacity-60"
      :disabled="isLoading || loadingTopics"
      @click="handleStart"
    >
      <span class="smile" aria-hidden="true"></span>
      {{ topicsUnavailable ? "다시 시도" : "수업 시작" }}
    </button>
    <p v-if="topicsUnavailable || errorMessage" class="text-body-sm text-error" role="alert">
      {{ errorMessage || "수업을 불러오지 못했어요. 다시 시도해 주세요." }}
    </p>
  </main>
</template>

<script setup>
import { computed, ref, onBeforeUnmount, onMounted } from "vue";
import Avatar from "./Avatar.vue";

const props = defineProps({
  apiBase: { type: String, default: "" },
  isLoading: { type: Boolean, default: false },
  errorMessage: { type: String, default: "" },
});

const emit = defineEmits(["start"]);
const topic = ref("");
const catalogUpdatedAt = ref("");
const topicsUnavailable = ref(false);
const loadingTopics = computed(() => !topic.value && !topicsUnavailable.value);
let topicRequest = null;

function handleStart() {
  if (topicsUnavailable.value) return loadTopics();
  if (topic.value && !props.isLoading) emit("start", topic.value, catalogUpdatedAt.value);
}

async function loadTopics() {
  topicRequest?.abort();
  const request = new AbortController();
  topicRequest = request;
  topicsUnavailable.value = false;
  const timeout = window.setTimeout(() => request.abort(), 12000);
  try {
    const response = await fetch(`${props.apiBase}/api/topics`, {
      signal: request.signal,
    });
    if (!response.ok) throw new Error(`Topic catalog unavailable (${response.status})`);
    const payload = await response.json();
    const topics = payload?.topics;
    if (
      payload?.hasLessonMaterials !== true ||
      typeof payload.updatedAt !== "string" || !payload.updatedAt ||
      !Array.isArray(topics) || topics.length !== 50 ||
      !topics.every((topic) => typeof topic === "string" && topic.trim()) ||
      new Set(topics).size !== topics.length
    ) {
      throw new Error("Prepared topics are unavailable");
    }
    if (topicRequest !== request) return;
    catalogUpdatedAt.value = payload.updatedAt;
    topic.value = topics[Math.floor(Math.random() * topics.length)];
  } catch {
    if (topicRequest === request) topicsUnavailable.value = true;
  } finally {
    window.clearTimeout(timeout);
  }
}

onMounted(loadTopics);

onBeforeUnmount(() => {
  topicRequest?.abort();
  topicRequest = null;
});
</script>

<style scoped>
.start-screen {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 16px 24px max(16px, env(safe-area-inset-bottom));
  --start-gap: clamp(16px, 5dvh, 48px);
  gap: var(--start-gap);
}

.welcome-tutor {
  position: relative;
  width: min(70vw, 44dvh, 340px);
}

.topic-bubble {
  position: absolute;
  bottom: calc(100% + 12px);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-radius: 24px;
  background: white;
  color: #60270f;
  box-shadow: 0 4px 14px #60270f14;
  font-size: clamp(15px, 4.5vw, 19px);
  font-weight: 700;
  white-space: nowrap;
}

.topic-bubble::after {
  content: "";
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  border: 9px solid transparent;
  border-top-color: white;
}

.loading-dots {
  display: flex;
  gap: 4px;
}

.loading-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #f4b32c;
}

@media (prefers-reduced-motion: no-preference) {
  .loading-dots i { animation: connecting-bounce 1s ease-in-out infinite; }
  .loading-dots i:nth-child(2) { animation-delay: 0.14s; }
  .loading-dots i:nth-child(3) { animation-delay: 0.28s; }
}

@media (max-height: 530px) {
  .welcome-tutor { width: min(70vw, 44dvh, max(120px, 90dvh - 250px)); }
}

.start-button {
  width: min(100%, 320px);
  min-height: clamp(64px, 10dvh, 84px);
  gap: 0.45em;
  background: #ffda5d;
  color: #60270f;
  font-size: clamp(24px, 7vw, 30px);
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  box-shadow: 0 4px 0 #e9a52a, 0 7px 12px #60270f1a;
  transition: transform 120ms, box-shadow 120ms;
}

.start-button:enabled:active {
  transform: translateY(4px);
  box-shadow: none;
}

.start-button:focus-visible {
  outline: 3px solid #0059b9;
  outline-offset: 5px;
}

.smile {
  position: relative;
  width: 1.4em;
  height: 1.4em;
  border-radius: 50%;
  background:
    radial-gradient(ellipse 7% 9% at 33% 39%, currentColor 90%, transparent),
    radial-gradient(ellipse 7% 9% at 67% 39%, currentColor 90%, transparent),
    radial-gradient(ellipse 11% 7% at 22% 57%, #ff939d 90%, transparent),
    radial-gradient(ellipse 11% 7% at 78% 57%, #ff939d 90%, transparent),
    #fffaf0;
}

.smile::after {
  content: "";
  position: absolute;
  inset: 50% 34% 26%;
  border-bottom: 0.1em solid currentColor;
  border-radius: 0 0 50% 50% / 0 0 100% 100%;
}

@media (prefers-reduced-motion: reduce) {
  .start-button { transition: none; }
}

@media (orientation: landscape) and (max-height: 500px) {
  .start-screen {
    --button-width: min(40vw, 300px);
    flex-direction: row;
  }
  .welcome-tutor { width: min(40vw, 60dvh); }
  .start-button { width: var(--button-width); }
  .topic-bubble {
    bottom: calc(50% + 48px);
    left: calc(100% + var(--start-gap) + var(--button-width) / 2);
    padding-inline: 12px;
    font-size: 15px;
  }
}
</style>
