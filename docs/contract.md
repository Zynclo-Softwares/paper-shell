# The contract

The short agreement between the library, the fixtures and the tests. If you change something here, change the code in
the same commit.

## 1. Paper

- Every sheet is exactly 210 x 297 mm. Nothing you write can change that.
- You write ONE continuous document. The library makes the sheets: `<section class="page" id="page-1">`, `page-2`, ...
- The blocks sit in the writing area of a sheet: the sheet minus its margins.

## 2. Settings

CSS variables. Set them on `.page` (all sheets) or `#page-2` (one sheet). Decimals are fine. A value outside the limits
is moved to the nearest limit and the report says so.

| Setting | Default | Limits |
|---|---|---|
| `--page-margin` (1 to 4 values), `--page-margin-top`, `-right`, `-bottom`, `-left` | 14mm | 5 to 40mm. Inside the page, `var(--page-margin)` is the left margin |
| `--text-size` | 10pt | 8.5 to 14pt |
| `--line-height` | 1.4 | 1.15 to 2 |
| `--block-gap` | 3.5mm | 0 to 12mm |
| `--scale` | 1 | 0.85 to 1.2, and never below 8pt text |

`--scale` resizes the content, never the sheet. No text may be smaller than 7pt on paper, whatever CSS made it so. Text in
almost the same colour as the flat colour behind it is an error too.

## 3. Blocks

A class name, or `data-block="..."` with the same word.

| Block | Page behaviour |
|---|---|
| `section` (or `<section>`) | May continue on the next sheet, between its entries |
| `heading` (or `<h1>` to `<h6>`) | Never last on a sheet: moves with what follows it |
| `entry` (or `<article>`) | Moves whole. Splits only if it is taller than a sheet |
| `bullets` (or `<ul>`, `<ol>`) | Splits between bullets, never inside one that fits on a sheet |
| `columns` | Side by side. `--columns: 60mm 1fr` sets the widths. Each column continues separately |
| `to-edge` | Its colour runs on to the paper's edge on every side where it touches the margin (a header band, a sidebar). A sidebar reaches the bottom of every sheet, also in your own flex or grid row. The text stays inside the margins |

Plain paragraphs split between lines, with at least 2 lines on each side. `break-before: page`, `break-after: page` and
`break-inside: avoid` work as in print CSS.

## 4. CSS for the sheet itself

| You write on `.page` / `#page-N` | What happens |
|---|---|
| `margin` | Becomes the page margins (same limits) |
| `background` | Fills the whole sheet, margins included |
| `font-size`, `line-height` | Become `--text-size`, `--line-height` |
| `width`, `height`, `padding`, `border`, `position`, `transform`, ... | Refused, with a message |

Refused everywhere: `vh`/`vw` units, `position: fixed` and `sticky`, `@page`, `@media`, `@import`. Scripts, event
handlers, frames and web addresses never run or load. A named font that was not supplied is an error, because another
computer would break the lines in other places.

## 5. JS API

One plain script, `src/paper-shell.js`. It defines `PaperShell`.

```js
PaperShell.shell                      // the empty HTML page to start from (blocks scripts and the network)
await PaperShell.layout(document, { html, css, fonts, pages })   // -> report. Call again to lay out again.
PaperShell.ruler(document)            // -> report, measured again on the finished sheets
PaperShell.note(report)               // -> the same facts as a few short lines
PaperShell.guides(document, true)     // faint margin line, for a look only
```

`fonts` is CSS with `@font-face` rules that hold the font files (`data:`). `pages` is the page limit.

Report: `{ ok, limit, pages: [{ n, fill, freeMm, extra, margins, columns }], overMm, messages: [{ level, code, page, text }] }`.
`level` is `error` (no PDF until fixed), `warn` or `info`.

For Node and Playwright, `src/playwright.mjs`: `const paper = await openPaper(browser)`, then `paper.layout(input)`,
`paper.look()` (images in memory, one per sheet) and `paper.pdf()` (throws while the report is not ok).

## 6. Fixtures

`fixtures/<name>/` holds `content.html`, `style.css` and `case.json`:

```json
{ "about": "one line", "pages": 2, "expect": { "ok": true, "pages": 2, "starts": { "2": "entry-4" }, "codes": [] } }
```

`starts` gives the id of the element whose text is the first on that sheet. `codes` lists messages that must appear.
Fonts for all fixtures are in `fixtures/fonts/`. All people in the fixtures are made up.

## 7. Tests

`tests/<letter>-<name>.mjs`. Each runs alone, reads only `src/` and `fixtures/`, and writes to its own `out/<letter>/`.
