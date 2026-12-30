import { expect, test, type Page } from '@playwright/test'
import { dismissWarbondIntro, fileCallsign } from './helpers'

// The shop only opens after the first operation, and the first pack is cheap
// enough that a funded test account can buy several and watch the price climb.
// Seed the save's purse and altitude through localStorage so the test exercises
// the live purchase/reveal rather than a mocked engine.
async function stockedDive(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)
  await page.waitForFunction(() => localStorage.getItem('griffdive:saves:v2'))
  await page.evaluate(() => {
    const key = 'griffdive:saves:v2'
    const index = JSON.parse(localStorage.getItem(key) || '{}')
    const id = Object.keys(index)[0]!
    const doc = index[id]
    doc.state.difficulty = 4
    for (const diver of doc.state.divers) {
      diver.credits = 1000
      diver.rewardTokens = 2
    }
    localStorage.setItem(key, JSON.stringify(index))
  })
  await page.reload()
  await expect(page.getByRole('button', { name: /Brasch's Bargains, 1000 credits/ })).toBeEnabled()
}

const counter = (page: Page) => page.getByRole('dialog', { name: 'Brasch\'s Bargains' })
const reveal = (page: Page) => page.getByRole('dialog', { name: 'Armor Pack' })

const openShop = (page: Page) => page.getByRole('button', { name: /Brasch's Bargains, 1000 credits/ }).click()

// The loot stage's two steps: pick the card, then the one button spends.
async function openPack(page: Page): Promise<void> {
  await counter(page).locator('.pack-card').getByRole('button', { name: /^Armor Pack/ }).click()
  await counter(page).getByRole('button', { name: /^Open \d+ credits$/ }).click()
}

test('the counter rises from the bottom and the Armor Pack opens over it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await stockedDive(page)

  await openShop(page)
  const shop = counter(page)
  await expect(shop).toBeVisible()
  // Edge to edge along the bottom, with the dive still showing above it.
  const sheet = await shop.boundingBox()
  expect(sheet).toMatchObject({ x: 0, width: 1440 })
  expect(sheet!.y).toBeGreaterThan(100)
  expect(sheet!.y + sheet!.height).toBeCloseTo(900, 0)
  await expect(shop.locator('.shelf .slot')).toHaveCount(3)
  await expect(shop.locator('.shutter')).toHaveCount(0)
  await expect(shop.getByRole('button', { name: 'Pick one' })).toBeDisabled()

  const pack = shop.locator('.pack-card')
  await expect(pack.locator('.mini')).toHaveCount(3)
  await expect(pack.getByRole('button', { name: 'Armor Pack, 3 armor passives, 25 credits, then 38' })).toBeVisible()

  await openPack(page)
  const fan = reveal(page)
  await expect(fan).toBeVisible()
  // A contained stage over the counter, not a viewport takeover. The counter
  // stays painted underneath but is inert while the pack has focus.
  const box = await fan.boundingBox()
  expect(box!.x).toBeGreaterThan(0)
  expect(box!.y).toBeGreaterThan(0)
  expect(box!.width).toBeLessThan(1440)
  expect(box!.height).toBeLessThan(900)
  await expect(page.locator('.shop-sheet')).toBeVisible()
  await expect(fan.locator('.card-slot')).toHaveCount(3)
  // Escape belongs to the pack: the counter under it stays open.
  await page.keyboard.press('Escape')
  await expect(fan).toBeHidden()
  await expect(shop).toBeVisible()
  await expect(pack.getByRole('button', { name: 'Armor Pack, 3 armor passives, 38 credits, then 56' })).toBeVisible()
  await expect(pack.getByRole('button', { name: 'View the newest Armor Pack pull' })).toBeVisible()
  // Spending drops the pick, so nothing can be bought twice.
  await expect(shop.getByRole('button', { name: 'Pick one' })).toBeDisabled()

  // Closing hands focus back to the tab that opened it.
  await page.keyboard.press('Escape')
  await expect(shop).toBeHidden()
  await expect(page.getByRole('button', { name: /^Brasch's Bargains, \d+ credits/ })).toBeFocused()
})

test('a second pack costs more and the replay opens the settled fan', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await stockedDive(page)

  await openShop(page)
  const pack = counter(page).locator('.pack-card')

  await openPack(page)
  const first = reveal(page)
  await expect(first).toBeVisible()
  await first.getByRole('button', { name: 'Back to the shelf' }).click()
  await expect(first).toBeHidden()

  await openPack(page)
  const second = reveal(page)
  await expect(second).toBeVisible()
  await second.getByRole('button', { name: 'Back to the shelf' }).click()
  await expect(second).toBeHidden()
  await expect(pack.getByRole('button', { name: /^Armor Pack, 3 armor passives, 56 credits/ })).toBeVisible()

  // The replay is instant and still shows the newest pull.
  await pack.getByRole('button', { name: 'View the newest Armor Pack pull' }).click()
  const replay = reveal(page)
  await expect(replay).toBeVisible()
  await expect(replay).toHaveClass(/settled/)
  await expect(replay.locator('.card-slot')).toHaveCount(3)
  await replay.getByRole('button', { name: 'Back to the shelf' }).click()
  await expect(replay).toBeHidden()
})

test('a card is picked, then bought, and the rest of the shelf goes dark', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await stockedDive(page)

  await openShop(page)
  const shop = counter(page)
  const slot = shop.locator('.shelf .slot').first()
  const card = slot.getByRole('button', { name: /, [CB] tier, \d+ credits$/ })
  // Picking spends nothing and can be taken back.
  await card.click()
  await expect(card).toHaveAttribute('aria-pressed', 'true')
  await card.click()
  await expect(card).toHaveAttribute('aria-pressed', 'false')
  await expect(shop.getByRole('img', { name: '1000 credits' })).toBeVisible()

  await card.click()
  await shop.getByRole('button', { name: /^Buy \d+ credits$/ }).click()

  await expect(slot).toHaveClass(/bought/)
  await expect(slot.locator('.tag')).toHaveText('Bought')
  await expect(shop.getByRole('img', { name: '1000 credits' })).toHaveCount(0)
  // What is left on the shelf is a picture of stock; only its pin can be pressed.
  await expect(shop.locator('.shelf .slot.off')).toHaveCount(2)
  await expect(shop.locator('.shelf .slot.off').first().locator('.tag')).toHaveText('Next mission')
  await expect(shop.locator('.shelf .slot').getByRole('button', { name: /credits$/ })).toHaveCount(0)
  await expect(shop.locator('.shelf .slot').getByRole('button', { name: /^Pin / })).toHaveCount(2)
  // The pack is side stock: still for sale.
  await expect(shop.locator('.pack-card').getByRole('button', { name: /^Armor Pack/ })).toBeEnabled()
})

test('the phone shelf is a list in the same sheet and the pack opens fullscreen', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  await stockedDive(page)

  await page.getByRole('button', { name: /Brasch's Bargains, 1000 credits/ }).tap()
  const shop = counter(page)
  await expect(shop).toBeVisible()
  const sheet = await shop.boundingBox()
  expect(sheet).toMatchObject({ x: 0, width: 390 })
  expect(sheet!.y).toBeGreaterThan(0)
  expect(sheet!.y + sheet!.height).toBeCloseTo(844, 0)
  for (const card of await shop.locator('.shelf > li').all()) {
    expect((await card.boundingBox())!.width).toBeGreaterThan(340)
  }

  await shop.locator('.pack-card').getByRole('button', { name: /^Armor Pack/ }).tap()
  const buy = shop.getByRole('button', { name: 'Open 25 credits' })
  await expect(buy).toBeInViewport({ ratio: 1 })
  await buy.tap()
  const fan = reveal(page)
  await expect(fan).toBeVisible()
  await expect(await fan.boundingBox()).toMatchObject({ x: 0, y: 0, width: 390, height: 844 })
  await expect(fan.locator('.card-slot')).toHaveCount(3)
  const slots = fan.locator('.card-slot')
  for (let i = 0; i < await slots.count(); i++) {
    const box = await slots.nth(i).boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(390)
  }
  await fan.getByRole('button', { name: 'Back to the shelf' }).tap()
  await expect(fan).toBeHidden()

  // The counter stays open under the stage, with the next pack's price.
  await expect(shop).toBeVisible()
  await expect(shop.locator('.pack-card').getByRole('button', { name: /38 credits, then 56/ })).toBeVisible()

  await context.close()
})

test('a card is pinned for a token with the same button, even once the shelf has gone dark', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await stockedDive(page)
  await openShop(page)
  const shop = counter(page)
  const [first, second] = [shop.locator('.shelf .slot').first(), shop.locator('.shelf .slot').nth(1)]

  // This mission's buy locks the rest; the one left behind can still be held.
  await first.getByRole('button', { name: /credits$/ }).click()
  await shop.getByRole('button', { name: /^Buy/ }).click()
  await expect(second).toHaveClass(/off/)
  await expect(first.getByRole('button')).toHaveCount(0)
  const name = await second.locator('.name').innerText()

  // The pin alone spends nothing: the button names the price and does it.
  await second.getByRole('button', { name: /^Pin / }).click()
  await expect(second.getByRole('button', { name: /^Pin / })).toBeVisible()
  await shop.getByRole('button', { name: 'Pin · 1 of 2 tokens' }).click()
  await expect(second.getByRole('button', { name: /^Unpin / })).toBeVisible()
  await expect(second.locator('.name')).toHaveText(name, { ignoreCase: true })

  await second.getByRole('button', { name: /^Unpin / }).click()
  await shop.getByRole('button', { name: 'Unpin · no refund' }).click()
  // The token is gone, so the next pin would be the last.
  await second.getByRole('button', { name: /^Pin / }).click()
  await shop.getByRole('button', { name: 'Pin · 1 of 1 token' }).click()
  await expect(second.getByRole('button', { name: /^Unpin / })).toBeVisible()
  // Out of tokens: no other card offers a pin.
  await expect(shop.getByRole('button', { name: /^Pin / })).toHaveCount(0)
})
