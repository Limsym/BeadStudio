// Build the seven 16×16 starter charts PDF from the current .bead.json files.
// Uses the local Edge/Chrome print engine and local fonts; no extra packages.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const zlib = require('node:zlib')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')

const ROOT = __dirname
const OUT = path.join(ROOT, 'docs', '图纸', '中洲行旅-七张入门图纸.pdf')
const WORK = path.join(ROOT, 'docs', '作品')
const PW = 595.2756, PH = 841.8898

// Page / cover order and half-page placement match the original booklet.
const SPECS = [
  { num: '23', file: '指环王-23-弗罗多.bead.json', page: 1, slot: 'bottom' },
  { num: '21', file: '指环王-21-凯兰崔尔.bead.json', page: 2, slot: 'top' },
  { num: '19', file: '指环王-19-博罗米尔.bead.json', page: 2, slot: 'bottom' },
  { num: '01', file: '指环王-01-阿拉贡.bead.json', page: 3, slot: 'top' },
  { num: '03', file: '指环王-03-甘道夫.bead.json', page: 3, slot: 'bottom' },
  { num: '13', file: '指环王-13-比尔博.bead.json', page: 4, slot: 'top' },
  { num: '02', file: '指环王-02-瑞文戴尔.bead.json', page: 4, slot: 'bottom' },
]
const SECTIONS = ['拼豆图纸', '从竖列开始', '旅人的小像', '红皮书与精灵山谷']
const DY_BOTTOM = -365.6693
const DY_FIRST_PAGE = -357.1653

const INK = '#153f3a'
const MUTED = '#526b67'
const RULE = '#cbd8d1'
const GOLD = '#966122'
const GREEN = '#058758'
const DARK_LABEL = '#111d22'
const YAHEI = "'Microsoft YaHei', 'Noto Sans SC', sans-serif"
const YAHEI_BOLD = YAHEI
const KAITI = "KaiTi, STKaiti, 'KaiTi_GB2312', serif"
const GEORGIA = "Georgia, serif"
const CONSOLAS = "Consolas, 'Courier New', monospace"

const f = n => Number(Number(n).toFixed(5)).toString()
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const hexRgb = hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16))
const luminance = rgb => {
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])
}
const labelInk = hex => luminance(hexRgb(hex)) >= 0.2 ? DARK_LABEL : '#ffffff'

function svgText(x, y, str, { font = YAHEI, weight = 400, size, fill = INK, anchor = 'start' }) {
  const anchorAttr = anchor === 'start' ? '' : ` text-anchor="${anchor}"`
  return `<text x="${f(x)}" y="${f(PH - y)}" font-family="${font}" font-size="${f(size)}" font-weight="${weight}" fill="${fill}"${anchorAttr}>${esc(str)}</text>`
}
function svgLine(x1, y1, x2, y2, stroke, width) {
  return `<line x1="${f(x1)}" y1="${f(PH - y1)}" x2="${f(x2)}" y2="${f(PH - y2)}" stroke="${stroke}" stroke-width="${f(width)}" stroke-linecap="butt"/>`
}
function svgRectPdf(x, yBottom, yTop, w, { fill = 'none', stroke = null, sw = 0, rx = 0 } = {}) {
  const h = yTop - yBottom
  const strokeAttr = stroke ? ` stroke="${stroke}" stroke-width="${f(sw)}"` : ''
  const rxAttr = rx ? ` rx="${f(rx)}" ry="${f(rx)}"` : ''
  return `<rect x="${f(x)}" y="${f(PH - yTop)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${strokeAttr}${rxAttr}/>`
}
function headerStar() {
  const raw = [[47.33858, 812.6929], [49.08472, 806.502], [54.00567, 804.7559], [49.08472, 803.0098], [47.33858, 796.8189], [45.59244, 803.0098], [40.6715, 804.7559], [45.59244, 806.502]]
  return `<polygon points="${raw.map(([x, y]) => `${f(x)},${f(PH - y)}`).join(' ')}" fill="${GOLD}"/>`
}

function firstStep(grid, palette, routeItem, colorIdx) {
  const [, , start] = routeItem
  const x = start % 16, y = Math.floor(start / 16)
  let left = x, right = x, top = y, bottom = y
  while (left > 0 && grid[y * 16 + left - 1] === colorIdx) left--
  while (right < 15 && grid[y * 16 + right + 1] === colorIdx) right++
  while (top > 0 && grid[(top - 1) * 16 + x] === colorIdx) top--
  while (bottom < 15 && grid[(bottom + 1) * 16 + x] === colorIdx) bottom++
  const hLen = right - left + 1, vLen = bottom - top + 1
  if (vLen > hLen) {
    return {
      text: `第 ${x + 1} 列，从第 ${top + 1} 行向下拼 ${vLen} 颗。`,
      vertical: true, x, top, bottom, len: vLen,
    }
  }
  return {
    text: `第 ${y + 1} 行，从第 ${left + 1} 列向右拼 ${hLen} 颗。`,
    vertical: false, y, left, right, len: hLen,
  }
}

function loadPattern(spec) {
  const file = path.join(WORK, spec.file)
  const art = JSON.parse(fs.readFileSync(file, 'utf8'))
  const board = art.boards.find(b => b.w === 16 && b.h === 16)
  if (!board) throw new Error(`${spec.file}: missing 16×16 board`)
  const grid = Buffer.from(board.layers[0], 'base64')
  if (grid.length !== 256) throw new Error(`${spec.file}: 16×16 grid must have 256 cells`)
  const palette = art.palette
  const used = new Set(grid)
  const route = board.route
  if (!Array.isArray(route) || route.length !== used.size) throw new Error(`${spec.file}: route must cover every used colour once`)
  const seen = new Set()
  for (const item of route) {
    if (!Array.isArray(item) || item.length !== 3) throw new Error(`${spec.file}: invalid route item`)
    const [code, name, start] = item
    const idx = palette.findIndex(p => p[0] === code)
    if (idx < 0 || seen.has(idx) || typeof name !== 'string' || !name.trim() || name.length > 12 ||
      !Number.isInteger(start) || start < 0 || start >= 256 || grid[start] !== idx) {
      throw new Error(`${spec.file}: invalid route step ${code} ${name}`)
    }
    seen.add(idx)
  }
  if (seen.size !== used.size) throw new Error(`${spec.file}: route colour set differs from grid`)
  const colors = route.map(([code, routeName, start]) => {
    const idx = palette.findIndex(p => p[0] === code)
    const [, name, hex] = palette[idx]
    let count = 0
    for (const v of grid) if (v === idx) count++
    return { code, idx, name, routeName, hex, count, start, ink: labelInk(hex) }
  })
  const genericNames = new Set(['小像', '小景'])
  const short = genericNames.has(board.name) ? (art.title.split(' · ')[1] || board.name) : board.name
  const person = art.title.split(' · ')[0]
  const first = firstStep(grid, palette, route[0], colors[0].idx)
  return { ...spec, art, board, grid, palette, colors, short, person, first }
}

function drawCoverThumb(grid, palette, x0, yTop, size) {
  const cell = size / 16
  const out = []
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) {
    const hex = '#' + palette[grid[r * 16 + c]][2]
    out.push(`<rect x="${f(x0 + c * cell)}" y="${f(PH - (yTop - r * cell))}" width="${f(cell)}" height="${f(cell)}" fill="${hex}"/>`)
  }
  return out.join('')
}

function drawPattern(p, dy) {
  const out = []
  const grid = p.grid, palette = p.palette, colors = p.colors
  out.push(svgText(42.51969, 738.1417 + dy, p.short, { font: YAHEI_BOLD, weight: 700, size: 18.8, fill: INK }))
  out.push(svgText(42.51969, 714.8976 + dy, `指环王 ${p.num}    /    ${p.person}     ·     ${colors.length} 色，256 颗`, { font: YAHEI, size: 9.4, fill: MUTED }))
  out.push(svgRectPdf(300.4724, 711.7795 + dy, 756.8504 + dy, 187.0867, { rx: 5.1024, fill: '#f0f6f2' }))
  out.push(svgRectPdf(309.5433, 739.8425 + dy, 748.3465 + dy, 8.5039, { rx: 1.0205, stroke: GREEN, sw: 1.1 }))
  out.push(svgText(323.1496, 740.126 + dy, '第一笔', { font: YAHEI_BOLD, weight: 700, size: 8.7, fill: '#216352' }))
  out.push(svgText(308.9764, 721.9843 + dy, p.first.text, { font: YAHEI, size: 9, fill: INK }))

  // Right-hand thumbnail, 16 × 16 cells.
  const tx = 504.5669, tTop = 759.685 + dy, tCell = 48.189 / 16
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) {
    const hex = '#' + palette[grid[r * 16 + c]][2]
    out.push(`<rect x="${f(tx + c * tCell)}" y="${f(PH - (tTop - r * tCell))}" width="${f(tCell)}" height="${f(tCell)}" fill="${hex}"/>`)
  }

  // Main 16 × 16 chart, 5 mm per cell (80 mm square).
  const gx = 55.27559, gTop = 683.1496 + dy, gSize = 226.77165, cell = gSize / 16
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) {
    const hex = '#' + palette[grid[r * 16 + c]][2]
    out.push(`<rect x="${f(gx + c * cell)}" y="${f(PH - (gTop - r * cell))}" width="${f(cell)}" height="${f(cell)}" fill="${hex}"/>`)
  }
  // Counting grid: white every 4 cells, soft grey elsewhere.
  for (let k = 0; k <= 16; k++) {
    const major = k % 4 === 0
    const stroke = major ? '#ffffff' : '#b5bfb7'
    const sw = major ? 0.74 : 0.26
    out.push(svgLine(gx + k * cell, gTop - gSize, gx + k * cell, gTop, stroke, sw))
    out.push(svgLine(gx, gTop - k * cell, gx + gSize, gTop - k * cell, stroke, sw))
  }
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) {
    const idx = grid[r * 16 + c], pcol = palette[idx]
    out.push(svgText(gx + (c + 0.5) * cell, gTop - (r + 0.5) * cell - 2.4945, pcol[0], {
      font: CONSOLAS, weight: 700, size: 7.4, fill: labelInk(pcol[2]), anchor: 'middle',
    }))
  }
  for (let c = 0; c < 16; c++) {
    out.push(svgText(gx + (c + 0.5) * cell, gTop + 4.1102, String(c + 1), {
      font: CONSOLAS, weight: 700, size: 7.35, fill: MUTED, anchor: 'middle',
    }))
  }
  for (let r = 0; r < 16; r++) {
    out.push(svgText(49.88976, gTop - (r + 0.5) * cell - 2.3811, String(r + 1), {
      font: CONSOLAS, weight: 700, size: 7.35, fill: MUTED, anchor: 'end',
    }))
  }
  out.push(svgRectPdf(gx, gTop - gSize, gTop, gSize, { stroke: INK, sw: 0.52 }))

  // Green first-step frame.
  let fx, fyBottom, fyTop, fw
  const fr = p.first
  if (fr.vertical) {
    fx = gx + fr.x * cell; fw = cell
    fyTop = gTop - fr.top * cell; fyBottom = gTop - (fr.bottom + 1) * cell
  } else {
    fx = gx + fr.left * cell; fw = (fr.right - fr.left + 1) * cell
    fyTop = gTop - fr.y * cell; fyBottom = gTop - (fr.y + 1) * cell
  }
  out.push(svgRectPdf(fx, fyBottom, fyTop, fw, { rx: 1.7008, stroke: '#ffffff', sw: 2.8 }))
  out.push(svgRectPdf(fx, fyBottom, fyTop, fw, { rx: 1.7008, stroke: GREEN, sw: 1.65 }))

  // Legend / colour table in recommended order.
  const lx = 300.4724, lRight = 552.7559
  const headerY = gTop + 2.8347
  out.push(svgText(305.3953, headerY, '色号', { font: YAHEI_BOLD, weight: 700, size: 8.4, fill: MUTED }))
  out.push(svgText(337.3228, headerY, '颜色', { font: YAHEI_BOLD, weight: 700, size: 8.4, fill: MUTED }))
  out.push(svgText(394.0157, headerY, '推荐拼法', { font: YAHEI_BOLD, weight: 700, size: 8.4, fill: MUTED }))
  out.push(svgText(534.5386, headerY, '颗数', { font: YAHEI_BOLD, weight: 700, size: 8.4, fill: MUTED }))
  out.push(svgLine(lx, gTop - 3.4016, lRight, gTop - 3.4016, RULE, 0.5))
  const rowStep = 25.0866, rowH = 18.4252
  for (let i = 0; i < colors.length; i++) {
    const col = colors[i]
    const rowTop = 675.4961 + dy - i * rowStep, rowBottom = rowTop - rowH
    out.push(svgRectPdf(lx, rowBottom, rowTop, 26.9292, { rx: 2.83465, fill: '#' + col.hex, stroke: RULE, sw: 0.35 }))
    out.push(svgText(313.9370, rowTop - 12.4725, col.code, { font: CONSOLAS, weight: 700, size: 9.2, fill: col.ink, anchor: 'middle' }))
    out.push(svgText(337.3228, rowTop - 12.7559, col.name, { font: YAHEI, size: 9.1, fill: INK }))
    out.push(svgText(394.0157, rowTop - 12.7559, col.routeName, { font: YAHEI, size: 9.1, fill: INK }))
    out.push(svgText(551.0551, rowTop - 12.7559, String(col.count), { font: CONSOLAS, weight: 700, size: 9.6, fill: INK, anchor: 'end' }))
    out.push(svgLine(lx, rowTop - rowStep + 4.252, lRight, rowTop - rowStep + 4.252, RULE, 0.36))
  }
  return out.join('\n')
}

function drawHeader(page, section) {
  return [
    headerStar(),
    svgText(59.52756, 801.6378, 'BEADSTUDIO', { font: GEORGIA, weight: 700, size: 9, fill: INK }),
    svgLine(130.3937, 799.937, 130.3937, 810.9921, GOLD, 0.62),
    svgText(141.4488, 801.7795, `中洲行旅   /   ${section}`, { font: YAHEI, size: 9.2, fill: MUTED }),
    svgText(552.7559, 801.6378, `0${page}  /  04`, { font: GEORGIA, weight: 700, size: 10, fill: GOLD, anchor: 'end' }),
    svgLine(42.51969, 788.0315, 552.7559, 788.0315, RULE, 0.5),
  ].join('\n')
}

function drawFooter() {
  const out = [
    svgLine(42.51969, 56.69291, 552.7559, 56.69291, RULE, 0.5),
    svgText(42.51969, 36.85039, '指环王影迷创作   /   色号仅在各自图纸内使用', { font: YAHEI, size: 8, fill: MUTED }),
    svgText(281.8463, 36.85039, '校准线  50 mm', { font: YAHEI, size: 8, fill: MUTED }),
    svgText(514.5528, 36.85039, '5 mm / 格', { font: YAHEI, size: 8, fill: MUTED }),
    svgLine(357.1654, 39.68504, 498.8976, 39.68504, INK, 0.7),
  ]
  for (let i = 0; i <= 10; i++) {
    const x = 357.1654 + i * (141.73228 / 10)
    const y2 = i % 5 === 0 ? 45.07087 : 41.95276
    out.push(svgLine(x, 38.97638, x, y2, INK, 0.6))
  }
  return out.join('\n')
}

function buildHtml(patterns) {
  const pages = []
  // Page 1: cover/index plus 金戒指 (23).
  {
    const p1 = patterns[0]
    const parts = []
    parts.push(`<rect width="${f(PW)}" height="${f(PH)}" fill="#ffffff"/>`)
    parts.push(drawHeader(1, SECTIONS[0]))
    parts.push(svgText(42.51969, 739.8425, '七张入门小图', { font: KAITI, size: 27, fill: INK }))
    parts.push(svgText(552.7559, 742.1102, '16 × 16 格    /    每张 256 颗', { font: YAHEI_BOLD, weight: 700, size: 10.5, fill: GOLD, anchor: 'end' }))
    const coverSize = 59.5276, coverTop = 711.4961, firstX = 42.51969, gap = 75.1181
    patterns.forEach((p, i) => {
      const x0 = firstX + i * gap
      parts.push(drawCoverThumb(p.grid, p.palette, x0, coverTop, coverSize))
      parts.push(svgText(x0 + coverSize / 2, 633.8268, p.short, { font: YAHEI_BOLD, weight: 700, size: 9.1, fill: INK, anchor: 'middle' }))
      parts.push(svgText(x0 + coverSize / 2, 617.1024, `第 ${p.page} 页`, { font: YAHEI, size: 8.5, fill: MUTED, anchor: 'middle' }))
    })
    parts.push(svgRectPdf(42.51969, 473.3858, 595.2756, 510.2362, { rx: 7.3701, fill: '#fcf6eb' }))
    parts.push(svgText(59.52756, 566.9291, '从绿框开始', { font: YAHEI_BOLD, weight: 700, size: 11, fill: INK }))
    parts.push(svgText(59.52756, 544.252, '对照右侧色表备豆。找到绿框，先拼第一笔，接着从上到下逐色完成。', { font: YAHEI, size: 9.8, fill: INK }))
    parts.push(svgText(59.52756, 521.5748, '打印时选 A4 原始尺寸或 100%，用页脚的校准线核对比例。每张方格图边长 8 厘米。', { font: YAHEI, size: 9.8, fill: INK }))
    parts.push(svgText(59.52756, 498.8976, '电子版点上方小图可跳页。点每张色表上方的缩略图，打开作品库后选择 16 × 16 小图。', { font: YAHEI, size: 9.8, fill: INK }))
    parts.push(svgLine(42.51969, 442.2047, 283.4646, 442.2047, RULE, 0.5))
    parts.push(svgLine(311.811, 442.2047, 552.7559, 442.2047, RULE, 0.5))
    const star = [[297.6378, 449.5748], [299.2592, 443.8261], [303.8287, 442.2047], [299.2592, 440.5833], [297.6378, 434.8346], [296.0164, 440.5833], [291.4469, 442.2047], [296.0164, 443.8261]]
    parts.push(`<polygon points="${star.map(([x, y]) => `${f(x)},${f(PH - y)}`).join(' ')}" fill="${GOLD}"/>`)
    parts.push(drawPattern(p1, DY_FIRST_PAGE))
    parts.push(drawFooter())
    pages.push(parts.join('\n'))
  }
  // Pages 2–4: two patterns each.
  for (let page = 2; page <= 4; page++) {
    const parts = [`<rect width="${f(PW)}" height="${f(PH)}" fill="#ffffff"/>`, drawHeader(page, SECTIONS[page - 1])]
    const top = patterns.find(p => p.page === page && p.slot === 'top')
    const bottom = patterns.find(p => p.page === page && p.slot === 'bottom')
    parts.push(drawPattern(top, 0))
    parts.push(drawPattern(bottom, DY_BOTTOM))
    parts.push(drawFooter())
    pages.push(parts.join('\n'))
  }
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>中洲行旅 · 七张入门图纸</title>
<style>
@page{size:210mm 297mm;margin:0}
html,body{margin:0;padding:0;background:#fff}
svg{display:block;page-break-after:always;width:210mm;height:297mm}
svg:last-child{page-break-after:auto}
svg text{white-space:pre}
</style></head><body>
${pages.map(s => `<svg xmlns="http://www.w3.org/2000/svg" xml:space="preserve" width="210mm" height="297mm" viewBox="0 0 ${f(PW)} ${f(PH)}">\n${s}\n</svg>`).join('\n')}
</body></html>`
}

function browserPath() {
  const env = process.env.BEADSTUDIO_BROWSER
  const candidates = (env ? [env] : []).concat([
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ])
  const found = candidates.find(p => p && fs.existsSync(p))
  if (!found) throw new Error('未找到本机 Edge/Chrome。可用 BEADSTUDIO_BROWSER 指定浏览器路径。')
  return found
}

async function printWithBrowser(html) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'beadstudio-mini-pdf-'))
  const htmlFile = path.join(tmp, 'charts.html')
  fs.writeFileSync(htmlFile, html)
  const profile = path.join(tmp, 'profile')
  fs.mkdirSync(profile, { recursive: true })
  const dbg = 9400 + Math.floor(Math.random() * 400)
  const child = spawn(browserPath(), [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync',
    '--disable-component-update', '--user-data-dir=' + profile, '--remote-debugging-port=' + dbg,
    'file:///' + htmlFile.replace(/\\/g, '/'),
  ], { stdio: 'ignore' })
  try {
    let wsUrl = null
    for (let i = 0; i < 100 && !wsUrl; i++) {
      await new Promise(r => setTimeout(r, 120))
      try {
        const list = await (await fetch('http://127.0.0.1:' + dbg + '/json')).json()
        const page = list.find(t => t.type === 'page')
        if (page) wsUrl = page.webSocketDebuggerUrl
      } catch {}
    }
    if (!wsUrl) throw new Error('浏览器 DevTools 未就绪')
    const ws = new WebSocket(wsUrl)
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
    let id = 0
    const pending = new Map()
    ws.onmessage = e => {
      const m = JSON.parse(e.data)
      if (m.id && pending.has(m.id)) {
        const { res, rej } = pending.get(m.id)
        pending.delete(m.id)
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)
      }
    }
    const send = (method, params = {}) => new Promise((res, rej) => {
      const n = ++id
      pending.set(n, { res, rej })
      ws.send(JSON.stringify({ id: n, method, params }))
    })
    await send('Page.enable')
    await new Promise(r => setTimeout(r, 350))
    const result = await send('Page.printToPDF', {
      printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false,
      marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
      generateTaggedPDF: false, generateDocumentOutline: false,
    })
    try { ws.close() } catch {}
    return Buffer.from(result.data, 'base64')
  } finally {
    try { child.kill() } catch {}
    // Remove only the unique temp directory created above.
    try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
  }
}

function pdfHex(str) {
  const le = Buffer.from(str, 'utf16le')
  const be = Buffer.alloc(le.length)
  for (let i = 0; i < le.length; i += 2) { be[i] = le[i + 1]; be[i + 1] = le[i] }
  return 'FEFF' + be.toString('hex').toUpperCase()
}
function parsePdf(buf) {
  const s = buf.toString('latin1')
  const sx = s.lastIndexOf('startxref')
  const xrefPos = Number(s.slice(sx + 9).match(/\d+/)[0])
  const xrefText = s.slice(xrefPos)
  if (!xrefText.startsWith('xref')) throw new Error('不支持的 PDF 交叉引用格式')
  const lines = xrefText.split(/\r?\n/)
  const [start, count] = lines[1].trim().split(/\s+/).map(Number)
  if (start !== 0) throw new Error('PDF xref 起始编号异常')
  const offsets = new Array(count).fill(null)
  for (let k = 0; k < count; k++) {
    const m = lines[2 + k].match(/^(\d{10}) (\d{5}) ([nf])/)
    if (!m) throw new Error('PDF xref 行异常')
    if (m[3] === 'n') offsets[k] = Number(m[1])
  }
  const objs = new Map()
  for (let num = 1; num < count; num++) {
    const off = offsets[num]
    if (off == null) continue
    if (!s.startsWith(num + ' 0 obj', off)) throw new Error('PDF 对象偏移异常 ' + num)
    let p = off + (num + ' 0 obj').length
    while (/\s/.test(s[p])) p++
    const streamIdx = s.indexOf('stream', p)
    const endObjIdx = s.indexOf('endobj', p)
    if (streamIdx !== -1 && streamIdx < endObjIdx) {
      const dict = s.slice(p, streamIdx).trim()
      let dataStart = streamIdx + 6
      if (s[dataStart] === '\r') dataStart++
      if (s[dataStart] === '\n') dataStart++
      const lm = dict.match(/\/Length\s+(\d+)/)
      if (!lm) throw new Error('PDF 流缺少长度 ' + num)
      const len = Number(lm[1])
      objs.set(num, { dict, stream: buf.subarray(dataStart, dataStart + len) })
    } else {
      objs.set(num, { dict: s.slice(p, endObjIdx).trim(), stream: null })
    }
  }
  const trailer = s.slice(s.lastIndexOf('trailer') + 7, sx)
  const root = Number(trailer.match(/\/Root\s+(\d+)\s+0\s+R/)[1])
  const im = trailer.match(/\/Info\s+(\d+)\s+0\s+R/)
  return { objs, root, info: im ? Number(im[1]) : null, size: count }
}

function postprocess(buf, patterns) {
  const pdf = parsePdf(buf)
  const { objs } = pdf
  let maxNum = Math.max(...objs.keys())
  const addObj = (dict, stream = null) => {
    const num = ++maxNum
    objs.set(num, { dict, stream })
    return num
  }
  // Exact A4 page boxes; keep the content top-aligned by matching the root height.
  for (const o of objs.values()) {
    if (o.dict.includes('/MediaBox')) o.dict = o.dict.replace(/\/MediaBox\s*\[[^\]]*\]/g, '/MediaBox [0 0 595.2756 841.8898]')
    if (o.stream && /\/FlateDecode/.test(o.dict)) {
      let raw
      try { raw = zlib.inflateSync(o.stream) } catch { continue }
      const text = raw.toString('latin1')
      if (text.includes('0 841.91998 cm')) {
        const next = Buffer.from(text.split('0 841.91998 cm').join('0 841.8898 cm'), 'latin1')
        const comp = zlib.deflateSync(next, { level: 9 })
        o.stream = comp
        o.dict = o.dict.replace(/\/Length\s+\d+/, '/Length ' + comp.length)
      }
    }
  }
  const catalog = objs.get(pdf.root)
  const pagesRef = Number(catalog.dict.match(/\/Pages\s+(\d+)\s+0\s+R/)[1])
  const kidsMatch = objs.get(pagesRef).dict.match(/\/Kids\s*\[([^\]]*)\]/)
  if (!kidsMatch) throw new Error('PDF 页面树缺失')
  const pageRefs = [...kidsMatch[1].matchAll(/(\d+)\s+0\s+R/g)].map(m => Number(m[1]))
  if (pageRefs.length !== 4) throw new Error('PDF 页面数不是 4：' + pageRefs.length)
  for (const ref of pageRefs) {
    const o = objs.get(ref)
    o.dict = o.dict.replace(/\s*\/Annots\s*\[[^\]]*\]/g, '')
  }
  const pageAnnots = [[], [], [], []]
  const destYFor = p => p.slot === 'top' ? 771.0236 : (p.page === 1 ? 413.8583 : 405.3543)
  const rectStr = r => '[ ' + r.map(v => f(v)).join(' ') + ' ]'
  // Cover thumbnails link to their page / half-page.
  const coverSize = 59.5276, firstX = 42.51969, gap = 75.1181
  patterns.forEach((p, i) => {
    const x0 = firstX + i * gap
    const dest = `[ ${pageRefs[p.page - 1]} 0 R /XYZ 0 ${destYFor(p)} 0 ]`
    const ref = addObj(`<< /Border [ 0 0 0 ] /Contents () /Dest ${dest} /Rect ${rectStr([x0, 612.2835, x0 + coverSize, 717.1654])} /Subtype /Link /Type /Annot >>`)
    pageAnnots[0].push(ref)
  })
  // Each legend thumbnail opens its work in the web gallery.
  patterns.forEach(p => {
    const dy = p.page === 1 ? DY_FIRST_PAGE : (p.slot === 'top' ? 0 : DY_BOTTOM)
    const thumbBottom = 711.4961 + dy, thumbTop = 759.685 + dy
    const uri = `https://limsym.github.io/BeadStudio/#lotr-${p.num}`
    const ref = addObj(`<< /A << /S /URI /Type /Action /URI (${uri}) >> /Border [ 0 0 0 ] /Rect ${rectStr([496.063, thumbBottom - 2.8347, 555.5906, thumbTop + 2.8347])} /Subtype /Link /Type /Annot >>`)
    pageAnnots[p.page - 1].push(ref)
  })
  pageRefs.forEach((ref, i) => {
    if (!pageAnnots[i].length) return
    const o = objs.get(ref)
    o.dict = o.dict.replace(/\s*>>\s*$/, ` /Annots [ ${pageAnnots[i].map(n => n + ' 0 R').join(' ')} ] >>`)
  })
  // Bookmarks, same order and titles as the original booklet.
  const outlineRoot = ++maxNum
  objs.set(outlineRoot, { dict: '', stream: null })
  const items = patterns.map(p => ({ p, ref: ++maxNum, destY: destYFor(p) }))
  items.forEach((it, i) => {
    let d = `<< /Dest [ ${pageRefs[it.p.page - 1]} 0 R /XYZ 0 ${it.destY} 0 ]`
    if (i + 1 < items.length) d += ` /Next ${items[i + 1].ref} 0 R`
    d += ` /Parent ${outlineRoot} 0 R`
    if (i > 0) d += ` /Prev ${items[i - 1].ref} 0 R`
    d += ` /Title <${pdfHex(`${it.p.num} ${it.p.person} · ${it.p.short}`)}> >>`
    objs.set(it.ref, { dict: d, stream: null })
  })
  objs.set(outlineRoot, { dict: `<< /Count ${items.length} /First ${items[0].ref} 0 R /Last ${items[items.length - 1].ref} 0 R /Type /Outlines >>`, stream: null })
  // Catalog: keep bookmarks and disable print scaling by default.
  let cat = catalog.dict
  cat = cat.replace(/\s*\/Dests\s+\d+\s+0\s+R/g, '')
  cat = cat.replace(/\s*\/Outlines\s+\d+\s+0\s+R/g, '')
  cat = cat.replace(/\s*\/PageMode\s*\/\w+/g, '')
  cat = cat.replace(/\s*\/ViewerPreferences\s*<<[\s\S]*?>>/g, '')
  cat = cat.replace(/\s*>>\s*$/, ` /Outlines ${outlineRoot} 0 R /PageMode /UseNone /ViewerPreferences << /Type /ViewerPreferences /DisplayDocTitle true /PrintScaling /None >> >>`)
  catalog.dict = cat
  // Metadata preserved from the original document.
  const infoDict = `<<
/Title <${pdfHex('中洲行旅 · 七张入门图纸')}>
/Author (Pixel Garden)
/Subject <${pdfHex('指环王主题拼豆 / 16 × 16 / 每格 5 毫米')}>
/Keywords ()
/Creator (Pixel Garden)
/Producer (Pixel Garden / Microsoft Edge Skia PDF)
/CreationDate (D:20000101000000+00'00')
/ModDate (D:20000101000000+00'00')
/Trapped /False
>>`
  if (pdf.info) objs.set(pdf.info, { dict: infoDict, stream: null })
  else pdf.info = addObj(infoDict)
  // Rebuild with a classic xref table.
  const size = Math.max(...objs.keys()) + 1
  const chunks = []
  let pos = 0
  const push = x => {
    const b = Buffer.isBuffer(x) ? x : Buffer.from(x, 'latin1')
    chunks.push(b); pos += b.length
  }
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')
  const offsets = new Array(size).fill(0)
  for (const num of [...objs.keys()].sort((a, b) => a - b)) {
    const o = objs.get(num)
    offsets[num] = pos
    push(`${num} 0 obj\n`)
    if (o.stream) {
      push(o.dict + '\nstream\n')
      push(o.stream)
      push('\nendstream\nendobj\n')
    } else {
      push(o.dict + '\nendobj\n')
    }
  }
  const xrefPos = pos
  let xref = `xref\n0 ${size}\n0000000000 65535 f \n`
  for (let i = 1; i < size; i++) {
    xref += offsets[i] ? String(offsets[i]).padStart(10, '0') + ' 00000 n \n' : '0000000000 65535 f \n'
  }
  push(xref)
  const id = crypto.createHash('md5').update(Buffer.concat(chunks).subarray(0, xrefPos)).digest('hex').toUpperCase()
  push(`trailer\n<</Size ${size}\n/Root ${pdf.root} 0 R\n/Info ${pdf.info} 0 R\n/ID [<${id}><${id}>]>>\nstartxref\n${xrefPos}\n%%EOF\n`)
  return Buffer.concat(chunks)
}

async function main() {
  const patterns = SPECS.map(loadPattern)
  const html = buildHtml(patterns)
  const raw = await printWithBrowser(html)
  const finalPdf = postprocess(raw, patterns)
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, finalPdf)
  console.log(`Wrote ${path.relative(ROOT, OUT)} (${finalPdf.length} bytes)`)
  for (const p of patterns) {
    console.log(`${p.num} ${p.person} · ${p.short}: ${p.colors.length} 色，256 颗 · ${p.first.text}`)
  }
}

main().catch(err => { console.error(err.stack || err.message || err); process.exit(1) })
