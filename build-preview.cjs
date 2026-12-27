// Build the workshop previews and the game from one catalogue. No originals
// or other editions of the same work are included in a playable level.
const fs=require('node:fs')
const path=require('node:path')
const {gzipSync,gunzipSync,deflateSync,crc32}=require('node:zlib')
const {identity,chartKey,playableChart,antPattern,antFile}=require('./docs/程序/art-store.js')
const {flatten}=require('./docs/ants/puzzle.js')
const root=path.join(__dirname,'docs')
const game=path.join(root,'ants')
const levels=[],payloads=new Map(),packed=new Map(),works=new Map(),preview={}
const previous=fs.existsSync(path.join(root,'preview.json'))?require('./docs/preview.json'):{}

for(const file of require('./docs/catalog.json')){
 if(!/^作品\/[^/]+\.bead\.json$/.test(file))throw Error(file)
 const {reference,...art}=JSON.parse(fs.readFileSync(path.join(root,file),'utf8'))
 const raw=JSON.stringify(art)
 // Avoid replacing byte-identical previews because the zlib version changed.
 const prior=previous[file]
 preview[file]=prior&&gunzipSync(Buffer.from(prior,'base64')).toString()===raw
  ?prior:gzipSync(raw,{level:9}).toString('base64')
 const boards=art.boards.filter(playableChart)
 if(!boards.length)continue
 if(!/^[a-z0-9_-]+$/.test(art.id)||!Number.isInteger(art.revision))throw Error(file)
 // Returning to the studio must still support switching sizes, validating
 // existing saves and exporting a backup of this entire work.
 works.set(identity(art)+'.json',JSON.stringify({file,art}))
 for(const b of boards){
  const {w,h,cells}=flatten(art,b),key=chartKey(art,b)
  const filename=antFile(key)
  if(payloads.has(filename)||path.basename(filename)!==filename)throw Error(key)
  const palette=[...new Set(cells)].map(i=>[i,art.palette[i][1],art.palette[i][2]])
  const body=JSON.stringify({key,cells:Buffer.from(cells).toString('base64'),palette})
  payloads.set(filename,body)
  // Decoded layout: exactly w*h colour indices, followed by a UTF-8 palette.
  // Plain JSON stays available for browsers without DecompressionStream.
  if(Math.max(w,h)>48){
   const bytes=Buffer.concat([cells,Buffer.from(JSON.stringify(palette))])
   packed.set(filename.replace(/\.json$/,'.bin'),deflateSync(bytes,{level:9}))
  }
  const title=art.title+(b.variant||art.boards.some(other=>other!==b&&other.w===w&&other.h===h)?' · '+b.name:'')
  levels.push({key,title,w,h,count:palette.length,pattern:antPattern(cells),version:crc32(body)})
 }
}
levels.sort((a,b)=>Math.max(a.w,a.h)-Math.max(b.w,b.h)||a.count-b.count)

// A single 16px-wide PNG strip is requested only when the picker is opened.
// Its rows are in manifest order, independent of personal artwork or filters.
function covers(){
 const side=16,stride=1+side*4,pixels=Buffer.alloc(stride*side*levels.length)
 levels.forEach(({w,h,key},index)=>{
  const payload=JSON.parse(payloads.get(antFile(key)))
  const cells=Buffer.from(payload.cells,'base64'),colors=[]
  for(const [id,,hex] of payload.palette)colors[id]=Buffer.from(hex+'ff','hex')
  const scale=Math.min(side/w,side/h),width=Math.round(w*scale),height=Math.round(h*scale)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=Math.floor((y+.5)*h/height)*w+Math.floor((x+.5)*w/width)
   const row=index*side+Math.floor((side-height)/2)+y,col=Math.floor((side-width)/2)+x
   colors[cells[i]].copy(pixels,row*stride+1+4*col)
  }
 })
 const uint=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
 function chunk(name,data){
  const body=Buffer.concat([Buffer.from(name),data])
  return Buffer.concat([uint(data.length),body,uint(crc32(body))])
 }
 const header=Buffer.concat([uint(side),uint(side*levels.length),Buffer.from([8,6,0,0,0])])
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
  chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}

function emit(folder,files,ext='.json'){
 fs.mkdirSync(folder,{recursive:true})
 for(const [name,data] of files)fs.writeFileSync(path.join(folder,name),data)
 // Only prune generated files in these dedicated output directories.
 for(const name of fs.readdirSync(folder)){
  if(name.endsWith(ext)&&/^[a-z0-9_-]+@\d+(-[a-z0-9-]+)?\.(json|bin)$/.test(name)&&!files.has(name))
   fs.unlinkSync(path.join(folder,name))
 }
}
const strip=levels.length?covers():null
emit(path.join(game,'levels'),payloads)
emit(path.join(game,'packed'),packed,'.bin')
emit(path.join(root,'previews'),works)
if(strip)fs.writeFileSync(path.join(game,'covers.png'),strip)
const manifest={covers:strip&&crc32(strip),levels}
fs.writeFileSync(path.join(game,'levels.json'),JSON.stringify(manifest))
// One small static request installs both the theme and the level directory.
const css=fs.readFileSync(path.join(game,'game.css'),'utf8')
fs.writeFileSync(path.join(game,'catalog.bin'),deflateSync(JSON.stringify({...manifest,css}),{level:9}))
fs.writeFileSync(path.join(root,'preview.json'),JSON.stringify(preview))
require('./tools/build-assets.cjs').buildShelf()
