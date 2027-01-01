// Keep the drawing camera independent of the full-size reference and demo.
let drawingView=null,detailView=null,viewTimer=0,anchored=false
let expanded=false
// Move the real save indicator, including its warning state and click action.
// Focus mode is temporary and never changes a work's saved preferences.
function setExpanded(on){
 if(expanded===on)return
 expanded=on
 document.body.classList.toggle('expanded',on)
 $('focusHeader').hidden=!on
 if(on)$('focusHeader').append($('disk'))
 else $('size').before($('disk'))
 const label=on?'退出专注':'专注拼制'
 $('expand').title=label+(on?' (Esc)':' (X)')
 $('expand').setAttribute('aria-pressed',on)
 $('expand').setAttribute('aria-label',label)
 $('expandName').textContent=on?'退出':'专注'
}
function toggleExpanded(){
 if(mode!==3||op||touches.size||navigating!==null)return
 setExpanded(!expanded)
 hover=-1
 clearNote();bounds()
}
$('expand').onclick=toggleExpanded
const zoomKey='BeadStudio:locateZoom'
// Zero means keep the current camera scale. Other values are relative to fit.
let locateZoom=2,pendingZoom,zoomChosen=false
try{
 const raw=localStorage.getItem(zoomKey)
 if(raw==='0'||(+raw>=1&&+raw<=20)){locateZoom=+raw;zoomChosen=true}
}catch{}
function zoomLabel(){
 $('zoomPrefix').hidden=!locateZoom
 $('zoomLevel').textContent=locateZoom?locateZoom+'×':'保持'
 $('zoomPref').setAttribute('aria-label','定位视野 · '+(locateZoom?locateZoom+'×':'保持当前'))
}
function selectZoom(value){
 pendingZoom=value
 const buttons=[...$('zoomLevels').children]
 active('zoomLevels',buttons.findIndex(b=>+b.value===value))
 $('zoomRange').value=value||z
 $('zoomValue').textContent=value?value+'×':'保持当前'
}
function locateScale(){
 return locateZoom?Math.max(1,Math.min(locateZoom,54/fit)):z
}
// A jump between full view and detail can crop a long row. Wait for
// paint to confirm the visible portion before accepting shortcuts again.
function invalidatePaintedView(){
 paintedTarget=paintedRegion=shownAim=null
}
$('zoomPref').onclick=()=>{
 if(op)return
 const max=Math.max(1,Math.min(20,Math.floor(540/fit)/10))
 $('zoomRange').max=max
 for(const b of $('zoomLevels').children)b.disabled=+b.value>max
 selectZoom(Math.min(locateZoom,max))
 $('zoomDialog').showModal()
}
for(const b of $('zoomLevels').children)b.onclick=()=>selectZoom(+b.value)
$('zoomRange').oninput=e=>selectZoom(+e.target.value)
$('closeZoom').onclick=()=>$('zoomDialog').close()
$('applyZoom').onclick=()=>{
 locateZoom=pendingZoom
 zoomChosen=true
 zoomLabel()
 $('zoomDialog').close()
 if(mode>=2&&locateZoom){
  if(z>1&&locateZoom===1)detailView=camera()
  z=locateScale()
  anchored=false
  // A zoomed-in opening can shorten a long guide. Frame its full run again
  // at the new scale so widening the view shows the parts that were clipped.
  const frame=splitFrame&&guidedAxes()?splitFrame:null
  const base=frame||focus
  if(base){
   cx=base[0]%w+runCols(base)/2
   cy=Math.floor(base[0]/w)+runRows(base)/2
   if(frame){
    positionBoard()
    const part=visiblePart(frame)
    if(part){
     if(part===frame)splitFrame=null
     else keepClippedFrame(frame,part)
     focusTarget(part)
    }
   }
  }
  invalidatePaintedView()
  viewChanged()
 }else if(mode===3)updateLesson()
 try{localStorage.setItem(zoomKey,String(locateZoom))}
 catch{note('本次已应用，浏览器未能记住倍率')}
}
zoomLabel()
function camera(){
 return {x:cx,y:cy,zoom:z,cell:z>1?scaleAt():0,anchored:anchored&&z>1||undefined}
}
function applyCamera(view){
 const valid=view&&Number.isFinite(view.x)&&Number.isFinite(view.y)&&
  view.x>=0&&view.x<=w&&view.y>=0&&view.y<=h&&Number.isFinite(view.cell)&&view.cell>0
 // New snapshots keep the same fraction of the image visible on resize.
 // Existing snapshots stored only the cell size in CSS pixels.
 const ratio=valid&&Number.isFinite(view.zoom)?view.zoom:levelAt(view?.cell)
 z=valid?Math.max(1,Math.min(54/fit,ratio)):1
 anchored=z>1&&view.anchored===true
 cx=z===1?w/2:view.x
 cy=z===1?h/2:view.y
 hover=-1
}
function home(){
 applyCamera(null)
 clearTarget()
 draw()
}
function toggleOverview(){
 if(op)return
 clearNote()
 if(z>1){
  detailView=camera()
  applyCamera(null)
 }else if(detailView){
  applyCamera(detailView)
  detailView=null
 }else return
 invalidatePaintedView()
 ui();rememberView()
}
function setMode(next){
 if(next===mode)return
 if(next!==2)resetPhysical()
 if(next!==3)setExpanded(false)
 if(mode>=2&&next<2){
  drawingView={camera:camera(),detail:detailView}
  detailView=null
  applyCamera(null)
 }else if(mode<2&&next>=2){
  applyCamera(drawingView?.camera)
  detailView=drawingView?.detail||null
  drawingView=null
 }
 hover=-1
 mode=next
 // A tool, swatch or undo can use the restored camera immediately, before
 // the next animation frame has a chance to recalculate visible cells.
 if(mode>=2)positionBoard()
}
// Extra fields are optional, so an older progress file still opens at full view.
function workspace(){
 const view=drawingView?.camera||camera()
 return {view,painting:mode===3,detail:drawingView?drawingView.detail:detailView,sel,tool,guide,solo,visibleOnly:coveredMarks?true:undefined,
  wholeSea:wholeSea||undefined,byPart:partPlan?!!partOwner:undefined,part:partOwner?st:undefined,
  focus,outside:outsideTarget||undefined,split:splitFrame||undefined,spotlight:spotlight||undefined,route:savedRoute()}
}
function restoreWorkspace(state){
 drawingView=detailView=null
 home()
 if(!state||mode!==3)return
 applyCamera(state.view)
 if(z===1&&state.detail?.cell>0&&Number.isFinite(state.detail.cell))detailView=state.detail
 if(Number.isInteger(state.sel)&&counts[st][state.sel]>0)sel=state.sel
 if(Number.isInteger(state.tool)&&state.tool>=0&&state.tool<=4)tool=state.tool
 guide=state.guide!==false
 solo=state.solo===true&&N>1
 if(tool>2||!counts[st][sel])return
 spotlight=state.spotlight===true&&tool===0&&sel===state.sel
 // A redraw may retire a colour entirely. Resume with the new recipe's
 // first unfinished colour, keeping the saved camera and placed beads.
 if(guide&&recipe&&tool===0&&Number.isInteger(state.sel)&&nums[st][state.sel]===0&&(state.focus||state.outside)){
  positionBoard()
  suggestTarget(null,null,true)
  return
 }
 focus=validTarget(state.focus)
 if(!focus)outsideTarget=validTarget(state.outside)
 if(!focus&&!outsideTarget){resumeCoveredTarget(state);return}
 if(sel===state.sel&&tool===state.tool)restoreSequence(state)
 keepCurrentInView()
}
function rememberView(){
 if(mode!==3||loading||!ready)return
 clearTimeout(viewTimer)
 viewTimer=setTimeout(commitView,300)
}
function commitView(){
 if(!viewTimer)return
 clearTimeout(viewTimer)
 viewTimer=0
 if(!op&&mode===3)save(true)
}
window.addEventListener('pagehide',commitView)
document.addEventListener('visibilitychange',()=>{if(document.hidden){endPreview();commitView()}})
function viewChanged(index=-1){
 clearBoardNote()
 hover=index
 updateLesson()
 draw()
 status()
 rememberView()
}
// On a small display the usual margins can make a large chart narrower
// than one CSS pixel per bead. Borrow only the space needed to keep each
// centre reachable after rounding the pointer to the nearest pixel.
// Give the space back gradually by 2× so detail stops keep their size.
function overviewExtra(){
 if(fit>=1.01)return 0
 // Leave 1 px on each edge and avoid ties at exactly half a pixel.
 const compact=Math.min((X-2)/w,(Y-2)/h,1.01)
 // Keep the slope positive even on tiny panes, so pinch is invertible.
 return Math.max(0,Math.min(compact-fit,fit*.75))
}
function scaleAt(level=z){
 return level*fit+(level<2?(2-level)*overviewExtra():0)
}
function levelAt(size){
 const extra=size<2*fit?overviewExtra():0
 return extra?(size-2*extra)/(fit-extra):size/fit
}
function bounds(refresh=true){
 let r=$('work').getBoundingClientRect()
 X=r.width;Y=r.height
 let dpi=Math.min(2,devicePixelRatio||1)
 // Assigning canvas dimensions clears the pixels immediately, before RAF.
 invalidatePaintedView()
 for(const surface of [cvs,$('overlay')]){
  surface.width=Math.round(X*dpi);surface.height=Math.round(Y*dpi)
  surface.getContext('2d').setTransform(dpi,0,0,dpi,0,0)
 }
 fit=Math.max(.25,Math.min((X-42)/w,(Y-36)/h))
 if(z>1)z=Math.max(1,Math.min(z,54/fit))
 if(w&&refresh){
  keepCurrentInView()
  updateLesson();status();draw()
  revealInList($('layers'),$('layers').children[st-1])
  revealInList($('colors'),paletteRevealTarget())
 }
}
// Wheel and pinch zoom should keep one bead under the pointer, even when
// one axis of the picture still fits. Allow at most the original full-view
// margin on either side. Guided jumps still centre the shorter axis.
function positionBoard(){
 scale=scaleAt()
 const inset=mode>=2&&scale>=16?30:0
 function limit(v,span,n){
  // At exactly one pixel per bead, a half-integer centre would round
  // onto the next bead. Shift the overview by half a pixel on that axis.
  if(z===1&&scale===1&&Number.isInteger((span-n)/2))return n/2+.5
  // A chart with rulers has 42 × 36 px to spare. Leave 30 px for each
  // ruler and 3 px on both sides for a frame around an edge cell.
  if(z===1)return inset?Math.min(n/2,(span/2-inset-3)/scale):n/2
  if(!anchored&&span-2*inset>=n*scale)return n/2
  const half=Math.max(0,(span/2-inset-6)/scale)
  const low=anchored?Math.min(half,n/(2*z)):half
  return Math.max(low,Math.min(n-low,v))
 }
 cx=limit(cx,X,w);cy=limit(cy,Y,h)
 L=X/2-cx*scale;T=Y/2-cy*scale
 return inset
}
// A saved stop or keyboard cursor can fall behind a ruler on a narrower
// screen. Reveal it along the affected axis, keeping the same magnification.
function keepCurrentInView(){
 if(mode!==3||z<=1||op||pinch)return
 const target=aiming()?[hover,hover]:guide&&focus
 if(!target)return
 positionBoard()
 revealRun(target)
}
function revealRun([i,j]){
 const inset=scale>=16?30:0
 function shift(start,end,span){
  if(start>=inset&&end<span)return 0
  const pad=Math.min(scale*1.5,(span-inset-(end-start))/2)
  // Keep an oversized row where it is if part of it is still visible.
  if(pad<=0)return end>=inset&&start<span?0:(start+end-inset-span)/(2*scale)
  return (start<inset?start-inset-pad:end-span+pad)/scale
 }
 const y=T+(Math.floor(i/w)+.5)*scale
 const dx=shift(L+(i%w+.5)*scale,L+(j%w+.5)*scale,X),dy=shift(y,T+(Math.floor(j/w)+.5)*scale,Y)
 if(!dx&&!dy)return false
 cx+=dx;cy+=dy
 positionBoard()
 return true
}
// Following a stroke must leave the picture still. When a frame grazes
// an edge or ruler, offer to centre only the affected axis on request.
function frameShift(){
 if(mode!==3||!guide||!focus||tool>2||z<=1||op||pinch||space||navigating!==null)return
 const [i,j]=focus,inset=scale>=16?30:0
 function shift(start,end){
  // An overly long row can't gain space without losing a visible end.
  if(Math.min(start,end)>=3||start+end<0||Math.abs(start-end)<1)return 0
  return (start-end)/2
 }
 const top=T+Math.floor(i/w)*scale
 const dx=shift(L+i%w*scale-inset,X-L-(j%w+1)*scale)
 const dy=shift(top-inset,Y-top-runRows(focus)*scale)
 if(dx||dy)return {dx:dx/scale,dy:dy/scale}
}
function updateFrameButton(){
 const button=$('bringFrame'),hidden=!frameShift()
 if(button.hidden!==hidden)button.hidden=hidden
 if(hidden)return
 const label=spotlight?'移回黄框':'移回绿框'
 const position=runPosition(focus,true)
 $('bringLabel').textContent=label
 $('bringPosition').textContent=position
 button.title=label+' · '+position+'，保持当前倍率 (C)'
 button.setAttribute('aria-label',button.title)
}
function bringFrame(){
 if(!ready||touches.size||!paintedTarget||paintedTarget!==focus)return
 const shift=frameShift()
 if(!shift)return
 const follow=aiming()
 endPreview();clearNote();invalidatePaintedView()
 cx+=shift.dx;cy+=shift.dy
 positionBoard();viewChanged()
 if(follow)inspectCell(focus[0],true)
}
$('bringFrame').onclick=bringFrame
function boundedZoom(value){
 return value<=1+1e-8?1:Math.min(Math.max(1,54/fit),value)
}
function zoom(f,x,y){
 const old=z,atPointer=x!=null&&y!=null
 const next=boundedZoom(z*f)
 if(next===1&&old>1)detailView=camera()
 z=next
 anchored=z>1&&(anchored||atPointer)
 const q=1/scaleAt(old)-1/scaleAt()
 if(atPointer){cx+=(x-X/2)*q;cy+=(y-Y/2)*q}
 if(next!==old)invalidatePaintedView()
 positionBoard()
 viewChanged(atPointer&&mode>=2?cell(x,y):-1)
}
function cell(x,y){
 let u=Math.floor((x-L)/scale),v=Math.floor((y-T)/scale)
 return u>=0&&u<w&&v>=0&&v<h&&!(mode>=2&&scale>=16&&(x<30||y<30))?u+w*v:-1
}
