import { mkdirSync } from 'node:fs'
mkdirSync('qa', { recursive: true })
import { chromium } from 'playwright'
export const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'],
})
export const p = await browser.newPage({ viewport: { width: 1440, height: 910 }, acceptDownloads: true })
p.on('pageerror', (e) => console.log('PAGE ERROR', e.stack))
p.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 1000))
})
p.setDefaultTimeout(12000)
await p.goto(process.env.APP_URL || 'http://127.0.0.1:5181/')
await p
  .waitForSelector('canvas', { timeout: 16000 })
  .catch(async () => console.log(await p.locator('body').innerText()))
await p.waitForTimeout(1100)
