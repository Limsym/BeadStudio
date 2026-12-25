// Run with node --test tests/studio.test.cjs. No browser or packages required.
const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const {gunzipSync}=require('node:zlib')
const preview=require('../docs/preview.json')
const art=JSON.parse(gunzipSync(Buffer.from(Object.values(preview)[0],'base64')))
const scripts=['board','seaside','targets','view','surface','paint','inspection','controls','keyboard','guide','output','library','pixel-art','picture','web','backups','session'].map(name=>
 fs.readFileSync(path.join(__dirname,'../docs/程序',name+'.js'),'utf8').replace(/\nbegin\(\)\s*$/,'')
).join('\n;\n')

// Exercise the site's classic scripts with a minimal DOM. Rendering and layout
// are covered separately by the manual browser checks in the README.
function studio(index=1,offline=false){
 const noop=()=>{}
 const nodes=new Map(),storage=new Map(),events={},navigator={}
 function listen(name,fn){
  const before=events[name]
  events[name]=before?e=>{before(e);fn(e)}:fn
 }
 function element(){
  const pixels=(w,h)=>({data:new Uint8ClampedArray(4*w*h)})
  const context={fillRect:noop,strokeRect:noop,clearRect:noop,setTransform:noop,drawImage:noop,fillText:noop,
   save:noop,restore:noop,beginPath:noop,closePath:noop,rect:noop,roundRect:noop,arc:noop,clip:noop,moveTo:noop,lineTo:noop,stroke:noop,setLineDash:noop,
   translate:noop,scale:noop,fill:noop,createLinearGradient:()=>({addColorStop:noop}),
   createImageData:pixels,getImageData:(x,y,w,h)=>pixels(w,h),putImageData:noop}
  return {children:[],lastChild:{},dataset:{},style:{setProperty:noop},classList:{toggle:noop,add:noop,remove:noop},addEventListener:noop,setPointerCapture:noop,
   append(...nodes){this.children.push(...nodes);this.lastChild=nodes.at(-1);this.firstChild=this.children[0]},
   replaceChildren(...nodes){this.children=[];this.append(...nodes)},
   stepDown(){this.value=Math.max(1,+this.value-1)},stepUp(){this.value=Math.min(+this.max,+this.value+1)},
   setAttribute:noop,removeAttribute:noop,click(){if(!this.disabled)this.onclick?.()},before(node){this.previousSibling=node},
   showModal(){this.open=true},close(){this.open=false;this.onclose?.()},
   getBoundingClientRect:()=>({width:375,height:340}),querySelector:element,
   getContext:()=>context}
 }
 const context=vm.createContext({
  art:{...structuredClone(art),reference:'data:image/png;base64,AA=='},index,atob,btoa,Image:class {},Option:class {},devicePixelRatio:1,location:{protocol:offline?'file:':'https:'},
  document:{body:element(),addEventListener:noop,querySelector:()=>null,createElement:element,getElementById(id){
   if(!nodes.has(id)){
    const node=element()
    if(id==='start')Object.defineProperty(node,'textContent',{get(){
     return nodes.get('startLabel')?.textContent+' '+nodes.get('startDirection')?.textContent
    }})
    nodes.set(id,node)
   }
   return nodes.get(id)
  }},
  navigator,events,window:{navigator,addEventListener:listen},
  requestAnimationFrame:()=>1,cancelAnimationFrame:noop,setTimeout:()=>1,clearTimeout:noop,
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
 })
 const run=code=>vm.runInContext(code,context)
 run(scripts)
 run(`
  ready=true;book={format,active:'',works:{}}
  const updateWorkbench=ui
  ui=()=>{}
  bead=()=>document.createElement('canvas')
  selectWork({...art,defaultSize:index})
  catalog.set(workID,ART)
  updatePalette()
  function pointer(id,x,y,type='pointerup'){
   return {pointerId:id,pointerType:'touch',offsetX:x,offsetY:y,button:0,type,preventDefault(){}}
  }
  function nearCenter(){
   scale=z*fit;L=X/2-cx*scale;T=Y/2-cy*scale
  }
 `)
 return run
}

const mintFile='作品/初音未来-薄荷糖.bead.json'
const mint=require('../docs/'+mintFile)
test('the starter is published alongside Seaside with matching reference and fast-start data',()=>{
 const files=require('../docs/catalog.json')
 assert.deepEqual(Object.keys(preview),files)
 assert.equal(files[0],'作品/初音未来-海边末班车.bead.json')
 assert.ok(files.includes(mintFile))
 const {reference,...chart}=mint
 assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(preview[mintFile],'base64'))),chart)
 const png=fs.readFileSync(path.join(__dirname,'../artwork/初音未来-薄荷糖.png'))
 assert.equal(reference,'data:image/png;base64,'+png.toString('base64'))
 const run=studio()
 assert.equal(run(`identity(verifyArt(${JSON.stringify(mint)}))`),run('mintID'))
})

test('Mint plays from the shelf at full view, finishes in 92 strokes and keeps both artworks independent',()=>{
 const run=studio()
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  locate();paint();placeTarget();paint()
  const old=ART,oldMarks=pack(),oldFrame=focus.join()
  catalog.set(mintID,${JSON.stringify(mint)})
  tiles();$('catalog').children[1].click();paint()
 `)
 assert.ok(run('workID===mintID&&mode===3&&w===17&&h===14&&N===1&&total===238&&colorCount===7'))
 assert.ok(run('z===1&&locateZoom===1&&P[sel][0]==="C"&&$("place").textContent==="拼 7 颗"'))
 assert.ok(run('$("foot").hidden&&$("lesson").textContent.includes("拼 7 颗")'))
 run('placeTarget();paint();const mintFrame=focus.join(),mintMarks=pack();selectWork(old);paint()')
 assert.ok(run('pack()===oldMarks&&focus.join()===oldFrame&&locateZoom===2&&!$("foot").hidden'))
 run('openMint();paint()')
 assert.ok(run('pack()===mintMarks&&focus.join()===mintFrame&&filled[1]===7'))
 const actions=run(`(()=>{
  let n=1
  while(filled[1]<total&&n<240){
   if(!focus||z!==1)throw Error('Left the full board')
   $('place').click();paint();n++
  }
  return n
 })()`)
 assert.equal(actions,92)
 assert.ok(run('m.every(Boolean)&&$("percent").textContent==="100%"&&valid(snapshot())'))
 assert.ok(run('decodeBook(localStorage.getItem(webKey)).works[identity(old)].boards["96x144"].placed===oldMarks'))
 run('selectWork(old);openMint();paint()')
 assert.ok(run('filled[1]===238&&!$("viewer").open'))
})

const middleEarth=require('../docs/catalog.json').filter(file=>file.startsWith('作品/指环王-'))
const chartOnly=file=>({...JSON.parse(gunzipSync(Buffer.from(preview[file],'base64'))),reference:'data:image/png;base64,AA=='})
const ranger=chartOnly(middleEarth[0])
const autumn=chartOnly(middleEarth[1])
const jawStudy=require('../docs/studies/aragorn-48/refine.json')
test('the 48 × 60 study reproduces independent routes, halfway views and counts',()=>{
 const session=require('../docs/studies/aragorn-48/session.json')
 assert.deepEqual(session.pieces.map(p=>p.id),['O','A','B','C'])
 assert.deepEqual(jawStudy.pieces.map(p=>p.id),['B','B2','A','A2'])
 const all=[...session.pieces,...jawStudy.pieces.filter(p=>p.id.endsWith('2'))]
 for(const p of jawStudy.pieces.filter(p=>!p.id.endsWith('2'))){
  const original=session.pieces.find(v=>v.id===p.id)
  for(const key of ['first','actions','singles','half'])assert.equal(p[key],original[key])
 }
 const ids=new Set()
 const run=studio()
 run('loading=false;pixel=true;ui=updateWorkbench')
 const rehearse=run(`art=>{
  verifyArt(art)
  openGuided(art,art.boards[0]);paint()
  if(z!==1||!recipe||w!==48||h!==60||!verticalRun(focus))throw Error('Unexpected opening')
  const half=new Uint8Array(total/8),first=runCount(focus),colors=[]
  let actions=0,singles=0
  while(filled[1]<total&&actions<total){
   if(!focus||z!==1)throw Error('Lost guide')
   const n=runCount(focus),before=filled[1],next=tour.next.join(),last=tour.only
   if(colors.at(-1)!==P[sel][0]){
    colors.push(P[sel][0])
    const code=String(colors.length).padStart(2,'0')
    if(chartCode(sel)!==code||!$('hint').textContent.startsWith(code+' '))throw Error('Incorrect step number')
   }
   placeTarget();paint()
   if(filled[1]!==before+n||!last&&focus?.join()!==next)throw Error('Incorrect next stroke')
   if(n===1)singles++
   actions++
   if(before<total/2){
    const ids=historyBack.at(-1).ids.slice().sort((a,b)=>a-b)
    for(const i of ids.slice(0,total/2-before))half[i>>3]|=1<<(i&7)
   }
  }
  if(!m.every(Boolean)||!valid(snapshot()))throw Error('Incomplete trial')
  return {first,actions,singles,half:encode(half),colors:colors.join()}
 }`)
 for(const p of all){
  const art=require('../docs/studies/aragorn-48/'+p.id+'.bead.json')
  assert.ok(!ids.has(art.id)&&art.id!==ranger.id)
  assert.equal(art.boards.length,1)
  ids.add(art.id)
  const result=rehearse(art)
  for(const field of ['first','actions','singles','half'])assert.equal(result[field],p[field],p.id+' '+field)
  assert.equal(result.colors,art.boards[0].route.map(r=>r[0]).join())
 }
})
test('portrait trials only change the chin, keeping the eyes, mouth line, palette and colour order',()=>{
 for(const [id,num] of [['B',23],['A',40]]){
  const before=require('../docs/studies/aragorn-48/'+id+'.bead.json')
  const after=require('../docs/studies/aragorn-48/'+id+'2.bead.json')
  assert.deepEqual(before.palette,after.palette)
  const [b,a]=[before,after].map(art=>art.boards[0])
  assert.deepEqual(b.route.map(r=>r[0]),a.route.map(r=>r[0]))
  const original=Buffer.from(b.layers[0],'base64'),revised=Buffer.from(a.layers[0],'base64')
  let changed=0
  revised.forEach((v,i)=>{
   if(v===original[i])return
   changed++
   assert.ok(i%48>=24&&i%48<=37&&Math.floor(i/48)>=32&&Math.floor(i/48)<=40)
  })
  assert.equal(changed,num)
 }
})
test('portrait trials keep step numbers, material keys and saved boards in agreement',()=>{
 for(const id of [...'OABC','B2','A2']){
  const art=require('../docs/studies/aragorn-48/'+id+'.bead.json')
  const board=art.boards[0],palette=art.palette
  const run=studio()
  run('a=>{loading=false;pixel=true;ui=updateWorkbench;openGuided(a,a.boards[0]);paint()}')(art)
  const steps=board.route.map((_,k)=>String(k+1).padStart(2,'0'))
  assert.equal(run('$("colors").children.map(b=>b.children[1].textContent).join()'),steps.join())
  const labels=run(`(()=>{
   const create=document.createElement,labels=[]
   document.createElement=name=>{
    const node=create(name)
    if(name==='canvas')node.getContext('2d').fillText=(t,x,y,limit)=>labels.push({t,y,limit})
    return node
   }
   try{chart(0)}finally{document.createElement=create}
   return labels
  })()`)
  const byCode=new Map(board.route.map(([code],i)=>[code,steps[i]]))
  const grid=Array.from(Buffer.from(board.layers[0],'base64'),i=>byCode.get(palette[i][0]))
  assert.equal(byCode.size,palette.length)
  assert.deepEqual(Array.from(labels).filter(v=>v.limit===22).map(v=>v.t),grid)
  assert.deepEqual(Array.from(labels).filter(v=>v.y>board.h*26+222+55).map(v=>v.t),board.route.flatMap(([code,,start])=>{
   const number=byCode.get(code),name=palette.find(c=>c[0]===code)[1]
   assert.equal(grid[start],number)
   return [number,name+' · 色号 '+code,'× '+grid.filter(c=>c===number).length.toLocaleString('zh-CN')]
  }))
  run('for(let j=0;j<12;j++){placeTarget();paint()}')
  const saved=run('localStorage.getItem(webKey)'),marks=run('pack()'),frame=run('focus.join()')
  run('a=>{selectWork(a);paint()}')(mint)
  run('a=>{openGuided(a,a.boards[0]);paint()}')(art)
  assert.equal(run('pack()'),marks)
  const fresh=studio()
  fresh('(a,text)=>{loading=false;pixel=true;ui=updateWorkbench;book=decodeBook(text);selectWork(a);paint()}')(art,saved)
  assert.equal(fresh('pack()'),marks)
  assert.equal(fresh('focus.join()'),frame)
 }
})
test('every Middle-earth illustration offers the smallest available guided chart',()=>{
 assert.ok(middleEarth.length)
 const ids=new Set(),run=studio()
 for(const [i,file] of middleEarth.entries()){
  const {reference,...art}=require('../docs/'+file)
  assert.equal(art.series,'指环王')
  assert.ok(art.id.startsWith('lotr-'+String(i+1).padStart(2,'0')+'-'))
  assert.ok(!ids.has(art.id));ids.add(art.id)
  assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(preview[file],'base64'))),art)
  const stem=path.basename(file,'.bead.json')
  const png=fs.readFileSync(path.join(__dirname,'../artwork',stem+'-原画.png'))
  assert.ok(reference==='data:image/png;base64,'+png.toString('base64'),stem+' matches the bundled painting')
  const id=run('a=>identity(verifyArt(a))')({...art,reference})
  assert.equal(id,art.id+'@1')
  const study=art.boards.reduce((a,b)=>a.w*a.h<=b.w*b.h?a:b)
  if(i<3){
   assert.equal(art.boards.length,3)
   assert.equal(study,art.boards[1])
   assert.equal(study.w,16)
   assert.equal(study.h,16)
   assert.ok(art.boards[2].w*art.boards[2].h>art.boards[0].w*art.boards[0].h)
  }else{
   assert.ok(['人物','场景'].includes(art.subject))
   assert.equal(art.defaultSize,0)
   assert.ok(art.boards.every(b=>b.name&&b.w*b.h<=art.boards[0].w*art.boards[0].h))
  }
  assert.equal(run('a=>studyBoard(a)')(art),study)
  assert.ok(png.readUInt32BE(16)>=1024||png.readUInt32BE(20)>=1024)
  for(const b of art.boards){
   const grid=Buffer.from(b.layers[0],'base64')
   assert.equal(b.layers.length,1)
   assert.equal(b.route.length,new Set(grid).size)
   assert.equal(b.route.length,new Set(b.route.map(r=>r[0])).size)
   for(const [code,subject,start] of b.route){
    assert.equal(art.palette[grid[start]][0],code)
    assert.ok(subject.trim()&&subject.length<=12)
   }
  }
 }
})
test('each of the three ranger charts restores its own frame',()=>{
 const run=studio()
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  const prior=ART,hero=${JSON.stringify(ranger)}
  catalog.set(identity(hero),hero)
  function chooseSize(i){$('library').click();$('catalog').children[1].children[i].click();paint()}
  chooseSize(1)
 `)
 assert.ok(run('!$("shelf").open&&key==="16x16"&&total===256&&z===1&&guide&&recipe.length===11'))
 assert.ok(run('focus.join()==="14,254"&&$("title").textContent==="竖拼银剑"'))
 run('placeTarget();paint();locate();paint();const studyMark=pack(),studyFrame=focus.join();chooseSize(2)')
 assert.ok(run('key==="48x60"&&filled[1]===0&&recipe.length===22&&inRun(focus,44)&&z===1'))
 run('placeTarget();paint();const printMark=pack(),printFrame=focus.join();chooseSize(1)')
 assert.ok(run('pack()===studyMark&&focus.join()===studyFrame&&recipe.length===11'))
 run('chooseSize(0)')
 assert.ok(run('key==="160x200"&&total===32000&&recipe.length===43&&z===1&&verticalRun(focus)&&runCount(focus)===75'))
 run('const blade=focus.join();locate();paint()')
 assert.notEqual(run('focus.join()'),run('blade'))
 run('previousSpot();paint();placeTarget();paint();const fineMark=pack(),fineFrame=focus.join()')
 assert.ok(run('filled[1]===75&&m[35*w+144]&&m[109*w+144]'))
 run('chooseSize(2)')
 assert.ok(run('pack()===printMark&&focus.join()===printFrame&&recipe.length===22'))
 run('chooseSize(0)')
 assert.ok(run('pack()===fineMark&&focus.join()===fineFrame&&recipe.length===43'))
 run('selectWork(prior)')
 assert.ok(run('!recipe&&locateZoom===2&&seasideBoard()'))
})
test('a series link filters the shelf without changing the live board, including a small study in progress',()=>{
 const run=studio()
 const valley=autumn
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  const other=ART,hero=${JSON.stringify(ranger)},valley=${JSON.stringify(valley)}
  catalog.set(identity(hero),hero);catalog.set(identity(valley),valley)
  const selected=()=>$("catalog").children.filter(card=>!card.hidden).map(c=>c.dataset.work).join()
  const initial=encodeBook()
  openShelf('middleWorks','02')
 `)
 assert.ok(run('$("shelf").open&&selected()===[identity(hero),identity(valley)].join()&&$("middleWorks").textContent==="指环王 2"'))
 assert.ok(run('encodeBook()===initial&&ART===other&&$("startedWorks").hidden'))
 run('$("catalog").children[2].children[1].click();paint();placeTarget();paint()')
 assert.ok(run('ART===valley&&w===16&&filled[1]===5'))
 run('const marked=pack(),frame=focus.join();$("library").click();$("startedWorks").click()')
 assert.equal(run('selected()'),run('identity(valley)'))
 run('$("allWorks").click()')
 assert.equal(run('selected()'),run('[identity(other),identity(hero),identity(valley)].join()'))
 assert.ok(run('pack()===marked&&focus.join()===frame'))
 run('$("middleWorks").click();catalog.delete(identity(hero));tiles()')
 assert.ok(run('shelfGroup==="middleWorks"&&selected()===identity(valley)'))
})
test('the series can be filtered by subject and searched without disturbing the current chart',()=>{
 const run=studio()
 run('arts=>arts.forEach(a=>catalog.set(identity(a),a))')([ranger,autumn,chartOnly(middleEarth[2])])
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  locate();paint();placeTarget();paint()
  const before=encodeBook(),anchor=focus.join(),mark=pack()
  const cards=()=>Array.from($('catalog').children).filter(card=>!card.hidden)
  const numbers=()=>cards().map(card=>card.dataset.number).join()
  function query(s){$('shelfQuery').value=s;$('shelfQuery').oninput()}
  openShelf('middleWorks')
 `)
 assert.equal(run('numbers()'),'01,02,03')
 assert.ok(run('!$("middleKinds").hidden&&$("portraits").textContent==="人物 2"&&$("places").textContent==="场景 1"'))
 run('$("portraits").click()')
 assert.equal(run('numbers()'),'01,03')
 run('query("  甘 道 夫  ")')
 assert.equal(run('numbers()'),'03')
 run('query("ＡＲＡＧＯＲＮ")')
 assert.equal(run('numbers()'),'01')
 run('$("places").click()')
 assert.ok(run('!cards().length&&!$("shelfEmpty").hidden'))
 run('query("02")')
 assert.ok(run('numbers()==="02"&&$("shelfEmpty").hidden'))
 run('query("no such artwork");$("showEveryWork").click()')
 assert.ok(run('cards().length===4&&$("shelfQuery").value===""&&$("middleKinds").hidden'))
 run('$("middleWorks").click();$("portraits").click();query("gray");$("shelf").close();openShelf("middleWorks","02")')
 assert.equal(run('numbers()'),'01,02,03')
 run('$("places").click();catalog.delete("lotr-02-rivendell@1");tiles()')
 assert.ok(run('$("middleKinds").hidden&&numbers()==="01,03"'))
 assert.ok(run('!$("pocketWorks").hidden&&$("shelfPrint").hidden'))
 run('$("pocketWorks").click()')
 assert.ok(run('numbers()==="01,03"&&!$("shelfPrint").hidden'))
 run('$("allWorks").click();query("")')
 assert.ok(run('$("pocketWorks").hidden&&$("shelfPrint").hidden'))
 assert.ok(run('encodeBook()===before&&focus.join()===anchor&&pack()===mark'))
})
test('new works share the shelf search and filters without replacing its normal view or the active board',()=>{
 const run=studio()
 run('arts=>arts.forEach(a=>catalog.set(identity(a),a))')([ranger,autumn,chartOnly(middleEarth[2]),chartOnly(middleEarth[3])])
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  locate();paint();placeTarget();paint()
  const before=encodeBook(),anchor=focus.join(),mark=pack()
  const cards=()=>Array.from($('catalog').children).filter(card=>!card.hidden)
  const numbers=()=>cards().map(card=>card.dataset.number).join()
  function query(s){$('shelfQuery').value=s;$('shelfQuery').oninput()}
  const ids=Array.from(catalog.keys()).filter(id=>/^lotr-0[34]/.test(id))
  openShelf('recentWorks',null,new Set(ids))
 `)
 assert.equal(run('numbers()'),'03,04')
 assert.ok(run('$("recentWorks").textContent==="本次新增 2"&&$("portraits").textContent==="人物 1"&&$("places").textContent==="场景 1"'))
 run('$("places").click()')
 assert.equal(run('numbers()'),'04')
 run('query("１６ × １６")')
 assert.ok(run('!cards().length&&!$("shelfEmpty").hidden'))
 assert.ok(run('$("shelfPrint").hidden'))
 run('$("allKinds").click()')
 assert.equal(run('numbers()'),'03')
 run('$("middleWorks").click();query("16*16")')
 assert.equal(run('numbers()'),'01,02,03')
 run('query("轻量全景")')
 assert.equal(run('numbers()'),'04')
 run('query("16")')
 assert.equal(run('numbers()'),'')
 run('query("96x120");$("recentWorks").click()')
 assert.equal(run('numbers()'),'03,04')
 run('catalog.delete(ids[1]);tiles()')
 assert.ok(run('numbers()==="03"&&$("middleKinds").hidden'))
 run('$("shelf").close();openShelf("middleWorks","01")')
 assert.ok(run('numbers()==="01,02,03"&&$("recentWorks").hidden&&$("shelfQuery").value===""'))
 run('$("shelf").close();openShelf("middleWorks","16x16")')
 assert.ok(run('numbers()==="01,02,03"&&$("shelfQuery").value==="16×16"&&!$("shelfPrint").hidden'))
 assert.ok(run('cards().every(c=>c.firstChild.firstChild.width===16)'))
 run('$("shelf").close();openShelf("middleWorks","96x120")')
 assert.ok(run('numbers()==="03"&&$("shelfPrint").hidden'))
 assert.ok(run('encodeBook()===before&&focus.join()===anchor&&pack()===mark'))
})
test('a size or exact study title opens the matching chart and clearing the search restores the cover',()=>{
 const run=studio()
 run('arts=>arts.forEach(a=>catalog.set(identity(a),a))')([ranger,autumn,chartOnly(middleEarth[2]),chartOnly(middleEarth[18])])
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  const chosen=n=>Array.from($('catalog').children).find(c=>!c.hidden&&c.dataset.number===n)
  function choose(n){chosen(n).firstChild.click();paint()}
  function query(s){$('shelfQuery').value=s;$('shelfQuery').oninput()}
  openShelf('middleWorks');choose('19');placeTarget();paint()
  const main=pack(),centre=focus.join()
  openShelf('middleWorks')
 `)
 assert.equal(run('$("pocketWorks").textContent'),'16×16 · 4')
 run('$("pocketWorks").click()')
 assert.ok(run('chosen("19").children.length===2&&chosen("19").firstChild.firstChild.width===16'))
 run('choose("19");placeTarget();paint();const small=pack()')
 assert.ok(run('key==="16x16"&&filled[1]===11'))
 run('openShelf("middleWorks");query("白树七星");choose("19")')
 assert.ok(run('key==="16x16"&&pack()===small'))
 run('openShelf("middleWorks");$("pocketWorks").click();$("pocketWorks").click()')
 assert.ok(run('chosen("19").children.length===3&&chosen("19").firstChild.firstChild.width===152'))
 run('choose("19")')
 assert.ok(run('key==="152x190"&&pack()===main&&focus.join()===centre'))
 run('openShelf("middleWorks");query("48×60");choose("03")')
 assert.ok(run('key==="48x60"&&workID===identity(ART)&&ART.title.includes("甘道夫")'))
})
test('the Rivendell cover still opens its standard chart, and the study may be 32 square',()=>{
 const run=studio()
 const a=structuredClone(autumn),s=a.boards[1]
 s.layers=s.layers.map(b=>Buffer.concat(Array(4).fill(Buffer.from(b,'base64'))).toString('base64'))
 s.w=s.h=32
 run('a=>catalog.set(identity(a),verifyArt(a))')(a)
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  openShelf('middleWorks')
  const pair=$("catalog").children[1],cover=pair.firstChild.firstChild
 `)
 assert.ok(run('cover.width===160&&cover.height===200'))
 assert.match(run('pair.children[1].title'),/小景.*1,024 颗.*32 × 32/)
 run('pair.firstChild.click();paint()')
 assert.ok(run('key==="48x60"&&total===2880&&guide'))
 run('openShelf();$("catalog").children[1].children[1].click();paint()')
 assert.ok(run('key==="32x32"&&total===1024&&guide'))
})
test('Gandalf opens at 96 × 120 with the two other portraits available independently',()=>{
 const run=studio(),gandalf=chartOnly(middleEarth[2])
 run('a=>catalog.set(identity(a),a)')(gandalf)
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  function portrait(i){openShelf('middleWorks','03');$('catalog').children[1].children[i].click();paint()}
  portrait(0)
 `)
 assert.ok(run('key==="96x120"&&total===11520&&recipe.length===24&&runCount(focus)===17'))
 run('placeTarget();paint();const signature=pack(),next=focus.join();portrait(1)')
 assert.ok(run('key==="16x16"&&total===256&&runCount(focus)===8&&!filled[1]'))
 run('placeTarget();paint();const hat=pack();portrait(2)')
 assert.ok(run('key==="48x60"&&total===2880&&recipe.length===16&&runCount(focus)===13&&!filled[1]'))
 run('placeTarget();paint();const brim=pack();portrait(0)')
 assert.ok(run('key==="96x120"&&pack()===signature&&focus.join()===next'))
 run('portrait(1)');assert.ok(run('pack()===hat'))
 run('portrait(2)');assert.ok(run('pack()===brim'))
})
test('both Shire panoramas start at the green door and remember their own next run',()=>{
 const run=studio()
 run('arts=>arts.forEach(a=>catalog.set(identity(a),a))')([ranger,chartOnly(middleEarth[3])])
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  function panorama(i){
   openShelf('middleWorks','04')
   $('places').click()
   $('shelfQuery').value='shire';$('shelfQuery').oninput()
   const card=$('catalog').children[2]
   if(card.hidden||!$('catalog').children[1].hidden)throw Error('Incorrect subject filter')
   card.children[i].click();paint()
  }
  panorama(0)
 `)
 assert.ok(run('key==="96x120"&&recipe.length===36&&!verticalRun(focus)&&runCount(focus)===21'))
 run('placeTarget();paint();const door=pack(),nextDoor=focus.join();panorama(1)')
 assert.ok(run('key==="48x60"&&!filled[1]&&recipe.length===36&&!verticalRun(focus)&&runCount(focus)===11'))
 assert.match(run('$("catalog").children[2].children[1].title'),/轻量全景.*48 × 60/)
 run('placeTarget();paint();const smallDoor=pack(),nextSmall=focus.join();panorama(0)')
 assert.ok(run('pack()===door&&focus.join()===nextDoor&&filled[1]===21'))
 run('panorama(1)')
 assert.ok(run('pack()===smallDoor&&focus.join()===nextSmall&&filled[1]===11'))
})
test('a single chart still has a guided cover and a painting without duplicate size buttons',()=>{
 const run=studio(),a=chartOnly(middleEarth[3])
 a.boards.length=1
 run('a=>catalog.set(identity(a),verifyArt(a))')(a)
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  openShelf('middleWorks','04')
  const only=$('catalog').children[1]
 `)
 assert.ok(run('only.dataset.kind==="places"&&only.children.length===2&&only.lastChild.className==="seePrint"'))
 run('only.firstChild.click();paint()')
 assert.ok(run('studyBoard(ART)===ART.boards[0]&&key==="96x120"&&guide&&runCount(focus)===21'))
})
test('each size has its own guide, view and progress when switching between three shelf buttons',()=>{
 const run=studio()
 run('a=>{catalog.set(identity(a),a)}')(autumn)
 run(`loading=false;pixel=true;ui=updateWorkbench
  function choose(i){openShelf();$('catalog').children[1].children[i].click();paint()}
  choose(2)
 `)
 assert.ok(run('key==="160x200"&&total===32000&&recipe.length===32&&runCount(focus)===13&&z===1'))
 run('placeTarget();paint();const bigMark=pack(),bigFrame=focus.join();choose(0)')
 assert.ok(run('key==="48x60"&&!filled[1]&&recipe.length===15'))
 run('placeTarget();paint();const regularMark=pack();choose(1)')
 assert.ok(run('key==="16x16"&&!filled[1]&&recipe.length===8'))
 run('placeTarget();paint();const littleMark=pack();choose(2)')
 assert.ok(run('pack()===bigMark&&focus.join()===bigFrame'))
 run('choose(0)');assert.ok(run('pack()===regularMark'))
 run('choose(1)');assert.ok(run('pack()===littleMark'))
})
test('the size menu compares finished works at full view and keeps the drawing camera',()=>{
 const run=studio()
 run('a=>{loading=false;pixel=true;ui=updateWorkbench;selectWork(a,"144x180");paint()}')(chartOnly(middleEarth[5]))
 run(`
  function changeSize(i){$('size').onchange({target:{value:String(i)}});paint()}
  locate();paint();placeTarget();paint();zoom(2);paint()
  const mainMarks=pack(),mainFrame=focus.join(),mainView=JSON.stringify(camera())
  changeSize(1)
 `)
 assert.ok(run('key==="104x130"&&mode===1&&z===1&&!filled[1]'))
 run('locate();paint();placeTarget();paint();const light=pack();switchTo(2);changeSize(0)')
 assert.ok(run('key==="144x180"&&mode===1&&z===1&&pack()===mainMarks'))
 run('switchTo(3);paint()')
 assert.ok(run('z>1&&JSON.stringify(camera())===mainView&&focus.join()===mainFrame'))
 run('changeSize(1)')
 assert.ok(run('key==="104x130"&&mode===1&&z===1&&pack()===light'))
})
test('browsing originals handles a failed or late download without switching charts',async()=>{
 const run=studio()
 run('a=>catalog.set(identity(a),a)')(autumn)
 run(`loading=false;pixel=true;ui=updateWorkbench
  const savedBoard=ART,originalBook=encodeBook()
  openShelf()
  const print=$('catalog').children[1].lastChild
  let late,image
  Image=class{constructor(){image=this}}
  loadOriginal=()=>new Promise(r=>{late=r})
  const pendingPrint=print.onclick()
  $('closePrint').click()
  loadOriginal=async()=>false
 `)
 await run('print.onclick()')
 assert.ok(run('$("printView").open&&!$("printRetry").hidden&&$("printDownload").hidden'))
 await run('loadOriginal=async()=>true;$("printRetry").onclick()')
 run('image.naturalWidth=1122;image.naturalHeight=1402;image.onload()')
 assert.equal(run('$("printInfo").textContent'),'1122 × 1402')
 await run('late(true);pendingPrint')
 assert.ok(run('$("printFrame").firstChild===image&&!$("printDownload").hidden'))
 run('$("closePrint").click()')
 assert.ok(run('!$("printView").open&&$("shelf").open&&!$("printFrame").children.length&&savedBoard===ART&&encodeBook()===originalBook'))
})
test('a square study shows its portrait reference uncropped and without distortion',()=>{
 const run=studio()
 run('a=>openGuided(a,studyBoard(a))')(autumn)
 run(`loading=false;mode=0
  let rect
  ctx.drawImage=(img,...args)=>{if(img===ref)rect=args}
  ref.naturalWidth=1122;ref.naturalHeight=1402;paint()
 `)
 assert.ok(run('Math.abs(rect[2]/rect[3]-1122/1402)<1e-9&&Math.abs(rect[3]-h*scale)<1e-9&&rect[0]>L'))
})
test('a finger can finish the illustrated sword at full view without a tap-to-zoom detour',()=>{
 const run=studio()
 run(`loading=false;pixel=true;ui=updateWorkbench;boardInput='touch'
  const hero=${JSON.stringify(ranger)}
  openGuided(hero,hero.boards[0]);paint()
 `)
 assert.ok(run('scale<10&&$("lesson").textContent.includes("点「拼 60 颗」")'))
 run('$("place").click();paint()')
 assert.ok(run('z===1&&filled[1]===60&&m[44]&&m[59*w+44]'))
 run('boardInput="mouse";updateLesson()')
 assert.doesNotMatch(run('$("lesson").textContent'),/轻点画面/)
})
test('every guided study finishes at full view, following the preview and the colour order',()=>{
 const run=studio()
 run('loading=false;pixel=true;ui=updateWorkbench')
 for(const file of middleEarth){
  const art=chartOnly(file)
  const steps=run(`(a=>{
   openGuided(a,studyBoard(a));paint()
   const starts=[],directions=new Set()
   let count=0
   while(filled[1]<total&&count++<total){
    if(!focus||z!==1||!recipe)throw Error('Left the full view')
    const step=recipe[recipeIndex()]
    if(counts[1][sel]===nums[1][sel]){
     if(!inRun(focus,step.starts[0]))throw Error('Missed opening '+step.name)
     starts.push(P[sel][0])
    }
    if(runCount(focus)>1)directions.add(verticalRun(focus))
    const next=tour.next.join(),only=tour.only,before=filled[1],length=runCount(focus)
    placeTarget();paint()
    if(filled[1]!==before+length||!only&&focus?.join()!==next)throw Error('Preview changed')
   }
   if(!m.every(Boolean)||!valid(snapshot())||directions.size!==2)throw Error('Incomplete study')
   return starts.join()
  })(${JSON.stringify(art)})`)
  const smallest=art.boards.reduce((a,b)=>a.w*a.h<=b.w*b.h?a:b)
  assert.equal(steps,smallest.route.map(r=>r[0]).join(),art.title)
 }
})
test('every other chart opens each colour at its own anchor and keeps its declared order',()=>{
 const run=studio()
 run('loading=false;pixel=true;ui=updateWorkbench')
 const play=run(`(a,b)=>{
  openGuided(a,b);paint()
  if(key!==sizeID(b)||!recipe||filled[1])throw Error('Wrong starting chart')
  for(const [code,name,start] of b.route){
   if(P[sel][0]!==code||!inRun(focus,start)||z!==1)throw Error('Wrong opening for '+a.title+' '+key+' '+name)
   const amount=runCount(focus),before=filled[1],color=sel
   placeTarget();paint()
   if(filled[1]!==before+amount)throw Error('Could not place '+name)
   if(counts[1][color]){bulk(false);paint()}
   if(counts[1][color])throw Error('Incomplete colour '+name)
  }
  return m.every(Boolean)&&valid(snapshot())
 }`)
 for(const file of middleEarth){
  const art=chartOnly(file)
  const smallest=art.boards.reduce((a,b)=>a.w*a.h<=b.w*b.h?a:b)
  for(const b of art.boards)if(b!==smallest)assert.ok(play(art,b),art.title+' '+b.name)
 }
})
test('the Rivendell waterfall takes two full drops and the ranger’s blade stays in one piece',()=>{
 const run=studio()
 const valley=autumn
 run(`loading=false;pixel=true;ui=updateWorkbench
  const valley=${JSON.stringify(valley)},hero=${JSON.stringify(ranger)}
  openGuided(valley,studyBoard(valley));paint()
  for(let i=0;i<4;i++){bulk(false);paint()}
 `)
 assert.ok(run('P[sel][0]==="F"&&focus.join()==="99,147"&&tour.next.join()==="100,148"'))
 run('locate();paint();previousSpot();paint();placeTarget();paint()')
 assert.ok(run('focus.join()==="100,148"&&m[99]&&m[147]&&!m[100]&&!m[148]'))
 for(const i of [0,1]){
  run('openGuided(hero,hero.boards['+i+']);paint()')
  assert.ok(run('P[sel][0]==="01"&&verticalRun(focus)&&runCount(focus)===h&&focus[0]>w*.85'))
  const column=run('focus[0]')
  run('placeTarget();paint()')
  assert.ok(run('filled[1]===h&&z===1&&historyBack.at(-1).ids.every(i=>i%w==='+column+')'))
 }
})
test('both versions of Éowyn start on the long gold edge of the nose guard',()=>{
 const run=studio(),art=chartOnly(middleEarth.find(f=>f.includes('指环王-15-')))
 const opening=run(`(a,b)=>{
  openGuided(a,b);paint()
  return verticalRun(focus)&&runCount(focus)
 }`)
 const counts=art.boards.map(b=>opening(art,b))
 assert.deepEqual(counts,[19,6])
 const page=fs.readFileSync(path.join(__dirname,'../docs/index.html'),'utf8')
 assert.ok(page.includes('主图第一笔 '+counts[0]+' 颗，轻量全景 '+counts[1]+' 颗'))
})
test('a malformed optional route falls back to regular single-layer controls without losing colours',()=>{
 const run=studio()
 run(`const hero=${JSON.stringify(ranger)},route=hero.boards[0].route`)
 for(const invalid of ['null','[null,...route.slice(1)]','[route[1],...route.slice(1)]','[["A","test",-1],...route.slice(1)]','route.slice(1)']){
  run('hero.boards[0].route='+invalid+';selectWork(hero,"48x60");locate()')
  assert.ok(run('!recipe&&!guidedAxes()&&order().length===colorCount'))
 }
})

function startMint(){
 const run=studio()
 run(`loading=false;pixel=true;ui=updateWorkbench
  catalog.set(mintID,${JSON.stringify(mint)});openMint();paint()
  function place(){placeTarget();paint()}
  function outline(){bulk(false);bulk(false);bulk(false);paint()}
 `)
 return run
}

test('Mint pairs the eyes, completes the face before outlines, and keeps every D aligned with N',()=>{
 const run=startMint()
 assert.equal(run('order().map(c=>P[c][0]).join("")'),'CAEBDFG')
 const result=run(`(()=>{
  const starts=[],directions=[0,0,0],parts=[]
  for(let stroke=0;filled[1]<total&&stroke<total;stroke++){
   const [a,b]=focus,code=P[sel][0],next=tour.next.join(),last=tour.only,old=filled[1]
   const part=mintPart(a)
   if(code==='C'&&part!==parts.at(-1))parts.push(part)
   if(counts[1][sel]===nums[1][sel])starts.push([code,old,runPosition(focus,true)])
   if(old===75&&tour.reason!=='另一只眼')throw Error(tour.reason)
   if(old===77&&focus.join()!=='129,146')throw Error('Missed right eye')
   const stride=a%w===b%w?w:1
   const ids=Array.from({length:(b-a)/stride+1},(_,n)=>a+n*stride)
   directions[a===b?0:stride===1?1:2]++
   if($('place').textContent!=='拼 '+ids.length+' 颗')throw Error('Wrong count')
   place()
   if(historyBack.at(-1).ids.join()!==ids.join()||filled[1]!==old+ids.length)throw Error('Painted outside frame')
   if(!last&&focus.join()!==next)throw Error('Preview changed')
  }
  return JSON.stringify({starts,directions,parts})
 })()`)
 const {starts,directions,parts}=JSON.parse(result)
 assert.deepEqual(starts.map(([c,n])=>[c,n]),[['C',0],['A',75],['E',104],['B',134],['D',178],['F',185],['G',190]])
 assert.equal(starts[3][2],'4–13行 1列')
 assert.deepEqual(directions,[43,30,19])
 assert.deepEqual(parts,['刘海','左马尾','右马尾',''])
})

test('a vertical frame can be split, skipped, reopened, returned to, undone and redone without touching neighbours',()=>{
 const run=startMint()
 run('outline()')
 assert.ok(run('focus.join()==="51,204"&&$("lesson").textContent.includes("竖着拖")'))
 assert.ok(run('!matchesTarget([52])&&!validTarget([51,205])&&runMiddle(focus)===119'))
 run('m[119]=1;completeStroke([119],"已拼");paint()')
 assert.ok(run('focus.join()==="136,204"&&tour.next.join()==="51,102"&&$("notify").textContent.includes("向下接 5 颗")'))
 run('locate();paint();previousSpot();paint()')
 assert.ok(run('focus.join()==="136,204"&&tour.next.join()==="51,102"'))
 run('locate();paint();const stop=snapshot();load(0,stop);paint()')
 assert.ok(run('tour.first.join()==="136,204"&&focus.join()==="51,102"&&splitFrame.join()==="51,204"'))
 run('place();$("undo").click();paint()')
 assert.ok(run('filled[1]===135&&tour.first.join()==="136,204"&&focus.join()==="51,102"'))
 run('$("redo").click();paint()')
 assert.ok(run('filled[1]===139&&historyBack.at(-1).ids.join()==="51,68,85,102"'))
 run('for(let i=0;i<44&&counts[1][sel]>5;i++)place()')
 assert.ok(run('focus.join()==="136,204"&&tour.only'))
})

test('vertical clipping and the 5 by 5 detail use rows, and a freehand detour follows the sampled bead',()=>{
 const run=startMint()
 run('outline();drawCloseup(null)')
 assert.ok(run('$("where").textContent==="4–13 行 · 1 列"&&$("cellState").textContent==="待拼 10 颗"'))
 assert.ok(run('detailIndex(null)===85&&closeupHint(85,focus)==="按 D 拼 10 颗"'))
 run('pendingZoom=3;$("applyZoom").click();paint();const cropped=focus.slice(),startCount=filled[1]')
 assert.ok(run('verticalRun(focus)&&runCount(focus)<10&&visiblePart(focus)===focus'))
 run('place()')
 assert.ok(run('filled[1]===startCount+runCount(cropped)&&historyBack.at(-1).ids.every(i=>inRun(cropped,i))'))
 run('pendingZoom=1;$("applyZoom").click();paint();sampleColor(67);paint()')
 assert.ok(run('focus.join()==="67,220"&&P[sel][0]==="B"&&z===1'))
 run('chooseTool(2);paint()')
 assert.ok(run('focus[0]===focus[1]&&focus[0]%17===16&&!validTarget([67,220])'))
 run('chooseTool(0);paint()')
 assert.ok(run('focus.join()==="67,220"'))
})

test('zooming into a guided frame finishes its hidden ends before nearby specks, across reload and N',()=>{
 for(const [i,length,zoom] of [[9,44,8],[9,44,18],[3,21,20]]){
  const run=studio()
  run(`loading=false;pixel=true;ui=updateWorkbench
   $('work').getBoundingClientRect=()=>({width:326,height:223})
   const piece=${JSON.stringify(chartOnly(middleEarth[i]))}
   openGuided(piece,piece.boards[0]);paint()
   const full=focus.slice()
   pendingZoom=${zoom};$('applyZoom').click();paint()
  `)
  assert.equal(run('runCount(full)'),length)
  assert.ok(run('runCount(focus)<runCount(full)&&splitFrame.join()===full.join()'))
  assert.ok(run('tour.reason==="接完这一段"&&containsRun(full,tour.next)'))
  run('const clipped=focus.join();locate();paint();previousSpot();paint()')
  assert.ok(run('focus.join()===clipped&&!filled[1]&&splitFrame.join()===full.join()'))
  run('placeTarget();paint();const saved=snapshot();load(0,saved);paint()')
  assert.ok(run('splitFrame.join()===full.join()'))
  const remaining=run(`(()=>{
   for(let i=0;i<runCount(full)&&filled[1]<runCount(full);i++){
    if(!focus){locate();paint()}
    if(!containsRun(full,focus))throw Error('Left a clipped frame')
    placeTarget();paint()
   }
   return piecesOf(full).length
  })()`)
  assert.equal(remaining,0)
  assert.equal(run('filled[1]'),length)
 }
})
test('a compact overview keeps integer mouse coordinates on the displayed bead when there is room',()=>{
 for(const [number,index] of [[7],[10],[10,1],[14],[23],[24]]){
  const run=studio()
  run(`
   loading=false;pixel=true;ui=updateWorkbench
   $('work').getBoundingClientRect=()=>({width:326,height:223})
   const artHere=${JSON.stringify(chartOnly(middleEarth[number-1]))}
   openGuided(artHere,artHere.boards[${index??'artHere.defaultSize'}]);paint()
   function xy(i){return [Math.round(L+(i%w+.5)*scale),Math.round(T+(Math.floor(i/w)+.5)*scale)]}
   const mouse=i=>({...pointer(4,...xy(i)),pointerType:'mouse'})
  `)
  assert.ok(run('z===1&&L>0&&T>0&&L+w*scale<X&&T+h*scale<Y'))
  assert.ok(run('d.every((_,i)=>visibleCellAt(...xy(i))===i)'))
  run(`
   const offered=focus.slice(),reverse=${number%2}
   beginStroke(mouse(offered[reverse]));endStroke(mouse(offered[1-reverse]));paint()
  `)
  assert.ok(run('filled[1]===runCount(offered)&&historyBack.at(-1).ids.every(i=>inRun(offered,i))&&z===1'))
  run("rewind(historyBack,forward);paint()")
  assert.ok(run('!filled[1]&&focus.join()===offered.join()'))
  for(const bounds of ['{width:w+2,height:h+2}','{width:w+7,height:h+2}','{width:w+2,height:h+17}']){
   run("$('work').getBoundingClientRect=()=>("+bounds+");bounds();paint()")
   assert.ok(run('z===1&&scale===1&&L>0&&T>0&&L+w<X&&T+h<Y'))
   assert.ok(run('d.every((_,i)=>visibleCellAt(...xy(i))===i)'))
  }
 }
})
test('compact full view meets 2x smoothly and keeps the same bead under the wheel and pinch centre',()=>{
 const run=studio()
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  $('work').getBoundingClientRect=()=>({width:326,height:223})
  const artHere=${JSON.stringify(chartOnly(middleEarth[9]))}
  openGuided(artHere,artHere.boards[0]);paint()
  const opening=focus[0],x=L+(opening%w+.5)*scale,y=T+(Math.floor(opening/w)+.5)*scale
  const full=scale
  function pinchAt(a,b){
   beginStroke(pointer(1,x-a,y));beginStroke(pointer(2,x+a,y))
   moveStroke(pointer(1,x-b,y));moveStroke(pointer(2,x+b,y))
   endStroke(pointer(1,x-b,y));endStroke(pointer(2,x+b,y));paint()
  }
 `)
 assert.ok(run('full>1&&fit<1&&scaleAt(2)===fit*2&&scaleAt(16)===fit*16'))
 assert.ok(run('Array.from({length:21},(_,i)=>1+i/10).every(k=>scaleAt(k)<scaleAt(k+.01)&&Math.abs(levelAt(scaleAt(k))-k)<1e-9)'))
 run('pinchAt(20,25)')
 assert.ok(run('cell(x,y)===opening&&Math.abs(scale/full-1.25)<1e-8&&z>1&&z<2'))
 run('const atPinch=scale;applyCamera({x:cx,y:cy,cell:atPinch,anchored:true});positionBoard()')
 assert.ok(run('Math.abs(scale-atPinch)<1e-8&&cell(x,y)===opening'))
 run('zoom(1.8,x,y);paint()')
 assert.ok(run('z>2&&scale===z*fit&&cell(x,y)===opening'))
 run('zoom(1/1.8,x,y);paint();pinchAt(25,20)')
 assert.ok(run('z===1&&scale===full&&cell(x,y)===opening&&!filled[1]&&!touches.size&&!op'))
})
test('a clipped guide uses the space beside the ruler and previews every bead of the next stop',()=>{
 for(const [number,width,height,zoom,segments] of [
  [18,326,223,1,[52]],[18,326,223,4,[52]],[18,326,223,12,[18,17,17]],
  [18,326,223,20,[9,9,9,3,9,9,4]],[10,365,416,16,[14,14,14,2]],
  [4,258,406,12,[8,6,7]]
 ]){
  const run=studio()
  run(`loading=false;pixel=true;ui=updateWorkbench
   $('work').getBoundingClientRect=()=>({width:${width},height:${height}})
   const piece=${JSON.stringify(chartOnly(middleEarth[number-1]))}
   openGuided(piece,piece.boards[0]);paint()
   const initial=focus.slice()
   pendingZoom=${zoom};$('applyZoom').click();paint()
  `)
  for(const n of segments){
   if(!run('focus')){
    const promised=run('outsideTarget.join()')
    run('locate();paint()')
    assert.equal(run('focus.join()'),promised)
   }
   assert.ok(run('containsRun(initial,focus)&&visiblePart(focus)===focus'))
   assert.equal(run('runCount(focus)'),n)
   const above=run('filled[1]'),camera=run('[cx,cy,z].join()')
   run('placeTarget();paint()')
   assert.equal(run('[cx,cy,z].join()'),camera)
   assert.equal(run('filled[1]'),above+n)
  }
  assert.ok(run('piecesOf(initial).length===0'))
 }
})
test('a zoom preference already active at opening keeps the full doorpost in the route',()=>{
 const run=studio()
 run(`loading=false;pixel=true;ui=updateWorkbench
  const gate=${JSON.stringify(chartOnly(middleEarth[9]))}
  zoomChosen=true;locateZoom=15;openGuided(gate,gate.boards[0]);paint()
 `)
 assert.ok(run('z===15&&runCount(splitFrame)===44&&runCount(focus)<44&&focus[0]===splitFrame[0]'))
 assert.ok(run('tour.reason==="接完这一段"&&containsRun(splitFrame,tour.next)'))
})
test('a clipped eye keeps its own second bead before previewing the other eye',()=>{
 const run=startMint()
 run('bulk(false);paint();focus=[125,125];updateLesson();paint()')
 assert.ok(run('tour.next.join()==="142,142"&&tour.reason==="接着拼眼睛"'))
 run('place()')
 assert.ok(run('focus.join()==="142,142"&&tour.reason==="另一只眼"'))
})

test('N visits every unplaced Mint bead exactly once per tour even after clipping, backtracking and reloading',()=>{
 const run=startMint()
 run(`pendingZoom=3;$("applyZoom").click();paint()
  function visit(){
   const cells=new Set(),left=counts[1][sel]
   if(!focus){locate();paint()}
   for(let n=0;n<left;n++){
    const [i,j]=focus,step=i%w===j%w?w:1,old=focus.join(),next=tour.next.join(),wrap=tour.wrap
    for(let k=i;k<=j;k+=step){
     if(cells.has(k)||d[k]!==sel||m[k])throw Error('Bad stop '+k)
     cells.add(k)
    }
    locate();paint()
    if(focus.join()!==next)throw Error('N missed the preview')
    if(wrap)return cells.size===left
    if(n===1){
     previousSpot();paint()
     if(focus.join()!==old)throw Error('Lost previous frame')
     locate();paint()
     load(0,snapshot());paint()
     if(focus.join()!==next)throw Error('Lost saved frame')
    }
   }
   return false
  }`)
 for(let c=0;c<7;c++){
  assert.ok(run('visit()'))
  run('bulk(false);paint()')
 }
})

test('the beginner default does not overwrite a chosen zoom or the other artwork',()=>{
 const run=studio()
 run(`
  const prior=ART
  catalog.set(mintID,${JSON.stringify(mint)})
  pendingZoom=1.5;$("applyZoom").click();openMint()
 `)
 assert.ok(run('locateZoom===1.5&&z===1.5'))
 run('selectWork(prior)')
 assert.ok(run('locateZoom===1.5&&localStorage.getItem(zoomKey)==="1.5"'))
})

test('both Seaside routes cover every swatch once in all 24 layers, leaving the final picture intact',()=>{
 for(let index=0;index<3;index++){
  const run=studio(index)
  run(`const picture=finalGrid.slice(),all=total
   function checkLayers(){
    return seasidePlan.slice(1).every((groups,i)=>{
     const codes=groups.flatMap(group=>group.colors)
     return groups.every(g=>g.name!=='细节'&&g.colors.length)&&
      codes.length===new Set(codes).size&&codes.length===nums[i+1].filter(Boolean).length&&
      P[codes[0]][0]===lessons[i+1][2]
    })
   }`)
  assert.ok(run('checkLayers()&&!coveredMarks&&all>w*h'))
  run('$("visibleOnly").click()')
  assert.ok(run('checkLayers()&&total===w*h&&steps.slice(1).every(Boolean)'))
  assert.ok(run('picture.every((c,i)=>c===topAt(i,8,false)&&layers.slice(1).filter(l=>l[i]!==255).length===1)'))
  run('setMode(2);const empty=d.indexOf(255)')
  assert.ok(run('empty>=0&&tileAt(empty,false)===tile.paper'))
  run('for(let s=1;s<=8;s++){stage(s);bulk(true)}')
  assert.ok(run('valid(snapshot())&&visibleProgress(ART.boards[index],snapshot())===total&&picture.every((c,i)=>c===topAt(i,8,true))'))
  run('$("visibleOnly").click()')
  assert.ok(run('!coveredMarks&&total===all&&filled.reduce((n,v)=>n+v,0)===w*h'))
 }
})

test('switching Seaside layers keeps covered work in the backup and can be undone separately from a stroke',()=>{
 const run=studio()
 run(`ui=updateWorkbench;pixel=true;locateZoom=1;locate();paint()
  const covered=layers[2].findIndex(c=>c!==255)
  m[covered]=1;completeStroke([covered],"已拼");paint()
  const original=pack()
  $('visibleOnly').click();paint()
 `)
 assert.ok(run('pack()===original&&total===13824&&filled[1]===0&&d[covered]===255&&valid(snapshot())'))
 run('placeTarget();paint();const after=pack(),saved=portableData(ART)')
 assert.ok(run('after!==original&&beadCount(snapshot())===filled[1]+1&&visibleProgress(ART.boards[1],snapshot())===filled[1]'))
 run('$("undo").click();paint()')
 assert.ok(run('coveredMarks&&pack()===original'))
 run('$("undo").click();paint()')
 assert.ok(run('!coveredMarks&&m[covered]&&pack()===original&&total===26866'))
 run('$("redo").click();paint();$("redo").click();paint()')
 assert.ok(run('coveredMarks&&pack()===after'))
 run('load(0);paint()')
 assert.ok(run('!coveredMarks&&total===11968'))
 run('load(1,saved.entry.boards["96x144"]);paint()')
 assert.ok(run('coveredMarks&&pack()===after&&total===13824'))
 run('$("visibleOnly").click();paint()')
 assert.ok(run('!coveredMarks&&m[covered]&&pack()===after'))
})

test('switching Seaside layers keeps a zoomed blank blueprint and its parked camera',()=>{
 const run=studio()
 run(`stage(3);zoom(2,165,225);paint();const view=JSON.stringify(camera())
  $('visibleOnly').click();paint()`)
 assert.ok(run('mode===2&&z>1&&view===JSON.stringify(camera())&&coveredMarks'))
 run('switchTo(1);$("visibleOnly").click();switchTo(2);paint()')
 assert.ok(run('mode===2&&view===JSON.stringify(camera())&&!coveredMarks'))
})

test('small-scale Seaside station pillars stay vertical through skip, return, reload, split and undo',()=>{
 const run=guidedStudio(2)
 run(`stage(2,true);updateLesson();paint()
  for(let n=0;n<200&&(!verticalRun(focus)||runCount(focus)<30);n++){
   press('n');updateLesson();paint()
  }
  const post=focus,expected=tour.next.join(),old=pack(),mid=runMiddle(post)
 `)
 assert.ok(run('verticalRun(post)&&runCount(post)>=30&&scale<2&&z===1'))
 run('press("n");updateLesson();paint()')
 assert.ok(run('focus.join()===expected&&pack()===old'))
 run('press("N",{shiftKey:true});updateLesson();paint()')
 assert.ok(run('focus.join()===post.join()&&tour.next.join()===expected'))
 run('load(index,snapshot());updateLesson();paint()')
 assert.ok(run('focus.join()===post.join()&&tour.next.join()===expected'))
 run('m[mid]=1;completeStroke([mid],"已拼");updateLesson();paint()')
 assert.ok(run('containsRun(post,focus)&&containsRun(post,tour.next)&&runCount(focus)+runCount(tour.next)+1===runCount(post)'))
 run('press("d");updateLesson();paint();press("d");updateLesson();paint()')
 assert.ok(run('filled[2]===runCount(post)&&m.every((v,i)=>!!v===inRun(post,i))'))
 run('for(let i=0;i<3;i++){rewind(historyBack,forward);updateLesson();paint()}')
 assert.ok(run('focus.join()===post.join()&&pack()===old&&tour.next.join()===expected'))
})

test('startup builds the correct selected swatch and contrast labels',()=>{
 const run=studio()
 assert.ok(run('+$("colors").children[0].dataset.color===sel&&P[sel][0]==="C6"'))
 assert.ok(run('hintInk.length===P.length&&ink.length===P.length'))
})

test('the remaining colour filter follows completion, undo and style changes without rebuilding swatches',()=>{
 const run=studio()
 run(`
  stage(5);setMode(3);updatePalette()
  const palette=$('colors'),first=palette.children[0],n=palette.children.length
  let filtering=false,changes=0
  palette.classList.toggle=(key,active)=>{if(key==='pending')filtering=active}
  for(const b of palette.children)b.setAttribute=(key,value)=>{if(key==='aria-label')changes++}
  $('pendingOnly').click()
  palette.scrollLeft=143;palette.scrollTop=82
  styleChange(true);updatePalette();styleChange(false);updatePalette()
 `)
 assert.ok(run('pendingOnly&&filtering&&localStorage.getItem("BeadStudio:pendingOnly")==="1"'))
 assert.ok(run('n===27&&$("pendingColors").textContent==="27 色"&&palette.children[0]===first&&!changes'))
 assert.ok(run('palette.scrollLeft===143&&palette.scrollTop===82'))
 run('bulk(false);updatePalette()')
 assert.ok(run('changes===1&&first.disabled&&$("pendingColors").textContent==="26 色"'))
 run('rewind(historyBack,forward);updatePalette()')
 assert.ok(run('changes===2&&!first.disabled&&$("pendingColors").textContent==="27 色"'))
 run('bulk(true);updatePalette()')
 assert.ok(run('pendingOnly&&!filtering&&$("pendingOnly").disabled&&$("pendingColors").textContent==="0 色"'))
 run('stage(6);updatePalette()')
 assert.ok(run('filtering&&!$("pendingOnly").disabled&&palette.children[0]!==first'))
})

test('picture palettes keep the weighted RGB samples, order and repeated-cell assignments',()=>{
 const run=studio()
 run(`
  const rgb=[[33,81,74],[242,202,122],[33,81,74],[0,0,1],[224,172,100],[235,180,98],
   [255,255,255],[255,255,255],[255,255,255],[44,100,90],[0,0,1]]
  const draftColors=reduceColors(new Uint8ClampedArray(rgb.flatMap(c=>[...c,255])),4)
  const black=reduceColors(new Uint8ClampedArray(192*192*4),48)
 `)
 assert.equal(run('draftColors.colors.join()'),'163430,eab96b,ffffff')
 assert.equal(run('draftColors.indices.join()'),'0,1,0,0,1,1,2,2,2,0,0')
 assert.ok(run('black.colors.join()==="000000"&&black.indices.length===192**2&&!black.indices.some(Boolean)'))
})

test('automatic palettes merge nearby colours but keep an isolated contrasting accent',()=>{
 const run=studio()
 run(`
  const pixels=Uint8ClampedArray.from(Array.from({length:1024},(_,i)=>{
   const c=i%2?8+i%5:255-i%6
   return i===0?[255,200,32,255]:[c,c,c,255]
  }).flat())
  const gradient=Uint8ClampedArray.from(Array.from({length:256},(_,v)=>[v,v,v,255]).flat())
  const charts=mergeLevels.map((m,i)=>reduceColors(gradient,m.max,i))
  const accent=reduceColors(pixels,8,1)
 `)
 assert.ok(run('accent.colors.length===3&&accent.colors[accent.indices[0]]==="ffc820"'))
 assert.ok(run('charts.every((c,i)=>c.colors.length<=mergeLevels[i].max&&new Set(c.indices).size===c.colors.length)'))
 assert.ok(run('charts[0].colors.length>charts[1].colors.length&&charts[1].colors.length>charts[2].colors.length'))
 assert.ok(run('reduceColors(new Uint8ClampedArray(4096),8,1).colors.join()==="000000"'))
})

test('pixel tidying keeps a tiny accent on flat artwork and drops empty swatches after merging',()=>{
 const run=studio()
 run(`
  const dots=Array.from({length:1024},(_,i)=>i===31?[255,173,173]:i<50?[255,202,57]:[17,17,24])
  const sample=Uint8ClampedArray.from(dots.flatMap(c=>[...c,255]))
  const neat=pictureGrid(sample,32,32,8,1,true)
  const plain=pictureGrid(sample,32,32,8,1,false)
  const single=Uint8ClampedArray.from(Array.from({length:64},(_,i)=>i===0?[20,20,20,255]:
    i===63?[240,240,240,255]:[16,16,16,255]).flat())
  const reduced=pictureGrid(single,8,8,8,null,true)
 `)
 assert.equal(run('neat.colors[neat.indices[31]]'),'ffadad')
 assert.ok(run('plain.colors.join()===reduceColors(sample,8,1).colors.join()'))
 assert.ok(run('reduced.colors.join()==="101010,f0f0f0"&&reduced.indices[63]===1&&reduced.indices[0]===0'))
})

test('preview settings do not encode a reference until a valid picture is saved',async()=>{
 const run=studio()
 run(`
  crypto={randomUUID:()=>'test-1'}
  let encodes=0,savedArt
  $('library').click()
  photo={width:600,height:400,toDataURL(){encodes++;return 'data:image/jpeg;base64,AA=='}}
  $('limit').value=32
  for(const edge of [64,96,144,192]){$('length').value=edge;makePicture()}
  $('name').value="试拼"
  storeArtwork=async a=>{savedArt=verifyArt(a)}
 `)
 assert.ok(run('draft.boards[0].w===192&&draft.boards[0].h===128&&encodes===0'))
 await run('$("maker").onsubmit({preventDefault(){}})')
 assert.ok(run('ART===savedArt&&ART.title==="试拼"&&encodes===1&&w===192&&h===128&&!photo&&!draft'))
})

function pictureMaker(){
 const run=studio()
 run(`
  crypto={randomUUID:()=>'test-1'}
  let reads={},closed=0
  createImageBitmap=f=>new Promise((resolve,reject)=>reads[f.name]={
   ok:(width=300,height=200)=>resolve({width,height,close:()=>closed++}),fail:reject
  })
  function pictureInput(name){
   const input={files:[{name,type:'image/png',size:1200}]}
   const pending=$('picture').onchange({target:input})
   if(input.value!=='')throw Error('cannot reselect the same file')
   return pending
  }
  $('library').click();$('length').value=64;$('limit').value=16
 `)
 return run
}

test('small pictures support all four short presets and arbitrary whole edges with live counts',async()=>{
 const run=pictureMaker()
 await run('const decoding=pictureInput("small");reads.small.ok(200,300);decoding')
 for(const edge of [16,24,32,48,64,96,144,192]){
  run(`$('length').value=${edge};$('length').onchange()`)
  const width=Math.round(edge*2/3)
  assert.equal(run('draft.boards[0].w'),width)
  assert.equal(run('draft.boards[0].h'),edge)
  assert.ok(run(`$('details').textContent.includes(fmt(${edge*width})+' 颗')&&!$('createArt').disabled`))
 }
 run('$("length").value="custom";$("length").onchange()')
 for(const edge of ['',7,8,15.5,225]){
  run(`$('customLength').value=${JSON.stringify(edge)};$('customLength').oninput()`)
  assert.ok(run('!draft&&$("createArt").disabled&&!$("customLength").disabled&&$("pictureStatus").textContent'))
 }
 run('$("customLength").value=27;$("customLength").oninput()')
 assert.ok(run('draft.boards[0].h===27&&draft.boards[0].w===18&&!$("createArt").disabled'))
 run('$("length").value=16;$("length").onchange()')
 assert.ok(run('$("customLength").disabled&&$("customRow").hidden&&draft.boards[0].h===16'))
})

test('older picture artwork can be resized after saving and both sizes keep independent marks',async()=>{
 const run=pictureMaker()
 await run('const decoding=pictureInput("stripes");reads.stripes.ok(300,300);decoding')
 await run(`
  loading=false
  let writes=0,serial=0
  crypto.randomUUID=()=>String(++serial)
  Image=class {width=300;height=300;async decode(){}}
  storeArtwork=async a=>{verifyArt(a);catalog.set(identity(a),a);writes++}
  const submit=()=>$('maker').onsubmit({preventDefault(){}})
  photo.toDataURL=()=>'data:image/jpeg;base64,AA=='
  delete draft.colorLimit
  delete draft.pixelTidy
  submit()
 `)
 await run(`
  const original=ART,primary=workID
  locate();paint();placeTarget()
  const first=pack()
  function changeSize(value){return $('size').onchange({target:{value}})}
  changeSize('resize')
 `)
 assert.ok(run('draft===original&&existingSize===original&&$("createArt").disabled&&$("name").readOnly&&!$("tidy").checked'))
 run('$("length").value=24;$("length").onchange();$("cancelPic").click()')
 assert.ok(run('ART===original&&pack()===first&&!$("shelf").open&&writes===1'))
 await run('changeSize("resize")')
 await run('$("length").value=24;$("length").onchange();submit()')
 assert.ok(run('w===24&&h===24&&!placedCount()&&writes===2&&ART!==original&&samePicture(ART,original)'))
 run('const second=workID;locate();paint();placeTarget();const next=pack();changeSize("picture:"+primary)')
 assert.ok(run('ART===original&&pack()===first&&w===64&&mode===1&&z===1'))
 await run('changeSize("resize")')
 run('$("length").value=24;$("length").onchange()')
 assert.ok(run('existingSize===catalog.get(second)&&!$("limit").disabled&&!$("createArt").disabled'))
 await run('submit()')
 assert.ok(run('workID===second&&pack()===next&&writes===2&&ART.reference===original.reference'))
 run('changeSize("picture:"+identity(art))')
 assert.ok(run('workID===second&&pack()===next'))
})

test('pixel tidying can be previewed and saved independently, including at the same size and colour cap',async()=>{
 const run=pictureMaker()
 await run('const decoding=pictureInput("art");reads.art.ok(300,300);decoding')
 assert.ok(run('$("tidy").checked&&draft.pixelTidy===true'))
 await run(`
  loading=false
  let writes=0,serial=0
  crypto.randomUUID=()=>String(++serial)
  Image=class {width=300;height=300;async decode(){}}
  storeArtwork=async a=>{verifyArt(a);catalog.set(identity(a),a);writes++}
  photo.toDataURL=type=>'data:'+type+';base64,AA=='
  const submit=()=>$('maker').onsubmit({preventDefault(){}})
  const resize=()=>$('size').onchange({target:{value:'resize'}})
  function toggle(){const t=$('tidy');t.checked=!t.checked;t.onchange()}
  submit()
 `)
 assert.ok(run('ART.pixelTidy&&ART.reference.startsWith("data:image/png")'))
 await run('const original=ART;locate();paint();placeTarget();const first=pack();resize()')
 assert.ok(run('$("tidy").checked&&existingSize===original&&$("createArt").disabled'))
 run('toggle()')
 assert.ok(run('!draft.pixelTidy&&!existingSize&&!$("createArt").disabled'))
 await run('submit()')
 assert.ok(run('ART!==original&&samePicture(ART,original)&&!placedCount()&&writes===2&&w===64'))
 await run('resize()')
 run('toggle()')
 assert.ok(run('existingSize===original&&$("createArt").textContent==="继续这个版本"'))
 await run('submit()')
 assert.ok(run('ART===original&&pack()===first&&writes===2'))
 assert.equal(run('pictureReference({toDataURL:t=>t==="image/png"?"x".repeat(1000001):t})'),'image/jpeg')
})

test('picture colour caps are editable independently of size, including after saving',async()=>{
 const run=pictureMaker()
 await run('const decoding=pictureInput("stripes");reads.stripes.ok(300,300);decoding')
 run(`
  loading=false
  let writes=0,serial=0
  crypto.randomUUID=()=>String(++serial)
  Image=class {width=300;height=300;async decode(){}}
  storeArtwork=async a=>{verifyArt(a);catalog.set(identity(a),a);writes++}
  const submit=()=>$('maker').onsubmit({preventDefault(){}})
  photo.toDataURL=()=>'data:image/jpeg;base64,AA=='
  function cap(n){$('limit').value=String(n);$('limit').onchange()}
  function custom(n){$('customLimit').value=n;$('customLimit').oninput()}
  function resize(){return $('size').onchange({target:{value:'resize'}})}
 `)
 for(const n of [2,4,8,12,16,32,48])assert.equal(run('cap('+n+');draft.colorLimit'),n)
 run('cap("custom")')
 for(const n of ['',0,1.25,129])assert.ok(run('custom('+JSON.stringify(n)+');!draft&&$("createArt").disabled'))
 for(const n of [1,128,7])assert.equal(run('custom('+n+');draft.colorLimit'),n)
 await run('submit()')
 await run('const first=ART;locate();paint();placeTarget();const saved=pack();resize()')
 assert.ok(run('draft===first&&!$("limit").disabled&&$("createArt").disabled'))
 await run('cap(4);submit()')
 assert.ok(run('w===64&&ART.colorLimit===4&&samePicture(ART,first)&&!placedCount()&&writes===2'))
 await run('resize()')
 run('cap("custom");custom(7)')
 assert.ok(run('draft===first&&existingSize===first&&!$("customLimit").disabled'))
 await run('submit()')
 assert.ok(run('ART===first&&pack()===saved&&placedCount()>0&&writes===2'))
 await run('resize()')
 await run('cap(8);submit()')
 await run('const manual=ART;resize()')
 run('cap("auto")')
 assert.ok(run('!existingSize&&draft.colorTolerance===1&&draft.colorLimit===8&&!$("tolerance").disabled'))
 await run('submit()')
 await run('const automatic=ART;resize()')
 assert.ok(run('existingSize===automatic&&$("limit").value==="auto"&&$("tolerance").value==="1"'))
 run('$("tolerance").value="0";$("tolerance").onchange()')
 assert.ok(run('!existingSize&&draft.colorLimit===12&&draft.colorTolerance===0'))
 run('cap(8)')
 assert.ok(run('existingSize===manual&&$("toleranceRow").hidden&&$("tolerance").disabled'))
 await run('submit()')
 assert.ok(run('ART===manual&&writes===4'))
})

test('only the latest photo can display a preview, including after closing and reopening the shelf',async()=>{
 const run=pictureMaker()
 await run(`
  const a=pictureInput('first'),b=pictureInput('second'),c=pictureInput('last')
  reads.last.ok(192,96);reads.first.ok(96,192);reads.second.fail()
  Promise.all([a,b,c])
 `)
 assert.ok(run('closed===2&&draft.boards[0].w===64&&draft.boards[0].h===32&&$("name").value==="last"'))
 assert.ok(run('$("pictureColors").children.reduce((n,item)=>n+item.style.flexGrow,0)===2048&&!$("pictureStatus").textContent'))
 await run(`
  const lateRead=pictureInput('late')
  $('dismiss').click();$('library').click();reads.late.ok();lateRead
 `)
 assert.ok(run('closed===3&&!draft&&!photo&&$("maker").hidden&&!$("gallery").hidden&&$("shelf").open'))
 await run(`
  const more=pictureInput('pending')
  let blocked=false
  $('shelf').oncancel({preventDefault(){blocked=true}})
  reads.pending.ok();more
 `)
 assert.ok(run('blocked&&closed===4&&!draft&&!photo&&$("maker").hidden&&$("shelf").open'))
})

test('a small or unreadable replacement clears the old draft and can be corrected in place',async()=>{
 const run=pictureMaker()
 await run('const a=pictureInput("panorama");reads.panorama.ok(1000,80);a')
 assert.ok(run('!draft&&photo&&$("createArt").disabled&&$("pictureStatus").textContent.includes("8 格")'))
 run('$("length").value=144;$("length").onchange()')
 assert.ok(run('draft.boards[0].h===12&&!$("createArt").disabled&&!$("pictureStatus").textContent'))
 run('const b=pictureInput("second")')
 assert.ok(run('!draft&&!photo&&$("createArt").disabled&&!$("pictureColors").children.length'))
 await run('reads.second.fail();b')
 assert.ok(run('!draft&&!photo&&!$("details").textContent&&$("pictureStatus").textContent.includes("32 MB")'))
})

test('a pending picture save is single-shot and never switches artwork over a later edit',async()=>{
 const run=pictureMaker()
 await run('const a=pictureInput("one");reads.one.ok();a')
 run(`
  const first=ART
  let writes=0,finish
  photo.toDataURL=()=>'data:image/jpeg;base64,AA=='
  storeArtwork=async art=>{writes++;await new Promise(ok=>finish=ok);catalog.set(identity(art),art)}
  const submit=()=>$('maker').onsubmit({preventDefault(){}})
  const writing=submit();submit()
 `)
 assert.ok(run('writes===1&&$("createArt").disabled&&$("length").disabled&&$("cancelPic").disabled'))
 run('$("dismiss").click();locate();paint();placeTarget();const before=pack();$("library").click()')
 await run('const nextPhoto=pictureInput("two");reads.two.ok(128,96);nextPhoto')
 await run('finish();writing')
 assert.ok(run('filled[st]>0&&pack()===before&&ART===first&&catalog.size===2&&$("shelf").open'))
 assert.ok(run('$("name").value==="two"&&draft.boards[0].h===48&&!$("createArt").disabled'))
 run('photo.toDataURL=()=>"data:image/jpeg;base64,AA==";storeArtwork=async()=>{throw Error("quota")}')
 await run('submit()')
 assert.ok(run('ART===first&&draft&&photo&&!$("createArt").disabled&&!$("length").disabled&&$("pictureStatus").textContent'))
})

test('decode preserves all byte values across chunks, and thumbnails composite only nonblank cells',()=>{
 const run=studio()
 run(`
  const bytes=Uint8Array.from({length:50001},(_,i)=>i%256)
  const grid=make(3,1),g=grid.getContext('2d')
  let rgba,uploads=0
  g.putImageData=image=>{rgba=image.data;uploads++}
  paintGrid(grid,[[0,255,1],[1,255,255]],colorBytes([['a','','0a0716'],['b','','2f8dbb']]))
 `)
 assert.equal(run('decode(encode(bytes)).every((c,i)=>c===bytes[i])'),true)
 assert.equal(run('uploads'),1)
 assert.equal(run('rgba.join()'),'47,141,187,255,0,0,0,0,47,141,187,255')
 assert.throws(()=>run('decode("!not-base64")'))
})

test('codes keep at least 4.5:1 contrast over real colours and all greys, including faded hints',()=>{
 const run=studio()
 const light=rgb=>rgb.reduce((sum,c,i)=>sum+[.2126,.7152,.0722][i]*(c<=10?c/3294.6:((c/255+.055)/1.055)**2.4),0)+.05
 const colors=run('paletteRGB.push(...Array.from({length:256},(_,i)=>[i,i,i]));paletteRGB')
 for(const alpha of [1,.77,.52,.16,.22]){
  const labels=run(alpha<.3?'paletteRGB.map(()=>mutedInk)':'labelInk('+alpha+')')
  colors.forEach((color,i)=>{
   const hex=labels[i].slice(1),rgb=(hex.length===3?hex.replace(/./g,'$&$&'):hex).match(/../g).map(v=>parseInt(v,16))
   const foreground=light(rgb),background=light(color.map((v,k)=>Math.round(v*alpha+[251,251,247][k]*(1-alpha))))
   assert.ok(Math.max(foreground/background,background/foreground)>=4.5)
  })
 }
})

test('a blueprint labels just the target beads and counts every visible colour once in its legend',()=>{
 const run=studio(0)
 run(`
  const originalCreate=document.createElement,labels=[]
  document.createElement=name=>{
   const node=originalCreate(name)
   if(name==='canvas')node.getContext('2d').fillText=(text,x,y,limit)=>labels.push({text,x,y,limit})
   return node
  }
  P[0][0]='B00';P[0][1]='abcdefghijklmno1'
  function checkChart(k){
   labels.length=0
   const canvas=chart(k),rows=labels.filter(v=>v.y>h*26+222+55)
   const counts=rows.filter(v=>v.text.startsWith('× ')).map(v=>+v.text.slice(2).replaceAll(',',''))
   const codes=labels.filter(v=>v.limit===22)
   return codes.length===(k?steps[k]:w*h)&&counts.reduce((a,b)=>a+b,0)===codes.length&&
    counts.length===(k?nums[k].filter(Boolean).length:colorCount)&&
    rows.every(v=>v.limit>0&&v.y<canvas.height&&v.x<canvas.width)
  }
 `)
 assert.ok(run('checkChart(0)&&checkChart(5)'))
})

test('all sizes can complete eight layers and undo or redo the last layer',()=>{
 for(const index of [0,1,2]){
  const run=studio(index)
  run('for(let s=1;s<=N;s++){stage(s);bulk(true)}')
  assert.equal(run('filled.reduce((a,b)=>a+b,0)'),run('total'))
  assert.ok(run('counts.every(layer=>layer.every(n=>n===0))'))
  assert.ok(run('finalGrid.every((c,i)=>c===topAt(i,N,true))'))
  assert.ok(run('valid(snapshot())'))
  run('rewind(historyBack,forward)')
  assert.equal(run('filled[N]'),0)
  assert.ok(run('filled.slice(1,N).every((n,j)=>n===steps[j+1])'))
  run('rewind(forward,historyBack)')
  assert.equal(run('filled[N]'),run('steps[N]'))
 }
})

test('a single full-board dab dirties just one tile and rollback restores its hint',()=>{
 const run=studio(2)
 run(`
  locateZoom=1;locate();nearCenter()
  const i=focus[0],rects=[]
  paintOverview(ctx,true)
  const initial=surface
  surface.g.putImageData=(data,x,y,...rect)=>rects.push(rect)
  paintOverview(ctx,true)
 `)
 assert.ok(run('!rects.length&&surface.cells[i]===tile.hint+sel'))
 run('op={ids:[]};dab(i);paintOverview(ctx,true)')
 assert.ok(run('surface===initial&&surface.cells[i]===tile.placed+sel&&rects.length===1'))
 assert.ok(run('rects[0].join()===[i%w*surface.s,Math.floor(i/w)*surface.s,surface.s,surface.s].join()'))
 run('rollback();paintOverview(ctx,true)')
 assert.ok(run('surface.cells[i]===tile.hint+sel&&rects[0].join()===rects[1].join()'))
 run('styleChange(true);paintOverview(ctx,true)')
 assert.ok(run('surface!==initial&&surface.beads===beads&&sheet.beads===beads'))
})

test('overview outlines only sparse pale hints, sharing edges and tracking provisional changes',()=>{
 const run=studio()
 run(`
  locateZoom=1;locate();positionBoard()
  const lines=[]
  ctx.stroke=()=>lines.push(ctx.strokeStyle)
  paintOverview(ctx,true)
 `)
 assert.ok(run('!surface.outline&&!lines.length'))
 run(`
  stage(8);positionBoard();paintOverview(ctx,true)
  const loops=surface.outline,i=d.indexOf(sel),state=pack()
 `)
 assert.ok(run('P[sel][0]==="D7"&&lines.length===1&&loops.length>0&&loops.length<counts[st][sel]'))
 run('paintOverview(ctx,true);spotlight=true;paintOverview(ctx,true);spotlight=false')
 assert.ok(run('lines.length===2&&surface.outline===loops'))
 run('op={ids:[]};dab(i);paintOverview(ctx,true)')
 assert.ok(run('JSON.stringify(loops)!==JSON.stringify(surface.outline)'))
 run('rollback();paintOverview(ctx,true)')
 assert.ok(run('JSON.stringify(loops)===JSON.stringify(surface.outline)&&pack()===state'))
 run('lines.length=0;guide=false;paintOverview(ctx,false);guide=true;chooseTool(1);paintOverview(ctx,true)')
 assert.ok(run('!lines.length&&pack()===state'))
})

test('small-scale and detailed drawing share the same visible layers, hints and blueprint',()=>{
 const run=studio()
 run(`
  bulk(true);stage(2)
  const empty=d.findIndex(c=>c===255),target=d.indexOf(sel)
  const other=d.findIndex(c=>c!==255&&c!==sel)
 `)
 assert.ok(run('tileAt(empty,true)===tile.lower+layers[1][empty]'))
 assert.ok(run('tileAt(target,true)===tile.hint+sel&&tileAt(other,true)===tile.muted+d[other]'))
 run('solo=true')
 assert.ok(run('tileAt(empty,true)===tile.paper'))
 run('solo=false;guide=false')
 assert.ok(run('tileAt(target,false)===tile.placed+layers[1][target]'))
 run('setMode(2)')
 assert.ok(run('tileAt(empty,false)===tile.ghost+layers[1][empty]&&tileAt(target,false)===tile.chart+sel'))
 run('setMode(1)')
 assert.ok(run('tileAt(target,false)===tile.placed+finalGrid[target]'))
})

test('chart borders mark only the perimeter of pending cells, including corners, holes and row boundaries',()=>{
 const run=pattern(['###','###','###'])
 const mismatch=run(`
  (()=>{
   for(let bits=0;bits<512;bits++){
    // The same mask can be built from unplaced colours or from placed beads.
    for(const completed of [true,false]){
     for(let i=0;i<9;i++){
      const on=(bits>>i)&1
      m[i]=completed?1-on:0;d[i]=completed?sel:on?sel:1
     }
     function inside(x,y){return x>=0&&x<3&&y>=0&&y<3&&(bits&(1<<(y*3+x)))!==0}
     for(let i=0;i<9;i++){
      const x=i%3,y=Math.floor(i/3),active=inside(x,y)
      const sides=[inside(x,y-1),inside(x+1,y),inside(x,y+1),inside(x-1,y)]
      let expected=0
      sides.forEach((a,b)=>{if(a!==active)expected+=1<<b})
      if(active&&expected)expected+=16
      if(expected!==chartEdges(i))return {i,bits,completed,expected}
     }
    }
   }
   return null
  })()
 `)
 assert.equal(mismatch,null)
})

test('a partial blueprint shows progress at both scales, clears it on completion and never leaks into the board',()=>{
 const run=studio()
 run(`
  pixel=true;locateZoom=1;locate();paint()
  const index0=focus[0],savedColor=sel
  placeTarget();paint();switchTo(2);paint()
  const unfilledCell=d.findIndex((c,i)=>c===sel&&!m[i]),stamp=pack()
 `)
 assert.ok(run('surface.cells[index0]===tile.checked+savedColor&&surface.cells[unfilledCell]===tile.chart+sel&&surface.edges[unfilledCell]&16'))
 assert.match(run('$("info").textContent'),/已拼淡显/)
 run('zoom(24/fit,L+(unfilledCell%w+.5)*scale,T+(Math.floor(unfilledCell/w)+.5)*scale);inspectCell(-1);paint()')
 assert.ok(run('!surface.s&&surface.cells[unfilledCell]===tile.chart+sel&&surface.edges[unfilledCell]&16&&pack()===stamp'))
 assert.match(run('$("info").textContent'),/圆格已拼/)
 run('toggleOverview();switchTo(3);paint()')
 assert.ok(run('!surface.edges.some(Boolean)&&surface.cells[index0]===tile.placed+savedColor&&pack()===stamp'))
 run('bulk(true);switchTo(2);paint()')
 assert.ok(run('!surface.edges.some(Boolean)&&surface.cells[index0]===tile.chart+savedColor&&filled[st]===steps[st]'))
 run('rewind(historyBack,forward);switchTo(2);paint()')
 assert.ok(run('surface.cells[index0]===tile.checked+savedColor&&surface.edges[unfilledCell]&16&&pack()===stamp'))
})

test('detail repaints snap adjacent cell borders to the very same device pixel',()=>{
 const run=studio()
 run(`
  devicePixelRatio=1.25;setMode(3);scale=17.35;L=.25;T=.35
  paintDetail(ctx,true,0,0,8,1)
  const boxes=[]
  surface.g.clearRect=(...args)=>boxes.push(args)
  chooseTool(1);op={ids:[]}
  for(let i=0;i<8;i++)dab(i)
  paintDetail(ctx,true,0,0,8,1)
 `)
 assert.ok(run('boxes.length===8&&boxes.every((r,i)=>!i||Math.abs(r[0]-boxes[i-1][0]-boxes[i-1][2])<1e-8)'))
 assert.ok(run('boxes.every(r=>r.every(v=>Math.abs(v*devicePixelRatio-Math.round(v*devicePixelRatio))<1e-8))'))
})

test('detail draws each visible bead colour at the screen resolution and reuses it across pans',()=>{
 const run=studio()
 run(`
  setMode(1);devicePixelRatio=1.25;scale=17.6;L=T=0
  const rendered=[],originalDraw=drawBead
  drawBead=(g,c,x,y,s)=>{rendered.push([c,s]);originalDraw(g,c,x,y,s)}
  paintDetail(ctx,false,0,0,8,1)
  const visible=new Set([...surface.cells].filter(c=>c>=0))
  const stamp=surface.stamps
 `)
 assert.ok(run('visible.size>0&&rendered.length===visible.size&&rendered.every(([c,s])=>visible.has(c)&&s===22)'))
 run('rendered.length=0;L=-.25;paintDetail(ctx,false,0,0,8,1)')
 assert.ok(run('surface.stamps===stamp&&!rendered.length'))
 run('scale=19.2;paintDetail(ctx,false,0,0,8,1)')
 assert.ok(run('surface.stamps!==stamp&&rendered.length===visible.size&&rendered.every(([,s])=>s===24)'))
 run('rendered.length=0;scale=46;paintDetail(ctx,false,0,0,8,1)')
 assert.ok(run('!rendered.length'))
 run('scale=16;styleChange(true);paintDetail(ctx,false,0,0,8,1)')
 assert.ok(run('!rendered.length&&!surface.stamps'))
 run('styleChange(false);setMode(2);paintDetail(ctx,false,0,0,8,1)')
 assert.ok(run('!rendered.length&&!surface.stamps'))
})

test('PNG stamps only include placed colours and stay independent of zoom and palette changes',()=>{
 const run=studio()
 run(`
  const calls=[],originalDraw=drawBead
  drawBead=(g,c,x,y,s)=>{calls.push([c,s]);originalDraw(g,c,x,y,s)}
  result(true)
 `)
 assert.ok(run('!calls.length'))
 run(`
  m[0]=1;recalc()
  const first=d[0],mask=pack()
  result(true);result(true)
  const downloaded=exportSprites
 `)
 assert.ok(run('calls.length===1&&calls[0].join()===[first,16].join()'))
 run('setMode(3);guide=false;scale=24;L=T=0;paintDetail(ctx,false,0,0,8,1);result(true)')
 assert.ok(run('calls.length===2&&calls[1][1]===24&&exportSprites===downloaded&&surface.stamps!==exportSprites'))
 run('result(true,N,8);result(true,N,8)')
 assert.ok(run('calls.length===3&&calls[2][1]===8&&exportSprites!==downloaded'))
 run('styleChange(true);result(true);styleChange(false);result(true,N,8)')
 assert.ok(run('calls.length===4&&calls[3][1]===8&&exportSprites.beads===beads&&pack()===mask'))
})

test('shared shadows appear only between placed beads and clear on undo',()=>{
 const run=studio()
 run(`
  const cells=new Int16Array(w*h).fill(tile.paper),cache={}
  cells[0]=0;cells[1]=1;cells[w]=2;cells[w+1]=tile.hint+3
  const alpha=(x,y)=>cache.gaps.data.data[4*(y*(w+1)+x)+3]
  drawGaps(ctx,cells,0,0,16,cache)
 `)
 assert.ok(run('alpha(1,1)===0&&alpha(0,0)===255'))
 for(const id of [3,255,128,3,-1]){
  run('cells[w+1]='+id+';drawGaps(ctx,cells,0,0,16,cache,1,1,1,1)')
  assert.equal(run('alpha(1,1)'),id===3?255:0)
  assert.ok(run('alpha(0,0)===255&&alpha(2,2)===0'))
 }
})

test('exports use the requested composite, excluding hints and future layers',()=>{
 const run=studio(0)
 run(`
  drawBead=()=>{}
  let seen
  drawGaps=(_,cells)=>{seen=cells}
  bulk(true);stage(3);bulk(true)
  const changed=layers[3].findIndex((c,i)=>c!==255&&c!==layers[1][i])
  const page=result(true,2)
 `)
 assert.ok(run('changed>=0&&seen[changed]===layers[1][changed]&&page.width===w*16&&page.height===h*16'))
 assert.ok(run('result(true,3);seen[changed]===layers[3][changed]'))
 assert.ok(run('result(false);seen.every((c,i)=>c===finalGrid[i])'))
 run('rewind(historyBack,forward);rewind(historyBack,forward);result(true)')
 assert.ok(run('seen.every(c=>c===255)'))
})

test('review skips blank layers and exports the newest step even before the next repaint',()=>{
 const run=studio()
 run(`
  bulk(true);stage(3);bulk(true);stage(5);bulk(false)
  const before=JSON.stringify(snapshot()),renders=[],frames=new Map()
  let file,number=0
  result=(placed,through)=>{renders.push(through);return Object.assign(make(5,5),{through})}
  savePng=(canvas,name)=>{file={canvas,name}}
  requestAnimationFrame=fn=>{frames.set(++number,fn);return number}
  cancelAnimationFrame=id=>frames.delete(id)
  openReview()
 `)
 assert.ok(run('reviewStops.join()==="1,3,5"&&reviewLayer()===5&&$("later").disabled'))
 run('$("earlier").click();$("earlier").click();$("later").click()')
 assert.ok(run('frames.size===1&&reviewLayer()===3&&$("viewLayer").textContent.includes(lessons[3][0])'))
 run('$("exportView").click()')
 assert.ok(run('frames.size===0&&renders.join()==="3"&&file.canvas.through===3&&file.name.includes("至第03层")'))
 assert.ok(run('$("earlier").click();$("resume").click();!frames.size&&!$("frame").firstChild'))
 assert.ok(run('before===JSON.stringify(snapshot())'))
})

function pngStudio(){
 const run=studio(2)
 run(`
  let next,outputFile
  requestAnimationFrame=fn=>{fn();return 0}
  setTimeout=(fn,ms)=>{if(!ms)fn();return 1}
  result=()=>make(5,5)
  download=(blob,name)=>{outputFile={blob,name}}
  const delayed={toBlob:f=>{next=f}}
  dialog(false)
 `)
 return run
}

test('a declined chart retries at a smaller size, retaining the legend and identifying the fallback',async()=>{
 const run=pngStudio()
 await run(`
  const large=chart(0),small=chart(0,true),calls=[]
  chart=(s,compact)=>{calls.push([s,compact]);return {toBlob:cb=>cb(compact?small:null)}}
  output(0)
 `)
 assert.ok(run('large.height>4096&&small.width<=4096&&small.height<=4096&&small.width*small.height<12050000'))
 assert.ok(run('calls.length===2&&calls[1][1]&&outputFile.blob===small&&outputFile.name.endsWith("-小图.png")'))
 assert.ok(run('!$("modal").open&&!$("imageGrid").disabled&&$("notify").textContent.includes("格数不变")'))
})

test('PNG failures stay in the correct dialog and never close a subsequent one',async()=>{
 const run=pngStudio()
 await run('const bad=savePng(()=>delayed,"bad");Promise.resolve()')
 assert.ok(run('$("imageGrid").disabled&&$("imageStyle").textContent.includes("正在生成")'))
 await run('next(null);bad')
 assert.ok(run('!outputFile&&$("modal").open&&!$("imageGrid").disabled&&$("fileMessage").textContent.includes("未能导出")'))
 await run('const stale=savePng(()=>delayed,"old");Promise.resolve()')
 await run('$("modal").close();dialog(true);next({});stale')
 assert.ok(run('!outputFile&&$("modal").open&&$("manage").hidden'))
 await run('$("modal").close();dialog(false);const prior=savePng(()=>delayed,"prior");Promise.resolve()')
 await run('$("modal").close();dialog(false);next({});prior')
 assert.ok(run('!outputFile&&$("modal").open&&!$("manage").hidden&&!$("imageGrid").disabled'))
})

test('a failed review export remains retryable without overwriting progress',async()=>{
 const run=pngStudio()
 await run(`
  $("modal").close();bulk(true);const stateBefore=JSON.stringify(snapshot())
  openReview();const failed=savePng(delayed,"test",{review:true})
  next(null);failed
 `)
 assert.ok(run('!outputFile&&$("viewer").open&&!$("exportView").disabled&&$("viewMessage").textContent.includes("未能导出")'))
 await run('const retry=savePng(delayed,"retry",{review:true});next({});retry')
 assert.ok(run('outputFile.name==="retry.png"&&$("viewer").open&&!$("viewMessage").textContent&&stateBefore===JSON.stringify(snapshot())'))
})

test('review never reuses the wrong layer after a canvas failure and retries at a smaller size',async()=>{
 const run=pngStudio()
 run(`
  $('modal').close();bulk(true);stage(2);bulk(true);stage(5);bulk(false)
  const before=JSON.stringify(snapshot()),renders=[]
  let refuse=false
  result=(placed,layer,size=16)=>{
   renders.push([layer,size])
   if(refuse)throw Error('out of memory')
   const a=make(w*size,h*size)
   a.toBlob=cb=>cb({layer,size})
   return a
  }
  openReview()
  refuse=true
  $('through').value=2;$('through').oninput()
  $('exportView').onclick()
 `)
 assert.ok(run('renders.join()==="5,16,2,16,2,8"&&!outputFile&&reviewFailed&&!displayedLayer'))
 assert.ok(run('$("exportView").disabled&&$("viewMessage").textContent&&$("frame").firstChild.textContent.includes("重")'))
 run('refuse=false;$("frame").firstChild.click()')
 assert.ok(run('!reviewFailed&&displayedLayer===2&&!$("exportView").disabled&&$("frame").firstChild.width===w*8'))
 await run('$("exportView").onclick()')
 assert.ok(run('outputFile.blob.layer===2&&outputFile.blob.size===8&&outputFile.name.endsWith("小图.png")'))
 run('$("viewer").close();openReview()')
 assert.ok(run('!reviewSmall&&displayedLayer===5&&$("frame").firstChild.width===w*16&&before===JSON.stringify(snapshot())'))
})

test('a failed PNG encoding keeps the clicked layer during further scrubbing and preserves the preview',async()=>{
 const run=pngStudio()
 await run(`
  $('modal').close();bulk(true);stage(3);bulk(true);stage(6);bulk(false)
  result=(placed,layer,size=16)=>{
   const a=make(w*size,h*size)
   a.toBlob=cb=>{if(size===16)next=cb;else cb({placed,layer,size})}
   return a
  }
  openReview()
  const first=$('frame').firstChild
  const exporting=$('exportView').onclick()
  $('through').value=2;$('through').oninput()
  next(null);exporting
 `)
 assert.ok(run('outputFile.blob.layer===6&&outputFile.name.includes("至第06层")&&outputFile.name.endsWith("小图.png")'))
 assert.ok(run('first.width===w*16&&displayedLayer===3&&!reviewSmall&&!$("exportView").disabled'))
 await run(`
  $('viewer').close();dialog(false);outputFile=null
  const work=output(-1);Promise.resolve().then(()=>next(null))
  work
 `)
 assert.ok(run('outputFile.blob.placed&&outputFile.blob.layer===N&&outputFile.name.endsWith("小图.png")'))
})

test('holding the artwork compares only with the previous occupied layer and reuses both frames',()=>{
 const run=studio()
 run(`
  bulk(true);stage(3);bulk(true);stage(8);bulk(false)
  const before=JSON.stringify(snapshot()),renders=[],frames=new Map()
  let file,number=0
  result=(placed,through)=>{renders.push(through);return Object.assign(make(5,5),{through})}
  savePng=(canvas,name)=>{file={canvas,name}}
  requestAnimationFrame=fn=>{frames.set(++number,fn);return number}
  cancelAnimationFrame=id=>frames.delete(id)
  function refresh(){for(const [id,f] of frames){frames.delete(id);f()}}
  openReview();refresh()
  const image=$('frame'),compare=$('compare'),p=pointer(0,10,10)
  image.onpointerdown(p);refresh()
 `)
 assert.ok(run('reviewLayer()===8&&displayedLayer===3&&$("viewAdded").textContent==="上一步"&&$("exportView").disabled'))
 run('image.onpointerup(pointer(1,10,10));$("exportView").click();refresh()')
 assert.ok(run('displayedLayer===3&&!file'))
 run('image.onpointercancel(p);refresh()')
 assert.ok(run('displayedLayer===8&&!$("exportView").disabled'))
 run(`
  const hold={key:" ",preventDefault(){}}
  compare.onkeydown(hold);refresh();compare.onkeydown({...hold,repeat:true})
  compare.onkeyup(hold);refresh()
  compare.onpointerdown(p);refresh();events.blur();refresh()
 `)
 assert.ok(run('renders.join()==="8,3"&&displayedLayer===8&&reviewHold===null'))
 run('compare.onclick({detail:0});refresh()')
 assert.ok(run('displayedLayer===3&&compare.textContent==="返回本层"'))
 run('compare.onclick({detail:0});refresh()')
 assert.ok(run('displayedLayer===8&&!$("exportView").disabled'))
 run('image.onpointerdown(p);refresh();image.onlostpointercapture(p);$("exportView").click()')
 assert.ok(run('file.canvas.through===8&&displayedLayer===8'))
 run('compare.onpointerdown(p);$("through").value=1;$("through").oninput({});refresh();image.onpointerdown(p);refresh()')
 assert.ok(run('compare.disabled&&reviewLayer()===1&&displayedLayer===1&&reviewHold===null'))
 run('$("later").click();refresh();compare.onpointerdown(p);$("viewer").close();refresh()')
 assert.ok(run('!otherFrame&&!image.firstChild&&reviewHold===null&&before===JSON.stringify(snapshot())'))
})

test('reviewing only one non-empty layer shows the real layer name without a dead slider',()=>{
 const run=studio(0)
 run('stage(6);bulk(false);openReview()')
 assert.ok(run('reviewLayer()===6&&$("through").hidden&&$("later").hidden&&$("earlier").hidden&&$("compare").hidden'))
 assert.ok(run('$("viewLayer").textContent.includes(lessons[6][0])'))
})

test('first tap, drag, flood fill and undo match the standard board',()=>{
 const run=studio()
 run('locateZoom=32/fit;locate();nearCenter();beginStroke(pointer(1,X/2,Y/2));endStroke(pointer(1,X/2,Y/2))')
 assert.equal(run('filled[1]'),1)
 assert.equal(run('counts[1][sel]'),6056)
 assert.equal(run('focus[1]-focus[0]+1'),5)
 run(`
  let x0=L+(focus[0]%w+.5)*scale,y0=T+(Math.floor(focus[0]/w)+.5)*scale
  beginStroke(pointer(2,x0,y0));moveStroke(pointer(2,x0+4*scale,y0));endStroke(pointer(2,x0+4*scale,y0))
 `)
 assert.equal(run('filled[1]'),6)
 run('chooseTool(2);beginStroke(pointer(3,x0,y0+scale));endStroke(pointer(3,x0,y0+scale))')
 assert.equal(run('filled[1]'),6029)
 run('rewind(historyBack,forward)')
 assert.equal(run('filled[1]'),6)
 run('rewind(forward,historyBack);bulk(false)')
 assert.equal(run('filled[1]'),6057)
 assert.equal(run('P[sel][0]'),'B6')
})

test('camera and selection survive previews, color switches, completion and reload',()=>{
 const run=studio()
 run('locate();nearCenter();const original=JSON.stringify(camera());chooseColor(order()[1]);bulk(false)')
 assert.ok(run('JSON.stringify(camera())===original'))
 run('rewind(historyBack,forward);toggleOverview()')
 assert.equal(run('z'),1)
 run('setMode(1);setMode(3);toggleOverview();chooseTool(1);guide=false;solo=true;bulk(false)')
 assert.ok(run('JSON.stringify(camera())===original'))
 run('const saved=snapshot();load(index,convert(saved))')
 assert.ok(run('JSON.stringify(camera())===original&&sel===saved.workspace.sel&&tool===1&&!guide&&solo'))
 assert.equal(run('pack()'),run('saved.placed'))
 run('delete saved.workspace;load(index,convert(saved))')
 assert.ok(run('z===1&&guide&&pack()===saved.placed'))
 run('saved.workspace={sel:900,view:{x:NaN,y:1,cell:32},focus:[-1,4],tool:99};load(index,saved)')
 assert.ok(run('z===1&&tool===0&&focus===null&&counts[st][sel]>0'))
})

test('fast mouse and pen releases reach the final bead even without pointermove',()=>{
 for(const type of ['mouse','pen']){
  const run=studio()
  run(`
   locateZoom=1;locate();cx=w/2;cy=h/2;nearCenter()
   const eventAt=(i,kind)=>({...pointer(1,L+(i%w+.5)*scale,T+(Math.floor(i/w)+.5)*scale,kind),pointerType:'${type}'})
   function finish(){beginStroke(eventAt(focus[0],'pointerdown'));endStroke(eventAt(focus[1],'pointerup'))}
   finish();finish()
  `)
  assert.ok(run('filled[st]===6&&historyBack.length===2&&historyBack[1].ids.length===5'))
  run('rewind(historyBack,forward)')
  assert.ok(run('filled[st]===1&&historyBack.length===1'))
 }
})

test('Shift draws one straight row or column, supports reversing and never affects the next stroke',()=>{
 const run=studio(2)
 run(`
  chooseTool(1);nearCenter()
  const start=100*w+40
  function pen(i,kind='pointermove',shiftKey=false){
   return {...pointer(1,L+(i%w+.5)*scale,T+(Math.floor(i/w)+.5)*scale,kind),pointerType:'pen',shiftKey}
  }
  beginStroke(pen(start,'pointerdown',true))
  moveStroke(pen(start+w+1))
 `)
 assert.ok(run('op.axis==="pending"&&op.ids.length===1'))
 run(`
  moveStroke(pen(start+w+12));moveStroke(pen(start+4*w+5))
  endStroke(pen(start+3*w-2,'pointerup'))
 `)
 assert.ok(run('filled[st]===15&&m.subarray(start-2,start+13).every(Boolean)&&historyBack.length===1'))
 run(`
  rewind(historyBack,forward)
  beginStroke(pen(start,'pointerdown',true));endStroke(pen(start+10*w-3,'pointerup'))
 `)
 assert.ok(run('filled[st]===11&&historyBack[0].ids.every(i=>i%w===40)'))
 run(`
  chooseTool(3);beginStroke(pen(start,'pointerdown',true));endStroke(pen(start+10*w+3,'pointerup'))
 `)
 assert.ok(run('filled[st]===0&&historyBack.length===2'))
 run(`
  chooseTool(1);beginStroke(pen(start,'pointerdown'));endStroke(pen(start+5*w+5,'pointerup'))
 `)
 assert.ok(run('m[start+5*w+5]&&!m[start+5]&&!m[start+5*w]'))
})

test('captured drags stop at the viewport, including fast release, erasing and re-entry',()=>{
 for(const brush of [0,1,3]){
  const run=studio(2)
  run(`
   chooseTool(${brush});z=5/fit;cx=w/2;cy=h/2;nearCenter()
   const start=cell(350,170)
   if(tool===0){d.fill(d[start]);sel=d[start]}
   if(tool===3)m.fill(1)
   recalc()
   const before=pack()
   function pen(x,y,type='pointermove'){
    return {...pointer(1,x,y,type),pointerType:'pen'}
   }
   beginStroke(pen(350,170,'pointerdown'));endStroke(pen(470,170,'pointerup'))
  `)
  assert.ok(run('hover===-1&&historyBack.length===1&&historyBack[0].ids.length===6'))
  assert.ok(run('historyBack[0].ids.every((i,n)=>i===start+n)'))
  run('rewind(historyBack,forward)')
  assert.ok(run('pack()===before'))
  run(`
   beginStroke(pen(350,170,'pointerdown'));moveStroke(pen(470,170))
   moveStroke(pen(470,200));endStroke(pen(350,200,'pointerup'))
  `)
  assert.ok(run('historyBack.length===1&&historyBack[0].ids.length===12'))
  assert.ok(run('historyBack[0].ids.every(i=>i%w<=start%w+5)'))
  run('rewind(historyBack,forward)')
  assert.ok(run('pack()===before'))
 }
})

test('a straight stroke pauses when the raw pointer leaves the board or crosses a ruler',()=>{
 const run=studio(2)
 run(`
  chooseTool(1);z=20/fit;cx=w/2;cy=h/2;nearCenter()
  const mouse=(x,y,type='pointermove')=>({...pointer(1,x,y,type),pointerType:'mouse',shiftKey:true})
  beginStroke(mouse(120,80,'pointerdown'));moveStroke(mouse(180,84))
  moveStroke(mouse(180,20));const n=op.ids.length
  moveStroke(mouse(240,20));moveStroke(mouse(255,-10))
 `)
 assert.ok(run('n>1&&op.ids.length===n&&hover===-1'))
 run('moveStroke(mouse(255,80));endStroke(mouse(265,80,"pointerup"))')
 assert.ok(run('historyBack.length===1&&historyBack[0].ids.includes(cell(265,80))&&!m[cell(220,80)]'))
})

function edgeFrame(){
 const run=guidedStudio()
 run(`
  X=777;Y=582;fit=(Y-36)/h;z=1.5;cx=48;cy=76.5
  positionBoard();sampleColor(25*w+79);updateLesson();paint()
  const nearEdge=()=>T+(Math.floor(focus[0]/w)+.5)*scale
  const row=focus,following=tour.next,oldX=cx,button=$('bringFrame')
 `)
 return run
}

test('a row tight against the top can move inside without skipping, zooming or placing a bead',()=>{
 for(const input of ['press("c")','button.click()']){
  const run=edgeFrame()
  assert.ok(run('nearEdge()===.9375&&!button.hidden&&row.join()==="2479,2488"'))
  assert.match(run('button.title'),/移回绿框.*26行 80–89列.*保持当前倍率/)
  run('press("c",{ctrlKey:true});press("c",{repeat:true})')
  assert.equal(run('nearEdge()'),.9375)
  run(input+';press("d");$("place").click()')
  assert.ok(run('!paintedTarget&&!filled[st]&&!historyBack.length'))
  run('paint()')
  assert.ok(run('button.hidden&&nearEdge()>100&&cx===oldX&&z===1.5&&focus===row&&tour.next===following'))
  run('press("d");updateLesson();paint()')
  assert.ok(run('filled[st]===10&&focus===following'))
  run('rewind(historyBack,forward);updateLesson();paint()')
  assert.ok(run('!filled[st]&&focus.join()===row.join()&&nearEdge()>100&&button.hidden'))
 }
})

test('moving a clipped spotlight preserves Q and never interferes with a live stroke or hidden hint',()=>{
 const run=edgeFrame()
 run('press("q");updateLesson();paint()')
 assert.ok(run('showingMatches()&&!button.hidden&&$("bringLabel").textContent==="移回黄框"'))
 run('op={ids:[]};button.click();op=null;press("g");paint();button.click()')
 assert.ok(run('button.hidden&&nearEdge()===.9375&&!guide'))
 run('press("g");paint();press("c");paint()')
 assert.ok(run('showingMatches()&&button.hidden&&focus===row&&z===1.5&&!filled[st]'))
 run('toggleOverview();paint()')
 assert.ok(run('z===1&&button.hidden'))
})

test('bringing the frame inside keeps the Shift stroke on the board even with small lift-off drift',()=>{
 for(const move of [false,true]){
  const run=edgeFrame()
  if(move)run('press("c");paint()')
  run(`
   const x=L+(row[1]%w+.5)*scale,y=nearEdge()
   const sample=(t,type='pointermove')=>({
    ...pointer(1,x-9*scale*t,y+(t>.22&&type==='pointermove'?Math.sin(t*6)*3.2:0),type),
    pointerType:'mouse',shiftKey:true
   })
   beginStroke(sample(0,'pointerdown'))
   for(let i=1;i<=8;i++)moveStroke(sample(i/8))
   endStroke(sample(1,'pointerup'));updateLesson();paint()
  `)
  if(move)assert.ok(run('filled[st]===10&&focus===following&&historyBack.length===1'))
  else{
   assert.ok(run('filled[st]===7&&focus.join()==="2480,2482"'))
   assert.equal(run('$("notify").textContent'),'已拼 7 颗 · 向右接 3 颗')
  }
 }
})

test('switching windows rolls back an unfinished stroke and frees the input state',()=>{
 const run=studio()
 run(`
  chooseTool(1);z=18/fit;nearCenter()
  beginStroke(pointer(4,155,155,'pointerdown'));moveStroke(pointer(4,197,155,'pointermove'))
 `)
 assert.ok(run('op.ids.length>1&&touches.size===1'))
 run('window.onblur();endStroke(pointer(4,203,155))')
 assert.ok(run('!op&&!touches.size&&!pinch&&!m.some(Boolean)&&!historyBack.length&&hover===-1'))
})

test('a second touch cancels provisional marks and a pinch cannot draw or flood fill',()=>{
 const run=studio()
 run('locateZoom=32/fit;locate();nearCenter();chooseTool(1);beginStroke(pointer(1,187,170));moveStroke(pointer(1,210,170))')
 assert.ok(run('m.some(Boolean)'))
 run('beginStroke(pointer(2,270,170));moveStroke(pointer(2,320,170));endStroke(pointer(2,320,170));endStroke(pointer(1,210,170))')
 assert.ok(run('!m.some(Boolean)&&!historyBack.length&&z*fit>32'))
 run('chooseTool(2);beginStroke(pointer(1,180,170));beginStroke(pointer(2,220,170));endStroke(pointer(1,180,170));endStroke(pointer(2,220,170))')
 assert.ok(run('!m.some(Boolean)&&!historyBack.length'))
 run('chooseTool(1);beginStroke(pointer(1,187,170));moveStroke(pointer(1,210,170));endStroke(pointer(1,210,170,"pointercancel"))')
 assert.ok(run('!m.some(Boolean)&&!historyBack.length'))
})

test('a small board keeps the crosshair and draws on the first mouse or pen press',()=>{
 for(const type of ['mouse','pen','touch']){
  const run=studio(2)
  run('setMode(3);chooseTool(1);nearCenter()')
  assert.ok(run('scale<10&&z===1'))
  assert.equal(run('canvasCursor()'),'crosshair')
  run(`const p={...pointer(8,X/2,Y/2),pointerType:"${type}"};beginStroke(p);endStroke(p)`)
  assert.equal(run('filled[1]'),type==='touch'?0:1)
  assert.equal(run('z>1'),type==='touch')
  run('chooseTool(3)')
  assert.equal(run('canvasCursor()'),'crosshair')
  run('chooseTool(4)')
  assert.equal(run('canvasCursor()'),'grab')
 }
})

function touchSampler(){
 const run=pattern(Array(8).fill('#.#.#.#.'))
 run(`
  let fire
  setTimeout=(cb,t)=>{if(t===400)fire=cb;return 1}
  fit=2;cx=4;cy=4;nearCenter()
  function finger(x=2,y=3,id=1){return pointer(id,L+(x+.5)*scale,T+(y+.5)*scale)}
  function hold(x=2){beginStroke(finger(x));fire();paintInspection()}
 `)
 return run
}

test('holding and sliding a finger picks the last displayed colour without moving or drawing',()=>{
 for(const start of [0,1]){
  const run=touchSampler()
  run('chooseTool('+start+');const original=camera();hold()')
  assert.ok(run('op.picking&&op.shown===26&&$("info").textContent.includes("松开取色")'))
  run('moveStroke(finger(3));paintInspection()')
  assert.ok(run('op.shown===27&&sel===0&&!historyBack.length'))
  // Releasing one cell to the right (2 px) cannot sample a different colour.
  run('endStroke(finger(4))')
  assert.ok(run('sel===1&&focus[0]===27&&tool===0&&guide&&hover===-1'))
  assert.ok(run('!op&&!touches.size&&!historyBack.length&&!m.some(Boolean)&&JSON.stringify(camera())===JSON.stringify(original)'))
 }
})

test('picking cancels on a second finger, escape, leave, loss of focus and capture',()=>{
 for(const cancel of [
  'beginStroke(finger(4,3,2));endStroke(finger(4,3,2))',
  'window.onkeydown({key:"Escape",preventDefault(){}})',
  'endStroke(pointer(1,-3,20))',
  'window.onblur()',
  'endStroke({...finger(3),type:"lostpointercapture"})'
 ]){
  const run=touchSampler()
  run('hold(3);'+cancel+';endStroke(finger(3));fire()')
  assert.ok(run('!op&&!pinch&&!touches.size&&sel===0&&z===1&&!m.some(Boolean)&&!historyBack.length'),cancel)
 }
})

test('a finger starting in the margin can join a pinch but never paint or erase across the chart',()=>{
 for(const tool of [0,1,2,3]){
  const run=touchSampler()
  run(`
   chooseTool(${tool})
   if(tool===3){bulk(true);chooseTool(3)}
   const initial=pack(),history=historyBack.length
   const margin=finger(-4),inside=finger(6)
   beginStroke(margin);moveStroke(inside);endStroke(inside)
  `)
  assert.ok(run('historyBack.length===history&&pack()===initial&&z===1&&!op&&!touches.size'))
  run(`
   beginStroke(margin);beginStroke(finger(2,3,2))
   moveStroke(finger(6,3,2));endStroke(finger(6,3,2));endStroke(margin)
  `)
  assert.ok(run('z>1&&pack()===initial&&!touches.size&&!pinch&&!op'))
 }
})

test('a tap to magnify the green frame keeps its row and skipped stops available',()=>{
 const run=guidedStudio(2)
 run(`
  press('n');paint();updateLesson()
  const row=focus.join(),prior=skippedStops.at(-1).focus.join()
  const point=pointer(1,L+(focus[0]%w+.5)*scale,T+(Math.floor(focus[0]/w)+.5)*scale)
  beginStroke(point);endStroke(point);paint()
 `)
 assert.ok(run('scale>=29.99&&focus?.join()===row&&skippedStops.length===1&&!filled[st]'))
 run('previousSpot();paint()')
 assert.ok(run('focus?.join()===prior&&scale>=29.99&&!skippedStops.length&&!filled[st]'))
 run('toggleOverview();paint();const far=pointer(1,L+scale*.5,T+scale*.5);beginStroke(far);endStroke(far);paint()')
 assert.ok(run('!focus&&!tour&&!filled[st]&&scale>=29.99'))
})

test('ordinary touch drags preempt sampling, and a swipe at overview never zooms on release',()=>{
 const run=touchSampler()
 run('beginStroke(finger());moveStroke(finger(6));moveStroke(finger(-6));fire();endStroke(finger())')
 assert.ok(run('z===1&&!m.some(Boolean)&&sel===0'))
 run('z=12;nearCenter();chooseTool(1);beginStroke(finger());moveStroke(finger(6));fire();endStroke(finger(6))')
 assert.ok(run('filled[1]===5&&historyBack.length===1&&tool===1'))
 run('const stale=fire;beginStroke(finger(1));stale()')
 assert.ok(run('op.pending&&!op.picking'))
 run('endStroke(finger(1));fire()')
 assert.ok(run('!op&&filled[1]===6&&historyBack.length===2'))
})

test('the chart distinguishes placed, selected, other and lower beads, then picks in place with I or right click',()=>{
 const run=studio()
 run(`
  stage(5);paint()
  const eye=51*w+31,other=52*w+32,bg=d.indexOf(255),board=JSON.stringify(camera())
  function chartHover(i){inspectCell(i);paintInspection();return $("info").textContent}
  function chartMouse(i,dx=0){return {...pointer(1,L+(i%w+.5)*scale+dx,T+(Math.floor(i/w)+.5)*scale),pointerType:'mouse',button:2}}
  $('detail').clientWidth=220
 `)
 assert.ok(run('mode===2&&chartHover(bg).includes("下层参考")&&$("cellState").textContent==="下层参考"'))
 run('sampleColor(bg)')
 assert.ok(run('mode===2&&chartHover(other).includes("E3 · 待拼")&&$("cellCode").textContent==="E3"'))
 assert.ok(run('chartHover(eye).includes("A1 · 本色待拼")&&$("cellState").textContent==="本色待拼"'))
 run('window.onkeydown({key:"i",target:{matches:()=>false},preventDefault(){}});paint()')
 assert.ok(run('tool===0&&mode===3&&sel===d[eye]&&focus[0]<=eye&&focus[1]>=eye&&!filled[st]&&board===JSON.stringify(camera())'))
 run('placeTarget();paint();switchTo(2);paint()')
 assert.ok(run('chartHover(eye).includes("A1 · 已拼")&&$("cellState").textContent==="已拼"'))
 run('const before=pack();beginStroke(chartMouse(other));endStroke(chartMouse(other));paint()')
 assert.ok(run('mode===3&&sel===d[other]&&focus[0]===other&&board===JSON.stringify(camera())&&pack()===before'))
 run('bulk(false);switchTo(2);paint();sampleColor(other)')
 assert.ok(run('mode===2&&$("notify").textContent.includes("已完成")'))
})

test('the blueprint, detail window and touch picker use the same round progress marks in both styles',()=>{
 const run=studio()
 run(`
  stage(5);paint()
  const eye=51*w+31,centre=P[d[eye]][0],g=$('closeup').getContext('2d')
  const arcs=[],labels=[],images=[]
  g.arc=(x,y,r)=>arcs.push([x,y,r])
  g.fillText=(v,x,y)=>labels.push([v,x,y])
  g.drawImage=(...args)=>images.push(args)
  function inspectChart(){
   hover=eye;arcs.length=labels.length=images.length=0
   drawCloseup()
   const codes=labels.filter(([v,x,y])=>v===centre&&x===110&&Math.abs(y-110)<3).length
   const rounds=arcs.length
   arcs.length=0;op={picking:true};drawSampler(g,eye);op=null
   return [codes,rounds,arcs.length,images.length].join()
  }
  const unstarted=inspectChart()
  m[eye]=1;recalc()
 `)
 assert.equal(run('unstarted'),'1,0,0,0')
 for(const pixel of [false,true]){
  run('styleChange('+pixel+')')
  assert.equal(run('inspectChart()'),'1,1,1,0')
  assert.ok(run('tileAt(eye,false)===tile.checked+d[eye]&&filled[st]===1'))
 }
 run('m.set(d.map(v=>+(v!==255)));recalc()')
 assert.equal(run('inspectChart()'),'1,0,0,0')
 assert.ok(run('tileAt(eye,false)===tile.chart+d[eye]&&filled[st]===steps[st]'))
})

test('a held chart preview works independently of the last tool and keeps pan, pinch and tap separate',()=>{
 for(const tool of [0,1,2,3,4]){
  const run=touchSampler()
  run(`
   chooseTool(${tool});switchTo(2);const initial=camera()
   beginStroke(finger(2));moveStroke(finger(3));fire();paintInspection()
  `)
  assert.ok(run('mode===2&&op.picking&&!op.pan&&op.shown===27&&$("info").textContent.includes("松开取色")'))
  run('endStroke(finger(4))')
  assert.ok(run('mode===3&&sel===1&&focus[0]===27&&tool===0&&!filled[st]&&JSON.stringify(camera())===JSON.stringify(initial)'))
  run('switchTo(2);beginStroke(finger());endStroke(finger(3));fire()')
  assert.ok(run('mode===2&&focus[0]===27&&sel===1&&JSON.stringify(camera())===JSON.stringify(initial)'))
  run('hold(2);beginStroke(finger(4,3,2));endStroke(finger(4,3,2));endStroke(finger(2))')
  assert.ok(run('mode===2&&sel===1&&!op&&!touches.size&&!pinch&&!filled[st]'))
  run('beginStroke(finger());moveStroke(finger(6));fire()')
  assert.ok(run('op.pan&&!op.picking&&!focus'))
  run('endStroke(finger(6))')
  assert.ok(run('mode===2&&sel===1&&!op&&!touches.size&&!filled[st]'))
 }
})

test('a new bead takes the narrow readout back from the last action, never from a save alert',()=>{
 const run=studio()
 run(`
  stage(5);paint()
  const eye=51*w+31,other=52*w+32,bg=d.indexOf(255)
  let past=false
  $('notify').classList.toggle=(name,on)=>{if(name==='past')past=on}
  function read(i){inspectCell(i);paintInspection();return $('info').textContent}
  read(bg);sampleColor(bg);read(bg)
 `)
 assert.ok(run('!past&&$("notify").textContent.includes("没有本层")'))
 assert.ok(run('read(other).includes("E3")&&past'))
 run('read(eye);sampleColor(eye);paint()')
 assert.ok(run('!past&&$("notify").textContent.includes("已选 A1")'))
 assert.ok(run('read(other).includes("E3")&&past&&read(eye).includes("A1")&&past'))
 run('locate();paint()')
 assert.ok(run('!past&&hover===-1&&$("notify").textContent.includes("列")'))
 run('read(focus[0])')
 assert.ok(run('past'))
 run('placeTarget();paint()')
 assert.ok(run('!past&&$("notify").textContent.includes("已拼")'))
 run('read(other);blockWebSave(storageUnavailable);read(eye);read(other)')
 assert.ok(run('!past&&$("notify").textContent.includes("请先备份")'))
})

test('pointing at a gap shows its own coordinates, leaving the board restores the recommended span',()=>{
 for(const width of [320,840]){
  const run=studio()
  run(`
   X=${width};locateZoom=1;stage(5);locate();paint()
   const eye=51*w+31,gap=w*h-1
   $('detail').clientWidth=220
   let past=false
   $('notify').classList.toggle=(name,on)=>{if(name==='past')past=on}
   function read(i){inspectCell(i);paintInspection();return $('info').textContent}
   read(eye);sampleColor(eye);paint()
   const original=focus,planned=nextTarget().next
  `)
  assert.ok(run('d[gap]===255&&original[1]>original[0]&&!past'))
  assert.match(run('read(gap)'),/144 行 · 96 列\s+本层空格$/)
  assert.ok(run('past&&$("where").textContent==="144 行 · 96 列"&&!$("cellCode").textContent'))
  const span=width===320?'52行 30–35列\n':'52 行 · 30–35 列　'
  assert.equal(run('read(-1)'),span+'绿框 A1 深墨')
  run('$("spot").click();paint()')
  assert.match(run('read(gap)'),/144 行 · 96 列\s+本层空格$/)
  assert.equal(run('read(-1)'),span+'黄框 A1 深墨')
  assert.ok(run('focus===original&&tour.next===planned&&!filled[st]'))
  run('blockWebSave(storageUnavailable);read(gap);read(eye)')
  assert.ok(run('!past&&$("notify").textContent.includes("请先备份")'))
  run('guide=false;spotlight=false;paint()')
  assert.equal(run('read(gap)'),run('read(eye)'))
 }
})

test('a small board distinguishes the finished eyelash from its neighbour and offers the right picker',()=>{
 const run=studio()
 run(`
  X=320;locateZoom=1;stage(5);locate();paint()
  const eye=51*w+31,other=52*w+32
  function read(i){inspectCell(i);paintInspection();return $('info').textContent}
  sampleColor(eye);paint()
 `)
 assert.equal(run('read(eye)'),'52 行 · 32 列\nA1 深墨 · 待拼')
 run('m[eye]=1;completeStroke([eye],"已拼");paint();$("spot").click();paint()')
 assert.equal(run('read(eye)'),'52 行 · 32 列\nA1 深墨 · 已拼')
 assert.match(run('read(eye+1)'),/A1 深墨 · 待拼$/)
 assert.match(run('read(other)'),/E3 孔雀 · 按 I 取色$/)
 run('window.matchMedia=()=>({matches:true})')
 assert.match(run('read(other)'),/E3 孔雀 · 长按取色$/)
 run('chooseTool(1);paint()')
 assert.match(run('read(other)'),/E3 孔雀 · 待拼$/)
 run('chooseTool(3);paint()')
 assert.match(run('read(other)'),/E3 孔雀 · 未拼$/)
 assert.match(run('read(eye)'),/A1 深墨 · 已拼$/)
 run('guide=false;paint()')
 assert.doesNotMatch(run('read(other)'),/取色|E3|待拼|未拼/)
})

test('the compact readout fits a three-digit span and prioritizes the code over a long name',()=>{
 const run=studio(2)
 run('X=320;locateZoom=1;locate();paint();focus=[14569,14589];hover=-1;status(true)')
 assert.equal(run('$("info").textContent'),'114行 106–126列\n绿框 C6 杏黄')
 run('P[sel][0]="C16";P[sel][1]="霞光杏黄";inspectCell(14569);paintInspection()')
 assert.equal(run('$("info").textContent'),'114 行 · 106 列\nC16 · 待拼')
 run('X=730;status(true)')
 assert.match(run('$("info").textContent'),/C16 霞光杏黄 · 待拼/)
})

test('mouse, pen and touch place the selected colour and offer the matching picker on a hybrid tablet',()=>{
 const run=pattern(Array(8).fill('#.#.#.#.'))
 run(`
  fit=12;cx=4;cy=4;nearCenter()
  window.matchMedia=()=>({matches:true})
  function miss(type){
   const p={...pointer(3,L+3.5*scale,T+3.5*scale),pointerType:type}
   beginStroke(p);endStroke(p);drawCloseup()
   return $('notify').textContent+' / '+$('pickHint').textContent
  }
 `)
 const notice=run('"已放 "+P[0][0]+" · 图纸 "+P[1][0]+" / "')
 assert.equal(run('miss("mouse")'),notice+'按 I 取色')
 run('rewind(historyBack,forward)')
 assert.equal(run('miss("pen")'),notice+'点选色卡')
 run('rewind(historyBack,forward)')
 run('window.matchMedia=()=>({matches:false})')
 assert.equal(run('miss("touch")'),notice+'长按取色')
 run('moveStroke({...pointer(4,L+3.5*scale,T+3.5*scale),pointerType:"mouse"});drawCloseup()')
 assert.equal(run('$("pickHint").textContent'),'按 I 取色')
 assert.ok(run('sel===0&&!filled[st]&&historyBack.length===1&&!op&&!touches.size'))
 assert.ok(run('wrong.get(27)===0&&tileAt(27,true)===tile.placed&&topAt(27,1,true)===0&&topAt(27,1,false)===1'))
})

test('narrow readouts put the exact quantity and offscreen warning ahead of a transient notice',()=>{
 const run=pattern(Array(8).fill('########'))
 run(`
  X=320;Y=164;z=48/fit;nearCenter();chooseTool(2)
  let priority=false
  $('info').classList.toggle=(name,on)=>{if(name==='inspecting')priority=on}
  note('已拼 1 颗');inspectCell(cell(86,94));status(true)
 `)
 assert.ok(run('priority&&$("info").textContent.endsWith("64 颗\\n填充预览 · 含画外")'))
 run('beginStroke(pointer(1,86,94));status(true)')
 assert.ok(run('priority&&$("info").textContent.endsWith("64 颗\\n松开填入 · 含画外")'))
 run('endStroke(pointer(1,86,94));status(true)')
 assert.ok(run('!priority&&$("notify").textContent.includes("填入 64 颗")'))
})

test('a captured fill released outside the viewport cancels even over the same offscreen region',()=>{
 const run=pattern(Array(8).fill('########'))
 run(`
  X=200;Y=164;z=48/fit;nearCenter();chooseTool(2)
  const outside=pointer(1,206,106)
  beginStroke(pointer(1,90,98));moveStroke(outside)
 `)
 assert.ok(run('cell(206,106)>=0&&op.region&&!activeRegion()'))
 run('endStroke(outside)')
 assert.ok(run('!m.some(Boolean)&&!historyBack.length&&!op'))
})

test('locate accepts fit, presets, custom magnification and the current scale',()=>{
 const run=studio()
 run('locate();nearCenter()')
 assert.equal(run('z'),2)
 for(const n of [1,1.5,3,5,2.7]){
  run(`locateZoom=${n};locate();nearCenter()`)
  assert.ok(Math.abs(run('z')-n)<.0001)
  run('chooseColor(order()[1])')
  assert.ok(Math.abs(run('z')-n)<.0001)
 }
 run('locateZoom=0;zoom(1.45);let previousZoom=z;locate()')
 assert.ok(run('Math.abs(z-previousZoom)<.0001'))
 run('let storedView=camera();$("work").getBoundingClientRect=()=>({width:800,height:650});bounds()')
 assert.ok(run('Math.abs(z-previousZoom)<.0001'))
 run('home();applyCamera(storedView)')
 assert.ok(run('Math.abs(z-previousZoom)<.0001'))
})

test('a swatch after checking the original, demo or chart resumes the board without applying the N preset',()=>{
 for(const mode of [0,1,2])for(const zoom of [1,3]){
  const run=studio(2)
  run(`
   pixel=true;locateZoom=${zoom};locate();paint();updateLesson();locate();paint()
   const saved=JSON.stringify(camera()),route=JSON.stringify([focus,skippedStops.length,savedRoute()])
   const priorSwatch=sel,nextColor=order()[1]
   locateZoom=2
   function compareView(){
    switchTo(${mode});paint()
    if(mode<2){zoom(1.45,X*.7,Y*.2);paint()}
   }
   compareView();chooseColor(priorSwatch);paint()
  `)
  assert.ok(run('mode===3&&tool===0&&sel===priorSwatch&&saved===JSON.stringify(camera())'))
  assert.ok(run('route===JSON.stringify([focus,skippedStops.length,savedRoute()])'))
  run('compareView();chooseColor(nextColor);paint()')
  assert.ok(run('mode===3&&sel===nextColor&&saved===JSON.stringify(camera())&&!skippedStops.length&&!filled[st]'))
  assert.ok(run('focus?d[focus[0]]===sel&&visiblePart(focus)===focus:d[outsideTarget[0]]===sel'))
  run('locate();paint()')
  assert.equal(run('z'),2)
 }
})

test('a manually zoomed chart keeps its own camera on the very first colour choice',()=>{
 const run=studio()
 run(`
  pixel=true;switchTo(2);paint();zoom(4.2,X*.36,Y*.24);paint()
  const before=JSON.stringify(camera())
  chooseColor(order()[2]);paint()
 `)
 assert.ok(run('mode===3&&before===JSON.stringify(camera())&&anchored&&z===4.2&&!filled[st]'))
})

test('a wheel zoom holds the left eyelash through letterboxing, immediate pick, overview and reload',()=>{
 const run=studio()
 run(`
  $('work').getBoundingClientRect=()=>({width:740,height:604});bounds()
  stage(5);setMode(3);chooseTool(1);home();positionBoard()
  const eye=51*w+31,x=L+31.5*scale,y=T+51.5*scale
 `)
 for(let n=0;n<10;n++){
  run('zoom(1.19,x,y);positionBoard()')
  assert.ok(run('cell(x,y)===eye&&hover===eye&&Math.abs(L+31.5*scale-x)<1e-6&&Math.abs(T+51.5*scale-y)<1e-6'))
 }
 run('window.onkeydown({key:"i",target:{matches:()=>false},preventDefault(){}})')
 assert.ok(run('P[sel][0]==="A1"&&tool===0&&!m.some(Boolean)'))
 run('toggleOverview();positionBoard()')
 assert.ok(run('z===1&&cx===w/2&&cy===h/2'))
 run('toggleOverview();positionBoard();const state=snapshot();load(1,state);positionBoard()')
 assert.ok(run('anchored&&cell(x,y)===eye'))
 run('for(let n=0;n<10;n++)zoom(1/1.19,x,y)')
 assert.ok(run('!anchored&&z===1&&cx===w/2&&cy===h/2'))
})

test('a centred pinch retains the visited route, while two-finger pan starts a new search',()=>{
 const run=studio()
 run(`
  $('work').getBoundingClientRect=()=>({width:740,height:604});bounds()
  locateZoom=1;locate();positionBoard();locate();positionBoard()
  const first=focus[0],x=L+(first%w+.5)*scale,y=T+(Math.floor(first/w)+.5)*scale
  function gesture(before,after,move=0){
   beginStroke(pointer(1,x-before,y));beginStroke(pointer(2,x+before,y))
   moveStroke(pointer(1,x-after+move,y));positionBoard()
   moveStroke(pointer(2,x+after+move,y));positionBoard()
   endStroke(pointer(1,x-after+move,y));endStroke(pointer(2,x+after+move,y))
   positionBoard()
  }
  gesture(20,36);syncVisibleTarget()
 `)
 assert.ok(run('focus[0]===first&&cell(x,y)===first&&skippedStops.length===1&&Math.abs(z-1.8)<1e-6'))
 run('gesture(36,20)')
 assert.ok(run('z===1&&cx===w/2&&cy===h/2&&Math.abs(detailView.zoom-1.8)<1e-6'))
 run('toggleOverview();positionBoard()')
 assert.ok(run('cell(x,y)===first&&skippedStops.length===1'))
 run('gesture(36,36,36)')
 assert.ok(run('!focus&&!skippedStops.length&&!touches.size&&!op&&!m.some(Boolean)'))
})

test('pointer inspection coalesces events without redrawing the artwork',()=>{
 const run=studio()
 run(`
  setMode(3);nearCenter()
  let frames=[],inspected=[],repaints=0
  raf=0;requestAnimationFrame=f=>frames.push(f)
  paintInspection=()=>inspected.push(detailIndex())
  paint=()=>repaints++
  inspectCell(4);inspectCell(5);inspectCell(5);inspectCell(6)
 `)
 assert.equal(run('frames.length'),1)
 run('frames.shift()();inspectCell(6)')
 assert.ok(run('inspected.length===1&&inspected[0]===6&&!frames.length&&!repaints'))
})

function keyboardStudio(){
 const run=studio(2)
 run(`
  cvs.matches=s=>s===':focus-visible'
  cvs.focus=()=>{document.activeElement=cvs;cvs.onfocus()}
  let live=''
  $('info').setAttribute=(key,value)=>{if(key==='aria-live')live=value}
  function keyHit(key,extra={}){
   let handled=false
   window.onkeydown({key,target:cvs,preventDefault(){handled=true},...extra})
   return handled
  }
  locateZoom=1;locate();updateLesson();paint()
  const origin=JSON.stringify(camera()),initial=focus[0]
  cvs.focus();paint()
 `)
 return run
}

test('a canvas resize invalidates both placement shortcuts until the next paint',()=>{
 for(const key of ['d','Enter']){
  const run=keyboardStudio()
  run(`
   const length=focus[1]-focus[0]+1
   $('work').getBoundingClientRect=()=>({width:X+2,height:Y+1})
   bounds();keyHit('${key}')
  `)
  assert.ok(run('!filled[st]&&!historyBack.length&&!shownAim&&!paintedTarget'))
  run(`paint();keyHit('${key}')`)
  assert.equal(run('filled[st]'),key==='d'?run('length'):1)
 }
})

test('Tab reaches the green frame, arrows move one cell, and Enter acts only on a painted cursor',()=>{
 const run=keyboardStudio()
 assert.ok(run('live==="polite"&&aiming()&&hover===initial&&shownAim.i===initial&&$("info").textContent.includes("回车拼一颗")'))
 run('keyHit("ArrowDown");keyHit("Enter")')
 assert.ok(run('hover===initial+w&&shownAim===null&&!filled[st]'))
 run('keyHit("ArrowUp");paint();keyHit("Enter",{repeat:true})')
 assert.ok(run('hover===initial&&!filled[st]&&JSON.stringify(camera())===origin'))
 run('keyHit("Enter");keyHit("Enter");paint()')
 assert.ok(run('filled[st]===1&&m[initial]===1&&historyBack.length===1&&$("info").textContent.includes("已拼好")'))
 run('keyHit("e");keyHit("Enter")')
 assert.ok(run('m[initial]===1&&tool===3'))
 run('paint();keyHit("Enter");paint()')
 assert.ok(run('!filled[st]&&historyBack.length===2&&JSON.stringify(camera())===origin'))
 run('keyHit("z",{ctrlKey:true});paint()')
 assert.equal(run('m[initial]'),1)
 run('keyHit("y",{ctrlKey:true});paint();keyHit("Escape")')
 assert.ok(run('!filled[st]&&!aiming()&&hover===-1&&live==="off"'))
})

test('single colour Enter respects the palette, I, pointer handoff and whole-run shortcuts',()=>{
 const run=keyboardStudio()
 run(`
  const other=d.findIndex((c,i)=>c!==sel&&o[i]===st&&i%w>0)
  inspectCell(other-1);keyHit('ArrowRight');paint();keyHit('Enter');paint()
 `)
 assert.ok(run('hover===other&&!filled[st]&&wrong.get(other)===sel&&$("info").textContent.includes("I 取色")'))
 run('keyHit("i");keyHit("Enter")')
 assert.ok(run('sel===d[other]&&!filled[st]&&aiming()'))
 run('paint();keyHit("Enter");paint()')
 assert.ok(run('filled[st]===1&&m[other]===1&&!wrong.size&&JSON.stringify(camera())===origin'))
 run('inspectCell(other);paint()')
 assert.ok(run('!aiming()&&!keyHit("Enter")&&live==="off"&&filled[st]===1'))
 run('keyHit("n");updateLesson();paint()')
 assert.ok(run('!aiming()&&hover===-1&&!keyHit("Enter")&&filled[st]===1'))
 run('const length=focus[1]-focus[0]+1;keyHit("d");paint()')
 assert.equal(run('filled[st]'),run('length+1'))
})

test('N moves an active keyboard cursor to the new run, retaining the guard until it is visible',()=>{
 const run=keyboardStudio()
 run('keyHit("n");keyHit("Enter")')
 assert.ok(run('aiming()&&hover===focus[0]&&hover!==initial&&!filled[st]&&!shownAim'))
 run('paint();keyHit("N",{shiftKey:true});keyHit("Enter")')
 assert.ok(run('aiming()&&hover===initial&&!filled[st]&&!shownAim'))
 run('paint();keyHit("Enter");paint()')
 assert.ok(run('m[initial]&&filled[st]===1&&JSON.stringify(camera())===origin'))
})

test('arrow keys respect board bounds, form controls, dialogs, modifiers, fill and move tools',()=>{
 const run=keyboardStudio()
 run(`
  keyHit('a');inspectCell(0);keyHit('ArrowLeft');keyHit('ArrowUp');paint()
  const input={matches:()=>true}
 `)
 assert.ok(run('!hover&&aiming()&&JSON.stringify(camera())===origin'))
 for(const flag of ['target:input','metaKey:true','ctrlKey:true','shiftKey:true','altKey:true','isComposing:true']){
  assert.ok(run('!keyHit("ArrowRight",{'+flag+'})&&!hover'))
 }
 run('document.querySelector=()=>({})')
 assert.ok(run('!keyHit("Enter")&&!keyHit("ArrowRight")&&!filled[st]&&!hover'))
 run('document.querySelector=()=>null;keyHit("ArrowRight");paint();keyHit("Enter");paint()')
 assert.ok(run('hover===1&&filled[st]===1&&m[1]===1'))
 run('cvs.onblur()')
 assert.ok(run('!aiming()&&live==="off"'))
 for(const k of ['f','v']){
  run('keyHit("'+k+'");paint()')
  assert.ok(run('!keyHit("ArrowRight")&&!keyHit("Enter")&&filled[st]===1'))
 }
})

test('arrow keys move the camera only at the viewport edge and keep the new bead clear of rulers',()=>{
 const run=keyboardStudio()
 run(`
  chooseTool(1);zoom(20/fit);paint()
  const [l,t,r,b]=visibleGrid(),before=camera()
  inspectCell((t+1)*w+r-2);keyHit("ArrowRight");paint()
 `)
 assert.ok(run('hover%w===r-1&&cx===before.x&&cy===before.y'))
 run('keyHit("ArrowRight");paint()')
 assert.ok(run('hover%w===r&&cx>before.x&&cy===before.y&&visiblePart([hover,hover])&&z===before.zoom'))
 run('const nowX=cx;inspectCell(t*w+visibleGrid()[0]);keyHit("ArrowUp");paint()')
 assert.ok(run('Math.floor(hover/w)===t-1&&T+(t-.5)*scale>=30&&visiblePart([hover,hover])&&z===before.zoom&&cx===nowX'))
})

test('right click can be set to sample the active layer without drawing, right drag only pans',()=>{
 const run=studio()
 run(`
  setMode(3);nearCenter()
  rightAction.value='pick';rightAction.onchange()
  const start=JSON.stringify(camera()),other=d.findIndex(c=>c!==sel)
  function right(i){return {...pointer(1,L+(i%w+.5)*scale,T+(Math.floor(i/w)+.5)*scale),pointerType:'mouse',button:2}}
  const p=right(other);beginStroke(p);endStroke(p)
 `)
 assert.ok(run('sel===d[other]&&JSON.stringify(camera())===start&&!historyBack.length'))
 assert.ok(run('localStorage.getItem(secondaryKey)==="pick"&&pickAction()==="右键取色"'))
 run(`
  z=4;nearCenter()
  let x=cx,y=cy,chosen=sel
  let r=right(w/2+w*h/2)
  beginStroke(r);moveStroke({...r,offsetX:r.offsetX+26});endStroke(r)
 `)
 assert.ok(run('cx<x&&cy===y&&sel===chosen&&!historyBack.length'))
 run('stage(5);chosen=sel;sampleColor(d.indexOf(255))')
 assert.ok(run('sel===chosen&&!historyBack.length&&$("notify").textContent.includes("没有本层")'))
})

test('finding three rare cells, cycling colours and returning from another layer preserve zoom',()=>{
 const run=studio()
 run(`
  setMode(3);z=3;cx=cy=20;nearCenter()
  const rare=P.findIndex(c=>c[0]==='D7')
  chooseColor(rare);$('spot').onclick()
 `)
 assert.ok(run('spotlight&&counts[1][rare]===3&&focus===null&&z===3'))
 run('$("outside").onclick();nearCenter()')
 assert.ok(run('focus&&d[focus[0]]===rare&&z===3&&!historyBack.length'))
 run('const view=JSON.stringify(camera());cycleColor(1);cycleColor(-1)')
 assert.ok(run('sel===rare&&view===JSON.stringify(camera())'))
 run('bulk(false);cycleColor(-1)')
 assert.ok(run('sel!==rare&&counts[1][rare]===0'))
 run('stage(5);rewind(historyBack,forward)')
 assert.ok(run('st===1&&sel===rare&&counts[1][rare]===3&&view===JSON.stringify(camera())'))
})

test('cycling swatches stays by the sampled eye, until a new sample, N or manual pan',()=>{
 const run=studio(1)
 run(`
  locateZoom=1;locate();stage(5);positionBoard()
  const eye=51*w+31,view=JSON.stringify(camera()),code=name=>P.findIndex(c=>c[0]===name)
  sampleColor(eye);const first=focus.join()
  chooseColor(code("E3"))
 `)
 assert.ok(run('focus[0]===52*w+32&&palettePoint()===eye'))
 run('cycleColor(1);chooseColor(code("D7"));chooseColor(code("A1"))')
 assert.ok(run('focus.join()===first&&palettePoint()===eye&&JSON.stringify(camera())===view'))
 run('sampleColor(49*w+44);chooseColor(code("D7"))')
 assert.ok(run('palettePoint()===49*w+44&&focus[0]===49*w+45'))
 run('chooseColor(code("A1"));locate();positionBoard()')
 assert.ok(run('palettePoint()===Math.floor((focus[0]+focus[1])/2)'))
 run('clearTarget();chooseColor(code("E3"))')
 assert.ok(run('focus.join()===nearbyRun().join()&&!filled[5]'))
})

test('switching swatches on the same frame as a zoom uses the new view and the sampled bead',()=>{
 for(const when of ['early','painted']){
  const run=guidedStudio(2)
  run(`
   pixel=true
   ui=()=>{updateLesson();draw()}
   $('work').getBoundingClientRect=()=>({width:393,height:600})
   bounds();stage(5);paint()
   function magnify(i){
    sampleColor(i);paint()
    zoom(5,L+(i%w+.5)*scale,T+(Math.floor(i/w)+.5)*scale)
   }
   // In the illustrated route E6 follows E2 and C6 leads into B6.
   const eye=66*w+59,sky=20*w+100
   magnify(eye);paint()
   press('0')
  `)
  if(when==='painted')run('paint()')
  run('press("[");paint()')
  assert.ok(run('z===1&&P[sel][0]==="E2"&&focus[0]===69*w+57&&palettePoint()===eye'),when)
  run('stage(1);paint();magnify(sky)')
  if(when==='painted')run('paint()')
  run('press("]");paint()')
  assert.ok(run('palettePoint()===sky&&P[sel][0]==="B6"&&outsideTarget[0]===147*w+95'),when)
  assert.ok(run('z===5&&!filled.some(Boolean)&&!historyBack.length'))
 }
})

test('a freehand stroke and its undo pass their location to the next colour without retaining it after a pan',()=>{
 const run=studio()
 run(`
  locateZoom=1;locate();stage(5);positionBoard();chooseTool(1)
  const eye=51*w+31,c=P.findIndex(q=>q[0]==='E3')
  const p={...pointer(1,L+31.5*scale,T+51.5*scale),pointerType:'mouse'}
  beginStroke(p);endStroke(p)
 `)
 assert.ok(run('!focus&&filled[5]===1&&palettePoint()===eye'))
 run('rewind(historyBack,forward);chooseColor(c)')
 assert.ok(run('focus[0]===52*w+32&&palettePoint()===eye&&!filled[5]'))
 run('chooseTool(1);beginStroke(p);endStroke(p);clearTarget()')
 assert.equal(run('palettePoint()'),undefined)
})

test('reselecting the current swatch and active tool keeps both skip routes intact',()=>{
 const run=guidedStudio()
 for(const key of ['b','f']){
  run(`press('${key}');press('n');press('n');updateLesson();paint()`)
  const route=run('JSON.stringify([focus,nextTarget().next,skippedStops.length,workspace()])')
  assert.ok(run('skippedStops.length>=2'))
  if(key==='b')run('chooseColor(sel)')
  run(`press('${key}');updateLesson();paint()`)
  assert.equal(run('JSON.stringify([focus,nextTarget().next,skippedStops.length,workspace()])'),route)
  for(const alt of [0,1,2]){
   run(`switchTo(${alt});paint();press('${key}');updateLesson();paint()`)
   assert.equal(run('JSON.stringify([focus,nextTarget().next,skippedStops.length,workspace()])'),route)
  }
 }
})

test('navigator dragging is confined to its pointer and never changes a bead',()=>{
 const run=studio()
 run(`
  locate();nearCenter()
  const map=$('map'),event={pointerId:5,button:0,clientX:160,clientY:40}
  map.getBoundingClientRect=()=>({left:100,top:10,width:120,height:120})
  map.onpointerdown(event);map.onpointermove({...event,pointerId:6,clientY:120})
 `)
 assert.ok(run('cx===w/2&&cy===h/4&&z===2'))
 run('map.onpointermove({...event,clientX:1200});map.onpointercancel(event);map.onpointermove(event)')
 assert.ok(run('cx===w&&navigating===null&&!historyBack.length&&filled[st]===0'))
})

test('thin chart navigators have a draggable margin that stays on one axis across the picture',()=>{
 for(const tall of [true,false]){
  const run=pattern(Array(tall?192:8).fill('#'.repeat(tall?8:192)))
  run(`
   const mini=$('map'),tall=${tall},width=parseFloat(mini.style.width),height=parseFloat(mini.style.height)
   mini.getBoundingClientRect=()=>({left:10,top:5,width,height})
   X=310;Y=285;z=54/fit;cx=w/2;cy=h/2;positionBoard()
   function at(x,y){return {pointerId:5,button:0,clientX:10+(tall?x:y)*width,clientY:5+(tall?y:x)*height}}
   const minor=()=>tall?cx:cy,major=()=>tall?cy:cx
   mini.onpointerdown(at(.02,.25))
  `)
  assert.ok(run('Math.min(width,height)===32&&minor()===4&&major()===48'))
  run('for(const x of [.47,.52,.92]){mini.onpointermove(at(x,.75));positionBoard()}')
  assert.ok(run('minor()===4&&major()===144&&!filled[st]&&!historyBack.length'))
  run('mini.onpointerup(at(.92,.75));mini.onpointerdown(at(.52,.5))')
  assert.ok(run('minor()>4&&major()===96'))
 }
})

// Build a small two-colour board without bypassing load, count or tool logic.
function pattern(rows){
 const run=studio()
 run(`
  const pattern=${JSON.stringify(rows)}
  const data=Uint8Array.from(pattern.join(''),c=>c==='#'?0:1)
  selectWork({...art,id:'test-pattern',defaultSize:0,lessons:[['test','',P[0][0]]],
   boards:[{w:pattern[0].length,h:pattern.length,layers:[encode(data)]}]})
  setMode(3);locateZoom=1;nearCenter()
  function paintCells(...ids){
   op={ids:[]}
   for(const i of ids)dab(i)
   const stroke=op;op=null
   if(stroke.ids.length)completeStroke(stroke.ids,'已拼',undefined,stroke.prior)
  }
 `)
 return run
}

test('right drag temporarily erases correct and wrong beads as one cancellable stroke',()=>{
 for(const brush of [0,1,2,4]){
  const run=pattern(Array(8).fill('#.#.#.#.'))
  run(`
   loading=false;ui=updateWorkbench;paintCells(0,1,2,3);paint()
   chooseTool(${brush})
   const before=snapshot(),originalTool=tool,originalColor=sel
   function right(i,type='pointerup'){return {...pointer(1,L+(i%w+.5)*scale,T+(Math.floor(i/w)+.5)*scale,type),pointerType:'mouse',button:2}}
   beginStroke(right(0,'pointerdown'));moveStroke(right(2,'pointermove'))
  `)
  assert.ok(run('rightAction.value==="erase"&&!m[0]&&!wrong.has(1)&&!m[2]&&wrong.has(3)'))
  run('window.onkeydown({key:"Escape",preventDefault(){}});endStroke(right(3))')
  assert.ok(run('!op&&sameMarks(snapshot(),before)&&historyBack.length===1'))
  run('beginStroke(right(0,"pointerdown"));endStroke(right(3))')
  assert.ok(run('placedCount()===0&&historyBack.length===2&&historyBack.at(-1).tool===3'))
  assert.ok(run('tool===originalTool&&sel===originalColor'))
  run('rewind(historyBack,forward)')
  assert.ok(run('sameMarks(snapshot(),before)&&wrong.size===2&&filled[1]===2'))
  run('chooseTool(3);chooseTool(3)')
  assert.ok(run('tool===originalTool'))
  run('rightAction.value="pan";rightAction.onchange();beginStroke(right(0,"pointerdown"));endStroke(right(0))')
  assert.ok(run('sameMarks(snapshot(),before)&&sel===originalColor&&historyBack.length===1'))
 }
})

test('a mixed hand stroke keeps mistakes, protects correct neighbours, and only counts matches',()=>{
 const run=pattern(Array(8).fill('#.#.#.#.'))
 run(`
  loading=false;ui=updateWorkbench;paintCells(0,1,2,3,2,1);paint()
  const before=snapshot()
 `)
 assert.ok(run('valid(before)&&beadCount(before)===4&&correctCount(before)===2&&filled[1]===2&&wrong.size===2'))
 assert.ok(run('historyBack[0].ids.length===4&&counts[1][1]===32&&counts[1][0]===30&&$("findMistake").textContent==="错色 2"'))
 run('rewind(historyBack,forward)')
 assert.ok(run('placedCount()===0&&filled[1]===0&&$("findMistake").hidden'))
 run('rewind(forward,historyBack);load(0,JSON.parse(JSON.stringify(before)));paint()')
 assert.ok(run('wrong.get(1)===0&&wrong.get(3)===0&&sameMarks(snapshot(),before)&&placedCount()===4'))
 run('chooseColor(1);paintCells(0,1,2);paint()')
 assert.ok(run('filled[1]===3&&wrong.size===1&&m[0]&&m[1]&&m[2]&&placedCount()===4'))
 assert.ok(run('pack()===before.placed&&!sameMarks(snapshot(),before)'))
 run('rewind(historyBack,forward);$("findMistake").click();paint()')
 assert.ok(run('wrong.has(focus[0])&&focus[0]===focus[1]&&d[focus[0]]===sel&&sameMarks(snapshot(),before)'))
 run('const firstMistake=focus[0];$("findMistake").click();paint()')
 assert.ok(run('wrong.has(focus[0])&&focus[0]!==firstMistake'))
 run('placeTarget();paint()')
 assert.ok(run('wrong.size===1&&filled[1]===3&&placedCount()===4'))
 run('bulk(true);paint()')
 assert.ok(run('!wrong.size&&filled[1]===64&&$("percent").textContent==="100%"&&!snapshot().offColor'))
 run('rewind(historyBack,forward);rewind(historyBack,forward)')
 assert.ok(run('sameMarks(snapshot(),before)'))
})

test('erase, cancelled replacement, follow and fill restore the original colour on undo',()=>{
 const run=pattern(Array(8).fill('#.......'))
 run('ui=updateWorkbench;paintCells(1);const original=snapshot();openReview()')
 assert.ok(run('!filled[1]&&reviewStops.join()==="1"&&$("viewer").open&&placedCount()===1'))
 run('$("viewer").close();chooseTool(3);paintCells(1)')
 assert.ok(run('!placedCount()&&!wrong.size&&!filled[1]&&counts[1][1]===56'))
 run('rewind(historyBack,forward);chooseTool(1);op={ids:[]};dab(1);rollback()')
 assert.ok(run('sameMarks(snapshot(),original)&&!filled[1]&&wrong.get(1)===0'))
 run('paintCells(1);paint()')
 assert.ok(run('!wrong.size&&m[1]&&filled[1]===1'))
 run('rewind(historyBack,forward);chooseTool(2);paintCells(1)')
 assert.ok(run('filled[1]===56&&!wrong.size&&placedCount()===56'))
 run('rewind(historyBack,forward)')
 assert.ok(run('sameMarks(snapshot(),original)&&!filled[1]&&wrong.get(1)===0'))
})

test('a colour-only edit survives storage and alerts before replacing or merging a backup',()=>{
 const run=studio()
 run(`
  loading=false;locate();const i=d.findIndex(c=>c!==sel),firstColor=sel
  function place(i){
   const stroke={ids:[]}
   putBead(stroke,i,handColor(i));completeStroke(stroke.ids,'已拼',i,stroke.prior)
  }
  place(i)
  const local=snapshot(),plan=restorePlan(local)
  chooseColor(order().find(c=>c!==sel&&c!==d[i]))
  place(i)
  const changed=snapshot(),stored=decodeBook(localStorage.getItem(webKey)).works[workID].boards[key]
 `)
 assert.ok(run('sameMarks(stored,changed)&&local.placed===changed.placed&&!sameMarks(local,changed)&&compareProgress(local,changed).changed===1'))
 assert.throws(()=>run('checkRestore(plan,[key])'),/有变化/)
 run('const j=d.findIndex((c,k)=>c!==sel&&k!==i);place(j);const merged=combineProgress(local,snapshot());load(index,merged)')
 assert.ok(run('valid(merged)&&wrong.get(i)===firstColor&&wrong.get(j)===changed.offColor[0][1]&&placedCount()===2'))
 assert.ok(run('!valid({...merged,offColor:[[i,128]]})&&!valid({...merged,offColor:[[i,0],[i,1]]})&&!valid({...merged,offColor:[[w*h*N,0]]})'))
 assert.ok(run('!valid({...merged,placed:encode(new Uint8Array(w*h))})'))
})

test('simplified layers keep hidden mistakes out of sight and restore their exact colours',()=>{
 const run=studio()
 run(`
  locate()
  const cellIndex=d.findIndex((c,i)=>c!==sel&&layers[2][i]!==255)
  const color=sel
  op={ids:[]};dab(cellIndex);const stroke=op;op=null
  completeStroke(stroke.ids,'已拼',cellIndex,stroke.prior)
  const saved=snapshot();changeProjection()
 `)
 assert.ok(run('coveredMarks&&!wrong.size&&!placedCount()&&sameMarks(saved,snapshot())&&valid(snapshot())'))
 run('changeProjection()')
 assert.ok(run('wrong.get(cellIndex)===color&&sameMarks(saved,snapshot())&&placedCount()===1'))
})

test('full view keeps the top and left of a small chart clear of the coordinate rulers',()=>{
 const run=pattern(Array(20).fill('#'.repeat(20)))
 for(const size of [16,17,21,24,32]){
  run(`
   $('work').getBoundingClientRect=()=>({width:20*${size}+42,height:20*${size}+36})
   bounds();home();positionBoard();startTarget(true);updateLesson();paint()
  `)
  assert.ok(run('z===1&&L>=30&&T>=30&&visibleGrid().join()==="0,0,20,20"'))
  assert.ok(run('cell(L+scale/2,T+scale/2)===0&&focus.join()==="0,19"'))
  assert.ok(run('cell(L+19.5*scale,T+19.5*scale)===399'))
 }
 run('placeTarget();paint()')
 assert.ok(run('filled[st]===20&&focus.join()==="20,39"'))
 run('setMode(1);positionBoard()')
 assert.ok(run('L===21&&T===18&&cx===10&&cy===10'))
})

test('the preview, button and N follow the connected C6 rows instead of crossing the board',()=>{
 const run=studio()
 run(`
  locateZoom=1;locate();nearCenter()
  document.querySelector=()=>null
  const nextKey=()=>window.onkeydown({key:'n',target:{matches:()=>false},preventDefault(){}})
  function rowPart(){return [Math.floor(focus[0]/w)+1,focus[0]%w+1,focus[1]%w+1].join(',')}
  for(let k=0;k<4;k++)nextKey()
  updateLesson()
 `)
 assert.equal(run('rowPart()'),'20,71,74')
 assert.match(run('$("start").textContent'),/C6.*↓/)
 assert.match(run('$("start").title'),/21 行.*71 列/)
 run('const previewTarget=nextTarget().next;$("start").onclick()')
 assert.ok(run('focus===previewTarget&&z===1'))
 assert.equal(run('rowPart()'),'21,71,73')
 assert.match(run('$("notify").textContent'),/接下一行.*21 行 71 列/)
 run('nextKey()')
 assert.equal(run('rowPart()'),'22,70,73')
 assert.ok(run('!filled[st]&&!historyBack.length&&!m.some(Boolean)'))
})

test('the arrow points towards the occupied end of a long run, preserving the actual adjacent row',()=>{
 const run=guidedStudio()
 run('for(let k=0;k<91;k++)locate();updateLesson()')
 assert.ok(run('focus.join()===[106*w,107*w-1].join()&&tour.next.join()===[107*w+58,107*w+62].join()'))
 assert.equal(run('tour.arrow'),'↘')
 assert.equal(run('tour.reason'),'接下一行')
 run('const dir=(a,b)=>{const {dx,dy}=runDirection(a,b);return arrowFor(dx,dy)}')
 assert.equal(run('dir([96,191],[0,5])'),'↖')
 assert.equal(run('dir([0,95],[142,145])'),'↓')
 assert.equal(run('dir([75,77],[96,191])'),'↓')
 assert.equal(run('dir([72,75],[76,82])'),'→')
})

test('Shift+N and the back button reverse a tour including wrap without undoing a bead',()=>{
 const run=pattern(['........','.#.#....','.#......','......#.','......#.','........','...#....','........'])
 run(`
  sampleColor(9);updateLesson()
  document.querySelector=()=>null
  const path=[],initial=pack()
  const summary=()=>JSON.stringify([focus,nextTarget().next,tour.arrow,tour.reason])
  for(let k=0;k<9;k++){path.push(summary());locate();updateLesson()}
 `)
 assert.ok(run('!$("previousSpot").hidden&&skippedStops.length===9'))
 for(let i=8;i>=0;i--){
  run(i%2?'$("previousSpot").click()':'window.onkeydown({key:"N",shiftKey:true,target:{matches:()=>false},preventDefault(){}})')
  run('updateLesson()')
  assert.ok(run('summary()===path['+i+']'))
 }
 assert.ok(run('$("previousSpot").hidden&&initial===pack()&&!historyBack.length&&!forward.length'))
})

test('returning to a skipped fill region restores its next block and a new stroke clears the back button',()=>{
 const run=pattern(['........','.##...##','.##...##','........','........','.###....','........','........'])
 run(`
  sampleColor(9);chooseTool(2);updateLesson()
  const a=focus.join(),b=nextTarget().next.join()
  locate();updateLesson();locate();updateLesson();previousSpot();updateLesson()
 `)
 assert.ok(run('focus.join()===b&&skippedStops.length===1&&tool===2&&!filled[1]'))
 run('previousSpot();updateLesson()')
 assert.ok(run('focus.join()===a&&nextTarget().next.join()===b&&!filled[1]'))
 run('locate();updateLesson();paintCells(focus[0]);updateLesson()')
 assert.ok(run('!skippedStops.length&&$("previousSpot").hidden&&historyBack.length===1'))
})

test('backtracking retains current zoom and clears when changing colour or layer',()=>{
 const run=guidedStudio()
 run('press("n");updateLesson();z=1.5;nearCenter();press("N",{shiftKey:true});updateLesson()')
 assert.ok(run('z===1.5&&focus[0]===15*w+76&&filled[1]===0'))
 run('press("n");updateLesson();chooseColor(order()[1]);updateLesson()')
 assert.ok(run('!skippedStops.length&&$("previousSpot").hidden'))
 run('press("n");updateLesson();stage(2);updateLesson()')
 assert.ok(run('!skippedStops.length&&$("previousSpot").hidden&&st===2'))
})

test('hover and keyboard previews agree with N and back, without mutating the route',()=>{
 const run=guidedStudio()
 run(`
  const before=JSON.stringify(snapshot()),seen=encode(tour.seen)
  const start=$("start"),back=$("previousSpot")
  start.onpointerenter({pointerType:"touch"})
 `)
 assert.equal(run('previewStop()'),null)
 run('start.onpointerenter({pointerType:"mouse"});status(true);const dest=previewStop()')
 assert.ok(run('dest===tour.next&&focus!==dest&&seen===encode(tour.seen)&&JSON.stringify(snapshot())===before'))
 assert.equal(run('$("info").textContent'),'下一处 接下一行\n17行 74–78列')
 assert.match(run('start.title'),/接下一行/)
 run('X=780;status(true);drawCloseup(dest)')
 assert.equal(run('$("info").textContent'),'下一处 · 17 行 74–78 列 · 接下一行')
 assert.equal(run('$("pickHint").textContent'),'预览·接下一行')
 run('X=375')
 run('start.onpointerleave();status(true)')
 assert.ok(run('!previewStop()&&!$("info").textContent.includes("下一处")'))
 run('start.matches=()=>true;start.onfocus();press("n");updateLesson()')
 assert.ok(run('!previewStop()&&focus===dest&&skippedStops.length===1'))
 run('back.onpointerenter({pointerType:"mouse"});status(true)')
 assert.ok(run('previewStop()[0]===15*w+76&&$("info").textContent.startsWith("上一处")'))
 assert.doesNotMatch(run('$("info").textContent'),/接下一行|最近同色|回到首处/)
 run('back.click();updateLesson()')
 assert.ok(run('!previewStop()&&JSON.stringify(snapshot())===before&&!historyBack.length'))
})

test('previews explain the next step, including disconnected beads, wrap and fill mode',()=>{
 const run=pattern(['........','.#.#....','.#......','........','........','........','........','........'])
 run(`
  sampleColor(9)
  function cue(){
   updateLesson();$('start').onpointerenter({pointerType:'mouse'});status(true)
   const label=$('info').textContent
   $('start').onpointerleave()
   return label
  }
 `)
 assert.equal(run('cue()'),'下一处 接下一行\n3行 2列')
 assert.equal(run('locate();cue()'),'下一处 最近同色\n2行 4列')
 assert.equal(run('locate();cue()'),'下一处 回到首处\n2行 2列')
 assert.equal(run('locate();chooseTool(2);cue()'),'下一块 最近一块\n2行 4列')
 assert.ok(run('!filled[st]&&!historyBack.length&&focus[0]===9'))
})

function touchStops(){
 const run=guidedStudio()
 run(`
  const nextButton=$('start'),prevButton=$('previousSpot'),opening=focus
  const stay=JSON.stringify(snapshot()),dest=tour.next
  const contact=(x=60,id=4)=>({pointerType:'touch',isPrimary:true,pointerId:id,clientX:x,clientY:42,detail:1})
  let timerID=10,show
  setTimeout=(fn,delay)=>{if(delay===350)show=fn;return ++timerID}
  for(const button of [nextButton,prevButton]){
   button.getBoundingClientRect=()=>({left:40,top:26,right:140,bottom:64})
   button.matches=()=>true
  }
  function down(button=nextButton){
   button.onpointerenter(contact());button.onpointerdown(contact());button.onfocus()
  }
  function release(button=nextButton,x=60){
   button.onpointerup(contact(x));button.onlostpointercapture(contact(x));button.onpointerleave()
   button.onclick(contact(x));updateLesson();paint()
  }
 `)
 return run
}

test('hold the next or previous button to check its landing, release to navigate exactly once',()=>{
 const run=touchStops()
 run('down();nextButton.onpointermove(contact(220,9))')
 assert.ok(run('heldStop&&!previewStop()&&focus===opening'))
 run('show();status(true)')
 assert.ok(run('previewStop()===dest&&JSON.stringify(snapshot())===stay&&!skippedStops.length'))
 assert.match(run('$("info").textContent'),/17行 74–78列\n松开前往 滑出取消/)
 run('release()')
 assert.ok(run('focus===dest&&!previewStop()&&!heldStop&&skippedStops.length===1&&!filled[st]'))
 run('down(prevButton);show()')
 assert.ok(run('previewStop()===opening&&focus===dest'))
 run('release(prevButton)')
 assert.ok(run('!previewStop()&&!heldStop&&JSON.stringify(snapshot())===stay&&!skippedStops.length'))
 run('down();const late=show;release();late()')
 assert.ok(run('focus.join()===dest.join()&&!previewStop()&&skippedStops.length===1&&!filled[st]'))
})

test('sliding away, interruption or stale touch timers never advance the route or swallow a later activation',()=>{
 const run=touchStops()
 for(const cancel of ['nextButton.onpointermove(contact(39))','nextButton.onpointercancel(contact())',
   'nextButton.onlostpointercapture(contact())','nextButton.onblur()','window.onblur()','press("Escape")']){
  run('down();show();'+cancel+';release()')
  assert.ok(run('!heldStop&&!previewStop()&&JSON.stringify(snapshot())===stay&&!skippedStops.length'),cancel)
 }
 run('down();show();release(nextButton,140)')
 assert.ok(run('focus===opening&&!skippedStops.length'))
 run('down();const stale=show;nextButton.onpointercancel(contact());down();stale()')
 assert.ok(run('heldStop&&!previewStop()'))
 run('show();document.hidden=true;release();document.hidden=false')
 assert.ok(run('focus===opening&&!heldStop&&!previewStop()'))
 run('nextButton.onclick({detail:0});updateLesson();paint()')
 assert.ok(run('focus===dest&&skippedStops.length===1'))
 run('down(prevButton);show();release(prevButton)')
 assert.equal(run('JSON.stringify(snapshot())'),run('stay'))
})

test('the blue preview spans precisely the cells that N will visit, even for a single small bead',()=>{
 const run=studio()
 run(`
  let line
  const g={save(){},restore(){},beginPath(){},
   moveTo(x,y){line=[x,y]},lineTo(x,y){line.push(x,y)},
   stroke(){if(this.strokeStyle===previewBlue)line.push(this.lineWidth)}}
  setMode(3);X=780;Y=528;L=T=12.5
  function centred(s,n){
   scale=s
   const first=20*w+12
   drawPreview(g,[first,first+n-1])
   const [left,y,right,v,width]=line
   return width>0&&width<s&&y===v&&Math.abs(y-T-20.5*s)<1e-8&&
    Math.abs(left-width/2-L-12*s)<1e-8&&Math.abs(right+width/2-L-(12+n)*s)<1e-8
  }
 `)
 for(const s of [.75,1,1.25,2,2.75,3.75,5,7.99,9.9]){
  for(const n of [1,2,4,13])assert.ok(run('centred('+s+','+n+')'))
 }
})

test('preview arrows follow the destination while D still places the current frame',()=>{
 const run=studio()
 run(`
  locateZoom=1;locate();updateLesson();paint()
  const current=focus,next=nextTarget().next,marksBefore=pack()
  const ticks=[],nativeTicks=drawTargetTicks
  drawTargetTicks=(g,avoid,dest)=>{
   nativeTicks(g,avoid,dest)
   ticks.push({avoid,dest,ink:g.strokeStyle})
  }
  $('start').onpointerenter({pointerType:'mouse'});paint()
 `)
 assert.ok(run('ticks.length===1&&ticks[0].dest===next&&ticks[0].avoid===current&&ticks[0].ink===previewBlue'))
 assert.ok(run('paintedTarget===current&&focus===current&&pack()===marksBefore'))
 run('placeTarget();updateLesson();paint()')
 assert.ok(run('filled[st]===1&&m[current[0]]&&!m[next[0]]&&focus===next&&!previewStop()'))
 assert.ok(run('!ticks[1].dest&&ticks[1].ink==="#05665a"'))
})

test('repeated navigation shows the landing first, then the next preview only while watched',()=>{
 const run=guidedStudio()
 run(`
  const waiting=new Map(),start=$('start'),back=$('previousSpot')
  let sequence=0,cancelled=0
  setTimeout=(fn,ms)=>{const id=++sequence;if(ms===350)waiting.set(id,fn);return id}
  clearTimeout=id=>waiting.delete(id)
  function dwell(){for(const [id,f] of waiting){waiting.delete(id);f()}}
  start.onpointerenter({pointerType:'mouse'})
  const first=previewStop()
  start.click();updateLesson();paint()
  const state=JSON.stringify(snapshot())
 `)
 assert.ok(run('focus===first&&!previewStop()&&waiting.size===1'))
 run('dwell()')
 assert.ok(run('previewStop()===tour.next&&state===JSON.stringify(snapshot())'))
 run('press("n");updateLesson();press("n");updateLesson();press("n",{repeat:true})')
 assert.ok(run('!previewStop()&&waiting.size===1&&skippedStops.length===3'))
 run('start.onpointerleave();dwell()')
 assert.ok(run('!previewStop()&&!waiting.size'))
 run('back.matches=()=>true;back.onfocus();press("N",{shiftKey:true});updateLesson();dwell()')
 assert.ok(run('previewStop()===skippedStops.at(-1).focus&&skippedStops.length===2'))
 run('back.click();updateLesson();inspectCell(focus[0]);dwell()')
 assert.ok(run('!previewStop()&&!waiting.size&&skippedStops.length===1'))
 run(`
  start.onpointerenter({pointerType:'touch'});start.click();updateLesson();dwell()
  for(const button of [start,back,$('place')]){
   button.matches=()=>false
   press('Enter',{target:button,repeat:true,preventDefault(){cancelled++}})
  }
 `)
 assert.ok(run('!previewStop()&&!filled[st]&&cancelled===3'))
})

test('a preview of an offscreen stop never moves the picture, and yields to the canvas pointer',()=>{
 const run=pattern(['........','..#.....','........','........','........','........','..#.....','........'])
 run(`
  X=240;Y=184;z=48/fit;locateZoom=0;cx=3;cy=2;nearCenter()
  sampleColor(10);updateLesson()
  const view=JSON.stringify(camera())
  $("start").onpointerenter({pointerType:"mouse"});status(true)
 `)
 assert.ok(run('previewStop()[0]===50&&$("info").textContent.endsWith("画外")&&view===JSON.stringify(camera())'))
 run('inspectCell(10)')
 assert.ok(run('!previewStop()&&focus[0]===10&&!m.some(Boolean)'))
})

function guidedStudio(index=1){
 const run=studio(index)
 run(`
  document.querySelector=()=>null
  function press(key,extra={}){
   window.onkeydown({key,code:'Key'+key.toUpperCase(),target:{matches:()=>false},preventDefault(){},...extra})
  }
  Object.assign(ctx,{beginPath(){},closePath(){},moveTo(){},lineTo(){},stroke(){},rect(){},fill(){}})
  paintInspection=()=>{}
  locateZoom=1;locate();updateLesson();paint()
 `)
 return run
}

test('the guide practices N, D and Shift+N on three isolated rows, even during a real tour',()=>{
 const run=guidedStudio()
 run(`
  press("d");updateLesson();paint();press("n");updateLesson();paint()
  const exerciseState=()=>JSON.stringify([snapshot(),historyBack,forward,skippedStops,focus,tour.next,sel,tool,z])
  const before=exerciseState()
  document.querySelector=()=>$("modal").open?$("modal"):null
  function tryKey(key,extra={}){
   const e={key,target:{matches:()=>false},preventDefault(){},...extra}
   $("modal").onkeydown(e);window.onkeydown(e)
  }
  press("?")
 `)
 assert.ok(run('$("modal").open&&!$("how").hidden&&$("manage").hidden'))
 assert.equal(run('$("practiceAmount").textContent'),'拼 3 颗')
 run('tryKey("n");tryKey("n",{repeat:true});tryKey("d",{ctrlKey:true})')
 assert.ok(run('$("practiceCount").textContent==="已拼 0 / 9 颗"&&$("practiceAmount").textContent==="拼 4 颗"'))
 run('tryKey("N",{shiftKey:true})')
 assert.equal(run('$("practiceAmount").textContent'),'拼 3 颗')
 run('$("practiceNext").click();tryKey("d");tryKey("d",{repeat:true})')
 assert.ok(run('$("practiceCount").textContent==="已拼 4 / 9 颗"&&$("practiceAmount").textContent==="拼 2 颗"'))
 run('tryKey("n",{shiftKey:true});$("practicePlace").click()')
 assert.ok(run('$("practiceNext").disabled&&$("practiceAmount").textContent==="拼 3 颗"'))
 run('tryKey("d");tryKey("d");tryKey("n")')
 assert.ok(run('$("practicePlace").disabled&&$("practiceCount").textContent==="已拼 9 / 9 颗"'))
 run('$("practiceReset").click();tryKey("d");$("close").click();press("？")')
 assert.ok(run('$("practiceCount").textContent==="已拼 0 / 9 颗"&&exerciseState()===before'))
 run('$("modal").close();dialog(false);tryKey("d");$("modal").close()')
 assert.ok(run('$("practiceCount").textContent==="已拼 0 / 9 颗"&&exerciseState()===before'))
})

function colorPracticeStudio(){
 const run=guidedStudio(2)
 run(`
  press('q');press('d');paint();press('n');updateLesson();paint()
  const workState=()=>JSON.stringify([snapshot(),marks,historyBack,forward,skippedStops,sel,tool,focus,tour?.next,camera()])
  const originalWork=workState()
  document.querySelector=()=>$('modal').open?$('modal'):null
  const modal=$('modal'),fish=$('fishBoard'),find=$('fishFind'),take=$('fishPick'),place=$('fishPlace')
  const lesson=()=>$('fishCount').textContent
  const hint=()=>$('fishHint').textContent
  const attr=(node,key)=>node[key]
  for(const node of [fish,find,place,$('tryRows'),$('tryColors')])node.setAttribute=(k,v)=>node[k]=String(v)
  fish.width=768;fish.height=408
  fish.getBoundingClientRect=()=>({width:256,height:136})
  const beadPoint=(i,extra={})=>({...pointer(7,20+i%10*24,20+Math.floor(i/10)*24),...extra})
  function tap(i,extra){
   const e=beadPoint(i,extra)
   fish.onpointerdown(e);fish.onpointerup(e)
  }
  function tryKey(key,extra={}){
   const e={key,target:{matches:()=>false},preventDefault(){},...extra}
   modal.onkeydown(e);window.onkeydown(e)
  }
  press('?');$('tryColors').click()
 `)
 return run
}

test('I, Q and D teach picking and finding without placing or skipping on the real board',()=>{
 const run=colorPracticeStudio()
 assert.ok(run('$("practiceRows").hidden&&!$("practiceColors").hidden&&find.disabled&&place.disabled'))
 run("tryKey('d');tryKey('q');tryKey('i',{isComposing:true});tryKey('i',{metaKey:true});tryKey('i',{ctrlKey:true})")
 assert.ok(run('find.disabled&&lesson()==="已补 0 / 4 颗"'))
 run("tryKey('I');tryKey('Q');tryKey('d',{repeat:true})")
 assert.ok(run('lesson()==="C6 余 2 颗 · 已补 0 / 4 颗"&&attr(find,"aria-pressed")==="true"'))
 // The two C6 gaps are equidistant from the initial pointer. Like the
 // workshop, the exercise prefers the row below and keeps N reversible.
 assert.match(run('attr(place,"aria-label")'),/第 4 行 6 列的 C6/)
 run("tryKey('N',{shiftKey:true});tryKey('n');tryKey('n',{repeat:true})")
 assert.match(run('attr(place,"aria-label")'),/第 2 行 4 列的 C6/)
 run("tryKey('N',{shiftKey:true})")
 assert.match(run('attr(place,"aria-label")'),/第 4 行 6 列的 C6/)
 assert.equal(run('lesson()'),'C6 余 2 颗 · 已补 0 / 4 颗')
 run("tryKey('d');tryKey('q');tryKey('q',{repeat:true})")
 assert.ok(run('lesson().includes("C6 余 1")&&attr(find,"aria-pressed")==="false"'))
 run("tryKey('q');place.click()")
 assert.ok(run('hint().includes("已换到 E4")&&lesson().includes("E4 余 2")'))
 run("tryKey('d');tryKey('d');tryKey('d');tryKey('n');tryKey('i')")
 assert.ok(run('lesson()==="已补 4 / 4 颗"&&find.disabled&&place.disabled&&take.disabled&&workState()===originalWork'))
 run('$("close").click();press("?")')
 assert.ok(run('!$("practiceRows").hidden&&$("practiceColors").hidden&&workState()===originalWork'))
 run('$("tryColors").click()')
 assert.ok(run('lesson()==="已补 0 / 4 颗"&&!take.disabled&&find.disabled'))
})

test('both exercises retain their own progress while switching, and reset separately',()=>{
 const run=colorPracticeStudio()
 run(`
  tap(22,{button:2,pointerType:'mouse'})
 `)
 assert.ok(run('find.disabled&&hint().includes("E1 已拼齐")'))
 run(`
  tap(28,{button:2,pointerType:'mouse'});find.click();tap(13)
 `)
 assert.ok(run('lesson()==="E4 余 2 颗 · 已补 0 / 4 颗"'))
 run(`
  tap(28);$('tryRows').click();tryKey('i');tryKey('q');tryKey('n');tryKey('d');$('tryColors').click()
 `)
 assert.ok(run('lesson()==="E4 余 1 颗 · 已补 1 / 4 颗"&&attr(find,"aria-pressed")==="true"'))
 assert.equal(run('$("practiceCount").textContent'),'已拼 4 / 9 颗')
 run('$("practiceReset").click();$("tryRows").click()')
 assert.ok(run('lesson()==="已补 0 / 4 颗"&&$("practiceCount").textContent==="已拼 4 / 9 颗"'))
 run('$("practiceReset").click();$("tryColors").click();take.click();find.click();place.click()')
 assert.ok(run('lesson().includes("C6 余 1")&&$("practiceCount").textContent==="已拼 0 / 9 颗"&&workState()===originalWork'))
})

test('a touch can hold and slide to pick, or cancel before committing the sample',()=>{
 const run=colorPracticeStudio()
 run(`
  const delays=new Map()
  let seq=0
  setTimeout=(fn,ms)=>{delays.set(++seq,{fn,ms});return seq}
  clearTimeout=k=>delays.delete(k)
  function hold(i){
   fish.onpointerdown(beadPoint(i));const timer=delays.get(seq)
   if(timer.ms!==400)throw Error('hold delay')
   timer.fn()
  }
  hold(24);fish.onpointermove(beadPoint(28));fish.onpointerup(beadPoint(28))
 `)
 assert.ok(run('!delays.size&&lesson()==="E4 余 2 颗 · 已补 0 / 4 颗"'))
 run(`
  hold(13);fish.onpointerup(beadPoint(13,{offsetX:-1}))
  fish.onpointerdown(beadPoint(28));fish.onpointermove(beadPoint(28,{offsetY:62}));fish.onpointerup(beadPoint(28))
  hold(13);fish.onpointercancel({pointerId:7});fish.onpointerup(beadPoint(13))
  hold(13);fish.onlostpointercapture({pointerId:7});fish.onpointerup(beadPoint(13))
  fish.onpointerdown(beadPoint(28));events.blur();fish.onpointerup(beadPoint(28))
  hold(13);events.blur();fish.onpointerup(beadPoint(13))
  fish.onpointerdown(beadPoint(13));fish.onpointerdown(beadPoint(28,{pointerId:8}));fish.onpointerup(beadPoint(13))
  fish.onpointerdown(beadPoint(13));const lateHold=delays.get(seq);$('tryRows').click();lateHold.fn();$('tryColors').click()
 `)
 assert.ok(run('!delays.size&&lesson()==="E4 余 2 颗 · 已补 0 / 4 颗"&&workState()===originalWork'))
 assert.match(run('hint()'),/已取消取色/)
 run('tap(44);hold(44);fish.onpointerup(beadPoint(44))')
 assert.ok(run('lesson()==="E4 余 1 颗 · 已补 1 / 4 颗"&&workState()===originalWork'))
})

test('arrow keys and Enter act only on the focused fish and never the artwork',()=>{
 const run=colorPracticeStudio()
 run(`
  const move=(key,extra)=>tryKey(key,{target:fish,...extra})
  tryKey('ArrowRight');tryKey('Enter');move('ArrowUp');move('ArrowLeft');move('i');move('Enter',{repeat:true})
 `)
 assert.ok(run('lesson().includes("C6 余 2")&&attr(fish,"aria-label").includes("2 行 4 列，C6杏黄待拼")'))
 run("move('Enter');move('Enter');move('ArrowUp');move('ArrowUp');move('i')")
 assert.ok(run('lesson().includes("C6 余 1")&&hint().includes("空格")'))
 run("move('ArrowRight');move('i');move('q')")
 assert.ok(run('lesson().includes("E4 余 2")&&workState()===originalWork'))
})

test('focus mode keeps the save action and preview, and Escape returns to the workbench',()=>{
 const run=guidedStudio(2)
 run(`
  const disk=$('disk');disk.dataset.state='bad'
  press('q');updateLesson();paint()
  const inked=pack(),row=focus,next=nextTarget().next,history=historyBack.length
  $('work').getBoundingClientRect=()=>({width:375,height:expanded?512:340})
  const old=scale
  press('x');paint()
 `)
 assert.ok(run('expanded&&!$("focusHeader").hidden&&$("focusHeader").lastChild===disk&&disk.dataset.state==="bad"'))
 assert.ok(run('scale>old&&z===1&&focus===row&&nextTarget().next===next&&spotlight'))
 assert.ok(run('pack()===inked&&historyBack.length===history'))
 run('press("d");updateLesson();paint();press("Escape");paint()')
 assert.ok(run('!expanded&&$("focusHeader").hidden&&$("size").previousSibling===disk&&disk.dataset.state==="bad"'))
 assert.ok(run('scale===old&&focus===next&&filled[st]===row[1]-row[0]+1'))
 run('press("x");switchTo(1)')
 assert.ok(run('!expanded&&mode===1'))
})

test('D and the visible count button place exactly one displayed row and follow the N preview',()=>{
 const run=guidedStudio()
 assert.equal(run('$("place").textContent'),'拼 1 颗')
 run('const second=nextTarget().next;press("d");press("d");updateLesson()')
 assert.ok(run('filled[1]===1&&historyBack.length===1&&focus===second'))
 assert.equal(run('$("place").textContent'),'拼 5 颗')
 run('paint();press("d",{repeat:true});press("d",{isComposing:true});press("d",{ctrlKey:true})')
 assert.equal(run('filled[1]'),1)
 run('const third=nextTarget().next;$("place").onclick();updateLesson();paint()')
 assert.ok(run('filled[1]===6&&historyBack.length===2&&focus===third'))
 run('const next=nextTarget().next;press("n");updateLesson();paint()')
 assert.ok(run('filled[1]===6&&focus===next'))
 run('press("q");updateLesson();paint()')
 assert.match(run('$("place").title'),/黄框/)
 run('const count=focus[1]-focus[0]+1;press("d")')
 assert.ok(run('filled[1]===6+count&&historyBack.length===3'))
 run('rewind(historyBack,forward)')
 assert.equal(run('filled[1]'),6)
})

test('D never places hidden, out-of-view, already changed or unconfirmed beads',()=>{
 const run=guidedStudio(2)
 run(`
  const shown=focus
  guide=false;press('d');guide=true
  tool=2;press('d');tool=0
  mode=2;press('d');mode=3
  space=true;press('d');space=false
  document.querySelector=()=>({});press('d');document.querySelector=()=>null
  m[shown[0]]=1;press('d');m[shown[0]]=0
  focus=null;outsideTarget=shown;press('d');updateLesson()
 `)
 assert.ok(run('!m.some(Boolean)&&!historyBack.length&&$("place").disabled'))
 run('focus=shown;outsideTarget=null;L+=X;press("d")')
 assert.ok(run('!m.some(Boolean)&&!historyBack.length'))
 run('paint();press("d")')
 assert.ok(run('historyBack.length===1&&filled[st]===shown[1]-shown[0]+1'))
})

test('returning to detail or applying a zoom cannot place the old full-width row before paint',()=>{
 for(const route of ['zoom','overview']){
  const run=guidedStudio(2)
  run(`
   pixel=true;sampleColor(120*w+63);updateLesson();paint()
   const row=focus
   const detail={x:64,y:120.5,zoom:5,cell:5*fit}
  `)
  assert.ok(run('row[1]-row[0]+1===128&&row===paintedTarget'))
  run(route==='zoom'?'selectZoom(5);$("applyZoom").click()':'detailView=detail;press("0")')
  run('press("d");$("place").click()')
  assert.ok(run('!historyBack.length&&!filled[1]&&!paintedTarget&&z===5'))
  run('paint();const clipped=focus;press("d")')
  assert.ok(run('scale===5*fit&&clipped[0]>row[0]&&clipped[1]<row[1]&&filled[1]===clipped[1]-clipped[0]+1'))
  assert.ok(run('!m[row[0]]&&!m[row[1]]&&historyBack.length===1'))
  run('press("z",{ctrlKey:true});updateLesson();paint()')
  assert.ok(run('!filled[1]&&!historyBack.length&&focus.join()===clipped.join()'))
 }
})

test('N right after zoom skips only the part of a long row that fits the new view',()=>{
 const paths=[]
 for(const wait of [false,true]){
  const run=guidedStudio(2)
  run(`
   pixel=true;ui=()=>{updateLesson();draw()}
   $('work').getBoundingClientRect=()=>({width:342,height:599})
   bounds();sampleColor(120*w+63);paint()
   selectZoom(5);$('applyZoom').click()
  `)
  if(wait)run('paint()')
  run('press("n");paint()')
  const visit=run('JSON.stringify([focus,tour.first,tour.next,skippedStops.at(-1).focus,camera()])')
  run('press("n",{shiftKey:true});paint()')
  paths.push([visit,run('JSON.stringify([focus,tour.next,camera()])')])
  assert.ok(run('Math.floor(focus[0]/w)===120&&!filled.some(Boolean)'))
 }
 assert.deepEqual(paths[0],paths[1])
 assert.equal(Math.floor(JSON.parse(paths[0][0])[0][0]/128),120)
})

test('a fractional zoom returns to the exact clipped row with either the slider or keep-current preference',()=>{
 for(const keep of [false,true]){
  const run=guidedStudio()
  run(`
   pixel=true;ui=()=>{updateLesson();draw()}
   $('work').getBoundingClientRect=()=>({width:375,height:403})
   bounds();sampleColor(96*w+1);paint()
   selectZoom(1.6);$('applyZoom').click();paint()
  `)
  if(keep)run('selectZoom(0);$("applyZoom").click();paint()')
  run(`
   const first=focus,view=JSON.stringify(camera()),next=tour.next.join()
   press("n");paint()
  `)
  assert.ok(run('first.join()===[96*w+2,96*w+93].join()&&focus.join()===next'))
  assert.ok(run('returnFrame(skippedStops.at(-1))===first'))
  run(keep?'press("n",{shiftKey:true});paint()':'$("previousSpot").click();paint()')
  assert.ok(run('focus===first&&tour.next.join()===next&&JSON.stringify(camera())===view&&z===1.6'))
  assert.ok(run('!filled[1]&&!skippedStops.length'))
 }
})

test('a quick Shift+N at the edge returns to the same row and camera as a painted jump',()=>{
 const stops=[]
 for(const wait of [false,true]){
  const run=guidedStudio(0)
  run(`
   pixel=true;ui=()=>{updateLesson();draw()}
   $('work').getBoundingClientRect=()=>({width:340,height:273})
   selectLayer(3);bounds();sampleColor(56*w+61);paint()
   const original=focus.join()
   locateZoom=5;press("n")
  `)
  if(wait)run('paint()')
  run('press("n",{shiftKey:true});paint()')
  assert.ok(run('focus.join()===original&&z===5&&!filled.some(Boolean)&&!skippedStops.length'))
  stops.push(run('JSON.stringify([focus,camera(),tour.next])'))
 }
 assert.equal(stops[0],stops[1])
})

test('finishing C6 row 22 in either direction follows the N preview, including after undo and redo',()=>{
 for(const reverse of [false,true]){
  const run=studio()
  run(`
   locateZoom=1;locate();cx=w/2;cy=h/2;nearCenter()
   function traceFrame(){
    const [a,b]=focus
    const mouse=i=>({...pointer(1,L+(i%w+.5)*scale,T+(Math.floor(i/w)+.5)*scale),pointerType:'mouse'})
    const start=mouse(${reverse} ? b : a),end=mouse(${reverse} ? a : b)
    beginStroke(start);moveStroke(end);endStroke(end);updateLesson()
   }
   for(let i=0;i<6;i++)traceFrame()
   const preview=nextTarget().next,view=JSON.stringify(camera())
  `)
  assert.ok(run('focus[0]===21*w+69&&focus[1]===21*w+72&&preview[0]===22*w+70'))
  run('traceFrame()')
  assert.ok(run('focus===preview&&filled[st]===24&&view===JSON.stringify(camera())'))
  run('rewind(historyBack,forward);updateLesson();rewind(forward,historyBack)')
  assert.ok(run('focus[0]===preview[0]&&filled[st]===24'))
 }
})

test('a free stroke away from the suggested frame starts a new local route',()=>{
 const run=pattern(['.#......','.#......','.#......','........','........','...####.','........','........'])
 run('sampleColor(1);locate();updateLesson();paintCells(43);updateLesson()')
 assert.equal(run('focus.join()'),'44,46')
 assert.ok(run('tour.first===focus&&filled[st]===1&&m[43]'))
})

test('a predicted row just outside the view waits for N even with earlier rows in sight',()=>{
 const run=pattern(['........','..#.....','........','........','..#.....','..#.....','........','........'])
 run(`
  X=240;Y=184;z=48/fit;locateZoom=0;cx=3;cy=2.75;nearCenter()
  sampleColor(34);updateLesson()
  const before=JSON.stringify(camera()),predicted=nextTarget().next
 `)
 assert.equal(run('predicted[0]'),42)
 assert.ok(run('visiblePart([10,10])&&!visiblePart(predicted)'))
 run('paintCells(34);updateLesson()')
 assert.ok(run('!focus&&outsideTarget===predicted&&JSON.stringify(camera())===before'))
 assert.match(run('$("start").textContent'),/↓/)
 assert.match(run('$("lesson").textContent'),/第 6 行.*画面外/)
 run('locate();nearCenter()')
 assert.ok(run('focus===predicted&&!outsideTarget&&z*fit===48&&filled[st]===1'))
})

test('a partially visible continuation remains clickable at a manual magnification',()=>{
 const run=pattern(['.'.repeat(32),'#'.repeat(32),...Array(6).fill('.'.repeat(32))])
 run(`
  locateZoom=1;z=42/fit;cx=16.25;cy=1.5;nearCenter()
  sampleColor(48);updateLesson()
  const promised=nextTarget().next,part=visiblePart(promised),cameraBefore=JSON.stringify(camera())
 `)
 assert.ok(run('part&&part!==promised'))
 run('paintCells(...Array.from({length:focus[1]-focus[0]+1},(_,n)=>focus[0]+n));updateLesson()')
 assert.ok(run('!outsideTarget&&focus.join()===part.join()&&JSON.stringify(camera())===cameraBefore'))
})

test('small-scale detail shows the whole suggested row and separately brackets the actual pointer',()=>{
 const run=studio()
 run(`
  locateZoom=1;locate();cx=w/2;cy=h/2;nearCenter();locate()
  const frames=[],brackets=[],noop=()=>{}
  const g={fillRect:noop,drawImage:noop,fillText:noop,beginPath:noop,lineTo:noop,moveTo:noop,
   strokeRect(...box){frames.push([this.strokeStyle,...box])},
   stroke(){brackets.push(this.strokeStyle)}}
  $('closeup').getContext=()=>g;drawCloseup()
 `)
 assert.equal(run('$("where").textContent'),'17 行 · 74–78 列')
 assert.equal(run('$("cellState").textContent'),'待拼 5 颗')
 assert.ok(run('detailIndex()===16*w+75&&frames.at(-1).join()==="#05665a,1,89,218,42"&&!brackets.length'))
 run('hover=15*w+76;m[hover]=1;drawCloseup()')
 assert.ok(run('frames.at(-1)[2]===133&&brackets.includes("#163143")&&detailIndex()===hover'))
 assert.match(run('$("pickHint").textContent'),/绿框 ↓ 17 行/)
 run('spotlight=true;drawCloseup()')
 assert.equal(run('frames.at(-1)[0]'),'#ffcf43')
})

test('the close-up offers D only for the current span and changes its advice with the tool',()=>{
 const run=studio()
 run(`
  locateZoom=1;locate();paint();locate();paint()
  const row=focus[0],near=15*w+76,other=d.findIndex(c=>c!==sel)
  function hint(i){
   inspectCell(i);drawCloseup()
   return $('pickHint').textContent
  }
 `)
 assert.equal(run('hint(-1)'),'按 D 拼 5 颗')
 assert.equal(run('hint(row)'),'按 D 拼 5 颗')
 assert.equal(run('hint(near)'),'拖动连拼')
 assert.equal(run('hint(other)'),'按 I 取色')
 run('window.matchMedia=()=>({matches:true})')
 assert.equal(run('hint(row)'),'点「拼 5 颗」')
 assert.equal(run('hint(near)'),'轻点放大')
 assert.equal(run('hint(other)'),'长按取色')
 run('switchTo(2);paint()')
 assert.equal(run('hint(other)'),'长按取色开拼')
 run('window.matchMedia=()=>({matches:false});chooseTool(1);paint()')
 assert.equal(run('hint(other)'),'拖动自动跟色')
 run('chooseTool(3);paint()')
 assert.equal(run('hint(other)'),'只擦已拼格')
 run('m[near]=1;recalc()')
 assert.equal(run('hint(near)'),'拖动擦除')
 run('chooseTool(2);paint()')
 assert.equal(run('hint(other)'),'按住可预览')
 run('space=true')
 assert.equal(run('hint(other)'),'拖动平移')
})

test('tiny target markers clear on the target, during a stroke, with guides off and at larger zoom',()=>{
 const run=studio(2)
 run(`
  locateZoom=1;locate();cx=w/2;cy=h/2;nearCenter()
  const ticks=[],noop=()=>{},overlay={save:noop,restore:noop,clearRect:noop,
   strokeRect:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke(){ticks.push(this.strokeStyle)}}
  $('overlay').getContext=()=>overlay;paintInspection()
 `)
 assert.ok(run('ticks.length===2&&ticks.at(-1)==="#05665a"'))
 run('hover=focus[0];paintInspection();hover=-1;op={ids:[]};paintInspection();op=null;guide=false;paintInspection()')
 assert.equal(run('ticks.length'),2)
 run('guide=true;scale=8;paintInspection()')
 assert.equal(run('ticks.length'),2)
 run('scale=2;spotlight=true;paintInspection()')
 assert.equal(run('ticks.at(-1)'),'#ffcf43')
})

test('tiny markers stay after finishing an adjacent row and yield only the obstructed side',()=>{
 const run=studio(2)
 run(`
  setMode(3);L=T=0;focus=[50*w+18,50*w+20];scale=2
  const tips=[]
  const markers={save(){},restore(){},beginPath(){tips.length=0},moveTo(){},lineTo(x,y){tips.push([x,y])},stroke(){}}
  function hintsAt(i){tips.length=0;hover=i;drawTargetTicks(markers,null);return tips.length/2}
 `)
 assert.equal(run('hintsAt(focus[0]-w)'),2)
 assert.equal(run('hintsAt(focus[0]-4)'),1)
 assert.ok(run('tips.every(([x])=>x>42)'))
 assert.equal(run('hintsAt(focus[1]+4)'),1)
 assert.ok(run('tips.every(([x])=>x<36)'))
 assert.equal(run('hintsAt(focus[0]+1)'),0)
})

test('small target chevrons avoid the planned or previewed row including their white outline',()=>{
 const run=studio()
 run(`
  setMode(3);L=T=0;hover=-1
  const lines=[],markers={
   beginPath(){lines.length=0},save(){},restore(){},stroke(){},
   moveTo(x,y){lines.push([[x,y]])},lineTo(x,y){lines.at(-1).push([x,y])}
  }
  function clearOf(x,y,length){
   const stop=[w*y+x,w*y+x+length-1]
   drawTargetTicks(markers,stop)
   return lines.length===2&&lines.every(line=>{
    const xs=line.map(p=>p[0]),ys=line.map(p=>p[1])
    return Math.max(...xs)+2<=scale*x||Math.min(...xs)-2>=scale*(x+length)||
      Math.max(...ys)+2<=scale*y||Math.min(...ys)-2>=scale*(y+1)
   })
  }
 `)
 for(const s of [1,2.25,3.2,4,5.5,7.99]){
  run('scale='+s+';focus=[48*w+43,48*w+43]')
  assert.ok(run('clearOf(45,48,1)&&clearOf(40,48,2)&&clearOf(40,49,5)&&clearOf(32,47,24)'))
 }
})

test('normal and blue arrows leave the last nearby beads clear even outside Q',()=>{
 const run=pattern(Array(32).fill('#'.repeat(32)))
 run(`
  L=T=24;X=Y=176;scale=4;spotlight=false;hover=-1
  const here=16*w+16,other=here+1
  focus=[here,here]
  const lines=[],g={save(){},restore(){},beginPath(){},stroke(){},
   moveTo(x,y){lines.push([[x,y]])},lineTo(x,y){lines.at(-1).push([x,y])}}
  function check(peek=false){
   recalc();lines.length=0
   if(peek)drawTargetTicks(g,focus,[other,other])
   else drawTargetTicks(g,[other,other])
   return lines.length
  }
  m.fill(1);m.fill(0,here-6,here+7)
 `)
 assert.ok(run('check()===2&&lines.every(([a,,b])=>a[1]===b[1])'))
 assert.ok(run('check(true)===2&&lines.every(([a,,b])=>a[1]===b[1])&&g.strokeStyle===previewBlue'))
 run('for(let i=1;i<=6;i++)m[here-i*w]=m[here+i*w]=0')
 assert.ok(run('check()===0&&focus[0]===here&&!spotlight'))
 run('m.fill(1,here+2,here+7)')
 assert.ok(run('check()===1&&lines[0][1][0]>L+18*scale'))
 run('m.fill(0)')
 assert.ok(run('check()===2&&check(true)===2'))
})

test('a dense row can point from its clear side or use a small opening without covering a bead',()=>{
 const run=pattern(Array(32).fill('#'.repeat(32)))
 run(`
  L=T=24;X=Y=176;scale=4;spotlight=false;hover=-1
  const here=16*w+16
  focus=[here,here]
  const paths=[],g={save(){},restore(){},beginPath(){paths.length=0},stroke(){},
   moveTo(x,y){paths.push([[x,y]])},lineTo(x,y){paths.at(-1).push([x,y])}}
  function inspect(){
   recalc();drawTargetTicks(g,[here+w,here+w])
   return paths.length===1&&paths[0][1][0]>L+17*scale
  }
  for(let row=0;row<h;row++)m.fill(1,row*w+17,(row+1)*w)
 `)
 assert.ok(run('inspect()&&!fewMatches()&&g.lineWidth===2'))
 // The last hand-placed bead sits on the only clear side. Find a
 // second opening beyond the pointer without covering the left side.
 run('hover=here+3;const tip=L+(hover%w+1)*scale')
 assert.ok(run('inspect()&&paths[0][1][0]-g.lineWidth>tip'))
 run('hover=-1;m.fill(0);scale=3;for(let y=15;y<=17;y++)m.fill(1,y*w+17,y*w+20)')
 assert.ok(run('inspect()&&g.lineWidth===1.5'))
 assert.ok(run('paths[0].every(([x,y])=>x-1.5>=L+17*scale&&x+1.5<=L+20*scale&&y-1.5>=T+15*scale&&y+1.5<=T+18*scale)'))
})

test('a blue arrow never points through the green frame to reach an adjacent row',()=>{
 const run=pattern(Array(32).fill('#'.repeat(32)))
 run(`
  L=T=24;X=Y=176;scale=4;hover=-1
  const here=16*w+16,below=here+w,lines=[]
  focus=[here,here]
  const g={save(){},restore(){},beginPath(){lines.length=0},stroke(){},
   moveTo(x,y){lines.push([[x,y]])},lineTo(x,y){lines.at(-1).push([x,y])}}
  m.fill(1,0,16*w);recalc()
  function peek(){
   drawTargetTicks(g,focus,[below,below])
   return lines.map(a=>a[1])
  }
 `)
 assert.ok(run('peek().length>0&&peek().every(([,y])=>y>=T+17*scale)&&g.strokeStyle===previewBlue'))
 run('spotlight=true')
 assert.ok(run('peek().every(([,y])=>y>=T+17*scale)'))
 run('m.fill(1,18*w);recalc()')
 assert.ok(run('peek().length===1&&peek()[0][1]>T+18*scale'))
})

test('Q arrows avoid all unfinished cells, leave room for the mint edge, and return when a gap opens',()=>{
 const run=pattern(Array(32).fill('#'.repeat(32)))
 run(`
  L=T=24;X=Y=176;scale=4;spotlight=true;hover=-1
  const target=16*w+16,other=16*w+17
  focus=[target,target]
  const lines=[],g={save(){},restore(){},beginPath(){},stroke(){},
   moveTo(x,y){lines.push([[x,y]])},lineTo(x,y){lines.at(-1).push([x,y])}}
  function check(peek=false){
   lines.length=0
   if(peek)drawTargetTicks(g,focus,[other,other])
   else drawTargetTicks(g,[other,other])
   for(const line of lines){
    const xs=line.map(p=>p[0]),ys=line.map(p=>p[1])
    for(let j=0;j<m.length;j++)if(!m[j]){
     const x=L+j%w*scale,y=T+Math.floor(j/w)*scale,r=2+scale*.475
     if(Math.max(...xs)+r>x&&Math.min(...xs)-r<x+scale&&
      Math.max(...ys)+r>y&&Math.min(...ys)-r<y+scale)throw Error('covered '+j)
    }
   }
   return lines.length
  }
 `)
 assert.equal(run('check()'),0)
 run('m.fill(1);m.fill(0,target-5,target+6)')
 assert.equal(run('check()'),2)
 assert.ok(run('lines.every(([a,,b])=>a[1]===b[1])'))
 assert.ok(run('check(true)===2&&g.strokeStyle===previewBlue'))
 run('m.fill(0);for(let y=0;y<h;y++)m.fill(1,y*w+18,(y+1)*w)')
 assert.ok(run('check()===1&&lines[0][1][0]>L+17*scale'))
 run('m.fill(1);m[target]=m[other]=0')
 assert.ok(run('check()===2&&g.strokeStyle==="#ffcf43"'))
})

test('sample locally, finish a partial frame and continue down without moving the camera',()=>{
 const run=pattern(['........','..#####.','..#####.','........','........','...##...','........','........'])
 run('const view=JSON.stringify(camera());sampleColor(13)')
 assert.equal(run('focus.join()'),'10,14')
 run('paintCells(12,13,14)')
 assert.equal(run('focus.join()'),'10,11')
 run('paintCells(10,11)')
 assert.equal(run('focus.join()'),'18,22')
 assert.ok(run('JSON.stringify(camera())===view&&filled[st]===5'))
 run('rewind(historyBack,forward)')
 assert.equal(run('focus.join()'),'10,11')
 run('rewind(forward,historyBack)')
 assert.equal(run('focus.join()'),'18,22')
})

test('a guided stroke respects skipped runs while a new selection starts its own route',()=>{
 const run=pattern(['........','.#.#....','.#......','......#.','......#.','........','...#....','........'])
 run('sampleColor(9);const path=[focus[0]];for(let i=0;i<5;i++){locate();path.push(focus[0])};updateLesson()')
 assert.equal(run('path.join()'),'9,17,11,30,38,51')
 assert.match(run('$("start").textContent'),/回到首处/)
 run('locate();updateLesson()')
 assert.equal(run('focus[0]'),9)
 assert.equal(run('nextTarget().next[0]'),17)
 run('locate();paintCells(17)')
 assert.equal(run('focus[0]'),11)
 assert.equal(run('nextTarget().next[0]'),30)
 run('paintCells(11);paintCells(30);paintCells(38);paintCells(51)')
 assert.ok(run('focus[0]===9&&nextTarget().only&&filled[st]===5'))
 run('const oldTour=tour;chooseColor(1);updateLesson()')
 assert.ok(run('tour!==oldTour&&d[focus[0]]===1&&d[tour.next[0]]===1'))
})

test('finishing a run in pieces keeps deliberate N skips until the other stops are done',()=>{
 const run=pattern(['........','.#......','.####...','........','........','........','......#.','........'])
 run('sampleColor(9);locate();updateLesson();paintCells(17,18);updateLesson()')
 assert.equal(run('focus.join()'),'19,20')
 assert.equal(run('nextTarget().next[0]'),54)
 run('paintCells(19,20);updateLesson()')
 assert.equal(run('focus[0]'),54)
 run('paintCells(54)')
 assert.ok(run('focus[0]===9&&nextTarget().only&&counts[st][sel]===1'))
})

test('a middle dab finishes both ends before the following row, across undo, redo and reload',()=>{
 const run=pattern(['...#....','..#####.','..#####.','........','........','........','........','........'])
 run('sampleColor(3);updateLesson();locate();updateLesson();paintCells(12);updateLesson()')
 assert.ok(run('focus.join()==="13,14"&&nextTarget().next.join()==="10,11"&&tour.first[0]===3'))
 assert.equal(run('tour.reason'),'接完这一段')
 run('const saved=snapshot(),view=JSON.stringify(camera());paintCells(13,14);updateLesson()')
 assert.equal(run('focus.join()'),'10,11')
 run('rewind(historyBack,forward);updateLesson()')
 assert.ok(run('focus.join()==="13,14"&&nextTarget().next.join()==="10,11"&&tour.first[0]===3'))
 run('rewind(forward,historyBack);updateLesson()')
 assert.ok(run('focus.join()==="10,11"&&nextTarget().next.join()==="18,22"&&view===JSON.stringify(camera())'))
 run('load(0,saved);nearCenter();updateLesson()')
 assert.ok(run('focus.join()==="13,14"&&nextTarget().next.join()==="10,11"&&tour.first[0]===3'))
 run('locate();updateLesson();paintCells(10,11);updateLesson()')
 assert.ok(run('focus.join()==="18,22"&&!m[3]&&!m[13]&&!m[14]&&!splitFrame'))
})

test('finishing the eyelash in pieces keeps the original row 53 preview and explains both moves',()=>{
 const run=guidedStudio()
 run(`
  stage(5);nearCenter();sampleColor(51*w+31);updateLesson();paint()
  const describe=()=>[$('notify').textContent,focus?.join(),tour?.reason,tour?.arrow].join('|')
  const before=focus.join(),wanted=tour.next.join(),view=JSON.stringify(camera())
  const middle=51*w+31
  m[middle]=1;completeStroke([middle],'已拼');updateLesson();paint()
 `)
 assert.ok(run('before===[51*w+29,51*w+34].join()&&wanted===[52*w+27,52*w+29].join()'))
 assert.equal(run('describe()'),'已拼 1 颗 · 向左接 2 颗|4925,4926|接完这一段|→')
 run('press("d");updateLesson();paint();const last=snapshot()')
 assert.ok(run('tour.next.join()===wanted&&tour.reason==="接下一行"&&tour.arrow==="↙"'))
 assert.equal(run('$("notify").textContent'),'已拼 2 颗 · 接完这一段 →')
 run('press("n");updateLesson();paint()')
 assert.ok(run('focus.join()===wanted&&filled[st]===3'))
 run('press("N",{shiftKey:true});updateLesson();paint();press("d");updateLesson();paint()')
 assert.equal(run('$("notify").textContent'),'已拼 3 颗 · 接下一行 ↙')
 assert.ok(run('focus.join()===wanted&&filled[st]===6&&JSON.stringify(camera())===view'))
 run('rewind(historyBack,forward);updateLesson();paint()')
 assert.ok(run('tour.next.join()===wanted&&pack()===last.placed'))
 run('load(index,last);nearCenter();updateLesson();paint()')
 assert.ok(run('tour.next.join()===wanted&&tour.arrow==="↙"'))
})

test('changing colour or view retires the previous direction, including a faded one, but keeps save alerts',()=>{
 for(const act of ['cycleColor(1)','zoom(1.2)','inspectCell(52*w+32);paintInspection();cycleColor(1)']){
  const run=guidedStudio()
  run(`
   stage(5);nearCenter();sampleColor(51*w+31);updateLesson();paint()
   const middle=51*w+31
   m[middle]=1;completeStroke([middle],'已拼');updateLesson();paint()
  `)
  assert.match(run('$("notify").textContent'),/向左接/)
  run(act+';paint()')
  assert.equal(run('$("notify").textContent'),'')
  run('blockWebSave(storageUnavailable);'+act+';paint()')
  assert.match(run('$("notify").textContent'),/请先备份/)
 }
})

test('a long split row stays by the last hand position when the original choice is far away',()=>{
 const run=pattern(['................','################','#########....###',...Array(5).fill('................')])
 run('sampleColor(17);updateLesson();const prior=tour.next.join();paintCells(...Array.from({length:15},(_,k)=>16+k));updateLesson()')
 assert.equal(run('prior'),'32,40')
 assert.equal(run('$("notify").textContent'),'已拼 15 颗 · 向右接 1 颗')
 assert.ok(run('tour.next.join()==="45,47"&&tour.reason==="接下一行"'))
 run('paintCells(31);updateLesson()')
 assert.ok(run('focus.join()==="45,47"&&!splitFrame'))
})

test('a hidden route and a stroke outside the frame do not announce a recommended direction',()=>{
 const run=pattern(['........','..#####.','..#####.','........','........','..#####.','........','........'])
 run('sampleColor(11);updateLesson();$("hide").click();paintCells(10);updateLesson()')
 assert.equal(run('$("notify").textContent'),'已拼 1 颗')
 run('$("hide").click();paintCells(42);updateLesson()')
 assert.equal(run('$("notify").textContent'),'已拼 1 颗')
})

test('freehand work and unrelated or malformed saved spans cannot redirect the green frame',()=>{
 const run=pattern(['........','..#####.','..#####.','........','........','..#####.','........','........'])
 run('sampleColor(11);updateLesson();paintCells(12);updateLesson();const saved=snapshot()')
 for(const bad of [[10,18],[0,10000],[42,46],[9,14],['10',14],[-1,14],null]){
  run('saved.workspace.split='+JSON.stringify(bad)+';load(0,saved);nearCenter();updateLesson()')
  assert.ok(run('!splitFrame&&pack()===saved.placed'))
 }
 run('saved.workspace.split=[10,14];load(0,saved);nearCenter();updateLesson();paintCells(42);updateLesson()')
 assert.ok(run('!splitFrame&&focus.join()==="43,46"'))
})

test('undoing a guided stroke after a pan never moves the camera back to a distant frame',()=>{
 const run=pattern(['.###....','........','........','........','........','........','........','...###..'])
 run(`
  sampleColor(2);updateLesson();paintCells(1,2,3)
  X=230;Y=164;z=52/fit;cx=4;cy=7;nearCenter()
  const view=JSON.stringify(camera())
  rewind(historyBack,forward);updateLesson()
 `)
 assert.ok(run('view===JSON.stringify(camera())&&focus[0]>=56&&!m[1]'))
})

test('fill preview counts unplaced cells, shows offscreen coverage and matches the committed stroke',()=>{
 const run=guidedStudio()
 run(`
  press('d');updateLesson();paint()
  press('d');updateLesson();paint()
  chooseTool(2);updateLesson();paint()
  const anchor=focus[0],area=activeRegion()
  function over(i,kind,source='mouse'){
   return {...pointer(7,L+(i%w+.5)*scale,T+(Math.floor(i/w)+.5)*scale,kind),pointerType:source}
  }
 `)
 assert.ok(run('filled[1]===6&&area.ids.length===6023&&area===regionAt(area.ids.at(-1))'))
 assert.match(run('$("lesson").textContent'),/6,023 颗/)
 assert.equal(run('regionCount(area)'),'6,023 颗')
 assert.equal(run('z=2;nearCenter();regionCount(area)'),'6,023 颗（含画外）')
 run(`
  z=1;nearCenter()
  beginStroke(over(anchor,'pointerdown'));moveStroke(over(area.ids[5],'pointermove'))
 `)
 assert.ok(run('op.region===area&&!op.ids.length&&filled[1]===6&&!m[anchor]'))
 run('endStroke(over(area.ids[5],"pointerup"))')
 assert.ok(run('filled[1]===6029&&area.ids.every(i=>m[i])&&historyBack.length===3&&!regionAt(anchor)'))
 run('rewind(historyBack,forward)')
 assert.ok(run('filled[1]===6&&regionAt(anchor)!==area&&regionAt(anchor).ids.length===6023'))
})

test('releasing outside a fill or pressing Escape never marks the original or neighbouring patch',()=>{
 const run=guidedStudio()
 run(`
  chooseTool(2);updateLesson();paint()
  const origin=focus[0],other=d.findIndex(c=>c!==d[origin])
  function hit(i,kind,source){
   return {...pointer(2,L+(i%w+.5)*scale,T+(Math.floor(i/w)+.5)*scale,kind),pointerType:source}
  }
  for(const source of ['mouse','pen','touch']){
   beginStroke(hit(origin,'pointerdown',source))
   moveStroke(hit(other,'pointermove',source))
   if(activeRegion())throw Error('wrong preview while cancelling')
   endStroke(hit(other,'pointerup',source))
  }
  beginStroke(hit(origin,'pointerdown','mouse'));press('Escape')
  endStroke(hit(origin,'pointerup','mouse'))
 `)
 assert.ok(run('!op&&!touches.size&&!m.some(Boolean)&&!historyBack.length'))
 assert.match(run('$("notify").textContent'),/取消填充/)
})

test('fill outlines reproduce holes, borders and diagonal contacts in every 3 × 3 mask',()=>{
 const run=studio()
 assert.ok(run(`
  w=h=3
  function matchesMask(bits){
   const mask=Uint8Array.from({length:w*h},(_,i)=>bits>>i&1)
   const ids=Array.from(mask.keys()).filter(i=>mask[i]),covered=new Uint8Array(w*h)
   for(const path of regionLoops({mask,ids})){
    for(let j=0;j<path.length;j+=2){
     const x=path[j],y=path[j+1],u=path[(j+2)%path.length],v=path[(j+3)%path.length]
     if(x!==u&&y!==v||x<0||x>w||y<0||y>h)return false
     // A ray from a cell centre crosses an odd number of vertical edges inside.
     for(let row=Math.min(y,v);row<Math.max(y,v);row++)
      for(let col=0;col<x;col++)covered[row*w+col]^=1
    }
   }
   return covered.every((n,i)=>n===mask[i])
  }
  Array.from({length:512},(_,i)=>i).every(matchesMask)
 `))
})

test('fill navigation skips whole four-connected regions, without marking diagonals or wrapping a row',()=>{
 const run=pattern(['.......#','##.....#','.##.....','...#....','........','........','........','........'])
 run('chooseTool(2);cx=7.5;cy=.5;locate();updateLesson()')
 assert.equal(run('focus.join()'),'7,7')
 assert.match(run('$("start").textContent'),/下一块/)
 run('const targets=[focus[0]];for(let i=0;i<2;i++){locate();targets.push(focus[0])}')
 assert.equal(run('targets.join()'),'7,27,18')
 assert.ok(run('!m.some(Boolean)&&!historyBack.length&&nextTarget().wrap'))
 run('locate();paintCells(focus[0])')
 assert.ok(run('filled[1]===2&&m[7]&&m[15]&&!m[8]&&counts[1][0]===5'))
 run('rewind(historyBack,forward)')
 assert.ok(run('!m.some(Boolean)&&counts[1][0]===7&&focus[0]===7'))
})

test('reopening a long N tour restores the same row, next direction and Q highlight',()=>{
 const run=guidedStudio()
 run(`
  press('q')
  for(let i=0;i<92;i++){press('n');updateLesson();paint()}
  const before=JSON.stringify([focus,tour.first,tour.next,tour.arrow])
  const saved=JSON.parse(JSON.stringify(snapshot()))
 `)
 assert.equal(run('focus.join()'),[107*96+58,107*96+62].join())
 assert.equal(run('tour.next.join()'),[107*96+66,107*96+95].join())
 assert.ok(run('saved.workspace.route.bits.length<saved.placed.length/8'))
 run('load(1,saved);updateLesson();paint()')
 assert.ok(run('spotlight&&JSON.stringify([focus,tour.first,tour.next,tour.arrow])===before'))
 run('press("n");updateLesson();paint()')
 assert.ok(run('focus[0]===107*w+66&&focus[1]===107*w+95&&!filled[st]'))
})

test('a saved offscreen target stays offscreen until N, and broken routes cannot alter progress',()=>{
 const row='.'.repeat(10)+'#'+'.'.repeat(8)+'#.#'+'.'.repeat(10)
 const run=pattern([row,...Array(7).fill('.'.repeat(32))])
 run(`
  locateZoom=0;z=42/fit;cx=15.5;cy=.5;nearCenter()
  sampleColor(19);paintCells(19);$('spot').onclick()
  const saved=JSON.parse(JSON.stringify(snapshot()))
  load(0,saved);nearCenter()
 `)
 assert.ok(run('!focus&&spotlight&&outsideTarget[0]===21&&filled[st]===1'))
 run('locate()')
 assert.equal(run('focus[0]'),21)
 run(`
  for(const bits of ['!','/w==','A'.repeat(1000)]){
   saved.workspace.route={first:[10,10],start:0,bits}
   saved.workspace.focus=[19,19]
   saved.workspace.outside=[21,21]
   load(0,saved)
   if(pack()!==saved.placed||focus||outsideTarget?.[0]!==21||tour)throw Error('invalid skips')
   saved.workspace.outside=[21,32]
   load(0,saved)
   if(pack()!==saved.placed||focus||outsideTarget||tour)throw Error('invalid workspace')
  }
  delete saved.workspace;load(0,saved)
 `)
 assert.ok(run('filled[st]===1&&m[19]&&pack()===saved.placed&&!spotlight&&z===1'))
})

test('a clipped long run continues at its visible edge with no overlaps, even when starting in the middle',()=>{
 const run=pattern(['.'.repeat(32),'#'.repeat(32),...Array(6).fill('.'.repeat(32))])
 run(`
  locateZoom=0;z=42/fit;cx=16;cy=1.5;nearCenter();sampleColor(48)
  const visited=[],widths=[],first=focus.join()
  for(let k=0;k<12;k++){
   widths.push(focus[1]-focus[0]+1)
   for(let j=focus[0];j<=focus[1];j++)visited.push(j)
   if(nextTarget().wrap)break
   locate()
  }
 `)
 assert.ok(run('visited.length===32&&new Set(visited).size===32&&visited.every(j=>j>=32&&j<64)'))
 assert.ok(run('widths.every(n=>n<=targetWidth(scale))&&Math.abs(z*fit-42)<1e-9'))
 run('locate()')
 assert.equal(run('focus.join()===first'),true)
})

test('a narrower window resumes at the saved row and zoom, with minimal camera movement',()=>{
 const run=pattern(Array(96).fill('#'.repeat(64)))
 run(`
  let width=816
  $('work').getBoundingClientRect=()=>({width,height:520})
  bounds();z=5;cx=30.5;cy=32.5;positionBoard()
  const savedRow=[35*w+20,35*w+22]
  focus=savedRow;updateLesson();paint()
  const before=snapshot()
  width=311;load(0,before);paint()
 `)
 assert.ok(run('focus?.join()===savedRow.join()&&visiblePart(focus)===focus&&z===5'))
 assert.ok(run('cy===32.5&&cx>23&&cx<30.5&&!filled[1]'))
 run('const narrow=camera();bounds();paint()')
 assert.ok(run('JSON.stringify(narrow)===JSON.stringify(camera())'))
 run('placeTarget();paint()')
 assert.ok(run('filled[1]===3&&savedRow.every(i=>m[i])'))
 run('before.workspace.outside=before.workspace.focus;delete before.workspace.focus;load(0,before);paint()')
 assert.ok(run('!focus&&outsideTarget.join()===savedRow.join()&&cx===30.5&&cy===32.5&&z===5'))
})

test('resizing gives the active one-bead cursor priority over the suggested row',()=>{
 const run=pattern(Array(96).fill('#'.repeat(64)))
 run(`
  let width=816
  $('work').getBoundingClientRect=()=>({width,height:520})
  bounds();z=5;cx=30.5;cy=32.5;positionBoard()
  focus=[35*w+39,35*w+41];updateLesson()
  const chosen=35*w+20
  aimAt(chosen);paint()
  width=311;bounds();paint()
 `)
 assert.ok(run('aiming()&&hover===chosen&&shownAim?.i===chosen&&visiblePart([chosen,chosen])'))
 assert.ok(run('cy===32.5&&z===5&&!filled[1]'))
})

test('a narrow resize clips the current row without losing skipped stops or its unseen ends',()=>{
 const run=pattern(['.'.repeat(15)+'#'+'.'.repeat(16),'#'.repeat(32),'#'.repeat(32),...Array(5).fill('.'.repeat(32))])
 run(`
  X=520;Y=320;locateZoom=0;z=12/fit;cx=16;cy=4;nearCenter()
  sampleColor(15);updateLesson();locate();nearCenter();updateLesson()
 `)
 assert.ok(run('focus.join()==="32,63"&&skippedStops.length===1'))
 run('X=192;nearCenter();syncVisibleTarget()')
 assert.ok(run('focus.join()==="40,55"&&tour.first[0]===15&&skippedStops.length===1'))
 assert.ok(run('tour.seen[15]&&tour.seen[40]&&!tour.seen[39]&&!tour.seen[56]'))
 assert.ok(run('Math.floor(nextTarget().next[0]/w)===1'))
 run('previousSpot();nearCenter();updateLesson()')
 assert.ok(run('focus[0]===15&&Math.abs(z*fit-12)<1e-9&&!skippedStops.length&&!filled[1]'))
})

// The skipped bead and the long row both fall outside the magnified view.
function offscreenRow(){
 const rows=Array(32).fill('.'.repeat(32))
 rows[0]=rows[8]='.'.repeat(15)+'#'+'.'.repeat(16)
 rows[27]='#'.repeat(32)
 const run=pattern(rows)
 run(`
  sampleColor(15);updateLesson();locate();updateLesson()
  z=4;cx=15.5;cy=8.5;positionBoard()
  paintCells(8*w+15);updateLesson()
  const saved=JSON.parse(JSON.stringify(snapshot()))
 `)
 assert.ok(run('!focus&&outsideTarget.join()===[27*w,28*w-1].join()&&tour.seen[15]'))
 return run
}

test('on a narrower device, the N tooltip and preview name the same part of a saved offscreen row',()=>{
 const run=offscreenRow()
 run(`
  $('work').getBoundingClientRect=()=>({width:320,height:410})
  locateZoom=0;load(0,saved);positionBoard();updateLesson()
  const start=$('start')
  start.onpointerenter({pointerType:'mouse'})
  const part=previewStop()
 `)
 assert.ok(run('part[0]>27*w&&part[1]<28*w-1'))
 assert.ok(run('start.title.startsWith("第 28 行，第 "+(part[0]%w+1)+" 列 ")'))
 run('locate();updateLesson()')
 assert.ok(run('focus.join()===part.join()&&saved.placed===pack()&&z===4'))
})

test('G temporarily hides search and its markers, preserving the selected row, skips and zoom',()=>{
 const run=guidedStudio()
 run(`
  ui=updateWorkbench;pixel=true
  let overlays=0
  drawMatches=()=>{overlays++}
  press('q');press('n');paint()
  const before=JSON.stringify([pack(),sel,camera(),focus,tour.next,skippedStops])
  const lights=overlays
  press('g');paint();press('d');$('place').click()
 `)
 assert.ok(run('lights>0&&overlays===lights&&!showingMatches()&&!paintedTarget'))
 assert.ok(run('$("place").hidden&&$("previousSpot").hidden&&$("spot").textContent==="找本色"&&!$("lesson").textContent.includes("黄框")'))
 run('press("g");press("d");paint()')
 assert.ok(run('overlays===lights+1&&showingMatches()&&$("spot").textContent==="退出查找"'))
 assert.ok(run('JSON.stringify([pack(),sel,camera(),focus,tour.next,skippedStops])===before'))
 run('press("g");paint();press("q");paint()')
 assert.ok(run('showingMatches()&&!$("previousSpot").hidden&&JSON.stringify([pack(),sel,camera(),focus,tour.next,skippedStops])===before'))
 run('press("q");press("g");press("g");paint()')
 assert.ok(run('guide&&!spotlight&&$("place").title.includes("绿框")'))
})

test('a hidden stroke on an eyelash resumes at the next bead after showing hints, undo or a reload',()=>{
 for(const path of ['direct','undo','redo','reload','find']){
  const run=guidedStudio()
  run(`
   ui=updateWorkbench;pixel=true;selectLayer(5)
   const first=51*w+29
   sampleColor(first+2);paint()
   const mouse=i=>({...pointer(4,L+(i%w+.5)*scale,T+(Math.floor(i/w)+.5)*scale),pointerType:'mouse'})
   beginStroke(mouse(first));moveStroke(mouse(first+2));endStroke(mouse(first+2));paint()
   press('q');press('g');paint()
   beginStroke(mouse(first+3));endStroke(mouse(first+3));paint()
  `)
  assert.ok(run('!guide&&!showingMatches()&&!paintedTarget&&filled[5]===4&&workspace().spotlight'),path)
  if(path==='undo'||path==='redo')run('press("z",{ctrlKey:true});paint()')
  if(path==='redo')run('press("y",{ctrlKey:true});paint()')
  if(path==='reload')run('load(1,JSON.parse(JSON.stringify(snapshot())));paint()')
  assert.ok(run('!guide&&!showingMatches()&&!paintedTarget'),path)
  run(path==='find'?'press("q");paint()':'press("g");paint()')
  const n=path==='undo'?3:4
  assert.ok(run('showingMatches()&&paintedTarget===focus&&focus[0]===first+'+n+'&&focus[1]===first+5&&filled[5]==='+n),path)
  assert.equal(run('$("place").textContent'),'拼 '+(6-n)+' 颗')
  run('press("d");paint()')
  assert.ok(run('filled[5]===6&&m.slice(first,first+6).every(Boolean)'),path)
 }
})

test('hiding before a filling stroke resumes at the same unfilled patch as the visible guide',()=>{
 const shots=[]
 for(const hidden of [true,false]){
  const run=guidedStudio()
  run(`
   ui=updateWorkbench;pixel=true;press('f');paint()
   const ip=focus[0],p={...pointer(3,L+(ip%w+.5)*scale,T+(Math.floor(ip/w)+.5)*scale),pointerType:'mouse'}
  `)
  if(hidden)run('press("g");paint()')
  run('beginStroke(p);endStroke(p);paint()')
  if(hidden)run('press("g");paint()')
  assert.ok(run('guide&&tool===2&&filled[1]>0&&focus&&paintedTarget===focus'))
  shots.push(run('JSON.stringify([pack(),sel,focus,tour.next,activeRegion()?.ids.length])'))
 }
 assert.equal(shots[0],shots[1])
})

test('N and the spotlight keep earlier skips when refitting an offscreen row, with both ends reachable',()=>{
 for(const action of ['locate()','$("outside").click()']){
  const run=offscreenRow()
  run('locateZoom=0;$("spot").click();updateLesson();paint()')
  assert.ok(run('spotlight&&!$("outside").hidden'))
  run(action+';positionBoard();updateLesson()')
  assert.ok(run('tour.seen[15]&&tour.first[0]===15&&tour.current===focus'))
  run(`
   const visited=[]
   for(let k=0;k<32;k++){
    for(let i=focus[0];i<=focus[1];i++)visited.push(i)
    if(nextTarget().wrap)break
    locate();positionBoard();updateLesson()
   }
  `)
  assert.ok(run('visited.length===w&&new Set(visited).size===w&&visited.every(i=>Math.floor(i/w)===27)'))
  assert.ok(run('tour.wrap&&tour.next[0]===15&&pack()===saved.placed'))
 }
})

test('the back tooltip follows the clipped Shift+N preview after zooming',()=>{
 const run=pattern(['#'.repeat(32),'.'.repeat(15)+'#'+'.'.repeat(16),...Array(30).fill('.'.repeat(32))])
 run(`
  sampleColor(15);locate();z=4;positionBoard();updateLesson()
  const back=$('previousSpot')
  back.onpointerenter({pointerType:'mouse'})
  const part=previewStop()
 `)
 assert.ok(run('part[0]>0&&back.title.startsWith("回到第 1 行，第 "+(part[0]+1)+" 列 ")'))
 run('previousSpot();positionBoard();updateLesson()')
 assert.ok(run('focus.join()===part.join()&&!filled[1]&&z===4'))
})

test('the spotlight draws one contrasting cursor at the actual full-board stop',()=>{
 const run=studio()
 run(`
  const boxes=[],noop=()=>{}
  Object.assign(ctx,{clearRect:noop,save:noop,restore:noop,beginPath:noop,rect:noop,stroke:noop,fill:noop,
   strokeRect(...box){if(this.strokeStyle==='#ffcf43')boxes.push([...box,this.lineWidth])}})
  $('overlay').getContext=()=>({clearRect:noop,save:noop,restore:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop})
  function frame(){
   paint()
   const [x,y,width,height,line]=boxes.at(-1)
   const left=L+focus[0]%w*scale,top=T+Math.floor(focus[0]/w)*scale
   const right=L+(focus[1]%w+1)*scale,bottom=top+scale
   // The wider contrast stroke extends one line width in each direction.
   return [left-x,top-y,x+width-right,y+height-bottom].every(p=>p>=-1e-6&&p+line<scale/2)
  }
  locateZoom=1;locate();$('spot').onclick();updateLesson()
 `)
 assert.match(run('$("lesson").textContent'),/黄框/)
 assert.ok(run('frame()&&boxes.length===1'))
 run('const dest=nextTarget().next;locate()')
 assert.ok(run('frame()&&boxes.length===2&&focus===dest&&z===1&&!filled[st]'))
 run('$("spot").onclick();paint()')
 assert.equal(run('boxes.length'),2)
})

test('spotlight rings only isolated, unframed stops and keeps nearby runs at true size',()=>{
 const run=studio()
 run(`
  setMode(3);tool=0;guide=spotlight=true
  const circles=[],rects=[]
  ctx.arc=(x,y,r)=>circles.push([x,y,r])
  ctx.rect=(x,y,width,height)=>rects.push([x,y,width,height])
  L=T=0;scale=3
  const group=[[2,2],[4,4],[16,16],[19+w,19+w],[30,31],[40,40],[55,57]]
  focus=group[5]
  runsIn=()=>group;counts[st][sel]=10
  drawMatches(ctx,0,0,w,h)
 `)
 assert.ok(run('circles.length===1&&circles[0][0]===93&&circles[0][1]===1.5'))
 assert.ok(run('rects.length===group.length&&rects.every(([x,y,r,t],i)=>x===group[i][0]%w*3&&r===(group[i][1]-group[i][0]+1)*3&&t===3)'))
})

test('an offscreen continuation uses the last bead until a deliberate pan changes the origin',()=>{
 const row='.'.repeat(10)+'#' + '.'.repeat(8)+'#.#'+'.'.repeat(10)
 const run=pattern([row,...Array(7).fill('.'.repeat(32))])
 run(`
  locateZoom=0;z=42/fit;cx=15.5;cy=.5;nearCenter()
  sampleColor(19);paintCells(19);$('spot').onclick()
 `)
 assert.ok(run('spotlight&&!focus&&closestTarget()[0]===21'))
 run('locate()')
 assert.equal(run('focus[0]'),21)
 run(`
  const map=$('map'),p={pointerId:8,button:0,clientX:15.5,clientY:.5}
  map.getBoundingClientRect=()=>({left:0,top:0,width:32,height:8})
  map.onpointerdown(p);map.onpointerup(p);locate()
 `)
 assert.ok(run('focus[0]===10&&filled[st]===1&&historyBack.length===1'))
})

test('only one remaining location stays actionable and completion still moves to the next layer',()=>{
 const run=studio()
 run(`
  setMode(3);nearCenter();chooseColor(P.findIndex(c=>c[0]==='D7'))
  chooseTool(2);locate();updateLesson()
 `)
 assert.match(run('$("start").textContent'),/定位此处/)
 run('locate();updateLesson()')
 assert.match(run('$("notify").textContent'),/只剩这一块/)
 run('bulk(true);updateLesson()')
 assert.match(run('$("start").textContent'),/开始第 02 层/)
 run('locate()')
 assert.ok(run('st===2&&tool===2&&focus[0]===0&&focus[1]===0&&!outsideTarget&&!filled[st]'))
})

test('reviewing a finished layer opens at this step even with later layers placed',()=>{
 const run=studio()
 run(`
  stage(3);bulk(true);stage(1);bulk(true)
  const old=JSON.stringify(snapshot()),past=historyBack.length
  $('reviewHere').click()
 `)
 assert.ok(run('$("viewer").open&&reviewLayer()===1&&reviewStops.join()==="1,3"'))
 run('$("viewer").close();$("review").click()')
 assert.ok(run('reviewLayer()===3&&st===1&&historyBack.length===past&&JSON.stringify(snapshot())===old'))
})

test('N starts the next unfinished layer with its opening frame, skipping completed ones and wrapping',()=>{
 const run=studio()
 run(`
  setMode(3);locateZoom=1;stage(2);bulk(true)
  stage(3);bulk(true);stage(2);updateLesson()
 `)
 assert.equal(run('$("startLabel").textContent'),'开始第 04 层')
 assert.match(run('$("start").title'),/侧身的轮廓/)
 run('locate();updateLesson();paint()')
 assert.ok(run('st===4&&mode===3&&tool===0&&guide&&z===1&&focus.join()==="5127,5128"'))
 assert.ok(run('snapshots[key].stage===4&&snapshots[key].workspace.focus===focus&&historyBack.length===2'))
 run('placeTarget()')
 assert.ok(run('filled[4]===2&&historyBack.length===3'))
 run('stage(8);bulk(true);updateLesson()')
 assert.equal(run('$("startDirection").textContent'),'↺')
 run('locate();updateLesson();paint()')
 assert.ok(run('st===1&&focus[0]===15*w+76&&!filled[1]&&z===1'))
})

test('continuation names a partial layer, keeps the chosen zoom and leads to review at the end',()=>{
 const run=studio()
 run(`
  setMode(3);stage(2);nearCenter();chooseTool(0);paint();placeTarget()
  const placed=filled[2]
  stage(1);bulk(true);locateZoom=1.5;updateLesson()
 `)
 assert.equal(run('$("startLabel").textContent'),'继续第 02 层')
 run('locate();updateLesson();paint()')
 assert.ok(run('placed>0&&st===2&&filled[2]===placed&&focus&&!m[focus[0]]&&Math.abs(z-1.5)<.0001'))
 run('for(let s=2;s<=N;s++){stage(s);bulk(true)}updateLesson()')
 assert.equal(run('$("startLabel").textContent'),'欣赏我的作品')
 run('locate()')
 assert.ok(run('$("viewer").open&&filled[st]===steps[st]&&st===N'))
})

test('visible steps leave the picture still, while offscreen targets and a chosen zoom recenter',()=>{
 const row='#.#' + '.'.repeat(26)+'#..'
 const run=pattern([...Array(3).fill('.'.repeat(32)),row,...Array(4).fill('.'.repeat(32))])
 run(`
  locateZoom=0;z=32/fit;cx=4;cy=3.5;nearCenter()
  sampleColor(96);const before=JSON.stringify(camera());locate()
 `)
 assert.ok(run('focus[0]===98&&JSON.stringify(camera())===before'))
 run('locate()')
 assert.ok(run('focus[0]===125&&cx===29.5&&cy===3.5'))
 run('locateZoom=1.5;locate()')
 assert.ok(run('focus[0]===96&&Math.abs(z-1.5)<1e-9&&cx===.5'))
})

test('changing between single and fill keeps the active area, away from the viewport centre',()=>{
 const run=pattern(['.###....','.###....','........','...###..','........','........','........','........'])
 run('sampleColor(2);chooseTool(2);updateLesson()')
 assert.ok(run('focus[0]===2&&focus[1]===2&&nextTarget().next[0]===27'))
 run('chooseTool(0);updateLesson()')
 assert.ok(run('focus.join()==="1,3"&&nextTarget().next.join()==="9,11"&&!filled[1]'))
})

test('Q after fill restores the entire visible single-colour run and D waits for the new frame',()=>{
 const run=guidedStudio()
 run(`
  press('n');updateLesson();paint()
  const row=focus.join(),next=nextTarget().next.join(),view=JSON.stringify(camera())
  press('f');updateLesson();paint()
 `)
 assert.ok(run('tool===2&&focus[0]===focus[1]&&focus[0]===16*w+75'))
 run('press("q");press("d");updateLesson()')
 assert.ok(run('spotlight&&guide&&tool===0&&!filled[1]&&focus.join()===row&&nextTarget().next.join()===next'))
 assert.equal(run('$("place").textContent'),'拼 5 颗')
 run('paint();press("d");updateLesson();paint()')
 assert.ok(run('filled[1]===5&&historyBack.length===1&&focus.join()===next&&JSON.stringify(camera())===view'))
})

test('switching tools and finding the colour preserve a pending offscreen stop without panning',()=>{
 const row='.'.repeat(10)+'#'+'.'.repeat(8)+'#.###'+'.'.repeat(8)
 const run=pattern([row,...Array(7).fill('.'.repeat(32))])
 run(`
  locateZoom=0;z=42/fit;cx=15.5;cy=.5;nearCenter()
  sampleColor(19);paintCells(19);const view=JSON.stringify(camera())
  chooseTool(2)
 `)
 assert.ok(run('!focus&&outsideTarget.join()==="22,22"&&!tour'))
 run('$("spot").onclick()')
 assert.ok(run('spotlight&&!focus&&outsideTarget.join()==="21,23"&&JSON.stringify(camera())===view'))
 run('locate()')
 assert.ok(run('focus.join()==="21,23"&&filled[1]===1'))
})

test('a placed bead separates fill targets, and a single region is never skipped twice',()=>{
 const run=pattern(['........','........','........','.#####..','........','........','........','........'])
 run('sampleColor(27);paintCells(27);sampleColor(25);chooseTool(2);updateLesson()')
 assert.ok(run('focus[0]===25&&nextTarget().next[0]===28&&filled[1]===1'))
 run('locate();const wrapped=nextTarget().next.join();paintCells(focus[0]);updateLesson()')
 assert.ok(run('m[27]&&m[28]&&m[29]&&!m[25]&&!m[26]&&nextTarget().only'))
 run('rewind(historyBack,forward);updateLesson()')
 assert.ok(run('filled[1]===1&&focus[0]===28&&nextTarget().wrap&&nextTarget().next.join()===wrapped&&wrapped==="25,25"'))
})

test('undo and redo of a suggested fill retain skipped regions and the exact N preview',()=>{
 const run=guidedStudio()
 run(`
  press('f');updateLesson();press('n');updateLesson();paint()
  function route(){return JSON.stringify([focus,nextTarget().next,tour.arrow,tour.reason,sel,pack(),camera()])}
  const pre=route(),i=focus[0],x=L+(i%w+.5)*scale,y=T+(Math.floor(i/w)+.5)*scale
  beginStroke(pointer(1,x,y));endStroke(pointer(1,x,y));updateLesson();paint()
  const post=route()
 `)
 assert.ok(run('filled[1]===11&&Math.floor(focus[0]/w)===38&&!skippedStops.length'))
 run('press("z",{ctrlKey:true});updateLesson();paint()')
 assert.ok(run('!filled[1]&&route()===pre'))
 run('press("z",{ctrlKey:true,shiftKey:true});updateLesson();paint()')
 assert.ok(run('filled[1]===11&&route()===post'))
})

test('a free fill follows the tap, even after hovering the opposite end of the same region',()=>{
 const run=pattern(['........','#......#','........','########','........','........','....#...','........'])
 run(`
  sampleColor(52);chooseTool(2);updateLesson()
  const cached=regionAt(24),p=pointer(1,L+6.5*scale,T+3.5*scale)
  beginStroke(p);endStroke(p);updateLesson()
 `)
 assert.ok(run('cached.ids[0]===24&&historyBack[0].anchor===30&&filled[1]===8&&focus[0]===15'))
 run('rewind(historyBack,forward);updateLesson()')
 assert.ok(run('!filled[1]&&focus[0]===30'))
})

test('a stale tab cannot overwrite a newer saved book',()=>{
 const run=studio()
 run('book={active:"first"};saveWeb()')
 assert.equal(run('localStorage.getItem(webKey)'),JSON.stringify({active:'first'}))
 run('localStorage.setItem(webKey,"newer");book.active="stale";saveWeb()')
 assert.equal(run('localStorage.getItem(webKey)'),'newer')
 assert.ok(run('webBlocked&&!$("saveWarning").hidden'))
})

test('view-only updates from another tab do not prevent drawing or move the camera',()=>{
 for(const alreadySaved of [false,true]){
  const run=studio()
  run(`
   loading=false;setMode(3);z=1.5;nearCenter()
   if(${alreadySaved})save()
   const remote=decodeBook(encodeBook())
   remote.works[workID].boards[key].workspace.view.zoom=4
   remote.works[workID].boards[key].stage=5
   localStorage.setItem(webKey,JSON.stringify(remote))
   bulk(false)
  `)
  assert.ok(run('!webBlocked&&!webDirty&&z===1.5&&st===1&&filled[1]===6057'))
  assert.ok(run('decodeBook(localStorage.getItem(webKey)).works[workID].boards[key].placed===pack()'))
 }
})

test('a newer drawing in another size survives the next local write and size change',()=>{
 const run=studio()
 run(`
  loading=false;save()
  const remote=decodeBook(encodeBook()),small=ART.boards[0],id=sizeID(small)
  const bits=new Uint8Array(small.w*small.h);bits[0]=1
  remote.works[workID].boards[id]={project:workID,size:id,stage:1,placed:encode(bits)}
  localStorage.setItem(webKey,JSON.stringify(remote))
  bulk(false)
 `)
 assert.ok(run('!webBlocked&&snapshots[id].placed===encode(bits)&&snapshots[key].placed===pack()'))
 run('load(0)')
 assert.equal(run('filled[1]'),1)
})

test('concurrent marks in one size pause writes, including delayed camera saves',()=>{
 const run=studio()
 run(`
  loading=false;save()
  const remote=decodeBook(encodeBook())
  const bits=decode(pack());bits[0]=1
  remote.works[workID].boards[key].placed=encode(bits)
  const original=JSON.stringify(remote)
  localStorage.setItem(webKey,original)
  save(true)
 `)
 assert.ok(run('webBlocked&&!webDirty&&!$("refreshBook").hidden&&localStorage.getItem(webKey)===original'))
 run('bulk(false)')
 assert.ok(run('webDirty&&localStorage.getItem(webKey)===original&&filled[1]===6057'))
})

test('a storage write failure keeps the current marks available for retry',()=>{
 const run=studio()
 run(`
  loading=false;save()
  const write=localStorage.setItem
  localStorage.setItem=()=>{throw Error('storage full')}
  bulk(false)
 `)
 assert.ok(run('webDirty&&!webBlocked&&!$("retryWrite").hidden&&filled[1]===6057'))
 run('localStorage.setItem=write;$("retryWrite").onclick()')
 assert.ok(run('!webDirty&&$("retryWrite").hidden&&decodeBook(lastWebText).works[workID].boards[key].placed===pack()'))
})

test('one queued write commits the most recent strokes under a shared lock',()=>{
 const run=studio()
 run(`
  loading=false;const queue=[]
  window.navigator={locks:{request(name,fn){queue.push(fn);return Promise.resolve()}}}
  bulk(false);bulk(false)
 `)
 assert.ok(run('webDirty&&webWriting&&queue.length===1&&lastWebText===null'))
 assert.ok(run('$("disk").dataset.state==="busy"&&$("disk").textContent.includes("正在保存")'))
 assert.ok(run('const event={preventDefault(){this.blocked=true}};events.beforeunload(event);event.blocked'))
 run('queue.shift()()')
 assert.ok(run('!webWriting&&!webDirty&&decodeBook(lastWebText).works[workID].boards[key].placed===pack()'))
 assert.ok(run('$("disk").dataset.state==="ok"&&$("disk").textContent.includes("已存浏览器")'))
 assert.ok(run('event.blocked=false;events.beforeunload(event);!event.blocked'))
})

test('a rejected lock cannot replace a conflict warning or hide the recovery action',async()=>{
 const run=studio()
 run(`
  let reject
  navigator.locks={request:()=>new Promise((_,fail)=>{reject=fail})}
  const waiting=saveWeb(true)
  const remote=decodeBook(encodeBook()),bits=decode(pack())
  bits[0]=1
  remote.works[workID].boards[key].placed=encode(bits)
  localStorage.setItem(webKey,JSON.stringify(remote))
  events.storage({key:webKey})
 `)
 await run('reject(Error("cancelled"));waiting')
 assert.ok(run('webBlocked&&webDirty&&!webWriting&&!$("refreshBook").hidden&&$("retryWrite").hidden'))
 assert.ok(run('$("saveWarning").textContent.startsWith(changedElsewhere)&&localStorage.getItem(webKey)===JSON.stringify(remote)'))
})

test('failure to start a web lock is recoverable with the same marks',async()=>{
 const run=studio()
 run('loading=false;navigator.locks={request(){throw Error("not available")}};bulk(false)')
 assert.ok(run('webDirty&&!webWriting&&!$("retryWrite").hidden&&$("disk").dataset.state==="bad"'))
 await run('delete navigator.locks;$("retryWrite").onclick()')
 assert.ok(run('!webDirty&&$("disk").dataset.state==="ok"&&decodeBook(lastWebText).works[workID].boards[key].placed===pack()'))
})

function fileStudio(){
 const run=studio(0,true)
 run(`
  let diskProgress=lastText=encodeBook(),attempts=0,writes=0,aborts=0,permission="granted"
  let fail=false,interrupt=false,queued
  rootDir={requestPermission:async()=>permission}
  navigator.locks={request(_,fn){attempts++;return queued=Promise.resolve().then(fn)}}
  handle={
   getFile:async()=>({size:diskProgress.length,text:async()=>diskProgress}),
   async createWritable({mode}){
    if(mode!=="exclusive")throw Error()
    if(interrupt==="open")diskProgress+=" "
    let text
    return {
     async write(data){if(fail)throw Error("test failure");text=data;if(interrupt==="write")diskProgress+=" "},
     async close(){writes++;diskProgress=text;if(interrupt==="verify")diskProgress+=" "},
     async abort(){aborts++}
    }
   }
  }
  loading=false
 `)
 return run
}

test('offline writes retain queued changes on failure, with a backup and retry in focus mode',async()=>{
 const run=fileStudio()
 run('setMode(3);setExpanded(true);fail=true;bulk(false);bulk(false)')
 assert.ok(run('busy&&$("disk").dataset.state==="busy"&&pending===encodeBook()'))
 await run('queued.catch(()=>{})')
 assert.ok(run('aborts===1&&!busy&&pending&&diskProgress===lastText&&!$("retryWrite").hidden'))
 assert.ok(run('$("disk").click();$("modal").open&&!$("manage").hidden&&!$("saveWarning").hidden'))
 await run('fail=false;$("retryWrite").onclick()')
 assert.ok(run('!busy&&!pending&&!fileBlocked&&writes===1&&diskProgress===encodeBook()&&$("disk").dataset.state==="ok"'))
})

test('an external file change pauses writes through more strokes, undo and denied permission',async()=>{
 const run=fileStudio()
 run('interrupt="open";bulk(false)')
 await run('queued.catch(()=>{})')
 assert.ok(run('fileBlocked&&pending&&writes===0&&aborts===1&&attempts===1'))
 run('interrupt=false;const other=diskProgress;bulk(false);rewind(historyBack,forward)')
 assert.ok(run('attempts===1&&pending===encodeBook()&&diskProgress===other'))
 await run('permission="denied";$("retryWrite").onclick()')
 assert.ok(run('fileBlocked&&attempts===1&&$("saveWarning").textContent.includes(fileChanged)'))
 await run('permission="granted";pending=lastText;$("retryWrite").onclick()')
 assert.ok(run('attempts===2&&fileBlocked&&pending&&diskProgress===other&&writes===0'))
 await run('diskProgress=lastText;save();$("retryWrite").onclick()')
 assert.ok(run('!fileBlocked&&!pending&&writes===1&&diskProgress===encodeBook()'))
})

test('offline writes recheck the file after staging and again after replacement',async()=>{
 for(const phase of ['write','verify']){
  const run=fileStudio()
  run('interrupt="'+phase+'";bulk(false)')
  await run('queued.catch(()=>{})')
  assert.ok(run('fileBlocked&&pending&&$("disk").dataset.state==="bad"'))
  if(phase==='write')assert.ok(run('aborts===1&&writes===0&&diskProgress===lastText+" "'))
  else assert.ok(run('writes===1&&lastError===verificationFailed&&diskProgress===pending+" "'))
 }
})

function webLibrary(active){
 const run=studio()
 run(`
  const saved=ART,other={...ART,id:'other-work'}
  let local,remote
  const publication={works:[saved],published:true},personal={works:[other],published:false}
  publishedArt=()=>new Promise(resolve=>remote=resolve)
  personalArt=()=>new Promise(resolve=>local=resolve)
  if(${JSON.stringify(active)}==='local')selectWork(other)
  bulk(false)
  const count=filled[st],started=workID
  localStorage.setItem(webKey,${JSON.stringify(active)}==='new'?JSON.stringify({format,active:'',works:{}}):encodeBook())
  ART=null;catalog.clear();ready=false;loading=true
  const opening=webStart()
 `)
 return run
}

test('web startup resumes personal work before the network and does not replace late edits',async()=>{
 const run=webLibrary('local')
 await run('local(personal);opening')
 assert.ok(run('ready&&webRemainder&&workID===started&&filled[st]===count&&catalog.size===1'))
 await run('bulk(false);const nextCount=filled[st];remote(publication);webRemainder')
 assert.ok(run('catalog.size===2&&filled[st]===nextCount&&nextCount>count&&workID===started&&!webBlocked'))
})

test('the published default does not wait for a slow optional library, and a blocked library is visible',async()=>{
 for(const active of ['new','public']){
  const run=webLibrary(active)
  await run('remote(publication);opening')
  assert.ok(run('ready&&webRemainder&&workID===started&&catalog.size===1'))
  assert.equal(run('filled[st]'),active==='new'?0:run('count'))
  await run('local({works:[],warning:"本机作品库无法读取"});webRemainder')
  assert.ok(run('!webRemainder&&$("galleryHint").textContent.includes("无法读取")&&!webBlocked'))
 }
})

test('a missing publication preserves prior progress while opening another local board',async()=>{
 const run=webLibrary('public')
 await run('remote({works:[],published:true,warning:"在线作品未加载"});local(personal);opening')
 assert.ok(run('ready&&workID===identity(other)&&book.works[started]&&$("notify").textContent.includes("已保留")'))
 run('bulk(false)')
 assert.ok(run('beadCount(decodeBook(localStorage.getItem(webKey)).works[started].boards[key])===count'))
})

test('a blocked IndexedDB request rejects immediately and a late unlock cannot commit the refused write',async()=>{
 const run=studio()
 const job=run(`
  let closed=0,writes=0
  const req={result:{close(){closed++},transaction(){writes++}}}
  const indexedDB={open(){return req}}
  const wait=userArt(ART);req.onblocked();wait
 `)
 await assert.rejects(job,/被占用/)
 run('req.onsuccess()')
 assert.ok(run('!writes&&closed===1'))
})

function quickStudio(){
 const run=studio()
 run(`
  let calls=0,downloaded,answer
  const original=ART.reference,full={...ART,reference:'data:image/png;base64,BBB='}
  deferredArt.set(ART,{file:'fixture.bead.json',failed:false,pending:null})
  const fetch=()=>{calls++;return new Promise(resolve=>answer=v=>resolve({ok:true,json:async()=>v}))}
  saveJSON=(value,name)=>{downloaded={value,name}}
  dialog(false)
 `)
 return run
}
test('reference and backup share one verified original and never mix incompatible boards',async()=>{
 for(const change of [
  'other.palette[1][2]="001122"',
  'other.boards[0].layers[0]=encode(new Uint8Array(other.boards[0].w*other.boards[0].h))',
  'other.revision++'
 ]){
  const run=quickStudio()
  run(`const other=JSON.parse(JSON.stringify(full));${change}
   const wait=Promise.all([loadOriginal(ART),$("portable").onclick()])
   answer(other)`)
  await run('wait')
  assert.ok(run('calls===1&&!downloaded&&ART.reference===original&&deferredArt.get(ART).mismatch'))
  assert.match(run('$("fileMessage").textContent'),/版本不同/)
  await run('const retry=$("portable").onclick();answer(full);retry')
  assert.ok(run('calls===2&&downloaded.value.art.reference===full.reference&&!deferredArt.has(ART)'))
  await run('$("packArt").onclick()')
  assert.ok(run('calls===2&&downloaded.value===ART&&downloaded.name.endsWith(".bead")'))
 }
})

test('a delayed artwork download cannot act on a reopened save dialog',async()=>{
 const run=quickStudio()
 await run(`
  const job=$("packArt").onclick();$("modal").close();dialog(false)
  $("fileMessage").textContent="下一次打开"
  answer(full);job
 `)
 assert.ok(run('!downloaded&&$("modal").open&&!$("portable").disabled&&$("fileMessage").textContent==="下一次打开"'))
 await run('$("portable").onclick()')
 assert.ok(run('calls===1&&downloaded.value.format===backupFormat&&downloaded.value.art.reference===full.reference'))
})

test('a portable backup round trip restores only the chosen sizes and can be reverted',()=>{
 const run=studio()
 run(`
  loading=false;locate();bulk(false)
  const standard=key,first=pack();load(0);bulk(true)
  const small=key,other=pack(),backup=JSON.stringify(portableData(ART))
  load(1);bulk(true);const later=pack();load(0);stage(2);bulk(true)
  const smallLater=pack()
  const plan=restorePlan(JSON.parse(backup))
 `)
 assert.ok(run('Object.keys(plan.entry.boards).length===2&&pack()===smallLater&&other!==smallLater'))
 run('replaceBoards(plan,[standard])')
 assert.ok(run('key===standard&&pack()===first&&z===2&&snapshots[small].placed===smallLater'))
 assert.ok(run('!webDirty&&!webBlocked&&decodeBook(lastWebText).works[workID].boards[standard].placed===first'))
 run('replaceBoards(restorePlan({format:backupFormat,art:ART,entry:recovery.get(workID)}),[standard])')
 assert.ok(run('pack()===later&&snapshots[small].placed===smallLater'))
})

test('older backups restore the two original sizes without changing the new chart or weakening preview checks',()=>{
 const run=studio()
 run('a=>catalog.set(identity(a),a)')(ranger)
 run(`
  loading=false;pixel=true;ui=updateWorkbench
  const hero=catalog.get('lotr-01-aragorn@1')
  const legacyCharts=hero.boards.slice(0,2).map(({w,h,name,retouchedFrom,earlierLayers})=>({w,h,name,layers:[earlierLayers?.[0]??retouchedFrom]}))
  const old={...hero,defaultSize:0,boards:legacyCharts,palette:hero.palette.slice(0,13),lessons:[['游侠','从披风起笔','D']]}
  openGuided(old,old.boards[1]);paint();placeTarget();paint()
  const earlier=pack(),backup=JSON.stringify(portableData(old))
  placeTarget();paint()
  openGuided(hero,hero.boards[2]);paint();placeTarget();paint()
  const detail=snapshot(),plan=restorePlan(JSON.parse(backup))
 `)
 assert.ok(run('plan.art===hero&&!compatibleBoards(hero,old)&&!compatibleBoards(old,hero,true)'))
 for(const change of [
  'value.art.palette[2][2]="00aa00"',
  'value.art.palette[0][0]="ZZ"',
  'value.art.boards[0].layers[0]=encode(new Uint8Array(48*60))',
  'value.entry.boards[detail.size]=detail'
 ])assert.throws(()=>run(`{const value=JSON.parse(backup);${change};restorePlan(value)}`))
 run('replaceBoards(plan,["16x16"])')
 assert.ok(run('ART===hero&&key==="16x16"&&pack()===earlier&&snapshots[detail.size].placed===detail.placed'))
})

test('successive retouches accept each known illustration only for restore, never a claimed history from the backup',()=>{
 const run=studio()
 run('a=>catalog.set(identity(a),a)')(ranger)
 run(`
  const hero=catalog.get('lotr-01-aragorn@1'),board=hero.boards[0]
  const incoming=JSON.parse(JSON.stringify(hero)),copy=incoming.boards[0]
  delete copy.earlierLayers
  delete copy.retouchedFrom
 `)
 for(const prior of ['board.retouchedFrom','board.earlierLayers[0]']){
  run('copy.layers[0]='+prior)
  assert.ok(run('compatibleBoards(hero,incoming,true)&&!compatibleBoards(hero,incoming)'))
  run(`{
   const grid=decode(copy.layers[0])
   grid[0]=(grid[0]+1)%hero.palette.length
   copy.layers[0]=encode(grid)
   copy.earlierLayers=[board.layers[0],copy.layers[0]]
  }`)
  assert.ok(run('!compatibleBoards(hero,incoming,true)'))
 }
})

test('malformed backups, different patterns and stale previews cannot replace current marks',()=>{
 const run=studio()
 run('bulk(false);const initial=pack(),copy=()=>JSON.parse(JSON.stringify(portableData(ART)))')
 for(const change of [
  'value.entry.boards[key].placed="AA=="',
  'value.entry.boards[key].stage=99',
  'value.art.palette[0][2]="000001"',
  'value.entry.current="missing"',
  'value.art.boards[0].layers[0]=value.art.boards[1].layers[0]'
 ]){
  assert.throws(()=>run(`{const value=copy();${change};restorePlan(value)}`))
  assert.ok(run('pack()===initial&&!recovery.size'))
 }
 run('const plan=restorePlan(copy());bulk(true);const latest=pack()')
 assert.throws(()=>run('replaceBoards(plan,[key])'),/进度有变化/)
 assert.ok(run('pack()===latest&&!recovery.size'))
})

test('single-size progress and single-layer custom art remain portable',()=>{
 const run=studio()
 run(`
  loading=false;bulk(false)
  const original=workID,old=pack(),one=restorePlan(snapshot())
  const pic={...ART,id:'example-photo',title:'测试',defaultSize:0,lessons:[['单层','测试']],
   boards:[{w:8,h:8,layers:[encode(new Uint8Array(64))]}]}
  const imported={project:identity(pic),size:'8x8',stage:1,placed:encode(new Uint8Array(64).fill(1))}
  const plan=restorePlan({format:backupFormat,art:pic,entry:{current:'8x8',boards:{'8x8':imported}}})
  catalog.set(plan.id,pic);replaceBoards(plan,['8x8'])
 `)
 assert.ok(run('filled[1]===64&&beadCount(snapshot())===64&&workID===identity(pic)'))
 assert.ok(run('book.works[original].boards[one.entry.current].placed===old&&one.id===original'))
})

function restoreForm(offline=false){
 const run=studio(1,offline)
 run(`
  loading=false
  const form=$('importSizes')
  form.querySelectorAll=selector=>form.children.map(label=>label.children[0].children[0])
   .filter(box=>selector==='input'||box.checked)
  function selectSize(size,checked=true){
   const box=form.querySelectorAll('input').find(b=>b.value===size)
   box.checked=checked;box.onchange()
  }
 `)
 return run
}

test('an older backup cannot silently turn a mistake into a match at the same occupied position',async()=>{
 const run=restoreForm()
 run(`
  locate()
  const i=d.findIndex(c=>c!==sel),chosen=sel
  const stroke={ids:[]}
  putBead(stroke,i,sel);completeStroke(stroke.ids,'已拼',i,stroke.prior)
  const legacy=snapshot();delete legacy.offColor
  previewRestore(legacy)
 `)
 assert.ok(run('!selectedSizes().length&&$("confirmImport").disabled&&$("importTip").textContent.includes("颜色")'))
 run('selectSize(key)')
 assert.ok(run('$("confirmImport").textContent==="用备份替换"&&$("importTip").textContent.includes("改动 1 颗")'))
 await run('$("confirmImport").onclick()')
 assert.ok(run('!wrong.size&&m[i]&&filled[1]===1&&decode(pack())[i]===1'))
 run('$("recover").click();selectSize(key)')
 await run('$("confirmImport").onclick()')
 assert.ok(run('wrong.get(i)===chosen&&!m[i]&&filled[1]===0&&placedCount()===1'))
})

test('a single-layer retouch accepts only the recorded earlier grid and keeps every marked position',async()=>{
 const run=restoreForm()
 run('a=>catalog.set(identity(a),a)')(ranger)
 run(`
  const hero=catalog.get('lotr-01-aragorn@1'),fine=hero.boards[hero.defaultSize]
  const priorHero=JSON.parse(JSON.stringify(hero)),old=priorHero.boards[priorHero.defaultSize]
  old.layers[0]=old.retouchedFrom;delete old.retouchedFrom
  const was=decode(old.layers[0]),now=decode(fine.layers[0])
  const changed=was.findIndex((v,i)=>v!==now[i])
  const placed=was.map((v,i)=>Number(v!==now[i]||i===0))
  const size=sizeID(fine),entry={current:size,boards:{
   [size]:{project:identity(hero),size,stage:1,placed:encode(placed)}
  }}
  const backup={format:backupFormat,art:priorHero,entry}
  previewRestore(backup)
 `)
 assert.ok(run('changed>0&&was.length===now.length&&selectedSizes().join()===size'))
 assert.match(run('form.children[0].children[3].textContent'),/保留已拼位置，使用新版颜色/)
 assert.ok(run('!compatibleBoards(hero,priorHero)&&!compatibleBoards(priorHero,hero,true)'))
 for(const change of [
  'const grid=decode(b.layers[0]);grid[changed]=now[changed];b.layers[0]=encode(grid)',
  'b.retouchedFrom=fine.layers[0];b.layers[0]=encode(new Uint8Array(was.length))',
  'value.art.palette[was[changed]][2]="000001"'
 ])assert.throws(()=>run(`{const value=JSON.parse(JSON.stringify(backup)),b=value.art.boards[2];${change};restorePlan(value)}`),/图纸不同/)
 await run('$("confirmImport").onclick()')
 assert.ok(run('ART===hero&&key===size&&pack()===entry.boards[size].placed&&d[changed]===now[changed]&&m[changed]'))
 assert.ok(run('portableData(ART).art.boards[2].layers[0]===fine.layers[0]'))
})

test('ranger, landscape and whale retouches restore only the recorded chart, including placed and off-colour beads',()=>{
 const run=restoreForm()
 const check=run(`(art,prior,i,cell,c)=>{
  const project=identity(art),size=sizeID(prior.boards[i]),bits=new Uint8Array(prior.boards[i].w*prior.boards[i].h)
  bits[cell]=bits[cell+1]=1
  const saved={project,size,stage:1,placed:encode(bits),offColor:[[cell,c]]}
  const backup={format:backupFormat,art:prior,entry:{current:size,boards:{[size]:saved}}}
  catalog.set(project,art)
  const plan=restorePlan(backup)
  if(plan.art!==art||compatibleBoards(art,prior))return false
  selectWork(art,size)
  load(i,plan.entry.boards[size])
  return wrong.get(cell)===c&&m[cell+1]&&pack()===saved.placed&&valid(snapshot())
 }`)
 const works=['01','02','04','06','08','10','12','14','16','18','20','22','24']
 const files=works.map(n=>middleEarth.find(f=>f.includes('指环王-'+n+'-')))
 for(const file of [...files,abyssalFile]){
  const art=chartOnly(file),prior=structuredClone(art)
  const changed=[]
  for(const [i,b] of prior.boards.entries()){
   if(!b.retouchedFrom)continue
   const old=Buffer.from(b.retouchedFrom,'base64'),now=Buffer.from(b.layers[0],'base64')
   assert.equal(old.length,now.length)
   const cell=old.findIndex((v,j)=>v!==now[j])
   assert.ok(cell>=0&&cell+1<old.length)
   const c=art.palette.findIndex((_,j)=>j!==old[cell]&&j!==now[cell])
   changed.push([i,cell,c])
   b.layers[0]=b.retouchedFrom
   delete b.retouchedFrom
  }
  assert.ok(changed.length,art.title)
  for(const args of changed)assert.ok(check(art,prior,...args),art.title+' '+args[0])
  const b=prior.boards[changed[0][0]],fake=Buffer.from(b.layers[0],'base64')
  fake[0]=(fake[0]+1)%art.palette.length
  b.layers[0]=fake.toString('base64')
  assert.throws(()=>check(art,prior,...changed[0]),/图纸不同/)
 }
})

test('portrait retouches restore the older charts together with each unchanged pocket study',()=>{
 const run=restoreForm()
 const restore=run(`(art,prior)=>{
  const project=identity(art),boards={}
  catalog.set(project,art)
  for(const [i,b] of prior.boards.entries()){
   const size=sizeID(b),now=decode(art.boards[i].layers[0])
   const placed=decode(b.layers[0]).map((v,j)=>Number(v!==now[j]||j===0))
   boards[size]={project,size,stage:1,placed:encode(placed)}
  }
  const entry={current:sizeID(prior.boards[prior.defaultSize]),boards}
  const plan=restorePlan({format:backupFormat,art:prior,entry})
  return plan.art===art&&Object.keys(boards).every(k=>plan.entry.boards[k].placed===boards[k].placed)
 }`)
 for(const number of ['03','05','07','09','11','13','15','17','19','21','23']){
  const art=chartOnly(middleEarth.find(f=>f.includes('指环王-'+number+'-')))
  const prior=structuredClone(art)
  for(const b of prior.boards){
   if(b.w===16){
    assert.equal(b.retouchedFrom,undefined,art.title)
    continue
   }
   const old=Buffer.from(b.retouchedFrom,'base64'),now=Buffer.from(b.layers[0],'base64')
   assert.equal(old.length,b.w*b.h)
   assert.notDeepEqual(old,now)
   assert.deepEqual(new Set(old),new Set(now))
   b.layers[0]=b.retouchedFrom
   delete b.retouchedFrom
  }
  assert.ok(restore(art,prior),art.title)
 }
})

test('restoring a fine board leaves 6,057 local beads on the empty default size untouched',async()=>{
 const run=restoreForm()
 run(`
  const blank=snapshot(),standard=key
  load(2);locate();paint();placeTarget()
  const fine=key,placed=pack(),backup=JSON.stringify(portableData(ART))
  load(1,blank);delete snapshots[fine];bulk(false)
  const original=pack()
  previewRestore(JSON.parse(backup))
 `)
 assert.ok(run('filled[1]===6057&&beadCount(reviewing.entry.boards[standard])===0&&!reviewing.before[fine]'))
 assert.ok(run('selectedSizes().join()===fine&&$("mergeImport").hidden&&!$("confirmImport").disabled'))
 assert.match(run('form.children[0].children[3].textContent'),/本地独有 6,057 颗/)
 await run('$("confirmImport").onclick()')
 assert.ok(run('key===fine&&pack()===placed&&filled[1]>0&&snapshots[standard].placed===original'))
 assert.ok(run('decodeBook(lastWebText).works[workID].boards[standard].placed===original'))
})

test('a tie across layers requires a choice and can be combined without moving the local view',async()=>{
 const run=restoreForm()
 run(`
  const i=layers[2].findIndex(v=>v!==255),other=(i+1)%d.length
  const a=decode(pack()),b=a.slice()
  a[i]=1;b[i]=2;a[other]=b[other]=1
  const first={...snapshot(),placed:encode(a),stage:2}
  const second={...snapshot(),placed:encode(b),stage:1}
  load(1,first);zoom(2);commitView()
  const view=JSON.stringify(camera())
  previewRestore(second)
 `)
 assert.ok(run('!selectedSizes().length&&$("confirmImport").disabled&&$("mergeImport").hidden'))
 assert.match(run('form.children[0].children[3].textContent'),/本地独有 1 颗 · 备份独有 1 颗/)
 run('selectSize(key)')
 assert.ok(run('!$("mergeImport").hidden&&!$("confirmImport").disabled'))
 assert.match(run('$("importTip").textContent'),/移除.*1 颗.*补入.*1 颗/)
 await run('$("mergeImport").onclick()')
 assert.ok(run('decode(pack())[i]===3&&beadCount(snapshot())===3&&st===2&&JSON.stringify(camera())===view'))
 assert.ok(run('recovery.get(workID).boards[key].placed===first.placed&&decode(second.placed)[i]===2'))
 run('dialog(false);$("recover").click();selectSize(key)')
 await run('$("confirmImport").onclick()')
 assert.ok(run('pack()===first.placed&&st===2&&JSON.stringify(camera())===view'))
})

test('merging into a green frame keeps both pending ends ahead of another row',async()=>{
 const run=restoreForm()
 run(`
  locateZoom=1;locate();paint()
  for(let j=0;j<4;j++){locate();updateLesson();paint()}
  const [a,b]=focus,old=focus.join()
  const bits=decode(pack()),mine=bits.slice()
  mine[0]=1;bits[a+1]=1
  load(index,{...snapshot(),placed:encode(mine)})
  spotlight=true;save()
  const original=pack(),view=JSON.stringify(camera())
  previewRestore({...snapshot(),placed:encode(bits)});selectSize(key)
 `)
 assert.ok(run('b-a===3&&!$("mergeImport").hidden'))
 await run('$("mergeImport").onclick()')
 run('updateLesson();paint()')
 assert.ok(run('spotlight&&focus&&validTarget(focus)&&filled[st]===2&&JSON.stringify(camera())===view'))
 assert.ok(run('splitFrame.join()===old&&tour.reason==="接完这一段"'))
 run('const first=focus.join(),other=tour.next.join(),joined=pack();placeTarget();updateLesson();paint()')
 assert.ok(run('focus.join()===other&&focus.join()!==first'))
 run('placeTarget();updateLesson();paint()')
 assert.ok(run('filled[st]===5&&m.subarray(a,b+1).every(Boolean)'))
 run('rewind(historyBack,forward);rewind(historyBack,forward)')
 assert.ok(run('pack()===joined&&focus.join()===first&&JSON.stringify(camera())===view'))
 run('dialog(false);$("recover").click();selectSize(key)')
 await run('$("confirmImport").onclick()')
 assert.ok(run('pack()===original&&focus.join()===old&&spotlight'))
})

test('merging a completed suggestion follows its preview and honours earlier N skips',()=>{
 const run=pattern(['........','.#......','.####...','........','........','........','......#.','........'])
 run(`
  sampleColor(9);locate();updateLesson();paint()
  const here=snapshot(),last=focus.join(),next=tour.next.join()
  const mine=decode(here.placed),incoming=mine.slice()
  mine[0]=1;incoming.fill(1,17,21)
  const joined=combineProgress({...here,placed:encode(mine)},{...here,placed:encode(incoming)})
  load(0,joined);updateLesson();paint()
 `)
 assert.ok(run('last==="17,20"&&next==="54,54"&&focus?.join()===next'))
 assert.ok(run('tour.wrap&&tour.next.join()==="9,9"&&pack()===joined.placed'))
 run('const saved=snapshot();load(0,saved);updateLesson();paint()')
 assert.ok(run('focus.join()===next&&tour.wrap&&tour.next.join()==="9,9"'))
 run('placeTarget();paint()')
 assert.ok(run('focus[0]===9&&!m[9]&&filled[st]===6'))
})

test('a merge can repair a hidden search without revealing it before G',()=>{
 const run=pattern(['........','.#......','.####...','........','........','........','......#.','........'])
 run(`
  sampleColor(9);locate();updateLesson();paint()
  const expected=tour.next.join()
  $('spot').click();$('hide').click()
  const saved=snapshot(),mine=decode(pack()),other=mine.slice()
  mine[0]=1;other.fill(1,17,21)
  const both=combineProgress({...saved,placed:encode(mine)},{...saved,placed:encode(other)})
  load(0,both);updateLesson();paint()
 `)
 assert.ok(run('!guide&&!showingMatches()&&!paintedTarget&&filled[1]===5'))
 run('$("hide").click();updateLesson();paint()')
 assert.ok(run('showingMatches()&&focus.join()===expected&&tour.wrap&&tour.next.join()==="9,9"&&pack()===both.placed'))
})

test('finishing the first skip on another device does not bring later skips forward',()=>{
 const run=pattern(['.###....','.#......','.####...','........','........','........','......#.','........'])
 run(`
  sampleColor(1);locate();locate();updateLesson();paint()
  const local=snapshot(),mine=decode(pack()),other=mine.slice()
  mine[0]=1
  function unite(){
   load(0,combineProgress({...local,placed:encode(mine)},{...local,placed:encode(other)}))
   updateLesson();paint()
  }
  other.fill(1,1,4);unite()
 `)
 assert.ok(run('focus.join()==="17,20"&&tour.next.join()==="54,54"&&tour.first.join()==="9,9"'))
 run('other.fill(1,17,21);unite()')
 assert.ok(run('focus.join()==="54,54"&&tour.wrap&&tour.next.join()==="9,9"'))
 run('other[2]=other[3]=0;unite()')
 assert.ok(run('focus.join()==="54,54"&&tour.wrap&&tour.next.join()==="2,3"'))
 run('const saved=snapshot();load(0,saved);updateLesson();paint();locate()')
 assert.ok(run('focus.join()==="2,3"&&!m[2]&&!m[3]&&filled[st]===6'))
})

test('a merge that splits the current fill patch keeps its remaining pieces on this pass',()=>{
 const run=pattern(['.#......','........','.####...','........','........','........','......#.','........'])
 run(`
  sampleColor(1);chooseTool(2);locate();updateLesson();paint()
  const local=snapshot(),mine=decode(pack()),other=mine.slice()
  mine[0]=1;other[17]=other[19]=1
  const joined=combineProgress({...local,placed:encode(mine)},{...local,placed:encode(other)})
  load(0,joined);updateLesson();paint()
 `)
 assert.ok(run('local.workspace.focus.join()==="17,17"&&local.workspace.route.first[0]===1'))
 assert.ok(run('focus?.join()==="18,18"&&tour.next.join()==="20,20"&&pack()===joined.placed'))
 run('paintCells(18);updateLesson();paint()')
 assert.ok(run('focus[0]===20&&tour.next[0]===54&&!m[1]&&filled[1]===4'))
})

test('a completed offscreen suggestion stays near its old row without pulling the camera',()=>{
 const run=pattern(Array(2).fill('........#.............#....#....').concat(Array(6).fill('.'.repeat(32))))
 run(`
  locateZoom=0;z=42/fit;cx=11;cy=.5;nearCenter();positionBoard()
  const view=JSON.stringify(camera()),before=snapshot(),left=decode(pack()),right=left.slice()
  before.workspace.focus=null;before.workspace.outside=[22,22]
  left[0]=1;right[22]=1
  load(0,combineProgress({...before,placed:encode(left)},{...before,placed:encode(right)}))
  updateLesson();paint()
 `)
 assert.ok(run('!focus&&outsideTarget?.join()==="54,54"&&JSON.stringify(camera())===view'))
 run('placeTarget();locate();paint()')
 assert.ok(run('focus[0]===54&&filled[st]===2&&Math.abs(z*fit-42)<1e-7'))
})

test('a merge can finish a colour or layer, but never turns on a hidden guide',()=>{
 const run=pattern(['........','.#......','........','........','........','........','........','........'])
 run(`
  sampleColor(9);updateLesson()
  const before=snapshot(),mine=decode(pack()),theirs=mine.slice()
  mine[0]=1;theirs[9]=1
  function restore(visible){
   const state={...before,workspace:{...before.workspace,guide:visible}}
   load(0,combineProgress({...state,placed:encode(mine)},{...state,placed:encode(theirs)}))
   updateLesson();paint()
  }
  restore(false)
 `)
 assert.ok(run('!focus&&!outsideTarget&&!guide&&filled[1]===2'))
 run('$("hide").click();updateLesson();paint()')
 assert.ok(run('guide&&sel===1&&!!validTarget(focus)&&filled[1]===2'))
 run('restore(true)')
 assert.ok(run('sel===1&&!!focus&&!!validTarget(focus)&&filled[1]===2'))
 run('theirs.fill(1,1);restore(true)')
 assert.ok(run('!focus&&!outsideTarget&&filled[1]===steps[1]'))
})

test('a larger backup can still remove a local bead, a strict superset is safe',()=>{
 const run=restoreForm()
 run(`
  const here=decode(pack()),incoming=here.slice()
  here[3]=1;incoming[4]=incoming[5]=1
  load(1,{...snapshot(),placed:encode(here)})
  const upload=()=>previewRestore({...snapshot(),placed:encode(incoming)})
  upload()
 `)
 assert.ok(run('!selectedSizes().length&&$("confirmImport").disabled'))
 run('selectSize(key)')
 assert.ok(run('!$("mergeImport").hidden'))
 assert.match(run('$("importTip").textContent'),/移除.*1 颗.*补入.*2 颗/)
 run('$("cancelImport").click();incoming[3]=1;upload()')
 assert.ok(run('selectedSizes().join()===key&&$("mergeImport").hidden&&!$("confirmImport").disabled'))
 assert.equal(run('$("confirmImport").textContent'),'恢复所选进度')
 assert.ok(run('pack()===encode(here)&&!recovery.size'))
})

test('a pending merge aborts if the reviewed board changes, but keeps newer unchecked sizes',async()=>{
 const run=restoreForm()
 run(`
  const incoming=snapshot(),standard=key
  bulk(false)
  load(2);bulk(false)
  const fine=key
  const packed=JSON.stringify(portableData(ART))
  load(1);bulk(true)
  const value=JSON.parse(packed)
  value.entry.boards[standard]=incoming
  previewRestore(value)
  const empty=decode(pack()).fill(0)
  const revised={...snapshot(),placed:encode(empty)}
  snapshots[standard]=revised
 `)
 assert.ok(run('selectedSizes().join()===fine'))
 await run('$("confirmImport").onclick()')
 assert.ok(run('snapshots[standard].placed===revised.placed&&key===fine'))
 run(`
  const bits=decode(pack())
  const a=bits.indexOf(1),b=bits.indexOf(0)
  bits[a]=0;bits[b]=1
  previewRestore({...snapshot(),placed:encode(bits)})
  selectSize(key)
  bulk(true)
  const change=pack()
 `)
 assert.ok(run('!$("mergeImport").hidden'))
 await run('$("mergeImport").onclick()')
 assert.ok(run('pack()===change&&$("importReview").open&&!restoring'))
 assert.match(run('$("importError").textContent'),/进度有变化/)
})

test('a storage conflict stops both replacement and merging without blocking backup',async()=>{
 for(const offline of [false,true]){
  const run=restoreForm(offline)
  run(`
   bulk(false)
   const bits=decode(pack()),initial=pack()
   bits[bits.indexOf(1)]=0
   bits[bits.lastIndexOf(0)]=1
   dialog(false);previewRestore({...snapshot(),placed:encode(bits)})
   selectSize(key)
   if(online)webBlocked=true
   else fileBlocked=true
  `)
  assert.ok(run('!$("mergeImport").hidden'))
  for(const button of ['mergeImport','confirmImport']){
   await run('$("'+button+'").onclick()')
   assert.ok(run('pack()===initial&&!recovery.size&&$("importReview").open&&!restoring'))
   assert.match(run('$("importError").textContent'),/暂停保存.*先备份/)
  }
  run('$("backImport").click();$("reset").click()')
  assert.match(run('$("fileMessage").textContent'),/暂停保存.*先备份/)
  assert.ok(run('pack()===initial&&portableData(ART).entry.boards[key].placed===initial'))
 }
})

test('combining progress handles upper layers and preserves the input masks',()=>{
 const run=studio()
 run(`
  const left=Uint8Array.from({length:65536},(_,i)=>i>>>8)
  const right=Uint8Array.from(left,(_,i)=>i&255)
  const mine={placed:encode(left)},theirs={placed:encode(right)}
  const combined=combineProgress(mine,theirs),delta=compareProgress(mine,theirs)
 `)
 assert.ok(run('decode(combined.placed).every((v,i)=>v===(left[i]|right[i]))'))
 assert.ok(run('mine.placed===encode(left)&&theirs.placed===encode(right)'))
 assert.ok(run('delta.local===262144&&delta.saved===262144&&delta.lost===131072&&delta.added===131072'))
})

test('the restore form previews, cancels, restores and rolls back the selected dimensions',async()=>{
 const run=restoreForm()
 run(`
  bulk(false)
  const original=pack(),json=JSON.stringify(portableData(ART))
  bulk(true)
  const full=pack()
  dialog(false)
  const chooseFile=()=>$('input').onchange({target:{files:[{size:json.length,text:async()=>json}]}})
 `)
 await run('chooseFile()')
 assert.ok(run('reviewing&&$("importReview").open&&pack()===full&&!selectedSizes().length'))
 assert.ok(run('form.children[0].children[1].textContent==="13,824"&&form.children[0].children[2].textContent==="6,057"'))
 assert.ok(run('$("confirmImport").disabled'))
 run('selectSize(key)')
 assert.ok(run('!$("confirmImport").disabled&&$("mergeImport").hidden'))
 assert.match(run('$("importTip").textContent'),/移除.*7,767 颗/)
 run('selectSize(key,false)')
 assert.ok(run('$("confirmImport").disabled'))
 run('$("backImport").onclick()')
 assert.ok(run('!reviewing&&pack()===full&&!recovery.size'))
 await run('chooseFile()')
 run('selectSize(key)')
 await run('$("confirmImport").onclick()')
 assert.ok(run('pack()===original&&!reviewing&&recovery.size===1'))
 run('dialog(false);$("recover").onclick()')
 await run('$("confirmImport").onclick()')
 assert.ok(run('pack()===full&&!webBlocked&&!webDirty'))
 run('const confirm=()=>true;dialog(false);$("reset").onclick()')
 assert.ok(run('filled[1]===0&&recovery.get(workID).boards[key].placed===full'))
 run('dialog(false);$("recover").onclick()')
 await run('$("confirmImport").onclick()')
 assert.ok(run('pack()===full&&filled[1]===13824'))
})

function assertGalleryPreview(work,board,file){
 const cells=Buffer.from(board.layers[0],'base64')
 const art=fs.readFileSync(path.join(__dirname,'../artwork/',file))
 assert.equal(art.toString('ascii',1,4),'PNG')
 const side=art.readUInt32BE(16),height=art.readUInt32BE(20),depth=art[24],colorType=art[25],interlace=art[28]
 assert.deepEqual([depth,colorType,interlace],[8,6,0])
 assert.equal(side/board.w,height/board.h)
 assert.ok(side%board.w===0)
 const idats=[]
 for(let at=8;at<art.length;){const length=art.readUInt32BE(at),type=art.toString('ascii',at+4,at+8);if(type==='IDAT')idats.push(art.subarray(at+8,at+8+length));at+=length+12}
 const packed=require('node:zlib').inflateSync(Buffer.concat(idats)),stride=side*4,pixels=Buffer.alloc(stride*height)
 for(let y=0;y<height;y++){
  const filter=packed[y*(stride+1)],line=packed.subarray(y*(stride+1)+1,(y+1)*(stride+1)),row=y*stride
  for(let x=0;x<stride;x++){
   const a=x>=4?pixels[row+x-4]:0,b=y?pixels[row-stride+x]:0,c=y&&x>=4?pixels[row-stride+x-4]:0
   let predict=0
   if(filter===1)predict=a
   else if(filter===2)predict=b
   else if(filter===3)predict=(a+b)>>1
   else if(filter===4){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);predict=pa<=pb&&pa<=pc?a:pb<=pc?b:c}
   else assert.equal(filter,0)
   pixels[row+x]=(line[x]+predict)&255
  }
 }
 const cell=side/board.w,rgb=work.palette.map(([, ,hex])=>[parseInt(hex.slice(0,2),16),parseInt(hex.slice(2,4),16),parseInt(hex.slice(4,6),16)])
 for(let at=0;at<cells.length;at++){
  const x=(at%board.w)*cell+Math.floor(cell/2),y=Math.floor(at/board.w)*cell+Math.floor(cell/2),pixel=(y*side+x)*4,want=[...rgb[cells[at]],255]
  assert.deepEqual([...pixels.subarray(pixel,pixel+4)],want,`${file} cell ${at}`)
 }
}

test('retouched landscape gallery images use the same grid as the published chart',()=>{
 for(const number of ['04','06','10']){
  const file=middleEarth.find(f=>f.includes('指环王-'+number+'-')),art=chartOnly(file)
  assertGalleryPreview(art,art.boards[art.defaultSize],path.basename(file,'.bead.json')+'.png')
 }
})

const abyssalFile='作品/DeepSeek-向深处见微光.bead.json'
test('the 32-cell whale starts at the head, stays near the last stroke on colour changes and fills the background last',()=>{
 const run=studio(1,true)
 run('a=>{loading=false;pixel=true;ui=updateWorkbench;openGuided(a,a.boards.find(b=>b.w===32));paint()}')(chartOnly(abyssalFile))
 assert.ok(run('key==="32x32"&&focus.join()==="353,641"&&runCount(focus)===10'))
 const summary=run(`(()=>{
  const centre=([i,j])=>[(i%w+j%w)/2,(Math.floor(i/w)+Math.floor(j/w))/2]
  const changes=[],codes=[]
  let last=null,strokes=0,whale=0
  while(filled[1]<total&&strokes++<total){
   if(z!==1||!focus)throw Error('Missing full-view guide')
   const point=centre(focus)
   if(counts[1][sel]===nums[1][sel]){
    if(last)changes.push(Math.hypot(point[0]-last[0],point[1]-last[1]))
    if(P[sel][0]==='C')whale=filled[1]
    codes.push(chartCode(sel)+'='+P[sel][0])
   }
   last=point
   const next=tour.only?null:tour.next.join(),n=filled[1]+runCount(focus)
   placeTarget();paint()
   if(filled[1]!==n||next&&next!==focus?.join())throw Error('Preview or bead count changed')
  }
  return {codes:codes.join(),strokes,whale,max:Math.max(...changes),done:m.every(Boolean)&&valid(snapshot())}
 })()`)
 assert.equal(summary.codes,'01=06,02=07,03=08,04=09,05=10,06=11,07=12,08=13,09=14,10=15,11=16,12=C')
 assert.equal(summary.whale,377)
 assert.ok(summary.done&&summary.strokes<=197&&summary.max<=5)
})
test('whale numbers match the colour list, preview and printable key without renumbering the shared palette',()=>{
 const run=studio(),art=chartOnly(abyssalFile),palette=structuredClone(art.palette)
 const board=art.boards.find(b=>b.w===32)
 run('a=>{loading=false;pixel=true;ui=updateWorkbench;selectWork(a,"32x32");locate();paint()}')(art)
 assert.equal(run('$("colors").children.map(b=>b.children[1].textContent).join()'),'01,02,03,04,05,06,07,08,09,10,11,12')
 assert.ok(run('$("hint").textContent.startsWith("01 深靛")&&$("colors").firstChild.title.includes("色号 06")'))
 assert.equal(run('$("all").textContent'),'整幅步骤图')
 const labels=run(`(()=>{
  const create=document.createElement,labels=[]
  document.createElement=name=>{
   const node=create(name)
   if(name==='canvas')node.getContext('2d').fillText=(t,x,y,limit)=>labels.push({t,y,limit})
   return node
  }
  chart(0)
  document.createElement=create
  return labels
 })()`)
 const byCode=new Map(board.route.map(([code],i)=>[code,String(i+1).padStart(2,'0')]))
 const grid=Array.from(Buffer.from(board.layers[0],'base64'),i=>byCode.get(palette[i][0]))
 assert.deepEqual(Array.from(labels).filter(v=>v.limit===22).map(v=>v.t),grid)
 const legend=Array.from(labels).filter(v=>v.y>32*26+222+55).map(v=>v.t)
 assert.deepEqual(legend,board.route.flatMap(([code])=>{
  const number=byCode.get(code),name=palette.find(c=>c[0]===code)[1]
  return [number,name+' · 色号 '+code,'× '+grid.filter(c=>c===number).length]
 }))
 for(const [i,other] of art.boards.entries()){
  if(other===board)continue
  run('load('+i+');paint()')
  assert.ok(run('!stepNumbers&&P.every(([code],c)=>chartCode(c)===code)'))
  assert.equal(run('$("all").textContent'),'整幅色号图')
 }
 assert.deepEqual(art.palette,palette)
 board.route.pop()
 run('load('+art.boards.indexOf(board)+');paint()')
 assert.ok(run('!recipe&&!stepNumbers&&P.every(([code],c)=>chartCode(c)===code)'))
})
test('Abyssal Light is a native, palette-exact DeepSeek bead work with synchronized artwork and preview',()=>{
 const rawBytes=fs.readFileSync(path.join(__dirname,'../docs/',abyssalFile))
 assert.ok(rawBytes.length<16000000)
 const work=JSON.parse(rawBytes.toString('utf8'))
 assert.equal(work.format,'bead-art-1')
 assert.equal(work.id,'deepseek-abyssal-light')
 assert.equal(work.revision,1)
 assert.equal(work.title,'向深处见微光')
 assert.equal(work.series,'DeepSeek')
 assert.equal(require('../docs/catalog.json').at(-1),abyssalFile)
 assert.deepEqual(Object.keys(preview).slice(-1),[abyssalFile])
 const {reference,...chart}=work
 assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(preview[abyssalFile],'base64'))),chart)
 const png=fs.readFileSync(path.join(__dirname,'../artwork/DeepSeek-向深处见微光-原画.png'))
 assert.equal(reference,'data:image/png;base64,'+png.toString('base64'))
 assert.equal(work.boards.length,5)
 assert.equal(work.lessons.length,1)
 assert.equal(work.palette.length,42)
 assert.equal(work.defaultSize,0)
 const seen=new Set(),sizes=new Set()
 for(const [i,board] of work.boards.entries()){
  assert.ok(board.name&&board.w===board.h)
  assert.ok(!sizes.has(board.w+'x'+board.h));sizes.add(board.w+'x'+board.h)
  assert.equal(board.layers.length,1)
  const cells=Buffer.from(board.layers[0],'base64')
  assert.equal(cells.length,board.w*board.h)
  const used=new Set(cells)
  assert.ok(!used.has(255)&&used.size<=work.palette.length)
  assert.deepEqual([board.w,board.h,used.size],[[128,128,31],[64,64,19],[48,48,15],[32,32,12],[16,16,10]][i])
  assert.equal(board.route.length,used.size)
  for(const [code,name,start] of board.route){
   assert.ok(!seen.has(board.name+' '+code))
   seen.add(board.name+' '+code)
   assert.equal(work.palette[cells[start]][0],code)
   assert.ok(Number.isInteger(start)&&start>=0&&start<cells.length)
   assert.ok(name.trim()&&name.length<=12)
  }
  // Render from the same stored indices and compare every pixel with the gallery RGBA block artwork.
  const file=['DeepSeek-向深处见微光.png','DeepSeek-向深处见微光-徽章64.png','DeepSeek-向深处见微光-徽章48.png','DeepSeek-向深处见微光-徽章32.png','DeepSeek-向深处见微光-徽章16.png'][i]
  assertGalleryPreview(work,board,file)
 }
 const run=studio()
 assert.equal(run(`identity(verifyArt(${JSON.stringify(work)}))`),'deepseek-abyssal-light@1')
})
test('Abyssal Light opens every board as a guided work and finishes each colour at its declared anchor',()=>{
 const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'../docs/',abyssalFile),'utf8'))
 const work={...raw,reference:'data:image/png;base64,AA=='}
 const run=studio()
 run('loading=false;pixel=true;ui=updateWorkbench')
 for(const b of raw.boards){
  const ok=run(`((a,b)=>{
   openGuided(a,b);paint()
   if(key!==sizeID(b)||!recipe||filled[1]||recipe.length!==b.route.length)throw Error('Wrong guided chart')
   for(const [code,name,start] of b.route){
    if(P[sel][0]!==code||!inRun(focus,start)||z!==1)throw Error('Wrong opening for '+a.title+' '+key+' '+name)
    const amount=runCount(focus),before=filled[1],color=sel
    placeTarget();paint()
    if(filled[1]!==before+amount)throw Error('Could not place '+name)
    if(counts[1][color]){bulk(false);paint()}
    if(counts[1][color])throw Error('Incomplete colour '+name)
   }
   return m.every(Boolean)&&valid(snapshot())&&filled[1]===total
  })(${JSON.stringify(work)},${JSON.stringify(b)})`)
  assert.equal(ok,true,raw.title+' '+b.name)
 }
})

if(process.env.BEAD_TEST_BACKUP)test('round trip a local QA download against the original artwork',async()=>{
 const run=studio(),raw=fs.readFileSync(process.env.BEAD_TEST_BACKUP,'utf8')
 const source=require('../docs/作品/初音未来-海边末班车.bead.json')
 assert.equal(JSON.parse(raw).art.reference,source.reference)
 const plan=await run(`readBackupFile({size:${Buffer.byteLength(raw)},text:async()=>${JSON.stringify(raw)}}).then(restorePlan)`)
 run(`loading=false;bulk(true);const plan=restorePlan(${JSON.stringify(JSON.parse(raw))});replaceBoards(plan,[plan.entry.current])`)
 const board=plan.entry.boards[plan.entry.current]
 assert.equal(run('pack()'),board.placed)
 assert.equal(run('z'),board.workspace.view.zoom)
 assert.ok(run('recovery.has(workID)&&!webDirty&&!webBlocked'))
})
