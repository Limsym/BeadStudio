// Optional fast-start data for Pages. The original .bead.json remains authoritative.
const fs = require('node:fs')
const path = require('node:path')
const { gzipSync } = require('node:zlib')
const root = path.join(__dirname, 'docs')
const { antCharts } = require('./docs/程序/art-store.js')
const game = new Map()
const preview = Object.create(null)
for (const name of require('./docs/catalog.json')) {
  if (!/^作品\/[^/]+\.bead\.json$/.test(name)) throw Error(name)
  const { reference, ...board } = JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'))
  if (antCharts.get(board.id) === name) game.set(name, board)
  preview[name] = gzipSync(JSON.stringify(board), { level: 9 }).toString('base64')
}
fs.writeFileSync(path.join(root, 'preview.json'), JSON.stringify(preview))

// Return links need the whole board definition (including edition and route),
// but neither the game nor the studio preview needs an embedded reference.
const charts = {}
for (const file of antCharts.values()) {
  if (!game.has(file)) throw Error('Missing game chart: ' + file)
  charts[file] = game.get(file)
}
fs.writeFileSync(path.join(root, 'ants/charts.json'), JSON.stringify(charts))
