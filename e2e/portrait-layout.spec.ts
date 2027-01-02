import { expect, test, type Page, type Locator } from '@playwright/test'
import { settleDebrief } from './helpers'

// A monitor stood on end once got the landscape terminal: every beat floated as
// a small block with half the screen empty, and an open Kit squeezed the wheel.
const MONITORS = [
  { width: 1440, height: 2560 },
  { width: 1080, height: 1920 },
  // 1080p at 125% display scaling: narrower than the phone breakpoint.
  { width: 864, height: 1450 },
]

// Polled: a beat slides in over 12px, and only the settled layout counts.
async function expectStageFits(page: Page): Promise<void> {
  await expect.poll(() => page.locator('#main-content').evaluate(el => Math.max(
    el.scrollWidth - el.clientWidth,
    el.scrollHeight - el.clientHeight,
    document.documentElement.scrollHeight - window.innerHeight,
  ))).toBeLessThanOrEqual(0)
}

// The debrief rises into place, so a box read at once can be a few pixels (or a
// whole layout) off. Read it until two looks agree.
async function restingBox(target: Locator) {
  let box = (await target.boundingBox())!
  await expect.poll(async () => {
    const previous = box
    box = (await target.boundingBox())!
    return box.y - previous.y
  }, { intervals: [250] }).toBe(0)
  return box
}

for (const viewport of MONITORS) {
  test(`portrait ${viewport.width}×${viewport.height}: the dive stacks and fills the height`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' })
    await context.addInitScript(() => {
      localStorage.setItem('griffdive:dive-intro:v1', '1')
      localStorage.setItem('griffdive:warbond-intro:v1', '1')
    })
    const page = await context.newPage()
    await page.goto('/')
    await page.getByRole('button', { name: 'Solo drop' }).click()
    const spin = page.getByRole('button', { name: 'Spin', exact: true })
    await expect(spin).toBeVisible()

    // The wheel sits over the call, and the tools run along the bottom.
    const wheel = (await page.locator('.wheel-wrap').boundingBox())!
    const call = (await page.locator('.decision-side').boundingBox())!
    expect(call.y).toBeGreaterThanOrEqual(wheel.y + wheel.height)
    const side = page.getByRole('complementary', { name: 'Dive tools' })
    expect((await side.boundingBox())!.width).toBe(viewport.width)
    await expectStageFits(page)

    // An open Kit takes height, never width, and the wheel stays usable.
    const kit = side.getByRole('button', { name: 'Kit', exact: true })
    await kit.click()
    const panel = side.getByRole('region', { name: 'Kit' })
    await expect(panel).toBeVisible()
    const stage = (await page.locator('#main-content').boundingBox())!
    expect(stage.width).toBe(viewport.width)
    expect((await side.boundingBox())!.y).toBeGreaterThanOrEqual(stage.y + stage.height - 1)
    expect((await page.locator('.wheel-wrap').boundingBox())!.width).toBeGreaterThan(260)
    await expect(page.getByRole('button', { name: 'Spin the wheel' })).toBeInViewport({ ratio: 1 })
    await kit.click()
    await expect(panel).toHaveCount(0)

    await spin.press('Enter')
    await expect(page.getByRole('button', { name: 'Deal the pacts' })).toBeInViewport({ ratio: 1 })
    await page.locator('.directive-card').getByRole('button', { name: 'Skip' }).click()
    await page.locator('.strain-card').getByRole('button', { name: 'Skip' }).click()
    await expectStageFits(page)
    await page.getByRole('button', { name: 'Deal the pacts' }).click()
    await expect(page.getByRole('button', { name: 'Dive with no pacts' })).toBeInViewport({ ratio: 1 })
    await expectStageFits(page)
    await page.getByRole('button', { name: 'Dive with no pacts' }).click()

    // The field opens the Kit under the mission.
    await expect(kit).toHaveAttribute('aria-expanded', 'true')
    await page.getByRole('button', { name: 'Extracted' }).click()
    await expect(page.getByRole('heading', { name: 'Debrief' })).toBeVisible()
    await expectStageFits(page)

    // The stage is scaled up here, so a press on a tube must still land where it was aimed.
    const slider = page.locator('.debrief').getByRole('slider').first()
    const track = await restingBox(page.locator('.debrief .slide').first())
    await page.mouse.click(track.x + track.width / 2, track.y + track.height / 2)
    const [now, max] = await slider.evaluate(el => [Number(el.getAttribute('aria-valuenow')), Number(el.getAttribute('aria-valuemax'))])
    expect(Math.abs(now! / max! - 0.5)).toBeLessThan(0.15)

    const roll = page.getByRole('button', { name: /^Roll \d items?$/ })
    const rollBox = await restingBox(roll.or(page.getByRole('button', { name: 'Name the honors winner' })).first())
    await settleDebrief(page)
    await expect(page.getByRole('heading', { name: 'Bank one' })).toBeVisible()
    await expectStageFits(page)
    // The forward button holds its place from Debrief to Bank one.
    await expect.poll(async () => {
      const pick = (await page.getByRole('button', { name: 'Pick one' }).boundingBox())!
      return Math.abs(pick.y - rollBox.y)
    }).toBeLessThanOrEqual(2)
    await context.close()
  })
}

test('portrait: the host tutorial shows every step without tabs', async ({ browser }) => {
  const context = await browser.newContext({ viewport: MONITORS[0], reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await expect(page.getByRole('heading', { name: 'You hold the wheel.' })).toBeVisible()
  await expect(page.getByRole('tablist', { name: 'Mission steps' })).toHaveCount(0)
  await expect(page.locator('.jb-all .pv')).toHaveCount(5)
  await context.close()
})

test('the Armory page fills its column', async ({ page }) => {
  await page.goto('/codex')
  const list = (await page.locator('.codex-browser').boundingBox())!
  expect(list.width).toBeGreaterThan(1000)
})
