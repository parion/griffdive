import { expect, test } from '@playwright/test'
import { bankFirst, dismissWarbondIntro, expectJoinerLanded, lockMisfortune, settleDebrief } from './helpers'

// Picking a reward is self-service. The phone draft once gated it on host
// control, so every non-host diver on a phone was locked out of their own pick.
test('phone draft: a non-host diver can bank their reward', async ({ browser }) => {
  const contextA = await browser.newContext({ reducedMotion: 'reduce' })
  const contextB = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } })
  const pageA = await contextA.newPage()
  const pageB = await contextB.newPage()

  await pageA.goto('/')
  await pageA.getByRole('button', { name: 'Host an online dive' }).click()
  await expect(pageA).toHaveURL(/\/dive\/[A-Z0-9]{6}/)
  await pageA.getByLabel('Your name').fill('Host')
  await pageA.getByRole('button', { name: 'Start the dive' }).click()
  await dismissWarbondIntro(pageA)
  await pageA.getByRole('button', { name: 'Launch crusade' }).press('Enter')
  await expect(pageA.getByRole('heading', { name: /Make the squad/ })).toBeVisible()

  await pageB.goto(pageA.url())
  await pageB.getByLabel('Your name').fill('Duo')
  await pageB.getByRole('button', { name: 'Join the dive' }).click()
  await expectJoinerLanded(pageB)

  await pageA.getByRole('button', { name: 'Spin', exact: true }).click()
  await lockMisfortune(pageA)
  await pageA.locator('.strain-card').getByRole('button', { name: 'Skip' }).click()
  await pageA.getByRole('button', { name: 'Deal the pacts' }).click()

  // The phone joiner locks an empty hand; the host locks on desktop.
  await pageB.locator('#phone-bar-primary').getByRole('button', { name: 'Dive with no pacts' }).click()
  await pageA.getByRole('button', { name: 'Dive with no pacts' }).click()

  await pageA.getByRole('button', { name: 'Extracted' }).click()
  // The squad watches the host's debrief fill in, controls and all left to them.
  const barB = pageB.locator('#phone-bar-primary')
  await expect(pageB.getByRole('heading', { name: 'Debrief' })).toBeAttached()
  await pageA.getByLabel('Common samples', { exact: true }).fill('17')
  await expect(pageB.getByRole('img', { name: 'Common samples: 17' })).toBeVisible()
  await expect(pageB.getByRole('img', { name: 'Time remaining, percent: 0%' })).toBeVisible()
  await expect(pageB.getByRole('slider')).toHaveCount(0)
  await expect(pageB.getByRole('region', { name: 'Mission report' })).toContainText('The host fills this in')
  await expect(barB).toContainText('Waiting for HOST')
  await expect(pageA.locator('.dock .seat').filter({ hasText: 'DUO' })).toContainText('Ready')

  await settleDebrief(pageA)
  await expect(pageB.locator('.loot .loot-card').first()).toBeEnabled()
  await expect(barB).toContainText('Pick one')
  // Their loot sits under yours, to read and not to press.
  const theirs = pageB.getByRole('group', { name: 'HOST’s loot' })
  await expect(theirs).toContainText('Choosing')
  await expect(theirs.getByRole('img')).toHaveCount(3)
  await expect(theirs.getByRole('button')).toHaveCount(0)
  await bankFirst(pageB)

  // The same screen settles, and their pick shows in the host's dock.
  await expect(pageB.getByRole('heading', { name: 'Banked' })).toBeVisible()
  await expect(barB).toContainText('Waiting for HOST')
  await expect(pageB.getByText('Opens after your first operation')).toBeVisible()
  await expect(pageA.getByRole('img', { name: /^DUO banked / })).toBeVisible()

  await bankFirst(pageA)
  await expect(pageB.getByRole('group', { name: 'HOST’s loot' })).toContainText('Banked')
  await expect(barB).toContainText('Waiting for HOST')
  await expect(pageA.getByRole('button', { name: 'Next mission' })).toBeEnabled()

  await contextA.close()
  await contextB.close()
})
