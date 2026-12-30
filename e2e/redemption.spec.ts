import { expect, test, type Page } from '@playwright/test'
import { playArcade, startArcade } from './arcade'
import { dismissWarbondIntro, fileCallsign, lockMisfortune } from './helpers'

async function diveUnderMartyrdom(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)

  await page.getByRole('button', { name: 'Spin', exact: true }).click()
  await lockMisfortune(page)
  await page.locator('.strain-card').getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Deal the pacts' }).click()
  await page.getByRole('button', { name: 'Dive with no pacts' }).click()
  await expect(page.getByRole('heading', { name: 'Hold the line' })).toBeVisible()

  // The wheel is random: pin Martyrdom onto the saved dive, then reload it.
  const slotId = page.url().split('/dive/')[1]!.split(/[?#]/)[0]!
  await page.evaluate((id) => {
    const key = 'griffdive:saves:v2'
    const index = JSON.parse(localStorage.getItem(key) ?? '{}')
    const state = index[id].state
    state.wheel = { ...state.wheel, misfortuneId: 'noReserves' }
    state.misfortuneAccepted = true
    state.misfortuneFailed = false
    localStorage.setItem(key, JSON.stringify(index))
  }, slotId)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Hold the line' })).toBeVisible()
}

test('redemption: a diver down under Martyrdom earns their reinforce back', async ({ page }) => {
  await diveUnderMartyrdom(page)

  const card = page.locator('.redemption-card')
  await expect(card).toContainText('Martyrdom')
  await expect(card).toContainText('Clear round 3')
  await card.getByRole('button', { name: 'I\'m down' }).click()

  const dialog = page.getByRole('dialog', { name: 'Redemption' })
  const board = dialog.locator('.board')
  await expect(dialog).toContainText('Clear round 3 to earn your reinforce')

  // The cabinet is the whole screen, not a boxed modal.
  await expect.poll(async () => {
    const box = (await dialog.boundingBox())!
    return [box.x, box.y, box.width, box.height].map(Math.round)
  }).toEqual([0, 0, page.viewportSize()!.width, page.viewportSize()!.height])

  // Closing before the first arrow deals the same run again.
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()
  await card.getByRole('button', { name: 'I\'m down' }).click()

  await startArcade(page, board)
  await expect(dialog.getByText('Score')).toHaveCount(0)
  await playArcade(page, board, status => status === 'cleared')
  await expect(dialog.getByText('Redeemed')).toBeVisible()
  await dialog.getByRole('button', { name: 'Back' }).click()

  await expect(card).toContainText('Clear round 4')
  await expect(card).toContainText('Redeemed ×1')
})

test('redemption: a missed run offers another, with no briefing in between', async ({ page }) => {
  await diveUnderMartyrdom(page)
  await page.locator('.redemption-card').getByRole('button', { name: 'I\'m down' }).click()
  const dialog = page.getByRole('dialog', { name: 'Redemption' })
  const board = dialog.locator('.board')
  await startArcade(page, board)
  const first = await board.getAttribute('data-code')
  expect(first).toBeTruthy()
  await expect(dialog.getByText('Round 1 / 3')).toBeVisible({ timeout: 20_000 })
  const again = dialog.getByRole('button', { name: 'Again' })
  await expect(again).toBeVisible({ timeout: 20_000 })
  await again.click()
  await expect(board).toHaveAttribute('data-status', 'ready')
})
