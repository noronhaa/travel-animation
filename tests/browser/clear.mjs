import { browser, p as desktop } from './start.mjs'
import assert from 'node:assert/strict'
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  acceptDownloads: true,
})
p.on('pageerror', (e) => console.log('PAGE ERROR', e.stack))
p.setDefaultTimeout(8000)
const tap = (name) => p.getByRole('button', { name, exact: true }).first().tap()
const search = p.getByRole('textbox', { name: 'Add destination', exact: true })
const stops = p.locator('.placeMain')
const project = () => p.locator('.project').innerText()
try {
  await p.goto(desktop.url())
  await p.waitForSelector('canvas')
  // Keep another project around to prove that clearing leaves it alone.
  await p.locator('.project').tap()
  await tap('New project')
  await search.fill('Lisbon')
  await p.locator('.results button').first().tap()
  await p.locator('.project').tap()
  await p.locator('dialog input').first().fill('Keep me')
  await p.getByRole('button', { name: /Fresh 2026 Recap/ }).tap()

  await tap('Settings')
  await tap('45s')
  await tap('Journey')
  assert.equal(await stops.count(), 15)
  await tap('Clear all')
  await tap('Cancel')
  assert.equal(await stops.count(), 15)
  await tap('Clear all')
  await tap('Clear journey')
  assert.equal(await stops.count(), 0)
  assert.equal(await project(), '2026 Recap')
  await tap('Undo')
  assert.equal(await stops.count(), 15)
  assert.equal(await project(), '2026 Recap')
  await tap('Redo')

  // The whole trip goes in without leaving the field.
  await search.tap()
  for (const city of ['London', 'Bangkok', 'Chiang Mai', 'Koh Tao']) {
    await p.keyboard.type(city)
    await p.keyboard.press('Enter')
  }
  assert.equal(await stops.count(), 4)
  assert.equal(await stops.last().innerText(), 'Koh Tao')
  await p.locator('.modepicker select').nth(1).selectOption('bus')
  await p.screenshot({ path: 'qa/clear-journey.png' })
  await tap('Settings')
  assert.equal(await p.getByRole('button', { name: '45s' }).getAttribute('aria-pressed'), 'true')
  assert.equal(await p.getByLabel('Title', { exact: true }).inputValue(), '2026 Recap')
  await tap('Custom')
  await p.getByLabel('Seconds').fill('4')
  await p.getByLabel('Seconds').press('Enter')
  await p.locator('.action .primary').tap()
  const file = p.waitForEvent('download', { timeout: 120000 })
  await tap('Export MP4')
  const video = await file
  assert.equal(video.suggestedFilename(), '2026 Recap.mp4')
  await video.saveAs('qa/phone.mp4')
  await p.screenshot({ path: 'qa/clear-export.png' })
  await tap('Close')

  await p.locator('.project').tap()
  await p.locator('.projects button').filter({ hasText: 'Keep me' }).first().tap()
  assert.equal(await stops.count(), 1)
  assert.equal(await stops.first().textContent(), 'Lisbon')
  console.log('Clear, undo, inline search and phone export OK')
} finally {
  await browser.close()
}
