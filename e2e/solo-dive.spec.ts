import { expect, test } from '@playwright/test'
import { bankFirst, dismissWarbondIntro, fileCallsign, lockMisfortune, settleDebrief, swearFirst } from './helpers'

test('call: the CTA, odds line and front pin hold one layout across the draw', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)

  const call = page.locator('.call')
  // Pre-spin already shows the settled layout: placeholder directive, odds
  // line and the primary spin control.
  await expect(call.locator('.directive-card.empty-call')).toBeVisible()
  await expect(call.locator('.roll-strip')).toBeVisible()
  await expect(call.locator('.roll-note')).toContainText('Base odds')
  const spin = page.getByRole('button', { name: 'Spin the wheel' })
  await expect(spin).toBeVisible()
  await spin.click()

  // The same column order survives the draw, with the primary action now the
  // deal gate. A shrinking tier reads settled odds, never a red negative.
  const card = call.locator('.directive-card')
  await expect(card.getByRole('button', { name: 'Take it' })).toBeVisible()
  await expect(call.locator('.decision-side .roll-strip')).toBeVisible()
  const labels = await call.locator('.zone-label .letter').allInnerTexts()
  expect(labels.filter(Boolean).some(label => label.includes('-'))).toBe(false)
  // The front line moved out from under the wheel and now follows the card.
  await expect(call.locator('.decision-side .front-pin')).toBeVisible()

  // The call is a toggle, not a one-shot: flip it and flip it back.
  await lockMisfortune(page)
  const verdict = card.locator('.dc-verdict')
  await expect(verdict).toBeVisible()
  const taken = await verdict.evaluate(el => el.classList.contains('taken'))
  await verdict.getByRole('button', { name: taken ? 'Skipped' : 'Taken' }).click()
  await expect(verdict).toHaveClass(taken ? /skipped/ : /taken/)
  await verdict.getByRole('button', { name: taken ? 'Taken' : 'Skipped' }).click()
  await expect(verdict).toHaveClass(taken ? /taken/ : /skipped/)
})

test('solo dive flow: spin → pacts → report → rewards → advance', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')

  await expect(page).toHaveURL(/\/dive\/[0-9a-f-]{36}/)
  await dismissWarbondIntro(page)
  await expect(page.getByText('Medium', { exact: true })).toBeVisible()
  await expect(page.locator('.diff-emblem')).toBeVisible()

  await page.getByRole('button', { name: 'Spin', exact: true }).click()
  // The directive lands as one lit card over the odds line.
  await expect(page.locator('.directive-card .dc-actions')).toBeVisible()
  await expect(page.locator('.roll-strip')).toBeVisible()

  // The team takes the drawn directive — chosen risk raises everyone's Valor.
  await lockMisfortune(page)
  await expect(page.locator('.directive-card .dc-verdict')).toBeVisible()

  // The operation's first mission also draws a strain: an optional, op-long
  // team risk. Declining keeps the dive at the misfortune's risk alone.
  await expect(page.locator('.strain-card')).toBeVisible()
  await page.locator('.strain-card').getByRole('button', { name: 'Skip' }).click()
  // The host deals the hand before the dedicated pacts screen (no wheel).
  await page.getByRole('button', { name: 'Deal the pacts' }).click()
  await expect(page.getByRole('heading', { name: 'Swear your pacts' })).toBeVisible()

  // The pact hand is self-service, and the odds strip previews each pick
  // before it is sworn.
  const strip = page.locator('.roll-strip')
  const before = await strip.getAttribute('aria-label')
  await swearFirst(page)
  await expect(page.getByText(/^With /)).toBeVisible()
  expect(await strip.getAttribute('aria-label')).not.toBe(before)
  await page.getByRole('button', { name: /^Swear 1 pact/ }).click()

  await expect(page.getByRole('heading', { name: 'Hold the line' })).toBeVisible()
  // The tool sidebar opens the Kit beside the stage for the field, non-modal;
  // its tab folds it away and back.
  const side = page.getByRole('complementary', { name: 'Dive tools' })
  const kitRegion = side.getByRole('region', { name: 'Kit' })
  const kitTab = side.getByRole('button', { name: 'Kit', exact: true })
  if (!(await kitRegion.isVisible().catch(() => false))) {
    await kitTab.click()
  }
  await expect(kitRegion).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Kit' })).toBeHidden()
  await kitTab.click()
  await expect(kitRegion).toBeHidden()
  await kitTab.click()
  await expect(kitRegion).toBeVisible()
  // Brasch's Bargains stays openable in the field, read-only: the reason
  // banner shows and every card is disabled with its reason.
  const bargainsTab = page.getByRole('button', { name: /Brasch's Bargains.*Closed during the mission/ })
  await expect(bargainsTab).toBeEnabled()
  await bargainsTab.click()
  const fieldShop = page.getByRole('dialog', { name: 'Brasch\'s Bargains' })
  await expect(fieldShop.getByRole('status')).toContainText('Closed during the mission')
  await expect(fieldShop.locator('.shelf .slot')).toHaveCount(3)
  const fieldBuy = fieldShop.locator('.shelf .slot .card-hit').first()
  await expect(fieldBuy).toBeDisabled()
  await expect(fieldBuy).toHaveAttribute('title', 'Closed during the mission')
  await expect(fieldBuy).toHaveAttribute('aria-label', /Closed during the mission/)
  await page.getByRole('button', { name: 'Close Brasch\'s Bargains' }).click()
  await expect(fieldShop).toBeHidden()

  await page.getByRole('button', { name: 'Extracted' }).click()
  // The debrief opens on the difficulty's best result: 3 stars at Medium.
  await expect(page.getByRole('heading', { name: 'Debrief' })).toBeVisible()
  await expect(page.getByRole('radio', { name: '3 stars' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('button', { name: 'Roll 3 items' })).toBeVisible()
  await page.getByRole('radio', { name: '2 stars' }).click()
  await expect(page.getByRole('button', { name: 'Roll 2 items' })).toBeEnabled()
  await expect(page.getByRole('region', { name: 'Squad Honors' })).toContainText('Squad Honors need 3 stars')
  await page.getByRole('radio', { name: '3 stars' }).click()

  // Samples slide or type. Medium spawns 18 commons, which fills the tube; the
  // Sample Scanner can double pickups, so a typed count tops out at 36.
  const common = page.getByLabel('Common samples', { exact: true })
  await common.fill('90')
  await common.press('Enter')
  await expect(common).toHaveValue('36')
  // Past the full tube the slider leaves the real count alone, then steps down from it.
  const slider = page.getByRole('slider', { name: 'Common samples slider' })
  await expect(slider).toHaveAttribute('aria-valuetext', '36')
  await expect(slider).toHaveAttribute('aria-valuemax', '18')
  await slider.click()
  await slider.press('ArrowUp')
  await expect(common).toHaveValue('36')
  await slider.press('ArrowDown')
  await expect(common).toHaveValue('35')
  await common.fill('11')
  await slider.press('ArrowUp')
  await expect(common).toHaveValue('12')
  // Dragged to the top it holds what the map spawns, and to the bottom nothing.
  const tube = (await page.locator('.debrief .tube').first().boundingBox())!
  await page.mouse.move(tube.x + tube.width / 2, tube.y + tube.height / 2)
  await page.mouse.down()
  await page.mouse.move(tube.x + tube.width / 2, tube.y - 10, { steps: 4 })
  await expect(common).toHaveValue('18')
  await page.mouse.move(tube.x + tube.width / 2, tube.y + tube.height + 10, { steps: 4 })
  await page.mouse.up()
  await expect(common).toHaveValue('0')
  await common.fill('12')
  // Medium has no rares: the slot says so instead of offering a slider.
  await expect(page.getByRole('img', { name: 'Rare samples: none on this difficulty' })).toBeVisible()
  const time = page.getByLabel('Time remaining, percent', { exact: true })
  await time.fill('59')
  await page.getByRole('slider', { name: 'Time remaining, percent slider' }).press('ArrowUp')
  await expect(time).toHaveValue('60')
  await expect(page.getByRole('region', { name: 'Rule check' })).toContainText(/No rules to check|counts as kept/)
  await expect(page.locator('.debrief').getByRole('img', { name: 'plus 9 credits' })).toBeVisible()
  await settleDebrief(page)

  await expect(page.getByRole('heading', { name: 'Bank one' })).toBeVisible()
  // Every option carries its own d100 roll on the same odds line.
  await expect(page.locator('.loot-card')).toHaveCount(3)
  await expect(page.locator('.roll-pins .pin')).toHaveCount(3)
  // Armor passives are Brasch exclusives now: the draft never deals one.
  await expect(page.locator('.loot')).not.toContainText('Armor Passive')
  // The deal paid the haul the debrief ended on. The rail stays clickable even
  // before the first operation closes buying.
  const earlyTab = side.getByRole('button', { name: /Brasch's Bargains, 9 credits — Opens after your first operation/ })
  await expect(earlyTab).toBeEnabled()
  await bankFirst(page)
  // The same screen settles around the pick and leads straight on.
  await expect(page.getByRole('heading', { name: 'Banked' })).toBeVisible()
  await expect(page.locator('.loot-card.banked')).toHaveCount(1)
  // The loot screen's Brasch sign opens the read-only counter, and closing it
  // leaves the next-mission path intact.
  await page.locator('.loot').getByRole('button', { name: /Brasch's Bargains.*Opens after your first operation/ }).click()
  const earlyShop = page.getByRole('dialog', { name: 'Brasch\'s Bargains' })
  await expect(earlyShop.getByRole('status')).toContainText('Opens after your first operation')
  await expect(earlyShop.locator('.shelf .slot')).toHaveCount(3)
  const earlyBuy = earlyShop.locator('.shelf .slot .card-hit').first()
  await expect(earlyBuy).toBeDisabled()
  await expect(earlyBuy).toHaveAttribute('title', 'Opens after your first operation')
  await expect(earlyShop.locator('.pack-card').getByRole('button', { name: /Open Armor Pack 1/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Close Brasch\'s Bargains' }).click()
  await expect(earlyShop).toBeHidden()
  await page.getByRole('button', { name: 'Next mission' }).click()
  // Medium runs 2-mission operations. The tracker advances to the second
  // segment; the overall mission count lives in its accessible label.
  await expect(page.getByRole('img', { name: /Operation mission 2 of 2/i })).toBeVisible()

  // The front persists, but mission 2 begins at the spin: a fresh misfortune
  // awaits the squad's decision.
  await page.getByRole('button', { name: 'Spin', exact: true }).click()
  await expect(page.locator('.directive-card .dc-actions')).toBeVisible()
  await page.locator('.directive-card').getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Deal the pacts' }).click()
  await expect(page.locator('.pact-screen .directive-strip')).toContainText('Directive skipped')
  await expect(page.locator('.pact-screen .directive-strip')).toContainText('No squad directive this mission.')
  await swearFirst(page)
  await page.getByRole('button', { name: /^Swear 1 pact/ }).click()
  await expect(page.locator('.field .directive-card .status')).toHaveText('Skipped')
  await expect(page.locator('.field .directive-card')).toContainText('Directive skipped')
  await expect(page.locator('.field .directive-card')).toContainText('No squad directive this mission.')
  await page.getByRole('button', { name: 'Extracted' }).click()

  // Honors aren't due on mission 2 (the solo cadence is every third mission).
  await expect(page.getByRole('region', { name: 'Squad Honors' })).toContainText('Squad Honors in 2 missions')
  await settleDebrief(page)

  // The honors token paid at mission 1's deal buys a reroll of the whole draft.
  await expect(page.locator('.roll-pins .pin')).toHaveCount(3)
  await page.getByRole('button', { name: 'Reroll (1)' }).click()
  await expect(page.getByRole('button', { name: /^Reroll/ })).toHaveCount(0)
  await bankFirst(page)

  // A cleared operation is the one moment with its own screen.
  await expect(page.getByRole('heading', { name: 'Difficulty 4' })).toBeVisible()
  // The operation is complete, so the counter opens: one slot each for primary,
  // secondary and throwable at Medium, plus the Armor Pack card. The page's own
  // sign leads there, as the rail does.
  await page.locator('.climb').getByRole('button', { name: /^Brasch's Bargains \d+ credits$/ }).click()
  const bargains = page.getByRole('dialog', { name: 'Brasch\'s Bargains' })
  await expect(bargains.locator('.shelf .slot')).toHaveCount(3)
  await expect(bargains.locator('.pack-card')).toBeVisible()
  await expect(bargains.locator('.pack-card').getByRole('button', { name: /Open Armor Pack 1/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Close Brasch\'s Bargains' }).click()
  await expect(bargains).toBeHidden()
  await page.getByRole('button', { name: 'Start the operation' }).click()
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeVisible()
})

test('a live Major Order chosen at setup pins the front for the run', async ({ page }) => {
  // Deterministic live order: the real war may have none running.
  await page.route('**/api/war/major-order', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      status: 'active',
      order: {
        fronts: ['automatons'],
        live: true,
        title: 'Liberate the designated planets.',
        planets: [
          { index: 198, name: 'Marfark', front: 'automatons', liberation: 89.7, available: true },
          { index: 7, name: 'Zea Rugosia', front: 'illuminate', liberation: 0, available: false },
        ],
        expiresAt: new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString(),
      },
    }),
  }))

  await page.goto('/')

  // The front plan is part of the crusade setup, not the call screen.
  await page.getByRole('button', { name: /^Solo setup/ }).click()
  const setup = page.getByRole('dialog', { name: 'Solo setup' })
  // A live order is the default plan, featured with its fronts.
  const orderPlan = setup.getByRole('radio', { name: /Major Order/ })
  await expect(orderPlan).toHaveAttribute('aria-checked', 'true')
  await expect(orderPlan).toContainText('Automatons')
  // The gated planet does not pin its front until it opens.
  await expect(orderPlan).not.toContainText('Illuminate')
  await setup.getByRole('button', { name: /^Close/ }).first().click()
  // Let it close before the dive's intro check.
  await expect(setup).toBeHidden()
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)

  await expect(page.locator('.front-pin')).toContainText('Major Order')
  await expect(page.locator('.front-pin')).toContainText('Automatons')

  await page.getByRole('button', { name: 'Spin', exact: true }).click()
  await expect(page.locator('.front-pin')).toContainText('Automatons')
  // The front is a faction; the order is fought on a planet. The pin names it.
  await expect(page.locator('.front-pin')).toContainText('Marfark')
})

test('the Bridge campaign CTA seeds a dive with the live order already pinned', async ({ page }) => {
  await page.route('**/api/war/major-order', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      status: 'active',
      order: {
        fronts: ['automatons'],
        live: true,
        title: 'Liberate the designated planets.',
        planets: [{ index: 198, name: 'Marfark', front: 'automatons', liberation: 89.7 }],
        expiresAt: new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString(),
      },
    }),
  }))

  await page.goto('/')
  await expect(page.locator('.mo-band.mo-in')).toBeVisible()
  // The band's CTA starts the campaign with the order already committed.
  await page.locator('.mo-start').click()
  await fileCallsign(page, 'Griffon')

  await expect(page).toHaveURL(/\/dive\/[0-9a-f-]{36}/)
  await dismissWarbondIntro(page)
  // Pre-seeded: the front is pinned before the first spin, no second pick.
  await expect(page.locator('.front-pin')).toContainText('Automatons')

  await page.getByRole('button', { name: 'Spin', exact: true }).click()
  await expect(page.locator('.front-pin')).toContainText('Automatons')
  await expect(page.locator('.front-pin')).toContainText('Marfark')
})

test('a faction locked at setup pins the front without a Major Order tag', async ({ page }) => {
  // Force the no-order state so the manual prompt is deterministic.
  await page.route('**/api/war/major-order', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ status: 'none', order: null }),
  }))

  await page.goto('/')

  await page.getByRole('button', { name: /^Solo setup/ }).click()
  const setup = page.getByRole('dialog', { name: 'Solo setup' })
  // With no order running, the Major Order plan can't be chosen.
  await expect(setup.getByText('No active Major Order')).toBeVisible()
  await expect(setup.getByRole('radio', { name: /Major Order/ })).toBeDisabled()
  await setup.getByRole('radio', { name: /Pick one enemy/ }).click()
  await setup.getByRole('group', { name: 'Enemy' })
    .getByRole('button', { name: 'Automatons', exact: true }).click()
  await setup.getByRole('button', { name: /^Close/ }).first().click()
  // Let it close before the dive's intro check.
  await expect(setup).toBeHidden()
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)

  await expect(page.locator('.front-pin')).toContainText('Front')
  await expect(page.locator('.front-pin')).not.toContainText('Major Order')
  await expect(page.locator('.front-pin')).toContainText('Automatons')

  await page.getByRole('button', { name: 'Spin', exact: true }).click()
  await expect(page.locator('.front-pin')).toContainText('Automatons')
})

test('Set warbonds opens only the warbond slide-over', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Set warbonds' }).click()
  const drawer = page.getByRole('dialog', { name: 'Warbonds' })
  await expect(drawer).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(drawer.getByRole('radio')).toHaveCount(0)
})

test('Paste fills the join code from an invite link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await page.evaluate(() => navigator.clipboard.writeText('https://griffdive.com/dive/ABC234'))
  await page.getByRole('button', { name: 'Paste invite code' }).click()
  await expect(page.getByLabel('Room code')).toHaveValue('ABC234')
  await expect(page.getByRole('button', { name: 'Join', exact: true })).toBeEnabled()
})

test('the Solo setup line reads back what Solo drop will launch', async ({ page }) => {
  await page.route('**/api/war/major-order', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ status: 'none', order: null }),
  }))
  await page.goto('/')
  const line = page.getByRole('button', { name: /^Solo setup/ })
  await expect(line).toContainText('Medium · Random front')
  await line.click()
  const setup = page.getByRole('dialog', { name: 'Solo setup' })
  await setup.getByRole('radio', { name: /^Suicide Mission/ }).click()
  await setup.getByRole('radio', { name: /Pick one enemy/ }).click()
  await setup.getByRole('group', { name: 'Enemy' })
    .getByRole('button', { name: 'Automatons', exact: true }).click()
  await setup.getByRole('button', { name: /^Close/ }).first().click()
  await expect(line).toContainText('Suicide Mission · SEAF Support · Automatons')
})

test('a failed mission labels the operation failed and removes an earned item', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)

  await page.getByRole('button', { name: 'Spin', exact: true }).click()
  await lockMisfortune(page)
  await page.locator('.strain-card').getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Deal the pacts' }).click()
  await swearFirst(page)
  await page.getByRole('button', { name: /^Swear 1 pact/ }).click()

  // Failure only takes earned gear, so clear mission 1 and bank a reward first.
  await page.getByRole('button', { name: 'Extracted' }).click()
  await settleDebrief(page)
  await bankFirst(page)
  await page.getByRole('button', { name: /Next mission/ }).click()

  await page.getByRole('button', { name: 'Spin', exact: true }).click()
  await page.locator('.directive-card').getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Deal the pacts' }).click()
  await page.getByRole('button', { name: 'Dive with no pacts' }).click()
  await page.getByRole('button', { name: 'Mission failed' }).click({ delay: 900 })

  await expect(page.getByRole('heading', { name: 'Mission failed' })).toBeVisible()
  await expect(page.locator('.beats .current')).toContainText('Forfeit')
  await expect(page.locator('.ff-kicker')).toContainText('Forfeit')
  await expect(page.locator('.sur-tile').first()).toContainText('At stake')
  await expect(page.locator('.sur-tile').first()).not.toContainText('Select')

  // The counter opens read-only while losses are being settled.
  const forfeitTab = page.getByRole('button', { name: /Brasch's Bargains.*Closed while the squad settles its losses/ })
  await expect(forfeitTab).toBeEnabled()
  await forfeitTab.click()
  const forfeitShop = page.getByRole('dialog', { name: 'Brasch\'s Bargains' })
  await expect(forfeitShop.getByRole('status')).toContainText('Closed while the squad settles its losses')
  await expect(forfeitShop.locator('.shelf .slot').first()).toBeVisible()
  const forfeitBuy = forfeitShop.locator('.shelf .slot .card-hit').first()
  await expect(forfeitBuy).toBeDisabled()
  await expect(forfeitBuy).toHaveAttribute('title', 'Closed while the squad settles its losses')
  await page.getByRole('button', { name: 'Close Brasch\'s Bargains' }).click()
  await expect(forfeitShop).toBeHidden()

  // Pick one item from the dealt offer, then remove it — once every diver
  // has chosen the forfeit restarts the operation at mission 1.
  await page.locator('.sur-tile:not([disabled])').first().click()
  await expect(page.locator('.sur-tile.on')).toContainText('Marked for removal')
  await expect(page.getByRole('button', { name: /^Remove / })).toBeVisible()
  await page.getByRole('button', { name: /^Remove / }).click()
  await expect(page.getByRole('img', { name: /Operation mission 1 of 2/i })).toBeVisible()
})

test('a spinning wheel never changes the stage\'s scroll extent', async ({ page }) => {
  // The rotating rotor's corners once grew the scroll box every frame, so the
  // scrollbars flickered for the whole spin. Run with motion so it really turns.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Solo drop' }).click()
  await fileCallsign(page, 'Griffon')
  await dismissWarbondIntro(page)

  const extent = () => page.locator('main.stage').evaluate(el => `${el.scrollWidth}x${el.scrollHeight}`)
  await page.getByRole('button', { name: 'Spin', exact: true }).click({ force: true })
  // The pinned action row swaps from Spin to Deal + rerolls; let that beat
  // settle before measuring the rotating wheel's scroll box.
  await expect(page.getByRole('button', { name: 'Deal the pacts' })).toBeVisible()
  const before = await extent()
  const seen = new Set<string>()
  for (let i = 0; i < 15; i++) {
    seen.add(await extent())
    await page.waitForTimeout(100)
  }
  expect([...seen]).toEqual([before])
})
