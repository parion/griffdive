import { expect, test, type Browser, type Page } from '@playwright/test'
import { bankFirst } from './helpers'

interface Seat {
  width: number
  height: number
}

async function open(browser: Browser, viewport: Seat, motion: 'reduce' | 'no-preference'): Promise<Page> {
  const context = await browser.newContext({ viewport, reducedMotion: motion })
  await context.addInitScript(() => {
    localStorage.setItem('griffdive:dive-intro:v1', '1')
    localStorage.setItem('griffdive:warbond-intro:v1', '1')
  })
  return context.newPage()
}

// The host's room, taken to the field with nothing sworn.
async function squadOnMission(browser: Browser, seats: Seat[], motion: 'reduce' | 'no-preference'): Promise<Page[]> {
  const pages = await Promise.all(seats.map(seat => open(browser, seat, motion)))
  const host = pages[0]!
  await host.goto('/')
  await host.getByRole('button', { name: 'Host an online dive' }).click()
  await expect(host).toHaveURL(/\/dive\/[A-Z0-9]{6}/)
  await host.getByRole('button', { name: 'Launch crusade' }).press('Enter')
  const spin = host.getByRole('button', { name: 'Spin', exact: true })
  await expect(spin).toBeVisible()
  for (const [index, page] of pages.slice(1).entries()) {
    await page.goto(host.url())
    await page.getByLabel('Your name').fill(['Vale', 'Hux', 'Ortega'][index]!)
    await page.getByRole('button', { name: 'Join the dive' }).click()
    await expect(page.getByRole('button', { name: 'Join the dive' })).toBeHidden()
  }
  await spin.press('Enter')
  await host.locator('.directive-card').getByRole('button', { name: 'Skip' }).click()
  await host.locator('.strain-card').getByRole('button', { name: 'Skip' }).click()
  await host.getByRole('button', { name: 'Deal the pacts' }).click()
  for (const page of pages) {
    await page.getByRole('button', { name: 'Dive with no pacts' }).click()
  }
  await expect(host.getByRole('button', { name: 'Extracted' })).toBeVisible()
  return pages
}

test('a squad of four never has to scroll to the forward button', async ({ browser }) => {
  const pages = await squadOnMission(browser, [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
  ], 'reduce')
  const host = pages[0]!
  const extracted = host.getByRole('button', { name: 'Extracted' })
  await expect(extracted).toBeInViewport({ ratio: 1 })
  expect((await extracted.boundingBox())!.width).toBeGreaterThan(200)
  await extracted.click()

  // The Steam bar takes its height out of the stage, not out of the button.
  await host.getByRole('button', { name: 'Steam lobby settings' }).click()
  await expect(host.getByRole('button', { name: 'Name the honors winner' })).toBeInViewport({ ratio: 1 })
  await host.getByRole('group', { name: 'Honors winners' }).getByRole('button').nth(1).click()
  const roll = host.getByRole('button', { name: /^Roll \d items?$/ })
  await expect(roll).toBeInViewport({ ratio: 1 })
  await roll.click()

  for (const page of pages) {
    // Yours first, theirs beneath.
    const theirs = page.getByRole('region', { name: 'Squad loot' })
    await expect(theirs.getByRole('group')).toHaveCount(3)
    // One reading of both boxes, so a late layout shift can't fake or hide an overlap.
    await expect.poll(() => theirs.evaluate((strip) => {
      const cards = [...document.querySelectorAll('.loot-card')].map(card => card.getBoundingClientRect().bottom)
      return strip.getBoundingClientRect().top - Math.max(...cards)
    })).toBeGreaterThan(0)
    await bankFirst(page)
    // The pick stands alone; what was passed over is gone.
    await expect(page.locator('.loot-card')).toHaveCount(1)
    await expect(page.getByText('Opens after your first operation')).toBeVisible()
  }
  await expect(host.getByRole('button', { name: 'Next mission' })).toBeInViewport({ ratio: 1 })
  for (const page of pages.slice(1)) {
    await expect(page.getByText(/^Waiting for /)).toBeInViewport({ ratio: 1 })
  }
  await Promise.all(pages.map(page => page.context().close()))
})

// Samples the band every frame until the reel lands.
async function watchReel(page: Page): Promise<string[]> {
  return page.evaluate(() => new Promise<string[]>((resolve) => {
    const seen: string[] = []
    const sample = (): void => {
      const reel = document.querySelector('.reel')
      const band = reel?.querySelector('.band')?.getBoundingClientRect()
      if (reel && band) {
        const middle = band.top + band.height / 2
        const row = [...reel.querySelectorAll('.row')].find((entry) => {
          const box = entry.getBoundingClientRect()
          return box.top <= middle && box.bottom > middle
        })
        const label = row?.textContent?.trim() ?? ''
        if (label && seen.at(-1) !== label) {
          seen.push(label)
        }
      }
      if (reel?.classList.contains('landed')) {
        resolve(seen)
        return
      }
      requestAnimationFrame(sample)
    }
    sample()
  }))
}

test('Squad Honors visibly spins from its title onto one stat, for host and squadmate', async ({ browser }) => {
  const [host, mate] = await squadOnMission(browser, [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
  ], 'no-preference') as [Page, Page]
  const watching = [watchReel(host), watchReel(mate)]
  await host.getByRole('button', { name: 'Extracted' }).click()
  const [seenByHost, seenByMate] = await Promise.all(watching) as [string[], string[]]
  for (const seen of [seenByHost, seenByMate]) {
    expect(seen[0]).toBe('Squad Honors')
    expect(seen.length).toBeGreaterThan(8)
  }
  expect(seenByMate.at(-1)).toBe(seenByHost.at(-1))
  await Promise.all([host, mate].map(page => page.context().close()))
})
