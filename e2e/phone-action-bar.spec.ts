import { expect, test, type Page } from '@playwright/test'
import { bankFirst, dismissWarbondIntro, settleDebrief } from './helpers'

const VIEWPORT = { width: 390, height: 844 }

// Room creation is rate-limited per address and the suite already spends most
// of the budget, so this spec dives from its own (forwarded) address.
const fromAddress = (ip: string) => ({ extraHTTPHeaders: { 'x-forwarded-for': ip } })

// The phone dive's bottom bar is one fixed frame: info above, secondary +
// primary action below, on every screen — never absent, never reshaped.
async function expectPinnedBar(page: Page, label: string): Promise<void> {
  const bar = page.locator('.phone-bar')
  await expect(bar, label).toBeVisible()
  await expect(page.locator('#phone-bar-primary > *').first(), `${label}: primary action`).toBeVisible()
  const box = await bar.boundingBox()
  expect(box, label).not.toBeNull()
  expect(box!.y + box!.height, `${label}: bar sits at the bottom edge`).toBeCloseTo(VIEWPORT.height, 0)
  expect(box!.width, `${label}: bar spans the column`).toBeGreaterThanOrEqual(VIEWPORT.width - 4)
  // A phase swap can replace the bar's content between the visibility check and the measure.
  await expect(async () => {
    const primary = await page.locator('#phone-bar-primary > *').first().boundingBox()
    expect(primary?.height, `${label}: primary hit area`).toBeGreaterThanOrEqual(54)
  }).toPass()
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${label}.png` })
  }
}

test('phone: the action bar is pinned on every screen of a dive', async ({ browser }) => {
  const context = await browser.newContext({ viewport: VIEWPORT, reducedMotion: 'reduce', ...fromAddress('10.20.0.1') })
  const page = await context.newPage()

  await page.goto('/')
  await page.getByRole('button', { name: 'Host an online dive' }).click()
  await expect(page).toHaveURL(/\/dive\/[A-Z0-9]{6}/)
  await page.getByLabel('Your name').fill('Host')
  await page.getByRole('button', { name: 'Start the dive' }).click()
  await dismissWarbondIntro(page)

  // Setup stands alone (no dive bars); its launch CTA pins to the bottom edge.
  const launch = page.getByRole('button', { name: /^Launch crusade/ })
  const launchBox = await launch.boundingBox()
  expect(launchBox!.y + launchBox!.height).toBeGreaterThan(VIEWPORT.height - 40)
  expect(launchBox!.height).toBeGreaterThanOrEqual(54)
  // Hold to launch means hold: a tap only nudges, a held press drops.
  await launch.click()
  await expect(launch).toContainText('KEEP HOLDING')
  await expect(page.locator('.phone-call')).toBeHidden()
  await launch.hover()
  await page.mouse.down()
  await page.waitForTimeout(900)
  await page.mouse.up()
  await expect(page.locator('.phone-call')).toBeVisible()

  await expectPinnedBar(page, '2-wheel-spin')
  await page.locator('#phone-bar-primary').getByRole('button', { name: 'Spin the wheel' }).click()
  await expect(page.locator('.directive .take')).toBeVisible()
  await expectPinnedBar(page, '3-wheel-decision')

  // Opting out of both calls keeps the flow deterministic (no stranded rules).
  await page.locator('.directive .skip').click()
  await page.locator('.strain .skip').click()
  await expectPinnedBar(page, '4-wheel-deal')
  await page.locator('#phone-bar-primary').getByRole('button', { name: 'Deal the pacts' }).click()

  await expect(page.locator('.phone-pacts')).toBeVisible()
  await expect(page.locator('.phone-pacts .directive')).toContainText('Directive skipped')
  await expect(page.locator('.phone-pacts .directive')).toContainText('No squad directive this mission.')
  await expectPinnedBar(page, '5-pacts')
  await page.locator('#phone-bar-primary').getByRole('button', { name: 'Dive with no pacts' }).click()
  await expect(page.locator('.phone-field .directive .status')).toHaveText('Skipped')
  await expect(page.locator('.phone-field .directive')).toContainText('Directive skipped')
  await expect(page.locator('.phone-field .directive')).toContainText('No squad directive this mission.')
  await expect(page.locator('.phone-field .directive')).not.toContainText('No directive this mission')
  await expectPinnedBar(page, '6-diving')

  await page.locator('#phone-bar-primary').getByRole('button', { name: 'Extracted' }).click()
  await expect(page.locator('.debrief')).toBeVisible()
  await expectPinnedBar(page, '7-debrief')
  await settleDebrief(page)

  await expect(page.locator('.loot .loot-card').first()).toBeVisible()
  await expectPinnedBar(page, '8-draft')
  await page.locator('.loot .loot-card').first().click()
  await expectPinnedBar(page, '9-draft-picked')
  await page.locator('#phone-bar-primary').getByRole('button', { name: 'Bank it' }).click()
  await expect(page.getByRole('heading', { name: 'Banked' })).toBeVisible()
  await expectPinnedBar(page, '9b-banked')
  await expect(page.locator('#phone-bar-primary').getByRole('button', { name: 'Next mission' })).toBeVisible()

  await context.close()
})

test('phone: a failed mission lands on the pinned remove bar', async ({ browser }) => {
  const context = await browser.newContext({ viewport: VIEWPORT, reducedMotion: 'reduce', ...fromAddress('10.20.0.2') })
  const page = await context.newPage()

  await page.goto('/')
  await page.getByRole('button', { name: 'Host an online dive' }).click()
  await expect(page).toHaveURL(/\/dive\/[A-Z0-9]{6}/)
  await page.getByLabel('Your name').fill('Host')
  await page.getByRole('button', { name: 'Start the dive' }).click()
  await dismissWarbondIntro(page)

  const primary = page.locator('#phone-bar-primary')
  async function diveToPacts(firstMission: boolean): Promise<void> {
    await primary.getByRole('button', { name: 'Spin the wheel' }).click()
    await page.locator('.directive .skip').click()
    // The strain call only opens on an operation's first mission.
    if (firstMission) {
      await page.locator('.strain .skip').click()
    }
    await primary.getByRole('button', { name: 'Deal the pacts' }).click()
    await primary.getByRole('button', { name: 'Dive with no pacts' }).click()
  }

  await page.getByRole('button', { name: 'Launch crusade' }).press('Enter')
  await diveToPacts(true)

  // Failure only takes earned gear, so clear mission 1 and bank a reward first.
  await primary.getByRole('button', { name: 'Extracted' }).click()
  await settleDebrief(page)
  await bankFirst(page)
  await primary.getByRole('button', { name: /Next mission/ }).click()
  await diveToPacts(false)

  // A tap is not enough to fail a mission; the hold is the confirmation.
  const fail = page.locator('#phone-bar-secondary').getByRole('button', { name: 'Mission failed' })
  await fail.click()
  await expect(page.locator('.phone-field')).toBeVisible()
  await expectPinnedBar(page, '10-diving-failure')
  await fail.click({ delay: 900 })

  await expect(page.getByRole('heading', { name: 'Mission failed' }).first()).toBeVisible()
  await expectPinnedBar(page, '11-forfeit')

  // The offer is explicitly at stake; selecting marks it before the final remove.
  await expect(page.locator('.sur-tile').first()).toContainText('At stake')
  await page.locator('.sur-tile').first().click()
  await expect(page.locator('.sur-tile').first()).toContainText('Marked for removal')
  await expect(page.locator('#phone-bar-primary').getByRole('button', { name: /^Remove / })).toBeEnabled()
  await expectPinnedBar(page, '12-forfeit-armed')
  await page.locator('#phone-bar-primary').getByRole('button', { name: /^Remove / }).click()
  await expect(page.locator('.phone-call')).toBeVisible()

  await context.close()
})
