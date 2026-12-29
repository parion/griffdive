import { expect, test } from '@playwright/test'
import { dismissWarbondIntro, fileCallsign } from './helpers'

test('the Warbonds panel toggles ownership and persists it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)

  const side = page.getByRole('complementary', { name: 'Dive tools' })
  const toggle = side.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name: 'Warbonds', exact: true })
  await toggle.click()
  await expect(side.getByRole('heading', { name: 'Warbonds', level: 2 })).toBeVisible()

  const row = side.getByRole('button', { name: /Helldivers Mobilize/ })
  await expect(row).toHaveAttribute('aria-pressed', 'true')
  // Acquisition specials sort last and start unowned; the pre-order bonus is gone.
  const citizen = side.getByRole('button', { name: /Super Citizen/ })
  const store = side.getByRole('button', { name: /Superstore/ })
  await expect(citizen).toHaveAttribute('aria-expanded', 'false')
  await expect(store).toHaveAttribute('aria-expanded', 'false')
  await expect(side.getByRole('button', { name: /Pre-Order/ })).toHaveCount(0)
  await row.click()
  await expect(row).toHaveAttribute('aria-pressed', 'false')

  // Special rows expand to item toggles instead of owning the whole channel.
  await store.click()
  await expect(store).toHaveAttribute('aria-expanded', 'true')
  const doubleFreedom = side.getByRole('button', { name: /Double Freedom/ })
  const sweeper = side.getByRole('button', { name: /Sweeper/ })
  await expect(doubleFreedom).toHaveAttribute('aria-pressed', 'false')
  await expect(sweeper).toHaveAttribute('aria-pressed', 'false')
  await doubleFreedom.click()
  await expect(doubleFreedom).toHaveAttribute('aria-pressed', 'true')
  await expect(sweeper).toHaveAttribute('aria-pressed', 'false')

  await citizen.click()
  await expect(citizen).toHaveAttribute('aria-expanded', 'true')
  const knight = side.getByRole('button', { name: /^Knight/ })
  await expect(knight).toHaveAttribute('aria-pressed', 'false')
  await knight.click()
  await expect(knight).toHaveAttribute('aria-pressed', 'true')

  await toggle.click()
  await expect(side.getByRole('heading', { level: 2 })).toHaveCount(0)

  // The declared set survives a fresh dive (localStorage-backed).
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeVisible()
  await toggle.click()
  await expect(side.getByRole('button', { name: /Helldivers Mobilize/ })).toHaveAttribute('aria-pressed', 'false')
  await side.getByRole('button', { name: /Superstore/ }).click()
  await expect(side.getByRole('button', { name: /Double Freedom/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(side.getByRole('button', { name: /Sweeper/ })).toHaveAttribute('aria-pressed', 'false')
  await side.getByRole('button', { name: /Super Citizen/ }).click()
  await expect(side.getByRole('button', { name: /^Knight/ })).toHaveAttribute('aria-pressed', 'true')
})

test('the tutorial opens at dive start once, without chaining the Warbonds panel', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')

  // The tutorial's Warbonds step covers ownership, so closing it lands on the dive.
  const tutorial = page.getByRole('heading', { name: 'You hold the wheel.' })
  const drawer = page.getByRole('dialog', { name: 'Warbonds' })
  await expect(tutorial).toBeVisible()
  await page.getByRole('button', { name: 'Start the dive' }).click()
  await expect(tutorial).toBeHidden()
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeVisible()
  await expect(drawer).toBeHidden()

  // A second crusade in the same browser keeps everything closed (seen once).
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeVisible()
  await expect(drawer).toBeHidden()
  await expect(tutorial).toBeHidden()

  // It stays reachable from the session menu.
  await page.getByRole('button', { name: 'Session menu' }).click()
  await page.getByRole('dialog', { name: 'Session' })
    .getByRole('button', { name: /Tutorial \/ field manual/ }).click()
  await expect(page.getByRole('dialog', { name: 'Host tutorial' })).toBeVisible()
})
