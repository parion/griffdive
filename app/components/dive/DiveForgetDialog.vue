<script setup lang="ts">
const props = defineProps<{ code: string | null }>()

const emit = defineEmits<{
  confirm: [code: string]
  cancel: []
}>()

const open = computed({
  get: () => props.code !== null,
  set: (value: boolean) => {
    if (!value) {
      emit('cancel')
    }
  },
})

function confirm(): void {
  if (props.code) {
    emit('confirm', props.code)
  }
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    :title="`Forget dive ${code ?? ''}?`"
    description="It leaves your service record, and this browser's session save of it is deleted."
    size="sm"
    :show-close="false"
  >
    <p class="muted small">
      The room itself is not deleted, so the squad is unaffected.
    </p>
    <template #footer>
      <div class="row">
        <button
          class="btn danger"
          type="button"
          @click="confirm"
        >
          Forget dive
        </button>
        <button
          class="btn ghost"
          type="button"
          @click="open = false"
        >
          Cancel
        </button>
      </div>
    </template>
  </AppDialog>
</template>
