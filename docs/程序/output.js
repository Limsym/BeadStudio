function chart(s){
 let d=s?layers[s]:finalGrid,o=d.map(c=>c===255?0:s)
 let S=26,M=64,W=Math.max(1200,w*S+2*M),H=h*S,u=222,cols=Math.floor((W-100)/258),list=P.map((_,i)=>i).filter(c=>s?nums[s][c]:d.includes(c))
 let a=make(W,H+u+135+Math.ceil(list.length/cols)*55),g=a.getContext('2d')
 g.fillStyle='#fffef9';g.fillRect(0,0,W,a.height);g.textBaseline='middle'
 function label(x,y,t,f=25,c='#234144'){g.fillStyle=c;g.font='600 '+f+'px "Microsoft YaHei UI",sans-serif';g.fillText(t,x,y,W-2*M)}
 label(M,57,base+'      ·      '+(s?pad(s)+'   '+lessons[s][0]:'整幅色号图'),42)
 label(M,125,w+' × '+h+'     /     '+fmt(s?steps[s]:d.length)+' 颗     /     每 8 格一组     /     '+(s?'只拼带色号的格子，淡色显示前序图层。':'从左上角第 1 行、第 1 列开始。'),24,'#427872')
 g.textAlign='center'
 for(let x=0;x<w;x++)for(let y=0;y<h;y++){
 let i=x+y*w,c=d[i],p=M+x*S,q=u+y*S
 if(s&&c===255)c=topAt(i,s-1,false);if(c!==255){g.globalAlpha=s&&o[i]<s?.21:1;g.fillStyle=css[c];g.fillRect(p,q,S,S);g.globalAlpha=1
 if(!s||s===o[i]){g.fillStyle=ink[c];g.font='bold 15px Consolas,monospace';g.fillText(P[c][0],p+S/2,q+S/2+1)}}
 }
 for(let k=0;k<2;k++)for(let i=0;i<=(k?h:w);i++){
 let p=M+(k?0:i*S),q=u+(k?i*S:0)
 g.strokeStyle=i%8?'#41504f33':'#1d4146c9';g.lineWidth=i%8?1:2;g.beginPath();g.moveTo(p,q);g.lineTo(p+(k?w*S:0),q+(k?0:H));g.stroke()
 if(i<(k?h:w))for(let j of [0,1])label(k?(j?w*S+1.5*M:M/2):p+S/2,k?q+S/2:(j?u+H+28:u-28),i+1,i%8?14:16,i%8?'#516767':'#007565')
 }
 g.textAlign='left';list.forEach((c,i)=>{let x=M+i%cols*(W-2*M)/cols,y=u+H+98+Math.floor(i/cols)*55;g.drawImage(beads[c],x,y-20,40,40)
 label(x+51,y,P[c][0]+'  '+P[c][1]+'  × '+(s?nums[s][c]:d.reduce((n,v)=>n+(v===c),0)),21)})
 return a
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
function download(url,file){let el=document.createElement('a');el.href=url;el.download=file;el.click();$('modal').close()}
function savePng(canvas,name){
 canvas.toBlob(blob=>{
  if(!blob){note('图片过大，请换桌面浏览器');return}
  const url=URL.createObjectURL(blob)
  download(url,name+'.png')
  setTimeout(()=>URL.revokeObjectURL(url),60000)
 })
}
function styleSuffix(){return pixel?'-方块像素':'-拼豆'}
function output(s){
 const name=s<0?(s===-1?'我的作品':'完整示范')+styleSuffix():s?pad(s)+lessons[s][0]:'总图'
 savePng(s<0?result(s===-1):chart(s),base+'-'+w+'-'+name)
}

// Use exactly the same composite for viewing and exporting. The timeline is
// independent of the drawing layer, camera, tools and undo history.
let reviewStops=[],reviewFrame=0,displayedLayer=0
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
function openReview(){
 if(op||!filled.some(Boolean))return
 // A layer with no placed beads would repeat the previous image.
 reviewStops=filled.map((count,i)=>count?i:0).filter(Boolean)
 displayedLayer=0
 const single=reviewStops.length===1
 $('through').max=reviewStops.length
 $('through').value=reviewStops.length
 $('timeline').hidden=N===1
 for(const id of ['earlier','later','through','viewAdded'])$(id).hidden=single
 $('viewTitle').textContent=base
 updateReview()
 $('viewer').showModal()
}
$('review').onclick=openReview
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
 savePng($('frame').firstChild,base+'-'+w+'-我的作品'+(layer<N?'-至第'+pad(layer)+'层':'')+styleSuffix())
}
$('resume').onclick=$('closeView').onclick=()=>$('viewer').close()
$('viewer').onclose=()=>{
 if($('viewer').open)return
 if(reviewFrame)cancelAnimationFrame(reviewFrame)
 reviewFrame=displayedLayer=0;reviewStops=[]
 $('frame').replaceChildren()
}
$('demo').onclick=()=>output(-2)
$('packArt').onclick=()=>{
 if(online&&deferredArt.has(ART)){
  download('./'+deferredArt.get(ART).file,base+'.bead.json')
  return
 }
 let url=URL.createObjectURL(new Blob([JSON.stringify(ART)],{type:'application/json'}))
 download(url,base+'.bead.json');setTimeout(()=>URL.revokeObjectURL(url),60000)
}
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
