import { expect, test, type Page } from '@playwright/test'
import { ALL_ITEMS } from '../shared/data/catalog'
import { createDiveState, reduce } from '../shared/engine/reducer'
import { startingItemIds } from '../shared/engine/progression'
import { joinDiver } from '../shared/engine/room'
import { createSaveDoc } from '../shared/engine/saves'
import type { DiveState } from '../shared/engine/types'
import { expectJoinerLanded } from './helpers'

interface SeedCache {
  id: string
  name: string
  items: string[]
}

// A crusade one operation up (difficulty 4 on the medium start) whose other
// divers earned gear — forked into a new session by its host, so they wait as
// fallen divers' kits. One room serves the whole flow: room creation is
// rate-limited per address and the suite shares one.
function climbedSave(
  caches: SeedCache[] = [
    { id: 'fallen-seat', name: 'Fallen', items: ['orbitallaser'] },
    { id: 'other-seat', name: 'Other', items: ['uavrecon'] },
  ],
  difficulty = 4,
): unknown {
  let state: DiveState = createDiveState({ variant: 'medium' }, 'host-seat', 'Host')
  for (const cache of caches) {
    state = joinDiver(state, cache.id, cache.name)!
  }
  state = reduce(state, { type: 'SPIN_WHEEL', seed: 42 })
  const personalInventories = { ...state.personalInventories }
  for (const cache of caches) {
    personalInventories[cache.id] = [...(personalInventories[cache.id] ?? []), ...cache.items]
  }
  state = {
    ...state,
    difficulty,
    phase: 'spin',
    wheel: null,
    personalInventories,
  }
  return { ...createSaveDoc(state, 'Climbed', new Date().toISOString()), roomCode: 'SOURCE', ownerId: 'host-seat' }
}

async function joinAs(page: Page, code: string, name: string): Promise<void> {
  await page.goto(`/dive/${code}`)
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: 'Join the dive' }).click()
  await expectJoinerLanded(page)
}

test('joiners settle their Field Promotion before they dive; a forked-out diver reclaims their kit', async ({ browser }) => {
  const returning = await browser.newContext()
  // This browser still remembers the seat it held in the source room.
  await returning.addInitScript(() => {
    localStorage.setItem('griffdive:seat:SOURCE', 'fallen-seat')
  })
  const claimer = await browser.newContext()
  const picker = await browser.newContext()
  const pageR = await returning.newPage()
  const pageC = await claimer.newPage()
  const pageP = await picker.newPage()

  const response = await pageR.request.post('/api/rooms', { data: { save: climbedSave(), name: 'Host' } })
  expect(response.ok()).toBe(true)
  const { code } = await response.json() as { code: string }

  // The returning diver is recognized: their own kit, no promotion to settle.
  await joinAs(pageR, code, 'Fallen')
  await expect(pageR.locator('.dock .seat.self')).toContainText('FALLEN')
  await expect(pageR.getByRole('dialog', { name: 'Field Promotion' })).toHaveCount(0)

  // A new joiner is held at the gate and claims the one kit left.
  await joinAs(pageC, code, 'Claimer')
  const gate = pageC.getByRole('dialog', { name: 'Field Promotion' })
  await expect(gate).toBeVisible()
  await expect(gate.getByRole('heading', { name: /Fallen divers' kits/ })).toBeVisible()
  await expect(gate.getByRole('button', { name: /^Claim .+'s kit/ })).toHaveCount(1)
  await expect(gate.getByText('OTHER', { exact: true })).toBeVisible()
  await expect(gate.getByRole('button', { name: /^Promotion picks/ })).toBeVisible()
  const otherKit = gate.locator('.kit').first()
  await expect(otherKit.locator('.kit-armor.is-empty')).toHaveAttribute('aria-label', 'No armor passive')
  await expect(otherKit.locator('.kit-booster')).not.toHaveClass(/is-empty/)
  await gate.getByRole('button', { name: /^Claim Other's kit: UAV Recon/ }).click()
  await expect(gate).toBeHidden()
  await expect(pageC.locator('.call')).toBeVisible()

  // No kits remain, so the next joiner takes their one promotion pick.
  await joinAs(pageP, code, 'Picker')
  const gateP = pageP.getByRole('dialog', { name: 'Field Promotion' })
  await expect(gateP).toBeVisible()
  await expect(gateP.getByRole('button', { name: /^Claim .+'s kit/ })).toHaveCount(0)
  await expect(gateP.getByText('No kits on the field')).toBeVisible()
  await gateP.getByRole('button', { name: /^Promotion picks/ }).click()
  await expect(gateP.getByRole('heading', { name: 'Promotion picks' })).toBeVisible()
  await gateP.locator('.loot-card').first().click()
  await expect(gateP).toBeHidden()
  await expect(pageR.locator('.dock .seat')).toHaveCount(4)

  await returning.close()
  await claimer.close()
  await picker.close()
})

test('a many-item cache pins Claim kit to the top of its row and stays readable on desktop and phone', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  const starting = new Set(startingItemIds('medium'))
  const pool = ALL_ITEMS.filter(item => !starting.has(item.id))
  const pick = (predicate: (item: typeof pool[number]) => boolean, count: number) =>
    pool.filter(predicate).slice(0, count).map(item => item.id)
  const items = [
    ...pick(item => item.category === 'primary', 8),
    ...pick(item => item.category === 'secondary', 4),
    ...pick(item => item.category === 'throwable', 4),
    ...pick(item => item.category === 'armorPassive', 2),
    ...pick(item => item.category === 'booster', 1),
    ...pick(item => item.category === 'Supply', 3),
    ...pick(item => item.category === 'Eagle', 3),
    ...pick(item => item.category === 'Orbital', 3),
    ...pick(item => item.category === 'Defense', 2),
  ]
  const fallenName = 'Fallen With A Very Long Callsign'

  const response = await page.request.post('/api/rooms', {
    data: {
      save: climbedSave([
        { id: 'fallen-seat', name: fallenName, items },
        { id: 'other-seat', name: 'Other', items: ['uavrecon'] },
        { id: 'third-seat', name: 'Third', items: ['orbitallaser'] },
      ]),
      name: 'Host',
    },
  })
  expect(response.ok()).toBe(true)
  const { code } = await response.json() as { code: string }

  await joinAs(page, code, 'Claimer')
  const gate = page.getByRole('dialog', { name: 'Field Promotion' })
  await expect(gate).toBeVisible()

  const kit = gate.locator('.kit').first()
  const claim = kit.getByRole('button', { name: /^Claim / })
  await expect(kit.locator('.kit-name')).toHaveText(fallenName.toUpperCase())
  await expect(kit.getByText('30 items')).toBeVisible()
  await expect(kit.getByText('Top tier')).toBeVisible()
  await expect(kit.locator('.kit-preview .tile')).toHaveCount(7)
  await expect(kit.locator('.tile-more')).toHaveCount(7)
  await expect(kit.locator('.tile-more').first()).toHaveText('+7')
  await expect(kit.locator('.kit-armor')).toBeVisible()
  await expect(kit.locator('.kit-booster')).toBeVisible()
  const armorBox = await kit.locator('.kit-armor').boundingBox()
  const boosterBox = await kit.locator('.kit-booster').boundingBox()
  expect(boosterBox!.height).toBeCloseTo(armorBox!.height, 0)
  const armorIconBox = await kit.locator('.kit-armor img').boundingBox()
  const boosterIconBox = await kit.locator('.kit-booster img').boundingBox()
  expect(boosterIconBox!.height).toBeGreaterThan(armorIconBox!.height * 0.9)
  await expect(claim).toContainText('Claim kit')

  // A kit missing armor and a booster still shows their faded shape silhouettes.
  const thirdKit = gate.locator('.kit').nth(2)
  await expect(thirdKit.locator('.kit-armor.is-empty')).toHaveAttribute('aria-label', 'No armor passive')
  await expect(thirdKit.locator('.kit-booster.is-empty')).toHaveAttribute('aria-label', 'No booster')

  const kitBox = await kit.boundingBox()
  const claimBox = await claim.boundingBox()
  expect(kitBox).not.toBeNull()
  expect(claimBox).not.toBeNull()
  expect(kitBox!.height).toBeLessThan(240)
  expect(claimBox!.y - kitBox!.y).toBeLessThan(64)
  expect(claimBox!.y + claimBox!.height).toBeLessThan(kitBox!.y + kitBox!.height / 2)

  const tileTops = await kit.locator('.kit-preview .tile').evaluateAll(
    tiles => tiles.map(tile => Math.round(tile.getBoundingClientRect().top)),
  )
  expect(new Set(tileTops).size).toBe(1)
  const previewFit = await kit.locator('.kit-preview').evaluate(el => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }))
  expect(previewFit.scrollWidth).toBeLessThanOrEqual(previewFit.clientWidth + 1)

  const listSize = await gate.locator('.kit-list').evaluate(el => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }))
  expect(listSize.scrollHeight).toBeGreaterThan(listSize.clientHeight)

  // The same row stays one strip on the phone without sideways overflow.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(async () => {
    const row = await kit.boundingBox()
    const button = await claim.boundingBox()
    return row && button ? button.width / row.width : 0
  }).toBeGreaterThan(0.8)
  const phoneKitBox = await kit.boundingBox()
  const phoneClaimBox = await claim.boundingBox()
  expect(phoneClaimBox!.y - phoneKitBox!.y).toBeLessThan(120)
  const phoneTops = await kit.locator('.kit-preview .tile').evaluateAll(
    tiles => tiles.map(tile => Math.round(tile.getBoundingClientRect().top)),
  )
  expect(new Set(phoneTops).size).toBe(1)
  const overflow = await gate.evaluate(el => el.scrollWidth - el.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)

  const picks = gate.getByRole('button', { name: /^Promotion picks/ })
  await picks.scrollIntoViewIfNeeded()
  await expect(picks).toBeVisible()

  await claim.click()
  await expect(gate).toBeHidden()
  await expect(page.getByRole('heading', { name: /making the call/ })).toBeVisible()

  await context.close()
})

test('claiming a promotion pick keeps the dialog scroll position and deals the next offer', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 440 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const response = await page.request.post('/api/rooms', {
    data: { save: climbedSave([], 5), name: 'Host' },
  })
  expect(response.ok()).toBe(true)
  const { code } = await response.json() as { code: string }

  await joinAs(page, code, 'Picker')
  const gate = page.getByRole('dialog', { name: 'Field Promotion' })
  await expect(gate).toBeVisible()
  await expect(gate.getByText('No kits on the field')).toBeVisible()
  await gate.getByRole('button', { name: /^Promotion picks/ }).click()
  await expect(gate.getByRole('heading', { name: 'Promotion picks' })).toBeVisible()
  await expect(gate.locator('.loot-card')).toHaveCount(2)

  const maxScroll = await gate.evaluate(el => el.scrollHeight - el.clientHeight)
  expect(maxScroll).toBeGreaterThan(20)
  await gate.evaluate((el) => {
    el.scrollTop = el.scrollHeight - el.clientHeight
  })
  const before = await gate.evaluate(el => el.scrollTop)
  expect(before).toBeGreaterThan(20)

  await gate.evaluate((el) => {
    (el.querySelector('.loot-card:last-of-type') as HTMLElement | null)?.click()
  })
  await expect(gate.locator('.loot-card')).toHaveCount(2)
  await expect(gate.getByRole('status')).toContainText('1 promotion pick left')

  const after = await gate.evaluate(el => el.scrollTop)
  const maxAfter = await gate.evaluate(el => el.scrollHeight - el.clientHeight)
  expect(Math.abs(after - Math.min(before, maxAfter))).toBeLessThanOrEqual(2)

  await gate.evaluate((el) => {
    (el.querySelector('.loot-card:last-of-type') as HTMLElement | null)?.click()
  })
  await expect(gate).toBeHidden()
  await expect(page.locator('.call')).toBeVisible()

  await context.close()
})
