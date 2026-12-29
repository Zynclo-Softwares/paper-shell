// node examples/print.mjs
// Prints examples/resume twice into out/examples/: paper-shell.pdf with this library, and plain.pdf with Chromium's own
// print. Same HTML, same CSS, same base styles, fonts and margins. Only the page breaks and "to-edge" are missing in
// the plain one. The pictures in the README show these two files.
import { readFileSync } from 'node:fs'
import { FONTS, output, withPaper } from '../tests/kit.mjs'

const read = (file) => readFileSync(new URL(`resume/${file}`, import.meta.url), 'utf8')
const input = { html: read('content.html'), css: read('style.css'), fonts: FONTS, ...JSON.parse(read('case.json')) }
const save = output('examples')

await withPaper(async (paper, browser) => {
  const report = await paper.layout(input)
  console.log(report.note)
  save('paper-shell.pdf', await paper.pdf())

  const base = await paper.page.evaluate(() => document.getElementById('ps-base').textContent)
  const plain = await browser.newPage()
  await plain.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><style>${FONTS}${base}${input.css}
    @page { size: A4; margin: 14mm 14mm 14mm 5mm; }
    body { margin: 0; }
    .page { --block-gap: 3.5mm; font-size: var(--text-size); line-height: var(--line-height); }
  </style><body><div class="page"><div class="page-area">${input.html}</div></div>`)
  await plain.evaluate(() => document.fonts.ready)
  save('plain.pdf', await plain.pdf({ preferCSSPageSize: true, printBackground: true }))
})
