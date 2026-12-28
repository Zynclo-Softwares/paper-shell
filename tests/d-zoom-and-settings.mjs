// Test D: zoom, window size and screen sharpness move no line. Settings change exactly what they say.
import { chromium } from 'playwright'
import { serve } from '../preview/serve.mjs'
import { checks, FONTS, fixture, fixtureNames, output, screenWords, withPaper } from './kit.mjs'

const t = checks('d')
const save = output('d')
const NAMES = fixtureNames()
/** Which words share a line on which sheet: this may never change. Positions may differ by less than a pixel. */
const shape = (words) => {
  const lines = []
  for (const w of words) {
    const last = lines[lines.length - 1]
    if (last && last.page === w.page && Math.abs(last.y - w.y) < 2 && w.x > last.x) Object.assign(last, { x: w.x, text: `${last.text} ${w.text}` })
    else lines.push({ page: w.page, y: w.y, x: w.x, text: w.text })
  }
  return lines.map((l) => `${l.page}|${l.text}`)
}
const drift = (a, b) => Math.max(...a.map((w, i) => Math.max(Math.abs(w.x - b[i].x), Math.abs(w.y - b[i].y))))
const reference = {}
let worst = 0

await withPaper(async (paper, browser) => {
  for (const name of NAMES) {
    await paper.layout(fixture(name).input)
    reference[name] = await screenWords(paper.page)
  }

  // Browser zoom is the same thing to Chromium as a sharper screen with a smaller window.
  for (const deviceScaleFactor of [0.8, 1, 1.1, 1.25, 1.5, 2, 3])
    for (const viewport of [{ width: 420, height: 700 }, { width: 794, height: 1123 }, { width: 1900, height: 1000 }])
      await t.guard(`sharpness ${deviceScaleFactor}, window ${viewport.width}`, async () => {
        const context = await browser.newContext({ deviceScaleFactor, viewport })
        const page = await context.newPage()
        await page.setContent(await paper.page.evaluate(() => PaperShell.shell))
        await page.addScriptTag({ path: new URL('../src/paper-shell.js', import.meta.url).pathname }).catch(() => {})
        const { readFileSync } = await import('node:fs')
        await page.evaluate(readFileSync(new URL('../src/paper-shell.js', import.meta.url), 'utf8'))
        const moved = []
        for (const name of NAMES) {
          await page.evaluate((x) => PaperShell.layout(document, x), fixture(name).input)
          const words = await screenWords(page)
          if (JSON.stringify(shape(words)) !== JSON.stringify(shape(reference[name]))) moved.push(name)
          else worst = Math.max(worst, drift(reference[name], words))
        }
        t.check(`sharpness ${deviceScaleFactor}, window ${viewport.width}: no line moved`, !moved.length, moved.join(' '))
        await context.close()
      })

  await t.guard('settings', async () => {
    const html = `<section><h2>Title</h2><article class="entry" id="a"><p id="p">${'plain words that fill a line '.repeat(12)}</p></article><article class="entry" id="b"><p>two</p></article></section>`
    const read = async (css) => {
      const report = await paper.layout({ html, css: `.page { font-family: 'Lato'; } ${css}`, fonts: FONTS, pages: 1 })
      const box = await paper.page.evaluate(() => {
        const mm = 25.4 / 96
        const page = document.querySelector('.page').getBoundingClientRect()
        const r = (s) => document.querySelector(s).getBoundingClientRect()
        const p = document.querySelector('#p')
        const z = p.currentCSSZoom
        return {
          sheet: [page.width * mm, page.height * mm], left: r('.page-area').left * mm, top: r('.page-area').top * mm, width: r('.page-area').width * mm, bottom: (page.bottom - r('.page-area').bottom) * mm,
          size: Number.parseFloat(getComputedStyle(p).fontSize) * z * 0.75, line: (Number.parseFloat(getComputedStyle(p).lineHeight) / Number.parseFloat(getComputedStyle(p).fontSize)), gap: (r('#b').top - r('#a').bottom) * mm,
        }
      })
      return { ...box, messages: report.messages }
    }
    const near = (a, b, d = 0.06) => Math.abs(a - b) <= d
    const base = await read('')
    t.check('default: 14 mm margins, 10 pt, 1.4, gap 3.5 mm', near(base.left, 14) && near(base.top, 14) && near(base.bottom, 14) && near(base.size, 10) && near(base.line, 1.4) && near(base.gap, 3.5), JSON.stringify(base))
    for (const [css, name, test] of [
      ['.page { --page-margin: 12.5mm }', 'margin 12.5 mm on all sides', (r) => near(r.left, 12.5) && near(r.top, 12.5) && near(r.width, 185)],
      ['.page { --page-margin: 1cm 0.75in }', 'margin in cm and inches', (r) => near(r.top, 10) && near(r.left, 19.05)],
      ['.page { margin: 16.25mm }', 'margin on .page means the paper margin', (r) => near(r.left, 16.25) && near(r.top, 16.25)],
      ['.page { --page-margin-left: 21.7mm }', 'one side only', (r) => near(r.left, 21.7) && near(r.top, 14)],
      ['.page { --text-size: 11.35pt }', 'text size 11.35 pt', (r) => near(r.size, 11.35) && near(r.left, 14)],
      ['body { font-size: 12pt }', 'font-size on body is the text size', (r) => near(r.size, 12)],
      ['.page { --line-height: 1.62 }', 'line height 1.62', (r) => near(r.line, 1.62)],
      ['.page { --block-gap: 6.4mm }', 'block gap 6.4 mm', (r) => near(r.gap, 6.4)],
      ['.page { --scale: 0.9 }', 'scale 0.9 shrinks the text, not the sheet or the margins', (r) => near(r.size, 9) && near(r.left, 14) && near(r.width, 182) && near(r.sheet[0], 210) && near(r.sheet[1], 297) && near(r.gap, 3.15)],
      [':root { --text-size: 9.25pt }', 'a setting on :root', (r) => near(r.size, 9.25)],
    ]) {
      const r = await read(css)
      t.check(name, test(r) && !r.messages.length, JSON.stringify(r))
    }
    for (const [css, name, test, code] of [
      ['.page { --text-size: 4pt }', 'text size 4 pt is held at 8.5 pt', (r) => near(r.size, 8.5), 'setting-limit'],
      ['.page { --page-margin: 0 }', 'margin 0 is held at 5 mm', (r) => near(r.left, 5), 'setting-limit'],
      ['.page { --page-margin: -3mm }', 'a negative margin is held at 5 mm', (r) => near(r.left, 5), 'setting-limit'],
      ['.page { --text-size: 9pt; --scale: 0.85 }', 'scale cannot push text under 8 pt', (r) => near(r.size, 8), 'setting-limit'],
      ['.page { --line-height: 0.8 }', 'line height is held at 1.15', (r) => near(r.line, 1.15), 'setting-limit'],
      ['.page { --text-size: big }', 'nonsense falls back to the default', (r) => near(r.size, 10), 'setting-invalid'],
      ['.page { --page-margin: 6mm !important } #page-1 { --page-margin-left: 2mm !important }', '!important does not beat the limits', (r) => near(r.left, 5), 'setting-limit'],
      ['.page { width: 300mm !important; height: 90mm !important; transform: scale(.5) }', 'the sheet cannot be resized', (r) => near(r.sheet[0], 210) && near(r.sheet[1], 297), 'sheet-locked'],
      ['* { padding: 9mm !important }', 'a rule for everything does not move the sheet margins', (r) => near(r.left, 14) && near(r.sheet[1], 297), ''],
    ]) {
      const r = await read(css)
      t.check(name, test(r) && (!code || r.messages.some((m) => m.code === code)), JSON.stringify(r))
    }
  })
})

// The preview: an ordinary browser tab (full Chromium, not the small headless one), one frame, no scripts, no internet.
await t.guard('preview', async () => {
  const server = await serve(undefined, 0)
  const port = server.address().port
  const browser = await chromium.launch({ channel: 'chromium' })
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
    const asked = []
    page.on('request', (r) => asked.push(r.url()))
    for (const name of NAMES) {
      await page.goto(`http://127.0.0.1:${port}/?name=${name}`)
      await page.waitForSelector(`body[data-ready="${name}"]`)
      const frame = page.frames()[1]
      const words = await screenWords(frame)
      t.check(`preview: ${name} has the same lines as the agent's screenshot`, JSON.stringify(shape(words)) === JSON.stringify(shape(reference[name])))
      worst = Math.max(worst, drift(reference[name], words))
      for (const z of ['0.4', '1.35', '2']) {
        await page.locator('#zoom').fill(z)
        const now = await screenWords(frame)
        t.check(`preview: ${name} at zoom ${z}, nothing moved`, drift(words, now) === 0)
      }
      if (name === 'refused-css') t.check('preview: the script in the document did not run', !(await frame.evaluate(() => document.body.innerHTML)).includes('script ran') && (await frame.locator('.page').count()) === 1)
      if (name === 'sidebar-two-pages') {
        await page.locator('#zoom').fill('0.7')
        save('preview.png', await page.screenshot())
      }
    }
    t.check('preview: one frame only', page.frames().length === 2)
    t.check('preview: nothing is asked from the internet', asked.every((u) => u.startsWith(`http://127.0.0.1:${port}/`) || /^(data|about|blob):/.test(u)), asked.find((u) => !u.includes('127.0.0.1')))
  } finally {
    await browser.close()
    server.close()
  }
})
t.done({ worstDriftMm: Number(worst.toFixed(3)) })
