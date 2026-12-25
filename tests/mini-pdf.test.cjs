const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')

const ROOT = path.join(__dirname, '..')
const PDF = path.join(ROOT, 'docs', '图纸', '中洲行旅-七张入门图纸.pdf')
const CHARTS = [
  ['23', '指环王-23-弗罗多.bead.json', 1],
  ['21', '指环王-21-凯兰崔尔.bead.json', 2],
  ['19', '指环王-19-博罗米尔.bead.json', 2],
  ['01', '指环王-01-阿拉贡.bead.json', 3],
  ['03', '指环王-03-甘道夫.bead.json', 3],
  ['13', '指环王-13-比尔博.bead.json', 4],
  ['02', '指环王-02-瑞文戴尔.bead.json', 4],
]

function readPdf(file) {
  const buf = fs.readFileSync(file)
  const s = buf.toString('latin1')
  const sx = s.lastIndexOf('startxref')
  const xrefPos = Number(s.slice(sx + 9).match(/\d+/)[0])
  const lines = s.slice(xrefPos).split(/\r?\n/)
  const [, count] = lines[1].trim().split(/\s+/).map(Number)
  const offsets = new Array(count).fill(null)
  for (let k = 0; k < count; k++) {
    const m = lines[2 + k].match(/^(\d{10}) (\d{5}) ([nf])/)
    if (m && m[3] === 'n') offsets[k] = Number(m[1])
  }
  const objs = new Map()
  for (let num = 1; num < count; num++) {
    const off = offsets[num]
    if (off == null) continue
    let p = off + (num + ' 0 obj').length
    while (/\s/.test(s[p])) p++
    const streamIdx = s.indexOf('stream', p)
    const endObjIdx = s.indexOf('endobj', p)
    if (streamIdx !== -1 && streamIdx < endObjIdx) {
      const dict = s.slice(p, streamIdx).trim()
      let start = streamIdx + 6
      if (s[start] === '\r') start++
      if (s[start] === '\n') start++
      const len = Number(dict.match(/\/Length\s+(\d+)/)[1])
      objs.set(num, { dict, stream: buf.subarray(start, start + len) })
    } else {
      objs.set(num, { dict: s.slice(p, endObjIdx).trim(), stream: null })
    }
  }
  return { buf, s, objs }
}

function inflate(obj) {
  return /\/FlateDecode/.test(obj.dict) ? zlib.inflateSync(obj.stream).toString('latin1') : obj.stream.toString('latin1')
}

function pdfHexToText(hex) {
  let out = ''
  for (let i = 4; i < hex.length; i += 4) out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16))
  return out
}

function loadChart(file) {
  const art = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', '作品', file), 'utf8'))
  const board = art.boards.find(b => b.w === 16 && b.h === 16)
  const grid = Buffer.from(board.layers[0], 'base64')
  const colors = board.route.map(([code, routeName, start]) => {
    const idx = art.palette.findIndex(p => p[0] === code)
    const [, name, hex] = art.palette[idx]
    return {
      code, name, routeName, hex, start,
      count: [...grid].filter(v => v === idx).length,
    }
  })
  return { art, board, grid, colors }
}

test('七张入门图纸 PDF 与当前 16 × 16 图纸、图例、书签及打印设置一致', () => {
  const { buf, s, objs } = readPdf(PDF)
  assert.equal(s.slice(0, 5), '%PDF-')
  assert.ok(!s.includes('/Subtype /Type3'), '不应出现 Type3 字体')
  assert.ok(buf.includes(Buffer.from('/PrintScaling /None')))
  const mediaBoxes = new Set([...s.matchAll(/\/MediaBox\s*\[[^\]]*\]/g)].map(m => m[0]))
  assert.deepEqual([...mediaBoxes], ['/MediaBox [0 0 595.2756 841.8898]'])

  const catalog = [...objs.values()].find(o => o.dict.includes('/Type /Catalog'))
  assert.match(catalog.dict, /\/Outlines \d+ 0 R/)
  const pagesRef = Number(catalog.dict.match(/\/Pages (\d+) 0 R/)[1])
  const pageRefs = [...objs.get(pagesRef).dict.match(/\/Kids\s*\[([^\]]*)\]/)[1]
    .matchAll(/(\d+)\s+0\s+R/g)].map(m => Number(m[1]))
  assert.equal(pageRefs.length, 4)

  // Embedded fonts with Unicode maps, so selectable Chinese text has no missing glyphs.
  const cmaps = new Map()
  const fontsByObj = new Map()
  for (const [num, o] of objs) {
    const bf = o.dict.match(/\/BaseFont \/([^\s/]+)/)
    const tu = o.dict.match(/\/ToUnicode (\d+) 0 R/)
    if (!bf || !tu) continue
    const name = bf[1].split('+').pop()
    const cmap = new Map()
    const text = inflate(objs.get(Number(tu[1])))
    for (const sec of text.match(/beginbfchar[\s\S]*?endbfchar/g) || []) {
      for (const m of sec.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
        let out = ''
        for (let i = 0; i < m[2].length; i += 4) out += String.fromCharCode(parseInt(m[2].slice(i, i + 4), 16))
        cmap.set(parseInt(m[1], 16), out)
      }
    }
    for (const sec of text.match(/beginbfrange[\s\S]*?endbfrange/g) || []) {
      for (const m of sec.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
        const lo = parseInt(m[1], 16), hi = parseInt(m[2], 16), start = parseInt(m[3], 16)
        for (let k = lo; k <= hi; k++) cmap.set(k, String.fromCharCode(start + k - lo))
      }
    }
    cmaps.set(num, cmap)
    fontsByObj.set(name, num)
  }
  const descriptors = [...objs.values()].filter(o => o.dict.includes('/Type /FontDescriptor'))
  assert.equal(descriptors.length, 5)
  assert.ok(descriptors.every(o => /\/FontFile2 \d+ 0 R/.test(o.dict)))

  function pageBlocks(pageIndex) {
    const pageObj = objs.get(pageRefs[pageIndex])
    const content = inflate(objs.get(Number(pageObj.dict.match(/\/Contents (\d+) 0 R/)[1])))
    const fontRes = pageObj.dict.match(/\/Font <<([\s\S]*?)>>/)[1]
    const fontNames = new Map()
    for (const m of fontRes.matchAll(/\/(F\d+) (\d+) 0 R/g)) {
      fontNames.set(m[1], Number(m[2]))
    }
    const blocks = []
    let fontObj = null, size = 0
    for (const line of content.split(/\r?\n/)) {
      const ft = line.match(/\/(F\d+) ([\d.]+) Tf/)
      if (ft) {
        fontObj = fontNames.get(ft[1]); size = Number(ft[2])
        const active = blocks[blocks.length - 1]
        if (active && active.parts.length === 0) { active.fontObj = fontObj; active.size = size }
      }
      if (line === 'BT') { blocks.push({ fontObj, size, parts: [], text: '' }); continue }
      if (line === 'ET') continue
      const block = blocks[blocks.length - 1]
      if (!block) continue
      for (const h of line.matchAll(/<([0-9A-Fa-f]+)> Tj/g)) {
        for (let i = 0; i < h[1].length; i += 4) {
          const cid = parseInt(h[1].slice(i, i + 4), 16)
          const ch = cmaps.get(fontObj)?.get(cid)
          assert.notEqual(ch, undefined, `未映射的字符编码 ${cid}`)
          block.parts.push(ch)
        }
      }
    }
    for (const b of blocks) b.text = b.parts.join('')
    return blocks
  }

  const allBlocks = pageRefs.map((_, i) => pageBlocks(i))
  const allText = allBlocks.map(bs => bs.map(b => b.text).join('\n')).join('\n')
  const byPage = new Map()
  for (const [num, file, page] of CHARTS) {
    if (!byPage.has(page)) byPage.set(page, [])
    byPage.get(page).push([num, loadChart(file)])
  }
  const stale = ['远山与殿顶', '屋檐与桥洞', '跨过溪谷的桥', '第 4 行，从第 4 列向右拼 8 颗。', '第 5 行，从第 2 列向右拼 5 颗。']
  stale.forEach(t => assert.ok(!allText.includes(t), `旧稿内容仍在：${t}`))

  for (let page = 1; page <= 4; page++) {
    const chartBlocks = allBlocks[page - 1]
    const con = chartBlocks.filter(b => b.fontObj === fontsByObj.get('Consolas-Bold'))
    let pos = 0
    for (const [num, chart] of byPage.get(page)) {
      const { art, board, grid, colors } = chart
      const title = ['小像', '小景'].includes(board.name) ? art.title.split(' · ')[1] : board.name
      const person = art.title.split(' · ')[0]
      const start = colors[0].start, x = start % 16, y = Math.floor(start / 16)
      const idx = art.palette.findIndex(p => p[0] === colors[0].code)
      let left = x, right = x, top = y, bottom = y
      while (left > 0 && grid[y * 16 + left - 1] === idx) left--
      while (right < 15 && grid[y * 16 + right + 1] === idx) right++
      while (top > 0 && grid[(top - 1) * 16 + x] === idx) top--
      while (bottom < 15 && grid[(bottom + 1) * 16 + x] === idx) bottom++
      const vertical = bottom - top > right - left
      const hint = vertical
        ? `第 ${x + 1} 列，从第 ${top + 1} 行向下拼 ${bottom - top + 1} 颗。`
        : `第 ${y + 1} 行，从第 ${left + 1} 列向右拼 ${right - left + 1} 颗。`
      const expected = [title, `指环王 ${num}    /    ${person}     ·     ${colors.length} 色，256 颗`, '第一笔', hint]
        .concat(['色号', '颜色', '推荐拼法', '颗数'])
        .concat(colors.flatMap(c => [c.name, c.routeName]))
      expected.forEach(t => assert.ok(chartBlocks.some(b => b.text === t), `第 ${page} 页缺少 ${num} ${title}：${t}`))

      const gridBlocks = con.slice(pos, pos + 288)
      pos += 288
      assert.equal(gridBlocks.length, 288)
      const palette = art.palette
      const expectedCodes = [...grid].map(v => palette[v][0])
      assert.deepEqual(gridBlocks.slice(0, 256).map(b => b.text), expectedCodes, `${num} 方格色号不一致`)
      assert.deepEqual(gridBlocks.slice(256, 272).map(b => b.text), Array.from({ length: 16 }, (_, i) => String(i + 1)))
      assert.deepEqual(gridBlocks.slice(272, 288).map(b => b.text), Array.from({ length: 16 }, (_, i) => String(i + 1)))
      const legend = con.slice(pos, pos + colors.length * 2).map(b => b.text)
      pos += colors.length * 2
      assert.deepEqual(legend.filter((_, i) => i % 2 === 0), colors.map(c => c.code), `${num} 图例色号不一致`)
      assert.deepEqual(legend.filter((_, i) => i % 2 === 1), colors.map(c => String(c.count)), `${num} 颗数不一致`)
      assert.equal(colors.reduce((n, c) => n + c.count, 0), 256)
    }
    assert.equal(pos, con.length)
  }

  // Links, bookmarks, and URL targets.
  const uris = [...s.matchAll(/\/URI \(([^)]+)\)/g)].map(m => m[1])
  assert.deepEqual(uris, CHARTS.map(([num]) => `https://limsym.github.io/BeadStudio/#lotr-${num}`))
  assert.equal([...s.matchAll(/\/Subtype \/Link/g)].length, 14)
  const outlineRoot = Number(catalog.dict.match(/\/Outlines (\d+) 0 R/)[1])
  assert.match(objs.get(outlineRoot).dict, /\/Count 7\b/)
  const titles = [...s.matchAll(/\/Title <([0-9A-Fa-f]+)>/g)].map(m => pdfHexToText(m[1]))
  CHARTS.forEach(([num, file]) => {
    const chart = loadChart(file)
    const title = ['小像', '小景'].includes(chart.board.name) ? chart.art.title.split(' · ')[1] : chart.board.name
    assert.ok(titles.includes(`${num} ${chart.art.title.split(' · ')[0]} · ${title}`))
  })
})
