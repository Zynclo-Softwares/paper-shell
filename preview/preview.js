// One frame around the whole document. The frame may not run scripts: this page lays it out from the outside.
const $ = (id) => document.getElementById(id)
const frame = $('paper')
let size = { width: 794, height: 1123 }

// Zoom magnifies the finished sheets. Nothing inside the frame is laid out again.
function zoom() {
  const z = Number($('zoom').value)
  frame.style.transform = `scale(${z})`
  $('hold').style.width = `${size.width * z}px`
  $('hold').style.height = `${size.height * z}px`
  $('shown').textContent = `${Math.round(z * 100)}%`
}

async function open(name) {
  const input = await (await fetch(`/document?name=${encodeURIComponent(name)}`)).json()
  await new Promise((done) => {
    frame.onload = done
    frame.srcdoc = PaperShell.shell
  })
  const doc = frame.contentDocument
  const report = await PaperShell.layout(doc, input)
  size = { width: 794, height: Math.ceil(doc.documentElement.scrollHeight) }
  frame.style.width = `${size.width}px`
  frame.style.height = `${size.height}px`
  size.height = Math.ceil(doc.getElementById('ps-sheets').getBoundingClientRect().height)
  frame.style.height = `${size.height}px`
  PaperShell.guides(doc, $('guides').checked)
  $('note').textContent = PaperShell.note(report)
  zoom()
  document.body.dataset.ready = name
}

const names = await (await fetch('/documents')).json()
$('name').append(...names.map((n) => new Option(n)))
$('name').value = new URLSearchParams(location.search).get('name') || names[0]
$('name').onchange = () => open($('name').value)
$('zoom').oninput = zoom
$('guides').onchange = () => PaperShell.guides(frame.contentDocument, $('guides').checked)
await open($('name').value)
