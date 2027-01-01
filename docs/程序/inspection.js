// Pointer movement updates only the transparent overlay and the small detail
// canvas. Neither needs a new pass over the whole drawing.
let inspectionFrame=0
function inspectCell(index,keys=false){
 if(index>=0)endPreview()
 if(index===hover&&keys===aiming())return
 setAimIndex(keys?index:-1)
 hover=index
 // A fill outline belongs to the board. Within one connected patch only
 // the small cursor overlay needs to move.
 if(tool===2&&activeRegion()!==paintedRegion)draw()
 if(!raf&&!inspectionFrame)inspectionFrame=requestAnimationFrame(()=>{
  inspectionFrame=0
  if(!raf)paintInspection()
 })
}
function paintInspection(){
 setAimIndex(aiming()?hover:-1)
 const g=$('overlay').getContext('2d')
 g.clearRect(0,0,X,Y)
 const showDetail=scale<16&&(mode===2||mode===3&&guide&&tool!==4)
 if($('detail').hidden===showDetail)$('detail').hidden=!showDetail
 if(mode<2)return
 status(true)
 const preview=previewStop()
 $('detail').classList.toggle('preview',!!preview)
 if(showDetail&&$('detail').clientWidth)drawCloseup(preview)
 if(showDetail&&mode===3&&focus&&tool<=2&&scale<8&&!op&&!space&&!pinch){
  const visible=preview&&visiblePart(preview)
  if(visible)drawTargetTicks(g,focus,visible)
  else drawTargetTicks(g,tour?.current===focus?tour.next:null)
 }
 if(preview){
  const inset=scale>=16?30:0
  g.save();g.beginPath();g.rect(inset,inset,X-inset,Y-inset);g.clip()
  drawPreview(g,preview)
  g.restore();return
 }
 if(op?.picking)op.shown=hover
 if(hover<0||op?.pan||space)return
 const s=scale,x=L+hover%w*s,y=T+Math.floor(hover/w)*s
 g.save()
 if(op?.axis==='row'||op?.axis==='column'){
  const row=op.axis==='row'
  g.fillStyle='#1684751c'
  g.fillRect(row?L:x,row?y:T,row?w*s:s,row?s:h*s)
  g.strokeStyle='#075c55aa';g.lineWidth=1;g.setLineDash([3,3])
  g.strokeRect(row?L:x,row?y:T,row?w*s:s,row?s:h*s)
  g.setLineDash([])
 }
 if(s>=16){
  const left=Math.max(0,L-30),top=Math.max(0,T-30)
  g.fillStyle='#106b61'
  g.fillRect(left,y,30,s)
  g.fillRect(x,top,s,30)
  g.fillStyle='white';g.font='bold 11px Consolas,monospace'
  g.textAlign='center';g.textBaseline='middle'
  g.fillText(hover%w+1,x+s/2,top+15,s-2)
  g.fillText(Math.floor(hover/w)+1,left+15,y+s/2)
  g.beginPath();g.rect(left+30,top+30,X,Y);g.clip()
 }
 if(mode===3&&(op?.brush??tool)===3){
  const inset=Math.min(s*.15,2)
  g.strokeStyle='white';g.lineWidth=3;g.strokeRect(x+inset,y+inset,s-2*inset,s-2*inset)
  g.strokeStyle='#b53322';g.lineWidth=1.6;g.strokeRect(x+inset,y+inset,s-2*inset,s-2*inset)
 }else if(s<8&&mode===3&&guide&&focus&&inRun(focus,hover)){
  outlineTarget(g,x,y,s,s,Math.min(1.5,s*.45))
 }else{
  const pad=Math.min(1,s*.22)
  g.strokeStyle='white';g.lineWidth=s<8?Math.min(1,s*.45):2
  g.strokeRect(x-pad,y-pad,s+2*pad,s+2*pad)
  g.strokeStyle='#143c3b';g.lineWidth=s<8?Math.min(1,s*.45):1.8
  g.strokeRect(x,y,s,s)
 }
 g.restore()
 if(aiming())drawAim(g,x,y,s)
 if(op?.picking)drawSampler(g,hover)
}

// Keep the small sampling card clear of the finger. Short landscape
// canvases can leave more room beside the contact than above or below.
function samplerBounds(i){
 const x=L+(i%w+.5)*scale,y=T+(Math.floor(i/w)+.5)*scale
 const step=Y<238?10:14,width=step*5+88,height=step*5+14,gap=34
 let left=x-width/2,top=y-height/2
 // Keep the card on the same side during fine adjustments near the top.
 if(y>=height+gap+4&&(op?.below!==true||Y-y<height+gap+4))top=y-height-gap
 else if(Y-y>=height+gap+4)top=y+gap
 else if(Math.max(x,X-x)-width>=Math.max(y,Y-y)-height)left=x>X/2?x-width-gap:x+gap
 else top=y>Y/2?4:Y-height-4
 return {x:Math.round(Math.max(4,Math.min(X-width-4,left))),
  y:Math.round(Math.max(4,Math.min(Y-height-4,top))),width,height,step}
}
function drawSampler(g,i){
 const {x,y,width,height,step}=samplerBounds(i)
 op.below=y>T+(Math.floor(i/w)+.5)*scale
 const mid=7+2*step,tx=width-41
 const physical=currentPhysical(),grid=physical?finalGrid:d,c=grid[i],empty=c===255,available=!empty&&(physical||counts[st][c]>0)
 const owner=reservedOwner(i)
 g.save()
 g.translate(x,y)
 g.shadowColor='#142e3659';g.shadowBlur=12;g.shadowOffsetY=3
 g.fillStyle='#fffefa';g.beginPath();g.roundRect(0,0,width,height,11);g.fill()
 g.shadowColor='transparent'
 g.lineWidth=1;g.strokeStyle='#18363840';g.stroke()
 // All five cells across are shown at their true palette colours, including
 // other colours dimmed by the single-colour guide on the main board.
 for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){
  const col=i%w+u,row=Math.floor(i/w)+v
  const k=row*w+col,a=col<0||col>=w||row<0||row>=h?255:grid[k]
  if(mode===2&&a!==255&&!physical&&chartChecked(k)){
   paintTile(g,tile.checked+a,mid+u*step,mid+v*step,step-1,false)
  }else{
   g.fillStyle=a===255?'#e5eae5':physical?physicalStyle.css[a]:css[a]
   g.fillRect(mid+u*step,mid+v*step,step-1,step-1)
  }
 }
 g.strokeStyle='white';g.lineWidth=4;g.strokeRect(mid-1,mid-1,step+1,step+1)
 g.strokeStyle='#123f42';g.lineWidth=2;g.strokeRect(mid-1,mid-1,step+1,step+1)
 g.textAlign='center';g.textBaseline='middle'
 g.fillStyle='#153d3e';g.font='bold 16px Consolas,monospace'
 g.fillText(empty?'—':physical?physical.colors[c][0]:chartCode(c),tx,step+6,66)
 g.font='12px "Microsoft YaHei UI",sans-serif';g.fillStyle='#465e5d'
 g.fillText(empty?(physical?'透明留白':owner?'后层留白':'本层空格'):available?(physical?fmt(physicalCount(c)):'余 '+fmt(counts[st][c]))+' 颗':'本色已完成',tx,height/2,68)
 g.fillStyle=available?'#08665b':'#59706d';g.font='bold 12px "Microsoft YaHei UI",sans-serif'
 g.fillText(available?'松开取色':owner?'后层补齐':'滑动选色',tx,height-step-5)
 g.restore()
}

// Preview only the computed destination. Inspecting a button must never
// advance the tour, change the camera or mark a bead.
let previewControl='',previewWait=0,heldStop=null
function previewLabel(){return previewControl==='previousSpot'?'上一处预览':tool===2?'下一块预览':'下一处预览'}
// The route owns the reason. Backtracking and revealing an offscreen
// suggestion have no forward step to explain.
function previewReason(preview){
 if(previewControl!=='start'||!focus||tour?.current!==focus||tour.next!==preview)return ''
 return tour.wrap?'回到首处':tour.reason
}
function previewStop(){
 if(!previewControl||previewWait||mode!==3||!guide||op||space||tool>2)return null
 if(previewControl==='previousSpot'){
  const last=skippedStops.at(-1)
  return last?returnFrame(last):null
 }
 if(outsideTarget)return closestTarget(scaleAt(locateScale()))
 return focus&&tour?.current===focus&&!tour.only?tour.next:null
}
function endPreview(){
 if(heldStop){heldStop.cancelled=true;heldStop=null}
 if(previewWait){clearTimeout(previewWait);previewWait=0}
 if(previewControl){previewControl='';draw()}
}
function waitForPreview(id){
 const target=focus||outsideTarget
 previewControl=id
 const timer=previewWait=setTimeout(()=>{
  if(previewWait!==timer)return
  previewWait=0
  if(target===(focus||outsideTarget)&&!document.hidden&&!document.querySelector('dialog[open]')&&previewStop())draw()
  else endPreview()
 },350)
}
// While a button stays hovered or keyboard-focused, let the landing read
// first. Only then preview where one more activation would take the user.
function navigateStop(back){
 const id=back?'previousSpot':'start',watching=previewControl===id
 if(back)previousSpot()
 else locate()
 if(!watching||previewControl||!focus||$(id).hidden||mode!==3||!guide)return
 waitForPreview(id)
}
function bindPreviewButton(id){
 const button=$(id)
 let press=null
 function peek(){
  endPreview()
  previewControl=id
  // Hovering "开始拼" before entering the board has no next stop to show;
  // leaving it armed would make the button, now "下一处", auto-preview the
  // next spot right after the click and steal the landing readout.
  if(previewStop())draw()
  else previewControl=''
 }
 // A quick tap remains a native click. Hold to see the same destination
 // as a mouse hover, then slide away to cancel even under touch capture.
 function holding(e){return press&&heldStop===press&&press.id===e.pointerId}
 function inside(e){
  const r=button.getBoundingClientRect()
  return e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom
 }
 button.onpointerdown=e=>{
  if(e.isPrimary===false)return
  press=null
  if(e.pointerType!=='touch')return
  endPreview()
  previewControl=id
  if(!previewStop()){previewControl='';return}
  heldStop=press={id:e.pointerId,from:focus||outsideTarget}
  button.setPointerCapture(e.pointerId)
  waitForPreview(id)
 }
 button.onpointermove=e=>{if(holding(e)&&!inside(e))endPreview()}
 button.onpointerup=e=>{
  if(!holding(e))return
  if(inside(e)&&press.from===(focus||outsideTarget)&&!document.hidden&&!document.querySelector('dialog[open]'))heldStop=null
  endPreview()
 }
 button.onpointercancel=button.onlostpointercapture=e=>{if(holding(e))endPreview()}
 button.oncontextmenu=e=>{if(press&&heldStop===press)e.preventDefault()}
 button.onclick=e=>{
  if(press?.cancelled&&(e?.detail||e?.pointerType==='touch'))return
  navigateStop(id==='previousSpot')
 }
 button.onpointerenter=e=>{if(e.pointerType==='touch')endPreview();else if(!e.buttons)peek()}
 button.onfocus=()=>{if(!heldStop&&button.matches(':focus-visible'))peek()}
 button.onpointerleave=button.onblur=()=>{if(previewControl===id)endPreview()}
}
bindPreviewButton('start')
bindPreviewButton('previousSpot')
const previewBlue='#3156bb'
function previewBox(g,x,y,width,height,line=2){
 g.save()
 g.strokeStyle='white';g.lineWidth=line+2;g.strokeRect(x,y,width,height)
 g.setLineDash([line*2,line*1.5])
 g.strokeStyle=previewBlue;g.lineWidth=line;g.strokeRect(x,y,width,height)
 g.restore()
}
function previewLine(g,x,y,width,line,outer,vertical=false){
 g.save();g.beginPath()
 if(vertical){g.moveTo(x,y+line/2);g.lineTo(x,y+width-line/2)}
 else{g.moveTo(x+line/2,y);g.lineTo(x+width-line/2,y)}
 g.lineCap='round'
 g.strokeStyle='white';g.lineWidth=outer;g.stroke()
 g.strokeStyle=previewBlue;g.lineWidth=line;g.stroke()
 g.restore()
}
function drawPreview(g,run){
 const i=run[0],s=scale,x=L+i%w*s,y=T+Math.floor(i/w)*s,width=runCols(run)*s,height=runRows(run)*s
 if(!visiblePart(run)){
  const a=s>=16?44:14
  const u=x+width/2,v=y+height/2
  const {dx,dy}=focus?runDirection(focus,run):{dx:u-X/2,dy:v-Y/2}
  const from=focus?L+(focus[0]%w+focus[1]%w+1)*s/2:u
  const aim=Math.max(x+s/2,Math.min(x+width-s/2,from))
  const fromY=focus?T+(Math.floor(focus[0]/w)+runRows(focus)/2)*s:v
  const aimY=Math.max(y+s/2,Math.min(y+height-s/2,fromY))
  g.save()
  g.translate(Math.max(a,Math.min(X-14,aim)),Math.max(a,Math.min(Y-14,aimY)))
  g.rotate(Math.atan2(dy,dx))
  g.beginPath();g.moveTo(-5,-7);g.lineTo(6,0);g.lineTo(-5,7)
  g.lineJoin=g.lineCap='round'
  g.strokeStyle='white';g.lineWidth=6;g.stroke()
  g.strokeStyle=previewBlue;g.lineWidth=3;g.stroke()
  g.restore()
 }else if(s>=10)previewBox(g,x+1,y+1,width-2,height-2)
 else{
  // An underline sits a whole row away at small scales. Centre the line
  // on the actual cells, including the two round ends in their width.
  const line=Math.min(2.75,s*.55)
  if(verticalRun(run))previewLine(g,x+s/2,y,height,line,Math.min(line+2,s*.9),true)
  else previewLine(g,x,y+s/2,width,line,Math.min(line+2,s*.9))
 }
}

// Walk the exposed sides of the component clockwise. At a diagonal contact
// turn right, keeping the occupied cell on the same side. Retain only corners,
// including separate loops for holes, instead of stroking every single edge.
function regionLoops({mask,ids}){
 const width=w+1,edges=new Uint8Array(width*(h+1)),step=[1,width,-1,-width]
 const starts=[],loops=[]
 for(const i of ids){
  const x=i%w,v=i+Math.floor(i/w)
  if(!mask[i-w]){edges[v]|=1;starts.push(v)}
  if(x===w-1||!mask[i+1])edges[v+1]|=2
  if(!mask[i+w])edges[v+width+1]|=4
  if(!x||!mask[i-1])edges[v+width]|=8
 }
 for(const start of starts){
  if(!(edges[start]&1))continue
  const path=[start%width,Math.floor(start/width)]
  let v=start,direction=0
  do{
   edges[v]&=~(1<<direction)
   v+=step[direction]
   if(v===start)break
   if(edges[v]&(1<<direction))continue
   path.push(v%width,Math.floor(v/width))
   const right=(direction+1)%4
   direction=edges[v]&(1<<right)?right:(direction+3)%4
  }while(edges[v])
  loops.push(path)
 }
 return loops
}
function traceLoops(g,loops){
 g.beginPath()
 for(const path of loops){
  g.moveTo(L+path[0]*scale,T+path[1]*scale)
  for(let k=2;k<path.length;k+=2)g.lineTo(L+path[k]*scale,T+path[k+1]*scale)
  g.closePath()
 }
}
function drawRegion(g,area){
 const s=scale,line=s<6?Math.max(.8,Math.min(1.25,s*.4)):2
 area.loops??=regionLoops(area)
 g.save();traceLoops(g,area.loops)
 // Deepen the actual selected colour. Keep codes legible at reading scale.
 g.fillStyle=css[area.color];g.globalAlpha=s>=16?.08:op?.6:.35
 g.fill('evenodd');g.globalAlpha=1
 g.lineJoin='round'
 g.strokeStyle='#ffffffed';g.lineWidth=line*2;g.stroke()
 g.strokeStyle=op?'#034e45':'#087463';g.lineWidth=line;g.stroke()
 g.restore()
}

// Check only the cells beneath a possible arrow, including the white rim.
function clearTick(x,y,rx,ry,avoid){
 if(x-rx<0||y-ry<0||x+rx>X||y+ry>Y)return false
 const s=scale,pad=spotlight?Math.min(2,s*.475):0
 const l=Math.max(0,Math.floor((x-rx-L-pad)/s)),r=Math.min(w,Math.ceil((x+rx-L+pad)/s))
 const t=Math.max(0,Math.floor((y-ry-T-pad)/s)),b=Math.min(h,Math.ceil((y+ry-T+pad)/s))
 if(avoid){
  const row=Math.floor(avoid[0]/w)
  if(t<=Math.floor(avoid[1]/w)&&row<b&&l<=avoid[1]%w&&avoid[0]%w<r)return false
 }
 for(let v=t;v<b;v++)for(let u=l;u<r;u++){
  const i=u+v*w
  if(d[i]===sel&&!m[i])return false
 }
 return true
}
// A blue arrow should point straight at the preview, without the green
// frame between the tip and the new row. Both axes include its outline.
function crossesFrame(x,y,toX,toY){
 const [a,b]=focus,s=scale,top=T+Math.floor(a/w)*s,edge=Math.min(1,s*.45)
 return Math.min(x,toX)<=L+(b%w+1)*s+edge&&Math.max(x,toX)>=L+a%w*s-edge&&
  Math.min(y,toY)<=top+runRows(focus)*s+edge&&Math.max(y,toY)>=top-edge
}
function tickLayout(left,right,y,near,avoid,preview,underPointer,halfHeight){
 // Prefer a pair. If only one side is clear, point from that side
 // instead of hiding nearby beads under the second arrow.
 const mid=(left+right)/2
 const fits=(x,v,rx,ry)=>(!preview||!crossesFrame(x,v,mid,y))&&clearTick(x,v,rx,ry,avoid)
 // Only try a smaller chevron if neither side has room at full size.
 for(const size of [4,3]){
  const gaps=size===3?[4,7,10,14,18]:spotlight?[near,12,18]:[near,9,12,15]
  let one
  for(const gap of gaps)for(const vertical of [false,true]){
   const offset=gap+size/2
   const sides=[-1,1].map(sign=>vertical?
    fits(mid,y+sign*(halfHeight+offset),size*1.5,size):
    fits((sign===1?right:left)+sign*offset,y,size,size*1.5))
   if(sides[0]&&sides[1])return {sides,vertical,gap,size}
   // A pair can drop the obstructed side without moving. A lone arrow
   // needs a different opening if the last stroke ended on top of it.
   if(!one&&sides.some(Boolean)&&!underPointer(sides[0]?-1:1,vertical,gap,size)){
    one={sides,vertical,gap,size}
   }
  }
  if(one)return one
 }
}
// Only one pair of chevrons. While previewing, point at the blue line
// and leave the current frame clear. No pointer is drawn in a preview.
function drawTargetTicks(g,next,preview){
 const [i,j]=preview||focus,s=scale,row=Math.floor(i/w),pointer=preview?-1:hover
 const run=preview||focus,halfHeight=runRows(run)*s/2
 if(inRun(run,pointer)||runCount(run)*s>44&&!(verticalRun(run)&&s<5))return
 const left=L+i%w*s,right=L+(j%w+1)*s,y=T+row*s+halfHeight
 const mx=L+(pointer%w+.5)*s,my=T+(Math.floor(pointer/w)+.5)*s,margin=s/2+2
 function underPointer(sign,vertical,gap,size){
  if(pointer<0)return false
  const offset=gap+size/2
  if(vertical)return Math.abs(mx-(left+right)/2)<size*1.5+margin&&Math.abs(my-y-sign*(halfHeight+offset))<size+margin
  return Math.abs(mx-(sign===1?right:left)-sign*offset)<size+margin&&Math.abs(my-y)<size*1.5+margin
 }
 let gap=Math.max(5,s+2.5),vertical=false,sides
 const sparse=spotlight||tool===0&&fewMatches()
 const layout=spotlight||tool===0?tickLayout(left,right,y,gap,next,preview,underPointer,halfHeight):null
 if(layout){
  ;({gap,vertical,sides}=layout)
 }else if(sparse||verticalRun(run))return
 else if(next){
  const [a,b]=next,dy=Math.abs(Math.floor(a/w)-row)*s
  const distance=Math.max(a%w-j%w-1,i%w-b%w-1)*s
  const overhang=Math.max(i%w-a%w,b%w-j%w)*s
  if(preview&&!dy&&distance<=gap+1)vertical=true
  else if(dy<6+s/2&&distance<gap+6&&overhang>gap-2){
   // Widen the pair slightly. For a longer neighbouring run, point from
   // above and below instead of pulling both arrows far from the frame.
   vertical=overhang>10
   gap=vertical?Math.max(5,dy+2.5):overhang+2.5
  }
 }
 // A finished stroke leaves the pointer very close to the next row.
 // Keep guiding until it reaches that row, clearing only the obstructed side.
 const size=layout?.size||(tool===0?3:4)
 g.save();g.beginPath()
 if(pointer>=0){
  const distance=Math.hypot(Math.max(0,left-mx,mx-right),my-y)
  if(aiming()&&distance<16){g.restore();return}
  g.globalAlpha=.68+.32*Math.min(1,distance/18)
 }
 for(const sign of [-1,1]){
  if(sides&&!sides[sign<0?0:1])continue
  if(underPointer(sign,vertical,gap,size))continue
  if(vertical){
   const x=(left+right)/2,v=y+sign*(halfHeight+gap)
   if(!layout&&preview&&crossesFrame(x,v,x,y))continue
   g.moveTo(x-size,v+sign*size);g.lineTo(x,v);g.lineTo(x+size,v+sign*size)
  }else{
   const x=(sign===1?right:left)+sign*gap
   if(!layout&&preview&&crossesFrame(x,y,(left+right)/2,y))continue
   g.moveTo(x+sign*size,y-size);g.lineTo(x,y);g.lineTo(x+sign*size,y+size)
  }
 }
 g.lineJoin=g.lineCap='round'
 g.strokeStyle=spotlight&&!preview?'#402906':'white';g.lineWidth=size;g.stroke()
 g.strokeStyle=preview?previewBlue:spotlight?'#ffcf43':'#05665a';g.lineWidth=size/2;g.stroke()
 g.restore()
}

function detailIndex(preview){
 if(!preview&&hover>=0)return hover
 // Show the whole short run, or the first five beads of a longer one.
 const target=preview||mode===3&&tool<=2&&focus
 if(target)return target[0]+Math.min(2,Math.floor((runCount(target)-1)/2))*runStep(target)
 return Math.min(w-1,Math.max(0,Math.floor(cx)))+Math.min(h-1,Math.max(0,Math.floor(cy)))*w
}
function closeupHint(center,target){
 const c=d[center],placed=m[center]||wrong.has(center)
 if(op?.picking)return hover<0?'松开取消':counts[st][c]?'松开取色':'滑动选色'
 if(pinch)return '双指缩放或平移'
 if(op?.sample&&hover>=0&&counts[st][c])return '松开取色'
 if(space||op?.pan&&!op.pending)return '拖动平移'
 const touch=usesTouch()
 if(hover<0&&!target){
  if(!touch)return '移入查看细节'
  if(mode===3&&tool===2)return '按住查看范围'
  if(mode===3&&tool===3)return '只擦已拼格'
  return '长按查看细节'
 }
 if(c===255)return ''
 if(mode===2)return counts[st][c]?pickAction()+'开拼':'本色已完成'
 if((op?.brush??tool)===3)return !placed?'只擦已拼格':touch&&scale<10?'轻点放大':'拖动擦除'
 if(wrong.has(center)&&tool!==4)return tool===0&&sel!==c?pickAction():touch&&scale<10?'轻点放大':'点按改色'
 if(placed){
  if(hover>=0&&target&&c===sel&&!op){
   const [i,j]=target,goal=Math.max(Math.floor(i/w),Math.min(Math.floor(j/w),Math.floor(center/w))),column=center%w
   const dx=Math.max(0,i%w-column)-Math.max(0,column-j%w)
   return (spotlight?'黄框 ':'绿框 ')+arrowFor(dx,goal-Math.floor(center/w))+' '+(goal+1)+' 行'
  }
  if(!counts[st][c])return '本色已完成'
  return tool===2?'指向待拼格':c!==sel?pickAction():''
 }
 if(tool===0&&c!==sel)return pickAction()
 // D always acts on the frame. Never suggest it over a neighbouring
 // same-colour bead where the user expects to place just that bead.
 if(tool===0&&!op&&!touches.size&&navigating===null&&target&&inRun(target,center)){
  const action='拼 '+runCount(target)+' 颗'
  return touch||boardInput==='pen'?'点「'+action+'」':'按 D '+action
 }
 if(touch&&scale<10)return '轻点放大'
 return tool===1?'拖动自动跟色':'拖动连拼'
}
function pointerBrackets(g,x,y,r){
 g.beginPath()
 for(const dx of [-1,1])for(const dy of [-1,1]){
  g.moveTo(x+dx*r*8/17,y+dy*r)
  g.lineTo(x+dx*r,y+dy*r)
  g.lineTo(x+dx*r,y+dy*r*8/17)
 }
 g.strokeStyle='white';g.lineWidth=r*7/17;g.stroke()
 g.strokeStyle='#163143';g.lineWidth=r*3.5/17;g.stroke()
}
function drawCloseup(preview){
 const center=detailIndex(preview),column=center%w,row=Math.floor(center/w)
 const physical=currentPhysical(),grid=physical?finalGrid:d
 const g=$('closeup').getContext('2d'),size=44
 g.fillStyle='#d5ded9';g.fillRect(0,0,220,220)
 g.textAlign='center';g.textBaseline='middle'
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
  const x=column+dx,y=row+dy,u=(dx+2)*size,v=(dy+2)*size
  if(x<0||x>=w||y<0||y>=h)continue
  const i=x+w*y,c=grid[i]
  g.fillStyle='#fbfbf7';g.fillRect(u+1,v+1,size-2,size-2)
  if(c===255&&physical){
   // Intentional transparent cell; never show a lower-layer reference.
  }else if(c===255&&freeParts()){
   paintTile(g,tileAt(i,false),u,v,size,false)
  }else if(c===255){
   const lower=solo?255:topAt(i,st-1,mode===3)
   if(lower!==255){
    if(mode===2){g.globalAlpha=.19;g.fillStyle=css[lower];g.fillRect(u+1,v+1,size-2,size-2)}
    else{g.globalAlpha=.32;g.drawImage(beads[lower],u,v,size,size)}
    g.globalAlpha=1
   }
  }else if(mode===2){
   // The detail window is still a chart. A completed cell keeps its
   // colour code and round marker even when the artwork uses pixels.
   g.font='bold '+((currentPhysical()?physicalScheme.colors[c][0]:chartCode(c)).length>2?19:23)+'px Consolas,monospace'
   paintTile(g,tileAt(i,false),u,v,size,true)
  }else if(m[i]||wrong.has(i)){
   g.drawImage(beads[placedColor(i)],u,v,size,size)
  }else{
   const muted=mode===3&&tool===0&&c!==sel
   g.fillStyle=css[c];g.globalAlpha=muted?.22:1
   g.fillRect(u+1,v+1,size-2,size-2);g.globalAlpha=1
   g.fillStyle=muted?mutedInk:ink[c]
   g.font='bold '+(chartCode(c).length>2?19:23)+'px Consolas,monospace'
   g.fillText(chartCode(c),u+22,v+23,39)
  }
  if(chartOutline())chartBorder(g,u,v,size,size,chartEdges(i))
  if(!currentPhysical()&&wrong.has(i))markMistake(g,u+2,v+2,size-4)
 }
 const target=preview||mode===3&&tool<=2&&focus
 if(target){
  const i=target[0],x=(i%w-column+2)*size,y=(Math.floor(i/w)-row+2)*size
  const width=runCols(target)*size,height=runRows(target)*size
  if(y+height>0&&y<220&&x<220&&x+width>0){
   if(preview)previewBox(g,x+3,y+3,width-6,height-6,4)
   else outlineTarget(g,x+1,y+1,width-2,height-2,5)
  }
 }
 // Brackets show the actual pointer, even when the previous bead is still
 // under the mouse and the recommended run has moved to another row.
 if(hover>=0&&!preview)pointerBrackets(g,110,110,17)
 const c=grid[center],empty=c===255,placed=m[center]
 const owner=reservedOwner(center)
 const shown=mode===3&&wrong.has(center)?wrong.get(center):c
 const span=(hover<0||preview)&&target&&target[0]!==target[1]
 $('where').textContent=span?runPosition(target,false,' · '):(row+1)+' 行 · '+(column+1)+' 列'
 if(currentPhysical()){
  $('cellCode').textContent=empty?'':physicalScheme.colors[shown][0]
  $('cellCode').style.cssText=empty?'':'background:'+physicalStyle.css[shown]+';color:'+physicalStyle.ink[shown]
  $('cellName').textContent=empty?'透明留白':physicalScheme.colors[shown][1]
  $('cellState').textContent=chartState(center);$('pickHint').textContent=empty?'无需拼豆':'取色可突出该色'
  return
 }
 $('cellCode').textContent=empty?'':chartCode(shown)
 $('cellCode').style.cssText=empty?'':'background:'+css[shown]+';color:'+ink[shown]
 $('cellName').textContent=empty?(owner?'留白':'本层空格'):P[shown][1]
 if(mode===2){
  $('cellState').textContent=chartState(center)
  $('pickHint').textContent=owner?'后层会补齐':closeupHint(center,target)
  return
 }
 $('cellState').textContent=empty?(owner?'留给第 '+owner+' 层':'无需拼豆'):placed?'已拼':tool===3?'未拼':tool===0&&c!==sel?'其他颜色':span?'待拼 '+runCount(target)+' 颗':'待拼'
 if(wrong.has(center))$('cellState').textContent='图纸 '+chartCode(c)
 if(preview){
  $('pickHint').textContent='预览·'+(previewReason(preview)||previewLabel())
  return
 }
 if(owner){$('pickHint').textContent='后层会补齐';return}
 if(aiming()){$('pickHint').textContent=aimHint();return}
 const area=activeRegion()
 if(area){
  $('cellState').textContent='相连 '+fmt(area.ids.length)+' 颗'
  $('pickHint').textContent=op?'移出范围取消':'按住可预览'
 }else $('pickHint').textContent=op?.region?'松开取消填充':closeupHint(center,target)
}
