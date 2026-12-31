import { browser, p } from './start.mjs'
import assert from 'node:assert/strict'
const start = (page) => page.getByRole('button', { name: 'Create my trip', exact: true })
const checkFocus = async (page) => {
  assert.equal(await page.locator('.placeMain').count(), 0)
  assert.equal(
    await page.locator('.quick-search input').evaluate((input) => document.activeElement === input),
    true,
  )
  assert.equal(await start(page).count(), 0)
}
try {
  await p.getByTitle('Pause', { exact: true }).waitFor()
  assert.equal(await p.locator('.placeMain').count(), 15)
  assert(Number(await p.locator('.scrubber input').inputValue()) > 0)
  await p.reload()
  await start(p).waitFor()
  await p.getByTitle('Play', { exact: true }).waitFor()
  await start(p).click()
  await checkFocus(p)
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  phone.setDefaultTimeout(15000)
  await phone.goto(p.url())
  await phone.getByTitle('Play', { exact: true }).waitFor()
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [390, 844],
  ]) {
    await phone.setViewportSize({ width, height })
    const rect = await start(phone).boundingBox()
    assert(
      rect.height >= 44 && rect.width >= width * 0.5 && rect.y >= 0 && rect.y + rect.height <= height,
    )
    await start(phone).tap({ trial: true })
    await phone.screenshot({ path: 'qa/welcome-' + width + '.png' })
  }
  await start(phone).tap()
  await checkFocus(phone)
  const field = phone.locator('.quick-search input')
  for (const city of ['Paris', 'London']) {
    await field.fill(city)
    await phone.locator('.results button').first().tap()
  }
  await phone.locator('.project').tap()
  await phone.getByRole('button', { name: 'Watch demo' }).tap()
  await phone.getByTitle('Pause', { exact: true }).waitFor()
  assert.equal(await phone.locator('.placeMain').count(), 15)
  await phone.reload()
  await phone.waitForSelector('canvas')
  assert.deepEqual(await phone.locator('.placeMain').allTextContents(), ['Paris', 'London'])
  assert.equal(await start(phone).count(), 0)
  assert(await phone.getByTitle('Play', { exact: true }).isVisible())
  console.log(
    'First visit, repeat visit, reduced motion, mobile creation, focus, demo replay and resume OK',
  )
} finally {
  await browser.close()
}
