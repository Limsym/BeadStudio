function chart(s,compact=false){
 const grid=s?layers[s]:finalGrid,amounts=s?nums[s]:P.map(()=>0)
 if(!s)for(const c of grid)amounts[c]++
 const list=stepNumbers?order():P.map((_,i)=>i).filter(i=>amounts[i])
 const cell=26,margin=64,top=222,width=Math.max(1200,w*cell+2*margin)
 const left=(width-w*cell)/2,bottom=top+h*cell
 // Leave a full line for colour names, including imported 16-character names.
 const nameLength=Math.max(...list.map(c=>P[c][1].length))
 const gap=24,offset=58,quantityWidth=100
 const cols=Math.max(1,Math.floor((width-2*margin+gap)/Math.max(252,nameLength*18+88)))
 const step=(width-2*margin+gap)/cols,caption=step-offset-gap
 const height=bottom+110+Math.ceil(list.length/cols)*72
 // If the device declines a large PNG, render again from the grid. Keep
 // whole pixels per cell and the complete legend instead of cropping.
 const ratio=compact?Math.floor(cell*Math.min(.8,4096/Math.max(width,height),Math.sqrt(12000000/(width*height))))/cell:1
 const canvas=make(Math.ceil(width*ratio),Math.ceil(height*ratio)),g=canvas.getContext('2d')
 g.fillStyle='#fffef9';g.fillRect(0,0,canvas.width,canvas.height);g.textBaseline='middle'
 if(compact)g.scale(ratio,ratio)
 function label(x,y,text,size,color='#234144',max=width-2*margin){
  g.fillStyle=color;g.font='600 '+size+'px "Microsoft YaHei UI",sans-serif'
  g.fillText(text,x,y,max)
 }
 label(margin,57,base+'      ·      '+(stepNumbers?'拼制步骤图':s?pad(s)+'   '+lessons[s][0]:'整幅色号图'),42)
 const stats=boardLabel()+'     /     '+fmt(s?steps[s]:grid.length)+' 颗     /     '+list.length+' 色'
 const start=stepNumbers&&recipe[0].starts[0]
 const tip=stepNumbers?'按步骤号拼，从第 '+(Math.floor(start/w)+1)+' 行第 '+(start%w+1)+' 列开始。':
  s?'只拼带色号的格子，淡色显示前序图层。':'从左上角第 1 行、第 1 列开始。'
 label(margin,125,stats+'     /     每 8 格一组     /     '+tip,24,'#427872')
 g.textAlign='center';g.font='bold 15px Consolas,monospace'
 for(let i=0;i<grid.length;i++){
  const target=grid[i],c=target===255?topAt(i,s-1,false):target
  if(c===255)continue
  const x=left+i%w*cell,y=top+Math.floor(i/w)*cell
  g.globalAlpha=target===255?.21:1;g.fillStyle=css[c];g.fillRect(x,y,cell,cell);g.globalAlpha=1
  if(target!==255){
   g.fillStyle=ink[c];g.fillText(chartCode(c),x+cell/2,y+cell/2+1,cell-4)
  }
 }
 for(const row of [false,true]){
  const length=row?h:w
  for(let i=0;i<=length;i++){
   const x=left+(row?0:i*cell),y=top+(row?i*cell:0)
   g.strokeStyle=i%8?'#41504f33':'#1d4146c9';g.lineWidth=i%8?1:2
   g.beginPath();g.moveTo(x,y);g.lineTo(row?left+w*cell:x,row?y:bottom);g.stroke()
   if(i===length)continue
   const color=i%8?'#516767':'#007565',font=i%8?14:16
   if(row){
    for(const u of [left-32,left+w*cell+32])label(u,y+cell/2,i+1,font,color,54)
   }else{
    for(const v of [top-28,bottom+28])label(x+cell/2,v,i+1,font,color,cell-2)
   }
  }
 }
 list.forEach((c,i)=>{
  const x=margin+i%cols*step,y=bottom+100+Math.floor(i/cols)*72
  g.drawImage(beads[c],x,y-23,46,46)
  g.textAlign='left'
  label(x+offset,y-12,chartCode(c),22,'#1c4547',caption-quantityWidth-10)
  label(x+offset,y+14,P[c][1]+(stepNumbers?' · 色号 '+P[c][0]:''),18,'#516767',caption)
  g.textAlign='right'
  label(x+step-gap,y-12,'× '+fmt(amounts[c]),20,'#1c4547',quantityWidth)
 })
 return canvas
}
let exportSprites
function result(placed,through=N,s=16){
 const canvas=make(w*s,h*s),g=canvas.getContext('2d')
 const grid=placed?finalGrid.map((_,i)=>topAt(i,through,true)):finalGrid
 g.fillStyle='#f7f4ea';g.fillRect(0,0,canvas.width,canvas.height)
 if(pixel){
  const small=make(w,h)
  paintGrid(small,[grid])
  g.imageSmoothingEnabled=false
  g.drawImage(small,0,0,canvas.width,canvas.height)
 }else{
  if(exportSprites?.beads!==beads||exportSprites.size!==s)exportSprites=beadStamps(s)
  drawGaps(g,grid,0,0,s)
  grid.forEach((c,i)=>{
   if(c!==255)g.drawImage(exportSprites.get(c),i%w*s,Math.floor(i/w)*s)
  })
 }
 return canvas
}
function download(blob,file){
 const url=URL.createObjectURL(blob)
 try{
  const el=document.createElement('a')
  el.href=url;el.download=file;el.click()
 }finally{setTimeout(()=>URL.revokeObjectURL(url),60000)}
}
function pngBlob(canvas){
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG'))))
}
function pngBusy(review,busy){
 const controls=$(review?'exportView':'imageGrid')
 if(review){reviewSaving=busy;$('playAgain').disabled=busy}
 controls.disabled=busy||review&&(reviewFailed||reviewHold!==null)
 controls.setAttribute('aria-busy',busy)
 if(review)controls.textContent=busy?'正在生成…':showingFinish?'保存成品图':'导出当前画面 PNG'
 else $('imageStyle').textContent=busy?'正在生成 PNG…':(pixel?'方块像素':'拼豆')+' · PNG'
}
async function savePng(source,name,{review=false,smaller=false,retry}={}){
 const visit=review?reviewVisit:fileVisit
 const active=()=>review?visit===reviewVisit&&$('viewer').open:
  visit===fileVisit&&$('modal').open&&!$('manage').hidden&&!$('importReview').open
 const message=$(review?'viewMessage':'fileMessage')
 message.textContent=''
 pngBusy(review,true)
 try{
  // Let the busy state paint before drawing a large blueprint. A review
  // already has the exact frame selected at the time of the click.
  if(!review)await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
  if(!active())return
  let blob,canvas
  try{
   canvas=review?source:source()
   blob=await pngBlob(canvas)
  }catch(e){
   if(!retry||!active())throw e
   if(!review&&canvas)canvas.width=canvas.height=0
   blob=await pngBlob(retry());smaller=true
  }
  if(!active())return
  download(blob,name+(smaller?'-小图':'')+'.png')
  if(!review)$('modal').close()
  if(smaller){
   const text='已改用较小尺寸导出 · 格数不变'
   if(review)message.textContent=text
   else note(text)
  }
 }catch{
  if(active()){
   message.textContent='未能导出 PNG。可重试，或先备份进度，换设备导出。'
   message.scrollIntoView?.({block:'nearest'})
  }
 }finally{
  if(visit===(review?reviewVisit:fileVisit))pngBusy(review,false)
 }
}
function styleSuffix(){return pixel?'-方块像素':'-拼豆'}
function outputBase(){
 const edition=editionName()
 return base+'-'+w+(edition?'-'+edition:'')
}
function output(s){
 const name=s<0?(s===-1?'我的作品':'完整示范')+styleSuffix():s?pad(s)+lessons[s][0]:'总图'
 const image=small=>s<0?result(s===-1,N,small?8:16):chart(s,small)
 return savePng(image,outputBase()+'-'+name,{retry:()=>image(true)})
}

// Use exactly the same composite for viewing and exporting. The timeline is
// independent of the drawing layer, camera, tools and undo history.
let reviewStops=[],reviewFrame=0,displayedLayer=0,reviewVisit=0
let reviewHold=null,otherFrame=null
let reviewSmall=false,reviewFailed=false,reviewSaving=false,showingFinish=false
function reviewLayer(){return reviewStops[+$('through').value-1]}
function viewedLayer(){
 if(reviewHold===null)return reviewLayer()
 return showingFinish?reviewStops[0]:reviewStops[+$('through').value-2]
}
function reviewCanvas(layer){
 if(otherFrame?.layer===layer)return otherFrame.canvas
 otherFrame=null
 if(!reviewSmall){
  try{return result(true,layer)}
  catch{
   // Let go of the large frame before retrying at half the linear size.
   reviewSmall=true;displayedLayer=0
   $('frame').replaceChildren()
   $('viewStats').textContent+=' · 小图'
  }
 }
 return result(true,layer,8)
}
function paintReview(){
 reviewFrame=0
 const layer=viewedLayer()
 if(!layer||displayedLayer===layer)return
 // Keep only the other side of a comparison. Repeated press and release
 // swaps the two canvases without re-rendering the entire work.
 let canvas
 try{canvas=reviewCanvas(layer)}
 catch{
  // Never label or download the previous frame as the newly selected step.
  displayedLayer=0;reviewFailed=true;otherFrame=null
  const retry=document.createElement('button')
  retry.textContent='重新生成预览'
  retry.onclick=()=>{if(!reviewFrame)reviewFrame=requestAnimationFrame(paintReview)}
  $('frame').replaceChildren(retry)
  $('viewMessage').textContent='这一步暂时无法显示。请重试，或选择其他步骤。'
  $('exportView').disabled=true
  return
 }
 if(reviewFailed){
  reviewFailed=false
  $('viewMessage').textContent=''
  $('exportView').disabled=reviewSaving||reviewHold!==null
 }
 otherFrame=displayedLayer?{layer:displayedLayer,canvas:$('frame').firstChild}:null
 canvas.setAttribute('aria-label',base+'，已拼至第 '+layer+' 层')
 canvas.classList.toggle('pixel',pixel)
 $('frame').replaceChildren(canvas)
 // Pull back from the working view without moving the editable board or
 // writing a new zoom level to the snapshot. Never animate comparisons.
 if(showingFinish&&!displayedLayer&&reviewHold===null&&z>1&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
  const unit=Math.min(canvas.clientWidth/w,canvas.clientHeight/h),zoom=Math.min(z,3)
  const offset=(length,center)=>{
   const edge=length*(zoom-1)/2
   return Math.max(-edge,Math.min(edge,(length/2-center)*zoom))*unit
  }
  const transform='translate('+offset(w,cx)+'px,'+offset(h,cy)+'px) scale('+zoom+')'
  canvas.animate?.([{transform},{transform:'none'}],{duration:520,easing:'cubic-bezier(.2,.7,.2,1)'})
 }
 displayedLayer=layer
}
function updateReview(hold=null){
 const wasHeld=reviewHold!==null
 reviewHold=hold
 const comparing=hold!==null,first=reviewLayer()===reviewStops[0]
 const layer=viewedLayer(),count=placedCount(layer)
 const name='第 '+pad(layer)+' 层 · '+lessons[layer][0]
 $('earlier').disabled=first
 $('later').disabled=reviewLayer()===reviewStops.at(-1)
 $('compare').disabled=first
 $('compare').setAttribute('aria-pressed',comparing)
 $('compare').textContent=hold==='toggle'?'返回本层':comparing?'松开返回':showingFinish?'按住看第一层':'按住对比'
 $('frame').classList.toggle('comparable',!first)
 if(wasHeld||comparing)$('exportView').disabled=comparing||reviewFailed||reviewSaving
 const stats=showingFinish?fmt(total)+' 颗 · '+w+' × '+h+' · '+reviewStops.length+' 层':
  w+'×'+h+' · '+fmt(count)+' 颗 · '+(pixel?'方块像素':'拼豆')
 $('viewStats').textContent=(showingFinish&&comparing?'第一层 · '+lessons[layer][0]:stats)+(reviewSmall?' · 小图':'')
 $('viewLayer').textContent=name
 $('viewLayer').title=name
 $('viewAdded').textContent=comparing?'上一步':'+'+fmt(occupied(layer))+' 颗'
 if(!comparing)$('through').setAttribute('aria-valuetext',name+'，叠加后共 '+fmt(count)+' 颗')
 if(!reviewFrame)reviewFrame=requestAnimationFrame(paintReview)
}
function setReviewMode(finish){
 showingFinish=finish
 const viewer=$('viewer'),single=reviewStops.length===1
 viewer.classList.toggle('finished',finish)
 viewer.setAttribute('aria-labelledby',finish?'finishTitle viewTitle':'viewTitle')
 if(finish){
  $('finishLine').textContent=completionLine(ART.id,key)
  viewer.setAttribute('aria-describedby','finishLine viewStats')
 }else viewer.removeAttribute('aria-describedby')
 $('finishIntro').hidden=!finish
 $('playAgain').hidden=!finish||!boardComplete()
 $('keepsake').hidden=finish||!boardComplete()
 $('replay').hidden=!finish||single
 $('resume').textContent=finish?'回到拼板':'继续创作'
 $('timeline').hidden=finish||N===1
 for(const id of ['earlier','later','through','viewAdded','compare'])$(id).hidden=single
 $('compare').title=finish?'按住画面或此按钮看第一层，松开返回':'按住画面或此按钮看上一步，松开返回'
 $('compare').setAttribute('aria-label',finish?'按住看第一层，松开返回':'按住看上一步，松开返回')
 pngBusy(true,reviewSaving)
 updateReview()
}
function openReview(through,finish=false){
 if(op||touches.size||!placedCount())return
 cancelFinish()
 reviewVisit++
 reviewSmall=reviewFailed=reviewSaving=false
 reviewHold=otherFrame=null
 $('viewMessage').textContent=''
 // A layer with no placed beads would repeat the previous image.
 reviewStops=filled.map((_,i)=>i&&occupied(i)?i:0).filter(Boolean)
 displayedLayer=0
 $('through').max=reviewStops.length
 $('through').value=reviewStops.indexOf(through)+1||reviewStops.length
 const edition=editionName()
 $('viewTitle').textContent=base+(edition?' · '+edition:'')
 setReviewMode(finish)
 $('viewer').showModal()
 if(finish)$('finishTitle').focus?.({preventScroll:true})
}
$('replay').onclick=()=>{
 $('through').value=1
 setReviewMode(false)
 $('through').focus?.()
}
$('keepsake').onclick=()=>{
 $('through').value=reviewStops.length
 setReviewMode(true)
 $('finishTitle').focus?.({preventScroll:true})
}
$('review').onclick=()=>openReview()
$('playAgain').onclick=playAgain
$('reviewHere').onclick=()=>{
 if(boardComplete())playAgain()
 else openReview(st)
}
$('earlier').onclick=()=>{$('through').stepDown();updateReview()}
$('later').onclick=()=>{$('through').stepUp();updateReview()}
$('through').oninput=()=>updateReview()
function canCompare(){
 return $('viewer').open&&!$('compare').disabled&&!$('exportView').disabled&&reviewHold===null
}
function endComparison(){
 if(reviewHold!==null&&$('viewer').open)updateReview()
}
for(const node of [$('frame'),$('compare')]){
 node.onpointerdown=e=>{
  if(e.button!==0||!canCompare())return
  node.setPointerCapture(e.pointerId)
  updateReview(e.pointerId)
 }
 node.onpointerup=node.onpointercancel=node.onlostpointercapture=e=>{
  if(reviewHold===e.pointerId)endComparison()
 }
}
$('compare').onkeydown=e=>{
 if(e.key!==' '&&e.key!=='Enter')return
 e.preventDefault()
 if(!e.repeat&&canCompare())updateReview(e.key)
}
$('compare').onkeyup=e=>{if(reviewHold===e.key)endComparison()}
$('compare').onblur=()=>{if(typeof reviewHold==='string')endComparison()}
// Assistive technologies may send a click without a pointer or key pair.
$('compare').onclick=e=>{
 if(e.detail!==0)return
 if(reviewHold==='toggle')endComparison()
 else if(canCompare())updateReview('toggle')
}
window.addEventListener('blur',endComparison)
document.addEventListener('visibilitychange',()=>{if(document.hidden)endComparison()})
$('viewer').onkeydown=e=>{
 if(showingFinish||e.target===$('through')||e.altKey||e.ctrlKey||e.metaKey)return
 if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
 e.preventDefault();$(e.key==='ArrowLeft'?'earlier':'later').click()
}
$('exportView').onclick=()=>{
 if(reviewHold!==null||reviewSaving)return
 // A scrub and a click can arrive within the same animation frame.
 const layer=reviewLayer()
 if(reviewFrame){cancelAnimationFrame(reviewFrame);paintReview()}
 if(reviewFailed||displayedLayer!==layer)return
 const name=outputBase()+'-我的作品'+(layer<N?'-至第'+pad(layer)+'层':'')+styleSuffix()
 return savePng($('frame').firstChild,name,{
  review:true,smaller:reviewSmall,retry:reviewSmall?null:()=>result(true,layer,8)
 })
}
$('resume').onclick=$('closeView').onclick=()=>$('viewer').close()
$('viewer').onclose=()=>{
 if($('viewer').open)return
 if(reviewFrame)cancelAnimationFrame(reviewFrame)
 reviewFrame=displayedLayer=0;reviewStops=[];reviewHold=otherFrame=null
 showingFinish=false
 $('frame').replaceChildren()
}
$('demo').onclick=()=>output(-2)
$('one').onclick=()=>output(st);$('all').onclick=()=>output(0);$('mine').onclick=()=>output(-1)
function dialog(help){
 if(op||touches.size)return
 $('caption').textContent=help?'新手指南':'存档与导出'
 $('how').hidden=!help
 $('manage').hidden=help
 if(help){resetPractice();$('how').scrollTop=0}
 else showSaveOptions()
 $('modal').showModal();$('modal').scrollTop=0
}
$('close').onclick=()=>$('modal').close();$('help').onclick=()=>dialog(true);$('files').onclick=()=>dialog(false)
ref.onload=draw
