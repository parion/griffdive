<script setup lang="ts">
// The number itself, typed: digits only, clamped as it goes, selected on focus
// so a tap and a fresh count is all it takes.
const props = defineProps<{ label: string, max: number }>()

const model = defineModel<number>({ required: true })

const typed = ref(String(model.value))
const typing = ref(false)
watch(model, (value) => {
  if (!typing.value) {
    typed.value = String(value)
  }
})

function type(event: Event): void {
  const input = event.target as HTMLInputElement
  typed.value = input.value.replace(/\D/g, '').slice(0, 3)
  input.value = typed.value
  model.value = Math.min(props.max, Number(typed.value))
}

function focus(event: FocusEvent): void {
  typing.value = true
  ;(event.target as HTMLInputElement).select()
}

function settle(): void {
  typing.value = false
  typed.value = String(model.value)
}
</script>

<template>
  <input
    class="field"
    type="text"
    inputmode="numeric"
    autocomplete="off"
    :aria-label="label"
    :value="typed"
    :style="{ '--digits': Math.max(1, typed.length) }"
    @focus="focus"
    @input="type"
    @blur="settle"
    @keydown.enter="($event.target as HTMLInputElement).blur()"
  >
</template>

<style scoped>
.field {
  width: calc(var(--digits) * 0.84em + 6px);
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-stretch: inherit;
  text-align: center;
  cursor: text;
}
</style>
