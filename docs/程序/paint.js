function draw(){if(!raf)raf=requestAnimationFrame(paint)}
// The navigator needs solid colour cells. Sampling bead holes from the large
// export canvas at thumbnail scale creates dark stripes on the fine board.
let mapGrid=null,mapImage=null
function drawMap(inset){
 const mini=$('map')
 mini.hidden=z<=1||mode<2
 if(mini.hidden||!mini.clientWidth)return
 if(mapGrid!==finalGrid){
  mapGrid=finalGrid
  mapImage=make(w,h)
  const g=mapImage.getContext('2d')
  finalGrid.forEach((c,i)=>{g.fillStyle=css[c];g.fillRect(i%w,Math.floor(i/w),1,1)})
 }
 const g=mini.getContext('2d'),sx=mini.width/w,sy=mini.height/h
 g.imageSmoothingEnabled=false
 g.drawImage(mapImage,0,0,mini.width,mini.height)
 const x=Math.max(0,(inset-L)/scale*sx),y=Math.max(0,(inset-T)/scale*sy)
 const width=Math.min(mini.width,(X-L)/scale*sx)-x,height=Math.min(mini.height,(Y-T)/scale*sy)-y
 g.beginPath();g.rect(0,0,mini.width,mini.height);g.rect(x,y,width,height)
 g.fillStyle='#0a202759';g.fill('evenodd')
 if(spotlight&&mode===3){
  g.fillStyle='#0927329e';g.fillRect(0,0,mini.width,mini.height)
  g.fillStyle='#a0ffce'
  const pad=counts[st][sel]<=50?4:1
  for(const [i,j] of runsIn(0,0,w,h)){
   g.fillRect(i%w*sx-pad,Math.floor(i/w)*sy-pad,(j-i+1)*sx+2*pad,sy+2*pad)
  }
 }
 g.strokeStyle='#15383b';g.lineWidth=8;g.strokeRect(x,y,width,height)
 g.strokeStyle='white';g.lineWidth=4;g.strokeRect(x,y,width,height)
}
// Trace remaining runs twice so even a single pale bead stands out against
// light and dark areas. The hit targets stay on the original grid.
function drawMatches(g,x1,y1,x2,y2){
 const runs=runsIn(x1,y1,x2,y2)
 const inset=scale>=16?30:0
 const inView=runs.some(([i,j])=>L+(j%w+.5)*scale>=inset&&L+(i%w+.5)*scale<X&&
  T+(Math.floor(i/w)+.5)*scale>=inset&&T+(Math.floor(i/w)+.5)*scale<Y)
 if(!op&&!inView){
  const target=closestTarget()
  if(target){
   $('outside').textContent='移到下一处 '+P[sel][0]+'　'+directionTo(target)
   $('outside').hidden=false
  }
 }
 const s=scale,sparse=counts[st][sel]<=50
 const pad=sparse&&s<8?Math.max(1,(8-s)/2):0
 g.save()
 g.fillStyle='#122f37a8';g.fillRect(L,T,w*s,h*s)
 g.beginPath()
 for(const [i,j] of runs){
  g.rect(L+i%w*s-pad,T+Math.floor(i/w)*s-pad,(j-i+1)*s+2*pad,s+2*pad)
 }
 g.lineJoin='round'
 g.strokeStyle='#004840';g.lineWidth=sparse?5:2;g.stroke()
 g.strokeStyle='#afffdf';g.lineWidth=sparse?3:1;g.stroke()
 g.fillStyle=css[sel]
 if(!pad)g.fill()
 for(const [i,j] of runs){
  const v=T+Math.floor(i/w)*s
  if(pad)g.fillRect(L+i%w*s,v,(j-i+1)*s,s)
  for(let k=i;k<=j;k++){
   const u=L+k%w*s
   if(s>=7||sparse&&s>=4){
    g.strokeStyle='#0f423d99';g.lineWidth=1;g.strokeRect(u+.5,v+.5,s-1,s-1)
   }
   if(s>=16){
    g.fillStyle=ink[sel];g.fillText(P[sel][0],u+s/2,v+s*.53,s-3)
   }
  }
 }
 g.restore()
}
function canvasCursor(){
 if(op?.pan)return 'grabbing'
 return mode===3&&tool!==4&&!space?'crosshair':'grab'
}
// The board and the 5 × 5 detail use the same colours for the active run.
function outlineTarget(g,x,y,width,height,line=2){
 g.strokeStyle=spotlight?'#402906':'white';g.lineWidth=line*2
 g.strokeRect(x,y,width,height)
 g.strokeStyle=spotlight?'#ffcf43':'#05665a';g.lineWidth=line
 g.strokeRect(x,y,width,height)
}
function paint(){
 raf=0;if(!w||!X)return
 cvs.style.cursor=canvasCursor()
 scale=z*fit;let S=scale,a=mode>=2&&S>=16?30:0
 let clamp=(v,W,n)=>W-2*a>=n*S?n/2:Math.max((W/2-a-6)/S,Math.min(n-(W/2-a-6)/S,v))
 cx=clamp(cx,X,w);cy=clamp(cy,Y,h);L=X/2-cx*S;T=Y/2-cy*S
 if(!$('outside').hidden)$('outside').hidden=true
 if(mode===3&&!op){
  if(focus&&visiblePart(focus)!==focus){suggestTarget();updateLesson()}
  else if(outsideTarget){
   const visible=visiblePart(outsideTarget)
   if(visible){focus=visible;outsideTarget=null;updateLesson()}
  }
 }
 drawMap(a)
 paintInspection()
 const guiding=mode===3&&guide&&steps[st]!==filled[st]
 let g=ctx;g.clearRect(0,0,X,Y);g.save();g.shadowColor='#23423c24';g.shadowBlur=18;g.shadowOffsetY=5;g.fillStyle=mode===1?'#615256':'#fbfbf7';g.fillRect(L-2,T-2,w*S+4,h*S+4);g.restore()
 if(mode===0){
  const task=online&&deferredArt.get(ART)
  if(task){
   g.save();g.textAlign='center';g.font='14px sans-serif';g.fillStyle='#245957'
   g.fillText(task.failed?'原画未能加载，点「原画」重试':'正在加载高清原画…',X/2,Y/2)
   g.restore()
  }else if(ref.naturalWidth)g.drawImage(ref,L,T,w*S,h*S)
  return
 }
 if(!pixel&&mode===1&&S<10){if(!finished)finished=result(false);g.imageSmoothingQuality="high";g.drawImage(finished,L,T,w*S,h*S);g.imageSmoothingQuality="low";return}
 let x1=Math.max(0,Math.floor(-L/S)),x2=Math.min(w,Math.ceil((X-L)/S)),y1=Math.max(0,Math.floor(-T/S)),y2=Math.min(h,Math.ceil((Y-T)/S))
 g.textAlign='center';g.textBaseline='middle';g.font='bold '+Math.min(15,Math.floor(S*.48))+'px Consolas,monospace'
 for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++){
 let i=x+y*w,c=d[i],s=o[i],u=L+x*S,v=T+y*S
 let plan=s===st&&(mode===2||mode===3&&guide&&!m[i]),ghost=false,placed=false
 if(mode===1){c=finalGrid[i];placed=true}
 else if(!plan){
   c=solo?(mode===3&&m[i]?d[i]:255):topAt(i,st,mode===3)
   ghost=mode===2&&c!==255;placed=mode===3&&c!==255
 }
 if(placed){
  // Fade only previously placed lower layers while tracing this layer.
  if(guiding&&!m[i])g.globalAlpha=.38
  if(pixel){
   let l=Math.round(u),t=Math.round(v);g.fillStyle=css[c];g.fillRect(l,t,Math.round(u+S)-l,Math.round(v+S)-t)
  }else if(S<5){g.fillStyle=css[c];g.fillRect(u,v,S+.36,S+.36);g.fillStyle='#261c2d70';g.fillRect(u+S*.39,v+S*.39,S*.22,S*.22)}
  else g.drawImage(beads[c],u,v,S,S)
  g.globalAlpha=1
 }else if(plan||ghost){
  const muted=mode===3&&tool===0&&c!==sel
  const gap=S<9?0:1
  g.globalAlpha=ghost?.19:mode===2?1:muted?.16:pixel?.52:.77
  g.fillStyle=css[c]
  g.fillRect(u+gap,v+gap,S-2*gap+(gap?0:.3),S-2*gap+(gap?0:.3))
  g.globalAlpha=1
  if(plan&&mode===3&&!muted&&S>=9){
   g.strokeStyle='#175e5c80';g.lineWidth=1
   g.strokeRect(u+.5,v+.5,S-1,S-1)
  }
  if(plan&&a){
   g.fillStyle=muted?'#727774':mode===2?ink[c]:pixel?'#192829':hintInk[c]
   g.fillText(P[c][0],u+S/2,v+S*.53,S-3)
  }
 }else if(S>5){g.fillStyle='#e0e5df';let k=Math.max(1,S*.1);g.fillRect(u+(S-k)/2,v+(S-k)/2,k,k)}
 }
 if(mode>=2&&S>=5&&(mode===2||guide&&steps[st]!==filled[st])){
 g.beginPath();for(let x=x1;x<=x2;x++)if(!(x%8)){g.moveTo(L+x*S,T);g.lineTo(L+x*S,T+h*S)}
 for(let y=y1;y<=y2;y++)if(!(y%8)){g.moveTo(L,T+y*S);g.lineTo(L+w*S,T+y*S)}
 g.strokeStyle='#24464544';g.lineWidth=1;g.stroke()
 }
 if(mode===3&&spotlight)drawMatches(g,x1,y1,x2,y2)
 if(mode===3&&guide&&focus&&tool<=2){
  const [i,j]=focus,u=L+i%w*S,v=T+Math.floor(i/w)*S
  const pad=S<8?2:1
  outlineTarget(g,u-pad,v-pad,(j-i+1)*S+2*pad,S+2*pad)
 }
 if(a){
 let left=Math.max(0,L-a),top=Math.max(0,T-a)
 g.fillStyle='#f2f4effa';g.fillRect(left,top,a,h*S+a);g.fillRect(left,top,w*S+a,a)
 g.fillStyle='#355f5e';g.font='11px Consolas,monospace'
 for(let x=x1;x<x2;x++)if(L+(x+.5)*S>=left+a&&(!(x%4)||S>=24))g.fillText(x+1,L+(x+.5)*S,top+a/2)
 for(let y=y1;y<y2;y++)if(T+(y+.5)*S>=top+a)g.fillText(y+1,left+a/2,T+(y+.5)*S)
 }
}
