import { debugAllowedOnHost } from '~~/shared/debug-access'
import type { DebugCommand, DiveState, EngineAction } from '~~/shared/engine/types'
import type { DiveSession } from './useDiveSession'

interface DebugHandle {
  state: () => DiveState | null
  run: (command: DebugCommand) => void
}

declare global {
  interface Window {
    griffdiveDebug?: DebugHandle
  }
}

const open = ref(false)

// The host's test controls, on test builds only. `?debug` in a dive's URL opens
// the console straight away, which also reaches screens without the menu.
export function useDebugConsole() {
  const debugAllowed = debugAllowedOnHost(
    import.meta.dev,
    useRuntimeConfig().public.debugUi,
    import.meta.client ? window.location.hostname : undefined,
  )

  function openDebug(): void {
    open.value = debugAllowed
  }

  return { debugAllowed, debugOpen: open, openDebug }
}

// Lets a script or an agent drive the dive from the browser console with the
// commands the panel sends; the server holds both to the same rules.
export function useDebugHandle(session: DiveSession, dispatch: (action: EngineAction) => void): void {
  const { debugAllowed, debugOpen, openDebug } = useDebugConsole()
  const route = useRoute()
  if (!debugAllowed) {
    return
  }
  onMounted(() => {
    if (route.query.debug !== undefined) {
      openDebug()
    }
    window.griffdiveDebug = {
      state: () => session.state.value,
      run: command => dispatch({ type: 'DEBUG', command }),
    }
  })
  onBeforeUnmount(() => {
    debugOpen.value = false
    delete window.griffdiveDebug
  })
}
