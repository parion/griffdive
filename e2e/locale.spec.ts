import { expect, test } from '@playwright/test'

test('Simplified Chinese is opt-in, persists locally and supports catalog search', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.solo-drop')).toHaveText('Solo drop')
  await page.getByRole('button', { name: '简中' }).click()
  await expect(page.locator('.solo-drop')).toHaveText('单人空降')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')

  await page.goto('/codex')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await page.locator('input:visible').first().fill('解放者')
  await expect(page.getByText('解放者', { exact: true }).first()).toBeVisible()

  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.goto('/')
  await expect(page.locator('.solo-drop')).toHaveText('Solo drop')
})
