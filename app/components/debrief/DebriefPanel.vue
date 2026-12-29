<script setup lang="ts">
// One job of the debrief in its own box: a title, one line saying what to do,
// then the controls.
defineProps<{ title: string, hint: string, phone?: boolean }>()

const titleId = useId()
</script>

<template>
  <section
    class="panel"
    :class="{ phone }"
    :aria-labelledby="titleId"
  >
    <header>
      <h2
        :id="titleId"
        class="panel-title"
      >
        {{ title }}
      </h2>
      <p class="hint">
        {{ hint }}
      </p>
    </header>
    <slot />
  </section>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 10px 14px 12px;
  border: 1px solid var(--line-2);
  background: rgba(0, 0, 0, 0.24);
}
header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 12px; }
.panel-title {
  margin: 0;
  color: var(--text);
  font: 700 14px/1.3 var(--font-body);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.hint { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.3; }

.panel.phone { gap: 6px; padding: 6px 8px 8px; }
.phone header { display: block; }
.phone .panel-title { font-size: 13px; }
.phone .hint { font-size: 12px; }
@media (max-height: 739px) {
  .panel.phone { gap: 4px; padding-block: 4px 6px; }
}
</style>
