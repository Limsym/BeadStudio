const $=id=>document.getElementById(id), cvs=$('canvas'),ctx=cvs.getContext('2d'),ref=new Image(),pad=n=>('0'+n).slice(-2),fmt=n=>n.toLocaleString('en-US'), decode=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0)),encode=a=>{let t='';for(let i=0;i<a.length;i+=16384)t+=String.fromCharCode(...a.subarray(i,i+16384));return btoa(t)}, make=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const online=/^https?:$/.test(location.protocol)
let pixel=false,spotlight=false,pendingOnly=false
try{pixel=localStorage.getItem('BeadStudio:style')==='pixel'}catch{}
function styleChange(value,initial=false){
 pixel=value;active('styles',pixel?1:0)
 if(initial)return
 try{localStorage.setItem('BeadStudio:style',pixel?'pixel':'bead')}catch{}
 if(!ART)return
 beads=css.map(bead);finished=null;ui()
 if(mode===0||mode===2)note('已切换，成品和拼板中可查看效果')
}
$('round').onclick=()=>styleChange(false)
$('square').onclick=()=>styleChange(true)
styleChange(pixel,true)
let ART,P,lessons,css,ink,hintInk,base,beads,N,workID
const sizeID=b=>b.w+'x'+b.h, identity=a=>a.id+'@'+a.revision
function selectWork(a){
 if(ART)commitView()
 ART=a;workID=identity(a);P=a.palette;lessons=[[],...a.lessons];N=a.lessons.length
 base=[a.series,a.title].filter(Boolean).join(' · ')
 document.title=base+' / 拼豆工坊';$('currentWork').textContent=base
 $('size').replaceChildren(...a.boards.map((b,j)=>new Option(b.w+' × '+b.h+'　'+(b.name||''),j)))
 ref.src=a.reference
 css=P.map(q=>'#'+q[2])
 function labelInk(alpha){
  // Contrast against the actual composited hint, including its paper backing.
  return P.map(q=>{
   const rgb=q[2].match(/../g).map((v,i)=>{
    let c=(parseInt(v,16)*alpha+[251,251,247][i]*(1-alpha))/255
    return c<=.04045?c/12.92:((c+.055)/1.055)**2.4
   })
   return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.19?'#171e21':'#fff'
  })
 }
 ink=labelInk(1);hintInk=labelInk(.77)

 beads=css.map(bead)
 let entry=book.works[workID]||{current:'',boards:{}}
 snapshots={...entry.boards}
 let index=ART.boards.findIndex(b=>sizeID(b)===entry.current)
 load(index<0?a.defaultSize:index);bounds()
}
function bead(c){
 const a=make(72,72),g=a.getContext('2d');if(pixel){g.fillStyle=c;g.fillRect(0,0,72,72);return a}g.translate(36,36)
 function ring(r,s,f){g.fillStyle=f;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.arc(0,0,s,0,Math.PI*2,true);g.fill('evenodd')}
 function shade(x,y,u,v,list){let z=g.createLinearGradient(x,y,u,v);list.forEach(([i,f])=>z.addColorStop(i,f));return z}
 ring(35,9,c);ring(35,10,shade(-20,-29,19,31,[[0,'#ffffff94'],[.12,'#ffffff19'],[.46,'#ffffff00'],[.82,'#0000000c'],[1,'#1f111380']]))
 ring(13,8,shade(-7,-10,9,11,[[0,'#1a101486'],[.58,'#31202044'],[1,'#ffffff85']]))
 ring(9,0,'#342c2cc2');return a
}

let w,h,d,o,m,counts,nums,steps,filled,st,sel,mode=1,tool=0,solo=false,guide=true,historyBack=[],forward=[],key,snapshots={},X,Y,z,cx,cy,scale,L,T,fit,raf=0,hover=-1,focus=null,op=null,space=false,timer,finished
function clearNote(){
 clearTimeout(timer)
 $('notify').textContent=''
}
function note(text){
 const el=$('notify')
 el.textContent=text
 clearTimeout(timer)
 timer=setTimeout(()=>el.textContent='',2400)
}
let layers,marks,total,finalGrid,colorCount
function pack(){
 const n=w*h,bits=new Uint8Array(n*Math.ceil(N/8))
 for(let k=1;k<=N;k++)marks[k].forEach((v,i)=>{if(v)bits[i+((k-1)>>3)*n]|=1<<((k-1)%8)})
 return encode(bits)
}
function snapshot(){return {project:workID,size:key,stage:st,placed:pack(),workspace:workspace()}}
function valid(a,art=ART){
 if(!a||a.project!==identity(art)||!Number.isInteger(a.stage)||a.stage<1||a.stage>art.lessons.length||typeof a.placed!=='string')return false
 let b=art.boards.find(b=>sizeID(b)===a.size)
 if(!b)return false
 try{
 let n=b.w*b.h,arr=decode(a.placed),nl=b.layers.length
 if(arr.length!==n*Math.ceil(nl/8)||nl%8&&arr.subarray(arr.length-n).some(v=>v>=(1<<(nl%8))))return false
 return b.layers.every((enc,j)=>decode(enc).every((v,i)=>v<255||!(arr[i+(j>>3)*n]&(1<<(j%8)))))
 }catch{return false}
}
function convert(a){
 if(valid(a))return a
 let m=ART.legacy,b=ART.boards.find(b=>b.w===a?.size)
 if(!m||!b||N>8||![m.single,m.layered].includes(a.project))throw Error('存档与作品不匹配')
 let bits=decode(a.placed)
 if(a.project===m.single){
 if(bits.length!==b.w*b.h||bits.some(v=>v>1))throw Error()
 let own=decode(b.owner),out=new Uint8Array(bits.length)
 b.layers.forEach((enc,j)=>{let done=own.every((v,i)=>v!==j+1||bits[i]);decode(enc).forEach((v,i)=>{if(v!==255&&(done||bits[i]&&own[i]===j+1))out[i]|=1<<j})})
 bits=out
 }
 let v={project:workID,size:sizeID(b),placed:encode(bits),stage:a.stage}
 if(!valid(v))throw Error()
 return v
}
function selectLayer(s){st=s;d=layers[s];m=marks[s];o=d.map(c=>c===255?0:s)}
function topAt(i,k,placed){for(let j=k;j>0;j--)if(layers[j][i]!==255&&(!placed||marks[j][i]))return layers[j][i];return 255}
function load(index,custom){
 clearNote()
 spotlight=false
 clearTimeout(viewTimer);viewTimer=0
 let b=ART.boards[index];$('size').value=index;w=b.w;h=b.h;key=sizeID(b)
 layers=[null,...b.layers.map(decode)];marks=layers.map(q=>q&&new Uint8Array(q.length))
 finalGrid=new Uint8Array(w*h)
 for(let i=0;i<finalGrid.length;i++)finalGrid[i]=topAt(i,N,false)
 colorCount=new Set(finalGrid).size
 let a=custom||snapshots[key]
 if(a){
 let bits=decode(a.placed)
 for(let s=1;s<=N;s++)marks[s].forEach((_,i)=>marks[s][i]=bits[i+((s-1)>>3)*w*h]>>((s-1)%8)&1)
 }
 $('map').style.height=Math.min(90,58*h/w)+'px'
 $('map').style.width=Math.min(58,90*w/h)+'px'
 $('map').height=Math.round(192*h/w)
 bounds(false)
 $('colors').scrollTop=0
 selectLayer(a?a.stage:1);historyBack=[];forward=[];focus=null;hover=-1;sel=-1;mode=marks.some(q=>q&&q.some(Boolean))||a?.workspace?.painting===true?3:1;tool=0;solo=false;guide=true
 finished=null;nums=Array.from({length:N+1},()=>P.map(()=>0));steps=nums.map(()=>0)
 for(let s=1;s<=N;s++)layers[s].forEach(c=>{if(c!==255){nums[s][c]++;steps[s]++}})
 total=steps.reduce((a,b)=>a+b)
 $('layers').replaceChildren()
 for(let s=1;s<=N;s++){
 let btn=document.createElement('button');btn.className='layer';btn.innerHTML='<i>'+pad(s)+'</i><canvas></canvas><div><b></b><small></small></div><em></em>'
 btn.querySelector('b').textContent=lessons[s][0];let a=btn.querySelector('canvas');a.style.objectFit='contain';a.width=w;a.height=h;let g=a.getContext('2d');layers[s].forEach((c,i)=>{if(c!==255){g.fillStyle=css[c];g.fillRect(i%w,Math.floor(i/w),1,1)}})
 btn.onclick=()=>stage(s);$('layers').append(btn)
 }
 recalc();pick();guide=filled[st]!==steps[st]
 restoreWorkspace(a?.workspace)
 save();ui();revealInList($('layers'),$('layers').children[st-1])
}
function recalc(){counts=nums.map(q=>q.slice());filled=steps.map(()=>0);for(let s=1;s<=N;s++)marks[s].forEach((v,i)=>{if(v){counts[s][layers[s][i]]--;filled[s]++}})}
function order(){let first=P.findIndex(q=>q[0]===lessons[st][2]);return P.map((_,i)=>i).filter(i=>nums[st][i]).sort((a,b)=>(b===first)-(a===first)||nums[st][b]-nums[st][a])}
function pick(){let a=order();sel=a.find(c=>counts[st][c])??a[0]}
function revealInList(list,el){
 if(!el)return
 const box=list.getBoundingClientRect(),item=el.getBoundingClientRect()
 if(item.left<box.left)list.scrollLeft+=item.left-box.left-6
 else if(item.right>box.right)list.scrollLeft+=item.right-box.right+6
 if(item.top<box.top)list.scrollTop+=item.top-box.top-6
 else if(item.bottom>box.bottom)list.scrollTop+=item.bottom-box.bottom+6
}
function stage(s){
 if(op||s<1||s>N)return
 if(st===s&&mode>=2)return
 clearNote()
 setMode(mode===3?3:2)
 selectLayer(s);pick()
 if(tool===3||tool===4)tool=0
 guide=steps[st]!==filled[st]
 focus=null;hover=-1
 save();ui()
 revealInList($('layers'),$('layers').children[s-1])
}
function switchTo(i){
 if(op)return
 if(i===0&&online)loadOriginal(ART)
 if(i!==mode){
  commitView()
  clearNote()
  setMode(i)
  ui()
 }else draw()
}
function active(id,n){
 ;[...$(id).children].forEach((el,i)=>{
  el.classList.toggle('on',i===n)
  el.setAttribute('aria-pressed',i===n)
 })
}
let paletteLayer=null,paletteStyle=null,lastSelection=-1
function updatePalette(){
 const wrap=$('colors')
 const filtering=pendingOnly&&filled[st]<steps[st]
 wrap.classList.toggle('pending',filtering)
 $('pendingOnly').disabled=filled[st]===steps[st]
 $('pendingOnly').classList.toggle('on',filtering)
 $('pendingOnly').setAttribute('aria-pressed',filtering)
 // Reuse the buttons (including keyboard focus and scroll) across strokes.
 if(paletteLayer!==d||paletteStyle!==pixel){
  paletteLayer=d;paletteStyle=pixel;lastSelection=-1
  wrap.replaceChildren()
  wrap.scrollTop=wrap.scrollLeft=0
  for(const c of order()){
   const b=document.createElement('button'),a=make(72,72)
   b.className='sw'
   b.dataset.color=c
   b.title='#'+P[c][2].toUpperCase()+' · 本层共 '+fmt(nums[st][c])+' 颗'
   a.getContext('2d').drawImage(beads[c],0,0)
   const code=document.createElement('b'),name=document.createElement('span')
   code.textContent=P[c][0];name.textContent=P[c][1];name.className='colorName'
   b.append(a,code,name,document.createElement('small'))
   b.onclick=()=>chooseColor(c)
   wrap.append(b)
  }
 }
 for(const b of wrap.children){
  const c=+b.dataset.color,remaining=counts[st][c]
  b.classList.toggle('on',c===sel)
  b.setAttribute('aria-pressed',c===sel)
  b.disabled=!remaining
  b.setAttribute('aria-label',P[c][0]+' '+P[c][1]+' '+(remaining?fmt(remaining)+' 颗':'已完成'))
  b.lastChild.textContent=remaining?fmt(remaining)+' 颗':'✓ 已完成'
 }
 if(lastSelection!==sel){
  revealInList(wrap,wrap.querySelector('.on'))
  lastSelection=sel
 }
}
function chooseColor(c){
 if(op||!counts[st][c])return
 sel=c;tool=0;guide=true;focus=null
 if(mode!==3){locate();return}
 focus=nearbyRun()
 ui();rememberView()
 if(!focus&&z>1)note(P[c][0]+' 在画面外，点「定位下一处」')
}
function ui(){
 const done=filled.reduce((a,b)=>a+b,0),remaining=steps[st]-filled[st]
 document.body.classList.toggle('painting',mode===3)
 $('percent').textContent=(done>0&&done<total/1000?'<0.1':done===total?'100':(Math.floor(done*1000/total)/10))+'%'
 $('prog').value=done/total;$('total').textContent=fmt(done)+' / '+fmt(total)+' 颗'
 $('review').hidden=done===0
 $('saved').hidden=done>0
 active('layers',st-1);active('modes',mode);active('brushes',tool)
 if(!remaining||tool!==0||!guide)spotlight=false
 $('spot').hidden=mode!==3
 $('spot').disabled=!remaining
 $('spot').textContent=spotlight?'退出查找':'找本色'
 for(const [id,on] of [['solo',solo],['hide',!guide],['spot',spotlight]]){
  $(id).classList.toggle('on',on)
  $(id).setAttribute('aria-pressed',on)
 }
 $('hide').textContent=guide?'隐藏提示':'显示提示'
 for(let s=1;s<=N;s++){
  let e=$('layers').children[s-1]
  e.querySelector('small').textContent=fmt(filled[s])+' / '+fmt(steps[s])
  e.lastChild.textContent=filled[s]===steps[s]?'✓':''
  e.style.setProperty('--progress',100*filled[s]/steps[s]+'%')
 }
 $('undo').disabled=!historyBack.length;$('redo').disabled=!forward.length
 $('prev').disabled=st===1;$('next').disabled=st===N
 $('number').textContent='第 '+pad(st)+' / '+pad(N)+' 层'
 $('title').textContent=lessons[st][0]
 const color=P[sel][0]+' '+P[sel][1]
 updateLesson(remaining,done,color)
 $('kit').hidden=mode!==3
 $('bucket').hidden=mode===3
 $('hint').textContent=[color+' · 余 '+fmt(counts[st][sel]),'拖动自动匹配颜色','点一格填相连同色','仅擦除本层','拖动画布'][tool]
 $('start').textContent=!remaining?(done===total?'欣赏我的作品　✓':'前往未完成图层　→'):mode===3?'定位下一处　'+P[sel][0]+'　→':(filled[st]?'继续拼':'开始拼')+'　'+color+'　→'
 $('start').title=remaining?'定位到下一个待拼色块 (N)':''
 $('fillColor').disabled=!remaining;$('fillLayer').disabled=!remaining
 $('fillColor').textContent=remaining?'填满本色 '+P[sel][0]:'本色已完成'
 $('fillLayer').textContent=remaining?'填满本层':'本层已完成'
 $('counts').textContent=remaining?'还差 '+fmt(remaining)+' 颗':'本层完成 ✓'
 updatePalette()
 status();draw()
}
function updateLesson(remaining=steps[st]-filled[st],done=filled.reduce((a,b)=>a+b,0),color=P[sel][0]+' '+P[sel][1]){
 let lesson=lessons[st][1]
 if(mode===3&&focus&&tool<=2&&guide){
  let [f,j]=focus,x=f%w+1,y=Math.floor(f/w)+1
  if(tool===2)lesson='点第 '+y+' 行、第 '+x+' 列的绿框，填满相连的 '+color+'。'
  else lesson='第 '+y+' 行，第 '+x+(j===f?' 列。点绿框放一颗':' 至 '+(j%w+1)+' 列。沿绿框拖动，放 '+(j-f+1)+' 颗')+' '+color+'。'
 }
 if(mode===3&&spotlight)lesson='亮框标出剩余的 '+fmt(counts[st][sel])+' 颗 '+color+'。切换色卡可继续查找。'
 if(!remaining)lesson=done===total?'全部 '+fmt(total)+' 颗已拼好。可以在「存档与导出」保存你的作品。':'本层 '+fmt(steps[st])+' 颗已拼好。点「回看作品」欣赏画面，或继续下一层。'
 $('lesson').textContent=lesson
 $('lesson').title=lesson
}
// Find runs in row order. Nearby suggestions stay inside the visible board.
function runsIn(left,top,right,bottom,limit=w){
 const runs=[]
 for(let y=top;y<bottom;y++){
  for(let x=left;x<right;x++){
   const i=x+y*w
   if(d[i]!==sel||m[i])continue
   let j=i
   while(x+1<right&&j-i+1<limit&&d[j+1]===sel&&!m[j+1]){j++;x++}
   runs.push([i,j])
  }
 }
 return runs
}
function nearbyRun(anchor){
 if(!scale||!counts[st][sel])return null
 const inset=scale>=16?32:0
 const left=Math.max(0,Math.ceil((inset-L)/scale)),top=Math.max(0,Math.ceil((inset-T)/scale))
 const right=Math.min(w,Math.floor((X-L)/scale)),bottom=Math.min(h,Math.floor((Y-T)/scale))
 const x=anchor==null?cx:anchor%w,y=anchor==null?cy:Math.floor(anchor/w)
 return nearestRun(runsIn(left,top,right,bottom),x,y)
}
function nearestRun(runs,x,y){
 let best=null,distance=Infinity
 for(const [i,j] of runs){
  const gap=Math.hypot(Math.max(0,i%w-x,x-j%w),Math.floor(i/w)-y)
  if(gap<distance){distance=gap;best=[i,j]}
 }
 return best
}
function closestTarget(){
 return nearestRun(runsIn(0,0,w,h,Math.max(1,Math.floor((X-76)/scale))),cx,cy)
}
$('outside').onclick=()=>{
 if(op||!spotlight||mode!==3)return
 const target=closestTarget()
 if(!target)return
 focus=target
 cx=target[0]%w+(target[1]-target[0]+1)/2
 cy=Math.floor(target[0]/w)+.5
 clearNote();viewChanged()
}
function locate(){
 if(op)return
 if(filled[st]===steps[st]){
  if(filled.reduce((a,b)=>a+b,0)===total){
   openReview();return
  }
  stage(steps.findIndex((v,i)=>v>filled[i]));return
 }
 if(!counts[st][sel])pick()
 setMode(3);guide=true
 if(tool>=3)tool=0
 // Split long rows so both ends of the instruction fit on screen.
 const sc=fit*locateScale()
 const runs=runsIn(0,0,w,h,Math.max(1,Math.floor((X-76)/sc)))
 let k=focus?runs.findIndex(([i,j])=>focus[0]>=i&&focus[0]<=j):-1
 focus=runs[(k+1)%runs.length]
 const [a,b]=focus
 z=Math.max(1,sc/fit)
 cx=a%w+(b-a+1)/2;cy=Math.floor(a/w)+.5
 hover=-1
 ui();rememberView()
}
function status(pointerOnly=false){
 const isHover=hover>=0&&mode>=2&&o[hover]===st&&(mode===2||m[hover]||guide)
 const target=mode===3&&tool<=2&&guide&&focus?focus:null
 const index=isHover?hover:target?.[0]
 let text=['作品参考','成品示范 · '+colorCount+' 色',solo?'仅本层 · 放大看色号':'本层蓝图 · 下层淡显',
  steps[st]===filled[st]?'本层已完成 · '+fmt(steps[st])+' 颗':guide?(z*fit<10&&tool!==2?smallBoardHint():pixel?'实色为已拼 · 色号为提示':'方格为提示 · 圆豆已拼'):'已拼至本层 · 提示关闭'][mode]
 if(index!=null){
  const end=!isHover&&target[1]!==index?'–'+(target[1]%w+1):''
  text=(1+Math.floor(index/w))+' 行 · '+(index%w+1)+end+' 列　'+P[d[index]][0]+' '+P[d[index]][1]
 }
 if($('info').textContent!==text)$('info').textContent=text
 if(pointerOnly)return
 $('fit').textContent=z>1?Math.round(z*100)+'% · 全图':detailView?'返回细节':'全图'
 $('fit').disabled=z===1&&!detailView
 $('minus').disabled=z<=1
 $('plus').disabled=z*fit>=53.99
}
function smallBoardHint(){
 if(tool===4)return '拖动画布 · 双指或滚轮缩放'
 if(window.matchMedia?.('(pointer: coarse)').matches)return '轻点格子放大 · 双指缩放'
 return tool===3?'拖动擦除 · 滚轮缩放':'拖动连拼 · 滚轮缩放'
}
