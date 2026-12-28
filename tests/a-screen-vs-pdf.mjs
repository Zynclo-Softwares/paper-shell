// Test A: the PDF is the screen. Same breaks, same positions, exact millimetres, true A4, real text, working links.
import { createCanvas } from '@napi-rs/canvas'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { checks, FONTS, fixtures, output, readPdf, screenWords, withPaper } from './kit.mjs'

const TOLERANCE_MM = 0.2 // less than one screen pixel (0.26 mm): the screen rounds to pixels, the PDF does not
const t = checks('a')
const save = output('a')
const plain = (s) => s.normalize('NFKC').toLowerCase().replace(/[\s•◦▪\u00ad]/g, '')
const worst = {}

/** Where the dark pixels of a page are, in mm, from a picture of the PDF at 20 dots per mm. */
async function darkBox(pdf, pageNumber) {
  const doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise
  const page = await doc.getPage(pageNumber)
  const scale = (20 * 25.4) / 72
  const viewport = page.getViewport({ scale })
  const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height))
  await page.render({ canvasContext: canvas.getContext('2d'), viewport, canvas }).promise
  const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
  const box = { left: width, top: height, right: 0, bottom: 0 }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4] < 128) {
        box.left = Math.min(box.left, x)
        box.right = Math.max(box.right, x + 1)
        box.top = Math.min(box.top, y)
        box.bottom = Math.max(box.bottom, y + 1)
      }
  return Object.fromEntries(Object.entries(box).map(([k, v]) => [k, v / 20]))
}

await withPaper(async (paper) => {
  for (const f of fixtures().filter((x) => x.expect.ok))
    await t.guard(f.name, async () => {
      const report = await paper.layout(f.input)
      const words = await screenWords(paper.page)
      const bytes = await paper.pdf()
      save(`${f.name}.pdf`, bytes)
      const pdf = await readPdf(bytes)
      t.check(`${f.name}: same number of pages`, pdf.length === report.pages.length, `${pdf.length} / ${report.pages.length}`)
      t.check(`${f.name}: every page is A4`, pdf.every((p) => Math.abs(p.width - 210) < 0.01 && Math.abs(p.height - 297) < 0.01), JSON.stringify(pdf.map((p) => [p.width, p.height])))
      let far = 0
      let lineErrors = 0
      pdf.forEach((page, i) => {
        const mine = words.filter((w) => w.page === i + 1)
        const letters = mine.flatMap((w, k) => [...plain(w.text)].map((c) => ({ c, k })))
        const theirs = page.items.flatMap((it) => [...plain(it.text)].map((c, k) => ({ c, it, first: k === 0 })))
        t.check(`${f.name} p${i + 1}: the same text can be selected`, letters.map((x) => x.c).join('') === theirs.map((x) => x.c).join(''))
        // The distance from the top of a word to its baseline depends only on its font, so it must be the same everywhere.
        const drops = new Map()
        theirs.forEach(({ it, first }, n) => {
          if (!letters[n]) return
          const w = mine[letters[n].k]
          if (first && (n === 0 || letters[n - 1].k !== letters[n].k)) far = Math.max(far, Math.abs(it.x - w.x))
          const key = (w.bottom - w.y).toFixed(2)
          drops.set(key, [...(drops.get(key) || []), it.base - w.y])
        })
        for (const list of drops.values()) {
          const mid = [...list].sort((a, b) => a - b)[list.length >> 1]
          const off = Math.max(...list.map((d) => Math.abs(d - mid)))
          far = Math.max(far, off)
          if (off > 1) lineErrors++
        }
      })
      worst[f.name] = Number(far.toFixed(3))
      t.check(`${f.name}: every line break is the same`, lineErrors === 0)
      t.check(`${f.name}: positions within ${TOLERANCE_MM} mm`, far <= TOLERANCE_MM, `${far.toFixed(3)} mm`)
      const wanted = [...f.input.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/\/$/, '')).sort()
      const got = [...new Set(pdf.flatMap((p) => p.links.map((l) => l.replace(/\/$/, ''))))].sort()
      t.check(`${f.name}: links work`, JSON.stringify([...new Set(wanted)]) === JSON.stringify(got), JSON.stringify(got))
    })

  await t.guard('exact millimetres', async () => {
    const css = `.page { --page-margin: 14mm 11.5mm 17.25mm 20mm; --scale: 0.9 } #page-2 { --page-margin-top: 18.5mm; --page-margin-left: 33.3mm; }
      .fill { background: #000; color: #fff; font-size: 7.8pt; } .fill + .fill { break-before: page; margin: 0; }`
    // Two black boxes, each as large as the writing area of its sheet.
    const sheet = (h) => `<div class="fill" style="min-height:${h}mm">x</div>`
    await paper.layout({ html: sheet(265.75 / 0.9) + sheet(261.25 / 0.9), css, fonts: FONTS, pages: 2 })
    const bytes = await paper.pdf()
    save('millimetres.pdf', bytes)
    for (const [n, want] of [
      [1, { left: 20, top: 14, right: 210 - 11.5, bottom: 297 - 17.25 }],
      [2, { left: 33.3, top: 18.5, right: 210 - 11.5, bottom: 297 - 17.25 }],
    ]) {
      const box = await darkBox(bytes, n)
      for (const side of Object.keys(want))
        t.check(`page ${n}: ${side} edge is at ${want[side]} mm in the PDF`, Math.abs(box[side] - want[side]) <= TOLERANCE_MM, `${box[side]} mm`)
      worst[`millimetres page ${n}`] = box
    }
  })

  await t.guard('no margin line in the PDF', async () => {
    const f = fixtures()[0]
    await paper.layout({ html: '<p style="color:#b0b0b0">x</p>', css: '', fonts: FONTS, pages: 1 })
    await paper.look()
    const before = await paper.pdf()
    const box = await darkBox(before, 1)
    t.check('a look leaves no trace in the PDF', box.right === 0, JSON.stringify(box))
    await paper.page.evaluate(() => PaperShell.guides(document, true))
    t.check('even with the line on, it is not printed', (await darkBox(await paper.pdf(), 1)).right === 0)
    await paper.layout({ ...f.input, pages: 1 })
  })

  await t.guard('no PDF while it does not fit', async () => {
    await paper.layout(fixtures().find((x) => x.name === 'over-limit').input)
    const error = await paper.pdf().then(() => '', (e) => e.message)
    t.check('the PDF is refused and says why', /needs 2 pages, 1 allowed/.test(error), error)
  })
})
t.done({ toleranceMm: TOLERANCE_MM, worstMm: worst })
