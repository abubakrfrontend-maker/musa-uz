/**
 * Bot rasmlari: cards/bonus.html → bot/assets/bonus-50k-{uz,ru}.jpg (1080×1350).
 *   node scripts/card.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import puppeteer from 'puppeteer-core'

const ROOT = resolve(import.meta.dirname, '..')
const OUT = resolve(ROOT, '..', 'bot', 'assets')
const TMP = process.env.RENDER_TMP || 'D:/tmp'
mkdirSync(OUT, { recursive: true })

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  userDataDir: join(TMP, 'chrome-card'),
  args: ['--hide-scrollbars', '--allow-file-access-from-files'],
  defaultViewport: { width: 1080, height: 1350, deviceScaleFactor: 1 },
})
const page = await browser.newPage()
const url = pathToFileURL(join(ROOT, 'cards', 'bonus.html')).href
for (const lang of ['uz', 'ru']) {
  await page.goto(`${url}?lang=${lang}`, { waitUntil: 'networkidle0', timeout: 60000 })
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())) })
  const file = join(OUT, `bonus-50k-${lang}.jpg`)
  writeFileSync(file, await page.screenshot({ type: 'jpeg', quality: 90 }))
  console.log('Tayyor:', file)
}
await browser.close()
