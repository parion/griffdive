import { useMediaQuery } from '@vueuse/core'

// The dive's structural breakpoints. Up to 1020px the phone shell (specs 04,
// 13–17) swaps in; above it the desktop terminal renders. A portrait monitor
// gets the terminal with its tools under the stage, even when display scaling
// leaves it narrower than 1020px: it has the height the phone shell would
// leave empty. They live in JS rather than CSS so the shell can pick a whole
// component tree, not just restyle the desktop one.
const PHONE_QUERY = '(max-width: 1020px)'
// Tablets held upright stay on the phone shell: they are under 1200px tall.
// Stylesheets outside the dive shell repeat this query; keep them in step.
const PORTRAIT_QUERY = '(min-width: 800px) and (min-height: 1200px) and (max-aspect-ratio: 4/5)'

export function usePhoneShell() {
  const isNarrow = useMediaQuery(PHONE_QUERY)
  const isPortrait = useMediaQuery(PORTRAIT_QUERY)
  const isPhone = computed(() => isNarrow.value && !isPortrait.value)
  return { isPhone, isPortrait }
}
