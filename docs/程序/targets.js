// A target is an inclusive horizontal interval of bead indices. Skips belong
// to the current suggestion, and are always separate from placed beads.
let tour=null,outsideTarget=null,splitFrame=null
const skippedStops=[]
function clearTarget(){
 focus=tour=outsideTarget=splitFrame=paletteOrigin=null
 skippedStops.length=0
}
function containsRun(frame,run){
 return frame&&run&&run[0]>=frame[0]&&run[1]<=frame[1]
}
function validTarget(value,allowPlaced=false,color=sel){
 if(!Array.isArray(value)||value.length!==2)return null
 const [i,j]=value
 if(!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<i||j>=d.length||
    Math.floor(i/w)!==Math.floor(j/w)||tool===2&&i!==j)return null
 for(let k=i;k<=j;k++)if(d[k]!==color||!allowPlaced&&m[k])return null
 return [i,j]
}
// Save only unfinished skips. Trim empty bytes from both ends so skipping a
// short row does not add a full-board mask to every progress file.
function savedRoute(){
 const current=focus||outsideTarget
 if(!tour||!current||tour.current!==current||tour.first===current||tour.tool!==tool)return
 const bytes=new Uint8Array(Math.ceil(d.length/8))
 let start=bytes.length,end=0
 for(let i=0;i<d.length;i++)if(tour.seen[i]&&!m[i]){
  const j=i>>3
  bytes[j]|=1<<(i&7)
  start=Math.min(start,j);end=j+1
 }
 if(end)return {first:tour.first,start,bits:encode(bytes.subarray(start,end))}
}
function restoreRoute(route,current=focus||outsideTarget){
 const origin=validTarget(route?.first,true)
 if(!current||!origin||tool>2)return
 const {start,bits}=route,limit=Math.ceil(d.length/8)
 if(!Number.isInteger(start)||start<0||start>=limit||typeof bits!=='string'||
    !bits.length||bits.length>4*Math.ceil((limit-start)/3))return
 let bytes
 try{bytes=decode(bits)}catch{return}
 if(start+bytes.length>limit)return
 const seen=new Uint8Array(d.length)
 let changed=false
 for(let k=0;k<bytes.length*8;k++)if(bytes[k>>3]&(1<<(k&7))){
  const i=start*8+k
  if(d[i]!==sel)return
  if(m[i])changed=true
  seen[i]=1
 }
 for(let i=origin[0];i<=origin[1];i++)if(!seen[i])return
 if(changed){
  // The preview marks the current patch as seen. Trace its old shape
  // before removing newly filled cells that may have split it in two.
  if(tool===2&&seen[current[0]]){
   const active=[]
   fillRegion(current[0],new Uint8Array(d.length),active,seen.map(v=>!v))
   for(const i of active)seen[i]=0
  }
  for(let i=0;i<seen.length;i++)if(m[i])seen[i]=0
 }
 let first=validTarget(origin)
 // A merge may have finished the first skipped row. Keep other skipped
 // rows for the end of this pass, returning nearest the original start.
 if(!first){
  const exclude=seen.map(v=>!v)
  exclude.fill(1,current[0],current[1]+1)
  first=fitTarget(nearestRun(runsIn(0,0,w,h,exclude),origin),targetWidth(fit*locateScale()),origin)
 }
 if(first)tour={first,current,tool,seen}
}
function restoreSequence(state){
 const frame=tool===0&&validTarget(state.split,true)
 if(containsRun(frame,focus||outsideTarget))splitFrame=frame
 restoreRoute(state.route)
}
// A merged save can have new beads inside a previously valid suggestion.
// Keep any unfinished pieces together and leave offscreen ones for N.
function resumeCoveredTarget(state){
 // A hidden route can continue in the same colour. If the merge used
 // it up, wait for the user to show hints before starting another one.
 if(!guide&&sel!==state.sel||state.tool!==tool||!Number.isInteger(state.sel)||!nums[st][state.sel]||
    state.focus&&state.outside)return
 const old=validTarget(state.focus||state.outside,true,state.sel)
 if(!old)return
 if(sel===state.sel){
  restoreRoute(state.route,old)
  tour?.seen.fill(0,old[0],old[1]+1)
  const split=tool===0&&validTarget(state.split,true)
  if(tool===0)splitFrame=containsRun(split,old)?split:old
 }
 let run=remainingInFrame(old,tour?.seen)||afterFrame(old,tour?.seen)
 if(!run&&tour){run=tour.first;tour=null}
 if(!run)return
 positionBoard()
 focus=visiblePart(fitTarget(run,targetWidth(scale),old))
 if(!focus)outsideTarget=fitTarget(run,targetWidth(fit*locateScale()),old)
 const current=focus||outsideTarget
 if(!containsRun(splitFrame,current))splitFrame=null
 if(tour)tour.current=current
}
function matchesTarget(ids){
 if(!focus)return false
 const [i,j]=focus
 return tool===0?ids.every(k=>k>=i&&k<=j):tool===2&&ids.includes(i)
}
// A guided undo restores the previous frame and any deliberate skips. Never
// move a camera the user has since panned, or interfere with a free stroke.
function strokeTarget(ids,anchor){
 if(anchor!=null&&matchesTarget(ids))return currentStop()
}
function currentStop(){return {focus,split:splitFrame,route:savedRoute()}}
function restoreStrokeTarget(target){
 if(!target||!validTarget(target.focus)||visiblePart(target.focus)!==target.focus)return false
 clearTarget()
 focus=target.focus
 restoreSequence(target)
 return true
}
function runsIn(left,top,right,bottom,skip){
 const runs=[]
 for(let y=top;y<bottom;y++){
  for(let x=left;x<right;x++){
   const i=x+y*w
   if(d[i]!==sel||m[i]||skip?.[i])continue
   let j=i
   while(x+1<right&&d[j+1]===sel&&!m[j+1]&&!skip?.[j+1]){j++;x++}
   runs.push([i,j])
  }
 }
 return runs
}

// Flood filling and browsing in fill mode must agree on what one click covers.
// Browsing writes to a scratch mask, while a real stroke writes to m.
function fillRegion(i,mask,ids=[],blocked=m){
 const start=ids.length
 function add(j){mask[j]=1;ids.push(j)}
 add(i)
 for(let k=start;k<ids.length;k++){
  const v=ids[k]
  for(const j of [v-w,v+w,v%w?v-1:-1,v%w<w-1?v+1:-1]){
   if(d[j]===d[i]&&!blocked[j]&&!mask[j])add(j)
  }
 }
}

// Keep a single connected component, shared by the preview and the release.
// Crossing another cell of this area should not trigger a new flood search.
let fillCache=null
function regionAt(i){
 if(!Number.isInteger(i)||o[i]!==st||m[i])return null
 if(fillCache?.layer===o&&fillCache.mask[i])return fillCache
 const mask=new Uint8Array(d.length),ids=[]
 fillRegion(i,mask,ids)
 let left=w,right=-1,top=h,bottom=-1
 for(const k of ids){
  const x=k%w,y=Math.floor(k/w)
  left=Math.min(left,x);right=Math.max(right,x)
  top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 return fillCache={layer:o,mask,ids,left,right,top,bottom,color:d[i]}
}
function activeRegion(){
 if(mode!==3||tool!==2||space||op?.pan||pinch)return null
 if(op)return op.region?.mask[hover]?op.region:null
 return guide?regionAt(hover>=0?hover:focus?.[0]):null
}
function regionClipped(area){
 const [l,t,r,b]=visibleGrid()
 return area.left<l||area.right>=r||area.top<t||area.bottom>=b
}
function regionCount(area){
 return fmt(area.ids.length)+' 颗'+(regionClipped(area)?'（含画外）':'')
}

// Measure edge to edge, so the row directly below a long run is one cell
// away even if its centre is far away. Break ties along the row, then down.
function nearestRun(runs,from,width=w){
 const left=from?from[0]%width:cx-.5,right=from?from[1]%width:left
 const row=from?Math.floor(from[0]/width):cy-.5
 let best=null,distance=Infinity,bias=Infinity,offset=Infinity
 for(const run of runs){
  const [i,j]=run,x=i%width,end=j%width,dy=Math.floor(i/width)-row
  const dx=Math.max(0,x-right,left-end),dist=dx*dx+dy*dy
  const order=dy===0?0:dy>0?1:2
  const shift=Math.abs(x+end-left-right)
  if(dist<distance||dist===distance&&(order<bias||order===bias&&shift<=offset)){
   best=run;distance=dist;bias=order;offset=shift
  }
 }
 return best
}
// A bead is reachable when its centre is inside the canvas, clear of rulers.
function visibleGrid(){
 const inset=scale>=16?30:0
 const left=Math.max(0,Math.ceil((inset-L)/scale-.5)),top=Math.max(0,Math.ceil((inset-T)/scale-.5))
 const right=Math.min(w,Math.ceil((X-L)/scale-.5)),bottom=Math.min(h,Math.ceil((Y-T)/scale-.5))
 return [left,top,right,bottom]
}
function visiblePart(run){
 if(!scale)return null
 const [left,top,right,bottom]=visibleGrid(),y=Math.floor(run[0]/w)
 if(y<top||y>=bottom)return null
 const a=Math.max(run[0],y*w+left),b=Math.min(run[1],y*w+right-1)
 if(a>b)return null
 return a===run[0]&&b===run[1]?run:[a,b]
}
// A resize or a jump to an offscreen row can reveal only part of it.
// Release the clipped ends for later, keeping the rest of the N route.
function focusTarget(target){
 const current=focus||outsideTarget
 if(target!==current&&tour?.current===current&&containsRun(current,target)){
  tour.seen.fill(0,current[0],current[1]+1)
  tour={first:tour.first===current?target:tour.first,current:target,tool,seen:tour.seen}
 }
 focus=target;outsideTarget=null
}
function syncVisibleTarget(){
 const current=focus||outsideTarget
 if(!current)return
 const visible=visiblePart(current)
 if(visible===focus)return
 if(visible){
  // A clipped frame is still the same suggestion. Keep the sampled
  // bead as the swatch anchor for as long as it is visible.
  if(paletteOrigin?.target===current)paletteOrigin.target=visible
  focusTarget(visible)
 }else if(skippedStops.length||splitFrame||tour&&tour.first!==current){
  outsideTarget=current;focus=null
 }else suggestTarget()
 updateLesson()
}
// The next input can arrive before a zoom, N or overview is painted.
// Work from the same visible cells as a click one frame later.
function syncPendingTarget(){
 if(!raf)return
 if(scale!==z*fit||L!==X/2-cx*scale||T!==Y/2-cy*scale)positionBoard()
 syncVisibleTarget()
}
function nearbyRun(anchor,unfinished){
 if(!scale||!counts[st][sel])return null
 const visible=runsIn(...visibleGrid()),from=anchor==null?null:[anchor,anchor]
 // If a stroke started in the middle of the frame, finish its other end
 // before moving to the row above or below it.
 if(unfinished){
  const rest=visible.filter(([i,j])=>i<=unfinished[1]&&j>=unfinished[0])
   .map(([i,j])=>[Math.max(i,unfinished[0]),Math.min(j,unfinished[1])])
  if(rest.length)return fitTarget(nearestRun(rest,from),targetWidth(scale),from)
 }
 return fitTarget(nearestRun(visible,from),targetWidth(scale),from)
}
function suggestTarget(anchor,unfinished){
 clearTarget()
 if(!counts[st][sel])return
 focus=nearbyRun(anchor,unfinished)
 if(!focus){
  const from=anchor==null?null:[anchor,anchor]
  outsideTarget=fitTarget(nearestRun(runsIn(0,0,w,h),from),targetWidth(fit*locateScale()),from)
 }
}
function afterStroke(ids,anchor,before){
 endPreview()
 skippedStops.length=0
 // A hand-placed bead still advances the route when its frame is
 // hidden. Showing the guide again should pick up at the same bead.
 if(tool!==0&&tool!==2){clearTarget();return}
 if(focus&&anchor!=null&&before===sel&&counts[st][sel]){
  const [i,j]=focus
  const inside=matchesTarget(ids)
  if(tool===0&&inside&&ids.length<j-i+1){
   const original=splitFrame||focus
   const previous=tour?.current===focus?tour:null
   suggestTarget(anchor,focus)
   if(containsRun(original,focus))splitFrame=original
   // A run can take several strokes. Keep deliberate N skips, but release
   // the unfinished pieces of the old frame so they remain reachable.
   if(focus&&previous&&previous.first!==previous.current){
    previous.seen.fill(0,i,j+1)
    tour={first:previous.first,current:focus,tool,seen:previous.seen}
   }
   // Describe only the next visible piece. A dab in the middle can
   // leave two ends, and D will fill just the one inside the new frame.
   if(splitFrame)return (focus[0]>anchor?'向右':'向左')+'接 '+(focus[1]-focus[0]+1)+' 颗'
   return
  }
  // Completing the suggested run in either direction should give the same
  // result as N. Freehand strokes still start a fresh search at the pointer.
  if(inside){
   const plan=nextTarget()
   if(!plan.only){
    // Never pull the camera away from the pointer. Keep an offscreen stop
    // for the next N instead of silently substituting a different row.
    focus=visiblePart(plan.next)
    if(!focus)outsideTarget=plan.next
    advanceTour(plan,true)
    // The following preview will have a different direction. Report
    // the step we just took, using the very same reason N previewed.
    return plan.reason+' '+plan.arrow
   }
  }
 }
 suggestTarget(anchor)
}
function targetWidth(sc){
 if(tool===2)return 1
 if(sc===fit)return w
 return w*sc+(sc>=16?60:0)<=X?w:Math.max(1,Math.floor((X-76)/sc))
}
// Keep the portion nearest the hand visible. Unseen ends of a long row stay
// available in this same tour, even when the first frame was clipped by a pan.
function fitTarget(run,limit,from){
 if(!run||run[1]-run[0]<limit)return run
 const x=from?(from[0]%w+from[1]%w)/2:cx-.5
 const a=Math.max(run[0],Math.min(run[1]-limit+1,run[0]-run[0]%w+Math.round(x-(limit-1)/2)))
 return [a,a+limit-1]
}
function closestTarget(sc=scale){
 const run=outsideTarget||nearestRun(runsIn(0,0,w,h))
 return fitTarget(run,targetWidth(sc),outsideTarget)
}
function arrowFor(dx,dy){
 return ['→','↘','↓','↙','←','↖','↑','↗'][(8+Math.round(Math.atan2(dy,dx)*4/Math.PI))%8]
}
function directionTo([i,j]){
 return arrowFor((i%w+j%w+1)/2-cx,Math.floor(i/w)+.5-cy)
}
function runDirection([i,j],[a,b]){
 const dy=Math.floor(a/w)-Math.floor(i/w)
 const gap=Math.max(0,a%w-j%w)-Math.max(0,i%w-b%w)
 // Two runs can touch at the very end of a long row. If the destination
 // misses its middle five cells, point toward that end as well as the row.
 const mid=(i%w+j%w)/2
 const side=Math.max(0,a%w-mid)-Math.max(0,mid-b%w)
 const dx=!gap&&Math.abs(side)>=3?Math.sign(side)*Math.min(Math.abs(side),Math.abs(dy)):gap
 return {dx,dy,touching:Math.abs(gap)+Math.abs(dy)===1,distance:Math.hypot(gap,dy)}
}
function remainingInFrame(from,seen){
 if(tool!==0||!containsRun(splitFrame,from))return null
 const [a,b]=splitFrame,y=Math.floor(a/w)
 return nearestRun(runsIn(a%w,y,b%w+1,y+1,seen),from)
}
function afterFrame(from,seen){
 const runs=runsIn(0,0,w,h,seen),near=nearestRun(runs,from)
 if(!near||tool!==0||!containsRun(splitFrame,from))return near
 // Finishing a row in several strokes should still lead to its original
 // neighbour. Allow two extra cells, the radius of the 5 × 5 detail.
 // On long rows stay by the hand instead of crossing the whole picture.
 const original=nearestRun(runs,splitFrame)
 if(original===near)return near
 return runDirection(from,original).distance<=runDirection(from,near).distance+2?original:near
}
function nextTarget(){
 const limit=targetWidth(fit*locateScale())
 if(!tour||tour.current!==focus||tour.tool!==tool){
  tour={first:focus,current:focus,tool,seen:new Uint8Array(d.length)}
 }
 // Refit a preview after a zoom change without forgetting visited cells.
 if(tour.next&&tour.limit===limit)return tour
 tour.limit=limit
 const [i,j]=focus
 if(tool===2)fillRegion(i,tour.seen)
 else tour.seen.fill(1,i,j+1)
 // Starting in the middle can leave two or more pieces. Finish the frame
 // the user actually saw, without dragging in distant parts of a long row.
 const rest=remainingInFrame(focus,tour.seen)
 const next=rest||afterFrame(focus,tour.seen)
 if(!next){
  tour.only=tour.first===focus
  tour.next=fitTarget(tour.first,limit,tour.first)
  tour.arrow=tour.only?'◎':'↺'
  tour.reason=tour.only?(tool===2?'只剩这一块':'只剩这一段'):'回到本轮第一处'
  tour.wrap=true
 }else{
  tour.next=fitTarget(next,limit,focus)
  const {dx,dy,touching}=runDirection(focus,tour.next)
  // The next row may touch the part already filled, a few columns
  // away from this end. Its arrow must still point up or down.
  const adjacent=touching||containsRun(splitFrame,focus)&&runDirection(splitFrame,tour.next).touching
  tour.arrow=arrowFor(adjacent&&dy?Math.sign(dx):dx,dy)
  if(rest)tour.reason='接完这一段'
  else if(tool===2)tour.reason='最近一块'
  else if(!adjacent)tour.reason='最近同色'
  else tour.reason=!dy?'接着这一行':dy>0?'接下一行':'接上一行'
 }
 return tour
}
function advanceTour(plan,placed){
 if(!containsRun(splitFrame,focus||outsideTarget))splitFrame=null
 // A completed first stop cannot be the next wrap destination. If the user
 // skipped earlier stops, keep them skipped until this pass is finished.
 if(plan.wrap||placed&&plan.first===plan.current)tour=null
 else{plan.current=focus||outsideTarget;plan.next=null}
}
function updateStart(remaining,color){
 const button=$('start'),place=$('place')
 const text=$('startLabel'),direction=$('startDirection')
 const back=$('previousSpot'),last=skippedStops.at(-1)
 back.hidden=!last||mode!==3||!guide||!remaining
 if(!back.hidden){
  const i=returnFrame(last)[0]
  back.title='回到第 '+(Math.floor(i/w)+1)+' 行，第 '+(i%w+1)+' 列 (Shift+N)'
 }
 place.hidden=mode!==3||!remaining||tool!==0||!guide
 place.disabled=!focus
 if(!place.hidden){
  const count=focus?focus[1]-focus[0]+1:0
  place.textContent=count?'拼 '+count+' 颗':'拼这段'
  place.title=count?'拼好'+(spotlight?'黄框':'绿框')+'中的 '+count+' 颗 '+P[sel][0]+' (D)':'按 N 定位后再拼这段'
  place.setAttribute('aria-label',place.title)
 }
 if(!remaining){
  const next=nextOpenLayer()
  text.textContent=next?(filled[next]?'继续':'开始')+'第 '+pad(next)+' 层':'欣赏我的作品'
  direction.textContent=!next?'✓':next<st?'↺':'→'
  button.title=next?text.textContent+' · '+lessons[next][0]+' (N)':'回看已拼作品 (N)'
 }else if(mode!==3){
  text.textContent=(filled[st]?'继续拼':'开始拼')+'　'+color
  direction.textContent='→'
  button.title='定位到待拼格 (N)'
 }else{
  const plan=guide&&focus&&tool<=2?nextTarget():null
  const label=plan?.only?'定位此处':plan?.wrap?'回到首处':tool===2?'定位下一块':place.hidden?'定位下一处':'下一处'
  const stop=plan?.next||(outsideTarget&&closestTarget(fit*locateScale()))
  // Leave the arrow visible on narrow toolbars, even with three-letter codes.
  const code=!place.hidden&&plan?.wrap?'':' '+P[sel][0]
  text.textContent=label+code
  direction.textContent=plan?.arrow||(stop?directionTo(stop):'◎')
  const target=stop?'第 '+(Math.floor(stop[0]/w)+1)+' 行，第 '+(stop[0]%w+1)+' 列':
   focus?'回到当前提示':'从视野中心就近找'
  const reason=plan?plan.reason+' · ':''
  button.title=target+' (N) · '+reason+(tool===2?'每块只停一次':'先接同一行，再找相邻行，接不上就找最近的同色格')
 }
}
function showTarget(target,keepView=false){
 focusTarget(target)
 hover=-1
 const [i,j]=target,y=Math.floor(i/w)
 // Keep the picture still when the whole next frame already fits comfortably.
 if(keepView){
  const s=z*fit,pad=s>=16?38:8
  const x1=X/2+(i%w-cx)*s,x2=X/2+(j%w+1-cx)*s,top=Y/2+(y-cy)*s
  if(x1>=pad&&x2<=X-pad&&top>=pad&&top+s<=Y-pad)return
 }
 anchored=false
 cx=i%w+(j-i+1)/2
 cy=y+.5
}
// Backtrack N independently of Ctrl+Z. A drawing action, a new colour or a
// manual search starts a new route. Older visits need no copy of the artwork.
function sameViewport(stop){return stop.X===X&&stop.Y===Y&&stop.z===z}
function returnFrame(stop){
 return sameViewport(stop)?stop.focus:fitTarget(stop.focus,targetWidth(z*fit),stop.focus)
}
function previousSpot(){
 if(!ready||mode!==3||!guide||op||touches.size||navigating!==null)return
 endPreview()
 const stop=skippedStops.pop()
 if(!stop)return
 if(!validTarget(stop.focus)||tool!==stop.tool){skippedStops.length=0;updateLesson();return}
 const target=returnFrame(stop)
 tour=outsideTarget=splitFrame=null
 if(sameViewport(stop)){
  cx=stop.cx;cy=stop.cy;anchored=stop.anchored;focus=target;hover=-1
 }else{
  // A rapid N then Shift+N can arrive before the zoomed view has
  // reached the board edge. Test visibility against the clamped camera.
  positionBoard()
  showTarget(target,true)
 }
 restoreSequence(stop)
 if(tour&&target!==stop.focus)tour.seen.fill(0,stop.focus[0],stop.focus[1]+1)
 boardNote('已返回 · '+(Math.floor(focus[0]/w)+1)+' 行 '+(focus[0]%w+1)+' 列')
 ui();rememberView()
}
$('outside').onclick=()=>{
 if(op||!showingMatches())return
 const target=closestTarget()
 if(!target)return
 showTarget(target)
 clearNote();viewChanged()
}
function startTarget(first){
 const level=locateScale(),sc=fit*level
 if(first){
  // Start at the opening stroke of a new lesson, not its middle.
  const [i,j]=runsIn(0,0,w,h)[0]
  showTarget([i,Math.min(j,i+targetWidth(sc)-1)])
 }else showTarget(focus?fitTarget(focus,targetWidth(sc),focus):closestTarget(sc))
 z=level
}
function locate(){
 if(op||touches.size||navigating!==null)return
 endPreview()
 if(filled[st]===steps[st]){
  const next=nextOpenLayer()
  if(next)stage(next,true)
  else openReview()
  return
 }
 if(!counts[st][sel]){pick();clearTarget()}
 if(mode===3&&guide&&(focus||outsideTarget))syncPendingTarget()
 const start=mode===1&&!filled[st]&&!focus
 const advance=mode===3&&guide&&focus&&tool<=2
 setMode(3);guide=true
 if(tool>=3)tool=0
 clearNote()
 if(advance){
  // Keep the chosen zoom verbatim. Multiplying by fit and dividing it
  // back can change 1.6 to 1.6000000000000003, making the back button
  // mistake a stationary viewport for a resize and crop the old frame.
  const level=locateScale()
  const plan=nextTarget()
  if(!plan.only){
   skippedStops.push({...currentStop(),tool,cx,cy,z,X,Y,anchored})
   if(skippedStops.length>300)skippedStops.shift()
  }
  showTarget(plan.next,Math.abs(level-z)*fit<1e-6)
  boardNote(plan.reason+' · '+(Math.floor(focus[0]/w)+1)+' 行 '+(focus[0]%w+1)+' 列')
  advanceTour(plan,false)
  z=level
 }else startTarget(start)
 ui();rememberView()
}
