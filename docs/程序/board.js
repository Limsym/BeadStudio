const $=id=>document.getElementById(id), cvs=$('canvas'),ctx=cvs.getContext('2d'),ref=new Image(),pad=n=>('0'+n).slice(-2),fmt=n=>n.toLocaleString('en-US'), decode=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0)),encode=a=>{let t='';for(let i=0;i<a.length;i+=16384)t+=String.fromCharCode(...a.subarray(i,i+16384));return btoa(t)}, make=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const online=/^https?:$/.test(location.protocol)
let pixel=false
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
let ART,P,lessons,css,ink,base,beads,N,workID
const sizeID=b=>b.w+'x'+b.h, identity=a=>a.id+'@'+a.revision
function selectWork(a){
 ART=a;workID=identity(a);P=a.palette;lessons=[[],...a.lessons];N=a.lessons.length
 base=[a.series,a.title].filter(Boolean).join(' · ')
 document.title=base+' / 拼豆工坊';$('currentWork').textContent=base
 $('size').replaceChildren(...a.boards.map((b,j)=>new Option(b.w+' × '+b.h+'　'+(b.name||''),j)))
 ref.src=a.reference
 css=P.map(q=>'#'+q[2]),ink=P.map(q=>{let [r,g,b]=q[2].match(/../g).map(v=>parseInt(v,16));return .27*r+.62*g+.11*b>148?'#25212a':'#fffdf1'})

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

let w,h,d,o,m,counts,nums,steps,filled,st,sel,mode=1,tool=0,solo=false,guide=true,historyBack=[],forward=[],key,avail=true,snapshots={},X,Y,z,cx,cy,scale,L,T,fit,raf=0,hover=-1,focus=null,op=null,space=false,timer,oldMode=1,finished
function note(t){$('notify').textContent=t;$('notify').style.opacity=1;clearTimeout(timer);timer=setTimeout(()=>$('notify').style.opacity=0,2300)}
let layers,marks,total,finalGrid
function pack(){
 const n=w*h,bits=new Uint8Array(n*Math.ceil(N/8))
 for(let k=1;k<=N;k++)marks[k].forEach((v,i)=>{if(v)bits[i+((k-1)>>3)*n]|=1<<((k-1)%8)})
 return encode(bits)
}
function snapshot(){return {project:workID,size:key,stage:st,placed:pack()}}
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
 let b=ART.boards[index];$('size').value=index;w=b.w;h=b.h;key=sizeID(b)
 layers=[null,...b.layers.map(decode)];marks=layers.map(q=>q&&new Uint8Array(q.length))
 finalGrid=new Uint8Array(w*h)
 for(let i=0;i<finalGrid.length;i++)finalGrid[i]=topAt(i,N,false)
 let a=custom||snapshots[key]
 if(a){
 let bits=decode(a.placed)
 for(let s=1;s<=N;s++)marks[s].forEach((_,i)=>marks[s][i]=bits[i+((s-1)>>3)*w*h]>>((s-1)%8)&1)
 }
 $('map').style.height=(58*h/w)+'px'
 $('colors').scrollTop=0
 selectLayer(a?a.stage:1);historyBack=[];forward=[];focus=null;hover=-1;sel=-1;mode=marks.some(q=>q&&q.some(Boolean))?3:1;tool=0;solo=false;guide=!m.some(Boolean)
 finished=null;nums=Array.from({length:N+1},()=>P.map(()=>0));steps=nums.map(()=>0)
 for(let s=1;s<=N;s++)layers[s].forEach(c=>{if(c!==255){nums[s][c]++;steps[s]++}})
 total=steps.reduce((a,b)=>a+b)
 $('layers').replaceChildren()
 for(let s=1;s<=N;s++){
 let btn=document.createElement('button');btn.className='layer';btn.innerHTML='<i>'+pad(s)+'</i><canvas></canvas><div><b></b><small></small></div><em></em>'
 btn.querySelector('b').textContent=lessons[s][0];let a=btn.querySelector('canvas');a.style.objectFit='contain';a.width=w;a.height=h;let g=a.getContext('2d');layers[s].forEach((c,i)=>{if(c!==255){g.fillStyle=css[c];g.fillRect(i%w,Math.floor(i/w),1,1)}})
 btn.onclick=()=>stage(s);$('layers').append(btn)
 }
 recalc();pick();home();save();ui()
}
function recalc(){counts=nums.map(q=>q.slice());filled=steps.map(()=>0);for(let s=1;s<=N;s++)marks[s].forEach((v,i)=>{if(v){counts[s][layers[s][i]]--;filled[s]++}})}
function order(){let first=P.findIndex(q=>q[0]===lessons[st][2]);return P.map((_,i)=>i).filter(i=>nums[st][i]).sort((a,b)=>(b===first)-(a===first)||nums[st][b]-nums[st][a])}
function pick(){let a=order();sel=a.find(c=>counts[st][c])??a[0]}
function stage(s){$('colors').scrollTop=0;selectLayer(s);pick();save();if(mode<2)mode=2;guide=steps[st]!==filled[st];home();ui();$('layers').children[s-1].scrollIntoView({block:'nearest',inline:'nearest'})}
function switchTo(i){
 if(i===0&&online)loadOriginal(ART)
 if(i!==mode){mode=i;hover=-1;focus=null;if(i<2)home();ui()}
 else draw()
}
function active(id,n){[...$(id).children].forEach((el,i)=>{el.classList.toggle('on',i===n);el.setAttribute('aria-pressed',i===n)})}
function ui(){
 let done=filled.reduce((a,b)=>a+b,0),remaining=steps[st]-filled[st]
 $('percent').textContent=(done>0&&done<total/1000?'<0.1':done===total?'100':(Math.floor(done*1000/total)/10))+'%';$('prog').value=done/total;$('total').textContent=fmt(done)+' / '+fmt(total)+' 颗'
 active('layers',st-1);active('modes',mode);active('brushes',tool);$('solo').classList.toggle('on',solo);$('hide').classList.toggle('on',!guide);$('hide').textContent=guide?'隐藏提示':'显示提示'
 for(let s=1;s<=N;s++){let e=$('layers').children[s-1];e.querySelector('small').textContent=fmt(filled[s])+' / '+fmt(steps[s]);e.lastChild.textContent=filled[s]===steps[s]?'✓':''}
 $('undo').disabled=!historyBack.length;$('redo').disabled=!forward.length;$('prev').disabled=st===1;$('next').disabled=st===N
 $('number').textContent='STEP  '+pad(st)+'  /  '+pad(N);$('title').textContent=lessons[st][0];$('lesson').textContent=lessons[st][1]
 if(mode===3&&focus&&tool===0&&guide){
 let [f,j]=focus,x=f%w+1,y=Math.floor(f/w)+1
 $('lesson').textContent='第 '+y+' 行，第 '+x+(j===f?' 列。点一下绿框，放一颗':' 至 '+(j%w+1)+' 列。沿绿框从左往右拖，放 '+(j-f+1)+' 颗')+' '+P[sel][0]+' '+P[sel][1]+'。'+(st===1&&!filled[st]?'完成后点「定位下一处」。':'')
 }
 $('kit').hidden=mode!==3
 $('hint').textContent=['只拼 '+P[sel][0]+' '+P[sel][1],'自动匹配本层颜色','点一格填相连同色','仅擦除本层','拖动画布'][tool]
 $('start').textContent=!remaining?(done===total?'欣赏我的作品　✓':'前往未完成图层　→'):mode===3?'定位下一处　'+P[sel][0]+'　→':(filled[st]?'继续拼':'开始拼')+'　'+P[sel][0]+' '+P[sel][1]+'　→'
 $('fillColor').disabled=!remaining;$('fillLayer').disabled=!remaining
 $('fillColor').textContent=remaining?'填满本色 '+P[sel][0]:'本色已完成'
 $('fillLayer').textContent=remaining?'填满本层':'本层已完成'
 if(!remaining)$('lesson').textContent=st===N?'本层已经完成。可在「存档与导出」保存所有图层的合成图。':'本层已经完成。点「下一层」继续叠加，也可以单独查看这一层。'
 $('counts').textContent='还差 '+fmt(remaining)+' 颗'
 let wrap=$('colors'),pos=wrap.scrollTop;wrap.replaceChildren()
 for(let c of order()){
 let b=document.createElement('button');b.className='sw'+(c===sel?' on':'');b.title='#'+P[c][2].toUpperCase()+' · 本层共 '+nums[st][c]+' 颗'
 let a=make(72,72);a.getContext('2d').drawImage(beads[c],0,0)
 b.append(a);let code=document.createElement('b'),amount=document.createElement('span');code.textContent=P[c][0];amount.textContent=counts[st][c]?fmt(counts[st][c])+' 颗':'✓';b.append(code,P[c][1],amount)
 b.onclick=()=>{if(!counts[st][c]){note('这个颜色已拼完');return}sel=c;tool=0;locate(true)}
 wrap.append(b)
 }wrap.scrollTop=pos
 status();draw()
}
function target(skip){
 let runs=[]
 for(let i=0;i<d.length;i++)if(o[i]===st&&d[i]===sel&&!m[i]){
 let j=i;while((j+1)%w&&o[j+1]===st&&d[j+1]===sel&&!m[j+1])j++
 runs.push([i,j]);i=j
 }
 if(!runs.length)return null
 let k=skip&&focus?runs.findIndex(r=>r[0]===focus[0]):-1
 return runs[k<0?0:(k+1)%runs.length]
}
function locate(reset=false){
 if(filled[st]===steps[st]){
 if(filled.reduce((a,b)=>a+b,0)===total){selectLayer(N);pick();save();mode=3;solo=false;guide=false;home();ui();return}
 stage(steps.findIndex((v,i)=>v>filled[i]));return
 }
 if(!counts[st][sel])pick()
 focus=target(!reset);mode=3;guide=true;if(tool>=3)tool=0
 let [a,b]=focus,sc=Math.min(32,Math.max(21,(X-84)/(b-a+3)))
 z=sc/fit;cx=a%w+Math.min((b-a+1)/2,(X-84)/sc/2);cy=Math.floor(a/w)+.5;hover=-1;ui();if(X<800&&innerWidth<=815)$('top').scrollIntoView({block:'start'})
}
function status(){
 $('info').textContent=hover>=0&&mode>=2&&o[hover]===st&&((mode===2&&o[hover]<=st)||(mode===3&&(m[hover]||guide&&o[hover]===st)))?'第 '+(1+Math.floor(hover/w))+' 行 · '+(hover%w+1)+' 列　'+P[d[hover]][0]+' '+P[d[hover]][1]:focus?'第 '+(1+Math.floor(focus[0]/w))+' 行 · '+(focus[0]%w+1)+(focus[0]===focus[1]?'':'–'+(focus[1]%w+1))+' 列　'+P[sel][0]:[ '作品参考','成品示范 · '+new Set(finalGrid).size+' 色',solo?'仅本层 · 放大看色号':'本层蓝图 · 下层淡显',guide?(pixel?'实色为已拼 · 色号为提示':'方格为提示 · 圆豆已拼'):'已拼至本层 · 提示关闭'][mode]
 $('fit').textContent=z===1?'全图':Math.round(z*100)+'%'
}
