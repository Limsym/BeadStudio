// Endpoints are inclusive and ordered left-to-right or top-to-bottom.
// Their flat index range includes unrelated cells for a vertical stroke.
function verticalRun([i,j]){return i!==j&&i%w===j%w}
function runStep(run){return verticalRun(run)?w:1}
function runCount(run){return (run[1]-run[0])/runStep(run)+1}
function runCols([a,b]){return b%w-a%w+1}
function runRows([a,b]){return Math.floor(b/w)-Math.floor(a/w)+1}
function runMiddle(run){return run[0]+Math.floor((runCount(run)-1)/2)*runStep(run)}
function inRun(run,k){return k>=run[0]&&k<=run[1]&&(k-run[0])%runStep(run)===0}
function markRun(mask,run,value){
 if(!verticalRun(run))mask.fill(value,run[0],run[1]+1)
 else for(let k=run[0];k<=run[1];k+=w)mask[k]=value
}
function runPosition([i,j],compact=false,sep=' '){
 const range=(a,b)=>a===b?a+1:(a+1)+'–'+(b+1)
 const rows=range(Math.floor(i/w),Math.floor(j/w)),cols=range(i%w,j%w)
 return compact?rows+'行 '+cols+'列':rows+' 行'+sep+cols+' 列'
}
function guidedAxes(){return tool===0&&(seasideBoard()||!!recipe)}
let tour=null,outsideTarget=null,splitFrame=null
const skippedStops=[]
function clearTarget(){
 focus=tour=outsideTarget=splitFrame=paletteOrigin=null
 skippedStops.length=0
}
function containsRun(frame,run){
 return frame&&run&&inRun(frame,run[0])&&inRun(frame,run[1])
}
function validTarget(value,allowPlaced=false,color=sel){
 if(!Array.isArray(value)||value.length!==2)return null
 const [i,j]=value
 if(!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<i||j>=d.length||tool===2&&i!==j)return null
 if(Math.floor(i/w)!==Math.floor(j/w)&&!(guidedAxes()&&verticalRun(value)))return null
 for(let k=i;k<=j;k+=runStep(value))if(d[k]!==color||!allowPlaced&&m[k])return null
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
 for(let i=origin[0];i<=origin[1];i+=runStep(origin))if(!seen[i])return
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
  markRun(exclude,current,1)
  first=fitTarget(nearestRun(strokeRuns(0,0,w,h,exclude),origin),scaleAt(locateScale()),origin)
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
  if(tour)markRun(tour.seen,old,0)
  const split=tool===0&&validTarget(state.split,true)
  if(tool===0)splitFrame=containsRun(split,old)?split:old
 }
 let run=remainingInFrame(old,tour?.seen)||afterFrame(old,tour?.seen)
 if(!run&&tour){run=tour.first;tour=null}
 if(!run)return
 positionBoard()
 focus=visiblePart(fitTarget(run,scale,old))
 if(!focus)outsideTarget=fitTarget(run,scaleAt(locateScale()),old)
 const current=focus||outsideTarget
 if(!containsRun(splitFrame,current))splitFrame=null
 if(tour)tour.current=current
}
function matchesTarget(ids){
 if(!focus)return false
 const i=focus[0]
 return tool===0?ids.every(k=>inRun(focus,k)):tool===2&&ids.includes(i)
}
// A guided undo restores the previous frame and any deliberate skips. Never
// move a camera the user has since panned, or interfere with a free stroke.
function strokeTarget(ids,anchor){
 if(anchor!=null&&matchesTarget(ids))return currentStop()
}
function currentStop(){return {focus,outside:outsideTarget||undefined,split:splitFrame,route:savedRoute()}}
function restoreStrokeTarget(target){
 if(!target)return false
 if(target.focus){
  if(!validTarget(target.focus)||visiblePart(target.focus)!==target.focus)return false
 }else if(target.outside){
  if(!validTarget(target.outside))return false
 }else return false
 clearTarget()
 if(target.focus)focus=target.focus
 else outsideTarget=target.outside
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

// One extra pass over the remaining cells, even on the 128 × 192 board.
// A vertical stroke of n cells joins n-1 pairs, but removing those cells
// may break horizontal pairs. Keep it only when the total stroke count
// drops. A narrow post can be several columns thick: try its outer
// edge first to expose the next column. Reject a more costly partition.
function compactRuns(rows){
 const mask=new Uint8Array(d.length),widths=new Uint8Array(d.length),runs=[]
 for(const [a,b] of rows){
  mask.fill(1,a,b+1)
  widths.fill(b-a+1,a,b+1)
 }
 for(const [a,b] of rows)for(let i=a;i<=b;i++){
  if(mask[i-w]||!mask[i+w])continue
  const x=i%w
  // Two adjacent columns may only pay off together. Keep both ends
  // aligned so an overhanging crossbar (e.g. a sword) stays intact.
  let paired=x<w-1&&!mask[i-w+1]
  let end=i,cuts=0,area=0
  for(let j=i;mask[j];j+=w){
   if(x&&mask[j-1]===1)cuts++
   if(x<w-1&&mask[j+1]===1)cuts++
   if(widths[j]!==2||mask[j+1]!==1)paired=false
   area+=widths[j]
   end=j
  }
  const n=(end-i)/w+1
  const narrow=n>=5&&n>2*area/n&&cuts<=n+1
  if(n-1>cuts||narrow||paired&&n>=3&&!mask[end+w+1]){
   markRun(mask,[i,end],2)
   runs.push([i,end])
  }
 }
 if(!runs.length)return rows
 for(const [a,b] of rows)for(let i=a;i<=b;i++){
  if(mask[i]!==1)continue
  let j=i
  while(j<b&&mask[j+1]===1)j++
  runs.push([i,j]);i=j
 }
 // Row-major order keeps a fresh start and distance ties predictable.
 if(runs.length>=rows.length)return rows
 return runs.sort((a,b)=>a[0]-b[0])
}

// Case 001. Only the numbered badges have hand-drawn stroke boundaries.
function smallWhaleGuide(){
 return tool===0&&workID==='deepseek-abyssal-light@1'&&!!stepNumbers&&(key==='16x16'||key==='32x32'||key==='48x48')
}
const whale16Eye=8*16+7
function whale16Axis(code,x,y){
 // Short horizontal steps round off the forehead, jaw and lower fin.
 if(code==='C')return x>=12&&y>=5&&y<13?w:1
 if(code==='07'||code==='08'&&y===3||code==='09'&&y>=12)return 1
 return w
}
function whale16Region(i){
 const x=i%w,y=Math.floor(i/w)
 if(y<3||y===3&&x>=13)return 'sky'
 if(y>=14)return 'floor'
 if(x>=12||y===13&&x>=8)return 'right'
 return x<8?'belly':'centre'
}
// The 48-cell halo has a break by the flukes and a wider opening
// at the whale's head. Traverse the inner arc from the head, then
// return along the outer arc. The solid outer rim has just one lap.
function haloBand(code){
 return ['S','Q','M','G'].includes(code)
}
function haloPosition([i,j]){
 const x=(i%w+j%w-w+1)/2,y=(Math.floor(i/w)+Math.floor(j/w)-w+1)/2
 const inner=x*x+y*y<18*18
 const turn=(Math.atan2(y,x)+Math.PI)/(2*Math.PI)
 return inner?turn:2-turn
}
function haloNext(runs,from){
 const start=haloPosition(from)
 let best=null,distance=Infinity
 for(const run of runs){
  const delta=(haloPosition(run)-start+2)%2
  if(delta<distance){best=run;distance=delta}
 }
 return best
}
function badge48Next(runs,from){
 const code=P[sel][0]
 if(haloBand(code)||code==='C')return haloNext(runs,from)
 // The bright arcs share beads with the whale and stars. Finish each
 // motif before jumping to the next one of the same material.
 if(runs.length&&['Z','02','03'].includes(code)){
  const part=([i])=>{
   const x=i%w,y=Math.floor(i/w)
   if(code==='Z')return x<21?0:x>=36||y>=35?2:1
   if(code==='03')return x<10?2:x>=42||y<=11?0:1
   return x<10&&y<25?1:x<25?0:2
  }
  const group=Math.min(...runs.map(part))
  runs=runs.filter(r=>part(r)===group)
 }
 return nearestRun(runs,from)
}
function whaleRuns(left,top,right,bottom,skip){
 const code=P[sel][0],background=code==='C',runs=[]
 const open=i=>d[i]===sel&&!m[i]&&!skip?.[i]
 // Below the tail, the outer edge spans rows 10–28. If the player has
 // traced it first, keep three edge columns and sweep the interior in rows.
 let rightBand=29
 if(w===32&&background)for(let y=9;y<28;y++){
  if(open(y*w+w-1)){rightBand=24;break}
 }
 function axis(x,y){
  if(w===48){
   if(code==='07')return x<11?w:1
   return Math.abs(x-23.5)>Math.abs(y-23.5)?w:1
  }
  if(w===16)return whale16Axis(code,x,y)
  if(!background)return w
  return y>=8&&y<28&&(x<2||x>=rightBand)?w:1
 }
 for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
  const i=y*w+x
  if(!open(i))continue
  const step=axis(x,y),dx=step===1?1:0,dy=1-dx
  if(x-dx>=left&&y-dy>=top&&axis(x-dx,y-dy)===step&&open(i-step))continue
  let j=i
  for(let u=x+dx,v=y+dy;u<right&&v<bottom&&axis(u,v)===step&&open(j+step);u+=dx,v+=dy)j+=step
  runs.push([i,j])
 }
 return runs
}
function whaleNext(runs,from){
 if(w===48)return badge48Next(runs,from)
 const [a,b]=from
 if(P[sel][0]==='C'){
  if(w===16){
   // Follow the current pocket of background. The eye is the last
   // suggestion, but the player may still place it or skip to it with N.
   if(runs.length>1)runs=runs.filter(([i])=>i!==whale16Eye)
   const region=whale16Region(a),local=runs.filter(([i])=>whale16Region(i)===region)
   if(local.length)runs=local
  }
  // Edge distance makes every fragment below a long row equally close.
  // Follow aligned rows across the open background before changing sides.
  const x=a%w+b%w,y=Math.floor(a/w)+Math.floor(b/w)
  let best=null,distance=Infinity
  for(const run of runs){
   const [i,j]=run
   const gap=Math.hypot(i%w+j%w-x,Math.floor(i/w)+Math.floor(j/w)-y)
   if(gap<distance){best=run;distance=gap}
  }
  return best
 }
 // At a fork in the tail, two short runs can both touch the last column.
 // Finish the longer parallel stroke before the isolated tip.
 if(verticalRun(from)){
  const adjacent=runs.filter(([i,j])=>Math.abs(i%w-a%w)===1&&
   Math.floor(i/w)>=Math.floor(a/w)&&Math.floor(j/w)<=Math.floor(b/w))
  if(adjacent.length>1)return adjacent.reduce((p,q)=>runCount(p)>=runCount(q)?p:q)
 }
 return nearestRun(runs,from)
}

// On the starter's small field reserve long strokes first so
// approaching a ponytail from the side won't slice it into short rows.
// Rebuild from real gaps after freehand edits, viewport changes or N skips.
function strokeRuns(left,top,right,bottom,skip){
 if(!guidedAxes())return runsIn(left,top,right,bottom,skip)
 if(smallWhaleGuide()&&(w!==48||haloBand(P[sel][0])||['07','C'].includes(P[sel][0])))return whaleRuns(left,top,right,bottom,skip)
 if(!mintBoard())return compactRuns(runsIn(left,top,right,bottom,skip))
 const open=d.map((c,i)=>c===sel&&!m[i]&&!skip?.[i]&&i%w>=left&&i%w<right&&
  Math.floor(i/w)>=top&&Math.floor(i/w)<bottom)
 const runs=[]
 while(true){
  let best=null,length=1
  for(const step of [1,w]){
   for(let i=0;i<open.length;i++){
    if(!open[i]||open[i-step]&&(step===w||i%w))continue
    let j=i
    while(open[j+step]&&(step===w||j%w<w-1))j+=step
    const n=(j-i)/step+1
    if(n>length){best=[i,j];length=n}
   }
  }
  if(!best)break
  runs.push(best);markRun(open,best,0)
 }
 open.forEach((v,i)=>{if(v)runs.push([i,i])})
 return runs
}
function openingRun(runs){
 if(!guidedAxes())return
 if(seasideBoard())return seasideOpening(runs)
 for(const cell of recipe[recipeIndex()].starts){
  const run=runs.find(r=>inRun(r,cell))
  if(run)return run
 }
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
 const row=from?Math.floor(from[0]/width):cy-.5,bottom=from?Math.floor(from[1]/width):row
 let best=null,distance=Infinity,bias=Infinity,offset=Infinity
 for(const run of runs){
  const [i,j]=run,x=i%width,end=j%width
  const dy=Math.max(0,Math.floor(i/width)-bottom)-Math.max(0,row-Math.floor(j/width))
  const dx=Math.max(0,x-right,left-end),dist=dx*dx+dy*dy
  const order=dy===0?0:dy>0?1:2
  const shift=Math.abs(x+end-left-right)+(bottom===row?0:Math.abs(Math.floor(i/width)+Math.floor(j/width)-row-bottom))
  if(dist<distance||dist===distance&&(order<bias||order===bias&&shift<=offset)){
   best=run;distance=dist;bias=order;offset=shift
  }
 }
 return best
}
// A bead is reachable when its centre is inside the canvas, clear of rulers.
function rulerInset(sc){return sc>=16?30:0}
function visibleGrid(){
 const inset=rulerInset(scale)
 const left=Math.max(0,Math.ceil((inset-L)/scale-.5)),top=Math.max(0,Math.ceil((inset-T)/scale-.5))
 const right=Math.min(w,Math.ceil((X-L)/scale-.5)),bottom=Math.min(h,Math.ceil((Y-T)/scale-.5))
 return [left,top,right,bottom]
}
function visiblePart(run){
 if(!scale)return null
 const [left,top,right,bottom]=visibleGrid(),y=Math.floor(run[0]/w)
 if(verticalRun(run)){
  const x=run[0]%w
  if(x<left||x>=right)return null
  const a=Math.max(run[0],top*w+x),b=Math.min(run[1],(bottom-1)*w+x)
  return a>b?null:a===run[0]&&b===run[1]?run:[a,b]
 }
 if(y<top||y>=bottom)return null
 const a=Math.max(run[0],y*w+left),b=Math.min(run[1],y*w+right-1)
 if(a>b)return null
 return a===run[0]&&b===run[1]?run:[a,b]
}
// A zoom or resize can hide both ends of a suggested stroke. Keep the
// widest frame we actually offered, even when the visible part is one bead.
function keepClippedFrame(frame,part){
 if(guidedAxes()&&part&&part!==frame&&containsRun(frame,part)&&!containsRun(splitFrame,frame))splitFrame=frame
}
// Unmark hidden ends so a deliberate skip visits only the visible part.
function focusTarget(target){
 const current=focus||outsideTarget
 if(target!==current&&tour?.current===current&&containsRun(current,target)){
  markRun(tour.seen,current,0)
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
  keepClippedFrame(current,visible)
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
 if(scale!==scaleAt()||L!==X/2-cx*scale||T!==Y/2-cy*scale)positionBoard()
 syncVisibleTarget()
}
function piecesOf(frame,seen){
 const parts=[],step=runStep(frame)
 for(let i=frame[0];i<=frame[1];i+=step){
  if(m[i]||seen?.[i]||d[i]!==sel)continue
  let j=i
  while(j+step<=frame[1]&&!m[j+step]&&!seen?.[j+step]&&d[j+step]===sel)j+=step
  parts.push([i,j]);i=j
 }
 return parts
}
function nearbyRun(anchor,unfinished,opening=false){
 if(!scale||!counts[st][sel])return null
 const from=anchor==null?null:[anchor,anchor]
 if(unfinished){
  const rest=piecesOf(unfinished).map(visiblePart).filter(Boolean)
  if(rest.length)return fitTarget(nearestRun(rest,from),scale,from)
 }
 const visible=strokeRuns(...visibleGrid())
 // A freehand start in another column signals where to continue. Avoid
 // pulling the frame sideways when the rest of that column is in reach.
 if(smallWhaleGuide()&&!opening&&anchor!=null&&m[anchor]){
  const column=visible.filter(r=>verticalRun(r)&&(r[0]===anchor+w||r[1]===anchor-w))
  if(column.length)return fitTarget(nearestRun(column,from),scale,from)
 }
 const first=opening&&openingRun(visible)
 return fitTarget(first||nearestRun(visible,from),scale,from)
}
function suggestTarget(anchor,unfinished,opening=false){
 clearTarget()
 if(!counts[st][sel])return
 focus=nearbyRun(anchor,unfinished,opening)
 if(!focus){
  const from=anchor==null?null:[anchor,anchor],runs=strokeRuns(0,0,w,h)
  outsideTarget=fitTarget(opening&&openingRun(runs)||nearestRun(runs,from),scaleAt(locateScale()),from)
 }
}
function afterStroke(ids,anchor,before){
 endPreview()
 skippedStops.length=0
 // A hand-placed bead still advances the route when its frame is
 // hidden. Showing the guide again should pick up at the same bead.
 if(tool!==0&&tool!==2){clearTarget();return}
 if(focus&&anchor!=null&&before===sel&&counts[st][sel]){
  const inside=matchesTarget(ids)
  if(tool===0&&inside&&ids.length<runCount(focus)){
   const current=focus,original=splitFrame||current
   const previous=tour?.current===focus?tour:null
   suggestTarget(anchor,focus)
   if(containsRun(original,focus))splitFrame=original
   // A run can take several strokes. Keep deliberate N skips, but release
   // the unfinished pieces of the old frame so they remain reachable.
   if(focus&&previous&&previous.first!==previous.current){
    markRun(previous.seen,current,0)
    tour={first:previous.first,current:focus,tool,seen:previous.seen}
   }
   // Describe only the next visible piece. A dab in the middle can
   // leave two ends, and D will fill just the one inside the new frame.
   if(splitFrame){
    const forward=focus[0]>anchor
    const direction=verticalRun(splitFrame)?forward?'向下':'向上':forward?'向右':'向左'
    return direction+'接 '+runCount(focus)+' 颗'
   }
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
    keepClippedFrame(plan.next,focus)
    if(!focus)outsideTarget=plan.next
    advanceTour(plan,true)
    // The following preview will have a different direction. Report
    // the step we just took, using the very same reason N previewed.
    return plan.reason+' '+plan.arrow
   }
  }
 }
 suggestTarget(anchor,null,before!==sel&&counts[st][sel]===nums[st][sel])
}
function targetWidth(sc,vertical=false,continuing=false){
 if(tool===2)return 1
 const size=vertical?h:w,span=vertical?Y:X,inset=rulerInset(sc)
 if(sc===scaleAt(1)||size*sc+2*inset<=span)return size
 // Only the leading edge has a ruler. Leave 3 px at either end, then
 // round to the nearest bead: even rounding up keeps both centres clear.
 if(continuing)return Math.max(1,Math.round((span-inset-6)/sc))
 return Math.max(1,Math.floor((span-76)/sc))
}
// Limit a run along its own axis, keeping the end nearest the hand.
function fitTarget(run,sc,from){
 if(!run)return run
 const continuing=guidedAxes()&&containsRun(splitFrame,run)
 const vertical=verticalRun(run),limit=targetWidth(sc,vertical,continuing),step=runStep(run)
 if(runCount(run)<=limit)return run
 const axis=i=>vertical?Math.floor(i/w):i%w
 const mid=from?(axis(from[0])+axis(from[1]))/2:(vertical?cy:cx)-.5
 const start=Math.max(axis(run[0]),Math.min(axis(run[1])-limit+1,Math.round(mid-(limit-1)/2)))
 const a=run[0]+(start-axis(run[0]))*step
 return [a,a+(limit-1)*step]
}
function closestTarget(sc=scale){
 const run=outsideTarget||nearestRun(strokeRuns(0,0,w,h))
 return fitTarget(run,sc,outsideTarget)
}
function arrowFor(dx,dy){
 return ['→','↘','↓','↙','←','↖','↑','↗'][(8+Math.round(Math.atan2(dy,dx)*4/Math.PI))%8]
}
function directionTo([i,j]){
 return arrowFor((i%w+j%w+1)/2-cx,(Math.floor(i/w)+Math.floor(j/w)+1)/2-cy)
}
function runDirection([i,j],[a,b]){
 const top=Math.floor(i/w),bottom=Math.floor(j/w),start=Math.floor(a/w),end=Math.floor(b/w)
 const dy=Math.max(0,start-bottom)-Math.max(0,top-end)
 const gap=Math.max(0,a%w-j%w)-Math.max(0,i%w-b%w)
 // Two runs can touch at the very end of a long row. If the destination
 // misses its middle five cells, point toward that end as well as the row.
 const mid=(i%w+j%w)/2
 const side=Math.max(0,a%w-mid)-Math.max(0,mid-b%w)
 const dx=!gap&&Math.abs(side)>=3?Math.sign(side)*Math.min(Math.abs(side),Math.abs(dy)):gap
 const center=(top+bottom)/2,offset=Math.max(0,start-center)-Math.max(0,center-end)
 const y=!dy&&Math.abs(offset)>=3?Math.sign(offset)*Math.min(Math.abs(offset),Math.abs(gap)):dy
 return {dx,dy:y,touching:Math.abs(gap)+Math.abs(dy)===1,distance:Math.hypot(gap,dy)}
}
function remainingInFrame(from,seen){
 if(tool!==0||!containsRun(splitFrame,from))return null
 return nearestRun(piecesOf(splitFrame,seen),from)
}
// A nearby hair ornament is closer than the other eye. Keep a pair or
// a lock of hair together, even when already placed beads divide it.
function mintPart(i){
 const x=i%w+1,y=Math.floor(i/w)+1
 if(P[sel][0]==='A'&&(x===7||x===11)&&(y===8||y===9))return '眼睛'
 if(P[sel][0]!=='C'||y>=13)return ''
 return x<=3?'左马尾':x>=15?'右马尾':'刘海'
}
function afterFrame(from,seen){
 let runs=strokeRuns(0,0,w,h,seen)
 if(smallWhaleGuide())return whaleNext(runs,containsRun(splitFrame,from)?splitFrame:from)
 if(tool===0&&seasideBoard()){
  const part=seasidePart(from[0])
  if(part){
   const same=runs.filter(r=>seasidePart(r[0])===part)
   if(same.length)runs=same
  }
 }else if(tool===0&&mintBoard()){
  const part=mintPart(from[0])
  if(part){
   const same=runs.filter(r=>mintPart(r[0])===part)
   if(same.length)runs=same
   else if(part.endsWith('马尾')){
    const other=runs.filter(r=>mintPart(r[0]).endsWith('马尾'))
    if(other.length)runs=other
   }
  }
 }
 const near=nearestRun(runs,from)
 if(!near||tool!==0||!containsRun(splitFrame,from))return near
 // Finishing a row in several strokes should still lead to its original
 // neighbour. Allow two extra cells, the radius of the 5 × 5 detail.
 // On long rows stay by the hand instead of crossing the whole picture.
 const original=nearestRun(runs,splitFrame)
 if(original===near)return near
 return runDirection(from,original).distance<=runDirection(from,near).distance+2?original:near
}
function nextTarget(){
 const sc=scaleAt(locateScale())
 const limit=[targetWidth(sc),targetWidth(sc,true),splitFrame&&targetWidth(sc,verticalRun(splitFrame),true)].join(':')
 if(!tour||tour.current!==focus||tour.tool!==tool){
  tour={first:focus,current:focus,tool,seen:new Uint8Array(d.length)}
 }
 // Refit a preview after a zoom change without forgetting visited cells.
 if(tour.next&&tour.limit===limit)return tour
 tour.limit=limit
 const i=focus[0]
 if(tool===2)fillRegion(i,tour.seen)
 else markRun(tour.seen,focus,1)
 // Starting in the middle can leave two or more pieces. Finish the frame
 // the user actually saw, without dragging in distant parts of a long row.
 const rest=remainingInFrame(focus,tour.seen)
 const next=rest||afterFrame(focus,tour.seen)
 if(!next){
  tour.only=tour.first===focus
  tour.next=fitTarget(tour.first,sc,tour.first)
  tour.arrow=tour.only?'◎':'↺'
  tour.reason=tour.only?(tool===2?'只剩这一块':'只剩这一段'):'回到本轮第一处'
  tour.wrap=true
 }else{
  tour.next=fitTarget(next,sc,focus)
  const {dx,dy,touching}=runDirection(focus,tour.next)
  // The next row may touch the part already filled, a few columns
  // away from this end. Its arrow must still point up or down.
  const adjacent=touching||containsRun(splitFrame,focus)&&runDirection(splitFrame,tour.next).touching
  tour.arrow=arrowFor(adjacent&&dy?Math.sign(dx):dx,dy)
  if(rest)tour.reason='接完这一段'
  else if(tool===2)tour.reason='最近一块'
  else if(w===48&&smallWhaleGuide()&&haloBand(P[sel][0])){
   const inner=haloPosition(focus)<1,nextInner=haloPosition(tour.next)<1
   tour.reason=P[sel][0]==='G'?'逆时针合环':inner&&!nextInner?'折回外弧':nextInner?'顺时针沿内弧':'逆时针沿外弧'
  }
  else if(w===16&&smallWhaleGuide()&&P[sel][0]==='C'&&!tour.wrap){
   const next=tour.next[0]
   tour.reason=next===whale16Eye?'点睛':whale16Region(i)===whale16Region(next)?'接着铺底':'下一片底色'
  }
  else if(tool===0&&mintBoard()&&mintPart(tour.next[0])){
   const part=mintPart(tour.next[0]),same=mintPart(i)===part
   if(same&&part==='眼睛')tour.reason=i%w===tour.next[0]%w?'接着拼眼睛':'另一只眼'
   else tour.reason=(same?'接着拼':'拼')+part
  }
  else if(tool===0&&seasideBoard()&&seasidePart(tour.next[0])&&seasidePart(tour.next[0])!==seasidePart(i))tour.reason='拼'+seasidePart(tour.next[0])
  else if(!adjacent)tour.reason='最近同色'
  else if(verticalRun(tour.next))tour.reason='竖着拼'
  else if(verticalRun(focus)||recipe)tour.reason=runCount(tour.next)>1?'横着拼':'相邻一颗'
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
  const count=focus?runCount(focus):0
  place.textContent=count?'拼 '+count+' 颗':'拼这段'
  place.title=count?'拼好'+(spotlight?'黄框':'绿框')+'中的 '+count+' 颗 '+chartCode(sel)+' (D)':'按 N 定位后再拼这段'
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
  const stop=plan?.next||(outsideTarget&&closestTarget(scaleAt(locateScale())))
  // Leave the arrow visible on narrow toolbars, even with three-letter codes.
  const code=!place.hidden&&plan?.wrap?'':' '+chartCode(sel)
  text.textContent=label+code
  direction.textContent=plan?.arrow||(stop?directionTo(stop):'◎')
  const target=stop?'第 '+(Math.floor(stop[0]/w)+1)+' 行，第 '+(stop[0]%w+1)+' 列':
   focus?'回到当前提示':'从视野中心就近找'
  const reason=plan?plan.reason+' · ':''
  const rule=guidedAxes()?'先接完这一段，再拼同一部位的横排或竖列':'先接同一行，再找相邻行，接不上就找最近的同色格'
  button.title=target+' (N) · '+reason+(tool===2?'每块只停一次':rule)
 }
}
function showTarget(target,keepView=false,sc=scaleAt()){
 focusTarget(target)
 hover=-1
 const [i,j]=target,y=Math.floor(i/w)
 // Keep the picture still when the whole next frame already fits comfortably.
 if(keepView){
  const s=scaleAt(),pad=s>=16?38:8
  const x1=X/2+(i%w-cx)*s,x2=X/2+(j%w+1-cx)*s,top=Y/2+(y-cy)*s
  if(x1>=pad&&x2<=X-pad&&top>=pad&&top+runRows(target)*s<=Y-pad)return
 }
 anchored=false
 cx=i%w+runCols(target)/2
 cy=y+runRows(target)/2
 // Centre a long continuation in the usable area after the ruler. Never
 // move the camera during a stroke or while the entire run already fits.
 if(guidedAxes()&&containsRun(splitFrame,target)){
  const inset=rulerInset(sc)
  if(runRows(target)*sc>Y-2*inset)cy-=inset/(2*sc)
  if(runCols(target)*sc>X-2*inset)cx-=inset/(2*sc)
 }
}
// Backtrack N independently of Ctrl+Z. A drawing action, a new colour or a
// manual search starts a new route. Older visits need no copy of the artwork.
function sameViewport(stop){return stop.X===X&&stop.Y===Y&&stop.z===z}
function returnFrame(stop){
 return sameViewport(stop)?stop.focus:fitTarget(stop.focus,scaleAt(),stop.focus)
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
 if(tour&&target!==stop.focus)markRun(tour.seen,stop.focus,0)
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
 const base=locateScale(),sc=scaleAt(base)
 if(first){
  // Start at the opening stroke of a new lesson, not its middle.
  const runs=strokeRuns(0,0,w,h),run=openingRun(runs)||runs[0]
  const part=fitTarget(run,sc,[run[0],run[0]])
  keepClippedFrame(run,part)
  showTarget(part,false,sc)
  z=base
  return
 }
 // Returning from a zoomed detail whose target left the picture: keep that
 // magnification when the nearest run fits, otherwise ease out to fit it.
 const target=focus?fitTarget(focus,sc,focus):closestTarget(sc)
 const level=nextZoom({next:target},base)
 showTarget(target,Math.abs(level-z)*fit<1e-6,scaleAt(level))
 z=level
}
// Keep the player's own zoomed-in view when the next planned run fits whole.
// If it would be cropped, ease out only as far as needed to show every bead,
// and never below the locate preset (the usual framing for long runs).
function nextZoom(plan,base){
 if(z<=base+1e-6)return base
 const run=plan.next,cols=runCols(run),rows=runRows(run)
 const pad=s=>Math.max(12,rulerInset(s)+12)
 const fits=s=>cols*s+2*pad(s)<=X&&rows*s+2*pad(s)<=Y
 if(fits(scaleAt(z)))return z
 let lo=base,hi=z
 for(let n=0;n<18;n++){
  const mid=(lo+hi)/2
  if(fits(scaleAt(mid)))lo=mid
  else hi=mid
 }
 return lo>base+1e-6?lo:base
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
  const plan=nextTarget()
  const level=nextZoom(plan,locateScale())
  if(!plan.only){
   skippedStops.push({...currentStop(),tool,cx,cy,z,X,Y,anchored})
   if(skippedStops.length>300)skippedStops.shift()
  }
  showTarget(plan.next,Math.abs(level-z)*fit<1e-6,scaleAt(level))
  boardNote(plan.reason+' · '+(Math.floor(focus[0]/w)+1)+' 行 '+(focus[0]%w+1)+' 列')
  advanceTour(plan,false)
  z=level
 }else startTarget(start)
 ui();rememberView()
}
