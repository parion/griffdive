<script setup lang="ts">
import { DrawerClose, DrawerContent, DrawerDescription, DrawerOverlay, DrawerPortal, DrawerRoot, DrawerTitle } from 'reka-ui'

const props = withDefaults(defineProps<{
  open: boolean
  title: string
  description?: string
  side?: 'right' | 'bottom'
  // False while a layer above it owns Escape and outside taps.
  dismissible?: boolean
  contentClass?: string
}>(), { description: undefined, side: 'right', dismissible: true, contentClass: undefined })

const emit = defineEmits<{ 'update:open': [value: boolean] }>()

// Opened by state, never by a DrawerTrigger, so it has to remember who to hand focus back to.
const opener = shallowRef<HTMLElement>()
watch(() => props.open, (open) => {
  if (open && document.activeElement instanceof HTMLElement) {
    opener.value = document.activeElement
  }
}, { flush: 'sync', immediate: true })

function blockDismiss(event: Event): void {
  if (!props.dismissible) {
    event.preventDefault()
  }
}
</script>

<template>
  <DrawerRoot
    :open="props.open"
    :swipe-direction="props.side === 'bottom' ? 'down' : 'right'"
    modal
    @update:open="emit('update:open', $event)"
  >
    <DrawerPortal>
      <DrawerOverlay class="drawer-overlay" />
      <DrawerContent
        class="drawer"
        :class="[`from-${props.side}`, props.contentClass]"
        aria-modal="true"
        :final-focus="opener"
        @escape-key-down="blockDismiss"
        @pointer-down-outside="blockDismiss"
      >
        <span
          v-if="props.side === 'bottom'"
          class="drawer-grip"
          aria-hidden="true"
        />
        <!-- A drawer with its own identity brings the whole header, DrawerTitle and DrawerClose included. -->
        <slot
          v-if="$slots.head"
          name="head"
        />
        <header
          v-else
          class="row spread drawer-head"
        >
          <DrawerTitle
            as="h2"
            class="drawer-title"
          >
            {{ props.title }}
          </DrawerTitle>
          <DrawerClose
            class="btn tiny ghost"
            :aria-label="`Close ${props.title.toLowerCase()}`"
          >
            Close
          </DrawerClose>
        </header>
        <DrawerDescription
          v-if="props.description"
          as="p"
          class="drawer-desc muted small"
        >
          {{ props.description }}
        </DrawerDescription>
        <div class="drawer-body">
          <slot />
        </div>
        <slot name="foot" />
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>

<style scoped>
.drawer-overlay {
  position: fixed;
  inset: 0;
  z-index: 45;
  background: rgba(9, 10, 7, 0.72);
}

.drawer {
  position: fixed;
  inset-block: 0;
  right: 0;
  z-index: 46;
  display: flex;
  flex-direction: column;
  width: min(92vw, 34rem);
  background: var(--bg-raised);
  border-left: 1px solid var(--border);
  box-shadow: -24px 0 60px rgba(0, 0, 0, 0.5);
  overflow: hidden;
  transform: translateX(var(--drawer-swipe-movement-x, 0px));
  transition: transform 450ms cubic-bezier(0.32, 0.72, 0, 1);
}
.drawer[data-state='open'] { animation: drawer-slide-in 320ms var(--ease-out); }
.drawer[data-state='closed'] { animation: drawer-slide-out 220ms ease-in; }
.drawer[data-swiping] { transition-duration: 0ms; }

@keyframes drawer-slide-in {
  from { translate: 100% 0; }
}
@keyframes drawer-slide-out {
  to { translate: 100% 0; }
}

.drawer.from-bottom {
  inset: auto 0 0;
  width: auto;
  max-height: 88dvh;
  border-left: 0;
  border-top: 1px solid var(--line-3);
  box-shadow: 0 -24px 60px rgba(0, 0, 0, 0.5);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  transform: translateY(var(--drawer-swipe-movement-y, 0px));
}
.drawer.from-bottom[data-state='open'] { animation-name: drawer-rise-in; }
.drawer.from-bottom[data-state='closed'] { animation-name: drawer-rise-out; }
.drawer-grip {
  align-self: center;
  flex-shrink: 0;
  width: 44px;
  height: 4px;
  margin-top: 8px;
  background: var(--line-4);
}

@keyframes drawer-rise-in {
  from { translate: 0 100%; }
}
@keyframes drawer-rise-out {
  to { translate: 0 100%; }
}

.drawer-head {
  align-items: baseline;
  padding: 0.9rem 1.1rem 0.6rem;
  border-bottom: 1px solid var(--border);
}
.drawer-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.15rem;
  font-weight: 800;
  font-stretch: 125%;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--gold);
}
.drawer-desc { padding: 0 1.1rem 0.6rem; margin: 0; }
.drawer-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0.5rem 1.1rem 1.2rem;
}

@media (prefers-reduced-motion: reduce) {
  .drawer { transition: none; }
  .drawer[data-state='open'],
  .drawer[data-state='closed'] { animation: none; }
}
</style>
