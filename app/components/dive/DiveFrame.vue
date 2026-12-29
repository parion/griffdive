<script setup lang="ts">
// The lit-pass dive shell: flat header, one stage and one
// squad dock. The aside slot docks the tool sidebar (Kit, Codex, Warbonds,
// Bargains) beside the stage, or under it on a portrait monitor, where the
// height is what there is to spare.
withDefaults(defineProps<{ portrait?: boolean }>(), { portrait: false })
</script>

<template>
  <div
    class="shell"
    :class="{ portrait }"
  >
    <slot name="header" />

    <div class="deck">
      <main
        id="main-content"
        class="stage grid-bg"
        tabindex="-1"
      >
        <div
          class="stage-glow"
          aria-hidden="true"
        />
        <div class="stage-inner">
          <slot />
        </div>
      </main>
      <slot name="aside" />
    </div>

    <slot name="dock" />
  </div>
</template>

<style scoped>
.shell {
  height: 100vh;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  overflow: hidden;
  background: var(--ground);
}
.deck {
  display: flex;
  min-height: 0;
}
.stage {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  /* A sticky foot covers this strip too, or content would show beneath it. */
  --stage-foot: clamp(16px, 3vh, 32px);
  padding: clamp(14px, 2.4vh, 28px) var(--pad-page) var(--stage-foot);
  background-color: var(--ground);
  background-size: 44px 44px;
  container: stage / size;
}
.stage-glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse 58% 48% at 50% 46%, rgba(255, 214, 66, 0.07), transparent 70%),
    linear-gradient(180deg, rgba(11, 12, 9, 0.2), rgba(11, 12, 9, 0.85));
}
.stage-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 1180px;
  /* A beat that sizes itself in the stage's `cqh` divides by this: the stage sits
     outside the zoom, so its units come out scaled. */
  --beat-zoom: 1;
  zoom: var(--beat-zoom);
  /* Auto block margins centre the beat when it is shorter than the stage and
     fall back to top-aligned scrolling when it is taller — unlike
     align-items: center, which would clip the top of an overflowing beat. */
  margin-block: auto;
  display: flex;
  flex-direction: column;
  gap: clamp(14px, 2vh, 24px);
  min-width: 0;
  min-height: 0;
}
.stage-inner :deep(> *) { min-width: 0; }

.portrait .deck { flex-direction: column; }
/* A tall stage has room to spare in one direction only, so a beat fills it by
   growing whole: type, cards and controls keep their proportions. */
@container stage (min-width: 1000px) and (min-height: 1400px) {
  .stage-inner { --beat-zoom: 1.12; }
}
@container stage (min-width: 1200px) and (min-height: 1700px) {
  .stage-inner { --beat-zoom: 1.3; }
}
</style>
