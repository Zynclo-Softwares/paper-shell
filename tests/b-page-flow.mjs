// Test B: every page flow rule, on every fixture and on many random documents. All text present exactly once.
import { checks, facts, FONTS, fixtures, output, withPaper } from './kit.mjs'
import { random } from './random.mjs'

const RANDOM = Number(process.env.RANDOM_DOCS || 250)
const t = checks('b')
const save = output('b')

const lines = (page, id) =>
  page.evaluate((x) => [...document.querySelectorAll(`[id="${x}"]`)].map((e) => {
    const r = document.createRange()
    r.selectNodeContents(e)
    return new Set([...r.getClientRects()].map((c) => Math.round(c.top / 4))).size
  }), id)

await withPaper(async (paper) => {
  for (const f of fixtures())
    await t.guard(f.name, async () => {
      const report = await paper.layout(f.input)
      const got = await facts(paper.page, f.input.html)
      const e = f.expect
      const codes = report.messages.map((m) => m.code)
      t.check(`${f.name}: all text present exactly once`, !got.wrong.length, got.wrong.slice(0, 5).join(' '))
      t.check(`${f.name}: no text past a margin`, !got.over.length, got.over.slice(0, 3).join('; '))
      t.check(`${f.name}: no heading left at the bottom`, !got.lastHeadings.length, got.lastHeadings.join('; '))
      t.check(`${f.name}: ${e.pages} page(s), ok is ${e.ok}`, report.pages.length === e.pages && report.ok === e.ok, report.note)
      const split = Object.entries(got.where).filter(([id, p]) => /^(job|project|school)-\d+$/.test(id) && p.length > 1).map(([id]) => id)
      const allowed = f.name === 'oversized-block' ? 'job-1' : ''
      t.check(`${f.name}: entries stay whole`, split.join() === allowed, split.join())
      for (const [n, id] of Object.entries(e.starts || {})) t.check(`${f.name}: page ${n} starts with ${id}`, got.starts[n] === id, got.starts[n])
      for (const [n, m] of Object.entries(e.margins || {}))
        for (const [side, mm] of Object.entries(m)) t.check(`${f.name}: page ${n} ${side} margin is ${mm} mm`, report.pages[n - 1]?.margins[side] === mm, String(report.pages[n - 1]?.margins[side]))
      for (const code of e.codes || []) t.check(`${f.name}: says "${code}"`, codes.includes(code), codes.join(' '))
      if (!e.codes) t.check(`${f.name}: no complaints`, !codes.length, report.note)
    })

  await t.guard('split paragraphs', async () => {
    for (const [name, id] of [['oversized-block', 'long'], ['long-letter', 'p6']]) {
      await paper.layout(fixtures().find((x) => x.name === name).input)
      const n = await lines(paper.page, id)
      t.check(`${name}: #${id} splits between lines, 2 or more on each side`, n.length > 1 && n.every((x) => x >= 2), n.join(' + '))
    }
  })

  await t.guard('sidebar columns continue separately', async () => {
    await paper.layout(fixtures().find((x) => x.name === 'sidebar-two-pages').input)
    const cols = await paper.page.evaluate(() =>
      [...document.querySelectorAll('.columns')].map((c) => [...c.children].map((k) => ({ left: Math.round(k.getBoundingClientRect().left), text: k.textContent.replace(/\s+/g, ' ').trim() }))),
    )
    t.check('two columns on both sheets, in the same place', cols.length === 2 && cols.every((c) => c.length === 2) && cols[0][0].left === cols[1][0].left && cols[0][1].left === cols[1][1].left)
    t.check('the sidebar continues in the sidebar', /^Languages item 6|item/.test(cols[1][0].text) && /Interests/.test(cols[1][0].text) && !/Interests/.test(cols[1][1].text), cols[1][0].text.slice(0, 40))
    t.check('the main column continues in the main column', /Client Health Score/.test(cols[1][1].text) && !/Client Health/.test(cols[1][0].text))
  })

  await t.guard('unusual input', async () => {
    const run = async (html, css = '', pages = 1) => ({ r: await paper.layout({ html, css, fonts: FONTS, pages }), f: await facts(paper.page, html) })
    const empty = await run('')
    t.check('an empty document is one empty sheet', empty.r.pages.length === 1 && empty.r.pages[0].fill === 0)
    const text = await run('Just text, no tags')
    t.check('bare text works', !text.f.wrong.length && text.r.ok, text.r.note)
    const broken = await run('<div><p>one <b>two</div><li>three', '.a { color: ; } } .b { margin: 3mm }')
    t.check('broken HTML and CSS still give a sheet', !broken.f.wrong.length && broken.r.pages.length === 1)
    const own = await run('<section class="page" id="page-1"><p>first</p></section><section class="page" id="page-2"><p>second</p></section>', '', 2)
    t.check('sheets written by hand are merged, their page break is kept', own.r.pages.length === 2 && own.f.pages === 2 && !own.f.wrong.length)
    const tall = await run('<p>before</p><svg viewBox="0 0 10 20" style="height:400mm"><rect width="10" height="20"/></svg><p>after</p>', '', 5)
    t.check('a picture taller than a sheet is reported, nothing is lost', tall.r.messages.some((m) => m.code === 'block-too-tall') && !tall.r.ok && !tall.f.wrong.length, tall.r.note)
    const wide = await run('<p style="white-space:nowrap">' + 'wide words '.repeat(40) + '</p>')
    t.check('text past the right margin is an error in mm', wide.r.messages.some((m) => m.code === 'text-over-margin' && /right margin/.test(m.text)), wide.r.note)
    const small = await run('<p style="font-size:5pt">tiny</p>')
    t.check('text under 7pt is an error', small.r.messages.some((m) => m.code === 'text-small') && !small.r.ok)
    const hidden = await run('<div style="height:8mm;overflow:hidden"><p>one</p><p>two</p><p>three</p><p>four</p></div><p style="display:none">gone</p>')
    t.check('hidden and cut off text is an error', hidden.r.messages.filter((m) => m.code === 'text-hidden').length >= 2, hidden.r.note)
    const overlap = await run('<p>first line of text</p><p style="margin-top:-5mm">second line of text</p>')
    t.check('text on top of text is an error', overlap.r.messages.some((m) => m.code === 'text-overlap'), overlap.r.note)
    const tallBox = await run('<div class="columns"><aside style="background:#234;color:#fff;min-height:297mm;padding:5mm"><p>side</p></aside><main><p>main</p></main></div>')
    t.check('a coloured column with min-height makes no extra sheet', tallBox.r.ok && tallBox.r.pages.length === 1, tallBox.r.note)
    t.check('a coloured column that stops at the margin gets advice', tallBox.r.messages.some((m) => m.code === 'colour-edge' && /to-edge/.test(m.text)), tallBox.r.note)
    const band = await run('<header class="to-edge" style="background:#234;color:#fff;padding:0 0 6mm"><h1>Name</h1></header><div class="columns"><aside class="to-edge" style="background:#dee"><p>side</p></aside><main>' + '<p>main text</p>'.repeat(120) + '</main></div>', '.page { --page-margin: 15mm 12mm }', 3)
    const strips = await paper.page.evaluate(() => [...document.querySelectorAll('.page')].map((p) => {
      const o = p.getBoundingClientRect()
      return [...p.querySelectorAll('.ps-edge')].map((e) => {
        const r = e.getBoundingClientRect()
        return { left: r.left - o.left, top: r.top - o.top, right: o.right - r.right, bottom: o.bottom - r.bottom, colour: getComputedStyle(e).backgroundColor }
      })
    }))
    const zero = (...v) => v.every((x) => Math.abs(x) < 0.5)
    const top = strips[0].find((x) => x.colour === 'rgb(34, 51, 68)')
    const sides = strips.map((p) => p.find((x) => x.colour === 'rgb(221, 238, 238)'))
    t.check('to-edge: a header band reaches the top, left and right edge', top && zero(top.left, top.top, top.right) && top.bottom > 500, JSON.stringify(strips[0]))
    t.check('to-edge: a sidebar reaches the left and bottom edge, and the top edge on page 2', strips.length > 1 && sides.every((x) => x && zero(x.left) && x.right > 300) && zero(sides[0].bottom, sides[1].top) && sides[0].top > 60, JSON.stringify(sides))
    t.check('to-edge: the text stays inside the margins', !band.f.over.length && !band.f.wrong.length && band.r.ok, band.r.note)
    const plainBand = await run('<header style="background:#234;color:#fff;padding:6mm"><h1>Name</h1></header><p>text</p>')
    t.check('a header band that stops at the margin gets advice', plainBand.r.ok && plainBand.r.messages.some((m) => m.code === 'colour-edge'), plainBand.r.note)
    t.check('a band with to-edge gets no advice', !band.r.messages.some((m) => m.code === 'colour-edge'), band.r.note)
    const long = 'many words that fill the whole line of this column '.repeat(6)
    const touch = await run(`<div class="columns"><main><p style="text-align:justify">${long}</p></main><aside><p>${long}</p></aside></div>`, '.columns { --columns: 1fr 1fr; --column-gap: 0mm }')
    t.check('columns whose text touches are an error', !touch.r.ok && touch.r.messages.some((m) => m.code === 'columns-touch'), touch.r.note)
    const apart = await run(`<div class="columns"><main><p style="text-align:justify">${long}</p></main><aside><p>${long}</p></aside></div>`, '.columns { --columns: 1fr 1fr; --column-gap: 6mm }')
    t.check('columns with a gap are fine', apart.r.ok, apart.r.note)
    const leaves = await run('<div class="columns"><aside><p style="white-space:nowrap">a.very.long.address@example.com</p></aside><main><p style="padding-left:40mm">main</p></main></div>', '.columns { --columns: 30mm 1fr }')
    t.check('text that runs out of its column is an error', !leaves.r.ok && leaves.r.messages.some((m) => m.code === 'text-out-of-column'), leaves.r.note)
    const ownRow = (aside) => `<div style="display:flex"><aside class="to-edge" style="flex:0 0 50mm;min-width:0;background:#234;color:#fff">${aside}</aside><main style="flex:1">${'<p>main text</p>'.repeat(70)}</main></div>`
    const row = await run(ownRow('<p>side</p>'), '', 3)
    const gaps = await paper.page.evaluate(() => [...document.querySelectorAll('.page')].map((p) => Math.max(0, ...[...p.querySelectorAll('.ps-edge')].map((e) => p.getBoundingClientRect().bottom - e.getBoundingClientRect().bottom))))
    t.check('to-edge: a sidebar in a self-made flex row reaches the bottom edge of every sheet', row.r.ok && gaps.length > 1 && gaps.every((g) => g < 0.5) && !row.f.wrong.length, JSON.stringify(gaps))
    const rowOut = await run(ownRow('<p style="white-space:nowrap">a.very.very.long.address.that.does.not.fit@example.com</p>'), '', 3)
    t.check('text that leaves a self-made sidebar is an error', rowOut.r.messages.some((m) => m.code === 'text-out-of-column'), rowOut.r.note)
    for (const display of ['flex', 'grid']) {
      await run(`<ul style="display:${display};grid-template-columns:1fr 1fr 1fr"><li>one</li><li>two</li><li>three</li></ul>`)
      const tops = await paper.page.evaluate(() => [...document.querySelectorAll('li')].map((x) => x.getBoundingClientRect().top))
      t.check(`list items side by side (${display}) stand on one line`, tops.length === 3 && Math.max(...tops) - Math.min(...tops) < 0.1, JSON.stringify(tops))
    }
    const almost = await run('<div style="padding-right:14mm"><header style="background:#234;color:#fff;padding:6mm"><h1>Name</h1></header></div><p>text</p>')
    t.check('a header band that is not quite full width gets advice too', almost.r.messages.some((m) => m.code === 'colour-edge'), almost.r.note)
    await run('<div class="box" id="four">text</div>', '.page { --page-margin: 11mm 12mm 13mm 14mm } .box { padding: 3mm var(--page-margin) }')
    const four = await paper.page.evaluate(() => { const s = getComputedStyle(document.querySelector('.box')); const p = getComputedStyle(document.querySelector('.page')); return [s.paddingLeft, p.paddingTop, p.paddingRight, p.paddingBottom, p.paddingLeft].map((x) => Math.round((parseFloat(x) / 96) * 25.4 * 10) / 10) })
    t.check('var(--page-margin) in a padding works with four margins', JSON.stringify(four) === '[14,11,12,13,14]', JSON.stringify(four))
    const faint = await run('<p style="color:#fdfdfd">white on white</p><div style="background:#234"><p style="color:#fff">white on dark</p></div>')
    t.check('text in the colour of its background is an error', faint.r.messages.filter((m) => m.code === 'text-faint').length === 1, faint.r.note)
    const font = await run('<p style="font-family: Helvetica Neue, Arial">text</p>')
    t.check('a font that was not supplied is an error', font.r.messages.some((m) => m.code === 'font-missing') && !font.r.ok, font.r.note)
    const after = await run('<p style="break-after:page">one</p><p>two</p>', '', 2)
    t.check('break-after: page works', after.r.pages.length === 2 && !after.f.wrong.length)
    const numbers = await run(`<ol>${Array.from({ length: 90 }, (_, i) => `<li>step ${i + 1}</li>`).join('')}</ol>`, '', 3)
    const start = await paper.page.evaluate(() => [...document.querySelectorAll('ol')].map((o) => [o.start, o.querySelector('li').textContent]))
    t.check('a numbered list keeps counting on the next sheet', numbers.r.pages.length > 1 && start.every(([s, x]) => x === `step ${s}`), JSON.stringify(start))
    const table = await run(`<table><thead><tr><th>Head A</th><th>Head B</th></tr></thead><tbody>${Array.from({ length: 80 }, (_, i) => `<tr><td>row ${i + 1}</td><td>two<br>lines</td></tr>`).join('')}</tbody></table>`, '', 5)
    const cut = await paper.page.evaluate(() => document.querySelectorAll('tr[data-ps-cont]').length)
    t.check('a long table splits between rows', table.r.pages.length > 1 && table.r.ok && cut === 0 && !table.f.wrong.length && !table.f.over.length, table.r.note)
    const news = await run(`<p>${'before '.repeat(900)}</p><div style="columns:2"><p>${'column words '.repeat(250)}</p></div>`, '', 3)
    t.check('CSS multi-column text moves whole', news.r.ok && news.r.pages.length === 2 && !news.f.wrong.length && !news.f.over.length, news.r.note)
    const again = await paper.layout(fixtures()[0].input)
    t.check('the same page can be laid out again', again.pages.length === fixtures()[0].expect.pages)
  })

  const bad = []
  let sheets = 0
  let wideWords = 0
  for (let i = Number(process.env.ONLY || 1); i <= (Number(process.env.ONLY) || RANDOM); i++) {
    const input = random(i)
    try {
      const r = await paper.layout(input)
      const f = await facts(paper.page, input.html)
      sheets += r.pages.length
      // A random word that is too long for a narrow column is reported rightly. It is no page flow problem.
      const errors = r.messages.filter((m) => m.level === 'error' && m.code !== 'text-out-of-column')
      if (r.messages.some((m) => m.code === 'text-out-of-column')) wideWords++
      const blank = r.pages.filter((p) => p.fill <= 0).length
      if (process.env.ONLY) (await paper.look()).forEach((image, k) => save(`random-${i}-${k + 1}.jpg`, image))
      if (f.wrong.length || f.over.length || f.lastHeadings.length || errors.length || blank) bad.push({ i, wrong: f.wrong.slice(0, 4), over: f.over.slice(0, 2), headings: f.lastHeadings, errors: errors.map((x) => x.text), blank })
    } catch (e) {
      bad.push({ i, crash: String(e).slice(0, 200) })
    }
  }
  save('random-failures.json', bad)
  t.check(`${RANDOM} random documents (${sheets} sheets): nothing lost, nothing past a margin, no lonely heading, no blank sheet (${wideWords} rightly reported for a word wider than its column)`, !bad.length, `${bad.length} bad: ${JSON.stringify(bad.slice(0, 4))}`)
})
t.done({ randomDocs: RANDOM })
