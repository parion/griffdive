<script setup lang="ts">
import { useSessionStore } from '~/stores/session'
import { CURRENT_RELEASE } from '~/utils/release'

const route = useRoute()
// The dive renders its own terminal header (crusade, room code, copy, nav), so
// the global bridge header stands down there.
const onDive = computed(() => route.path.startsWith('/dive'))

const changelogOpen = ref(false)
const { codexOpen, warbondsOpen, sidebarHosted } = useDrawers()
const { online } = useSessionStore()
const { standalone, mainOrigin } = useTiersSite()
// The Tier Maker wears its own brand; only the logo leads back to the game.
const inMaker = computed(() => standalone || route.name === 'tiers')

const localeKey = 'griffdive:locale'
const chinese = ref(false)
onMounted(async () => {
  try {
    chinese.value = localStorage.getItem(localeKey) === 'zh-CN'
  }
  catch {
    // Storage may be disabled.
  }
  if (chinese.value) {
    const { installChinese } = await import('~/locales/zh-CN.js')
    installChinese()
  }
})
useHead(() => ({ htmlAttrs: { lang: chinese.value ? 'zh-CN' : 'en' } }))

async function switchLanguage() {
  const next = !chinese.value
  try {
    localStorage.setItem(localeKey, next ? 'zh-CN' : 'en')
  }
  catch {
    // Allow switching for this page even without persistent storage.
  }
  if (!next) {
    window.location.reload()
    return
  }
  const { installChinese } = await import('~/locales/zh-CN.js')
  chinese.value = true
  installChinese()
}
</script>

<template>
  <MotionConfig reduced-motion="user">
    <div class="app-shell">
      <a
        href="#main-content"
        class="skip-link"
      >Skip to main content</a>
      <header
        v-if="!onDive"
        class="term-header"
      >
        <template v-if="inMaker">
          <div class="brand">
            <a
              v-if="standalone"
              :href="mainOrigin"
              class="brand-home"
              aria-label="Back to Griffdive"
            >
              <AppBrandMark :size="26" />
            </a>
            <NuxtLink
              v-else
              to="/"
              class="brand-home"
              aria-label="Back to Griffdive"
            >
              <AppBrandMark :size="26" />
            </NuxtLink>
            <span class="brand-word disp">Tier Maker</span>
          </div>
        </template>
        <template v-else>
          <NuxtLink
            to="/"
            class="brand"
            aria-label="Griffdive bridge"
          >
            <AppBrandMark :size="26" />
            <span class="brand-word disp">Griffdive</span>
          </NuxtLink>
          <button
            type="button"
            class="chip release-chip"
            :title="`${CURRENT_RELEASE.label} — click for the release notes`"
            aria-haspopup="dialog"
            :aria-expanded="changelogOpen"
            @click="changelogOpen = true"
          >
            {{ CURRENT_RELEASE.label }}
          </button>
        </template>
        <!-- The Bridge docks its live Major Order here. -->
        <div
          id="header-mid"
          class="header-mid"
        />
        <div
          v-if="online.length"
          class="chan uplink"
        >
          <span
            class="lamp teal pulse"
            aria-hidden="true"
          />
          <span>Uplink</span>
          <span class="uplink-n">Live</span>
        </div>
        <nav
          class="ship-nav"
          :class="{ maker: inMaker }"
          aria-label="Ship"
        >
          <button
            type="button"
            class="icon-btn locale-toggle"
            translate="no"
            :lang="chinese ? 'en' : 'zh-CN'"
            @click="switchLanguage"
          >
            {{ chinese ? 'English' : '简中' }}
          </button>
          <a
            v-if="standalone"
            class="icon-btn navb play-link"
            :href="mainOrigin"
          >
            <span>Play Griffdive</span>
          </a>
          <NuxtLink
            v-else-if="inMaker"
            class="icon-btn navb play-link"
            to="/"
            aria-label="Back to Griffdive"
          >
            <IconGriffdive class="nav-icon" />
            <span class="wide-label">Back to Griffdive</span>
            <span
              class="phone-label"
              aria-hidden="true"
            >Griffdive</span>
          </NuxtLink>
          <NuxtLink
            v-else
            class="icon-btn navb"
            to="/tiers"
            aria-label="Tier Maker"
          >
            <IconTiers class="nav-icon" />
            <span class="wide-label">Tier Maker</span>
            <span
              class="phone-label"
              aria-hidden="true"
            >Tiers</span>
          </NuxtLink>
          <a
            class="icon-btn navb"
            href="https://ko-fi.com/griffdive"
            target="_blank"
            rel="noopener noreferrer"
          >
            <IconKofi class="nav-icon" />
            <span>Ko-fi</span>
          </a>
          <a
            class="icon-btn navb"
            href="https://github.com/parion/griffdive"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Star Griffdive on GitHub"
          >
            <IconStar class="nav-icon star" />
            <span>Star<span class="wide-label"> repo</span></span>
          </a>
        </nav>
      </header>
      <NuxtPage />
      <AppChangelogModal
        :open="changelogOpen"
        @close="changelogOpen = false"
      />
      <template v-if="!sidebarHosted">
        <CodexDrawer
          :open="codexOpen"
          @update:open="codexOpen = $event"
        />
        <WarbondDrawer
          :open="warbondsOpen"
          @update:open="warbondsOpen = $event"
        />
      </template>
      <FeedbackSheet />
      <AppToastStack />
    </div>
  </MotionConfig>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.term-header {
  position: sticky;
  top: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 16px;
  height: 60px;
  padding: 0 20px 0 24px;
  border-bottom: 1px solid var(--line-1);
  background: var(--ground);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--gold);
}
.brand:hover { color: var(--gold); text-decoration: none; }
.brand-home { display: flex; color: inherit; }
.brand-home:hover { color: var(--gold); }
.brand-word {
  font-size: 17px;
  letter-spacing: 0.06em;
  white-space: nowrap;
}

.release-chip {
  font-size: 10px;
  letter-spacing: 0.2em;
  color: var(--khaki);
}

.header-mid {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  justify-content: center;
}

.uplink { height: 32px; }
.uplink-n { color: var(--muted); letter-spacing: 0.16em; }

.ship-nav {
  display: flex;
  gap: 2px;
  margin-left: auto;
}
.navb {
  flex-direction: column;
  white-space: nowrap;
  gap: 0.12rem;
  padding: 0.3rem 0.55rem;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
.navb:hover { text-decoration: none; }
.play-link { color: var(--gold); }
.nav-icon { width: 20px; height: 20px; }
.nav-icon.star { color: var(--gold); }
.phone-label { display: none; }
.locale-toggle { white-space: nowrap; font-size: 12px; padding: 0 4px; }

@media (max-width: 720px) {
  .term-header { padding: 0 12px; gap: 8px; }
  .brand-word { font-size: 14px; letter-spacing: 0.04em; }
  .release-chip { display: none; }
  .uplink { display: none; }
  /* Labels stay on phones — playtesters never found Codex/Warbonds behind bare
     icons. Icon and label sit side by side to fit beside the brand. */
  /* The Tier Maker keeps one way out on a phone: to the game. */
  .ship-nav.maker .navb:not(.play-link) { display: none; }
  .wide-label { display: none; }
  .phone-label { display: inline; }
  .navb {
    flex-direction: row;
    gap: 6px;
    height: 44px;
    padding: 0 6px;
    font-size: 10px;
    letter-spacing: 0.12em;
  }
  .nav-icon { width: 18px; height: 18px; }
}

@media (max-width: 380px) {
  .term-header { gap: 6px; padding: 0 8px; }
  .brand-word { font-size: 13px; letter-spacing: 0.02em; }
  .navb { gap: 4px; padding: 0 5px; letter-spacing: 0.02em; }
}
</style>

<style>
html[lang="zh-CN"] {
  body { font-family: "Chakra Petch", "Microsoft YaHei UI", "PingFang SC", sans-serif; }
  :is(.disp, .cap, .lbl, .btn, .host-label, .hero-title, .hero-title-is, button) { letter-spacing: .025em; }
  .hero-title { line-height: 1.09; }
  .hero-title .gold { white-space: nowrap; }
  .hero-title-is { font-style: normal; }
  .btn, .cap { line-height: 1.35; }
  .condition-rule-text { line-height: 1.55; }
  .hero-lede, .beat p { line-height: 1.7; }
}
</style>
