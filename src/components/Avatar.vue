<template>
  <div class="tutor" :class="{ speaking }">
    <img :src="avatarImage" alt="고양이와 강아지를 닮은 영어 선생님" width="640" height="640" />
    <span class="mouth" aria-hidden="true"></span>
  </div>
</template>

<script setup>
import avatarImage from "../assets/images/tutor-2d.png";

defineProps({
  speaking: {
    type: Boolean,
    default: false,
  },
});
</script>

<style scoped>
.tutor {
  position: relative;
  aspect-ratio: 1;
  flex: none;
  container-type: inline-size;
}

.mouth {
  position: absolute;
  top: 52%;
  left: 49.5%;
  width: 11%;
  height: 5%;
  transform: translateX(-50%);
  border-bottom: max(1px, 1.8cqw) solid #60270f;
  border-radius: 0 0 50% 50% / 0 0 100% 100%;
}

.speaking .mouth {
  height: 7%;
  overflow: hidden;
  border: none;
  border-radius: 20% 20% 55% 55% / 20% 20% 85% 85%;
  transform-origin: center top;
  background: #60270f;
  animation: talk 900ms ease-in-out infinite;
}

.speaking .mouth::after {
  content: "";
  position: absolute;
  inset: 55% 15% -20%;
  background: #ff939d;
  border-radius: 50%;
}

@keyframes talk {
  0%, 100% { transform: translateX(-50%) scaleY(0.3); }
  45% { transform: translateX(-50%) scaleY(1); }
}

@media (prefers-reduced-motion: reduce) {
  .speaking .mouth { animation: none; transform: translateX(-50%); }
}
</style>
