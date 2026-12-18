// Keep the drawing camera independent of the full-size reference and demo.
let drawingView=null, detailView=null, viewTimer=0
function camera(){
 return {x:cx,y:cy,cell:z>1?z*fit:0}
}
function applyCamera(view){
 const valid=view&&Number.isFinite(view.x)&&Number.isFinite(view.y)&&
  view.x>=0&&view.x<=w&&view.y>=0&&view.y<=h&&Number.isFinite(view.cell)&&view.cell>0
 z=valid?Math.max(1,Math.min(54,view.cell)/fit):1
 cx=z===1?w/2:view.x
 cy=z===1?h/2:view.y
 hover=-1
}
function home(){
 applyCamera(null)
 focus=null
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
 }
 ui();rememberView()
}
function setMode(next){
 if(next===mode)return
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
}
// Extra fields are optional, so an older progress file still opens at full view.
function workspace(){
 const view=drawingView?.camera||camera()
 return {view,painting:mode===3,detail:drawingView?drawingView.detail:detailView,sel,tool,guide,solo,focus}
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
 solo=state.solo===true
 if(Array.isArray(state.focus)){
  let [i,j]=state.focus
  if(Number.isInteger(i)&&Number.isInteger(j)&&i>=0&&j>=i&&j<d.length&&
    Math.floor(i/w)===Math.floor(j/w)&&d.subarray(i,j+1).every(c=>c===sel)&&
    !m.subarray(i,j+1).some(Boolean))focus=[i,j]
 }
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
document.addEventListener('visibilitychange',()=>{if(document.hidden)commitView()})
function viewChanged(){
 hover=-1
 updateLesson()
 draw()
 status()
 rememberView()
}
function bounds(refresh=true){
 let r=$('work').getBoundingClientRect(),cellSize=z>1?z*fit:0
 X=r.width;Y=r.height
 let dpi=Math.min(2,devicePixelRatio||1)
 cvs.width=Math.round(X*dpi);cvs.height=Math.round(Y*dpi)
 ctx.setTransform(dpi,0,0,dpi,0,0)
 fit=Math.max(.25,Math.min((X-42)/w,(Y-36)/h))
 if(cellSize)z=Math.max(1,cellSize/fit)
 if(w&&refresh){updateLesson();status();draw()}
}
function zoom(f,x=X/2,y=Y/2){
 const old=z
 z=Math.max(1,Math.min(Math.max(1,54/fit),z*f))
 if(z===1&&old>1)detailView={x:cx,y:cy,cell:old*fit}
 const q=(1/old-1/z)/fit
 cx+=(x-X/2)*q;cy+=(y-Y/2)*q
 viewChanged()
}
function cell(x,y){
 let u=Math.floor((x-L)/scale),v=Math.floor((y-T)/scale)
 return u>=0&&u<w&&v>=0&&v<h&&!(mode>=2&&scale>=16&&(x<30||y<30))?u+w*v:-1
}
