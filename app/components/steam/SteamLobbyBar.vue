<script setup lang="ts">
import type { SteamLobbyInfo } from '~~/shared/types/messages'
import { normalizeSteamLobbyLink } from '~~/shared/utils/steam-lobby'

const props = defineProps<{
  steam: SteamLobbyInfo | null
}>()

const emit = defineEmits<{ setSteam: [link: string], close: [] }>()

const copyLink = useCopySteamLink()

const titleId = useId()
const inputId = useId()
const hintId = useId()

const editing = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement | null>(null)
const joinLink = ref<HTMLAnchorElement | null>(null)
const saving = ref(false)

const normalized = computed(() => normalizeSteamLobbyLink(draft.value))
const invalid = computed(() => draft.value.trim().length > 0 && !normalized.value)

// The save round-trip replaces the focused control with the join card; move
// focus to the result rather than dropping it on the document.
watch(() => props.steam, (steam) => {
  if (saving.value && steam) {
    saving.value = false
    nextTick(() => joinLink.value?.focus())
  }
})

function focusInput(): void {
  nextTick(() => input.value?.focus())
}

function startEdit(): void {
  draft.value = props.steam?.link ?? ''
  editing.value = true
  focusInput()
}

function cancel(): void {
  editing.value = false
  draft.value = ''
}

function save(): void {
  if (!normalized.value) {
    return
  }
  saving.value = true
  emit('setSteam', normalized.value)
  editing.value = false
}

function clear(): void {
  emit('setSteam', '')
  emit('close')
}

function onEscape(): void {
  if (editing.value) {
    cancel()
    return
  }
  emit('close')
}

onMounted(() => {
  if (!props.steam) {
    focusInput()
  }
})
</script>

<template>
  <section
    id="steam-lobby-bar"
    class="steam-bar"
    :aria-labelledby="titleId"
    @keydown.esc="onEscape"
  >
    <div class="steam-bar-inner">
      <div class="steam-id">
        <Icon
          name="simple-icons:steam"
          class="steam-glyph"
        />
        <h2
          :id="titleId"
          class="lbl steam-lbl"
        >
          Steam Lobby
        </h2>
      </div>

      <template v-if="steam && !editing">
        <a
          ref="joinLink"
          class="btn join"
          :href="steam.link"
          rel="noopener"
        >
          <Icon name="simple-icons:steam" />
          Join Lobby
          <Icon name="lucide:arrow-up-right" />
        </a>
        <div class="steam-actions">
          <button
            class="btn steam-btn"
            type="button"
            @click="copyLink(steam.link)"
          >
            Copy link
          </button>
          <button
            class="btn steam-btn"
            type="button"
            @click="startEdit"
          >
            Change
          </button>
          <button
            class="btn danger steam-btn"
            type="button"
            @click="clear"
          >
            Remove
          </button>
        </div>
      </template>

      <form
        v-else
        class="steam-editor"
        @submit.prevent="save"
      >
        <div class="steam-field">
          <label
            class="sr-only"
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
            class="steam-hint err"
          >
            Not a Helldivers 2 lobby link.
          </p>
        </div>
        <div class="steam-actions">
          <button
            class="btn primary cut-sm steam-btn"
            type="submit"
            :disabled="!normalized"
          >
            Pin lobby
          </button>
          <button
            v-if="editing"
            class="btn steam-btn"
            type="button"
            @click="cancel"
          >
            Cancel
          </button>
        </div>
      </form>

      <button
        class="steam-close"
        type="button"
        aria-label="Close Steam lobby"
        @click="emit('close')"
      >
        <Icon name="lucide:x" />
      </button>
    </div>
  </section>
</template>

<style scoped>
/* The dock bar wears the same rail, lines and controls as the squad bar it
   sits on; only the mark says Steam. */
.steam-bar {
  position: relative;
  border-top: 1px solid var(--line-2);
  background: var(--rail);
}
.steam-bar::before {
  content: '';
  position: absolute;
  left: 0;
  top: -1px;
  width: 64px;
  height: 3px;
  background: var(--gold);
}

.steam-bar-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 12px;
  width: 100%;
  max-width: 1180px;
  min-height: 60px;
  margin-inline: auto;
  padding: 9px var(--pad-page);
}

.steam-id {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  padding-right: 12px;
  border-right: 1px solid var(--line-2);
}
.steam-glyph { width: 18px; height: 18px; color: var(--khaki); }
.steam-lbl { margin: 0; color: var(--muted); }

.join,
.steam-btn { min-height: 42px; padding-block: 0; }
.join svg { width: 16px; height: 16px; }

.steam-editor {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  flex: 1 1 360px;
  min-width: 0;
}
.steam-field {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 240px;
  min-width: 0;
}
.steam-input {
  width: 100%;
  min-height: 42px;
  padding: 7px 12px;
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

.steam-hint {
  flex: 0 1 auto;
  margin: 0;
  font-size: var(--fs-sm);
  line-height: 1.4;
  color: var(--red);
  white-space: nowrap;
}

.steam-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.steam-editor .steam-actions { flex: 0 0 auto; }

.steam-close {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  margin-left: auto;
  padding: 0;
  border: 1px solid var(--line-3);
  background: var(--ground);
  color: var(--khaki);
  cursor: pointer;
  transition: border-color var(--dur-fast), color var(--dur-fast);
}
.steam-close:hover { border-color: var(--gold); color: var(--gold); }
.steam-close svg { width: 16px; height: 16px; }

@media (max-width: 640px) {
  .steam-id { order: 0; border-right: 0; padding-right: 0; }
  .steam-close { order: 1; margin-left: auto; }
  .steam-editor { order: 2; flex-basis: 100%; }
  .join { order: 2; flex: 1 1 100%; }
  .steam-actions { order: 3; flex: 0 0 auto; }
  .steam-field { flex-basis: 100%; }
  .steam-editor .steam-actions { width: 100%; }
  .steam-btn { flex: 1 1 auto; }
}
</style>
