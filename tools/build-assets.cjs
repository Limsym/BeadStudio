// Node 22.13+; run from the repository root.
// node build-preview.cjs             Regenerate all artwork and game derivatives.
// node tools/build-assets.cjs        Refresh just the shelf and its script URL.
// node tools/build-assets.cjs --check   Verify the release without writing files.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {crc32, deflateSync, inflateSync, gunzipSync} = require('node:zlib')
const {validArtTags,validArtCollection,identity, chartKey, antFile, antPattern} = require('../docs/程序/art-store.js')
const {flatten} = require('../docs/ants/puzzle.js')
const root = path.join(__dirname, '..', 'docs')
const bytes = file => fs.readFileSync(path.join(root, file))
const json = file => JSON.parse(bytes(file))
const encode = value => JSON.stringify(value)
const pngPrefix = 'data:image/png;base64,'
const start = 'const gardenShelf='
const maxInlineBytes = 128*1024
const maxThumbEdge = 256
const digest = data => createHash('sha256').update(data).digest('hex').slice(0,12)
const script = shelf => start+encode(shelf)+';\n'

function uint(value) {
  const n = Buffer.alloc(4)
  n.writeUInt32BE(value)
  return n
}
function chunk(name, data) {
  const body = Buffer.concat([Buffer.from(name), data])
  return Buffer.concat([uint(data.length), body, uint(crc32(body))])
}
// Both platforms use the same transparent PNG for the flower mark.
function cover(cells, board, palette) {
  const colors = palette.map(c => Buffer.from(c.hex.slice(1) + 'ff', 'hex'))
  const scale = Math.max(1, Math.ceil(288 / Math.max(board.w, board.h)))
  const width = board.w * scale, height = board.h * scale, stride = width * 4 + 1
  const rows = Buffer.alloc(stride * height)
  for (let y = 0; y < board.h; y++) {
    const line = y * scale * stride
    for (let x = 0; x < board.w; x++) {
      const rgb = colors[cells[y * board.w + x]]
      const start = line + 1 + x * scale * 4
      if (rgb) rows.fill(rgb, start, start + scale * 4)
    }
    for (let i = 1; i < scale; i++) rows.copy(rows, line + i * stride, line, line + stride)
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.concat([uint(width), uint(height), Buffer.from([8, 6, 0, 0, 0])])),
    chunk('IDAT', deflateSync(rows, {level: 9})), chunk('IEND', Buffer.alloc(0))
  ])
}
function brandIcon() {
  const palette = [], cells = Buffer.alloc(144, 255)
  require('../docs/程序/bead-core.js').gardenMark({
    fillRect(x,y) {
      let index = palette.findIndex(p => p.hex === this.fillStyle)
      if (index < 0) index = palette.push({hex: this.fillStyle}) - 1
      cells[y * 12 + x] = index
    }
  }, 0, 0, 1)
  return cover(cells, {w:12, h:12}, palette)
}
// Use nearest-neighbour sampling and an indexed PNG. A card never contains
// the high-resolution reference or the playable layers of a board.
function indexedThumbnail({w,h,cells}, palette,scale) {
  const width = Math.max(1,Math.round(w*scale)), height = Math.max(1,Math.round(h*scale))
  const rows = Buffer.alloc((width+1)*height), used = new Map()
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    const color = cells[Math.floor((y+.5)*h/height)*w+Math.floor((x+.5)*w/width)]
    if (!used.has(color)) used.set(color,used.size)
    rows[y*(width+1)+1+x] = used.get(color)
  }
  const colors = Buffer.from([...used.keys()].map(i=>i===255?'000000':palette[i][2]).join(''),'hex')
  const header = Buffer.concat([uint(width),uint(height),Buffer.from([8,3,0,0,0])])
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'), chunk('IHDR',header), chunk('PLTE',colors),
    ...(used.has(255)?[chunk('tRNS',Buffer.from([...used.keys()].map(i=>i===255?0:255)))]:[]),
    chunk('IDAT',deflateSync(rows,{level:9})), chunk('IEND',Buffer.alloc(0))
  ])
}
function thumbnail(view,palette) {
  return pngPrefix+indexedThumbnail(view,palette,Math.min(maxThumbEdge/view.w,maxThumbEdge/view.h,1)).toString('base64')
}

// Different zlib builds can encode the same pixels differently. Validate the
// chunk CRCs and compare decoded scanlines, dimensions and palette instead.
function imageData(url,maxOutputLength=maxThumbEdge*(maxThumbEdge+1)) {
  assert(Buffer.isBuffer(url)||url.startsWith(pngPrefix))
  const b = Buffer.isBuffer(url)?url:Buffer.from(url.slice(pngPrefix.length),'base64')
  assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  const chunks = []
  for (let i=8; i<b.length;) {
    const end = i+8+b.readUInt32BE(i)
    const tag = b.toString('ascii',i+4,i+8)
    assert.equal(crc32(b.subarray(i+4,end)),b.readUInt32BE(end),tag)
    const payload = b.subarray(i+8,end)
    chunks.push([tag,tag==='IDAT'?inflateSync(payload,{maxOutputLength}):payload])
    i = end+4
  }
  return chunks
}

function card(art, board, view) {
  const {w,h,name,variant} = board
  const all = new Set()
  let total = 0
  for (const layer of board.layers) {
    for (const index of Buffer.from(layer,'base64')) {
      if (index===255) continue
      total++
      all.add(index)
    }
  }
  return {
    w,h,name,variant,total,colors:all.size,
    ...(board.parts?{partCount:board.parts.lessons.length}:{}),
    ...(board.transparent?{transparent:true}:{}),
    visible:board.transparent?{total,colors:all.size}:{total:w*h,colors:new Set(view.cells).size},
    thumb:thumbnail(view,art.palette)
  }
}

function verifyGame(art,board,view,levels) {
  const key = chartKey(art,board), file = antFile(key)
  const {w,h,cells} = view
  const palette = [...new Set(cells)].map(i=>[i,art.palette[i][1],art.palette[i][2]])
  const expected = {key,cells:Buffer.from(cells).toString('base64'),palette}
  assert.deepEqual(json('ants/levels/'+file),expected,key)
  if (Math.max(w,h)>48) {
    const decoded = inflateSync(bytes('ants/packed/'+file.replace(/\.json$/,'.bin')))
    assert(decoded.subarray(0,w*h).equals(cells),key)
    assert.deepEqual(JSON.parse(decoded.subarray(w*h)),palette,key)
  }
  const sibling = art.boards.some(b=>b!==board && b.w===w && b.h===h)
  const title = art.title + (sibling?' · '+board.name:'')
  levels.push({key,title,w,h,count:palette.length,pattern:antPattern(cells),version:crc32(encode(expected))})
}
function verifyManifest(levels) {
  levels.sort((a,b)=>Math.max(a.w,a.h)-Math.max(b.w,b.h)||a.count-b.count)
  const manifest = {covers:crc32(bytes('ants/covers.png')),levels}
  assert.deepEqual(json('ants/levels.json'),manifest,'ants/levels.json')
  const {css,...compressed} = JSON.parse(inflateSync(bytes('ants/catalog.bin')))
  assert.deepEqual(compressed,manifest,'ants/catalog.bin')
  const lf = text => text.replace(/\r\n/g,'\n')
  assert.equal(lf(css),lf(bytes('ants/game.css').toString()),'ants/game.css')
}
function decodePreview(data) {
  return JSON.parse(gunzipSync(Buffer.from(data,'base64')))
}
// Once the shelf passes the inline budget, keep lightweight URLs on the cards.
// Identical thumbnails share one asset. Do not delete files from older builds:
// an open tab or a cached shelf can still refer to them.
function splitThumbs(shelf,emit) {
  if (Buffer.byteLength(script(shelf))<=maxInlineBytes) return
  const written = new Set()
  for (const work of shelf.works) for (const board of work.boards) {
    const data = Buffer.from(board.thumb.slice(pngPrefix.length),'base64')
    const filename = digest(data)+'.png'
    if (!written.has(filename)) {
      emit(filename,data)
      written.add(filename)
    }
    board.thumb = './thumbs/'+filename
  }
}
function verifyShelf(text,expected,read=bytes) {
  assert(text.startsWith(start) && text.trimEnd().endsWith(';'),'Invalid shelf script')
  const actual = JSON.parse(text.trimEnd().slice(start.length,-1))
  const inline = Buffer.byteLength(text.replace(/\r\n/g,'\n'))<=maxInlineBytes
  assert.deepEqual(decodePreview(actual.starter),decodePreview(expected.starter),'starter')
  actual.starter = expected.starter
  for (const [i,work] of actual.works.entries()) {
    for (const [j,board] of work.boards.entries()) {
      const thumb = expected.works[i].boards[j].thumb
      if (/^\.\/thumbs\/[0-9a-f]{12}\.png$/.test(board.thumb)) {
        const data = read(board.thumb)
        assert.equal(board.thumb,'./thumbs/'+digest(data)+'.png',work.id)
        board.thumb = pngPrefix+data.toString('base64')
      } else {
        assert(inline,'Excess inline thumbnails')
      }
      if (board.thumb !== thumb) {
        assert.deepEqual(imageData(board.thumb),imageData(thumb),work.id)
        board.thumb = thumb
      }
    }
  }
  assert.deepEqual(actual,JSON.parse(encode(expected)),'shelf.js is out of date')
}
function stampShelf(text,check) {
  const hash = digest(text.replace(/\r\n/g,'\n'))
  const page = bytes('index.html').toString()
  const tag = /shelf\.js\?v=[0-9a-f]{12}/g
  assert.equal(page.match(tag)?.length,1,'Expected one versioned shelf.js in index.html')
  const updated = page.replace(tag,'shelf.js?v='+hash)
  if (check) assert(updated===page,'Refresh shelf.js version in index.html')
  else if (updated!==page) fs.writeFileSync(path.join(root,'index.html'),updated)
}
function buildShelf(check=false) {
  const files = json('catalog.json'), preview = json('preview.json')
  const seen = new Set(), levels = []
  assert(files.length>0,'Empty catalog')
  if (check) assert.deepEqual(Object.keys(preview).sort(),[...files].sort(),'preview.json')
  const works = files.map(file=>{
    assert(/^作品\/[^/\\]+\.bead\.json$/.test(file),file)
    const {reference,...art} = json(file)
    const {id,revision,title,series,collection,subject,tags,defaultSize} = art
    assert(validArtTags(tags),file+' 标签有误')
    assert(validArtCollection(collection),file+' 归组有误')
    const key = identity(art)
    assert(/^[a-z0-9_-]+$/.test(id) && Number.isInteger(revision) && revision>0 && !seen.has(key),file)
    seen.add(key)
    assert(/^data:image\/(png|webp|jpeg);base64,/i.test(reference),file)
    assert(Number.isInteger(defaultSize) && art.boards[defaultSize],file)
    const body = encode({file,art})
    const version = digest(body)
    if (check) {
      assert.equal(bytes('previews/'+key+'.json').toString(),body,key)
      assert.deepEqual(decodePreview(preview[file]),art,file)
    }
    const boards = art.boards.map(board=>{
      assert.equal(board.layers.length,art.lessons.length,key)
      if(board.transparent===true){
        assert(board.layers.length===1&&!board.parts,key)
        const cells=Buffer.from(board.layers[0],'base64')
        assert(cells.length===board.w*board.h&&cells.some(i=>i!==255)&&cells.every(i=>i===255||i<art.palette.length),key)
        return card(art,board,{w:board.w,h:board.h,cells})
      }
      const view = flatten(art,board)
      if (check) verifyGame(art,board,view,levels)
      return card(art,board,view)
    })
    assert.equal(new Set(art.boards.map(b=>chartKey(art,b))).size,boards.length,key)
    return {id,revision,title,series,collection,subject,tags,defaultSize,file,version,lessons:art.lessons.map(()=>null),boards}
  })
  const shelf = {format:'bead-shelf-1',works,starter:preview[files[0]]}
  const icon = brandIcon()
  if (check) {
    assert.deepEqual(imageData(bytes('pixel-garden.png'),2**20),imageData(icon,2**20),'请同步像素花园图标')
    verifyManifest(levels)
    const text = bytes('shelf.js').toString()
    verifyShelf(text,shelf)
    stampShelf(text,true)
  } else {
    splitThumbs(shelf,(name,data)=>{
      const dir = path.join(root,'thumbs')
      fs.mkdirSync(dir,{recursive:true})
      fs.writeFileSync(path.join(dir,name),data)
    })
    const text = script(shelf)
    stampShelf(text,false)
    fs.writeFileSync(path.join(root,'shelf.js'),text)
    fs.writeFileSync(path.join(root,'pixel-garden.png'),icon)
  }
  return shelf
}
module.exports = {buildShelf,verifyShelf,card,splitThumbs,imageData,indexedThumbnail,brandIcon,cover}
if (require.main === module) {
  const check = process.argv.includes('--check')
  const {works} = buildShelf(check)
  console.log(check?'Verified':'Generated',works.length,'works,',works.reduce((n,w)=>n+w.boards.length,0),'charts')
}
