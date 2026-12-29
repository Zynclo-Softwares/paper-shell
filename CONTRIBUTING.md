# Contributing

Thank you for helping. Zynclo Softwares looks after this library and uses it in its own product, so a good fix here
helps many people.

## Before you write code

- **Bug:** open an issue with the HTML and CSS that shows it, what you expected, and what `report.note` says. The smallest
  example wins. Use made-up people, never a real resume.
- **New setting, block or message:** open an issue first and say what it is for. We may say no, and that is better to hear
  before the work.
- **Small fix** (typo, clear bug): go straight to a pull request.
- **Security** (a document can run a script, load an address or leave its frame): do not open an issue. See
  [SECURITY.md](SECURITY.md).

## Good places to start

These are real limits, checked against the code. Open an issue first, or write in the open one, so two people don't do
the same work.

**Small**

- **More example documents** in `examples/`: an invoice, a letter, a report. Copy the files of `examples/resume/` and
  look at yours with `node preview/serve.mjs examples`.
- **Notice a shape on top of text**, such as a timeline dot over a date. Today only text on text is an error, see
  `findOverlap` in `src/paper-shell.js`. It must stay quiet for a colour behind the text.
- **Notice faint text on a gradient.** `contrastOf` gives up when there is a picture or a gradient. The colours of a
  gradient are in the CSS, so they can be compared.

**Bigger**

- **Repeat the header row** when a table continues. The place is `cut` in `src/paper-shell.js`. The check for lost or
  repeated text in `layout` must know that this one repeat is meant.
- **US Letter paper.** The size is written in `LOCK_CSS`, in `src/playwright.mjs` and in `preview/preview.js`. A4 must stay
  the default and stay exact.
- **Split a table row that is taller than a sheet.** Today it is an error. `ATOMIC` holds `tr`, and `rowsOf` does not see
  table cells as side by side yet. Rows that fit on a sheet must still move whole.

Not a good start: other browsers. The page flow and the PDF are built and tested on Chromium only.

## Set up

You need Node 22 or newer and Bun.

```bash
bun install
bunx playwright install chromium
bun run test
node preview/serve.mjs            # look at the test documents
node preview/serve.mjs examples   # look at the documents for show
```

## What a pull request needs

1. **One change.** Two fixes are two pull requests.
2. **A test that fails without your change.** Page flow goes in `tests/b-page-flow.mjs`, the PDF in
   `tests/a-screen-vs-pdf.mjs`, settings and zoom in `tests/d-zoom-and-settings.mjs`. A new test document goes in
   `fixtures/make.mjs`. Docs and example documents need no test.
3. **All tests pass**, on your machine and in the pull request.
4. **The contract is right.** If a setting, block, message or function changes, change `docs/contract.md` in the same pull
   request.
5. **Pictures before and after**, if pages look different. `node tests/look.mjs` saves them in `out/look/`.
6. **Plain words** in code comments, messages and docs. Say why, not what.

## What we do not merge

- A dependency that the library needs to run. It stays one plain script.
- Anything that lets a document run scripts or load from the internet.
- Text that is lost, repeated, cut or past a margin without an error.
- An own text engine. Chromium does the text layout.
- Code you do not understand yourself. Using an AI is fine, but you answer for the result and for the questions about it.
- Files with a licence that does not fit MIT. Fonts must be under the SIL Open Font License.

## How we decide

A maintainer reads every pull request. We ask, in this order: is it safe, does it keep the promises in the README, is it
useful to others, is it simple? We may ask for changes or say no with a reason. Only maintainers merge and publish.

## Versions

- `0.x`: a change that can move lines or break a call raises the middle number, everything else the last one.
- A change that moves lines in existing documents is a breaking change, even if it is a fix. Say so in the pull request.

By opening a pull request you agree that your work is published under the [MIT licence](LICENSE) and that you may give it.
