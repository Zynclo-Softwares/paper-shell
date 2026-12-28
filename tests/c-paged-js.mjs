// Test C: our small flow script against Paged.js 0.5.0, same documents, same fonts, same base styles.
// Paged.js gets every hint it understands: @page margins per sheet, break-inside, break-after, orphans and widows.
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import { openPaper } from '../src/playwright.mjs'
import { checks, facts, FONTS, fixtures, output, readPdf } from './kit.mjs'
import { random } from './random.mjs'

const RANDOM = Number(process.env.RANDOM_DOCS || 60)
const TIMES = 5
const t = checks('c')
const save = output('c')
const source = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const PAGED = source('node_modules/pagedjs/dist/paged.js')
const kb = (s) => Number((gzipSync(s).length / 1024).toFixed(1))
const median = (list) => Math.round([...list].sort((a, b) => a - b)[list.length >> 1])

// Paged.js reads the CSS itself and stops on :is() and :where() with a comma inside, so it gets our base styles written flat.
const FLAT_BASE = `
  h1, h2, h3, h4, h5, h6, p, ul, ol, dl, dd, figure, blockquote, hr { margin: 0; }
  #flow * { box-sizing: border-box; }
  a { color: inherit; } img, svg { max-width: 100%; }
  #flow > * + *, .section, section { margin-top: calc(var(--block-gap) * 1.4); }
  .columns > * > :first-child { margin-top: 0; }
  .heading, h1, h2, h3, h4, h5, h6 { margin-bottom: calc(var(--block-gap) * .5); }
  .entry + .entry { margin-top: var(--block-gap); }
  ul, ol { padding-left: 1.25em; margin-top: .25em; }
  li + li { margin-top: .15em; }
  .columns { display: grid; grid-template-columns: var(--columns, 1fr 1fr); column-gap: var(--column-gap, 8mm); }
  .columns > * { min-width: 0; }`

/** The same document for Paged.js: our settings become @page rules, everything else stays as written. */
async function pagedCss(paper, input) {
  const report = await paper.layout(input)
  const set = await paper.page.evaluate(() => {
    const s = document.querySelector('.page').style
    return ['--text-size', '--line-height', '--block-gap', '--scale'].map((k) => `${k}: ${s.getPropertyValue(k)};`).join(' ')
  })
  const look = await paper.page.evaluate(() => {
    const s = getComputedStyle(document.querySelector('.page'))
    return { background: s.background, font: s.fontFamily, color: s.color }
  })
  const margins = report.pages.map((p) => ['top', 'right', 'bottom', 'left'].map((k) => `${p.margins[k]}mm`).join(' '))
  const css = `${FONTS}
    @page { size: 210mm 297mm; margin: ${margins[0]}; }
    ${margins.slice(1).map((m, i) => (m === margins[0] ? '' : `@page :nth(${i + 2}) { margin: ${m}; }`)).join('\n')}
    ${FLAT_BASE}
    ${input.css.replace(/@page[^}]*}/g, '').replace(/@media[^}]*}\s*}/g, '')}
    .page { ${set} font-family: ${look.font}; color: ${look.color}; font-size: var(--text-size); line-height: var(--line-height); margin: 0 !important; padding: 0 !important; width: auto !important; height: auto !important; background: none !important; }
    #flow { zoom: var(--scale); }
    .entry, article, li, h1, h2, h3, .heading { break-inside: avoid; } h1, h2, h3, .heading, .bar { break-after: avoid; } p { orphans: 2; widows: 2; }`
  return { css, report }
}

async function runPaged(browser, html, css, timeout = 20000) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 1200 } })
  try {
    await page.setContent('<!doctype html><html><head></head><body></body></html>')
    await page.evaluate(() => (window.PagedConfig = { auto: false }))
    await page.evaluate(PAGED)
    const work = page.evaluate(
      async ([content, style]) => {
        const box = document.createElement('template')
        box.innerHTML = `<div class="page"><div id="flow">${content}</div></div>`
        box.content.querySelectorAll('script').forEach((e) => e.remove())
        const started = performance.now()
        await new Paged.Previewer().preview(box.content, [{ 'style.css': style }], document.body)
        return performance.now() - started
      },
      [html, css],
    )
    const ms = await Promise.race([work, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), timeout))])
    return { page, ms }
  } catch (e) {
    await page.close()
    throw e
  }
}

const judge = (f, allowed = '') => {
  const split = Object.entries(f.where).filter(([id, p]) => /^(job|project|school)-\d+$/.test(id) && p.length > 1).map(([id]) => id).join()
  return [
    f.wrong.length && `text lost or repeated: ${f.wrong.slice(0, 3).join(' ')}`,
    f.over.length && `past a margin: ${f.over[0]}`,
    f.lastHeadings.length && `lonely heading: ${f.lastHeadings[0]}`,
    split && split !== allowed && `split entries: ${split}`,
  ].filter(Boolean)
}

const browser = await chromium.launch()
const paper = await openPaper(browser)
const table = []
for (const f of fixtures())
  await t.guard(f.name, async () => {
    const { css, report } = await pagedCss(paper, f.input)
    const allowed = f.name === 'oversized-block' ? 'job-1' : ''
    const mine = await facts(paper.page, f.input.html)
    const own = []
    for (let i = 0; i < TIMES; i++) own.push(await paper.page.evaluate(async (x) => {
      const started = performance.now()
      await PaperShell.layout(document, x)
      return performance.now() - started
    }, f.input))
    const row = { fixture: f.name, own: { pages: report.pages.length, problems: judge(mine, allowed), ms: median(own) } }
    t.check(`own script: ${f.name} has no flow problem`, !row.own.problems.length, row.own.problems.join('; '))
    try {
      const times = []
      let last
      for (let i = 0; i < TIMES; i++) {
        if (last) await last.page.close()
        last = await runPaged(browser, f.input.html, css)
        times.push(last.ms)
      }
      const got = await facts(last.page, f.input.html, '.pagedjs_page', '.pagedjs_page_content')
      const pdf = await last.page.pdf({ preferCSSPageSize: true, printBackground: true })
      const pages = await readPdf(pdf)
      save(`paged-${f.name}.pdf`, pdf)
      for (const [i, el] of (await last.page.$$('.pagedjs_page')).entries()) save(`paged-${f.name}-${i + 1}.jpg`, await el.screenshot({ type: 'jpeg', quality: 80 }))
      await last.page.close()
      row.paged = { pages: got.pages, problems: judge(got, allowed), ms: median(times), pdfPages: pages.length }
    } catch (e) {
      row.paged = { failed: String(e.message).slice(0, 160) }
    }
    table.push(row)
    console.log(JSON.stringify(row))
  })

const sweep = { documents: RANDOM, failed: [], own: { bad: 0 }, paged: { bad: 0, crashed: 0, hangs: 0, textLost: 0, pastMargin: 0, lonelyHeading: 0 }, ownMs: [], pagedMs: [] }
for (let i = 1; i <= RANDOM; i++) {
  const input = random(i)
  const { css } = await pagedCss(paper, input)
  const traits = [input.html.includes('class="columns"') && 'columns', /--scale: (0|1\.)/.test(input.css) && 'scale', input.html.includes('break-before') && 'forced break', input.html.includes('card') && 'boxed'].filter(Boolean).join('+') || 'plain'
  const mine = await facts(paper.page, input.html)
  if (mine.wrong.length || mine.over.length || mine.lastHeadings.length) sweep.own.bad++
  sweep.ownMs.push(await paper.page.evaluate(async (x) => {
    const started = performance.now()
    await PaperShell.layout(document, x)
    return performance.now() - started
  }, input))
  // Its own browser: when Paged.js never comes back, the page cannot even be closed, only killed.
  const other = await chromium.launchServer()
  const guest = await chromium.connect(other.wsEndpoint())
  try {
    const { ms, f } = await Promise.race([
      runPaged(guest, input.html, css, 60000).then(async ({ page, ms }) => ({ ms, f: await facts(page, input.html, '.pagedjs_page', '.pagedjs_page_content') })),
      new Promise((_, no) => setTimeout(() => no(new Error('hangs')), 8000)),
    ])
    sweep.pagedMs.push(ms)
    if (f.wrong.length) sweep.paged.textLost++
    if (f.over.length) sweep.paged.pastMargin++
    if (f.lastHeadings.length) sweep.paged.lonelyHeading++
    if (f.wrong.length || f.over.length || f.lastHeadings.length) {
      sweep.paged.bad++
      sweep.failed.push(`${i} ${traits}: ${judge(f)[0]}`)
    }
  } catch (e) {
    sweep.failed.push(`${i} ${traits}: ${String(e.message).slice(0, 90)}`)
    if (e.message === 'hangs') sweep.paged.hangs++
    else sweep.paged.crashed++
    sweep.paged.bad++
  }
  await other.kill()
}
sweep.ownMs = median(sweep.ownMs)
sweep.pagedMs = median(sweep.pagedMs)
t.check(`own script: ${RANDOM} random documents without a flow problem`, sweep.own.bad === 0, String(sweep.own.bad))
const size = { ownKb: kb(source('src/paper-shell.js')), pagedKb: kb(source('node_modules/pagedjs/dist/paged.min.js')) }
console.log(JSON.stringify({ sweep, size }))
await browser.close()
t.done({ table, sweep, size })
process.exit()
