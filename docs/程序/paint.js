function draw(){if(!raf)raf=requestAnimationFrame(paint)}
// The navigator needs solid colour cells. Sampling bead holes from the large
// export canvas at thumbnail scale creates dark stripes on the fine board.
let mapGrid=null,mapImage=null,mapRect,mapPalette=null
function sizeMap(){
 const mini=$('map'),s=Math.min(58/w,90/h),dpi=192/58
 // A panoramic chart can be just two CSS pixels high. Keep the picture
 // proportional and let the shaded margins act as a larger drag surface.
 const width=Math.max(32,w*s),height=Math.max(32,h*s)
 mini.style.width=width+'px';mini.style.height=height+'px'
 mini.width=Math.round(width*dpi);mini.height=Math.round(height*dpi)
 const u=Math.round(w*s*dpi),v=Math.round(h*s*dpi)
 mapRect={left:Math.round((mini.width-u)/2),top:Math.round((mini.height-v)/2),width:u,height:v}
}
function drawMap(inset){
 const mini=$('map')
 mini.hidden=z<=1||mode<2
 if(mini.hidden||!mini.clientWidth)return
 const tones=currentPhysical()?physicalStyle.paletteRGB:paletteRGB
 if(mapGrid!==finalGrid||mapPalette!==tones){
  mapGrid=finalGrid;mapPalette=tones
  mapImage=make(w,h)
  paintGrid(mapImage,[finalGrid],tones)
 }
 const {left,top,width:mw,height:mh}=mapRect
 const g=mini.getContext('2d'),sx=mw/w,sy=mh/h
 g.save()
 if(left||top){
  g.fillStyle='#e4ede8';g.fillRect(0,0,mini.width,mini.height)
  g.translate(left,top)
 }
 g.imageSmoothingEnabled=false
 g.drawImage(mapImage,0,0,mw,mh)
 const x=Math.max(0,(inset-L)/scale*sx),y=Math.max(0,(inset-T)/scale*sy)
 const width=Math.min(mw,(X-L)/scale*sx)-x,height=Math.min(mh,(Y-T)/scale*sy)-y
 g.beginPath();g.rect(0,0,mw,mh);g.rect(x,y,width,height)
 g.fillStyle='#0a202759';g.fill('evenodd')
 if(showingMatches()){
  g.fillStyle='#0927329e';g.fillRect(0,0,mw,mh)
  g.fillStyle='#a0ffce'
  const pad=counts[st][sel]<=50?4:1
  for(const [i,j] of runsIn(0,0,w,h)){
   g.fillRect(i%w*sx-pad,Math.floor(i/w)*sy-pad,(j-i+1)*sx+2*pad,sy+2*pad)
  }
 }
 const dx=width===mw?Math.min(left,10):0,dy=height===mh?Math.min(top,10):0
 g.beginPath();g.rect(x-dx,y-dy,width+2*dx,height+2*dy)
 g.strokeStyle='#15383b';g.lineWidth=8;g.stroke()
 g.strokeStyle='white';g.lineWidth=4;g.stroke()
 const dest=previewStop()
 if(dest&&!visiblePart(dest)){
  g.beginPath()
  g.arc((dest[0]%w+dest[1]%w+1)*sx/2,(Math.floor(dest[0]/w)+runRows(dest)/2)*sy,9,0,Math.PI*2)
  g.strokeStyle='white';g.lineWidth=5;g.stroke()
  g.fillStyle=previewBlue;g.fill()
 }
 g.restore()
}
function fewMatches(){return counts[st][sel]<=50}
// A ring helps locate a stray bead. Nearby gaps must stay dark so the
// outline cannot make two small runs look like one solid patch.
function markIsolated(g,runs){
 const s=scale
 g.beginPath()
 for(const [i,j] of runs){
  const width=(j-i+1)*s
  if(width>=8||focus&&focus[0]>=i&&focus[0]<=j)continue
  const row=Math.floor(i/w)
  if(runs.some(([a,b])=>i!==a&&Math.abs(Math.floor(a/w)-row)*s<12&&
   Math.max(a%w-j%w,i%w-b%w)*s<12))continue
  const x=L+i%w*s+width/2,y=T+(row+.5)*s,r=Math.max(5,width/2+2)
  g.moveTo(x+r,y);g.arc(x,y,r,0,Math.PI*2)
 }
 g.lineWidth=2.5;g.strokeStyle='#004840';g.stroke()
 g.lineWidth=1.25;g.strokeStyle='#afffdf';g.stroke()
}
function drawMatches(g,x1,y1,x2,y2){
 const runs=runsIn(x1,y1,x2,y2)
 const inset=scale>=16?30:0
 const inView=runs.some(([i,j])=>L+(j%w+.5)*scale>=inset&&L+(i%w+.5)*scale<X&&
  T+(Math.floor(i/w)+.5)*scale>=inset&&T+(Math.floor(i/w)+.5)*scale<Y)
 if(!op&&!inView){
  const target=closestTarget()
  if(target){
   $('outside').textContent='移到下一处 '+chartCode(sel)+'　'+directionTo(target)
   $('outside').hidden=false
  }
 }
 const s=scale,sparse=fewMatches(),tiny=s<8
 g.save()
 g.fillStyle=tiny?'#0b232bc4':'#122f37a8';g.fillRect(L,T,w*s,h*s)
 if(tiny&&sparse)markIsolated(g,runs)
 g.beginPath()
 for(const [i,j] of runs){
  g.rect(L+i%w*s,T+Math.floor(i/w)*s,(j-i+1)*s,s)
 }
 g.lineJoin='round'
 g.strokeStyle='#004840';g.lineWidth=tiny?Math.min(s*.95,4):sparse?5:2;g.stroke()
 g.strokeStyle='#afffdf';g.lineWidth=tiny?Math.min(s*.64,2.5):sparse?3:1;g.stroke()
 g.fillStyle=css[sel];g.fill()
 if(tiny&&sparse&&ink[sel]==='#fff'){
  g.strokeStyle='#afffdf99';g.lineWidth=Math.min(.8,s*.22);g.stroke()
 }
 for(const [i,j] of runs){
  const v=T+Math.floor(i/w)*s
  for(let k=i;k<=j;k++){
   const u=L+k%w*s
   if(s>=7||sparse&&s>=4){
    g.strokeStyle=tiny&&ink[sel]==='#fff'?'#afffdf66':'#0f423d99'
    g.lineWidth=1;g.strokeRect(u+.5,v+.5,s-1,s-1)
   }
   if(s>=16){
    g.fillStyle=ink[sel];g.fillText(chartCode(sel),u+s/2,v+s*.53,s-3)
   }
  }
 }
 g.restore()
}
function canvasCursor(){
 if(op?.pan)return 'grabbing'
 if(mode===3&&op?.brush===3)return 'crosshair'
 return mode===3&&tool!==4&&!space?'crosshair':'grab'
}
// The board and the 5 × 5 detail use the same colours for the active run.
function outlineTarget(g,x,y,width,height,line=2){
 g.strokeStyle=spotlight?'#402906':'white';g.lineWidth=line*2
 g.strokeRect(x,y,width,height)
 g.strokeStyle=spotlight?'#ffcf43':'#05665a';g.lineWidth=line
 g.strokeRect(x,y,width,height)
}
// Keep the stationary paper shadow out of the canvas repaint path. Crop
// its offscreen edges well past the shadow blur when deeply zoomed.
let paperInset=''
function drawPaper(g){
 const right=X-L-w*scale,bottom=Y-T-h*scale
 const inset=[T,right,bottom,L].map(n=>Math.max(-48,n-2)+'px').join(' ')
 if(inset!==paperInset){$('work').style.setProperty('--paper-inset',inset);paperInset=inset}
 g.clearRect(0,0,X,Y)
 g.fillStyle=mode===1?'#615256':'#fbfbf7'
 g.fillRect(L-2,T-2,w*scale+4,h*scale+4)
}
let paintedTarget=null,paintedRegion=null
// Draw a small amber diamond above the guide, never on the saved artwork.
function markMistake(g,x,y,s){
 const r=Math.min(6,s*.27),u=x+s-r,v=y+r
 g.beginPath()
 g.moveTo(u,v-r);g.lineTo(u+r,v);g.lineTo(u,v+r);g.lineTo(u-r,v);g.closePath()
 g.fillStyle='#ff941f';g.fill()
 if(s>=8){
  g.strokeStyle='#58250a';g.lineWidth=Math.min(3,r*.65);g.stroke()
  g.strokeStyle='#fff8e6';g.lineWidth=Math.min(1.5,r*.32);g.stroke()
 }
}
function paint(){
 paintedTarget=paintedRegion=null
 raf=0;if(!w||!X)return
 cvs.style.cursor=canvasCursor()
 const a=positionBoard(),S=scale
 if(!$('outside').hidden)$('outside').hidden=true
 if(mode===3&&!op&&!pinch)syncVisibleTarget()
 updateFrameButton()
 drawMap(a)
 paintInspection()
 const guiding=mode===3&&guide&&steps[st]!==filled[st]
 const g=ctx
 drawPaper(g)
 if(mode===0){
  const task=online&&deferredArt.get(ART)
  if(task){
   g.save();g.textAlign='center';g.font='14px sans-serif';g.fillStyle='#245957'
   const failed=task.mismatch?'原画与图纸不符':'原画未能加载'
   g.fillText(task.failed?failed+'，点「原画」重试':'正在加载高清原画…',X/2,Y/2,Math.max(1,X-16))
   g.restore()
  }else if(ref.naturalWidth&&ref.naturalHeight){
   // A square study can have a portrait (or landscape) reference.
   const k=Math.min(w*S/ref.naturalWidth,h*S/ref.naturalHeight)
   const width=ref.naturalWidth*k,height=ref.naturalHeight*k
   g.drawImage(ref,L+(w*S-width)/2,T+(h*S-height)/2,width,height)
  }
  return
 }
 let x1=Math.max(0,Math.floor(-L/S)),x2=Math.min(w,Math.ceil((X-L)/S)),y1=Math.max(0,Math.floor(-T/S)),y2=Math.min(h,Math.ceil((Y-T)/S))
 g.textAlign='center';g.textBaseline='middle';g.font='bold '+Math.min(15,Math.floor(S*.65))+'px Consolas,monospace'
 if(S<16)paintOverview(g,guiding)
 else paintDetail(g,guiding,x1,y1,x2,y2)
 if(mode>=2&&S>=5&&(mode===2||guide&&steps[st]!==filled[st])){
 const interval=currentPhysical()?5:8
 g.beginPath();for(let x=x1;x<=x2;x++)if(!(x%interval)){g.moveTo(L+x*S,T);g.lineTo(L+x*S,T+h*S)}
 for(let y=y1;y<=y2;y++)if(!(y%interval)){g.moveTo(L,T+y*S);g.lineTo(L+w*S,T+y*S)}
 g.strokeStyle='#24464544';g.lineWidth=1;g.stroke()
 }
 paintedRegion=activeRegion()
 if(paintedRegion)drawRegion(g,paintedRegion)
 if(showingMatches())drawMatches(g,x1,y1,x2,y2)
 if(mode===3&&guide&&focus&&tool<=2){
  paintedTarget=focus
  const i=focus[0],u=L+i%w*S,v=T+Math.floor(i/w)*S
  // Keep the outer stroke short of the neighbouring cell centres, even
  // when a row is just two CSS pixels tall.
  const line=Math.min(2,S*.45),pad=Math.min(1,S*.45-line)
  outlineTarget(g,u-pad,v-pad,runCols(focus)*S+2*pad,runRows(focus)*S+2*pad,line)
  // At one or two pixels per bead a hollow outline can disappear into
  // the artwork. Fill its centre without extending into adjacent cells.
  if(S<3&&guidedAxes()){
   g.fillStyle=spotlight?'#ffcf43':'#005a48'
   g.fillRect(u,v,runCols(focus)*S,runRows(focus)*S)
  }
 }
 if(!currentPhysical()&&(mode===2||mode===3&&guide)){
  for(const i of wrong.keys()){
   const x=i%w,y=Math.floor(i/w)
   if(x>=x1&&x<x2&&y>=y1&&y<y2)markMistake(g,L+x*S,T+y*S,S)
  }
 }
 // At fit scale a physical chart still needs coarse coordinate references.
 // The normal zoomed ruler remains the same as the digital blueprint.
 if(currentPhysical()&&!a&&S>=5){
  g.fillStyle='#355f5e';g.font='10px Consolas,monospace'
  const mark=n=>n===0||(n+1)%5===0
  if(T>=12)for(let x=x1;x<x2;x++)if(mark(x))g.fillText(x+1,L+(x+.5)*S,T-7)
  if(L>=12)for(let y=y1;y<y2;y++)if(mark(y))g.fillText(y+1,L-9,T+(y+.5)*S)
 }
 if(a){
 let left=Math.max(0,L-a),top=Math.max(0,T-a)
 g.fillStyle='#f2f4effa';g.fillRect(left,top,a,h*S+a);g.fillRect(left,top,w*S+a,a)
 g.fillStyle='#355f5e';g.font='11px Consolas,monospace'
 for(let x=x1;x<x2;x++)if(L+(x+.5)*S>=left+a&&((currentPhysical()?x===0||(x+1)%5===0:!(x%4))||S>=24))g.fillText(x+1,L+(x+.5)*S,top+a/2)
 for(let y=y1;y<y2;y++)if(T+(y+.5)*S>=top+a)g.fillText(y+1,left+a/2,T+(y+.5)*S)
 }
}
