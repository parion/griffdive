<script setup lang="ts">
import type { SteamLobbyInfo } from '~~/shared/types/messages'
import { normalizeSteamLobbyLink } from '~~/shared/utils/steam-lobby'

// The body of the host's Steam dialog, which brings the heading and the
// explanation: one field, with the pinned link's actions under it.
const props = defineProps<{
  steam: SteamLobbyInfo | null
}>()

const emit = defineEmits<{ setSteam: [link: string] }>()

const copyLink = useCopySteamLink()

const inputId = useId()
const hintId = useId()

const draft = ref('')
const input = ref<HTMLInputElement | null>(null)
watch(() => props.steam?.link, (link) => {
  draft.value = link ?? ''
}, { immediate: true })

const normalized = computed(() => normalizeSteamLobbyLink(draft.value))
const invalid = computed(() => draft.value.trim().length > 0 && !normalized.value)
const pinned = computed(() => Boolean(props.steam) && normalized.value === props.steam?.link)

function save(): void {
  if (normalized.value && !pinned.value) {
    emit('setSteam', normalized.value)
  }
}

// An empty dialog opens on the field; a pinned one keeps the default focus, so
// a phone keyboard does not cover the join controls.
function focusEmpty(event: Event): void {
  if (!props.steam) {
    event.preventDefault()
    input.value?.focus()
  }
}
defineExpose({ focusEmpty })
</script>

<template>
  <form
    class="steam"
    @submit.prevent="save"
  >
    <label
      class="lbl"
      :for="inputId"
    >Steam lobby link</label>
    <input
      :id="inputId"
      ref="input"
      v-model="draft"
      class="steam-input"
      type="text"
      inputmode="url"
      autocomplete="off"
      spellcheck="false"
      placeholder="steam://joinlobby/553850/…"
      :aria-invalid="invalid || undefined"
      :aria-describedby="invalid ? hintId : undefined"
    >
    <p
      v-if="invalid"
      :id="hintId"
      class="steam-hint"
    >
      Not a Helldivers 2 lobby link.
    </p>
    <button
      class="btn primary cut-sm"
      type="submit"
      :disabled="!normalized || pinned"
    >
      {{ pinned ? 'Pinned' : 'Pin lobby' }}
    </button>
    <div
      v-if="steam"
      class="steam-actions"
    >
      <a
        class="btn"
        :href="steam.link"
        rel="noopener"
      >
        <Icon name="simple-icons:steam" />
        Join lobby
      </a>
      <button
        class="btn"
        type="button"
        @click="copyLink(steam.link)"
      >
        <Icon name="lucide:copy" />
        Copy link
      </button>
      <button
        class="btn danger"
        type="button"
        @click="emit('setSteam', '')"
      >
        Remove
      </button>
    </div>
  </form>
</template>

<style scoped>
.steam { display: grid; gap: 8px; }
.steam-input {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--line-3);
  border-radius: 0;
  background: var(--ground);
  color: var(--text);
  font: inherit;
  font-size: 0.8rem;
  letter-spacing: 0.04em;
}
.steam-input::placeholder { color: var(--dim); }
.steam-input:focus { border-color: var(--gold); }
.steam-input[aria-invalid] { border-color: var(--red); }
.steam-hint { margin: 0; color: var(--red); font-size: var(--fs-sm); }
.btn { min-height: 44px; }
.steam-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.steam-actions .btn { flex: 1 1 auto; padding-inline: 0.6rem; }
.btn svg { width: 16px; height: 16px; }
</style>
