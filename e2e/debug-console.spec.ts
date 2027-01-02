import { expect, test } from '@playwright/test'
import { dismissWarbondIntro, fileCallsign } from './helpers'

test('the host jumps, tunes and seats bots; a squadmate only sees the tag', async ({ page, browser }) => {
  await page.goto('/')
  const { code } = await (await page.request.post('/api/rooms')).json() as { code: string }
  await page.addInitScript(() => localStorage.setItem('griffdive:name', 'Griffon'))
  await page.goto(`/dive/${code}?debug`)
  await dismissWarbondIntro(page)

  // The console launches the crusade straight from the lobby.
  const console = page.getByRole('complementary', { name: 'Debug console' })
  await console.getByRole('combobox', { name: 'Difficulty', exact: true }).selectOption('9')
  await console.getByRole('combobox', { name: 'Directive', exact: true }).selectOption('noBoosters')
  await console.getByRole('combobox', { name: 'Bot divers', exact: true }).selectOption('2')
  await console.getByRole('button', { name: 'Pact hand' }).click()
  await expect(page.locator('.condition').first()).toBeVisible()
  await expect(page.getByText('BOT 2').first()).toBeVisible()

  await console.getByRole('combobox', { name: 'Loot tier', exact: true }).selectOption('S')
  await console.getByRole('combobox', { name: 'Loot options', exact: true }).selectOption('4')
  await console.getByRole('button', { name: 'Loot draft' }).click()
  await expect(page.locator('.loot-card')).toHaveCount(4)

  // Squadmates can't join mid-draft, so go back to the field first.
  await console.getByRole('button', { name: 'In the field' }).click()
  const guest = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage()
  await guest.addInitScript(() => {
    localStorage.setItem('griffdive:name', 'Guest')
  })
  await guest.goto(`/dive/${code}?debug`)
  await guest.getByRole('button', { name: 'Join the dive' }).click()
  await expect(guest.getByText('Debug run')).toBeVisible()
  await expect(guest.getByRole('complementary', { name: 'Debug console' })).toBeHidden()

  await console.getByRole('button', { name: 'Close debug console' }).click()
  await page.getByRole('button', { name: 'Open debug console' }).click()
  await expect(console).toBeVisible()
})

test('a solo crusade opens the console from the session menu', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)
  await expect(page.getByRole('button', { name: 'Open debug console' })).toBeHidden()

  await page.getByRole('button', { name: /menu/i }).first().click()
  await page.getByRole('button', { name: 'Debug console' }).click()
  const console = page.getByRole('complementary', { name: 'Debug console' })
  await console.getByRole('button', { name: 'Crusade won' }).click()
  await expect.poll(() => page.evaluate(() => window.griffdiveDebug?.state()?.achieved)).toBe(true)
  // The way back out of a screen with no menu.
  await console.getByRole('button', { name: 'Mission failed' }).click()
  await expect.poll(() => page.evaluate(() => window.griffdiveDebug?.state()?.phase)).toBe('forfeit')
})
