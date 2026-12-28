/*! paper-shell | MIT licence | real, strict A4 sheets from ordinary HTML in Chromium */
;(function (root) {
  'use strict'

  // ── the contract, as data ──────────────────────────────────────────────
  const MM = 96 / 25.4
  const PT = 96 / 72
  const EPS = 0.3 // px (0.08 mm): rounding, not a real overflow
  const RULER_EPS = 1.1 // px (0.3 mm): Chromium rounds a font's height to whole pixels
  const MIN_TEXT_PT = 7
  const MIN_SCALED_PT = 8
  const BIG_GAP_MM = 15
  const MAX_SHEETS = 40
  const SIDES = ['top', 'right', 'bottom', 'left']
  const LIMITS = {
    '--page-margin': { min: 5, max: 40, def: 14, unit: 'mm' },
    '--text-size': { min: 8.5, max: 14, def: 10, unit: 'pt' },
    '--line-height': { min: 1.15, max: 2, def: 1.4, unit: '' },
    '--block-gap': { min: 0, max: 12, def: 3.5, unit: 'mm' },
    '--scale': { min: 0.85, max: 1.2, def: 1, unit: '' },
  }
  const block = (name, tags = '') => `.${name},[data-block="${name}"]${tags}`
  const SECTION = block('section', ',section:not(.page)')
  const HEADING = block('heading', ',h1,h2,h3,h4,h5,h6')
  const ENTRY = block('entry', ',article')
  const LIST = block('bullets', ',ul,ol')
  const COLUMNS = block('columns')
  const TO_EDGE = block('to-edge')

  const BASE_CSS = `
:where(.page) { background: #fff; color: #1b1b1f; font-family: sans-serif; }
:where(.page) :where(h1,h2,h3,h4,h5,h6,p,ul,ol,dl,dd,figure,blockquote,hr) { margin: 0; }
:where(.page) :where(*) { box-sizing: border-box; }
:where(.page) :where(a) { color: inherit; }
:where(.page) :where(img,svg) { max-width: 100%; }
:where(.page-area > * + *, ${SECTION}) { margin-top: calc(var(--block-gap) * 1.4); }
:where(.page-area > :first-child, :is(${COLUMNS}) > * > :first-child) { margin-top: 0; }
:where(${HEADING}) { margin-bottom: calc(var(--block-gap) * .5); }
:where(${ENTRY}) + :where(${ENTRY}) { margin-top: var(--block-gap); }
:where(${LIST}) { padding-left: 1.25em; margin-top: .25em; }
:where(li + li) { margin-top: .15em; }
:where([data-ps-row] > li) { margin-top: 0; }
:where(${COLUMNS}) { display: grid; grid-template-columns: var(--columns, 1fr 1fr); column-gap: var(--column-gap, 8mm); }
:where(${COLUMNS}) > * { min-width: 0; }`

  const LOCK_CSS = `
@page { size: 210mm 297mm; margin: 0; }
html, body, #ps-sheets { margin: 0 !important; padding: 0 !important; border: 0 !important; background: none !important; }
html { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
body, .page { text-rendering: geometricPrecision !important; -webkit-text-size-adjust: none !important; }
*, *::before, *::after { animation: none !important; transition: none !important; }
.page { isolation: isolate !important; box-sizing: border-box !important; display: block !important; position: relative !important;
  width: 210mm !important; height: 297mm !important; margin: 0 0 6mm !important; overflow: clip !important;
  padding: var(--page-margin-top) var(--page-margin-right) var(--page-margin-bottom) var(--page-margin-left) !important;
  font-size: var(--text-size) !important; line-height: var(--line-height) !important; }
.page:last-child { margin-bottom: 0 !important; }
/* The content sees one value. With several, "padding: 4mm var(--page-margin)" would silently become 0. */
.page-area { --page-margin: var(--page-margin-left) !important; display: flow-root !important; height: 100% !important; margin: 0 !important; padding: 0 !important;
  zoom: var(--scale) !important; }
.ps-done .page * { break-before: auto !important; break-after: auto !important; break-inside: auto !important; }
[data-ps-top] { margin-top: 0 !important; }
[data-ps-open] { padding-top: 0 !important; border-top-width: 0 !important; }
[data-ps-nobefore]::before, [data-ps-noafter]::after { content: none !important; }
li[data-ps-cont] { list-style: none !important; }
p[data-ps-cont] { text-indent: 0 !important; }
[data-ps-justify] { text-align-last: justify !important; }
[data-ps-hyphen]::after { content: "-" !important; }
.ps-edge { position: absolute !important; z-index: -1 !important; pointer-events: none !important; }
.ps-guide { position: absolute !important; pointer-events: none !important; box-sizing: border-box !important;
  border: 1px dashed rgba(225, 60, 120, .55) !important; }
@media print {
  .page { margin: 0 !important; break-after: page !important; }
  .page:last-child { break-after: auto !important; }
  .ps-guide { display: none !important; }
}`

  // Scripts and the network are off in here, whoever opens it. Only inline CSS and data: files load.
  const SHELL =
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; ` +
    `font-src data:; img-src data:; base-uri 'none'; form-action 'none'">` +
    '<title>Document</title><style id="ps-fonts"></style><style id="ps-base"></style><style id="ps-user"></style>' +
    '<style id="ps-lock"></style></head><body><main id="ps-sheets"></main></body></html>'

  const round = (n, d = 1) => Number(n.toFixed(d))
  const mm = (px) => round(px / MM)
  const isEl = (n) => n && n.nodeType === 1
  const isText = (n) => n && n.nodeType === 3
  const styleOf = (el, pseudo) => el.ownerDocument.defaultView.getComputedStyle(el, pseudo)
  const squash = (s) => s.replace(/\s+/g, '')
  const snippet = (s, n = 40) => {
    const t = s.replace(/\s+/g, ' ').trim()
    return t.length > n ? `${t.slice(0, n)}...` : t
  }

  // ── messages ───────────────────────────────────────────────────────────
  function inbox() {
    const list = []
    const seen = new Set()
    const say = (level, code, text, page) => {
      const key = `${code}|${text}|${page || ''}`
      if (seen.has(key)) return
      seen.add(key)
      list.push(page ? { level, code, page, text } : { level, code, text })
    }
    return { list, say }
  }

  // ── CSS translation, only for the sheet itself ─────────────────────────
  const VIEWPORT = /(^|[^\w-])[\d.]+[dsl]?v(w|h|min|max|i|b)\b/i
  const PAGE_SELECTOR = /(^|[\s>+~])(section|div)?(\.page|#page-\d+)(\.page|#page-\d+|:[\w-]+(\([^)]*\))?)*$/
  const ROOT_SELECTOR = /^(html|body|:root|html\s+body)$/i
  const SHEET_REFUSED =
    /^(width|height|min-|max-|inline-size|block-size|padding|border(?!-color)|position|inset|top$|right$|bottom$|left$|display|overflow|transform|zoom|scale|rotate|translate|float|box-sizing|column|flex|grid|gap|row-gap|contain|clip|aspect-ratio|opacity|visibility|filter|align-|justify-|break-)/
  const HTML_KEPT = /^(--|color|font|letter|word|text|hyphens|quotes|background-color$)/

  const splitTop = (text, sep) => {
    const out = ['']
    let depth = 0
    let quote = ''
    for (const ch of text) {
      if (quote) quote = ch === quote ? '' : quote
      else if (ch === '"' || ch === "'") quote = ch
      else if (ch === '(') depth++
      else if (ch === ')') depth--
      if (!quote && !depth && (sep === ' ' ? /\s/.test(ch) : ch === sep)) out.push('')
      else out[out.length - 1] += ch
    }
    return out.map((s) => s.trim()).filter(Boolean)
  }
  const fourSides = (value) => {
    const [t, r = t, b = t, l = r] = splitTop(value, ' ')
    return [t, r, b, l]
  }
  const declarations = (style) =>
    splitTop(style.cssText, ';').map((d) => {
      const at = d.indexOf(':')
      const important = /!important\s*$/.test(d)
      return { name: d.slice(0, at).trim(), value: d.slice(at + 1).replace(/!important\s*$/, '').trim(), important }
    })
  const lengthMm = (value) => {
    const m = /^(-?[\d.]+)(mm|cm|in|pt|pc|px)$/i.exec(value)
    const per = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96 }
    return m ? Number(m[1]) * per[m[2].toLowerCase()] : 0
  }

  function cleanDeclarations(style, where, target, say) {
    for (const { name, value, important } of declarations(style)) {
      const drop = () => style.removeProperty(name)
      const set = (key, v) => style.setProperty(key, v, important ? 'important' : '')
      if (VIEWPORT.test(value)) {
        drop()
        say('warn', 'viewport-unit', `${where}: "${name}: ${value}" was ignored. Paper has no viewport, use mm, pt or %.`)
        continue
      }
      if (name === 'position' && /fixed|sticky/.test(value)) {
        drop()
        say('warn', 'position-fixed', `${where}: "position: ${value}" was ignored. Place things inside the writing area.`)
        continue
      }
      if (target) {
        const marginSide = /^margin(-(top|right|bottom|left))?$/.exec(name)
        if (marginSide && target === 'page') {
          drop()
          if (marginSide[2]) set(`--page-margin-${marginSide[2]}`, value)
          else fourSides(value).forEach((v, i) => set(`--page-margin-${SIDES[i]}`, v))
          continue
        }
        if (name === 'font-size' || name === 'line-height') {
          if (target === 'page') drop()
          if (!/%|inherit|normal|rem|em$/.test(value)) set(name === 'font-size' ? '--text-size' : '--line-height', value)
          continue
        }
        const refused = target === 'page' ? SHEET_REFUSED.test(name) : !HTML_KEPT.test(name)
        if (refused) {
          drop()
          if (/^(0(px)?|none|auto|visible|static|relative|block|border-box)$/.test(value)) continue // asks for nothing
          if (target === 'page') {
            const hint = /^padding/.test(name) ? 'Use --page-margin.' : 'The sheet is locked at 210 x 297 mm.'
            say('warn', 'sheet-locked', `${where}: "${name}: ${value}" was ignored. ${hint}`)
          } else if (/^background/.test(name)) {
            say('info', 'root-background', `${where}: background was ignored. Put it on .page to colour the sheet.`)
          }
        }
        continue
      }
      const tall = /^(margin|padding)$/.test(name)
        ? [0, 2].map((i) => fourSides(value)[i])
        : /^((margin|padding)-(top|bottom)|(row-)?gap)$/.test(name)
          ? [splitTop(value, ' ')[0]]
          : []
      const gap = Math.max(0, ...tall.map((v) => lengthMm(v || '')))
      if (gap > BIG_GAP_MM)
        say('warn', 'fixed-gap', `${where}: "${name}: ${value}" is a fixed ${round(gap)} mm. Spacing settings cannot change it.`)
    }
  }

  function cleanRules(parent, say) {
    for (let i = 0; i < parent.cssRules.length; i++) {
      const rule = parent.cssRules[i]
      const type = rule.constructor.name
      const refuse = (code, text) => {
        parent.deleteRule(i--)
        say('warn', code, text)
      }
      if (type === 'CSSPageRule') refuse('at-page', '@page was ignored. Use --page-margin for the margins.')
      else if (type === 'CSSImportRule') refuse('at-import', '@import was ignored. Nothing loads from the web.')
      else if (type === 'CSSMediaRule') refuse('at-media', `@media ${rule.media.mediaText} was ignored. Paper has one size.`)
      else if (type === 'CSSStyleRule') {
        const all = splitTop(rule.selectorText, ',')
        const kind = (s) => (PAGE_SELECTOR.test(s) ? 'page' : ROOT_SELECTOR.test(s) ? 'root' : '')
        const kinds = new Set(all.map(kind))
        if (kinds.size > 1) {
          // ".page, .card { ... }": one rule per kind, so only the sheet's part is translated.
          const body = rule.cssText.slice(rule.cssText.indexOf('{'))
          parent.deleteRule(i)
          ;[...kinds].forEach((k, j) => parent.insertRule(`${all.filter((s) => kind(s) === k).join(', ')} ${body}`, i + j))
          i--
          continue
        }
        cleanDeclarations(rule.style, rule.selectorText, [...kinds][0], say)
        if (/(\.page|#page-\d+)\s*>/.test(rule.selectorText))
          rule.selectorText = rule.selectorText.replace(/(\.page|#page-\d+)\s*>\s*(?!\.page-area)/g, '$1 > .page-area > ')
        if (rule.cssRules && rule.cssRules.length) cleanRules(rule, say)
      } else if (rule.cssRules && type !== 'CSSKeyframesRule') cleanRules(rule, say)
    }
  }

  // ── the source: clean HTML, one continuous document ────────────────────
  function parseSource(doc, html, say) {
    const box = doc.createElement('template')
    box.innerHTML = html
    const frag = box.content
    const active = frag.querySelectorAll('script,iframe,frame,object,embed,link,meta,base,noscript,video,audio,portal')
    if (active.length) say('warn', 'active-content', 'Scripts, frames and embedded files were removed.')
    active.forEach((el) => el.remove())
    let css = ''
    frag.querySelectorAll('style').forEach((el) => {
      css += `\n${el.textContent}`
      el.remove()
    })
    for (const el of frag.querySelectorAll('*')) {
      for (const a of [...el.attributes]) {
        const link = /^(xlink:)?(href|src|action|formaction)$/i.test(a.name) && /^\s*(javascript|vbscript):/i.test(a.value)
        if (/^on/i.test(a.name) || link) el.removeAttribute(a.name)
        else if (/^(src|srcset|poster)$/i.test(a.name) && !/^\s*data:/i.test(a.value)) {
          el.removeAttribute(a.name)
          say('warn', 'web-file', `An image from "${snippet(a.value)}" was not loaded. Use inline SVG or a data: image.`)
        }
      }
      if (el.getAttribute('style')) cleanDeclarations(el.style, `<${el.localName} style>`, '', say)
    }
    // Sheets written by hand are only wrappers: unwrap them, and keep the page break they meant.
    const forced = new Set()
    frag.querySelectorAll('.page').forEach((el, i) => {
      if (i && el.firstElementChild) forced.add(el.firstElementChild)
      el.replaceWith(...el.childNodes)
    })
    return { frag, css, forced }
  }

  // ── settings of one sheet ──────────────────────────────────────────────
  function applySettings(page, say) {
    const doc = page.ownerDocument
    const n = Number(page.id.slice(5))
    const probe = doc.createElement('i')
    page.append(probe)
    const cs = styleOf(page)
    const raw = (name) => cs.getPropertyValue(name).trim()
    const toUnit = (value, unit) => {
      if (!unit) return /^[\d.]+$/.test(value) ? Number(value) : NaN
      probe.style.cssText = 'position:absolute;box-sizing:content-box'
      probe.style.setProperty('width', value)
      if (!probe.style.width || /%/.test(value)) return NaN
      return Number.parseFloat(styleOf(probe).width) / (unit === 'mm' ? MM : PT)
    }
    const settle = (name, value, rule) => {
      let v = value ? toUnit(value, rule.unit) : rule.def
      if (/^-/.test(value)) v = rule.min - 1
      if (Number.isNaN(v)) {
        say('warn', 'setting-invalid', `${name}: "${value}" is not a usable value. ${rule.def}${rule.unit} is used.`, n)
        v = rule.def
      }
      const safe = Math.min(rule.max, Math.max(rule.min, v))
      if (Math.abs(safe - v) > 0.01)
        say('warn', 'setting-limit', `${name}: ${value} is outside ${rule.min} to ${rule.max}${rule.unit}. ${safe}${rule.unit} is used.`, n)
      return Math.abs(safe - v) > 0.01 ? safe : v
    }
    const out = {}
    const all = fourSides(raw('--page-margin') || `${LIMITS['--page-margin'].def}mm`)
    SIDES.forEach((side, i) => {
      const own = raw(`--page-margin-${side}`)
      out[`--page-margin-${side}`] = settle(own ? `--page-margin-${side}` : '--page-margin', own || all[i], LIMITS['--page-margin'])
    })
    for (const name of ['--text-size', '--line-height', '--block-gap', '--scale']) out[name] = settle(name, raw(name), LIMITS[name])
    if (out['--text-size'] * out['--scale'] < MIN_SCALED_PT - 0.01) {
      out['--scale'] = MIN_SCALED_PT / out['--text-size']
      say('warn', 'setting-limit', `--scale: text would be under ${MIN_SCALED_PT}pt on paper. ${round(out['--scale'], 3)} is used.`, n)
    }
    probe.remove()
    for (const [name, v] of Object.entries(out)) {
      const unit = LIMITS[name.replace(/-(top|right|bottom|left)$/, '')].unit
      page.style.setProperty(name, `${round(v, 4)}${unit}`, 'important')
    }
  }

  // ── measuring ──────────────────────────────────────────────────────────
  const ATOMIC = 'img,svg,canvas,hr,br,input,button,select,textarea,math,tr'

  function meter() {
    const styles = new Map()
    const sizes = new Map()
    const css = (el) => styles.get(el) || (styles.set(el, styleOf(el)), styles.get(el))
    const rectsOf = (node) => {
      const range = node.ownerDocument.createRange()
      range.selectNodeContents(node)
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0)
      if (!isText(node) || !rects.length) return rects
      // Chromium's box for text is the font's full height. With a tight line-height the line itself is lower.
      const el = node.parentElement
      const line = Number.parseFloat(css(el).lineHeight) * (el.currentCSSZoom || 1)
      return rects.map((r) => {
        const trim = Math.max(0, (r.height - line) / 2) || 0
        return { left: r.left, right: r.right, width: r.width, top: r.top + trim, bottom: r.bottom - trim, height: r.height - 2 * trim }
      })
    }
    const painted = (el) => {
      const s = css(el)
      const clear = /^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor) && s.backgroundImage === 'none'
      return !clear || Number.parseFloat(s.borderBottomWidth) > 0 || Number.parseFloat(s.borderLeftWidth) > 0
    }
    const inFlow = (el) => css(el).display !== 'none' && !/absolute|fixed/.test(css(el).position)
    // fit: where the block must end to be inside. text: where its deepest line ends. ink: is there anything to see?
    const size = (node) => {
      if (sizes.has(node)) return sizes.get(node)
      let out = { fit: -Infinity, text: -Infinity, ink: false }
      if (isText(node)) {
        if (node.data.trim()) for (const r of rectsOf(node)) out = { fit: Math.max(out.fit, r.bottom), text: Math.max(out.text, r.bottom), ink: true }
      } else if (isEl(node) && node.localName !== 'template' && inFlow(node)) {
        const box = node.getBoundingClientRect()
        if (node.matches(ATOMIC) && node.localName !== 'tr') {
          const seen = box.height > 0 && !/^(hr|br)$/.test(node.localName)
          out = { fit: box.bottom, text: seen ? box.bottom : -Infinity, ink: seen }
        } else {
          for (const child of node.childNodes) {
            const s = size(child)
            out = { fit: Math.max(out.fit, s.fit), text: Math.max(out.text, s.text), ink: out.ink || s.ink }
          }
          // A box with a colour needs room for its padding. Empty height below that (min-height) needs no sheet.
          if (painted(node) && box.height > 0) {
            const s = css(node)
            const foot = (Number.parseFloat(s.paddingBottom) + Number.parseFloat(s.borderBottomWidth)) * (node.currentCSSZoom || 1)
            out.fit = out.ink ? Math.max(out.fit, Math.min(box.bottom, out.fit + foot)) : box.bottom
          }
        }
      }
      sizes.set(node, out)
      return out
    }
    return { css, rectsOf, painted, inFlow, size }
  }

  // The lines of a text block, top to bottom, with the place in the DOM where each starts.
  function linesOf(el, m) {
    const parts = []
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (isText(child)) {
          if (child.data.trim()) for (const r of m.rectsOf(child)) parts.push({ node: child, top: r.top, bottom: r.bottom })
        } else if (isEl(child) && m.inFlow(child)) {
          if (child.matches(ATOMIC) || /^inline-/.test(m.css(child).display)) {
            const r = child.getBoundingClientRect()
            if (r.height) parts.push({ node: child, top: r.top, bottom: r.bottom })
          } else walk(child)
        }
      }
    }
    walk(el)
    const lines = []
    for (const p of parts) {
      const line = lines[lines.length - 1]
      if (line && (p.top + p.bottom) / 2 < line.bottom) {
        line.bottom = Math.max(line.bottom, p.bottom)
        line.top = Math.min(line.top, p.top)
      } else lines.push({ node: p.node, partTop: p.top, top: p.top, bottom: p.bottom })
    }
    return lines
  }

  function lineStart(line) {
    const { node } = line
    if (!isText(node)) return { node: node.parentNode, offset: [...node.parentNode.childNodes].indexOf(node) }
    const range = node.ownerDocument.createRange()
    const isBefore = (i) => {
      range.setStart(node, i)
      range.setEnd(node, i + 1)
      const r = range.getClientRects()
      const last = r[r.length - 1]
      return !last || (last.top + last.bottom) / 2 < line.partTop
    }
    let lo = 0
    let hi = node.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      // A collapsed space has no box: look at the next character that has one.
      let i = mid
      while (i < hi && !(range.setStart(node, i), range.setEnd(node, i + 1), range.getClientRects().length)) i++
      if (isBefore(i)) lo = i + 1
      else hi = mid
    }
    return { node, offset: lo }
  }

  // ── page flow ──────────────────────────────────────────────────────────
  // plan() finds the place to cut and changes nothing. cut() then moves everything after it.
  // MOVE means: nothing of this block may stay here, take it to the next sheet whole.
  const MOVE = 'move'

  function flow(m, forced, sheetHeight) {
    const nodesInk = (nodes) => nodes.some((n) => m.size(n).ink)
    const hasForced = (el) => forced.size > 0 && [...forced].some((f) => el.contains(f))
    const isForced = (el) => forced.has(el)
    const isColumns = (el) => el.matches(COLUMNS)

    // The children of a block as rows. Side-by-side children (grid, flex, floats) share one row.
    function rowsOf(el) {
      const units = []
      let run = null
      const side = /flex|grid/.test(m.css(el).display)
      let floats = false
      for (const node of el.childNodes) {
        if (isText(node) ? !node.data.trim() : !isEl(node) || node.localName === 'template' || !m.inFlow(node)) continue
        const s = isEl(node) ? m.css(node) : null
        if (s && s.float !== 'none') floats = true
        if ((!s || /^(inline|ruby)/.test(s.display) || node.localName === 'br') && !side) {
          if (run) run.nodes.push(node)
          else units.push((run = { nodes: [node], el: null }))
        } else {
          run = null
          units.push({ nodes: [node], el: s ? node : null })
        }
      }
      const rows = []
      for (const u of units) {
        const box = u.el ? u.el.getBoundingClientRect() : m.rectsOf(u.nodes[0])[0] || { top: 0, bottom: 0 }
        const row = rows[rows.length - 1]
        const fit = Math.max(...u.nodes.map((n) => m.size(n).fit))
        if (row && (side || floats) && box.top < row.low - 1) {
          row.units.push(u)
          row.low = Math.max(row.low, box.bottom)
          row.fit = Math.max(row.fit, fit)
        } else rows.push({ units: [u], top: box.top, low: box.bottom, fit })
      }
      for (const r of rows) r.ink = r.units.some((u) => nodesInk(u.nodes))
      return rows
    }

    const only = (row) => (row.units.length === 1 ? row.units[0].el : null)
    function isHeading(el) {
      if (!el) return false
      if (el.matches(HEADING) || /avoid/.test(m.css(el).breakAfter)) return true
      const inner = el.matches(`${ENTRY},${LIST}`) ? null : el.querySelector(HEADING)
      return !!inner && squash(inner.textContent) === squash(el.textContent)
    }
    // Must the row before `i` move along with row `i`?
    function glued(el, rows, i) {
      const prev = only(rows[i - 1])
      if (isHeading(prev)) return true
      if (!rows[i - 1].ink && i > 1) return glued(el, rows, i - 1)
      const body = `${LIST},p,${ENTRY}`
      if (el.matches(ENTRY)) return !rows.slice(0, i).some((r) => only(r) && (only(r).matches(body) || only(r).querySelector(body)))
      // A section's first line is its heading, also when nobody marked it.
      return i === 1 && el.matches(SECTION) && !!prev && !prev.matches(body) && !prev.querySelector(body) && linesOf(prev, m).length <= 2
    }

    // Padding that must stay visible under the last line: boxes with a colour or border, and columns.
    const foot = (el) => {
      if (!m.painted(el) && !(el.parentElement && isColumns(el.parentElement))) return 0
      const s = m.css(el)
      return (Number.parseFloat(s.paddingBottom) + Number.parseFloat(s.borderBottomWidth)) * (el.currentCSSZoom || 1)
    }
    const keepsWhole = (el) => el.matches(`${ENTRY},li,figure,tr,${HEADING}`) || /avoid/.test(m.css(el).breakInside)
    const cannotOpen = (el) => el.matches(ATOMIC) || m.css(el).columnCount !== 'auto' || m.css(el).columnWidth !== 'auto'

    function planLines(el, limit, first) {
      const lines = linesOf(el, m)
      const fits = lines.filter((l) => l.bottom <= limit + EPS).length
      if (fits === lines.length) return null
      if (!first && isHeading(el)) return MOVE
      let keep = Math.min(fits, lines.length - 2)
      if (keep < 2) {
        if (!first) return MOVE
        keep = Math.max(1, fits)
      }
      return keep >= lines.length ? null : { el, start: lineStart(lines[keep]) }
    }

    function planBlock(el, limit, first) {
      if (cannotOpen(el)) return first ? null : MOVE
      if (!first && keepsWhole(el) && !hasForced(el) && el.getBoundingClientRect().height <= sheetHeight + EPS) return MOVE
      return plan(el, limit, first)
    }

    function planRow(el, row, limit, first) {
      if (row.units.length === 1) return row.units[0].el ? planBlock(row.units[0].el, limit, first) : first ? null : MOVE
      if (!first && !isColumns(el) && row.low - row.top < sheetHeight / 2) return MOVE
      const parts = row.units.map((u) => (u.el && nodesInk(u.nodes) ? planBlock(u.el, limit, first) : null))
      if (parts.includes(MOVE)) return MOVE
      return parts.some(Boolean) ? { columns: parts } : null
    }

    function plan(el, limit, first) {
      const rows = rowsOf(el)
      if (!rows.length) return null
      if (rows.length === 1 && rows[0].units.length === 1 && !rows[0].units[0].el) return planLines(el, limit - foot(el), first)
      const floor = limit - foot(el)
      let empty = first // nothing on this sheet yet
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        const lead = only(row)
        if (lead && isForced(lead) && !empty) return i ? { el, rows, at: i } : MOVE
        const inside = row.units.some((u) => u.el && hasForced(u.el))
        if (row.fit <= floor + EPS && !inside) {
          empty = empty && !row.ink
          continue
        }
        let part = planRow(el, row, floor, empty)
        if (part === MOVE) {
          let j = i
          if (!(lead && inside)) while (j > 0 && glued(el, rows, j)) j--
          if (rows.slice(0, j).some((r) => r.ink)) return { el, rows, at: j }
          if (!first) return MOVE
          part = planRow(el, row, floor, true) // its heading starts the sheet, so it has to start here too
        }
        if (part) return { el, rows, at: i, part }
        empty = empty && !row.ink
      }
      return null
    }

    // ── cutting ──
    const says = (el, pseudo) => !/^(none|normal|""|'')$/.test(m.css(el) && styleOf(el, pseudo).content)
    function shellOf(el) {
      const shell = el.cloneNode(false)
      if (says(el, '::before')) shell.setAttribute('data-ps-nobefore', '')
      if (says(el, '::after')) el.setAttribute('data-ps-noafter', '')
      shell.setAttribute('data-ps-cont', '')
      if (forced.delete(el)) forced.delete(shell)
      return shell
    }
    function cut(p) {
      const { el } = p
      const zebra = el.localName === 'ol' ? el.start : 0
      const shell = shellOf(el)
      if (p.start) {
        const range = el.ownerDocument.createRange()
        range.setStart(p.start.node, p.start.offset)
        range.setEnd(el, el.childNodes.length)
        if (m.css(el).textAlign === 'justify') el.setAttribute('data-ps-justify', '')
        const { node, offset } = p.start
        if (isText(node) && offset && /\p{L}/u.test(node.data[offset - 1]) && /\p{L}/u.test(node.data[offset])) el.setAttribute('data-ps-hyphen', '')
        shell.append(range.extractContents())
        return shell
      }
      const row = p.rows[p.at]
      const lastOf = (u) => u.nodes[u.nodes.length - 1]
      let next = row.units[0].nodes[0]
      if (p.part) {
        next = lastOf(row.units[row.units.length - 1]).nextSibling
        if (p.part.columns) {
          row.units.forEach((u, i) => {
            if (p.part.columns[i]) shell.append(cut(p.part.columns[i]))
            else if (u.el) shell.append(shellOf(u.el)) // this column is done: an empty one keeps the layout
          })
        } else shell.append(cut(p.part))
      }
      while (next) {
        const after = next.nextSibling
        shell.append(next)
        next = after
      }
      if (el.localName === 'ol') {
        const kept = [...el.children].filter((c) => c.localName === 'li').length
        shell.start = zebra + kept - (p.part ? 1 : 0)
      }
      return shell
    }
    return { plan, cut, rowsOf }
  }

  // The first block of a new sheet starts exactly at the top margin.
  function startAtTop(area) {
    const m = meter()
    const { rowsOf } = flow(m, new Set(), 0)
    const visit = (el) => {
      const row = rowsOf(el).find((r) => r.ink || r.units.some((u) => u.el && m.painted(u.el)))
      for (const u of row ? row.units : []) {
        if (!u.el || u.el.matches(ATOMIC)) continue
        if (Number.parseFloat(m.css(u.el).marginTop) > 0) u.el.setAttribute('data-ps-top', '')
        const inColumns = el.matches(COLUMNS) || u.el.matches(COLUMNS) || row.units.length > 1
        const continues = u.el.hasAttribute('data-ps-cont')
        if (continues && !inColumns && !m.painted(u.el)) u.el.setAttribute('data-ps-open', '')
        if (continues || !m.painted(u.el)) visit(u.el)
      }
    }
    visit(area)
  }

  // The columns block, or a self-made flex or grid row that holds a to-edge sidebar.
  const sideBySide = (el, m) =>
    el.matches(COLUMNS) ||
    (/flex|grid/.test(m.css(el).display) && !/column/.test(m.css(el).flexDirection) &&
      el.children.length > 1 && [...el.children].some((c) => c.matches(TO_EDGE)))

  // Coloured columns that end a sheet reach down to the bottom margin, like a printed sidebar.
  function stretchColumns(area, limit) {
    const m = meter()
    let el = area
    while (el) {
      const kids = [...el.children].filter((c) => m.inFlow(c) && m.size(c).ink)
      el = kids[kids.length - 1]
      if (el && sideBySide(el, m)) {
        if (m.painted(el) || [...el.children].some((c) => m.painted(c))) {
          const px = (limit - el.getBoundingClientRect().top) / (el.currentCSSZoom || 1)
          el.style.setProperty('min-height', `${Math.floor(px * 64) / 64}px`, 'important')
        }
        return
      }
    }
  }

  // ── layout: one continuous document in, finished sheets out ────────────
  async function layout(doc, input) {
    const { html = '', css = '', fonts = '', pages: limit = 1, title } = input
    const { list, say } = inbox()
    const put = (id, text) => {
      doc.getElementById(id).textContent = text
    }
    doc.documentElement.classList.remove('ps-done')
    if (title) doc.title = title
    const sheets = doc.getElementById('ps-sheets')
    sheets.replaceChildren()
    const source = parseSource(doc, html, say)
    if (doc.getElementById('ps-fonts').textContent !== fonts) put('ps-fonts', fonts)
    put('ps-base', BASE_CSS)
    put('ps-user', css + source.css)
    put('ps-lock', LOCK_CSS)
    cleanRules(doc.getElementById('ps-user').sheet, say)
    await Promise.all([...doc.fonts].map((f) => f.load().catch(() => say('error', 'font', `The font ${f.family} could not be read.`))))

    const wanted = squash(source.frag.textContent)
    const { forced } = source
    let rest = source.frag
    let overPx = 0
    for (let n = 1; ; n++) {
      const page = doc.createElement('section')
      page.className = 'page'
      page.id = `page-${n}`
      sheets.append(page)
      applySettings(page, say)
      const area = doc.createElement('div')
      area.className = 'page-area'
      page.append(area)
      area.append(rest)
      if (n === 1) {
        await Promise.all([...doc.images].filter((i) => i.src).map((i) => i.decode().catch(() => say('error', 'image', 'An image could not be read.'))))
        for (const el of area.querySelectorAll('*')) {
          const s = styleOf(el)
          // Items side by side (chips, a skills grid): the small gap between items would push all but the first down.
          if (el.matches('ul,ol') && /flex|grid/.test(s.display)) el.setAttribute('data-ps-row', '')
          if (/page|always|left|right/.test(s.breakBefore)) forced.add(el)
          if (/page|always|left|right/.test(s.breakAfter)) {
            let after = el
            while (after !== area && !after.nextElementSibling) after = after.parentElement
            if (after !== area) forced.add(after.nextElementSibling)
          }
        }
      } else startAtTop(area)

      const box = area.getBoundingClientRect()
      const m = meter()
      if (n === limit) overPx = Math.max(0, m.size(area).text - box.bottom)
      const { plan, cut } = flow(m, forced, box.height)
      const place = plan(area, box.bottom, true)
      const more = place ? cut(place) : null
      stretchColumns(area, box.bottom)
      if (!more) break
      rest = doc.createDocumentFragment()
      rest.append(...more.childNodes)
      // A block that opens the next sheet has used its page break.
      for (const f of [...forced]) if (rest.contains(f) && !squash(textBefore(rest, f))) forced.delete(f)
      if (n >= MAX_SHEETS) {
        say('error', 'too-long', `Stopped after ${MAX_SHEETS} sheets.`)
        area.append(rest)
        break
      }
    }
    doc.documentElement.classList.add('ps-done')
    const placed = [...sheets.querySelectorAll('.page-area')].map((a) => squash(a.textContent)).join('')
    if (sorted(placed) !== sorted(wanted)) say('error', 'text-lost', 'The flow lost or repeated text. This is a bug in paper-shell.')
    paintEdges(doc)
    doc.psState = { limit, overPx, messages: list }
    return ruler(doc)
  }
  // "to-edge": the colour of a block runs on to the paper's edge on every side where it touches the margin.
  // Only colour is added behind the text. The text itself stays inside the margins.
  function paintEdges(doc) {
    for (const page of doc.querySelectorAll('.page')) {
      const sheet = page.getBoundingClientRect()
      const area = page.querySelector('.page-area').getBoundingClientRect()
      for (const el of page.querySelectorAll(TO_EDGE)) {
        const s = styleOf(el)
        const b = el.getBoundingClientRect()
        if (!b.height) continue
        const edge = doc.createElement('div')
        edge.className = 'ps-edge'
        for (const side of SIDES) {
          const gap = Math.abs(b[side] - sheet[side])
          const touches = Math.abs(b[side] - area[side]) < 2 || (/top|left/.test(side) ? b[side] < area[side] : b[side] > area[side])
          edge.style[side] = `${touches ? 0 : gap}px`
        }
        edge.style.background = s.background
        if (s.backgroundImage !== 'none') el.style.setProperty('background', 'none', 'important')
        el.setAttribute('data-ps-edge', '')
        page.prepend(edge)
      }
    }
  }

  const sorted = (s) => [...s].sort().join('')
  function textBefore(rootNode, el) {
    const range = el.ownerDocument.createRange()
    range.setStart(rootNode, 0)
    range.setEndBefore(el)
    return range.toString()
  }

  // ── ruler: exact facts about the finished sheets ───────────────────────
  function ruler(doc) {
    const state = doc.psState
    const { list, say } = inbox()
    state.messages.forEach((x) => say(x.level, x.code, x.text, x.page))
    const m = meter()
    const known = new Set([...doc.fonts].map((f) => f.family.replace(/["']/g, '').toLowerCase()))
    const generic = /^(serif|sans-serif|monospace|cursive|system-ui|ui-.*|math|emoji|inherit)$/
    const pages = [...doc.querySelectorAll('.page')].map((page, i) => {
      const n = i + 1
      const area = page.querySelector('.page-area')
      const box = area.getBoundingClientRect()
      const s = styleOf(page)
      const lines = []
      const beyond = { top: 0, right: 0, bottom: 0, left: 0 }
      const where = {}
      const walker = doc.createTreeWalker(area, 4)
      let bottom = box.top
      while (walker.nextNode()) {
        const node = walker.currentNode
        const text = node.data.trim()
        if (!text) continue
        const el = node.parentElement
        const style = m.css(el)
        const rects = m.rectsOf(node)
        if (!rects.length || style.visibility === 'hidden' || Number(style.opacity) === 0) {
          say('error', 'text-hidden', `"${snippet(text)}" is in the document but cannot be seen.`, n)
          continue
        }
        const pt = (Number.parseFloat(style.fontSize) * (el.currentCSSZoom || 1)) / PT
        if (pt < MIN_TEXT_PT - 0.05) say('error', 'text-small', `"${snippet(text)}" is ${round(pt)}pt. The smallest readable size is ${MIN_TEXT_PT}pt.`, n)
        const contrast = contrastOf(el, style.color, m)
        if (contrast && contrast < 1.6) say('error', 'text-faint', `"${snippet(text)}" can hardly be seen: its colour ${style.color} is almost the colour behind it.`, n)
        const family = style.fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase()
        // Another computer has other fonts, so its lines would break in other places.
        if (!known.has(family)) {
          const own = generic.test(family)
          say(own ? 'warn' : 'error', 'font-missing', `The font "${family}" is not one of the supplied fonts, so lines can break differently on another computer.`)
        }
        for (const r of rects) {
          const past = { top: box.top - r.top, right: r.right - box.right, bottom: r.bottom - box.bottom, left: box.left - r.left }
          for (const side of SIDES)
            if (past[side] > beyond[side]) {
              beyond[side] = past[side]
              where[side] = text
            }
          bottom = Math.max(bottom, r.bottom)
          lines.push({ r, el, text })
        }
        for (let up = el; up !== area && up; up = up.parentElement) {
          if (!/hidden|clip/.test(m.css(up).overflow)) continue
          const c = up.getBoundingClientRect()
          if (rects.some((r) => r.bottom > c.bottom + 2 || r.right > c.right + 2 || r.top < c.top - 2 || r.left < c.left - 2))
            say('error', 'text-hidden', `"${snippet(text)}" is cut off by a box with overflow: ${m.css(up).overflow}.`, n)
        }
      }
      for (const el of area.querySelectorAll('img,svg')) if (m.inFlow(el)) bottom = Math.max(bottom, el.getBoundingClientRect().bottom)
      for (const side of SIDES)
        if (beyond[side] > RULER_EPS) say('error', 'text-over-margin', `Page ${n}: text is ${mm(beyond[side])} mm past the ${side} margin ("${snippet(where[side])}").`, n)
      const tall = bottom - box.bottom
      if (tall > RULER_EPS && beyond.bottom <= RULER_EPS) say('error', 'block-too-tall', `Page ${n}: a picture runs ${mm(tall)} mm past the bottom margin.`, n)
      findOverlap(lines, n, say)
      columnsTouch(area, lines, n, m, say)
      colourEdges(area, box, m, say)
      const columns = [...area.querySelectorAll(COLUMNS)].slice(0, 1).flatMap((c) =>
        [...c.children].filter(m.inFlow).map((k) => Math.max(0, Math.round(((m.size(k).text - box.top) / box.height) * 100)) || 0),
      )
      return {
        n,
        fill: Math.round(((bottom - box.top) / box.height) * 100),
        freeMm: Math.max(0, mm(box.bottom - bottom)),
        extra: n > state.limit,
        margins: Object.fromEntries(SIDES.map((side) => [side, round(Number.parseFloat(s[`padding-${side}`]) / MM, 2)])),
        columns,
      }
    })
    if (pages.length > state.limit)
      say('error', 'page-limit', `The content needs ${pages.length} pages, ${state.limit} allowed. It is ${mm(state.overPx)} mm too long for page ${state.limit}.`)
    const last = pages[pages.length - 1]
    if (last.n > 1 && last.n <= state.limit && last.fill < 15) say('warn', 'thin-page', `Page ${last.n} is only ${last.fill}% full.`, last.n)
    return { ok: !list.some((x) => x.level === 'error'), limit: state.limit, pages, overMm: pages.length > state.limit ? mm(state.overPx) : 0, messages: list }
  }

  // How far a text colour is from the flat colour behind it (1 = the same, 21 = black on white).
  // 0 = cannot tell, because a picture or a gradient is behind it.
  function contrastOf(el, colour, m) {
    const parse = (c) => (/^rgba?\(/.test(c) ? c.match(/[\d.]+/g).map(Number) : null)
    const light = ([r, g, b]) => {
      const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * x + 0.7152 * y + 0.0722 * z
    }
    const ink = parse(colour)
    if (!ink) return 0
    for (let up = el; up; up = up.parentElement) {
      const s = m.css(up)
      if (s.backgroundImage !== 'none' || (up.hasAttribute('data-ps-edge') && /, 0\)$/.test(s.backgroundColor))) return 0
      const back = parse(s.backgroundColor)
      if (back && (back[3] ?? 1) > 0.5) {
        const [a, b] = [light(ink), light(back)].sort((x, y) => y - x)
        return (ink[3] ?? 1) < 0.15 ? 1 : (a + 0.05) / (b + 0.05)
      }
    }
    return 0
  }

  // A coloured column or header band stops at the margin. That is rarely what a design means.
  function colourEdges(area, box, m, say) {
    for (const el of area.querySelectorAll('*')) {
      const top = el.getBoundingClientRect()
      if (
        top.width > box.width * 0.6 && Math.abs(top.top - box.top) < 2 && Math.min(Math.abs(top.left - box.left), Math.abs(top.right - box.right)) < 2 &&
        top.height > 8 * MM && top.height < box.height / 2 &&
        (/^rgb\(/.test(m.css(el).backgroundColor) || /gradient/.test(m.css(el).backgroundImage)) &&
        m.css(el).backgroundColor !== m.css(area.parentElement).backgroundColor && !el.closest(TO_EDGE)
      )
        say('warn', 'colour-edge', edgeAdvice(el))
      if (!/grid|flex/.test(m.css(el.parentElement).display) || !/^rgb\(/.test(m.css(el).backgroundColor)) continue
      const b = el.getBoundingClientRect()
      if (b.height < box.height / 2 || b.width > box.width * 0.6 || m.css(el).backgroundColor === m.css(area.parentElement).backgroundColor) continue
      const left = Math.abs(b.left - box.left) < 2
      if (!left && Math.abs(b.right - box.right) >= 2) continue
      if (el.matches(TO_EDGE)) continue
      say('warn', 'colour-edge', edgeAdvice(el))
    }
  }
  function edgeAdvice(el) {
    const name = el.classList[0] ? `.${el.classList[0]}` : el.localName
    return `The colour of "${name}" stops at the margin, with white around it. If it should reach the paper's edge, add the class "to-edge" to it.`
  }

  // Text that leaves its column, or stands right against the text of the next one on the same line.
  function columnsTouch(area, lines, n, m, say) {
    for (const row of [...area.querySelectorAll('*')].filter((el) => sideBySide(el, m))) {
      const cells = [...row.children].map((k) => lines.filter((x) => k.contains(x.el)))
      for (const [i, k] of [...row.children].entries()) {
        const c = k.getBoundingClientRect()
        const out = cells[i].find((x) => x.r.right > c.right + 2 || x.r.left < c.left - 2)
        if (out) {
          say('error', 'text-out-of-column', `"${snippet(out.text)}" runs ${mm(Math.max(out.r.right - c.right, c.left - out.r.left))} mm out of its column. Let it wrap (overflow-wrap: anywhere), or make the column wider or the text smaller.`, n)
          return
        }
      }
      for (let i = 1; i < cells.length; i++)
        for (const a of cells[i - 1])
          for (const b of cells[i]) {
            const gap = b.r.left - a.r.right
            if (gap > MM || gap < -2 || Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) < 2) continue
            say('error', 'columns-touch', `The columns touch: "${snippet(a.text, 25)}" ends right against "${snippet(b.text, 25)}". Add a --column-gap or padding between them.`, n)
            return
          }
    }
  }

  function findOverlap(lines, n, say) {
    for (let i = 0; i < lines.length; i++)
      for (let j = i + 1; j < lines.length; j++) {
        const a = lines[i].r
        const b = lines[j].r
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (w > 2 && h > 0.45 * Math.min(a.height, b.height)) {
          say('error', 'text-overlap', `"${snippet(lines[i].text, 25)}" and "${snippet(lines[j].text, 25)}" are printed on top of each other.`, n)
          return
        }
      }
  }

  function note(report) {
    const out = [
      report.pages.length <= report.limit
        ? `Pages: ${report.pages.length} of ${report.limit} allowed.`
        : `DOES NOT FIT: ${report.pages.length} pages, ${report.limit} allowed. The content is ${report.overMm} mm too long for page ${report.limit}.`,
      ...report.pages.map(
        (p) =>
          `Page ${p.n}${p.extra ? ' (over the limit)' : ''}: ${p.fill}% full, ${p.freeMm} mm free.` +
          (p.columns.length > 1 ? ` Columns end at ${p.columns.map((c) => `${c}%`).join(' and ')}.` : ''),
      ),
      ...report.messages.filter((x) => x.code !== 'page-limit').map((x) => `${x.level === 'error' ? 'MUST FIX' : 'Note'}: ${x.text}`),
    ]
    return [...new Set(out)].join('\n')
  }

  function guides(doc, on) {
    doc.querySelectorAll('.ps-guide').forEach((el) => el.remove())
    if (!on) return
    for (const page of doc.querySelectorAll('.page')) {
      const line = doc.createElement('div')
      line.className = 'ps-guide'
      line.style.inset = SIDES.map((side) => `var(--page-margin-${side})`).join(' ')
      page.append(line)
    }
  }

  root.PaperShell = { version: '0.1.0', shell: SHELL, limits: LIMITS, layout, ruler, note, guides }
})(globalThis)
