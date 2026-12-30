<template>
  <section class="captions" aria-label="실시간 자막">
    <div v-for="speaker in speakers" :key="speaker.id" class="track" :class="speaker.id">
      <button
        type="button"
        class="caption-switch"
        :aria-label="speaker.label + ' 자막'"
        :aria-pressed="enabled[speaker.id]"
        :title="speaker.label + (enabled[speaker.id] ? ' 자막 끄기' : ' 자막 켜기')"
        @click="enabled[speaker.id] = !enabled[speaker.id]"
      >
        <span class="speaker-label">
          {{ speaker.label }}
          <span class="speech-bubble" aria-hidden="true"></span>
        </span>
      </button>
      <div v-if="enabled[speaker.id]" class="caption-text">
        <span>{{ captions[speaker.id] }}</span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { reactive } from "vue";

defineProps({ captions: Object });

const speakers = [
  { id: "model", label: "튜터" },
  { id: "user", label: "나" },
];
const enabled = reactive({ model: true, user: true });
</script>

<style scoped>
.captions {
  flex: none;
  display: grid;
  margin-top: clamp(4px, 0.9dvh, 8px);
}

.track, .caption-switch, .speaker-label {
  display: flex;
  align-items: center;
}

.track {
  min-width: 0;
  gap: 10px;
  --speaker: #0059b9;
  --tint: #edf5ff;
}

.track.user {
  --speaker: #097365;
  --tint: #edf8f5;
}

.caption-switch {
  flex: none;
  width: 62px;
  min-height: 44px;
  color: var(--speaker);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: -0.02em;
  border-radius: 8px;
}

.speaker-label {
  justify-content: center;
  gap: 5px;
  width: 100%;
  padding: 4px 0;
  background: var(--tint);
  border-radius: 999px;
  line-height: 16px;
  transition: background-color 150ms, transform 150ms;
}

.speech-bubble {
  display: grid;
  place-items: center;
  width: 16px;
  height: 13px;
  border: 1.5px solid currentColor;
  border-radius: 7px 7px 7px 2px;
}

.caption-switch[aria-pressed="true"] .speech-bubble {
  background: currentColor;
}

.caption-switch[aria-pressed="true"] .speech-bubble::before {
  content: "";
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: white;
  box-shadow: -3.5px 0 white, 3.5px 0 white;
}

.caption-switch[aria-pressed="false"] {
  --speaker: #707987;
  --tint: #f4f5f7;
}

.caption-switch:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
.caption-switch:active .speaker-label { transform: scale(0.94); }

/* Keep the newest words in view as a long utterance grows. */
.caption-text {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  height: 2lh;
  overflow: hidden;
  overflow-wrap: anywhere;
  color: #293445;
  font-size: clamp(12px, 2.1dvh - 1px, 15px);
  line-height: 1.4;
  letter-spacing: -0.01em;
}

.caption-text span {
  display: flex;
  align-items: flex-end;
  width: 100%;
  max-height: 100%;
}

@media (max-height: 650px) {
  .track { gap: 8px; }
  .caption-switch { width: 56px; min-height: 40px; }
}

@media (max-height: 520px) {
  .caption-switch { min-height: 36px; }
}

@media (orientation: landscape) and (max-height: 365px) {
  .caption-switch { min-height: 34px; }
}

@media (prefers-reduced-motion: reduce) {
  .speaker-label { transition: none; }
}
</style>
