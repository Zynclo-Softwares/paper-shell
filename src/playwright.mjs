// Finished sheets as pictures in memory, and as a PDF. Works with any Playwright Chromium browser.
import { readFile } from 'node:fs/promises'

const SOURCE = new URL('./paper-shell.js', import.meta.url)
const SHEET = { width: 794, height: 1123 }

/** Chromium rounds its paper up to 595.92 x 841.92 pt. Write the exact A4 box, same length, so the file stays valid. */
export function exactA4(pdf) {
  const text = pdf.toString('latin1')
  return Buffer.from(
    text.replace(/\/MediaBox ?\[0 0 595\.9\d* 841\.9\d*\]/g, (box) => {
      const top = Number(/ (841\.9\d*)\]/.exec(box)[1])
      return `/MediaBox [0 ${(top - 841.89).toFixed(2)} 595.276 ${top.toFixed(2)}`.padEnd(box.length - 1) + ']'
    }),
    'latin1',
  )
}

/** One warm page. Call layout() as often as you like, then look() or pdf(). */
export async function openPaper(browser, { sharpness = 1.25 } = {}) {
  const context = await browser.newContext({ viewport: SHEET, deviceScaleFactor: sharpness })
  const page = await context.newPage()
  await page.route('**/*', (route) => route.abort())
  await page.setContent('<!doctype html>')
  await page.evaluate(await readFile(SOURCE, 'utf8'))
  await page.setContent(await page.evaluate(() => PaperShell.shell))
  await page.evaluate(await readFile(SOURCE, 'utf8'))
  let report = null
  return {
    page,
    async layout(input) {
      report = await page.evaluate((x) => PaperShell.layout(document, x), input)
      return { ...report, note: await page.evaluate((r) => PaperShell.note(r), report) }
    },
    /** One image per sheet, in memory. The faint margin line exists only here. */
    async look({ guides = true, type = 'jpeg', quality = 85 } = {}) {
      const boxes = await page.evaluate((on) => {
        PaperShell.guides(document, on)
        return [...document.querySelectorAll('.page')].map((p) => {
          const r = p.getBoundingClientRect()
          return { x: 0, y: r.top + scrollY, width: r.width, height: r.height }
        })
      }, guides)
      const images = []
      for (const clip of boxes) images.push(await page.screenshot({ clip, type, fullPage: true, ...(type === 'jpeg' ? { quality } : {}) }))
      if (guides) await page.evaluate(() => PaperShell.guides(document, false))
      return images
    },
    /** The version to deliver, printed from the same finished sheets. Refused until everything fits. */
    async pdf() {
      const now = report && (await page.evaluate(() => PaperShell.ruler(document)))
      if (!now?.ok) throw new Error(`No PDF: ${now ? now.messages.filter((x) => x.level === 'error').map((x) => x.text).join(' ') : 'nothing laid out yet'}`)
      return exactA4(await page.pdf({ width: '210mm', height: '297mm', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } }))
    },
    close: () => context.close(),
  }
}
