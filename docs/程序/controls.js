// Only a committed stroke can start the celebration. Restoring a snapshot,
// changing projection, undoing and redoing also recalculate the same counts.
let finishTimer=0
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelFinish()})
function cancelFinish(){
 if(!finishTimer)return
 clearTimeout(finishTimer);finishTimer=0
 $('lastBead').hidden=true
}
function celebrateFinish(i){
 const still=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
 if(!still&&i!=null){
  const glow=$('lastBead')
  glow.style.left=L+(i%w+.5)*scale+'px'
  glow.style.top=T+(Math.floor(i/w)+.5)*scale+'px'
  glow.style.width=Math.max(18,scale)+'px'
  glow.hidden=false
 }
 finishTimer=setTimeout(()=>{
  cancelFinish()
  if(mode!==3||op||touches.size||navigating!==null||document.hidden||document.querySelector('dialog[open]'))return
  openReview(undefined,true)
 },still?0:520)
}

// A stroke is one undo entry, even when the pointer crosses several colours.
function canDab(i,brush=tool){
 if(i<0||!editableCell(i))return false
 // Dragging across a finished section must not repaint correct beads.
 const s=editLayer(i)
 return BeadCore.canDab(marks[s],mistakes[s],i,brush,sel)
}
function setBead(i,c){
 const s=editLayer(i)
 BeadCore.setBead(layers[s],marks[s],mistakes[s],i,c)
}
function putBead(stroke,i,c){
 stroke.prior??=[]
 stroke.prior.push(editPlaced(i))
 stroke.ids.push(i)
 setBead(i,c)
}
function handColor(i,brush=tool){return brush===3?255:brush===0?sel:editColor(i)}
function swapBeads(stroke){
 for(let k=0;k<stroke.ids.length;k++){
  const i=stroke.ids[k],current=editPlaced(i)
  setBead(i,stroke.prior[k])
  stroke.prior[k]=current
 }
}
function dab(i){
 const brush=op.brush??tool
 if(!canDab(i,brush))return
 if(brush===2){
  const area=op.region||regionAt(i)
  for(const k of area.ids)putBead(op,k,editColor(k))
 }
 else putBead(op,i,handColor(i,brush))
 draw()
}
function countChanges({ids,prior}){
 cancelFinish()
 fillCache=null
 for(let k=0;k<ids.length;k++){
  const i=ids[k],s=editLayer(i),color=editColor(i),delta=marks[s][i]-Number(prior[k]===color)
  counts[s][color]-=delta
  filled[s]+=delta
 }
}
function completeStroke(ids,action,anchor=tool===2?ids[0]:ids.at(-1),prior,brush=tool,keepTarget=null){
 const before=sel
 const entry={ids,st,before,anchor,tool:brush,target:brush===tool?keepTarget||strokeTarget(ids,anchor):null,
  prior:prior?Uint8Array.from(prior):new Uint8Array(ids.length).fill(255)}
 historyBack.push(entry)
 if(historyBack.length>300)historyBack.shift()
 forward=[]
 countChanges(entry)
 const complete=steps[st]===filled[st]
 if(!counts[st][sel])pick()
 // Finishing a searched colour returns to the normal guided frame of the
 // next recommendation instead of keeping the whole colour highlighted.
 if(before!==sel)spotlight=false
 const missed=ids.reduce((n,i)=>n+mistakes[editLayer(i)].has(i),0)
 // Keep the current recommendation if a slip made no progress.
 let step
 if(brush!==tool){
  // An eraser pass can open holes inside a previously finished run.
  // Rebuild the suggestion without changing brush, camera or palette.
  if(tool===0||tool===2)suggestTarget(anchor)
  else clearTarget()
 }else if(missed!==ids.length)step=afterStroke(ids,anchor,before)
 if(anchor!=null)rememberColorPoint(anchor)
 const fixed=brush!==3&&entry.prior.some(c=>c!==255)
 let text=(fixed&&ids.length===1?'已改色':action)+' '+fmt(ids.length)+' 颗'
 if(missed&&guide)text=ids.length===1?'已放 '+chartCode(before)+' · 图纸 '+chartCode(editColor(ids[0])):text+' · 错色 '+fmt(missed)+' 颗'
 else if(complete)text='本层完成 · '+text
 else if(before!==sel&&(tool===0||tool===2)){
  const name=seaStep()?.name||(tool===0&&recipe?recipe[recipeIndex()].name:'')
  text+=' · 已换到 '+chartCode(sel)+(name?' '+name:'')
 }
 else if(guide&&outsideTarget)text+=' · 画外 '+directionTo(outsideTarget)+' 按 N'
 else if(guide&&step)text+=' · '+step
 boardNote(text)
 if(complete)creditRound()
 save();ui()
 if(complete&&boardComplete())celebrateFinish(anchor??ids.at(-1))
}
// Only accept the actual visible run. A repeated key, a pending repaint or
// an offscreen suggestion must never place the next run sight unseen.
function placeTarget(){
 if(!ready||mode!==3||tool!==0||!guide||op||space||touches.size||navigating!==null)return
 if(!focus){
  if(filled[st]!==steps[st])boardNote('先按 N 定位，再按 D 拼这段')
  return
 }
 if(focus!==paintedTarget||visiblePart(focus)!==focus)return
 const [i,j]=focus,stroke={ids:[]}
 for(let k=i;k<=j;k+=runStep(focus)){
  if(m[k]||d[k]!==sel)return
 }
 for(let k=i;k<=j;k+=runStep(focus))putBead(stroke,k,sel)
 hover=-1
 completeStroke(stroke.ids,'已拼',stroke.ids.at(-1),stroke.prior)
}
function bulk(all){
 if(op)return
 const keep=(focus&&validTarget(focus))||(!focus&&outsideTarget&&validTarget(outsideTarget))
 const target=keep?currentStop():null
 const stroke={ids:[]}
 BeadCore.fillPending(d,m,all?null:sel,(i,c)=>putBead(stroke,i,c))
 if(!stroke.ids.length)return
 setMode(3)
 if(tool>=3)tool=0
 completeStroke(stroke.ids,all?'补齐':'填入 '+chartCode(sel)+' ×',null,stroke.prior,tool,target)
}
function rewind(src,dest){
 if(!src.length||op||touches.size||navigating!==null)return
 const entry=src.pop()
 dest.push(entry)
 if(entry.parts){changeParts(entry);return}
 if(entry.merge){changeWholeSea(entry);return}
 if(entry.projection){changeProjection(false);return}
 setMode(3)
 const changedLayer=st!==entry.st
 if(changedLayer){selectLayer(entry.st);hover=-1}
 swapBeads(entry)
 countChanges(entry)
 sel=entry.before
 if(!counts[st][sel])pick()
 if(src===forward&&!changedLayer&&tool===entry.tool)afterStroke(entry.ids,entry.anchor,entry.before)
 else if(tool===0||tool===2){
  if(changedLayer||tool!==entry.tool||!restoreStrokeTarget(entry.target)){
   suggestTarget(entry.tool===2&&entry.anchor!=null?entry.anchor:entry.ids[0])
  }
 }else clearTarget()
 if(!changedLayer&&tool===entry.tool&&entry.anchor!=null)rememberColorPoint(entry.anchor)
 save();ui()
 if(changedLayer)revealInList($('layers'),$('layers').children[st-1])
 boardNote((src===historyBack?'已撤销':'已重做')+' · '+fmt(entry.ids.length)+' 颗')
}

// On narrow windows the two lists scroll horizontally, including with a mouse.
for(const id of ['layers','colors']){
 const list=$(id)
 list.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.shiftKey||e.deltaX||list.scrollWidth<=list.clientWidth||list.scrollHeight>list.clientHeight)return
  const before=list.scrollLeft
  list.scrollLeft+=e.deltaY*(e.deltaMode===1?16:1)
  if(list.scrollLeft!==before)e.preventDefault()
 },{passive:false})
}

// During a two-finger gesture neither contact may commit a stroke. A second
// touch also rolls back any uncommitted marks made by the first finger.
const touches=new Map()
let pinch=null
const secondaryKey='BeadStudio:rightAction'
const rightAction=$('rightAction')
rightAction.value='erase'
try{
 const saved=localStorage.getItem(secondaryKey)
 if(['erase','pick','pan'].includes(saved))rightAction.value=saved
}catch{}
rightAction.onchange=()=>{
 try{localStorage.setItem(secondaryKey,rightAction.value)}
 catch{note('右键设置仅本次有效')}
 rightAction.blur?.()
 status();draw()
}
// A held finger on a chart or in single or follow mode can sample like a right click.
// Keep the timer with this contact, never with a later stroke or pinch.
function stopHold(){
 if(op?.hold){clearTimeout(op.hold);op.hold=0}
}
// Captured events continue past the canvas. Test the actual pointer before
// projecting a Shift stroke, including samples between move and release.
function visibleCellAt(x,y,stroke){
 const inset=mode>=2&&scale>=16?30:0
 if(!(x>=inset&&x<X&&y>=inset&&y<Y))return -1
 if(stroke?.axis==='row')y=stroke.lock
 if(stroke?.axis==='column')x=stroke.lock
 return cell(x,y)
}
function holdToPick(stroke){
 stroke.hold=setTimeout(()=>{
  if(op!==stroke||!stroke.hold||!stroke.pending||touches.size!==1||
     document.hidden||document.querySelector('dialog[open]'))return
  stroke.hold=0
  stroke.picking=true;stroke.pan=false
  const p=touches.get(stroke.id)
  clearNote();inspectCell(visibleCellAt(p.x,p.y));draw()
 },400)
}
function rollback(){
 stopHold()
 if(op?.ids?.length)swapBeads(op)
 if(op?.ids?.length)fillCache=null
 op=null
 draw()
}
function touchPair(){
 const [a,b]=touches.values()
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y))}
}
function startPinch(){
 rollback()
 const p=touchPair(),s=scaleAt()
 if(pinch?.pan)clearTarget()
 pinch={...p,s,from:camera(),xCell:cx+(p.x-X/2)/s,yCell:cy+(p.y-Y/2)/s}
 hover=-1
}
function movePinch(){
 const p=touchPair()
 z=boundedZoom(levelAt(pinch.s*p.distance/pinch.distance))
 anchored=z>1
 const s=scaleAt()
 cx=pinch.xCell-(p.x-X/2)/s
 cy=pinch.yCell-(p.y-Y/2)/s
 // Pointer events arrive one finger at a time. Only the final midpoint
 // distinguishes a deliberate pan from a zoom about the same bead.
 pinch.pan=Math.hypot(p.x-pinch.x,p.y-pinch.y)>8
 positionBoard();status();draw()
}
function trackBoardInput(e){
 if(e.pointerType&&e.pointerType!==boardInput){
  boardInput=e.pointerType
  if(hover>=0)draw()
 }
}
function beginStroke(e){
 if(navigating!==null)return
 const x=e.offsetX,y=e.offsetY
 if(e.pointerType==='touch'){
  if(op&&!touches.size)return
  touches.set(e.pointerId,{x,y})
  cvs.setPointerCapture(e.pointerId)
  if(touches.size>1){startPinch();return}
 }else if(op||touches.size)return
 trackBoardInput(e)
 e.preventDefault()
 if(mode>=2&&document.activeElement!==cvs)cvs.focus?.({preventScroll:true})
 const i=visibleCellAt(x,y)
 // The secondary button borrows the eraser for this contact only. Keep
 // tool unchanged so a cancelled stroke cannot leave it stuck on erase.
 const right=e.button===2&&e.pointerType==='mouse'&&!space
 const quick=right&&mode===3&&rightAction.value==='erase'
 const brush=mode!==3?null:quick?3:tool
 const pan=!quick&&(mode!==3||space||tool===4||e.button!==0)
 // Only a finger needs the larger tap target. Mouse and pen always draw
 // on the first press, including at full-board scale.
 const enlarge=e.pointerType==='touch'&&!pan&&scale<10&&brush!==2&&i>=0
 const sample=right&&(mode===2||mode===3&&rightAction.value==='pick')
 if(!pan||sample)inspectCell(i)
 // A finger starting on the margin or ruler can still join a pinch.
 // Never turn its path into a stroke when it later crosses the artwork.
 if(!pan&&(e.pointerType==='touch'||quick)&&i<0)return
 const straight=e.shiftKey&&!pan&&e.pointerType!=='touch'&&brush!==2&&i>=0
 op={id:e.pointerId,brush,pan,enlarge,sample,ids:[],i,x,y,cx,cy,pending:e.pointerType==='touch',axis:straight?'pending':null}
 if(op.pending&&i>=0&&(mode===2&&!space||!pan&&brush<=1))holdToPick(op)
 if(!pan&&brush===2){clearNote();op.region=regionAt(i)}
 if(!pan&&brush===3)clearBoardNote()
 if(pan||brush>=2)draw()
 if(!op.pending)cvs.setPointerCapture(e.pointerId)
 if(!pan&&!enlarge&&!op.pending&&brush!==2)dab(i)
}
function moveStroke(e){
 const x=e.offsetX,y=e.offsetY
 if(touches.has(e.pointerId)){
  touches.set(e.pointerId,{x,y})
  if(pinch){if(touches.size>=2)movePinch();return}
  if(!op)return
 }
 if(op&&op.id!==e.pointerId)return
 if(!op&&!touches.size)trackBoardInput(e)
 if(op?.picking){inspectCell(visibleCellAt(x,y));return}
 if(op?.hold&&Math.hypot(x-op.x,y-op.y)>=4)stopHold()
 if(op?.pan){
  if((op.sample||mode===2&&op.pending)&&Math.hypot(x-op.x,y-op.y)<4)return
  op.sample=op.pending=false
  cx=op.cx-(x-op.x)/scale;cy=op.cy-(y-op.y)/scale
  clearTarget();hover=-1;draw();return
 }
 if(op?.enlarge){
  if(Math.hypot(x-op.x,y-op.y)>12)op.moved=true
  return
 }
 if(op?.axis==='pending'){
  const dx=Math.abs(x-op.x),dy=Math.abs(y-op.y)
  // At 1× a single bead may be narrower than normal pointer jitter. Wait
  // for a clear heading, but let even a very short release settle the axis.
  const travel=Math.max(dx,dy)
  if(e.type!=='pointerup'&&(travel<4||travel<8&&Math.abs(dx-dy)<2))return
  op.axis=dx>=dy?'row':'column'
  op.lock=dx>=dy?op.y:op.x
 }
 const i=visibleCellAt(x,y,op)
 if(op&&op.brush!==2){
  if(op.pending){
   if(Math.hypot(x-op.x,y-op.y)<4)return
   dab(op.i);op.pending=false
  }
  const n=Math.max(1,Math.ceil(Math.hypot(x-op.x,y-op.y)/scale*2))
  for(let k=1;k<=n;k++)dab(visibleCellAt(op.x+(x-op.x)*k/n,op.y+(y-op.y)*k/n,op))
  op.x=x;op.y=y
 }
 if(mode>=2)inspectCell(i)
}
function endStroke(e){
 if(touches.delete(e.pointerId)&&pinch){
  if(touches.size>=2)startPinch()
  else if(!touches.size){
   if(pinch.pan)clearTarget()
   if(z===1&&pinch.from.zoom>1)detailView=pinch.from
   pinch=null;viewChanged()
  }
  return
 }
 if(!op||op.id!==e.pointerId)return
 if(e.type!=='pointerup'){rollback();return}
 const a=op
 stopHold()
 if(a.picking){
  op=null;hover=-1
  // At full view one pixel of lift-off jitter can cross a colour boundary.
  // A release outside the board cancels. Inside, honour the last preview.
  if(a.shown>=0&&visibleCellAt(e.offsetX,e.offsetY)>=0)sampleColor(a.shown)
  draw();return
 }
 // A quick drag can end between two pointermove events. Process the final
 // segment while the original tool and undo group are still active.
 if(!a.enlarge&&(a.pan||a.brush!==2)&&Number.isFinite(e.offsetX)&&Number.isFinite(e.offsetY)&&
    (e.offsetX!==a.x||e.offsetY!==a.y))moveStroke(e)
 if(!a.pan&&!a.enlarge&&a.brush===2){
  const end=visibleCellAt(e.offsetX,e.offsetY)
  if(a.region&&!a.region.mask[end]){
   op=null;hover=end;draw();boardNote('已移出范围，取消填充');return
  }
  if(a.region)dab(a.i)
  else draw()
 }else if(a.pending&&!a.pan&&!a.enlarge)dab(a.i)
 op=null
 if(a.brush===3)draw()
 if(a.axis){inspectCell(visibleCellAt(e.offsetX,e.offsetY));draw()}
 if(a.sample){
  sampleColor(a.i)
  draw();return
 }
 if(a.pan){viewChanged();return}
 if(a.enlarge){
  if(a.moved||Math.hypot(e.offsetX-a.x,e.offsetY-a.y)>12||visibleCellAt(e.offsetX,e.offsetY)<0){
   hover=-1;draw();return
  }
  anchored=false
  z=30/fit;cx=a.i%w+.5;cy=Math.floor(a.i/w)+.5
  positionBoard()
  if(!focus||!visiblePart(focus))clearTarget()
  viewChanged();return
 }
 if(a.ids.length){
  // A component may be cached from an earlier hover far from the tap.
  // Free fills should continue from the actual contact, not that cache seed.
  completeStroke(a.ids,a.brush===3?'擦除':a.brush===2?'填入':'已拼',a.brush===2?a.i:a.ids.at(-1),a.prior,a.brush)
 }else if(a.i>=0&&!editableCell(a.i))boardNote(reservedOwner(a.i)?'这里'+reservedHint(a.i)+'，后面再拼':'这里没有本层的格子')
 else if(guide&&a.i>=0&&a.brush===0&&wrong.has(a.i))boardNote('图纸 '+chartCode(d[a.i])+' · '+pickAction())
}
cvs.onpointerdown=beginStroke
cvs.onpointermove=moveStroke
cvs.onpointerup=cvs.onpointercancel=cvs.onlostpointercapture=endStroke
cvs.onpointerleave=()=>inspectCell(-1)
cvs.oncontextmenu=e=>e.preventDefault()
cvs.addEventListener('wheel',e=>{
 e.preventDefault()
 if(!op&&!touches.size)zoom(Math.exp(-Math.max(-180,Math.min(180,e.deltaY))*.002),e.offsetX,e.offsetY)
},{passive:false})

function chooseTool(i){
 if(op||touches.size)return
 const returning=mode!==3
 if(i===3&&tool===3&&!returning)i=previousBrush
 else if(i===3&&tool!==3)previousBrush=tool
 setMode(3)
 if(tool===i&&guide&&(focus||outsideTarget)){
  if(returning){ui();rememberView()}
  return
 }
 clearNote()
 if(i===0||i===2)syncPendingTarget()
 const anchor=guide&&focus?runMiddle(focus):palettePoint()
 const away=guide&&outsideTarget
 tool=i
 if(i===2)guide=true
 // A fill stop names one bead. A single-colour stop names a run. Rebuild
 // the frame around the same bead even if it is waiting offscreen.
 if(away&&(i===0||i===2)){
  clearTarget()
  const y=Math.floor(away[0]/w)
  const runs=guidedAxes()?strokeRuns(0,0,w,h):runsIn(0,y,w,y+1)
  outsideTarget=fitTarget(nearestRun(runs,away),scaleAt(locateScale()),away)
 }else if(i===0||i===2&&anchor!=null)suggestTarget(anchor)
 else clearTarget()
 ui();rememberView()
}
function sampleColor(i){
 if(mode<2||op||i<0)return
 if(currentPhysical()){
  if(finalGrid[i]!==255)focusPhysical(finalGrid[i])
  else boardNote('透明留白 · 不用拼')
  return
 }
 if(freeParts()&&partOwner[i]!==st)stage(partOwner[i])
 if(o[i]!==st){boardNote(reservedOwner(i)?'这里'+reservedHint(i)+'，后面再拼':'这里没有本层的格子');return}
 const c=d[i]
 if(!counts[st][c]){boardNote(chartCode(c)+' 已完成');return}
 chooseColor(c,i)
 boardNote('已选 '+chartCode(c)+' '+P[c][1]+' · 余 '+fmt(counts[st][c])+' 颗')
}
$('undo').onclick=()=>rewind(historyBack,forward)
$('redo').onclick=()=>rewind(forward,historyBack)
$('fit').onclick=toggleOverview
$('minus').onclick=()=>zoom(1/1.45)
$('plus').onclick=()=>zoom(1.45)
$('size').onchange=e=>{
 const choice=e.target.value
 e.target.value=ART.boards.findIndex(b=>sizeID(b)===key)
 if(op||touches.size||navigating!==null)return
 commitView()
 if(choice==='resize')return resizePicture()
 if(String(choice).startsWith('family:'))return chooseFamilySize(String(choice))
 if(String(choice).startsWith('picture:')){
  const sibling=catalog.get(choice.slice(8))
  if(!sibling||!samePicture(ART,sibling))return
  selectWork(sibling)
 }else load(+choice)
 // Compare sizes at full view without losing the restored drawing camera.
 switchTo(1)
 switchSizeNote(ART.boards.findIndex(b=>sizeID(b)===key))
}
$('place').onclick=placeTarget
// Visiting a mismatch is reversible navigation. Only a subsequent stroke
// changes the bead, and D is limited to the single highlighted cell.
$('findMistake').onclick=()=>{
 if(op||touches.size||navigating!==null)return
 if(freeParts()&&!wrong.size){
  const next=mistakes.findIndex(map=>map.size)
  if(next>0)stage(next)
 }
 if(!wrong.size)return
 const last=focus?.[0]??-1
 let i=m.findIndex((_,k)=>k>last&&wrong.has(k))
 if(i<0)i=m.findIndex((_,k)=>wrong.has(k))
 endPreview();setMode(3);clearTarget()
 sel=d[i];tool=0;guide=true;spotlight=false
 z=boundedZoom(Math.max(z,levelAt(24)))
 showTarget([i,i]);positionBoard()
 invalidatePaintedView();ui();rememberView()
 boardNote('已放 '+chartCode(wrong.get(i))+' · 点绿框改为 '+chartCode(sel))
}
$('prev').onclick=()=>stage(st-1)
$('next').onclick=()=>stage(st+1)
$('solo').onclick=()=>{if(mode<2)setMode(2);solo=!solo;ui();rememberView()}
function revealGuideTarget(){
 if(tool!==0&&tool!==2)return
 syncPendingTarget()
 if(!focus&&!outsideTarget)suggestTarget(palettePoint())
}
$('hide').onclick=()=>{
 if(op||touches.size||mode!==3||navigating!==null)return
 guide=!guide
 if(guide)revealGuideTarget()
 else{endPreview();invalidatePaintedView()}
 clearNote();ui();rememberView()
}
;[...$('modes').children].forEach((el,i)=>el.onclick=()=>switchTo(i))
;[...$('brushes').children].forEach((el,i)=>el.onclick=()=>chooseTool(i))
$('pendingOnly').onclick=()=>{
 pendingOnly=!pendingOnly
 lastSelection=-1
 updatePalette()
 try{localStorage.setItem('BeadStudio:pendingOnly',pendingOnly?'1':'0')}
 catch{note('本次已切换，浏览器未能记住筛选偏好')}
}
$('spot').onclick=()=>{
 if(op||touches.size||mode!==3||filled[st]===steps[st])return
 spotlight=!showingMatches()
 guide=true
 if(tool!==0)chooseTool(0)
 else{
  revealGuideTarget()
  clearNote();ui();rememberView()
 }
 if(spotlight&&!focus)boardNote('下一处在画面外，点「定位下一处」')
}
function cycleColor(delta){
 const next=BeadCore.cycle(order(),counts[st],sel,delta)
 if(next>=0&&next!==sel)chooseColor(next)
}
let navigating=null,mapAxis=''
function moveMap(e,start=false){
 if(navigating!==e.pointerId||op||touches.size)return
 const mini=$('map'),rect=mini.getBoundingClientRect()
 if(!rect.width||!rect.height)return
 const x=((e.clientX-rect.left)*mini.width/rect.width-mapRect.left)/mapRect.width
 const y=((e.clientY-rect.top)*mini.height/rect.height-mapRect.top)/mapRect.height
 if(start){
  // A drag starting on the padding follows the long axis even when the
  // finger later crosses the narrow picture in the middle.
  mapAxis=mapRect.left&&(x<0||x>1)?'column':mapRect.top&&(y<0||y>1)?'row':''
 }
 anchored=false
 if(mapAxis!=='column')cx=w*Math.max(0,Math.min(1,x))
 if(mapAxis!=='row')cy=h*Math.max(0,Math.min(1,y))
 clearTarget();viewChanged()
}
$('map').onpointerdown=e=>{
 if(e.button!==0||op||touches.size||navigating!==null)return
 navigating=e.pointerId
 $('map').setPointerCapture(navigating)
 moveMap(e,true)
}
$('map').onpointermove=moveMap
$('map').onpointerup=$('map').onpointercancel=$('map').onlostpointercapture=e=>{
 if(e.pointerId===navigating)navigating=null
}
$('fillLayer').onclick=()=>bulk(true)
$('fillColor').onclick=()=>bulk(false)
$('bucket').onclick=()=>chooseTool(2)

window.onkeydown=e=>{
 if(typeof sizeMenuOpen!=='undefined'&&sizeMenuOpen)return
 if(e.key==='Escape'&&heldStop){e.preventDefault();endPreview();return}
 if(e.key==='Escape'&&op?.brush===3&&!op.pan){e.preventDefault();rollback();boardNote('已取消擦除');return}
 if(e.key==='Escape'&&op?.picking){e.preventDefault();hover=-1;rollback();boardNote('已取消取色');return}
 if(e.key==='Escape'&&op?.region){e.preventDefault();rollback();boardNote('已取消填充');return}
 if(!ready||op||touches.size||e.isComposing||document.querySelector('dialog[open]')||
    e.target.matches('select,input,textarea,[contenteditable]')||e.altKey)return
 const k=e.key.toLowerCase()
 if(currentPhysical()){
  if(e.ctrlKey||e.metaKey)return
  if(k==='0')toggleOverview()
  else if(k==='-'||k==='+'||k==='=')$(k==='-'?'minus':'plus').click()
  else if(k==='i'&&hover>=0)sampleColor(hover)
  else if(k==='escape')focusPhysical(-1)
  else return
  e.preventDefault();return
 }
 if(e.ctrlKey||e.metaKey){
  if(k==='z'||k==='y'){e.preventDefault();$(k==='y'||e.shiftKey?'redo':'undo').click()}
  return
 }
 if(aimKey(e))return
 if(e.code==='Space'){
  if(e.target.matches('button:focus-visible'))return
  space=true;e.preventDefault();draw();return
 }
 if(e.repeat){
  if(k==='enter'&&[$('place'),$('start'),$('previousSpot')].includes(e.target))e.preventDefault()
  return
 }
 const toolIndex=['b','a','f','e','v'].indexOf(k)
 if(toolIndex>=0)chooseTool(toolIndex)
 else if(k==='?'||k==='？')dialog(true)
 else if(k==='i'&&mode>=2&&hover>=0)sampleColor(hover)
 else if(k==='q'&&mode===3)$('spot').click()
 else if((k==='['||k===']')&&mode===3)cycleColor(k==='['?-1:1)
 else if(k==='n'){
  const follow=aiming()&&e.target===cvs
  navigateStop(e.shiftKey)
  if(follow&&hover<0&&focus&&canAim())inspectCell(focus[0],true)
 }
 else if(k==='d'&&mode===3&&tool===0&&guide)placeTarget()
 else if(k==='c'&&mode===3&&!$('bringFrame').hidden)bringFrame()
 else if(k==='x'&&mode===3||k==='escape'&&expanded)toggleExpanded()
 else if(k==='g'&&mode===3)$('hide').click()
 else if(k==='0')toggleOverview()
 else if(k==='-'||k==='+'||k==='=')$(k==='-'?'minus':'plus').click()
 else return
 e.preventDefault()
}
window.onkeyup=e=>{if(e.code==='Space'){space=false;draw()}}
window.onblur=()=>{
 endPreview()
 space=false;touches.clear();pinch=navigating=null
 hover=-1;rollback()
}
