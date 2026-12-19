// Run with node --test tests/studio.test.cjs. No browser or packages required.
const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const {gunzipSync}=require('node:zlib')
const preview=require('../docs/preview.json')
const art=JSON.parse(gunzipSync(Buffer.from(Object.values(preview)[0],'base64')))
const scripts=['board','view','paint','inspection','controls','library','web','backups','session'].map(name=>
 fs.readFileSync(path.join(__dirname,'../docs/程序',name+'.js'),'utf8').replace(/\nbegin\(\)\s*$/,'')
).join('\n;\n')

// Exercise the site's classic scripts with a minimal DOM. Rendering and layout
// are covered separately by the manual browser checks in the README.
function studio(index=1){
 const noop=()=>{}
 const nodes=new Map(),storage=new Map()
 function element(){
  return {children:[],dataset:{},style:{},classList:{toggle:noop},addEventListener:noop,setPointerCapture:noop,
   append(...nodes){this.children.push(...nodes);this.lastChild=nodes.at(-1)},replaceChildren(){this.children=[]},
   setAttribute:noop,removeAttribute:noop,
   showModal(){this.open=true},close(){this.open=false;this.onclose?.()},
   getBoundingClientRect:()=>({width:375,height:340}),querySelector:element,
   getContext:()=>({fillRect:noop,setTransform:noop,drawImage:noop})}
 }
 const context=vm.createContext({
  art:{...art,reference:'data:image/png;base64,AA=='},index,atob,btoa,Image:class {},Option:class {},devicePixelRatio:1,location:{protocol:'https:'},
  document:{addEventListener:noop,createElement:element,getElementById(id){
   if(!nodes.has(id))nodes.set(id,element())
   return nodes.get(id)
  }},
  window:{addEventListener:noop},requestAnimationFrame:()=>1,setTimeout:()=>1,clearTimeout:noop,
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
 })
 const run=code=>vm.runInContext(code,context)
 run(scripts)
 run(`
  ready=true;book={format,active:'',works:{}}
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

test('startup builds the correct selected swatch and contrast labels',()=>{
 const run=studio()
 assert.ok(run('+$("colors").children[0].dataset.color===sel&&P[sel][0]==="C6"'))
 assert.ok(run('hintInk.length===P.length&&ink.length===P.length'))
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

test('right click samples the active layer without drawing, right drag only pans',()=>{
 const run=studio()
 run(`
  setMode(3);nearCenter()
  const start=JSON.stringify(camera()),other=d.findIndex(c=>c!==sel)
  function right(i){return {...pointer(1,L+(i%w+.5)*scale,T+(Math.floor(i/w)+.5)*scale),pointerType:'mouse',button:2}}
  const p=right(other);beginStroke(p);endStroke(p)
 `)
 assert.ok(run('sel===d[other]&&JSON.stringify(camera())===start&&!historyBack.length'))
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
 run('queue.shift()()')
 assert.ok(run('!webWriting&&!webDirty&&decodeBook(lastWebText).works[workID].boards[key].placed===pack()'))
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

test('the restore form previews, cancels, restores and rolls back the selected dimensions',async()=>{
 const run=studio()
 run(`
  loading=false;bulk(false)
  const original=pack(),json=JSON.stringify(portableData(ART))
  bulk(true)
  const full=pack()
  const form=$('importSizes')
  form.querySelectorAll=selector=>form.children.map(label=>label.children[0].children[0])
   .filter(box=>selector==='input'||box.checked)
  const chooseFile=()=>$('input').onchange({target:{files:[{size:json.length,text:async()=>json}]}})
 `)
 await run('chooseFile()')
 assert.ok(run('reviewing&&$("importReview").open&&pack()===full&&selectedSizes().length===1'))
 assert.ok(run('form.children[0].children[1].textContent==="13,824"&&form.children[0].children[2].textContent==="6,057"'))
 run('const box=form.querySelectorAll("input")[0];box.checked=false;box.onchange()')
 assert.ok(run('$("confirmImport").disabled'))
 run('$("backImport").onclick()')
 assert.ok(run('!reviewing&&pack()===full&&!recovery.size'))
 await run('chooseFile()')
 await run('$("confirmImport").onclick()')
 assert.ok(run('pack()===original&&!reviewing&&recovery.size===1'))
 run('$("recover").onclick()')
 await run('$("confirmImport").onclick()')
 assert.ok(run('pack()===full&&!webBlocked&&!webDirty'))
 run('const confirm=()=>true;$("reset").onclick()')
 assert.ok(run('filled[1]===0&&recovery.get(workID).boards[key].placed===full'))
 run('$("recover").onclick()')
 await run('$("confirmImport").onclick()')
 assert.ok(run('pack()===full&&filled[1]===13824'))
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
