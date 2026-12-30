<template>
  <VoiceDemo v-if="showVoices" />
  <CallScreen v-else />
</template>

<script setup>
import { defineAsyncComponent } from "vue";
import CallScreen from "./components/CallScreen.vue";

const showVoices = new URLSearchParams(window.location.search).has("voices");
const VoiceDemo = defineAsyncComponent(() => import("./components/VoiceDemo.vue"));
</script>
