import { browser, p as desktop } from './start.mjs'
import assert from 'node:assert/strict'

// Exercise the iOS-specific UI with real MP4 exports and a stub native share sheet.
try {
  for (const supported of [true, false]) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      acceptDownloads: true,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
    })
    await p.addInitScript((supported) => {
      Object.defineProperty(navigator, 'canShare', {
        value: ({ files }) => supported && files[0].type === 'video/mp4',
      })
      Object.defineProperty(navigator, 'share', {
        value: async ({ files: [file] }) => {
          window.sent = [file.name, file.type, file.size > 0, navigator.userActivation.isActive]
          if (window.exception) throw new DOMException('Test', window.exception)
        },
      })
    }, supported)
    let downloads = 0
    p.on('download', () => downloads++)
    await p.goto(desktop.url())
    const tap = (name) => p.getByRole('button', { name, exact: true }).first().tap()
    assert.equal(await p.locator('.project').innerText(), '2026 Recap')
    await tap('Settings')
    await tap('Custom')
    await p.getByLabel('Seconds').fill('1')
    await p.getByLabel('Seconds').press('Enter')
    await p.locator('.action .primary').tap()
    await tap('Export MP4')
    const link = p.getByRole('link', { name: 'Download to Files' })
    await link.waitFor({ timeout: 90000 })
    assert.equal(downloads, 0)
    assert.equal(await link.getAttribute('download'), '2026 Recap.mp4')
    assert.equal(await p.getByText('Save to Photos', { exact: true }).count(), Number(supported))
    await p.screenshot({ path: 'qa/photos-' + supported + '.png' })
    if (supported) {
      await tap('Save to Photos')
      assert.deepEqual(await p.evaluate(() => window.sent), ['2026 Recap.mp4', 'video/mp4', true, true])
      await p.evaluate(() => (window.exception = 'AbortError'))
      await tap('Save to Photos')
      assert.equal(await p.locator('.errors').count(), 0)
      await p.evaluate(() => (window.exception = 'NotAllowedError'))
      await tap('Save to Photos')
      await p.locator('.errors').waitFor()
    }
    const save = p.waitForEvent('download')
    await link.tap()
    assert.equal((await save).suggestedFilename(), '2026 Recap.mp4')
    console.log('iOS flow OK, file sharing supported:', supported)
    await p.close()
  }
} finally {
  await browser.close()
}
