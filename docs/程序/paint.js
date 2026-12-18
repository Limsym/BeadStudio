function draw(){if(!raf)raf=requestAnimationFrame(paint)}
function paint(){
 raf=0;if(!w||!X)return
 cvs.style.cursor=mode===3&&tool!==4&&!space?(z*fit<10&&tool!==2?"zoom-in":"crosshair"):op?.pan?"grabbing":"grab";scale=z*fit;let S=scale,a=mode>=2&&S>=16?30:0
 let clamp=(v,W,n)=>W-2*a>=n*S?n/2:Math.max((W/2-a-6)/S,Math.min(n-(W/2-a-6)/S,v))
 cx=clamp(cx,X,w);cy=clamp(cy,Y,h);L=X/2-cx*S;T=Y/2-cy*S
 let mini=$('map');mini.hidden=z<=1||mode<2
 if(!mini.hidden){let mg=mini.getContext('2d');mg.drawImage(finished||(finished=result(false)),0,0,192,mini.height)
 let x=Math.max(0,(a-L)/S*192/w),y=Math.max(0,(a-T)/S*192/w),b=Math.min(192,(X-L)/S*192/w)-x,r=Math.min(mini.height,(Y-T)/S*192/w)-y
 mg.beginPath();mg.rect(0,0,192,mini.height);mg.rect(x,y,b,r);mg.fillStyle='#0a202770';mg.fill('evenodd');mg.strokeStyle='white';mg.lineWidth=5;mg.strokeRect(x,y,b,r)}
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
 if(mode===3&&guide&&focus&&tool<=2&&S>=10){let [i,j]=focus;let u=L+i%w*S,v=T+Math.floor(i/w)*S
 for(let k of [4,2]){g.strokeStyle=k===4?'white':'#05665a';g.lineWidth=k;g.strokeRect(u-1,v-1,(j-i+1)*S+2,S+2)}}
 if(mode>=2&&hover>=0&&S>7){g.strokeStyle='#183439';g.lineWidth=1.8;g.strokeRect(L+hover%w*S,T+Math.floor(hover/w)*S,S,S)}
 if(a){
 let left=Math.max(0,L-a),top=Math.max(0,T-a)
 g.fillStyle='#f2f4effa';g.fillRect(left,top,a,h*S+a);g.fillRect(left,top,w*S+a,a)
 g.fillStyle='#355f5e';g.font='11px Consolas,monospace'
 for(let x=x1;x<x2;x++)if(L+(x+.5)*S>=left+a&&(!(x%4)||S>=24))g.fillText(x+1,L+(x+.5)*S,top+a/2)
 for(let y=y1;y<y2;y++)if(T+(y+.5)*S>=top+a)g.fillText(y+1,left+a/2,T+(y+.5)*S)
 }
}
