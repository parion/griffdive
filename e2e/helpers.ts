import { expect, type Page } from '@playwright/test'

// The first-run tutorial is a dialog over the dive: close it first when this
// browser hasn't seen it yet.
export async function dismissBriefing(page: Page): Promise<void> {
  const hostPage = page.getByRole('heading', { name: 'You hold the wheel.' })
  const review = page.getByRole('dialog', { name: 'Host tutorial' })
  if (await hostPage.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Start the dive' }).click()
    await expect(hostPage).toBeHidden()
  }
  else if (await review.isVisible().catch(() => false)) {
    await review.getByRole('button', { name: 'Back to the dive' }).click()
    await expect(review).toBeHidden()
  }
}

// The Bridge's Solo drop asks for no name: a fresh browser files its callsign
// on the host tutorial that opens the dive (a returning one is already named
// and lands on the wheel). The tutorial stays open for the spec to close.
export async function fileCallsign(page: Page, name: string): Promise<void> {
  await expect(page).toHaveURL(/\/dive\//)
  const tutorial = page.getByRole('heading', { name: 'You hold the wheel.' })
  const wheel = page.getByRole('button', { name: 'Spin', exact: true })
  await expect(tutorial.or(wheel).first()).toBeVisible()
  if (!(await tutorial.isVisible())) {
    return
  }
  await page.locator('#jb-callsign').fill(name)
  await expect(page.getByRole('button', { name: 'Start the dive' })).toBeEnabled()
}

// A fresh browser gets the tutorial at dive start (its Warbonds step replaces
// the old panel); a browser that saw an earlier primer gets the one-shot
// Warbonds panel instead. Close whichever shows so the spec reaches the dive.
export async function dismissWarbondIntro(page: Page): Promise<void> {
  const tutorial = page.getByRole('heading', { name: 'You hold the wheel.' })
  const warbonds = page.getByRole('dialog', { name: 'Warbonds' })
  await expect(tutorial.or(warbonds).first()).toBeVisible({ timeout: 3000 }).catch(() => undefined)
  await dismissBriefing(page)
  if (await warbonds.isVisible()) {
    await warbonds.getByRole('button', { name: 'Close warbonds' }).click()
    await expect(warbonds).toBeHidden()
  }
}

// Swears the first pact this diver can take. Aim at the name: a rule's glossary
// words open their definition instead of swearing, and with some deals one sits
// at the dead centre of the card, where a plain click lands.
export async function swearFirst(page: Page): Promise<void> {
  await page.locator('.condition:not([disabled])').first().locator('.condition-name').click()
}

// The wheel draw is random, and a rule the squad can't field (e.g. Oops, All
// Airstrikes on the standard kit) disables "Take it" outright. Reroll the
// directive until it is fieldable so the flow stays deterministic — the engine
// refuses a reroll that returns the same draw, so a token always moves it. The
// specs run with reduced motion, so the reveal never transiently disables the
// lock; a disabled lock here means a genuinely stranded rule.
export async function lockMisfortune(page: Page): Promise<void> {
  const card = page.locator('.directive-card')
  const accept = card.getByRole('button', { name: 'Take it' })
  const reroll = page.getByRole('button', { name: /^Reroll directive/ })
  for (let attempt = 0; attempt < 5 && (await accept.isDisabled()); attempt++) {
    if (await reroll.isDisabled().catch(() => true)) {
      break
    }
    await reroll.click()
    await page.waitForTimeout(150)
  }
  if (await accept.isDisabled()) {
    // No fieldable draw and no reroll left: fall back to the zero-risk skip.
    await card.getByRole('button', { name: 'Skip' }).click()
    return
  }
  await accept.click()
}

// A squadmate joining by link reads the join briefing instead of the host's
// tutorial: once they join, the dive opens with no tutorial or Warbonds panel.
export async function expectJoinerLanded(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: 'Join the dive' })).toBeHidden()
  await expect(page.getByRole('heading', { name: 'You hold the wheel.' })).toBeHidden()
  await expect(page.getByRole('dialog', { name: 'Warbonds' })).toBeHidden()
}

// Extraction opens the debrief for the whole squad. Stats rules count as kept,
// so an honest host only taps an honors winner once the reel lands (a lone diver
// is named already), then rolls. A joiner just waits on the host.
export async function settleDebrief(page: Page, { host = true }: { host?: boolean } = {}): Promise<void> {
  const debrief = page.locator('.debrief')
  await expect(debrief).toBeVisible()
  if (!host) {
    return
  }
  const roll = page.getByRole('button', { name: /^Roll \d items?$/ })
  const winner = debrief.getByRole('group', { name: 'Honors winners' }).getByRole('button').first()
  for (let step = 0; step < 100 && !(await roll.isEnabled({ timeout: 100 }).catch(() => false)); step++) {
    if (await winner.isEnabled({ timeout: 100 }).catch(() => false)) {
      await winner.click()
    }
    await page.waitForTimeout(100)
  }
  await roll.click()
  await expect(debrief).toBeHidden()
}

// Tap the first item on offer and bank it, on either shell.
export async function bankFirst(page: Page): Promise<void> {
  await page.locator('.loot-card').first().click()
  await page.getByRole('button', { name: 'Bank it' }).click()
}

// A closed counter shows its stock behind the grille with nothing to press, and
// says why where the buy button would be.
export async function expectShopShut(page: Page, reason: string): Promise<void> {
  const shop = page.getByRole('dialog', { name: 'Brasch\'s Bargains' })
  await expect(shop.getByRole('status')).toHaveText(reason)
  await expect(shop.locator('.shutter')).toBeVisible()
  expect(await shop.locator('.shelf .slot').count()).toBeGreaterThanOrEqual(3)
  await expect(shop.locator('.pack-card')).toBeVisible()
  await expect(shop.getByRole('button')).toHaveCount(1)
  await page.getByRole('button', { name: 'Close Brasch\'s Bargains' }).click()
  await expect(shop).toBeHidden()
}
