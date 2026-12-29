# paper-shell

[![npm](https://img.shields.io/npm/v/paper-shell)](https://www.npmjs.com/package/paper-shell)
[![Test](https://github.com/Zynclo-Softwares/paper-shell/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/Zynclo-Softwares/paper-shell/actions/workflows/test.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-blue)](https://github.com/Zynclo-Softwares/paper-shell/blob/main/LICENSE)

**Turns HTML and CSS into real A4 pages, with the same breaks on screen and in the PDF.**

![On the left, one HTML document with a heading, an entry and two columns. On the right, the two finished A4 pages of a resume made from it.](https://raw.githubusercontent.com/Zynclo-Softwares/paper-shell/main/.github/images/pages.png)

Think of the page view in Word, but the content is HTML and CSS. You write one continuous document. The library puts it
on A4 sheets, moves what does not fit to the next sheet, and tells you in millimetres what is wrong. Good for resumes,
letters and short reports.

It is one plain script with no dependencies. Chromium does the text layout.

## Install

```bash
npm install paper-shell playwright
npx playwright install chromium
```

## First PDF

Save this as `first.mjs` and run `node first.mjs`. It writes `first.pdf`.

```js
import { writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { openPaper } from 'paper-shell'

const html = `
  <h1>Nora Vale</h1>
  <section>
    <h2>Experience</h2>
    <article>
      <h3>Web Developer, Harbour Tide Systems</h3>
      <ul>
        <li>Rebuilt the booking page, so the front desk answers in one step.</li>
        <li>Wrote the tests that run on every change.</li>
      </ul>
    </article>
  </section>`

const css = `
  .page { --page-margin: 18mm 20mm; --text-size: 11pt; }
  h1, h2 { color: #12454d; }`

const browser = await chromium.launch()
const paper = await openPaper(browser)
const report = await paper.layout({ html, css, pages: 1 }) // pages: how many sheets are allowed
console.log(report.note)
await writeFile('first.pdf', await paper.pdf()) // throws while something does not fit
await browser.close()
```

The note says how full the page is. The numbers depend on the font of your computer:

```text
Pages: 1 of 1 allowed.
Page 1: 17% full, 216.5 mm free.
Note: The font "sans-serif" is not one of the supplied fonts, so lines can break differently on another computer.
```

### Add your fonts

The last line is there because no font was supplied. Give the font as a file and every computer breaks the lines in the
same places. For example, with `npm install @fontsource/lato`:

```js
import { readFile } from 'node:fs/promises'

const lato = await readFile('node_modules/@fontsource/lato/files/lato-latin-400-normal.woff2', 'base64')
const fonts = `@font-face { font-family: Lato; src: url(data:font/woff2;base64,${lato}); }`
const css = `.page { font-family: Lato; }`
const report = await paper.layout({ html, css, fonts, pages: 1 })
```

### More

- `await paper.look()` gives one picture per sheet, in memory, with a faint margin line.
- `<div class="columns">` puts blocks side by side. `class="to-edge"` takes a sidebar's colour to the paper's edge.
- In a browser tab, use `src/paper-shell.js` directly: put `PaperShell.shell` in an iframe with
  `sandbox="allow-same-origin"` and call `PaperShell.layout(iframe.contentDocument, input)`. `preview/` does exactly that.

All settings, blocks, messages and the API are in [docs/contract.md](https://github.com/Zynclo-Softwares/paper-shell/blob/main/docs/contract.md).

## What it does with a page break

![The same resume printed twice. Plain print leaves the heading and the first lines of an entry on page 1 and the rest on page 2. paper-shell moves the heading and the whole entry to page 2.](https://raw.githubusercontent.com/Zynclo-Softwares/paper-shell/main/.github/images/breaks.png)

Both sides are real output from the same HTML, CSS, fonts and margins. In a clone, `bun install` and
`node examples/print.mjs` make both PDFs. Break rules in your own print CSS can fix this break too. paper-shell has these
rules built in, shows the pages before you print, and says what does not fit.

## See it live

The preview is not in the npm package, so this needs a clone. It runs with Node alone:

```bash
git clone https://github.com/Zynclo-Softwares/paper-shell.git
cd paper-shell
node preview/serve.mjs examples   # http://127.0.0.1:4477, the resume from the pictures
node preview/serve.mjs            # the test documents
node preview/serve.mjs my-folder  # your own, see "Fixtures" in docs/contract.md for the files
```

## What it promises

- Every sheet is 210 x 297 mm, in the PDF too.
- An entry moves whole. A heading moves with what follows it. A block taller than a sheet splits between lines or
  bullets. Side-by-side columns continue separately.
- No text is lost, repeated, hidden, too small to read or past a margin without an error.
- Scripts and web addresses in the document never run or load.

## Limits

- Chromium only. A4 only.
- Fonts must be supplied as files. A named font of the computer is an error, because another computer would break the
  lines in other places.
- Table rows, pictures and CSS multi-column text move whole, they do not split. One that is taller than a sheet is an
  error. A table that continues does not repeat its header row.
- Selectors such as `:first-child` or `:nth-child` can match again after a break, because the part on the next sheet is a
  new element. An `id` on a block that was split is there twice.
- The faint text check only knows flat colours, not text on a gradient or a picture.
- Text on top of text is an error, but a shape on top of text (a timeline dot over a date) is not noticed.
- The page break check looks one block ahead. It does not try to balance how full the sheets are.

## Help

Bug reports, ideas and pull requests are welcome. [Good places to start](https://github.com/Zynclo-Softwares/paper-shell/blob/main/CONTRIBUTING.md#good-places-to-start) lists
real gaps with the place in the code, and [CONTRIBUTING.md](https://github.com/Zynclo-Softwares/paper-shell/blob/main/CONTRIBUTING.md) says what we merge.

Each test runs alone, in any order, and writes to its own `out/<letter>/`. `bun run test` runs a, b and d.

| Test | What it shows |
|---|---|
| `node tests/a-screen-vs-pdf.mjs` | The PDF is the screen: same lines, same places, exact millimetres, links work |
| `node tests/b-page-flow.mjs` | Every flow rule, on the fixtures and on random documents (`RANDOM_DOCS=1500` for more) |
| `node tests/c-paged-js.mjs` | This flow script against Paged.js 0.5.0 |
| `node tests/d-zoom-and-settings.mjs` | Zoom, window and screen move no line. Settings do what they say. The preview |
| `node tests/e-speed.mjs` | Time for a look and for a PDF |
| `node tests/look.mjs` | Not a test: saves pictures of all fixtures to `out/look/` |

`node fixtures/make.mjs` writes the fixtures again. Everyone in the fixtures and examples is made up. Their fonts use the
SIL Open Font License 1.1.

## Licence

[MIT](https://github.com/Zynclo-Softwares/paper-shell/blob/main/LICENSE)
