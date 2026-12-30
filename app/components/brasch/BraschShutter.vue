<script setup lang="ts">
// The roller grille over a closed counter: the stock shows through it, and
// nothing behind it can be reached. Pressing it only rattles the chain.
const rattle = ref(0)
</script>

<template>
  <div
    class="shutter"
    aria-hidden="true"
    @click="rattle += 1"
  >
    <div
      :key="rattle"
      class="grille"
      :class="{ rattled: rattle }"
    >
      <span class="links" />
      <span class="rods" />
      <span class="bar"><span class="lock"><Icon name="lucide:lock" /></span></span>
    </div>
  </div>
</template>

<style scoped>
.shutter { position: absolute; inset: 0; z-index: 4; overflow: hidden; cursor: not-allowed; }
.grille { position: absolute; inset: 0; animation: drop 0.55s var(--ease-impact) 0.18s backwards; }
/* Steel rods, tied by dark links that step sideways every other row. Hung from
   the bottom so a rod passes between a card's name and its price, not through. */
.rods,
.links { position: absolute; inset: 0 0 var(--rod, 14px); }
.rods {
  background: repeating-linear-gradient(0deg, #2a2d22 0 1px, #565a46 1px 4px, #868a70 4px 5px, transparent 5px 32px);
  filter: drop-shadow(0 4px 2px rgba(0, 0, 0, 0.75));
}
.links {
  background: #34372b;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='88' height='64'%3E%3Cpath d='M20 0h4v32h-4zM64 32h4v32h-4z'/%3E%3C/svg%3E") 0 100%;
}
.bar {
  position: absolute;
  inset: auto 0 0;
  height: 26px;
  border-top: 1px solid var(--line-5);
  background:
    repeating-linear-gradient(90deg, transparent 0 9px, var(--ground) 9px 10px) 0 100% / 100% 5px no-repeat,
    linear-gradient(180deg, #3f4334, #1c1f16);
}
.lock {
  position: absolute;
  left: 50%;
  bottom: 0;
  display: grid;
  place-items: center;
  width: 76px;
  height: 58px;
  background: linear-gradient(180deg, #4b4f3d, #24271d);
  color: var(--khaki);
  font-size: 32px;
  translate: -50% 0;
  clip-path: polygon(10px 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 0 100%, 0 10px);
}
.grille.rattled { animation: rattle 0.32s linear; }
@container shop (max-width: 700px) {
  .grille { --rod: 0px; }
}
@keyframes drop { from { translate: 0 -100%; } }
@keyframes rattle {
  20% { translate: 0 -4px; }
  45% { translate: 1px 2px; }
  70% { translate: -1px -2px; }
}
@media (prefers-reduced-motion: reduce) {
  .grille,
  .grille.rattled { animation: none; }
}
</style>
