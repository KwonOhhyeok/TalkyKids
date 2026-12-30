<template>
  <main class="demo">
    <section class="panel">
      <header>
        <Avatar class="tutor-preview" :speaking="playing" />
        <div>
          <p class="brand">TalkyKids</p>
          <h1>튜터 목소리 듣기</h1>
          <p class="model">{{ GEMINI_LIVE_MODEL_ID }} · 여성 음성 {{ voices.length.toLocaleString() }}개</p>
        </div>
      </header>

      <div class="filters">
        <label>
          언어
          <select v-model="language" :disabled="busy">
            <option value="">전체 언어</option>
            <option value="en">영어 전체</option>
            <option v-for="code in languages" :key="code" :value="code">
              {{ languageNames.of(code) }} ({{ code }})
            </option>
          </select>
        </label>
        <label>
          음성 검색
          <input v-model.trim="search" type="search" placeholder="이름 또는 ID" :disabled="busy" />
        </label>
      </div>

      <label>
        목소리 ({{ filtered.length.toLocaleString() }}개)
        <select v-model="selected" :disabled="busy || !filtered.length">
          <option v-if="!filtered.length" value="">검색 결과가 없어요</option>
          <option v-for="voice in filtered" :key="voice.id" :value="voice.id">
            {{ voice.display_name }} · {{ voice.language_code }} · {{ voice.id }}
          </option>
        </select>
      </label>
      <button class="play" :disabled="!busy && (!selected || !instruction)" @click="busy ? stop() : play()">
        <span class="material-symbols-outlined" aria-hidden="true">{{ busy ? 'stop' : 'volume_up' }}</span>
        {{ busy ? '중지' : '첫 문장 듣기' }}
      </button>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else-if="busy && !playing" role="status">목소리를 준비하고 있어요.</p>
      <p v-else-if="transcript" class="transcript" lang="en">{{ transcript }}</p>
      <p v-if="topic" class="topic">수업 주제 · {{ topic }}</p>
      <button v-if="!instruction && error" class="retry" @click="loadLesson">수업 자료 다시 불러오기</button>
    </section>
  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Avatar from "./Avatar.vue";
import voices from "../config/femaleVoices.json";
import { buildSystemInstruction, PREVIEW_GREETING } from "../config/systemPrompt";
import { apiBase, getGeminiToken } from "../services/api";
import { GeminiLiveSession, GEMINI_LIVE_MODEL_ID, TUTOR_VOICE } from "../services/geminiLive";
import { loadPublishedLesson } from "../services/lessonGenerator";

const languageNames = new Intl.DisplayNames(["ko"], { type: "language" });
const languages = [...new Set(voices.map(voice => voice.language_code))].sort();
const language = ref("");
const search = ref("");
const selected = ref(TUTOR_VOICE);
const filtered = computed(() => {
  const term = search.value.toLowerCase();
  return voices.filter(voice =>
    voice.language_code.startsWith(language.value) &&
    [voice.display_name, voice.id].some(value => value.toLowerCase().includes(term))
  );
});

const topic = ref("");
const instruction = ref("");
const error = ref("");
const transcript = ref("");
const busy = ref(false);
const playing = ref(false);
let session = null;
let timer;

watch(filtered, list => {
  if (!list.some(voice => voice.id === selected.value)) selected.value = list[0]?.id ?? "";
});
watch(selected, () => {
  transcript.value = "";
  if (instruction.value) error.value = "";
});

async function loadLesson() {
  error.value = "";
  try {
    const response = await fetch(`${apiBase}/api/topics`, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error();
    const { topics, updatedAt } = await response.json();
    const choice = topics[Math.floor(Math.random() * topics.length)];
    const material = await loadPublishedLesson(choice, updatedAt, { apiBase });
    topic.value = choice;
    instruction.value = buildSystemInstruction(material, choice);
  } catch {
    error.value = "수업 자료를 불러오지 못했어요.";
  }
}

function stop() {
  clearTimeout(timer);
  const previous = session;
  session = null;
  busy.value = false;
  playing.value = false;
  previous?.stop();
  previous?.audioContext?.close();
}

async function play() {
  if (busy.value || !selected.value || !instruction.value) return;
  transcript.value = "";
  error.value = "";
  busy.value = true;
  let complete = false;
  let heardAudio = false;
  function fail() {
    if (session !== current) return;
    stop();
    error.value = "음성을 재생하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  const current = new GeminiLiveSession({
    voiceName: selected.value,
    systemInstruction: instruction.value,
    debug: false,
    onTranscript: ({ text }) => { transcript.value += text; },
    onAudioStart: () => {
      heardAudio = true;
      playing.value = true;
    },
    onAudioEnd: () => {
      playing.value = false;
      if (complete) stop();
    },
    onTurnComplete: () => {
      complete = true;
      if (!heardAudio) fail();
      else if (!playing.value) stop();
    },
    onStatus: status => {
      if (status === "error" || (status === "closed" && !complete)) fail();
    },
  });
  session = current;
  timer = setTimeout(fail, 30000);
  try {
    await current.preparePlayback();
    if (session !== current) return;
    const ephemeralToken = await getGeminiToken();
    if (session !== current) return;
    await current.connect({ ephemeralToken });
    if (session === current) current.sendText(PREVIEW_GREETING);
  } catch {
    fail();
  }
}

onMounted(loadLesson);
onBeforeUnmount(stop);
</script>

<style scoped>
.demo {
  display: grid;
  min-height: 100dvh;
  place-items: center;
  padding: 20px;
  background: #f5f7fc;
}
.panel {
  display: grid;
  gap: 20px;
  width: min(100%, 480px);
  min-width: 0;
  padding: clamp(18px, 5vw, 32px);
  background: white;
  border: 1px solid #e5e8eb;
  border-radius: 24px;
  box-shadow: 0 10px 40px #1935540b;
}
header, .play { display: flex; align-items: center; gap: 12px; }
.tutor-preview { width: 72px; }
.brand { color: #0059b9; font-weight: 700; }
h1 { font-size: 23px; font-weight: 700; letter-spacing: -0.04em; }
.model, .topic, [role="status"] { color: #595f69; font-size: 13px; }
.filters { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
label { display: grid; gap: 6px; min-width: 0; font-weight: 600; font-size: 14px; }
input, select {
  width: 100%;
  min-width: 0;
  height: 44px;
  padding-inline: 12px;
  border: 1px solid #d8dce5;
  border-radius: 12px;
  font-weight: 400;
  font-size: 14px;
}
select { padding-right: 34px; text-overflow: ellipsis; }
.play {
  justify-content: center;
  background: #0059b9;
  color: white;
  font-weight: 600;
  min-height: 54px;
  border-radius: 16px;
}
.play:disabled { opacity: 0.55; }
.transcript { padding: 12px 16px; background: #f0f6ff; border-radius: 12px; }
[role="alert"] { color: #b02a31; }
.retry { color: #0059b9; }
@media (max-width: 410px) {
  .filters { grid-template-columns: 1fr; }
  .tutor-preview { width: 54px; }
  h1 { font-size: 20px; }
}
</style>
