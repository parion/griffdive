import { expect, test } from '@playwright/test'
import { dismissWarbondIntro, fileCallsign } from './helpers'

test('desktop: one persistent sidebar hosts Kit, Armory and Warbonds', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)

  const side = page.getByRole('complementary', { name: 'Dive tools' })
  const rail = side.getByRole('navigation', { name: 'Tools' })
  await expect(rail.getByRole('button')).toHaveCount(4)
  // The rail is always there; the panel only opens on demand outside the field.
  await expect(side.getByRole('heading', { level: 2 })).toHaveCount(0)

  // The three browsers share one non-modal panel, switched from the rail;
  // Brasch's Bargains opens its own counter dialog instead.
  await rail.getByRole('button', { name: 'Armory', exact: true }).click()
  await expect(side.getByRole('heading', { name: 'Armory', level: 2 })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await rail.getByRole('button', { name: 'Warbonds', exact: true }).click()
  await expect(side.getByRole('heading', { name: 'Warbonds', level: 2 })).toBeVisible()
  await expect(side.getByRole('heading', { name: 'Armory', level: 2 })).toHaveCount(0)
  await expect(rail.getByRole('button', { name: 'Warbonds', exact: true })).toHaveAttribute('aria-expanded', 'true')

  // The stage stays live beside it.
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled()

  await rail.getByRole('button', { name: 'Warbonds', exact: true }).click()
  await expect(side.getByRole('heading', { level: 2 })).toHaveCount(0)

  // The shop is shut until the first operation is complete, but the tab stays
  // clickable and opens the counter read-only with its shelf visible.
  const bargainsTab = rail.getByRole('button', { name: /Brasch's Bargains.*Opens after your first operation/ })
  await expect(bargainsTab).toBeEnabled()
  await bargainsTab.click()
  const shop = page.getByRole('dialog', { name: 'Brasch\'s Bargains' })
  await expect(shop.getByRole('status')).toContainText('Opens after your first operation')
  await expect(shop.locator('.shelf .slot')).toHaveCount(3)
  await expect(shop.locator('.pack-card')).toBeVisible()
  const firstBuy = shop.locator('.shelf .slot .card-hit').first()
  await expect(firstBuy).toBeDisabled()
  await expect(firstBuy).toHaveAttribute('title', 'Opens after your first operation')
  await expect(shop.locator('.pack-card').getByRole('button', { name: /Open Armor Pack 1/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Close Brasch\'s Bargains' }).click()
  await expect(shop).toBeHidden()
})

test('phone: the rail pins above the action bar and the panel rises over the stage', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true, isMobile: true })
  const page = await context.newPage()
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)

  const side = page.getByRole('complementary', { name: 'Dive tools' })
  const rail = side.getByRole('navigation', { name: 'Tools' })
  const bar = page.getByRole('contentinfo', { name: 'Dive actions' })
  await expect(rail.getByRole('button')).toHaveCount(4)
  const railBox = await rail.boundingBox()
  const barBox = await bar.boundingBox()
  expect(railBox!.y + railBox!.height).toBeLessThanOrEqual(barBox!.y + 1)

  await rail.getByRole('button', { name: 'Kit', exact: true }).click()
  const panel = side.getByRole('heading', { name: 'Kit', level: 2 })
  await expect(panel).toBeVisible()
  const panelBox = await panel.boundingBox()
  expect(panelBox!.y).toBeLessThan(railBox!.y)
  // The rail never moves when a panel opens.
  expect(await rail.boundingBox()).toEqual(railBox)

  await side.getByRole('button', { name: 'Hide kit' }).click()
  await expect(panel).toBeHidden()

  // A tap anywhere off the dock puts the panel away too, and the beat tabs
  // no longer take header space.
  await expect(page.locator('.beats')).toHaveCount(0)
  await rail.getByRole('button', { name: 'Armory', exact: true }).tap()
  await expect(side.getByRole('heading', { name: 'Armory', level: 2 })).toBeVisible()
  await page.locator('.phone-top .diff-copy').tap()
  await expect(side.getByRole('heading', { level: 2 })).toHaveCount(0)

  // The phone tab opens the read-only counter fullscreen too.
  await rail.getByRole('button', { name: /Brasch's Bargains.*Opens after your first operation/ }).tap()
  const shop = page.getByRole('dialog', { name: 'Brasch\'s Bargains' })
  await expect(shop).toBeVisible()
  await expect(shop.locator('.shelf .slot')).toHaveCount(3)
  await expect(shop.locator('.shelf .slot .card-hit').first()).toBeDisabled()
  await page.getByRole('button', { name: 'Close Brasch\'s Bargains' }).tap()
  await expect(shop).toBeHidden()
  await context.close()
})
