function chart(s,compact=false){
 const grid=s?layers[s]:finalGrid,amounts=s?nums[s]:P.map(()=>0)
 if(!s)for(const c of grid)amounts[c]++
 const list=P.map((_,i)=>i).filter(i=>amounts[i])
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
 label(margin,57,base+'      ·      '+(s?pad(s)+'   '+lessons[s][0]:'整幅色号图'),42)
 const stats=w+' × '+h+'     /     '+fmt(s?steps[s]:grid.length)+' 颗     /     '+list.length+' 色'
 label(margin,125,stats+'     /     每 8 格一组     /     '+(s?'只拼带色号的格子，淡色显示前序图层。':'从左上角第 1 行、第 1 列开始。'),24,'#427872')
 g.textAlign='center';g.font='bold 15px Consolas,monospace'
 for(let i=0;i<grid.length;i++){
  const target=grid[i],c=target===255?topAt(i,s-1,false):target
  if(c===255)continue
  const x=left+i%w*cell,y=top+Math.floor(i/w)*cell
  g.globalAlpha=target===255?.21:1;g.fillStyle=css[c];g.fillRect(x,y,cell,cell);g.globalAlpha=1
  if(target!==255){
   g.fillStyle=ink[c];g.fillText(P[c][0],x+cell/2,y+cell/2+1,cell-4)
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
  label(x+offset,y-12,P[c][0],22,'#1c4547',caption-quantityWidth-10)
  label(x+offset,y+14,P[c][1],18,'#516767',caption)
  g.textAlign='right'
  label(x+step-gap,y-12,'× '+fmt(amounts[c]),20,'#1c4547',quantityWidth)
 })
 return canvas
}
let exportSprites
function result(placed,through=N){
 const s=16,canvas=make(w*s,h*s),g=canvas.getContext('2d')
 const grid=placed?finalGrid.map((_,i)=>topAt(i,through,true)):finalGrid
 g.fillStyle='#f7f4ea';g.fillRect(0,0,canvas.width,canvas.height)
 if(pixel){
  const small=make(w,h),layer=small.getContext('2d'),data=layer.createImageData(w,h)
  grid.forEach((c,i)=>{
   if(c===255)return
   const k=i*4,rgb=paletteRGB[c]
   data.data[k]=rgb[0];data.data[k+1]=rgb[1];data.data[k+2]=rgb[2];data.data[k+3]=255
  })
  layer.putImageData(data,0,0)
  g.imageSmoothingEnabled=false
  g.drawImage(small,0,0,canvas.width,canvas.height)
 }else{
  if(exportSprites?.beads!==beads){
   const stamps=P.map((_,c)=>{
    const a=make(s,s)
    drawBead(a.getContext('2d'),c,0,0,s)
    return a
   })
   exportSprites={beads,stamps}
  }
  drawGaps(g,grid,0,0,s)
  grid.forEach((c,i)=>{
   if(c!==255)g.drawImage(exportSprites.stamps[c],i%w*s,Math.floor(i/w)*s)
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
 controls.disabled=busy
 controls.setAttribute('aria-busy',busy)
 if(review)controls.textContent=busy?'正在生成…':'导出当前画面 PNG'
 else $('imageStyle').textContent=busy?'正在生成 PNG…':(pixel?'方块像素':'拼豆')+' · PNG'
}
async function savePng(source,name,{review=false,blueprint=false}={}){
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
  let blob,canvas,smaller=false
  try{
   canvas=review?source:source()
   blob=await pngBlob(canvas)
  }catch(e){
   if(!blueprint||!active())throw e
   if(canvas)canvas.width=canvas.height=0
   blob=await pngBlob(source(true));smaller=true
  }
  if(!active())return
  download(blob,name+(smaller?'-小图':'')+'.png')
  if(!review)$('modal').close()
  if(smaller)note('已改用较小尺寸导出 · 格数不变')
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
function output(s){
 const name=s<0?(s===-1?'我的作品':'完整示范')+styleSuffix():s?pad(s)+lessons[s][0]:'总图'
 return savePng(small=>s<0?result(s===-1):chart(s,small),base+'-'+w+'-'+name,{blueprint:s>=0})
}

// Use exactly the same composite for viewing and exporting. The timeline is
// independent of the drawing layer, camera, tools and undo history.
let reviewStops=[],reviewFrame=0,displayedLayer=0,reviewVisit=0
function reviewLayer(){return reviewStops[+$('through').value-1]}
function paintReview(){
 reviewFrame=0
 const layer=reviewLayer()
 if(!layer||displayedLayer===layer)return
 const canvas=result(true,layer)
 canvas.setAttribute('aria-label',base+'，已拼至第 '+layer+' 层')
 canvas.classList.toggle('pixel',pixel)
 $('frame').replaceChildren(canvas)
 displayedLayer=layer
}
function updateReview(){
 const layer=reviewLayer(),count=filled.slice(1,layer+1).reduce((a,b)=>a+b,0)
 const name='第 '+pad(layer)+' 层 · '+lessons[layer][0]
 $('earlier').disabled=layer===reviewStops[0]
 $('later').disabled=layer===reviewStops.at(-1)
 $('viewStats').textContent=w+' × '+h+'　·　共 '+fmt(count)+' 颗　·　'+(pixel?'方块像素':'拼豆')
 $('viewLayer').textContent=name
 $('viewLayer').title=name
 $('viewAdded').textContent='+'+fmt(filled[layer])+' 颗'
 $('through').setAttribute('aria-valuetext',name+'，叠加后共 '+fmt(count)+' 颗')
 if(!reviewFrame)reviewFrame=requestAnimationFrame(paintReview)
}
function openReview(through){
 if(op||!filled.some(Boolean))return
 reviewVisit++
 pngBusy(true,false)
 $('viewMessage').textContent=''
 // A layer with no placed beads would repeat the previous image.
 reviewStops=filled.map((count,i)=>count?i:0).filter(Boolean)
 displayedLayer=0
 const single=reviewStops.length===1
 $('through').max=reviewStops.length
 $('through').value=reviewStops.indexOf(through)+1||reviewStops.length
 $('timeline').hidden=N===1
 for(const id of ['earlier','later','through','viewAdded'])$(id).hidden=single
 $('viewTitle').textContent=base
 updateReview()
 $('viewer').showModal()
}
$('review').onclick=()=>openReview()
$('reviewHere').onclick=()=>{
 if(st===N&&filled.every((n,i)=>n===steps[i]))dialog(false)
 else openReview(st)
}
$('earlier').onclick=()=>{$('through').stepDown();updateReview()}
$('later').onclick=()=>{$('through').stepUp();updateReview()}
$('through').oninput=updateReview
$('viewer').onkeydown=e=>{
 if(e.target===$('through')||e.altKey||e.ctrlKey||e.metaKey)return
 if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
 e.preventDefault();$(e.key==='ArrowLeft'?'earlier':'later').click()
}
$('exportView').onclick=()=>{
 // A scrub and a click can arrive within the same animation frame.
 const layer=reviewLayer()
 if(reviewFrame){cancelAnimationFrame(reviewFrame);paintReview()}
 return savePng($('frame').firstChild,base+'-'+w+'-我的作品'+(layer<N?'-至第'+pad(layer)+'层':'')+styleSuffix(),{review:true})
}
$('resume').onclick=$('closeView').onclick=()=>$('viewer').close()
$('viewer').onclose=()=>{
 if($('viewer').open)return
 if(reviewFrame)cancelAnimationFrame(reviewFrame)
 reviewFrame=displayedLayer=0;reviewStops=[]
 $('frame').replaceChildren()
}
$('demo').onclick=()=>output(-2)
$('one').onclick=()=>output(st);$('all').onclick=()=>output(0);$('mine').onclick=()=>output(-1)
function dialog(help){
 if(op)return
 $('caption').textContent=help?'跟着图层拼一幅画':'存档与导出'
 $('how').hidden=!help
 $('manage').hidden=help
 if(!help)showSaveOptions()
 $('modal').showModal();$('modal').scrollTop=0
}
$('close').onclick=()=>$('modal').close();$('help').onclick=()=>dialog(true);$('files').onclick=()=>dialog(false)
ref.onload=draw
