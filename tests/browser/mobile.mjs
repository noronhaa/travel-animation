import { browser, p as initial } from './start.mjs'
import assert from 'node:assert/strict'
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
})
p.setDefaultTimeout(5000)
try {
  await p.goto(initial.url())
  await p.waitForSelector('canvas')
  const nav = (n) => p.locator('.mobile button').nth(n).tap()
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [768, 1024],
  ]) {
    await p.setViewportSize({ width, height })
    await nav(2)
    await p.getByRole('button', { name: '45s', exact: true }).tap()
    await p.locator('.right summary').tap()
    await p.screenshot({ path: 'qa/settings' + width + '.png' })
    await nav(0)
    await p.getByRole('button', { name: 'Edit Bangkok', exact: true }).first().tap()
    await p.screenshot({ path: 'qa/journey' + width + '.png' })
    assert(await p.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
    await p.getByRole('button', { name: 'Close', exact: true }).tap()
    await nav(1)
    await p.locator('canvas').waitFor()
    await p.screenshot({ path: 'qa/preview' + width + '.png' })
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await p.locator('.action .primary').tap()
    assert.match(await p.locator('dialog').innerText(), /1080p · 60 fps/)
    await p.getByRole('button', { name: 'Close', exact: true }).tap()
    console.log(width, 'OK')
  }
} finally {
  await p.screenshot({ path: 'qa/mobile-end.png' })
  await browser.close()
}
