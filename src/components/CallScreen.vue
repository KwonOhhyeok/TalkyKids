<template>
  <div
    class="relative flex h-dvh min-h-dvh w-full flex-col overflow-clip bg-background text-on-background font-body"
    :class="{ 'live-call': status === 'live' }"
  >
    <header
      class="sticky top-0 z-50 flex h-16 w-full shrink-0 items-center justify-between border-b border-grey-100 bg-surface/80 px-h-padding pt-[env(safe-area-inset-top)] backdrop-blur-md"
      :class="{ 'lesson-header': showLessonMaterial }"
      :inert="isChatOpen"
    >
      <div class="flex w-1/3 items-center justify-start gap-xs">
        <span class="font-subtitle text-subtitle text-secondary" role="timer" aria-label="남은 통화 시간">{{ timer }}</span>
      </div>
      <div class="flex w-1/3 justify-center">
        <h1 class="font-display-large text-display-large text-primary tracking-tight">TalkyKids</h1>
      </div>
      <div class="flex w-1/3 items-center justify-end gap-xs" aria-live="polite" aria-atomic="true">
        <span class="h-2 w-2 rounded-full" :class="statusDotClass"></span>
        <span class="font-subtitle text-subtitle text-on-surface">{{ statusLabel }}</span>
      </div>
    </header>

    <!-- Connecting Overlay -->
    <div v-if="status === 'connecting'" class="absolute inset-0 z-30 grid place-items-center bg-scrim px-h-padding backdrop-blur-sm">
      <div class="grid min-w-[220px] justify-items-center gap-sm rounded-xl border border-grey-200 bg-background-layered p-lg shadow-xl" role="status">
        <span class="font-heading text-heading text-on-surface" aria-live="polite">{{ connectingStepText }}</span>
        <span class="font-caption text-caption text-secondary">잠시만 기다려 주세요</span>
        <span class="inline-flex items-center gap-1.5 mt-1" aria-hidden="true">
          <i class="h-2 w-2 rounded-full bg-warning" style="animation: connecting-bounce 1s ease-in-out infinite"></i>
          <i class="h-2 w-2 rounded-full bg-warning" style="animation: connecting-bounce 1s ease-in-out infinite 0.14s"></i>
          <i class="h-2 w-2 rounded-full bg-warning" style="animation: connecting-bounce 1s ease-in-out infinite 0.28s"></i>
        </span>
        <button
          class="mt-sm rounded-lg bg-grey-100 px-md py-sm font-body-sm text-body-sm text-on-surface transition-colors hover:bg-grey-200"
          @click="cancelConnecting"
        >
          취소
        </button>
      </div>
    </div>

    <InterestPopup
      v-if="showInterestPopup && status === 'idle'"
      :key="sessionId"
      :api-base="apiBase"
      :is-loading="isGeneratingLesson"
      :error-message="lessonGenerationError"
      @start="handleInterestStart"
    />

    <main
      v-else
      class="flex-1 px-h-padding"
      :class="showLessonMaterial ? 'lesson-screen' : 'overflow-y-auto py-lg pb-[112px]'"
      :inert="isChatOpen"
      style="overscroll-behavior: contain"
    >
      <template v-if="status === 'ended'">
        <SessionSummary
          :duration-seconds="seconds"
          :turn-count="finishedTurnCount"
          :lesson-topic="selectedTopic"
          :feedback-state="feedbackState"
          :feedback-items="feedbackItems"
          @retryFeedback="requestFeedback"
          @viewChat="openChat"
          @practiceAgain="practiceAgain"
          @newTopic="returnToTopicPicker"
        />
      </template>

      <!-- 에러 상태 -->
      <template v-else-if="status === 'error' || status === 'closed'">
        <div class="mx-auto flex min-h-[calc(100dvh-176px)] w-full max-w-md flex-col items-center justify-center gap-lg">
          <div class="flex h-16 w-16 items-center justify-center rounded-full bg-error-container">
            <span class="material-symbols-outlined text-4xl text-error">error</span>
          </div>
          <div class="text-center">
            <h2 class="font-heading-lg text-heading-lg text-on-surface">{{ errorInfo.title }}</h2>
            <p class="mt-xs font-body text-body text-secondary">{{ errorInfo.message }}</p>
          </div>
          <button
            class="rounded-xl bg-primary px-xl py-md font-subtitle text-subtitle text-on-primary transition-colors hover:bg-blue-hover active:scale-[0.98]"
            @click="startCall"
          >
            다시 시도
          </button>
        </div>
      </template>

      <template v-else-if="status !== 'ending'">
        <section class="lesson-layout mx-auto flex w-full max-w-2xl flex-col justify-center" :class="{ 'live-layout': status === 'live' }">
          <LessonScene
            v-if="showLessonMaterial"
            :topic="selectedTopic"
            :material="lessonMaterial"
            :utterance="lastCaption"
            :speaking="isModelSpeaking"
            :listening="isUserSpeaking"
          />
          <LiveCaptions v-if="status === 'live'" class="lesson-captions" :captions="captions" />

          <div v-if="status === 'live'" class="speaking flex items-center justify-center gap-2 text-primary" role="status">
            <span class="wave flex items-center gap-[3px]" aria-hidden="true">
              <i v-for="bar in 4" :key="bar" class="pulse-subtle" :style="{ animationDelay: bar * 150 + 'ms' }"></i>
            </span>
            {{ statusDisplayText }}
          </div>
        </section>
      </template>
    </main>

    <ControlBar
      v-if="isCallActive"
      :call-active="status === 'live'"
      :in-flow="showLessonMaterial"
      :inert="isChatOpen || status === 'connecting'"
      :connecting="status === 'connecting'"
      :mic-muted="isMicMuted"
      :mic-waiting="isAwaitingGreeting"
      @toggleCall="showEndCallConfirm = true"
      @toggleMic="toggleMic"
      @toggleChat="openChat"
      @toggleMenu="toggleMenu"
    />

    <!-- Chat Panel -->
    <ChatPanel
      :open="isChatOpen"
      :log="mergedConversationLog"
      @close="closeChat"
    />

    <!-- Settings Sheet -->
    <section
      class="fixed inset-x-0 bottom-0 z-[70] flex min-h-[55dvh] max-h-[70dvh] flex-col overflow-y-auto rounded-t-xl border-t border-grey-200 bg-background-layered p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl transition-transform duration-300 sm:p-5"
      :class="isSettingsOpen ? 'translate-y-0' : 'translate-y-[calc(100%+16px)]'"
      role="dialog"
      aria-modal="true"
      aria-label="설정"
    >
      <div class="flex items-center justify-between text-on-surface font-bold">
        <span>세션 설정</span>
        <button class="rounded-lg border border-grey-200 bg-background-layered px-3 py-1.5 text-xs font-bold text-on-surface transition-colors hover:bg-grey-100" @click="toggleMenu">닫기</button>
      </div>
      <div class="flex flex-wrap gap-2.5 mt-3">
        <button class="rounded-lg border border-grey-200 bg-background-layered px-3 py-1.5 text-xs font-bold text-on-surface transition-colors hover:bg-grey-100" @click="returnToTopicPicker">새 세션 시작</button>
        <button class="rounded-lg border border-grey-200 bg-background-layered px-3 py-1.5 text-xs font-bold text-on-surface transition-colors hover:bg-grey-100" @click="playLastTts">마지막 TTS 재생</button>
        <button class="rounded-lg border border-grey-200 bg-background-layered px-3 py-1.5 text-xs font-bold text-on-surface transition-colors hover:bg-grey-100" @click="downloadCurrentTtsWav">TTS WAV 저장</button>
        <button class="rounded-lg border border-grey-200 bg-background-layered px-3 py-1.5 text-xs font-bold text-on-surface transition-colors hover:bg-grey-100" @click="showTtsDebugSummary">TTS 진단 로그</button>
        <button
          v-if="isDebugModeEnabled"
          class="rounded-lg border border-grey-200 bg-background-layered px-3 py-1.5 text-xs font-bold text-on-surface transition-colors hover:bg-grey-100"
          @click="openAdminPanel"
        >
          Admin Mode
        </button>
      </div>
      <div class="mt-4 bg-blue-light border border-grey-200 rounded-xl text-secondary text-xs leading-relaxed p-3">
        {{ analysis || "통화를 종료하면 분석을 요청합니다." }}
      </div>
    </section>

    <!-- Admin Panel -->
    <section
      v-if="isDebugModeEnabled && isAdminPanelOpen"
      class="fixed inset-3 z-[90] grid place-items-center bg-navy/40 backdrop-blur-sm"
      aria-label="Admin Mode"
    >
      <div class="w-full max-w-5xl h-[min(90vh,calc(100dvh-32px))] bg-white dark:bg-navy rounded-2xl border border-navy/10 dark:border-white/10 shadow-2xl p-4 flex flex-col gap-3">
        <div class="flex items-center justify-between text-navy dark:text-white font-bold">
          <span>Admin Mode</span>
          <button class="px-3 py-1.5 rounded-lg border border-navy/10 dark:border-white/10 bg-white dark:bg-navy text-navy dark:text-white text-xs font-bold hover:bg-navy/10 dark:hover:bg-white/10 transition-colors" @click="closeAdminPanel">Close</button>
        </div>
        <div class="flex-1 min-h-0 grid grid-rows-2 gap-3">
          <label class="flex flex-col gap-1.5 min-h-0">
            <div class="flex items-center justify-between gap-2.5">
              <span class="text-xs font-semibold text-navy/60 dark:text-white/60">System Prompt</span>
              <button
                type="button"
                class="px-2.5 py-1 rounded-lg border border-navy/10 dark:border-white/10 bg-white dark:bg-navy text-navy dark:text-white text-[11px] font-bold hover:bg-navy/10 dark:hover:bg-white/10 transition-colors"
                @click="resetAdminPrompt"
              >
                Reset
              </button>
            </div>
            <textarea
              v-model="adminPrompt"
              class="w-full h-full min-h-0 resize-none border border-navy/10 bg-navy/5 dark:bg-white/5 text-navy dark:text-white rounded-xl p-3 text-xs leading-relaxed font-mono"
              spellcheck="false"
            ></textarea>
          </label>
          <label class="flex flex-col gap-1.5 min-h-0">
            <span class="text-xs font-semibold text-navy/60 dark:text-white/60">Console Logs</span>
            <textarea
              class="w-full h-full min-h-0 resize-none border border-white/20 bg-navy text-white rounded-xl p-3 text-xs leading-relaxed font-mono"
              :value="adminLogText"
              readonly
              spellcheck="false"
            ></textarea>
          </label>
        </div>
      </div>
    </section>

    <CallDialog
      v-if="showDurationPicker"
      :title="chosenMinutes ? '수업 준비 중' : '얼마나 대화할까요?'"
      :description="chosenMinutes ? `${chosenMinutes}분 통화를 선택했어요.` : '시간을 고르면 수업이 시작돼요. 마이크 사용을 허용하면 선생님이 먼저 인사해요.'"
      @cancel="cancelDurationPicker"
    >
      <div class="mt-md rounded-xl bg-blue-light p-sm">
        <p class="break-words font-body-sm text-body-sm font-semibold">{{ selectedTopic }}</p>
        <p class="mt-xs flex items-center gap-xs font-body-sm text-body-sm text-secondary" role="status">
          <span
            v-if="isGeneratingLesson"
            class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary motion-reduce:animate-none"
            aria-hidden="true"
          ></span>
          {{ lessonPreparationMessage }}
        </p>
      </div>
      <div v-if="!chosenMinutes" class="mt-md grid grid-cols-3 gap-xs">
        <button
          v-for="minutes in CALL_DURATIONS"
          :key="minutes"
          type="button"
          class="rounded-xl border border-grey-200 bg-surface px-xs py-md font-semibold text-primary transition-colors hover:border-primary hover:bg-blue-light"
          @click="chooseCallDuration(minutes)"
        >{{ minutes }}분</button>
      </div>
      <button type="button" class="mt-md w-full rounded-lg py-sm text-secondary hover:bg-grey-100" @click="cancelDurationPicker">
        첫 화면으로 돌아가기
      </button>
    </CallDialog>

    <CallDialog
      v-if="showEndCallConfirm"
      title="수업을 끝내시겠어요?"
      description="지금까지 말한 표현으로 피드백을 받을 수 있어요."
      @cancel="showEndCallConfirm = false"
    >
      <div class="mt-md flex gap-xs">
        <button class="flex-1 rounded-xl bg-grey-100 py-sm hover:bg-grey-200" @click="showEndCallConfirm = false">계속하기</button>
        <button class="flex-1 rounded-xl bg-red py-sm font-semibold text-white hover:bg-red/90" @click="endCall('manual')">종료</button>
      </div>
    </CallDialog>

    <CallDialog v-if="status === 'ending'" title="통화가 종료되었어요" :description="callEndMessage">
      <button
        class="mt-md w-full rounded-xl bg-primary py-sm font-semibold text-on-primary hover:bg-blue-hover"
        @click="showFeedback"
      >확인</button>
    </CallDialog>
  </div>
</template>

<script setup>
import { ref, computed, onBeforeUnmount, onMounted } from "vue";
import ControlBar from "./ControlBar.vue";
import ChatPanel from "./ChatPanel.vue";
import LessonScene from "./LessonScene.vue";
import LiveCaptions from "./LiveCaptions.vue";
import CallDialog from "./CallDialog.vue";
import InterestPopup from "./InterestPopup.vue";
import SessionSummary from "./SessionSummary.vue";
import { GEMINI_LIVE_MODEL_ID, GeminiLiveSession } from "../services/geminiLive";
import { SessionArchive } from "../services/sessionArchive";
import { loadPublishedLesson } from "../services/lessonGenerator";
import {
  DEFAULT_SYSTEM_INSTRUCTION,
  LESSON_GREETING,
  buildSystemInstruction,
} from "../config/systemPrompt";
import { apiBase, getGeminiToken, postJsonWithTimeout } from "../services/api";
import { classifyError } from "../utils/errorClassifier";

const CALL_DURATIONS = [5, 10, 30];
const chosenMinutes = ref(0);
const seconds = ref(0);
const callDeadline = ref(0);
const timer = computed(() => formatTime(Math.max(0, chosenMinutes.value * 60 - seconds.value)));
let timerId = null;
let expiryId = null;
let callRequestSeq = 0;
let sessionCreation = null;
let lessonRequestSeq = 0;
let isReturningToTopicPicker = false;

const isChatOpen = ref(false);
const isSettingsOpen = ref(false);
const isModelSpeaking = ref(false);
const isUserSpeaking = ref(false);
const status = ref("idle");
const isAdminPanelOpen = ref(false);
const showInterestPopup = ref(true);
const showDurationPicker = ref(false);
const lessonMaterial = ref("");
const isGeneratingLesson = ref(false);
const lessonGenerationError = ref("");
const selectedTopic = ref("");
const lessonPreparationMessage = computed(() => {
  if (!isGeneratingLesson.value) return "영어 수업 자료가 준비됐어요.";
  return "준비된 영어 수업 자료를 불러오는 중이에요.";
});
const connectingStep = ref("");
const errorInfo = ref({ type: "", title: "오류 발생", message: "다시 시도해 주세요.", actions: ["retry"] });
const showEndCallConfirm = ref(false);
const callEndMessage = ref("");
const isReconnecting = ref(false);
const finishedTurnCount = ref(0);
let currentCallLog = [];
const captions = ref({ user: "", model: "" });
const lastCaption = ref(null);
let feedbackUtterances = [];
let feedbackRequestSeq = 0;
const feedbackState = ref("loading");
const feedbackItems = ref([]);
const isMicMuted = ref(false);
const isAwaitingGreeting = ref(false);
let greetingTimer = null;

// ---- 상태 라벨 매핑 ----
const STATUS_LABELS = {
  idle: "Idle",
  connecting: "Connecting",
  live: "Live",
  ending: "Ended",
  ended: "Ended",
  error: "Error",
  closed: "Closed",
};

const statusLabel = computed(() => STATUS_LABELS[status.value] ?? status.value);

const statusBadgeClass = computed(() => {
  switch (status.value) {
    case "ended":
      return "bg-teal/10 border-teal/30 text-teal";
    case "error":
    case "closed":
      return "bg-red/10 border-red/30 text-red";
    case "connecting":
      return "bg-yellow/10 border-yellow/40 text-navy dark:text-white";
    default:
      return "bg-navy/10 border-navy/20 text-navy/60 dark:bg-white/10 dark:border-white/20 dark:text-white/60";
  }
});

const statusDotClass = computed(() => {
  switch (status.value) {
    case "live":
    case "ended":
      return "bg-success";
    case "error":
    case "closed":
      return "bg-error";
    case "connecting":
      return "bg-warning";
    default:
      return "bg-grey-400";
  }
});

// ---- 연결 단계 텍스트 ----
const connectingStepText = computed(() => connectingStep.value || "연결 중...");

const statusDisplayText = computed(() => {
  if (isReconnecting.value) return "음성 연결을 다시 연결하는 중이에요";
  if (isModelSpeaking.value) return "선생님이 말하는 중...";
  if (isAwaitingGreeting.value) return "튜터가 먼저 인사할 거예요";
  if (isMicMuted.value) return "마이크가 꺼져 있어요";
  if (isUserSpeaking.value) return "선생님이 듣는 중...";
  return "영어로 편하게 답해 보세요";
});

const waveformBars = [
  { height: "0.5rem", bgClass: "bg-blue/20", delay: "0.1s" },
  { height: "0.75rem", bgClass: "bg-blue/30", delay: "0.2s" },
  { height: "1rem", bgClass: "bg-blue/40", delay: "0.3s" },
  { height: "1.5rem", bgClass: "bg-blue/50", delay: "0.4s" },
  { height: "0.75rem", bgClass: "bg-blue/60", delay: "0.5s" },
  { height: "1.25rem", bgClass: "bg-blue/70", delay: "0.6s" },
  { height: "2rem", bgClass: "bg-blue", delay: "0.7s" },
  { height: "1.5rem", bgClass: "bg-blue/80", delay: "0.8s" },
  { height: "1.75rem", bgClass: "bg-blue/60", delay: "0.9s" },
  { height: "1rem", bgClass: "bg-blue/40", delay: "1.0s" },
  { height: "1.5rem", bgClass: "bg-blue/60", delay: "1.1s" },
  { height: "2rem", bgClass: "bg-blue", delay: "0.2s" },
  { height: "1.25rem", bgClass: "bg-blue/70", delay: "0.3s" },
  { height: "1.75rem", bgClass: "bg-blue/50", delay: "0.4s" },
  { height: "0.75rem", bgClass: "bg-blue/30", delay: "0.5s" },
  { height: "1.25rem", bgClass: "bg-blue/40", delay: "0.6s" },
  { height: "1.75rem", bgClass: "bg-blue/60", delay: "0.7s" },
  { height: "2rem", bgClass: "bg-blue", delay: "0.8s" },
  { height: "1.5rem", bgClass: "bg-blue/80", delay: "0.9s" },
  { height: "1.25rem", bgClass: "bg-blue/70", delay: "1.0s" },
  { height: "1.75rem", bgClass: "bg-blue/50", delay: "1.1s" },
  { height: "1rem", bgClass: "bg-blue/40", delay: "0.1s" },
  { height: "0.75rem", bgClass: "bg-blue/30", delay: "0.2s" },
  { height: "0.5rem", bgClass: "bg-blue/20", delay: "0.3s" },
];

const NETWORK_TIMEOUT_MS = 12000;
const MIC_TIMEOUT_MS = 12000;
const GREETING_TIMEOUT_MS = 8000;
const MAX_CONVERSATION_TURNS = 200;
const MERGE_SAME_SPEAKER_GAP_MS = 5000;
const sessionId = ref(
  localStorage.getItem("talkykids:last_session_id") ||
    (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()))
);
const loadedConversationLog = loadLog(sessionId.value);
const conversationLog = ref(applyConversationPolicy(loadedConversationLog));
if (conversationLog.value.length !== loadedConversationLog.length) {
  saveLog(sessionId.value, conversationLog.value);
}
const analysis = ref("");
const archiveReady = ref(false);
const adminPrompt = ref(DEFAULT_SYSTEM_INSTRUCTION);
const adminLogLines = ref([]);
const MAX_ADMIN_LOG_CHARS = 1000;
const adminLogText = computed(() => {
  const text = adminLogLines.value.join("\n");
  return text.length > MAX_ADMIN_LOG_CHARS
    ? text.slice(-MAX_ADMIN_LOG_CHARS)
    : text;
});
const isDebugModeEnabled =
  new URLSearchParams(window.location.search).get("debug") === "true";
const MAX_ADMIN_LOG_LINES = 2000;
let restoreConsoleLog = null;

if (isDebugModeEnabled) {
  const originalConsoleLog = console.log.bind(console);
  console.log = (...args) => {
    adminLogLines.value.push(formatLogArgs(args));
    if (adminLogLines.value.length > MAX_ADMIN_LOG_LINES) {
      adminLogLines.value.splice(
        0,
        adminLogLines.value.length - MAX_ADMIN_LOG_LINES
      );
    }
    originalConsoleLog(...args);
  };
  restoreConsoleLog = () => {
    console.log = originalConsoleLog;
  };
}

const archive = new SessionArchive({
  apiBase,
  onError: (err) => {
    console.error("[Archive] upload failed", err);
  },
});

const session = new GeminiLiveSession({
  onTranscript: (entry) => {
    if (status.value === "live") {
      currentCallLog.push(entry);
      if (entry.text.trim()) {
        lastCaption.value = mergeConversationEntries([lastCaption.value, entry]).at(-1);
        captions.value[entry.speaker] = lastCaption.value.text;
      }
    }
    appendConversationEntry(entry);
    saveLog(sessionId.value, conversationLog.value);
    archive.ingestTranscript(entry);
  },
  onModelAudioChunk: (chunk) => {
    archive.ingestModelAudio(chunk);
  },
  onStatus: (state) => {
    if (state === "error") {
      if (status.value === "live") void reconnectCall();
    }
    if (state === "closed") {
      if (status.value === "live") {
        finishGreetingWait();
        void reconnectCall();
      } else {
        clearGreetingWait();
      }
      isUserSpeaking.value = false;
      isModelSpeaking.value = false;
    }
  },
  onAudioStart: () => {
    isModelSpeaking.value = true;
    isUserSpeaking.value = false;
    finishGreetingWait();
  },
  onAudioEnd: () => {
    isModelSpeaking.value = false;
  },
  onUserSpeechStart: () => {
    isUserSpeaking.value = true;
  },
  onUserSpeechEnd: () => {
    isUserSpeaking.value = false;
  },
});

const isCallActive = computed(
  () => status.value === "connecting" || status.value === "live"
);
const showLessonMaterial = computed(
  () =>
    Boolean(lessonMaterial.value.trim()) &&
    isCallActive.value
);
const mergedConversationLog = computed(() => conversationLog.value);

function startTimer() {
  seconds.value = 0;
  const durationMs = chosenMinutes.value * 60_000;
  callDeadline.value = Date.now() + durationMs;
  timerId = window.setInterval(updateTimer, 1000);
  expiryId = window.setTimeout(updateTimer, durationMs);
}

function updateTimer() {
  if (!callDeadline.value) return;
  const duration = chosenMinutes.value * 60;
  const remaining = Math.ceil((callDeadline.value - Date.now()) / 1000);
  seconds.value = duration - Math.min(duration, Math.max(0, remaining));
  if (remaining <= 0) endCall("time");
}

function stopTimer() {
  window.clearInterval(timerId);
  window.clearTimeout(expiryId);
  timerId = null;
  expiryId = null;
  callDeadline.value = 0;
}

function clearGreetingWait() {
  window.clearTimeout(greetingTimer);
  greetingTimer = null;
  isAwaitingGreeting.value = false;
}

function finishGreetingWait() {
  if (!isAwaitingGreeting.value) return;
  clearGreetingWait();
  session.setMuted(isMicMuted.value);
}

function toggleMic() {
  if (status.value !== "live" || isAwaitingGreeting.value) return;
  isMicMuted.value = !isMicMuted.value;
  session.setMuted(isMicMuted.value);
}

async function withTimeout(promise, timeoutMs, label) {
  let timeoutId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = window.setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) window.clearTimeout(timeoutId);
  }
}

async function handleInterestStart(interest, catalogUpdatedAt) {
  const topic = typeof interest === "string" ? interest.trim() : "";
  if (!topic || !catalogUpdatedAt || !showInterestPopup.value || isGeneratingLesson.value) return;

  const requestSeq = ++lessonRequestSeq;
  lessonGenerationError.value = "";
  selectedTopic.value = topic;
  isGeneratingLesson.value = true;
  chosenMinutes.value = 0;
  showDurationPicker.value = true;

  try {
    // Reuse the history entry when retrying or revisiting it with Forward.
    if (!window.history.state?.talkyLesson) {
      window.history.pushState({ ...window.history.state, talkyLesson: true }, "");
    }
    const material = await loadPublishedLesson(topic, catalogUpdatedAt, { apiBase });
    if (requestSeq !== lessonRequestSeq) return;

    lessonMaterial.value = material;
    adminPrompt.value = buildSystemInstruction(material, topic);
  } catch (err) {
    if (requestSeq !== lessonRequestSeq) return;
    showDurationPicker.value = false;
    lessonMaterial.value = "";
    console.error("[CallScreen] handleInterestStart failed", err);
    lessonGenerationError.value = "수업 자료를 불러오지 못했어요. 다시 시도해 주세요.";
  } finally {
    if (requestSeq === lessonRequestSeq) {
      isGeneratingLesson.value = false;
      openLessonWhenReady();
    }
  }
}

function chooseCallDuration(minutes) {
  chosenMinutes.value = minutes;
  openLessonWhenReady();
}

function openLessonWhenReady() {
  if (!showDurationPicker.value || isGeneratingLesson.value || !chosenMinutes.value || !lessonMaterial.value) return;
  showDurationPicker.value = false;
  showInterestPopup.value = false;
  void startCall();
}

function cancelDurationPicker() {
  lessonRequestSeq += 1;
  showDurationPicker.value = false;
  isGeneratingLesson.value = false;
  chosenMinutes.value = 0;
  selectedTopic.value = "";
  lessonMaterial.value = "";
}

async function startCall() {
  if (status.value === "live" || status.value === "connecting") return;
  if (showInterestPopup.value || isGeneratingLesson.value) return;
  if (!lessonMaterial.value.trim() || !chosenMinutes.value) {
    showInterestPopup.value = true;
    return;
  }
  const requestSeq = ++callRequestSeq;
  status.value = "connecting";
  connectingStep.value = "마이크 준비 중...";
  currentCallLog = [];
  lastCaption.value = null;
  captions.value = { user: "", model: "" };
  startTimer();
  session.setSystemInstruction(adminPrompt.value);
  try {
    console.log("[CallScreen] startCall:begin", { requestSeq });
    localStorage.setItem("talkykids:last_session_id", sessionId.value);
    isMicMuted.value = false;
    isAwaitingGreeting.value = true;
    session.setMuted(true);
    console.log("[CallScreen] startCall:startMic");
    await withTimeout(session.startMic(), MIC_TIMEOUT_MS, "Microphone start");
    if (requestSeq !== callRequestSeq) return;

    connectingStep.value = "세션 준비 중...";
    const createController = new AbortController();
    sessionCreation = createController;
    const createTimeoutId = window.setTimeout(
      () => createController.abort(),
      NETWORK_TIMEOUT_MS
    );
    try {
      console.log("[CallScreen] startCall:createSession");
      await archive.createSession(GEMINI_LIVE_MODEL_ID, createController.signal);
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new Error(`Session create timed out after ${NETWORK_TIMEOUT_MS}ms`);
      }
      throw err;
    } finally {
      window.clearTimeout(createTimeoutId);
      if (sessionCreation === createController) sessionCreation = null;
    }
    if (requestSeq !== callRequestSeq) return;
    archiveReady.value = true;
    connectingStep.value = "토큰 발급 중...";
    console.log("[CallScreen] startCall:tokenRequest");
    const ephemeralToken = await getGeminiToken();
    if (requestSeq !== callRequestSeq) return;
    connectingStep.value = "선생님 준비 중...";
    console.log("[CallScreen] startCall:connect");
    await session.connect({ ephemeralToken });
    if (requestSeq !== callRequestSeq) return;
    status.value = "live";
    connectingStep.value = "";
    greetingTimer = window.setTimeout(finishGreetingWait, GREETING_TIMEOUT_MS);
    session.sendText(LESSON_GREETING);
    console.log("[CallScreen] startCall:live");
  } catch (err) {
    console.error("[CallScreen] startCall failed", err);
    if (requestSeq === callRequestSeq) {
      errorInfo.value = classifyError(err);
      status.value = "error";
      stopCall();
    }
  }
}

function cancelConnecting() {
  status.value = "idle";
  stopCall();
  seconds.value = 0;
  chosenMinutes.value = 0;
  showInterestPopup.value = true;
  showDurationPicker.value = true;
}

async function reconnectCall() {
  if (isReconnecting.value) return;
  const resumeHandle = session.resumeHandle;
  if (!resumeHandle) {
    endCall("disconnected");
    return;
  }
  isReconnecting.value = true;
  const requestSeq = callRequestSeq;
  try {
    const ephemeralToken = await getGeminiToken();
    if (requestSeq !== callRequestSeq) return;
    await session.connect({ ephemeralToken, resumeHandle });
  } catch (err) {
    if (requestSeq === callRequestSeq) {
      console.error("[CallScreen] could not resume the call", err);
      endCall("disconnected");
    }
  } finally {
    if (requestSeq === callRequestSeq) isReconnecting.value = false;
  }
}

function stopCall() {
  callRequestSeq += 1;
  sessionCreation?.abort();
  session.stop();
  stopTimer();
  clearGreetingWait();
  connectingStep.value = "";
  isReconnecting.value = false;
  isModelSpeaking.value = false;
  isUserSpeaking.value = false;
  if (archiveReady.value) {
    archiveReady.value = false;
    void archive.finalize(GEMINI_LIVE_MODEL_ID).catch((err) => console.error("[Archive] finalize failed", err));
  }
}

function endCall(reason) {
  if (!isCallActive.value) return;
  const turns = mergeConversationEntries(currentCallLog);
  finishedTurnCount.value = turns.length;
  feedbackUtterances = turns.filter((turn) => turn.speaker === "user").map((turn) => turn.text);
  callEndMessage.value = {
    time: "선택한 통화 시간이 모두 지났어요.",
    manual: "이번 수업을 마쳤어요.",
    disconnected: "음성 연결이 끊겼어요. 지금까지의 대화로 피드백을 확인할 수 있어요.",
  }[reason];
  status.value = "ending";
  showEndCallConfirm.value = false;
  closeChat();
  isSettingsOpen.value = false;
  isAdminPanelOpen.value = false;
  stopCall();
}

function openChat() {
  if (isChatOpen.value) return;
  window.history.pushState({ ...window.history.state, talkyChat: sessionId.value }, "");
  isChatOpen.value = true;
  isSettingsOpen.value = false;
}

function closeChat() {
  if (!isChatOpen.value) return;
  if (window.history.state?.talkyChat === sessionId.value) {
    window.history.back();
  } else {
    isChatOpen.value = false;
  }
}

function toggleMenu() {
  isSettingsOpen.value = !isSettingsOpen.value;
  if (isSettingsOpen.value) closeChat();
}

function openAdminPanel() {
  isAdminPanelOpen.value = true;
}

function closeAdminPanel() {
  isAdminPanelOpen.value = false;
}

function resetAdminPrompt() {
  adminPrompt.value = buildSystemInstruction(lessonMaterial.value, selectedTopic.value);
}

function showFeedback() {
  if (status.value !== "ending") return;
  status.value = "ended";
  void requestFeedback();
}

async function requestFeedback() {
  if (!feedbackUtterances.length) {
    feedbackState.value = "empty";
    return;
  }
  const requestSeq = ++feedbackRequestSeq;
  feedbackState.value = "loading";
  try {
    const response = await postJsonWithTimeout(
      `${apiBase}/api/conversation-feedback`,
      { utterances: feedbackUtterances },
      30_000,
      "Feedback request"
    );
    if (!response.ok) throw new Error("Feedback request failed");
    const data = await response.json();
    if (!Array.isArray(data?.items)) throw new Error("Invalid feedback");
    if (requestSeq !== feedbackRequestSeq) return;
    feedbackItems.value = data.items;
    feedbackState.value = data.items.length ? "ready" : "empty";
  } catch (err) {
    if (requestSeq === feedbackRequestSeq) feedbackState.value = "error";
  }
}

function practiceAgain() {
  lastCaption.value = null;
  feedbackRequestSeq += 1;
  feedbackUtterances = [];
  feedbackItems.value = [];
  analysis.value = "";
  status.value = "idle";
  seconds.value = 0;
  conversationLog.value = [];
  isChatOpen.value = false;
  sessionId.value =
    crypto.randomUUID?.() || `session-${Date.now().toString(36)}`;
  void startCall();
}

function resetSession() {
  lastCaption.value = null;
  status.value = "idle";
  stopCall();
  lessonRequestSeq += 1;
  feedbackRequestSeq += 1;
  feedbackItems.value = [];
  feedbackUtterances = [];
  conversationLog.value = [];
  analysis.value = "";
  seconds.value = 0;
  chosenMinutes.value = 0;
  sessionId.value =
    crypto.randomUUID?.() || `session-${Date.now().toString(36)}`;
  saveLog(sessionId.value, conversationLog.value);
  lessonMaterial.value = "";
  lessonGenerationError.value = "";
  isGeneratingLesson.value = false;
  isChatOpen.value = false;
  isSettingsOpen.value = false;
  isAdminPanelOpen.value = false;
  showEndCallConfirm.value = false;
  showDurationPicker.value = false;
  showInterestPopup.value = true;
  adminPrompt.value = DEFAULT_SYSTEM_INSTRUCTION;
  selectedTopic.value = "";
}

function returnToTopicPicker() {
  if (isReturningToTopicPicker) return;
  if (window.history.state?.talkyLesson) {
    isReturningToTopicPicker = true;
    window.history.back();
    return;
  }
  resetSession();
}

function handleHistoryNavigation(event) {
  isReturningToTopicPicker = false;
  if (isChatOpen.value) {
    isChatOpen.value = false;
    return;
  }
  if (event.state?.talkyChat && !showInterestPopup.value) {
    if (event.state.talkyChat === sessionId.value && status.value !== "ending") {
      isChatOpen.value = true;
      isSettingsOpen.value = false;
    }
    return;
  }
  if (!showInterestPopup.value || showDurationPicker.value || isGeneratingLesson.value || lessonGenerationError.value) {
    resetSession();
  }
}

async function playLastTts() {
  try {
    const ok = await archive.playLastModelAudio();
    if (!ok) {
      analysis.value = "No recorded model audio found yet.";
    }
  } catch (err) {
    console.error("[Archive] playback failed", err);
    analysis.value = "Playback failed.";
  }
}

function downloadCurrentTtsWav() {
  const wav = session.exportRecordedModelAudioWav();
  if (!wav) {
    analysis.value = "No in-memory model audio captured yet.";
    return;
  }
  const url = URL.createObjectURL(wav);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `talky-tts-${safeFilenamePart(sessionId.value)}.wav`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  analysis.value = formatTtsDebugSummary("WAV saved", session.getModelAudioDebugSummary());
}

function showTtsDebugSummary() {
  const summary = session.getModelAudioDebugSummary();
  console.log("[TTS Debug]", summary);
  analysis.value = formatTtsDebugSummary("TTS debug", summary);
}

function formatTtsDebugSummary(label, summary) {
  return `${label}: ${summary.durationMs}ms, ${summary.chunks} chunks, ${summary.sampleRate}Hz, peak ${summary.peakDbfs ?? "n/a"} dBFS, underruns ${summary.playbackUnderruns}, discontinuities ${summary.boundaryDiscontinuities}, boundary smooths ${summary.playbackBoundarySmooths ?? "n/a"}, clipped ${summary.clippedSamples}`;
}

function safeFilenamePart(value) {
  return String(value || Date.now())
    .replace(/[^a-z0-9-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

onMounted(() => {
  window.addEventListener("popstate", handleHistoryNavigation);
  document.addEventListener("visibilitychange", updateTimer);
});

onBeforeUnmount(() => {
  window.removeEventListener("popstate", handleHistoryNavigation);
  document.removeEventListener("visibilitychange", updateTimer);
  lessonRequestSeq += 1;
  feedbackRequestSeq += 1;
  status.value = "idle";
  stopCall();
  restoreConsoleLog?.();
});

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function loadLog(id) {
  try {
    const raw = localStorage.getItem(`talkykids:session:${id}`);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

function saveLog(id, log) {
  try {
    localStorage.setItem(`talkykids:session:${id}`, JSON.stringify(log));
  } catch (err) {
    console.error("[CallScreen] saveLog failed", err);
  }
}

function appendConversationEntry(entry) {
  conversationLog.value = applyConversationPolicy([
    ...conversationLog.value,
    entry,
  ]);
}

function applyConversationPolicy(entries) {
  const merged = mergeConversationEntries(entries);
  if (merged.length <= MAX_CONVERSATION_TURNS) return merged;
  return merged.slice(-MAX_CONVERSATION_TURNS);
}

function mergeConversationEntries(entries) {
  const merged = [];
  for (const rawEntry of entries || []) {
    if (!rawEntry || typeof rawEntry.text !== "string") continue;
    const text = rawEntry.text.trim();
    if (!text) continue;
    const speaker =
      typeof rawEntry.speaker === "string" && rawEntry.speaker
        ? rawEntry.speaker
        : "unknown";
    const ts = Number(rawEntry.ts) || Date.now();
    const last = merged[merged.length - 1];

    if (
      last &&
      last.speaker === speaker &&
      shouldMergeIntoLast(last, text, ts)
    ) {
      last.text = joinTranscriptText(last.text, text);
      last.ts = ts;
      continue;
    }

    merged.push({
      speaker,
      text,
      ts,
    });
  }
  return merged;
}

function shouldMergeIntoLast(last, nextText, nextTs) {
  const lastTs = Number(last.ts) || nextTs;
  if (nextTs - lastTs > MERGE_SAME_SPEAKER_GAP_MS) return false;
  if (/[.!?]\s*$/.test(last.text) && /^[A-Z]/.test(nextText)) return false;
  return true;
}

function joinTranscriptText(previous, next) {
  if (!previous) return next;
  if (!next) return previous;
  if (/\s$/.test(previous) || /^\s/.test(next)) return `${previous}${next}`;
  if (/^[,.;:!?)]/.test(next)) return `${previous}${next}`;
  if (/[([{/]$/.test(previous)) return `${previous}${next}`;
  return `${previous} ${next}`;
}

function formatLogArgs(args) {
  return args.map(formatLogArg).join(" ");
}

function formatLogArg(value) {
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.stack || `${value.name}: ${value.message}`;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
</script>

<style scoped>
header h1 { font-size: clamp(18px, 5.5vw, 26px); }

.lesson-header {
  height: calc(clamp(44px, 7.5dvh, 64px) + env(safe-area-inset-top));
}

.lesson-screen {
  min-height: 0;
  padding-block: clamp(6px, 1.4dvh, 20px) 4px;
  padding-left: max(10px, env(safe-area-inset-left));
  padding-right: max(10px, env(safe-area-inset-right));
}

.lesson-layout {
  height: 100%;
  gap: clamp(6px, 1.5dvh, 18px);
}

.lesson-captions {
  margin: 0 8px;
}

.speaking {
  font-size: clamp(13px, 2.1dvh, 16px);
  font-weight: 600;
  line-height: 1.4;
}

.wave i {
  width: 3px;
  height: 8px;
  border-radius: 4px;
  background: currentColor;
}

.wave i:nth-child(2) { height: 16px; }
.wave i:nth-child(3) { height: 11px; }

@media (max-height: 600px) {
  .lesson-screen { padding-block: 4px 2px; }
  .lesson-layout { gap: 4px; }
}

@media (orientation: landscape) and (max-height: 500px) {
  .live-call { --rail-width: clamp(192px, 32vw, 320px); }
  .live-call .lesson-screen { padding-bottom: max(6px, env(safe-area-inset-bottom)); }
  .live-call .lesson-controls {
    position: absolute;
    bottom: 0;
    right: max(10px, env(safe-area-inset-right));
    width: var(--rail-width);
  }
  .live-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--rail-width, minmax(195px, 32%));
    grid-template-rows: minmax(0, 1fr) auto;
    max-width: none;
    gap: 12px;
  }
  .live-layout .scene { grid-area: 1 / 1 / 3 / 2; }
  .lesson-captions { align-self: center; margin: 0; }
  .speaking { grid-area: 2 / 2; padding-bottom: calc(54px + max(6px, env(safe-area-inset-bottom))); }
}
</style>
