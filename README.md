# paper-shell

Real, strict A4 pages from ordinary HTML, in Chromium.

Think of the page view in Word, but the content is HTML and CSS. You write one continuous document. The library puts it
on A4 sheets, moves what does not fit to the next sheet, and tells you in millimetres what is wrong. The picture on
screen and the PDF come from the same finished sheets, so a line can't move between them.

One plain script, no dependencies. It uses Chromium's own text layout, not an own text engine.

## Try it

```bash
bun install
node preview/serve.mjs            # http://127.0.0.1:4477, shows the example documents
node preview/serve.mjs my-folder  # shows your own (see "Fixtures" in docs/contract.md for the files)
```

## Use it

```bash
npm install paper-shell playwright
npx playwright install chromium
```

```js
import { chromium } from 'playwright'
import { openPaper } from 'paper-shell'

const paper = await openPaper(await chromium.launch())
const report = await paper.layout({ html, css, fonts, pages: 1 })
console.log(report.note)            // "Page 1: 96% full, 10.4 mm free."
const images = await paper.look()   // one picture per sheet, in memory, with a faint margin line
const pdf = await paper.pdf()       // refused while something does not fit
```

```html
<header class="to-edge"><h1>Nora Vale</h1></header>
<div class="columns">
  <aside>...</aside>
  <main>
    <section class="section">
      <h2 class="heading">Experience</h2>
      <article class="entry">... <ul class="bullets">...</ul></article>
    </section>
  </main>
</div>
```

```css
.page { --page-margin: 14mm 16mm; --text-size: 10pt; --block-gap: 3.5mm; }
#page-2 { --page-margin-top: 18.5mm; }
.columns { --columns: 58mm 1fr; }
```

In a browser tab, use `src/paper-shell.js` directly: put `PaperShell.shell` in an iframe with
`sandbox="allow-same-origin"` and call `PaperShell.layout(iframe.contentDocument, input)`. `preview/` does exactly that.

All settings, blocks, messages and the API are in [docs/contract.md](docs/contract.md).

## What it promises

- Every sheet is 210 x 297 mm, in the PDF too.
- An entry moves whole. A heading moves with what follows it. A block taller than a sheet splits between lines or
  bullets. Side-by-side columns continue separately.
- No text is lost, repeated, hidden, too small to read or past a margin without an error.
- Scripts and web addresses in the document never run or load.

## Limits

- Chromium only. A4 only.
- Fonts must be supplied as files. A font of the computer is an error, because another computer would break the lines in
  other places.
- Table rows, pictures and CSS multi-column text move whole, they do not split. A table that continues does not repeat
  its header row.
- Selectors such as `:first-child` or `:nth-child` can match again after a break, because the part on the next sheet is a
  new element. An `id` on a block that was split is there twice.
- The faint text check only knows flat colours, not text on a gradient or a picture.
- Text on top of text is an error, but a shape on top of text (a timeline dot over a date) is not noticed.
- The page break check looks one block ahead. It does not try to balance how full the sheets are.

## Tests

Each test runs alone, in any order, and writes to its own `out/<letter>/`.

| Test | What it shows |
|---|---|
| `node tests/a-screen-vs-pdf.mjs` | The PDF is the screen: same lines, same places, exact millimetres, links work |
| `node tests/b-page-flow.mjs` | Every flow rule, on the fixtures and on random documents (`RANDOM_DOCS=1500` for more) |
| `node tests/c-paged-js.mjs` | This flow script against Paged.js 0.5.0 |
| `node tests/d-zoom-and-settings.mjs` | Zoom, window and screen move no line. Settings do what they say. The preview |
| `node tests/e-speed.mjs` | Time for a look and for a PDF |
| `node tests/look.mjs` | Not a test: saves pictures of all fixtures to `out/look/` |

`node fixtures/make.mjs` writes the fixtures again. Everyone in them is made up. Their fonts use the SIL Open Font
License 1.1.

## Help

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) says what we merge.

## Licence

MIT
