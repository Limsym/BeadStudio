const {test} = require('node:test')
const assert = require('node:assert/strict')
const {gunzipSync,gzipSync} = require('node:zlib')
const {buildShelf,verifyShelf,card,splitThumbs} = require('../tools/build-assets.cjs')

test('published shelf, starter, previews and both game paths agree with the source works',()=>{
  const shelf = buildShelf(true)
  const keys = new Set()
  for (const work of shelf.works) {
    assert.match(work.version,/^[a-f\d]{12}$/)
    assert(!work.reference && !work.palette)
    for (const board of work.boards) {
      assert(!board.layers)
      const key = [work.id,work.revision,board.w,board.h,board.variant].join('/')
      assert(!keys.has(key),key)
      keys.add(key)
    }
  }
  const first = JSON.parse(gunzipSync(Buffer.from(shelf.starter,'base64')))
  assert.equal(first.id,shelf.works[0].id)
  assert(!first.reference)
})

test('thumbnail uses flattened cells while the full bead tally includes covered colors',()=>{
  const palette = [['A','红','ff0000'],['B','绿','00ff00'],['C','蓝','0000ff']]
  const base = Buffer.alloc(16*16,0)
  const layer = Buffer.alloc(16*16,1)
  layer[0] = 2
  const board = {w:16,h:16,variant:'b',layers:[base,layer].map(b=>b.toString('base64'))}
  const item = card({palette},board,{w:16,h:16,cells:layer})
  assert.equal(item.total,512)
  assert.equal(item.colors,3)
  assert.equal(item.variant,'b')
  assert.deepEqual(item.visible,{total:256,colors:2})
  const png = Buffer.from(item.thumb.split(',')[1],'base64')
  assert.equal(png.readUInt32BE(16),16)
  assert.equal(png.readUInt32BE(20),16)
  assert.equal(png.subarray(41,47).toString('hex'),'0000ff00ff00')
})

test('release check accepts recompressed starter, rejects mismatched contents and script injection',()=>{
  const pack = (value,level)=>gzipSync(JSON.stringify(value),{level}).toString('base64')
  const shelf = {works:[],starter:pack({id:'demo'},1)}
  const script = starter=>'const gardenShelf='+JSON.stringify({...shelf,starter})+';\n'
  verifyShelf(script(pack({id:'demo'},9)),shelf)
  assert.throws(()=>verifyShelf(script(pack({id:'different'},1)),shelf))
  assert.throws(()=>verifyShelf(script(shelf.starter)+'other();',shelf))
})

test('large shelf publishes content-addressed thumbnails and detects missing or corrupted files',()=>{
  const starter = gzipSync('{}').toString('base64')
  const board = {thumb:'data:image/png;base64,'+Buffer.alloc(512).toString('base64')}
  const works = Array.from({length:1000},(_,id)=>({id,boards:[{...board}]}))
  const expected = {works,starter}, shelf = structuredClone(expected), files = new Map()
  splitThumbs(shelf,(name,bytes)=>files.set('./thumbs/'+name,bytes))
  assert.equal(files.size,1)
  assert.match(shelf.works[0].boards[0].thumb,/^\.\/thumbs\/[a-f0-9]{12}\.png$/)
  const text = 'const gardenShelf='+JSON.stringify(shelf)+';\n'
  assert(Buffer.byteLength(text)<128*1024)
  verifyShelf(text,expected,p=>files.get(p))
  assert.throws(()=>verifyShelf(text,expected,()=>Buffer.from('corrupt')))
  assert.throws(()=>verifyShelf(text,expected,()=>{throw Error('missing')}),/missing/)
})

test('gallery thumbnails retain native chart detail and cap oversized previews',()=>{
  const palette = [['A','red','ff0000'],['B','green','00ff00']]
  for (const [w,h,expectedW,expectedH] of [[16,16,16,16],[96,120,96,120],[220,160,220,160],[512,256,256,128]]) {
    const cells = Buffer.from(Array.from({length:w*h},(_,i)=>i%2))
    const board = {w,h,layers:[cells.toString('base64')]}
    const item = card({palette},board,{w,h,cells})
    const png = Buffer.from(item.thumb.split(',')[1],'base64')
    assert.equal(png.readUInt32BE(16),expectedW)
    assert.equal(png.readUInt32BE(20),expectedH)
  }
})
