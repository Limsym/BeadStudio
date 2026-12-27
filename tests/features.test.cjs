const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')

function workshop(protocol){
 const nodes=new Map(),requested=[],messages=[],renders=[]
 const $=id=>{
  if(!nodes.has(id))nodes.set(id,{setAttribute(){},click(){this.clicked=true}})
  return nodes.get(id)
 }
 let visit=0
 const ctx=vm.createContext({
  $,location:{protocol},draw(){},ref:{},ART:{},key:'12x12',fileVisit:0,st:3,
  pixel:false,navigating:null,playAgain(){},renders,window:{addEventListener(){}},
  msg:s=>messages.push(s),note:s=>messages.push(s),
  shelfTask(){const n=++visit;return ()=>n===visit&&$('shelf').open},
  document:{
   createElement(){return {remove(){}}},head:{append:s=>requested.push(s)},
   querySelector(){return null},addEventListener(){}
  }
 })
 const run=src=>vm.runInContext(src,ctx)
 const execute=file=>run(fs.readFileSync(path.join(__dirname,'../docs/程序',file),'utf8'))
 function load(s){
  const [,file]=s.src.match(/^程序\/([a-z.-]+\.js)\?v=\d+$/)
  execute(file)
  s.onload()
 }
 execute('features.js')
 return {requested,messages,renders,run,load,$}
}

for(const protocol of ['https:','file:']){
 test(protocol+' first export survives a script error and cannot outlive the save dialog',async()=>{
  const {requested,messages,renders,run,load,$}=workshop(protocol)
  $('modal').open=true
  run('pngBusy(false,false);clearPicture()')
  assert.equal(requested.length,0)
  const fail=$('one').onclick()
  assert.equal($('imageGrid').disabled,true)
  requested[0].onerror()
  await fail
  assert.equal($('imageGrid').disabled,false)
  assert.match($('fileMessage').textContent,/重试/)
  const cancel=$('all').onclick()
  run('fileVisit++')
  load(requested[1])
  run('output=layer=>renders.push(layer)')
  await cancel
  assert.equal(renders.length,0)
  await $('one').onclick()
  assert.deepEqual(renders,[3])
  assert.equal(requested.length,2)
  assert.equal(messages.length,0)
 })
 test(protocol+' file picker stays synchronous, only a failed dependency is retried',async()=>{
  const {requested,messages,renders,run,load,$}=workshop(protocol)
  $('shelf').open=true
  $('fromPicture').onclick()
  assert.equal($('picture').clicked,true)
  assert.equal(requested.length,0)
  const pick=name=>$('picture').onchange({target:{files:[{name}]}})
  const first=pick('one')
  const latest=pick('two')
  assert.equal(requested.length,2)
  load(requested[1])
  requested[0].onerror()
  await Promise.all([first,latest])
  assert.match(messages.at(-1),/未能载入/)
  const retry=pick('three')
  assert.equal(requested.length,3)
  assert.equal(requested[2].src,requested[0].src)
  load(requested[2])
  run('openPictureFile=file=>renders.push(file.name);resetPictureEditor=()=>{}')
  await retry
  await pick('four')
  assert.deepEqual(renders,['three','four'])
 })
 test(protocol+' delayed review cannot open on a different chart',async()=>{
  const {requested,renders,run,load,$}=workshop(protocol)
  const opening=$('review').onclick()
  run('key="48x60-a2"')
  load(requested[0])
  run('showReview=()=>renders.push("review")')
  await opening
  assert.equal(renders.length,0)
  await $('review').onclick()
  assert.deepEqual(renders,['review'])
 })
}
