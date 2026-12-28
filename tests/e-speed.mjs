// Test E: how long one look and one PDF take, on a warm browser.
import { checks, fixtures, output, withPaper } from './kit.mjs'

const TIMES = 15
const t = checks('e')
const middle = (list) => Math.round([...list].sort((a, b) => a - b)[list.length >> 1])
const table = []
await withPaper(async (paper) => {
  await paper.layout(fixtures()[0].input)
  await paper.look()
  for (const f of fixtures().filter((x) => x.name !== 'refused-css'))
    await t.guard(f.name, async () => {
      const layout = []
      const look = []
      const pdf = []
      let bytes = 0
      for (let i = 0; i < TIMES; i++) {
        let at = performance.now()
        const report = await paper.layout(f.input)
        layout.push(performance.now() - at)
        at = performance.now()
        bytes = (await paper.look()).reduce((n, b) => n + b.length, 0)
        look.push(performance.now() - at)
        if (report.ok) {
          at = performance.now()
          await paper.pdf()
          pdf.push(performance.now() - at)
        }
      }
      const row = { fixture: f.name, layoutMs: middle(layout), pictureMs: middle(look), lookMs: middle(layout) + middle(look), pdfMs: pdf.length ? middle(pdf) : null, imageKb: Math.round(bytes / 1024) }
      table.push(row)
      console.log(JSON.stringify(row))
      t.check(`${f.name}: a look takes under half a second`, row.lookMs < 500, `${row.lookMs} ms`)
    })
})
output('e')('table.json', table)
t.done({ table })
