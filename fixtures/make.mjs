// Writes the fixtures. Everyone in here is made up. Run: node fixtures/make.mjs
import { mkdirSync, writeFileSync } from 'node:fs'

const here = new URL('./', import.meta.url)
const verbs = ['Rebuilt', 'Planned', 'Wrote', 'Tested', 'Moved', 'Designed', 'Measured', 'Fixed', 'Led', 'Documented', 'Trained', 'Shipped']
const things = ['the booking page', 'a stock report', 'the nightly import', 'the search filter', 'the volunteer rota', 'an onboarding guide', 'the payment form', 'a sensor dashboard', 'the loan tracker', 'the release checklist', 'the map view', 'the archive tool']
const ends = ['so the front desk answers in one step instead of four', 'for 14 branches, with plain error messages', 'and cut the weekly clean-up from two hours to ten minutes', 'after sitting with six users for a morning', 'with tests that run on every change', 'and handed it over with a one page guide', 'while the old version kept running', 'so new staff can use it on their first day']
let seed = 0
const bullet = () => {
  const i = seed++
  return `${verbs[i % 12]} ${things[(i * 5 + 3) % 12]} ${ends[(i * 3 + 1) % 8]}, item ${i + 1}`
}
const bullets = (n) => `<ul class="bullets">\n${Array.from({ length: n }, () => `    <li>${bullet()}</li>`).join('\n')}\n  </ul>`
const entry = (id, role, place, dates, n) =>
  `<article class="entry" id="${id}">\n  <div class="row"><strong>${role}</strong><span class="dates">${dates}</span></div>\n  <div class="place">${place}</div>\n  ${bullets(n)}\n</article>`
const section = (id, title, ...inner) => `<section class="section" id="${id}">\n<h2 class="heading" id="${id}-title">${title}</h2>\n${inner.join('\n')}\n</section>`
const header = (name, line, mail) =>
  `<header class="top" id="top">\n<h1>${name}</h1>\n<p class="line">${line}</p>\n<p class="contact"><a href="mailto:${mail}">${mail}</a> | <a href="https://example.com/${mail.split('@')[0]}">example.com/${mail.split('@')[0]}</a> | Ottawa, ON</p>\n</header>`
const skills = (id, title, list) => section(id, title, `<ul class="chips">${list.map((s) => `<li>${s}</li>`).join('')}</ul>`)
const jobs = [
  ['Field Software Developer', 'Harbour Tide Systems, Halifax', '2023 to now'],
  ['Web Developer', 'Pinecone Library Network, Ottawa', '2020 to 2023'],
  ['Junior Developer', 'Quarry Street Clinic, Kingston', '2018 to 2020'],
  ['Support Analyst', 'Bluebell Transit, Toronto', '2016 to 2018'],
  ['Lab Assistant', 'Maple Fork College, Guelph', '2014 to 2016'],
  ['Volunteer Coordinator', 'Lantern Food Bank, Guelph', '2012 to 2014'],
  ['Night Editor', 'The Small Gazette, Barrie', '2010 to 2012'],
]
const entries = (prefix, from, counts) => counts.map((n, i) => entry(`${prefix}-${i + 1}`, ...jobs[(from + i) % jobs.length], n))

const plain = `
.page { --page-margin: 14mm 15.5mm; font-family: 'Source Sans 3', sans-serif; color: #1d2230; }
h1 { font-size: 25pt; line-height: 1.1; color: #7a1f33; letter-spacing: .02em; }
.line { font-size: 11.5pt; color: #4b5163; }
.contact { font-size: 9.5pt; color: #4b5163; }
.contact a { color: #1a56db; }
.heading { font-size: 11.5pt; letter-spacing: .12em; text-transform: uppercase; color: #7a1f33; border-bottom: .4mm solid #7a1f33; padding-bottom: .8mm; }
.row { display: flex; justify-content: space-between; }
.dates { color: #7a1f33; font-weight: 600; }
.place { font-style: italic; color: #4b5163; }
.chips { display: flex; flex-wrap: wrap; gap: 1.5mm 6mm; list-style: none; padding: 0; }
.chips li { margin: 0; }
`
const serif = plain.replace("'Source Sans 3', sans-serif", "'Source Serif 4', serif")
const sidebar = `
/* The sidebar colour belongs to the sheet, so it reaches the edges on every page. The text stays inside the margins. */
.page { --page-margin: 13mm 13mm 13mm 12mm; background: linear-gradient(90deg, #1f2a44 0 66mm, #fff 66mm); font-family: 'Lato', sans-serif; --text-size: 9.5pt; }
#page-2 { --page-margin-top: 18.5mm; }
.columns { --columns: 47mm 1fr; --column-gap: 16mm; }
.side { color: #e8ecf6; }
.side .heading { color: #fff; border-color: #6d7fae; }
h1 { font-family: 'Montserrat', sans-serif; font-size: 25pt; line-height: 1.12; color: #1f2a44; }
.line { color: #4a6fb5; font-weight: 700; letter-spacing: .1em; }
.heading { font-family: 'Montserrat', sans-serif; font-size: 11pt; letter-spacing: .1em; text-transform: uppercase; color: #1f2a44; border-bottom: .5mm solid #1f2a44; padding-bottom: .8mm; }
.row { display: flex; justify-content: space-between; }
.dates { color: #4a6fb5; font-weight: 700; }
.place { font-style: italic; color: #555; }
`
const paragraph = (from, n) =>
  Array.from({ length: n }, (_, i) => `Sentence ${from + i} explains, in ordinary words, how the small team at Harbour Tide kept the ferry timetable correct while the harbour was being rebuilt.`).join(' ')
const degree = (years) => entry('school-1', 'BSc Computer Science', 'Maple Fork College', years, 1)

const out = {
  'one-page': {
    about: 'A normal one page resume that fits.',
    pages: 1,
    expect: { ok: true, pages: 1 },
    css: plain,
    html: () => [
      header('Nora Vale', 'Software developer for small public services', 'nora.vale@example.com'),
      skills('skills', 'Skills', ['TypeScript', 'Python', 'PostgreSQL', 'Accessibility', 'Playwright', 'Technical writing', 'Docker', 'Linux']),
      section('work', 'Experience', ...entries('job', 0, [5, 4, 4])),
      section('school', 'Education', degree('2014 to 2018')),
      section('projects', 'Projects', entry('project-1', 'Tide Clock', 'Open source', '2022', 2), entry('project-2', 'Shelf Finder', 'Open source', '2021', 2)),
    ],
  },
  'two-pages': {
    about: 'A two page resume. An entry that does not fit moves whole.',
    pages: 2,
    expect: { ok: true, pages: 2 },
    css: serif,
    html: () => [
      header('Omar Lindqvist', 'Engineering lead', 'omar.lindqvist@example.com'),
      section('summary', 'Summary', `<p>${paragraph(1, 2)}</p>`),
      section('work', 'Experience', ...entries('job', 0, [6, 5, 5, 5, 4, 4])),
      section('projects', 'Projects', entry('project-1', 'Tide Clock', 'Open source', '2022', 3), entry('project-2', 'Shelf Finder', 'Open source', '2021', 3)),
      section('school', 'Education', degree('2006 to 2010')),
    ],
  },
  'heading-at-bottom': {
    about: 'The Projects heading would be the last line of page 1. It must move with its first entry.',
    pages: 2,
    expect: { ok: true, pages: 2, starts: { 2: 'projects-title' } },
    css: plain,
    html: () => [
      header('Ines Holloway', 'Data analyst', 'ines.holloway@example.com'),
      section('work', 'Experience', ...entries('job', 1, [6, 6, 6, 6, 6])),
      section('projects', 'Projects', entry('project-1', 'Rain Atlas', 'Open source', '2022', 4), entry('project-2', 'Seed Swap', 'Open source', '2021', 4)),
    ],
  },
  'oversized-block': {
    about: 'One entry is taller than a sheet: it splits between bullets. A long paragraph splits between lines.',
    pages: 4,
    expect: { ok: true, pages: 3 },
    css: plain,
    html: () => [
      header('Pia Marsh', 'Release manager', 'pia.marsh@example.com'),
      section('work', 'Experience', ...entries('job', 0, [64, 3])),
      section('story', 'Story', `<p id="long">${paragraph(1, 26)}</p>`),
    ],
  },
  'long-letter': {
    about: 'A letter with plain justified paragraphs that split between lines.',
    pages: 2,
    expect: { ok: true, pages: 2 },
    css: `.page { margin: 22.5mm 24mm; font-family: 'Source Serif 4', serif; font-size: 11.25pt; line-height: 1.55; }\np { text-align: justify; }\np + p { margin-top: var(--block-gap); }`,
    html: () => [
      '<p id="p0">Dear hiring team,</p>',
      ...[1, 5, 9, 13, 17, 21, 25].map((n, i) => `<p id="p${i + 1}">${paragraph(n, 3 + (i % 2))} <strong>Point ${i + 1}</strong> matters most to me.</p>`),
      '<p id="bye">Kind regards,<br>Tomas Brandt</p>',
    ],
  },
  'sidebar-two-pages': {
    about: 'Two columns over two pages. Each column continues separately. Page 2 has its own top margin.',
    pages: 2,
    expect: { ok: true, pages: 2, margins: { 2: { top: 18.5 } } },
    css: sidebar,
    html: () => [
      '<div class="columns" id="cols">\n<aside class="side" id="side">',
      section('contact', 'Contact', '<p>+1 (613) 555-0188</p><p><a href="mailto:juno.abara@example.com">juno.abara@example.com</a></p><p>Ottawa, ON</p>'),
      ...['Skills', 'Tools', 'Methods', 'Languages', 'Courses', 'Awards', 'Interests'].map((t, i) =>
        section(`side-${i + 1}`, t, `<ul class="bullets">${Array.from({ length: 7 }, (_, k) => `<li>${t} item ${k + 1}, used at work</li>`).join('')}</ul>`),
      ),
      '</aside>\n<main id="main">',
      '<header id="top"><h1>Juno Abara</h1><p class="line">OPERATIONS ENGINEER</p></header>',
      section('work', 'Experience', ...entries('job', 0, [5, 5, 5, 4, 4, 4])),
      section('projects', 'Projects', entry('project-1', 'Client Health Score', 'Internal', '2023', 3)),
      '</main>\n</div>',
    ],
  },
  'over-limit': {
    about: 'One page allowed, the content needs more. The extra page is visible and there is no PDF.',
    pages: 1,
    expect: { ok: false, pages: 2, codes: ['page-limit'] },
    css: plain,
    html: () => [
      header('Rolf Castellan', 'Systems tester', 'rolf.castellan@example.com'),
      section('work', 'Experience', ...entries('job', 0, [6, 6, 6, 6, 5])),
      section('school', 'Education', degree('2006 to 2010')),
    ],
  },
  'forced-break': {
    about: 'break-before: page is respected, and page 2 has its own margins and colour.',
    pages: 2,
    expect: { ok: true, pages: 2, starts: { 2: 'projects-title' }, margins: { 1: { top: 14, right: 15.5 }, 2: { top: 18.5, left: 22.25 } } },
    css: `${plain}\n#projects { break-before: page; }\n#page-2 { --page-margin-top: 18.5mm; margin-left: 22.25mm; background: #f6f1e7; }`,
    html: () => [
      header('Lea Winther', 'Museum technologist', 'lea.winther@example.com'),
      section('work', 'Experience', ...entries('job', 0, [4, 4])),
      section('projects', 'Projects', ...entries('project', 2, [4, 4])),
    ],
  },
  'refused-css': {
    about: 'CSS that fights the paper. It is refused with clear messages and the page stays correct.',
    pages: 1,
    expect: {
      ok: true,
      pages: 1,
      codes: ['sheet-locked', 'viewport-unit', 'position-fixed', 'at-page', 'at-media', 'setting-limit', 'fixed-gap', 'active-content', 'web-file'],
    },
    css: `${plain}\n@page { size: A5; margin: 0 }\n@media print { .page { display: none } }\n.page { width: 500px; height: 80vh; padding: 3mm; --text-size: 5pt; --page-margin-left: 1mm; }\n.badge { position: fixed; top: 0 }\n.wide { width: 90vw; margin-top: 32mm; }\n.page > .top { text-align: center; }`,
    html: () => [
      header('Kit Adeyemi', 'Teacher', 'kit.adeyemi@example.com'),
      '<script>document.body.innerHTML = "script ran"</script>',
      '<img src="https://example.com/x.png" onerror="document.body.innerHTML = 1" alt="">',
      '<p class="badge">Badge text</p>',
      '<p class="wide">Wide text</p>',
      section('work', 'Experience', ...entries('job', 0, [3])),
    ],
  },
}

for (const [name, f] of Object.entries(out)) {
  seed = 0
  mkdirSync(new URL(`${name}/`, here), { recursive: true })
  writeFileSync(new URL(`${name}/content.html`, here), `${f.html().join('\n')}\n`)
  writeFileSync(new URL(`${name}/style.css`, here), `${f.css.trim()}\n`)
  writeFileSync(new URL(`${name}/case.json`, here), `${JSON.stringify({ about: f.about, pages: f.pages, expect: f.expect }, null, 2)}\n`)
}
console.log(Object.keys(out).join(' '))
