import { browser, p } from './start.mjs'
console.log(
  await p.evaluate(() => [
    document.title,
    typeof VideoEncoder,
    document.querySelector('canvas')?.getBoundingClientRect(),
  ]),
)
await p.screenshot({ path: 'qa/studio.png' })
await p.setViewportSize({ width: 390, height: 844 })
await p.screenshot({ path: 'qa/phone.png' })
await browser.close()
