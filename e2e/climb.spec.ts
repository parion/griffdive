import { expect, test, type Browser, type Page } from '@playwright/test'
import { bankFirst, dismissWarbondIntro, fileCallsign, settleDebrief } from './helpers'

// HD2's stats screen is up right after the report, so a rule only it can prove
// is settled in the debrief, before the roll. The pact hand is random: redeal fresh
// solo dives until a hand offers a stats-verified pact, then swear it.
async function diveWithStatsPact(browser: Browser): Promise<Page> {
  for (let attempt = 0; attempt < 14; attempt++) {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.goto('/')
    await page.getByRole('button', { name: 'Solo drop' }).click()
    await fileCallsign(page, 'Griffon')
    await dismissWarbondIntro(page)
    await page.getByRole('button', { name: 'Spin', exact: true }).click()
    // Skip the directive so the check under test is the pact's alone.
    await page.locator('.directive-card').getByRole('button', { name: 'Skip' }).click()
    await page.locator('.strain-card').getByRole('button', { name: 'Skip' }).click()
    await page.getByRole('button', { name: 'Deal the pacts' }).click()
    const statsCard = page.locator('.condition', { hasText: 'end-of-mission stats' }).first()
    await expect(page.getByRole('heading', { name: 'Swear your pacts' })).toBeVisible()
    if (await statsCard.count() > 0) {
      await statsCard.click()
      await page.getByRole('button', { name: /^Swear 1 pact/ }).click()
      await expect(page.getByRole('heading', { name: 'Hold the line' })).toBeVisible()
      return page
    }
    await context.close()
  }
  throw new Error('no hand offered a stats-verified pact')
}

test('debrief: a broken rule costs this draft an item, and comes off again until the roll', async ({ browser }) => {
  const page = await diveWithStatsPact(browser)
  await page.getByRole('button', { name: 'Extracted' }).click()
  await expect(page.getByRole('heading', { name: 'Debrief' })).toBeVisible()

  // Three stars at Medium earn three items; untouched rules count as kept.
  const broke = page.locator('.debrief').getByRole('button', { name: /^GRIFFON broke / })
  await expect(broke).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: 'Roll 3 items' })).toBeEnabled()
  await broke.click()
  await expect(page.getByRole('button', { name: 'Roll 2 items' })).toBeEnabled()
  await broke.click()
  await expect(page.getByRole('button', { name: 'Roll 3 items' })).toBeEnabled()
  await broke.click()

  await settleDebrief(page)
  // The lost slot stays in place, named for the rule that cost it.
  await expect(page.locator('.loot-card')).toHaveCount(2)
  await expect(page.getByRole('img', { name: /^Item lost: broke / })).toHaveCount(1)
  await bankFirst(page)

  // Nothing is owed: the next mission swears no forced pact.
  await page.getByRole('button', { name: 'Next mission' }).click()
  await page.getByRole('button', { name: 'Spin', exact: true }).click()
  await page.locator('.directive-card').getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Deal the pacts' }).click()
  await expect(page.getByRole('region', { name: 'Penance owed' })).toHaveCount(0)
  await page.context().close()
})

test('debrief: Back returns to the mission with nothing paid', async ({ browser }) => {
  const page = await diveWithStatsPact(browser)
  await page.getByRole('button', { name: 'Extracted' }).click()
  await page.getByLabel('Common samples', { exact: true }).fill('12')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Hold the line' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Brasch's Bargains, 0 credits/ })).toBeVisible()
  await page.context().close()
})
