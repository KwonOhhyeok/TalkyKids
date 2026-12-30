<template>
  <section class="scene" aria-label="수업 그림">
    <div class="sky" aria-hidden="true">
      <i class="cloud"></i><i class="cloud"></i>
      <i class="hill"></i><i class="hill"></i>
      <i class="flower"></i><i class="flower"></i>
    </div>
    <div class="stage" :class="{ choices: balloons.length }">
      <div class="friend" :class="{ listening }">
        <Avatar :speaking="speaking" />
      </div>
      <div v-if="balloons.length" class="balloons" :key="scene.color.name">
        <button
          v-for="(balloon, index) in balloons"
          :key="balloon.name"
          type="button"
          class="balloon"
          :aria-label="balloon.name + ' 풍선'"
          :style="{ '--paint': balloon.paint, '--delay': index * -0.8 + 's' }"
          @click="tap(balloon)"
        >
          <span class="silk"></span>
          <span v-if="picked === balloon" class="sparkle" aria-hidden="true">✦</span>
        </button>
      </div>
      <div v-else class="props" :key="scene.objects.map(item => item.id).join('-')">
        <span
          v-for="({ id, name }, index) in scene.objects"
          :key="id"
          role="img"
          :aria-label="name"
          class="prop"
          :class="scene.motion"
          :style="{ '--delay': index * -0.4 + 's' }"
        >
          <span v-if="id === 'balloon'" class="silk" aria-hidden="true"></span>
          <img v-else :src="pictureUrl(id)" alt="" draggable="false" />
        </span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, shallowRef, watch } from "vue";
import Avatar from "./Avatar.vue";
import { colors, readScene } from "../utils/lessonScene";

const props = defineProps({
  topic: String,
  material: String,
  utterance: Object,
  speaking: Boolean,
  listening: Boolean,
});

function pictureUrl(id) {
  return new URL(`../assets/scene/${id}.webp`, import.meta.url).href;
}

const scene = shallowRef({});
const picked = shallowRef(null);

function reset() {
  const initial = readScene(`${props.topic} ${props.material}`);
  if (!initial.objects.length && !initial.color) initial.objects = [{ id: "star", name: "별" }];
  scene.value = initial;
  picked.value = null;
}

watch(() => [props.topic, props.material], reset, { immediate: true });
watch(() => props.utterance, entry => {
  if (!entry) return reset();
  const next = readScene(entry.text);
  // A short reply like "Yes!" should leave the current picture in place.
  if (!next.objects.length && !next.color && !next.motion) return;
  if (next.color || next.objects.length) {
    scene.value = next;
    picked.value = null;
  } else {
    scene.value = { ...scene.value, motion: next.motion };
  }
});

const balloons = computed(() => {
  const { color, objects } = scene.value;
  if (!color || (objects.length && !objects.some(item => item.id === "balloon"))) return [];
  const index = colors.indexOf(color);
  const options = colors.filter(item => item !== color).slice(0, 2);
  options.splice(index % 3, 0, color);
  return options;
});

function tap(balloon) {
  picked.value = balloon === scene.value.color ? balloon : null;
}
</script>

<style scoped>
.scene {
  position: relative;
  flex: 1;
  min-height: 0;
  container-type: size;
  isolation: isolate;
  overflow: hidden;
  border-radius: 26px;
  background: linear-gradient(#b8eaff, #e4f9ff 73%, #c6ed92 73%);
}

.sky, .stage { position: absolute; inset: 0; }
.sky { pointer-events: none; }
.cloud {
  position: absolute;
  width: 24%;
  height: 8%;
  top: 19%;
  left: 6%;
  border-radius: 100px;
  background: white;
  animation: drift 12s ease-in-out infinite alternate;
}
.cloud::before, .cloud::after {
  content: "";
  position: absolute;
  bottom: 30%;
  left: 14%;
  width: 42%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #fff;
}
.cloud::after { left: 50%; width: 32%; }
.cloud + .cloud { left: 73%; top: 31%; scale: 0.7; animation-delay: -6s; }
.hill {
  position: absolute;
  bottom: 8%;
  left: -18%;
  width: 85%;
  height: 25%;
  border-radius: 50%;
  background: #a4dd99;
}
.hill + .hill { left: 46%; height: 28%; background: #b5e58a; }
.sky::after {
  content: "";
  position: absolute;
  left: -10%;
  bottom: -16%;
  width: 120%;
  height: 41%;
  border-radius: 50%;
  background: #dcf5a8;
}
.flower {
  position: absolute;
  bottom: 10%;
  left: 12%;
  z-index: 1;
  width: 2cqw;
  aspect-ratio: 1;
  background: #ffc850;
  border-radius: 50%;
  box-shadow: 0 -1.9cqw white, 0 1.9cqw white, 1.9cqw 0 white, -1.9cqw 0 white;
}
.flower + .flower { left: 87%; bottom: 17%; scale: 0.7; }

.friend {
  position: absolute;
  width: min(48cqw, 58cqh);
  left: 29%;
  bottom: 13%;
  transform: translateX(-50%);
}
.friend::before {
  content: "";
  position: absolute;
  bottom: -2%;
  left: 10%;
  width: 80%;
  height: 8%;
  border-radius: 50%;
  background: #6ea55d42;
}
.friend.listening { rotate: 5deg; }
.choices .friend { left: 50%; width: min(42cqw, 43cqh); bottom: 7%; }
.props {
  position: absolute;
  left: 55%;
  right: 5%;
  top: 23%;
  bottom: 18%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.prop {
  position: relative;
  width: min(34cqw, 42cqh);
  aspect-ratio: 1;
  --paint: #448df6;
  filter: drop-shadow(0 4px 0 #fff) drop-shadow(0 5px 2px #174b5e21);
  animation: bob 2.6s ease-in-out var(--delay) infinite alternate;
}
.prop img { width: 100%; height: 100%; object-fit: contain; }
.prop .silk { inset: 0 18% 24%; }
.prop:not(:only-child) { width: min(19cqw, 25cqh); }
.prop + .prop { margin-top: 25%; }
.prop.hop { animation-name: hop; animation-duration: 0.75s; }
.prop.fly { animation-name: drift; animation-duration: 2s; }
.prop.spin { animation: spin 4s linear infinite; }
.prop.dance, .prop.wave { animation-name: dance; animation-duration: 0.65s; }
.prop.roll { animation-name: roll; animation-duration: 1.4s; }
.prop.grow { animation-name: grow; animation-duration: 1.6s; }

.balloons {
  position: absolute;
  inset: 6% 6% 51%;
  display: flex;
  align-items: center;
  justify-content: space-around;
}
.balloon {
  position: relative;
  width: min(23cqw, 24cqh);
  aspect-ratio: 0.83;
}
.balloon:nth-child(2) { margin-bottom: 7%; }
.silk {
  position: absolute;
  inset: 0;
  border-radius: 50% 50% 48% 48% / 45% 45% 55% 55%;
  background: var(--paint);
  animation: bob 2.1s ease-in-out var(--delay) infinite alternate;
  box-shadow: inset -0.85cqw -0.85cqw #00000010, 0 0 0 2px #fff9;
}
.silk::before {
  content: "";
  position: absolute;
  left: 18%;
  top: 15%;
  width: 17%;
  height: 25%;
  border-radius: 50%;
  background: #ffffffa8;
  transform: rotate(36deg);
}
.silk::after {
  content: "";
  position: absolute;
  top: 100%;
  left: 50%;
  width: 2px;
  height: 40%;
  background: #577b96;
  transform: rotate(6deg);
  transform-origin: top;
}
.balloon:active .silk { transform: scale(0.93); }
.sparkle {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #fff;
  font-size: min(10cqw, 10cqh);
  text-shadow: 0 2px 3px #0003;
  animation: grow 0.45s ease-out;
}
@keyframes bob { to { transform: translateY(-10%); } }
@keyframes hop { to { transform: translateY(-32%); } }
@keyframes drift { to { transform: translate(12%, -16%); } }
@keyframes dance { from { rotate: -12deg; } to { rotate: 12deg; } }
@keyframes spin { to { rotate: 360deg; } }
@keyframes roll { from { transform: translateX(-12%) rotate(-10deg); } to { transform: translateX(12%) rotate(10deg); } }
@keyframes grow { from { scale: 0.8; } to { scale: 1.12; } }

@container (aspect-ratio > 1.2) {
  .choices .friend { left: 24%; width: min(40cqw, 67cqh); bottom: 12%; }
  .balloons { inset: 10% 3% 22% 46%; }
  .balloon { width: min(15cqw, 32cqh); }
}
@media (prefers-reduced-motion: reduce) {
  .cloud, .prop, .silk, .sparkle { animation: none; }
}
</style>
