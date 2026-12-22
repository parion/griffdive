<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  action: string
  tone?: 'gold' | 'red'
  busy?: boolean
}>(), {
  tone: 'gold',
})

const emit = defineEmits<{ action: [] }>()

const titleId = useId()
const button = useTemplateRef<HTMLButtonElement>('button')

// Focus lands on the only control, which reads the verdict out with it.
onMounted(() => button.value?.focus({ preventScroll: true }))
</script>

<template>
  <div class="verdict">
    <p
      :id="titleId"
      class="disp verdict-title slam"
      :class="tone"
    >
      {{ title }}
    </p>
    <slot />
    <button
      ref="button"
      type="button"
      class="btn primary verdict-btn"
      :aria-describedby="titleId"
      :disabled="busy"
      @click="emit('action')"
    >
      {{ action }}
    </button>
  </div>
</template>

<style scoped>
.verdict {
  display: grid;
  justify-items: center;
  gap: var(--sp-7);
  text-align: center;
}

.verdict-title {
  margin: 0;
  font-size: clamp(34px, 9vw, 76px);
  color: var(--gold);
}

.verdict-title.red { color: var(--red); }
.verdict-btn { min-width: 12rem; min-height: 52px; font-size: var(--fs-body); }
.slam { animation: slam 420ms var(--ease-impact) both; }
</style>
