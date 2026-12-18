// Optional fast-start data for Pages. The original .bead.json remains authoritative.
const fs = require('node:fs')
const path = require('node:path')
const { gzipSync } = require('node:zlib')
const root = path.join(__dirname, 'docs')
const preview = Object.create(null)
for (const name of require('./docs/catalog.json')) {
  if (!/^作品\/[^/]+\.bead\.json$/.test(name)) throw Error(name)
  const { reference, ...board } = JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'))
  preview[name] = gzipSync(JSON.stringify(board), { level: 9 }).toString('base64')
}
fs.writeFileSync(path.join(root, 'preview.json'), JSON.stringify(preview))
