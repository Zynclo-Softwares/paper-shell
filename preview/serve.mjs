// node preview/serve.mjs [folder] [port]
// Shows every document in a folder (default: the fixtures). A document is a folder with content.html, style.css,
// case.json ({ "pages": 2 }) and, if it needs other fonts, fonts.css. Only this machine can open it.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const files = {
  '/': ['preview/index.html', 'text/html'],
  '/preview/preview.js': ['preview/preview.js', 'text/javascript'],
  '/src/paper-shell.js': ['src/paper-shell.js', 'text/javascript'],
}
const faces = { 'source-sans-3': ['Source Sans 3', '200 900'], 'source-serif-4': ['Source Serif 4', '200 900'], 'source-serif-4-italic': ['Source Serif 4', '200 900', 'italic'], 'lato-400': ['Lato', '400'], 'lato-400-italic': ['Lato', '400', 'italic'], 'lato-700': ['Lato', '700'], 'montserrat-400': ['Montserrat', '400'], 'montserrat-700': ['Montserrat', '700'] }
const fixtureFonts = () =>
  Object.entries(faces)
    .map(([file, [family, weight, style = 'normal']]) => {
      const data = readFileSync(join(root, 'fixtures/fonts', `${file}.woff2`)).toString('base64')
      return `@font-face { font-family: '${family}'; font-weight: ${weight}; font-style: ${style}; src: url(data:font/woff2;base64,${data}) format('woff2'); }`
    })
    .join('\n')

export function serve(folder = join(root, 'fixtures'), port = 4477) {
  const names = () => readdirSync(folder).filter((n) => existsSync(join(folder, n, 'content.html'))).sort()
  const read = (name, file, other = '') => (existsSync(join(folder, name, file)) ? readFileSync(join(folder, name, file), 'utf8') : other)
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const send = (type, body) => res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' }).end(body)
    const name = basename(url.searchParams.get('name') || '')
    if (files[url.pathname]) return send(files[url.pathname][1], readFileSync(join(root, files[url.pathname][0])))
    if (url.pathname === '/documents') return send('application/json', JSON.stringify(names()))
    if (url.pathname === '/document' && names().includes(name)) {
      const pages = JSON.parse(read(name, 'case.json', '{"pages":1}')).pages
      return send('application/json', JSON.stringify({ html: read(name, 'content.html'), css: read(name, 'style.css'), fonts: read(name, 'fonts.css') || fixtureFonts(), pages }))
    }
    res.writeHead(404).end('Not found')
  })
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done(server)))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[3] || 4477)
  await serve(process.argv[2] ? resolve(process.argv[2]) : undefined, port)
  console.log(`Preview: http://127.0.0.1:${port}`)
}
