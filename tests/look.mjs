// Not a test: lays out every fixture (or the named one) and saves the pictures to out/look/ for a person to check.
import { fixtures, output, withPaper } from './kit.mjs'

const save = output('look')
await withPaper(async (paper) => {
  for (const f of fixtures()) {
    if (process.argv[2] && !f.name.includes(process.argv[2])) continue
    try {
      const report = await paper.layout(f.input)
      console.log(`== ${f.name}\n${report.note}`)
      ;(await paper.look()).forEach((image, i) => save(`${f.name}-${i + 1}.jpg`, image))
    } catch (e) {
      console.log(`== ${f.name} FAILED ${e.message}`)
    }
  }
})
