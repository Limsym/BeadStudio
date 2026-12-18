function home(){cx=w/2;cy=h/2;z=1;focus=null;hover=-1;draw()}
function bounds(){let r=$('work').getBoundingClientRect();X=r.width;Y=r.height;let dpi=Math.min(2,devicePixelRatio||1);cvs.width=Math.round(X*dpi);cvs.height=Math.round(Y*dpi);ctx.setTransform(dpi,0,0,dpi,0,0);fit=Math.max(.25,Math.min((X-42)/w,(Y-36)/h));draw()}
function draw(){if(!raf)raf=requestAnimationFrame(paint)}
function paint(){
 raf=0;if(!w||!X)return
 cvs.style.cursor=mode===3&&tool!==4?(z*fit<10?"zoom-in":"crosshair"):"grab";scale=z*fit;let S=scale,a=mode>=2&&S>=16?30:0
 let clamp=(v,W,n)=>W-2*a>=n*S?n/2:Math.max((W/2-a-6)/S,Math.min(n-(W/2-a-6)/S,v))
 cx=clamp(cx,X,w);cy=clamp(cy,Y,h);L=X/2-cx*S;T=Y/2-cy*S
 let mini=$('map');mini.hidden=z<1.6||mode<2
 if(!mini.hidden){let mg=mini.getContext('2d');mg.drawImage(finished||(finished=result(false)),0,0,192,288)
 let x=Math.max(0,(a-L)/S*192/w),y=Math.max(0,(a-T)/S*192/w),b=Math.min(192,(X-L)/S*192/w)-x,r=Math.min(288,(Y-T)/S*192/w)-y
 mg.beginPath();mg.rect(0,0,192,288);mg.rect(x,y,b,r);mg.fillStyle='#0a202770';mg.fill('evenodd');mg.strokeStyle='white';mg.lineWidth=5;mg.strokeRect(x,y,b,r)}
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
  if(pixel){
   let l=Math.round(u),t=Math.round(v);g.fillStyle=css[c];g.fillRect(l,t,Math.round(u+S)-l,Math.round(v+S)-t)
  }else if(S<5){g.fillStyle=css[c];g.fillRect(u,v,S+.36,S+.36);g.fillStyle='#261c2d70';g.fillRect(u+S*.39,v+S*.39,S*.22,S*.22)}
  else g.drawImage(beads[c],u,v,S,S)
 }else if(plan||ghost){
 let alpha=ghost?.18:mode===2?1:tool===0&&c!==sel?.16:pixel?.46:.65
 g.globalAlpha=alpha;g.fillStyle=css[c];let gap=S<9?0:.8;g.fillRect(u+gap,v+gap,S-2*gap+(gap?0:.3),S-2*gap+(gap?0:.3));g.globalAlpha=1
 if(plan&&a){g.fillStyle=alpha<.3?'#9da19b':ink[c];g.fillText(P[c][0],u+S/2,v+S*.53)}
 }else if(S>5){g.fillStyle='#e0e5df';let k=Math.max(1,S*.1);g.fillRect(u+(S-k)/2,v+(S-k)/2,k,k)}
 }
 if(mode>=2&&S>=5&&(mode===2||guide&&steps[st]!==filled[st])){
 g.beginPath();for(let x=x1;x<=x2;x++)if(!(x%8)){g.moveTo(L+x*S,T);g.lineTo(L+x*S,T+h*S)}
 for(let y=y1;y<=y2;y++)if(!(y%8)){g.moveTo(L,T+y*S);g.lineTo(L+w*S,T+y*S)}
 g.strokeStyle='#24464544';g.lineWidth=1;g.stroke()
 }
 if(mode===3&&guide&&focus&&tool===0){let [i,j]=focus;let u=L+i%w*S,v=T+Math.floor(i/w)*S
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
cvs.style.cursor='crosshair'
function zoom(f,x=X/2,y=Y/2){
 let old=z;z=Math.max(1,Math.min(54/fit,z*f));let q=(1/old-1/z)/fit;cx+=(x-X/2)*q;cy+=(y-Y/2)*q;draw();status()
}
function cell(x,y){let u=Math.floor((x-L)/scale),v=Math.floor((y-T)/scale);return u>=0&&u<w&&v>=0&&v<h&&!(mode>=2&&scale>=16&&(x<30||y<30))?u+w*v:-1}
function dab(i){
 if(i<0||o[i]!==st||m[i]===(tool===3?0:1)||tool===0&&d[i]!==sel)return
 function set(j){m[j]=tool===3?0:1;op.ids.push(j)}
 set(i)
 if(tool===2){
 for(let k=0;k<op.ids.length;k++){let v=op.ids[k];for(let j of [v-w,v+w,v%w?v-1:-1,v%w<w-1?v+1:-1])if(o[j]===st&&d[j]===d[i]&&!m[j])set(j)}
 }
 draw()
}
function end(e){
 if(!op||op.id!==e.pointerId)return
 let a=op;op=null
 if(!a.pan&&a.ids.length){historyBack.push({ids:a.ids,st});if(historyBack.length>300)historyBack.shift();forward=[];recalc();save()
 if(focus&&a.ids.some(i=>i>=focus[0]&&i<=focus[1]))focus=null
 if(steps[st]===filled[st]){note('本层完成！');focus=null}
 else if(!counts[st][sel]){pick();focus=null;note('换到 '+P[sel][0]+' '+P[sel][1]+'，点击绿色按钮定位')}
 ui()
 }else if(!a.pan&&a.i>=0&&o[a.i]===st&&tool===0&&d[a.i]!==sel&&!m[a.i])note('这格需要 '+P[d[a.i]][0]+'，可切换「跟色」')
 else if(!a.pan&&a.i>=0&&o[a.i]!==st)note('这里没有本层的格子')
}
cvs.onpointerdown=e=>{
 if(op)return;e.preventDefault();let x=e.offsetX,y=e.offsetY,i=cell(x,y)
 if(mode===3&&scale<10&&tool!==2&&!space&&tool!==4&&e.button===0&&i>=0){z=26/fit;cx=i%w+.5;cy=Math.floor(i/w)+.5;status();draw();return}
 op={id:e.pointerId,pan:mode!==3||space||tool===4||e.button!==0,ids:[],i,x,y,cx,cy};cvs.setPointerCapture(e.pointerId)
 if(!op.pan)dab(i)
}
cvs.onpointermove=e=>{
 if(op&&op.id!==e.pointerId)return
 let x=e.offsetX,y=e.offsetY,i=cell(x,y)
 if(op?.pan){cx=op.cx-(x-op.x)/scale;cy=op.cy-(y-op.y)/scale;draw();return}
 if(op&&tool!==2){let n=Math.max(1,Math.ceil(Math.hypot(x-op.x,y-op.y)/scale*2));for(let k=1;k<=n;k++)dab(cell(op.x+(x-op.x)*k/n,op.y+(y-op.y)*k/n));op.x=x;op.y=y}
 if(i!==hover&&mode>=2){hover=i;status();draw()}
}
cvs.onpointerup=cvs.onpointercancel=cvs.onlostpointercapture=end
cvs.onpointerleave=()=>{hover=-1;status();draw()}
cvs.oncontextmenu=e=>e.preventDefault()
cvs.addEventListener('wheel',e=>{e.preventDefault();if(!op)zoom(Math.exp(-Math.max(-180,Math.min(180,e.deltaY))*.002),e.offsetX,e.offsetY)},{passive:false})
function rewind(src,dest){
 if(!src.length||op)return;let entry=src.pop();dest.push(entry)
 selectLayer(entry.st);for(let i of entry.ids)m[i]=1-m[i]
 recalc();mode=3;guide=true;sel=d[entry.ids[0]];if(!counts[st][sel])pick();focus=null;save();ui()
}
$('undo').onclick=()=>rewind(historyBack,forward);$('redo').onclick=()=>rewind(forward,historyBack)
window.onkeydown=e=>{if(document.querySelector('dialog[open]')||e.target.tagName==='SELECT')return
 if(e.code==='Space'){space=true;e.preventDefault()}
 if(e.ctrlKey||e.metaKey){let k=e.key.toLowerCase();if(k==='z'||k==='y'){e.preventDefault();$(k==='y'||e.shiftKey?'redo':'undo').click()}}
}
window.onkeyup=e=>{if(e.code==='Space')space=false};window.onblur=()=>space=false
$('fit').onclick=()=>{home();status()};$('minus').onclick=()=>zoom(1/1.45);$('plus').onclick=()=>zoom(1.45);$('size').onchange=e=>load(+e.target.value)
$('start').onclick=()=>locate();$('prev').onclick=()=>stage(st-1);$('next').onclick=()=>stage(st+1)
$('solo').onclick=()=>{if(mode<2){mode=2;home()}solo=!solo;ui()};$('hide').onclick=()=>{guide=!guide;focus=null;ui()}
;[...$('modes').children].forEach((el,i)=>el.onclick=()=>switchTo(i))
;[...$('brushes').children].forEach((el,i)=>el.onclick=()=>{tool=i;if(i===2)guide=true;ui()})

$('map').onclick=e=>{cx=e.offsetX/$('map').clientWidth*w;cy=e.offsetY/$('map').clientHeight*h;focus=null;hover=-1;ui()}
function bulk(all){
 if(op)return
 let ids=[],color=sel
 for(let i=0;i<d.length;i++)if(!m[i]&&o[i]===st&&(all||sel===d[i])){ids.push(i);m[i]=1}
 if(!ids.length)return
 historyBack.push({ids,st});if(historyBack.length>300)historyBack.shift();forward=[]
 recalc();pick();mode=3;tool=0;guide=filled[st]!==steps[st];home();save();ui()
 note((all?'本层完成':P[color][0]+' 已填满')+' · 新增 '+fmt(ids.length)+' 颗，可撤销')
 let selected=$('colors').querySelector('.on');if(selected)$('colors').scrollTop=selected.getBoundingClientRect().top-$('colors').getBoundingClientRect().top+$('colors').scrollTop-10
}
$('fillLayer').onclick=()=>bulk(true);$('fillColor').onclick=()=>bulk(false)
$('bucket').onclick=()=>{mode=3;tool=2;guide=true;focus=null;ui();note('点色块，填满相连的同色格')}
