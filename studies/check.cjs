// 只观察成品的可见色块。拼法的笔数由工坊另行回放。
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')

function describe(art, board) {
  const { w, h, layers } = board
  assert(Number.isInteger(w) && w > 0 && Number.isInteger(h) && h > 0 && layers.length)
  const grid = new Array(w * h)
  for (const [index, encoded] of layers.entries()) {
    const layer = Buffer.from(encoded, 'base64')
    assert.equal(layer.length, grid.length, '图层尺寸不符')
    layer.forEach((v, i) => {
      if (v === 255 && index > 0) return
      const hex = art.palette[v]?.[2]
      assert(v !== 255 && /^[a-f0-9]{6}$/i.test(hex), '底层有空格或色号无效')
      grid[i] = hex.toUpperCase()
    })
  }
  let isolated = 0
  grid.forEach((color, i) => {
    if (grid[i - w] === color || grid[i + w] === color) return
    if (i % w > 0 && grid[i - 1] === color) return
    if (i % w < w - 1 && grid[i + 1] === color) return
    isolated++
  })
  return {
    作品: art.title, 格数: w + ' × ' + h, 可见色数: new Set(grid).size,
    独点: isolated, 可见颗数: grid.length,
    占比: (isolated / grid.length * 100).toFixed(1) + '%'
  }
}

if (require.main === module) {
  const files = process.argv.slice(2)
  if (!files.length) {
    const root = path.resolve(__dirname, '../docs')
    for (const name of ['初音未来-薄荷糖', '指环王-03-甘道夫', '指环王-01-阿拉贡', '指环王-21-凯兰崔尔'])
      files.push(path.join(root, '作品', name + '.bead.json'))
    for (const id of 'OABC')
      files.push(path.join(root, 'studies/aragorn-48', id + '.bead.json'))
  }
  const rows = files.flatMap(file => {
    const art = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    assert.equal(art.format, 'bead-art-1', '需要工坊作品包')
    return art.boards.map(board => describe(art, board))
  })
  console.table(rows)
}

module.exports = { describe }
