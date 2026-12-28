// Shared by the tests: read a fixture, open a browser, read words from the screen and from a PDF.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { chromium } from 'playwright'
import { openPaper } from '../src/playwright.mjs'

const root = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, root), 'utf8')
const face = (family, file, extra = '') =>
  `@font-face { font-family: '${family}'; ${extra} src: url(data:font/woff2;base64,${readFileSync(new URL(`fixtures/fonts/${file}.woff2`, root)).toString('base64')}) format('woff2'); }`
export const FONTS = [
  face('Source Sans 3', 'source-sans-3', 'font-weight: 200 900;'),
  face('Source Serif 4', 'source-serif-4', 'font-weight: 200 900;'),
  face('Source Serif 4', 'source-serif-4-italic', 'font-weight: 200 900; font-style: italic;'),
  face('Lato', 'lato-400', 'font-weight: 400;'),
  face('Lato', 'lato-400-italic', 'font-weight: 400; font-style: italic;'),
  face('Lato', 'lato-700', 'font-weight: 700;'),
  face('Montserrat', 'montserrat-400', 'font-weight: 400;'),
  face('Montserrat', 'montserrat-700', 'font-weight: 700;'),
].join('\n')

export const fixtureNames = () =>
  readdirSync(new URL('fixtures/', root)).filter((n) => existsSync(new URL(`fixtures/${n}/case.json`, root))).sort()
export function fixture(name) {
  const c = JSON.parse(read(`fixtures/${name}/case.json`))
  return { name, ...c, input: { html: read(`fixtures/${name}/content.html`), css: read(`fixtures/${name}/style.css`), fonts: FONTS, pages: c.pages } }
}
export const fixtures = () => fixtureNames().map(fixture)

export function output(letter) {
  const dir = new URL(`out/${letter}/`, root)
  mkdirSync(dir, { recursive: true })
  return (file, data) => writeFileSync(new URL(file, dir), typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 1))
}

/** Collects checks, prints the failed ones, and exits 1 if any failed. One failing case never stops the next. */
export function checks(letter) {
  const rows = []
  return {
    check(name, ok, detail = '') {
      rows.push({ name, ok: !!ok, detail })
      if (!ok) console.log(`  FAIL ${name} ${detail}`)
    },
    async guard(name, fn) {
      try {
        await fn()
      } catch (e) {
        rows.push({ name, ok: false, detail: String(e.stack || e).slice(0, 400) })
        console.log(`  FAIL ${name}: ${e.stack || e}`)
      }
    },
    done(extra = {}) {
      const bad = rows.filter((r) => !r.ok)
      output(letter)('result.json', { passed: rows.length - bad.length, failed: bad.length, ...extra, rows })
      console.log(`${letter}: ${rows.length - bad.length}/${rows.length} checks passed`)
      process.exitCode = bad.length ? 1 : 0
    },
  }
}

export async function withPaper(fn, options) {
  const browser = await chromium.launch()
  try {
    return await fn(await openPaper(browser, options), browser)
  } finally {
    await browser.close()
  }
}

/** Every word on every sheet, in reading order, in mm from the sheet's corner. */
export const screenWords = (page, sheet = '.page') =>
  page.evaluate((selector) => {
    const mm = 25.4 / 96
    return [...document.querySelectorAll(selector)].flatMap((p, i) => {
      const o = p.getBoundingClientRect()
      const words = []
      const w = document.createTreeWalker(p, 4)
      const range = document.createRange()
      while (w.nextNode()) {
        const n = w.currentNode
        for (const m of n.data.matchAll(/\S+/g)) {
          range.setStart(n, m.index)
          range.setEnd(n, m.index + m[0].length)
          const r = range.getClientRects()[0]
          if (r && r.width)
            words.push({ page: i + 1, x: (r.left - o.left) * mm, y: (r.top - o.top) * mm, bottom: (r.bottom - o.top) * mm, right: (r.right - o.left) * mm, text: m[0] })
        }
      }
      return words
    })
  }, sheet)

/** The same from a PDF, plus page sizes and links. Positions in mm from the top left. */
export async function readPdf(bytes) {
  const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise
  const pages = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const [x0, y0, x1, y1] = page.view
    const mm = 25.4 / 72
    const items = (await page.getTextContent()).items.filter((i) => i.str.trim())
    pages.push({
      width: (x1 - x0) * mm,
      height: (y1 - y0) * mm,
      items: items.map((i) => ({ text: i.str, x: (i.transform[4] - x0) * mm, base: (y1 - i.transform[5]) * mm, w: i.width * mm })),
      links: (await page.getAnnotations()).filter((a) => a.url).map((a) => a.url),
    })
  }
  return pages
}

/** Facts read from the finished sheets with plain DOM code, without using the library's own ruler. */
export const facts = (page, html, sheet = '.page', area = '.page-area') =>
  page.evaluate(([source, SHEET, AREA]) => {
    const HEADING = 'h1,h2,h3,h4,h5,h6,.heading'
    const words = (s) => s.split(/\s+/).filter(Boolean)
    const clean = document.createElement('template')
    clean.innerHTML = source
    clean.content.querySelectorAll('script,style').forEach((e) => e.remove())
    const wanted = []
    const w0 = document.createTreeWalker(clean.content, 4)
    while (w0.nextNode()) wanted.push(...words(w0.currentNode.data))
    const got = []
    const over = []
    const lastHeadings = []
    const where = {}
    const starts = {}
    const pages = [...document.querySelectorAll(SHEET)]
    pages.forEach((p, i) => {
      const limit = p.querySelector(AREA).getBoundingClientRect()
      const w = document.createTreeWalker(p, 4)
      const range = document.createRange()
      const seen = []
      while (w.nextNode()) {
        const n = w.currentNode
        if (!n.data.trim()) continue
        got.push(...words(n.data))
        range.selectNodeContents(n)
        const el = n.parentElement
        const lh = Number.parseFloat(getComputedStyle(el).lineHeight) * el.currentCSSZoom
        for (const r of range.getClientRects()) {
          if (!r.width) continue
          const trim = Math.max(0, (r.height - lh) / 2)
          const past = Math.max(limit.top - r.top - trim, r.right - limit.right, r.bottom - trim - limit.bottom, limit.left - r.left)
          if (past > 1.1) over.push(`page ${i + 1}: ${(past * 25.4) / 96} mm "${n.data.trim().slice(0, 30)}"`)
        }
        seen.push(n)
        starts[i + 1] ??= el.closest('[id]')?.id
        for (let e = el; e && e !== p; e = e.parentElement) if (e.id) (where[e.id] ??= new Set()).add(i + 1)
      }
      // Last text of each column (or of the sheet): it must not be a heading, unless the document ends there.
      const cols = p.querySelector('.columns') ? [...p.querySelector('.columns').children] : [p]
      if (i < pages.length - 1)
        for (const c of cols) {
          const mine = seen.filter((n) => c.contains(n))
          const last = mine[mine.length - 1]
          const later = pages.slice(i + 1).some((q) => (cols.length > 1 ? q.querySelector('.columns')?.children[cols.indexOf(c)] : q)?.textContent.trim())
          if (last && later && last.parentElement.closest(HEADING)) lastHeadings.push(`page ${i + 1}: "${last.data.trim()}"`)
        }
    })
    const count = (list) => list.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map())
    const a = count(wanted)
    const b = count(got)
    const wrong = [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k))
    return {
      wrong, over, lastHeadings, starts, pages: pages.length,
      where: Object.fromEntries(Object.entries(where).map(([k, v]) => [k, [...v]])),
    }
  }, [html, sheet, area])
