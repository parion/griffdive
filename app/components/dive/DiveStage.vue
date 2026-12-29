<script setup lang="ts">
// The frame every loot-stage beat shares: title on top, the foot pinned to the
// bottom of a height set by the viewport. Squad size and offer size change what
// is inside, never where the main button sits.
withDefaults(defineProps<{
  title: string
  // Kept for assistive tech: always, or only where a short phone has no row to spare.
  hideTitle?: boolean | 'short'
  phone?: boolean
}>(), { hideTitle: false, phone: false })

const titleId = useId()
</script>

<template>
  <section
    class="stage-beat"
    :class="{ phone }"
    :aria-labelledby="titleId"
  >
    <header
      class="stage-head"
      :class="{ 'sr-only': hideTitle === true, 'short-hide': hideTitle === 'short' }"
    >
      <h1
        :id="titleId"
        class="disp stage-title"
      >
        {{ title }}
      </h1>
    </header>
    <slot />
    <slot name="foot" />
  </section>
</template>

<style scoped>
.stage-beat {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 1080px;
  /* What DiveFrame's stage really has left: the dock can wrap and a banner or
     the Steam bar can join it, so the viewport alone is not enough to go on. */
  min-height: min(100cqh, 760px);
  margin: 0 auto;
}
/* A portrait stage earns a taller frame, still one fixed height for every beat
   so the button never moves. */
@container stage (max-aspect-ratio: 1/1) and (min-height: 1100px) {
  .stage-beat:not(.phone) { min-height: min(100cqh / var(--beat-zoom, 1), 1200px); }
}
.stage-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.stage-title { margin: 0; font-size: 56px; line-height: 1; }

.stage-beat.phone { flex: 1 0 auto; min-height: 0; padding-bottom: 4px; }
.phone .stage-head { min-height: 36px; }
.phone .stage-title { font-size: 26px; }
@media (max-height: 739px) {
  .short-hide { position: absolute; width: 1px; height: 1px; min-height: 0; overflow: hidden; clip-path: inset(50%); }
}
@media (max-height: 760px) {
  .stage-beat:not(.phone) .stage-title { font-size: 44px; }
}
</style>
