// Random documents: the same number always gives the same document.
import { FONTS } from './kit.mjs'

export function random(seed) {
  let s = seed * 7919 + 17
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1))
  const pick = (list) => list[int(0, list.length - 1)]
  let n = 0
  const word = () => pick(['harbour', 'of', 'timetable', 'the', 'small', 'international', 'and', 'ferry', 'a', 'report', 'workshop', 'to'])
  const say = (k) => `${Array.from({ length: k }, word).join(' ')} w${++n}`
  const list = (k) => `<${pick(['ul', 'ol'])}>${Array.from({ length: k }, () => `<li>${say(int(3, 28))}</li>`).join('')}</${'ul'}>`.replace(/<ol>(.*)<\/ul>/s, '<ol>$1</ol>')
  const entry = (id) => `<article class="entry${rnd() < 0.15 ? ' card' : ''}" id="e${id}"><div class="row"><b>${say(2)}</b><i>${say(1)}</i></div>${rnd() < 0.5 ? `<div>${say(4)}</div>` : ''}${list(rnd() < 0.04 ? int(50, 80) : int(1, 7))}</article>`
  let ids = 0
  const section = () => {
    const force = rnd() < 0.06 ? ' style="break-before:page"' : ''
    const title = pick([`<h2>${say(1)}</h2>`, `<div class="heading">${say(2)}</div>`, `<div class="bar"><h3>${say(1)}</h3><hr></div>`])
    const kinds = [
      () => Array.from({ length: int(1, 5) }, () => entry(ids++)).join(''),
      () => `<p>${say(int(20, 220))}</p>`,
      () => `<ul class="chips">${Array.from({ length: int(4, 40) }, () => `<li>${say(1)}</li>`).join('')}</ul>`,
      () => `<div class="card"><p>${say(int(10, 60))}</p>${list(int(1, 6))}</div>`,
      () => `<div>${say(int(5, 20))}<p>${say(int(10, 40))}</p>${say(int(3, 9))} <b>${say(2)}</b></div>`,
    ]
    return `<section class="section"${force}>${title}${pick(kinds)()}</section>`
  }
  const sections = (k) => Array.from({ length: k }, section).join('\n')
  const twoColumns = rnd() < 0.35
  const body = twoColumns
    ? `${rnd() < 0.5 ? `<header><h1>${say(2)}</h1></header>` : ''}<div class="columns"><aside class="side">${sections(int(1, 6)).replaceAll('break-before:page', '')}</aside><main>${sections(int(2, 8)).replaceAll('break-before:page', '')}</main></div>${rnd() < 0.3 ? `<footer><p>${say(9)}</p></footer>` : ''}`
    : `<header><h1>${say(2)}</h1><p>${say(8)}</p></header>${sections(int(2, 12))}`
  const css = `.page { --page-margin: ${int(8, 24)}mm ${10 + rnd() * 12}mm; --text-size: ${8.5 + rnd() * 4}pt; --line-height: ${1.2 + rnd() * 0.5}; --block-gap: ${rnd() * 7}mm; --scale: ${pick([1, 1, 1, 0.95, 1.1])}; font-family: ${pick(["'Source Sans 3'", "'Source Serif 4'", "'Lato'"])}; }
    #page-2 { --page-margin-top: ${int(6, 35)}mm; --page-margin-left: ${10 + rnd() * 12}mm }
    .columns { --columns: ${pick(['60mm 1fr', '1fr 1fr', '1fr 55mm'])}; --column-gap: 7mm; } .side { ${pick(['', 'background: #dde; padding: 5mm;', 'padding: 4mm 2mm;'])} }
    .card { border: 1px solid #888; padding: 3.5mm; background: #f5f5f5 } .row { display: flex; justify-content: space-between; gap: 4mm }
    .chips { display: flex; flex-wrap: wrap; gap: 2mm; list-style: none; padding: 0 } p { text-align: ${pick(['left', 'justify'])} }`
  return { html: body, css, fonts: FONTS, pages: 40 }
}

