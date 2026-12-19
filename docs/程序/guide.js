// Three touching rows demonstrate the difference between N and D. The
// example has its own queue and never enters the artwork's drawing history.
const resetPractice=(()=>{
 const board=$('practiceBoard'),next=$('practiceNext'),place=$('practicePlace')
 const rows=[[0,3],[2,4],[5,2]]
 const fish=makeColorPractice()
 let started=false
 let pending=[],skipped=0
 function paint(message){
  const [current,following]=pending
  const left=pending.reduce((n,i)=>n+rows[i][1],0)
  const g=board.getContext('2d'),s=60
  g.clearRect(0,0,board.width,board.height)
  const amber=P.findIndex(c=>c[0]==='C6')
  const color=amber<0?sel:amber
  rows.forEach(([start,n],i)=>{
   const x=26+start*s,y=16+i*62
   for(let k=0;k<n;k++){
    const u=x+k*s
    if(pending.includes(i)){
     g.fillStyle=css[color];g.globalAlpha=.55
     g.fillRect(u+3,y+3,s-6,s-6);g.globalAlpha=1
     g.strokeStyle='#38696088';g.lineWidth=2;g.strokeRect(u+3,y+3,s-6,s-6)
    }else g.drawImage(beads[color],u+1,y+1,s-2,s-2)
   }
   if(i===current){
    g.strokeStyle='#05665a';g.lineWidth=5;g.strokeRect(x-3,y-3,n*s+6,s+6)
   }else if(i===following){
    previewLine(g,x+4,y+s/2,n*s-8,6,10)
   }
  })
  next.disabled=pending.length<2
  place.disabled=!left
  $('practiceAmount').textContent=left?'拼 '+rows[current][1]+' 颗':'已拼完'
  $('practiceCount').textContent='已拼 '+(9-left)+' / 9 颗'
  $('practiceHint').textContent=left?message:'三段都拼好了。关掉指南，回到自己的画面试试。'
  board.setAttribute('aria-label',left?'绿框在第 '+(current+1)+' 行，共 '+rows[current][1]+' 颗。'+
   (following!=null?'下一处在第 '+(following+1)+' 行。':'只剩这一段。'):'已拼好 9 颗')
 }
 function reset(){
  pending=[0,1,2];skipped=0
  paint('绿框是当前段，蓝线预告下一处。')
 }
 next.onclick=()=>{
  if(pending.length<2)return
  pending.push(pending.shift());skipped++
  paint('只移动绿框，前一段留着稍后拼。')
 }
 place.onclick=()=>{
  if(!pending.length)return
  const row=pending.shift();skipped=0
  paint(pending.length?'已拼 '+rows[row][1]+' 颗。绿框移到第 '+(pending[0]+1)+' 行。':'')
 }
 function show(colors){
  fish.cancel()
  $('practiceRows').hidden=colors
  $('practiceColors').hidden=!colors
  $('tryRows').setAttribute('aria-pressed',!colors)
  $('tryColors').setAttribute('aria-pressed',colors)
  if(colors&&!started){fish.reset();started=true}
 }
 $('tryRows').onclick=()=>show(false)
 $('tryColors').onclick=()=>show(true)
 $('practiceReset').onclick=()=>$('practiceColors').hidden?reset():fish.reset()
 $('modal').addEventListener('close',fish.cancel)
 window.addEventListener('blur',fish.cancel)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)fish.cancel()})
 $('modal').onkeydown=e=>{
  if(!$('modal').open||$('how').hidden||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
  if(!$('practiceColors').hidden){
   if(fish.key(e))$('practice').scrollIntoView?.({block:'nearest'})
   return
  }
  const k=e.key.toLowerCase()
  if(k!=='n'&&k!=='d')return
  e.preventDefault()
  if(e.repeat)return
  if(k==='n'&&e.shiftKey){
   if(!skipped)return
   pending.unshift(pending.pop());skipped--
   paint('回到上一处，已拼的豆子保留。')
  }else (k==='n'?next:place).click()
  $('practice').scrollIntoView?.({block:'nearest'})
 }
 return ()=>{started=false;show(false);reset()}
})()

// A fixed two-colour exercise also works with a single-colour imported
// picture. The renderer and distance tie-breaks match the real board.
function makeColorPractice(){
 const board=$('fishBoard'),pick=$('fishPick'),find=$('fishFind'),place=$('fishPlace')
 const palette=[['C6','杏黄','ffb772'],['E4','松绿','3d777c'],['E1','深海','172f3e']]
 const colors=palette.map(c=>'#'+c[2]),tones=colorBytes(palette)
 const shape=['....11....','..00000..1','.020000111','..00000..1','....11....']
 const cells=[...shape.join('')].map(c=>c==='.'?-1:+c)
 const gaps=[13,35,28,44],s=72,pad=24
 const x=i=>pad+i%10*s,y=i=>pad+Math.floor(i/10)*s
 let sprites,missing,at,selected,target,spot,press,skipped
 const matches=c=>missing.filter(i=>cells[i]===c)
 function nearest(from){
  skipped=0
  return nearestRun(matches(selected).map(i=>[i,i]),[from,from],10)[0]
 }
 function paint(message){
  const g=board.getContext('2d')
  g.clearRect(0,0,board.width,board.height)
  for(const [i,c] of cells.entries()){
   if(c<0)continue
   const u=x(i),v=y(i),gap=missing.includes(i),lit=spot&&gap&&c===selected
   g.globalAlpha=spot&&!lit ? .28 : 1
   if(!gap)g.drawImage(sprites[c],u+1,v+1,s-2,s-2)
   else{
    g.fillStyle=colors[c];g.fillRect(u+5,v+5,s-10,s-10)
    g.strokeStyle=lit?'#fff':'#233c3655';g.lineWidth=lit?7:2;g.strokeRect(u+5,v+5,s-10,s-10)
    g.fillStyle=c?'#fff':'#312a21';g.font='bold 32px Arial,sans-serif';g.textAlign='center';g.textBaseline='middle'
    g.fillText(palette[c][0],u+s/2,v+s/2)
   }
  }
  g.globalAlpha=1
  if(target!=null){
   g.strokeStyle=spot?'#402906':'white';g.lineWidth=13;g.strokeRect(x(target),y(target),s,s)
   g.strokeStyle=spot?'#ffcf43':'#05665a';g.lineWidth=7;g.strokeRect(x(target),y(target),s,s)
  }
  if(missing.length)pointerBrackets(g,x(at)+s/2,y(at)+s/2,26)
  pick.disabled=!missing.length
  find.disabled=place.disabled=target==null
  find.setAttribute('aria-pressed',spot)
  find.title=spot?'退出查找 (Q)':'找本色 (Q)'
  pick.classList.toggle('primary',!pick.disabled&&target==null)
  find.classList.toggle('primary',target!=null&&!spot)
  place.classList.toggle('primary',spot)
  const code=palette[selected]?.[0],cell=palette[cells[at]]
  const count=(code?code+' 余 '+matches(selected).length+' 颗 · ':'')+'已补 '+(gaps.length-missing.length)+' / '+gaps.length+' 颗'
  $('fishCount').textContent=count
  place.setAttribute('aria-label',target==null?'拼 1 颗':'拼 1 颗 · 第 '+(1+Math.floor(target/10))+' 行 '+(target%10+1)+' 列的 '+code)
  board.setAttribute('aria-label','小鱼，'+count+'。第 '+(1+Math.floor(at/10))+' 行 '+(at%10+1)+' 列，'+
   (cell?cell[0]+cell[1]+(missing.includes(at)?'待拼':'已拼'):'空格'))
  if(message)$('fishHint').textContent=message
 }
 function reset(){
  cancel()
  sprites??=colors.map((_,i)=>{
   const canvas=make(s,s)
   drawBead(canvas.getContext('2d'),i,0,0,s,colors,tones)
   return canvas
  })
  missing=gaps.slice();at=24;selected=target=null;spot=false;skipped=0
  paint('指向小鱼，按 I、右键或长按取色。')
 }
 function sample(){
  const c=cells[at]
  if(c<0)return paint('这里是空格，移到小鱼身上试试。')
  if(!matches(c).length)return paint(palette[c][0]+' 已拼齐。试试方格里的颜色。')
  selected=c;target=nearest(at)
  paint('已选 '+palette[c][0]+' '+palette[c][1]+'。'+(spot?'点黄框或按 D 补豆。':'按 Q 或点「找本色」查漏。'))
 }
 function fill(i){
  if(!missing.length)return
  if(selected==null)return paint('按 I、右键或长按取色，再点同色方格。')
  if(!missing.includes(i))return paint('这里已经拼好。按 D 补框里的缺口。')
  if(cells[i]!==selected)return paint('这格需要 '+palette[cells[i]][0]+'。按 I 取色，或按 D 补框里的缺口。')
  missing.splice(missing.indexOf(i),1)
  if(!missing.length){
   selected=target=null;spot=false
   return paint('小鱼拼好了！在自己的拼板上也能按 I 取色、按 Q 查漏。')
  }
  const change=!matches(selected).length
  if(change)selected=cells[missing[0]]
  target=nearest(i)
  paint((change?'已换到 '+palette[selected][0]+'。':'')+(spot?'点黄框或按 D 继续补豆。':'按 Q 找余豆，按 D 补绿框。'))
 }
 pick.onclick=sample
 find.onclick=()=>{
  spot=!spot
  paint(spot?'同色缺口已亮起。点黄框或按 D 补一颗。':'已恢复全图，绿框是当前要补的位置。')
 }
 place.onclick=()=>fill(target)
 function key(e){
  const k=e.key.toLowerCase(),button=k==='i'?pick:k==='q'?find:k==='d'?place:null
  if(k==='n'){
   e.preventDefault()
   if(e.repeat||press||target==null||e.shiftKey&&!skipped)return true
   // Each colour has two isolated gaps, so the other one is both the
   // next stop and the previous stop after a skip.
   const other=matches(selected).find(i=>i!==target)
   if(other==null)paint('本色只剩这一颗，按 D 补好。')
   else{
    target=other
    skipped=e.shiftKey?skipped-1:Math.min(300,skipped+1)
    paint(e.shiftKey?'已返回上一处，颗数不变。':'换到另一处缺口。按 Shift + N 返回。')
   }
   return true
  }
  if(button){
   e.preventDefault()
   if(!e.repeat&&!press)button.click()
   return true
  }
  if(e.target!==board)return false
  const step=({arrowup:-10,arrowdown:10,arrowleft:-1,arrowright:1})[k]
  if(!step&&k!=='enter')return false
  e.preventDefault()
  if(press||!missing.length)return true
  if(k==='enter'){if(!e.repeat)fill(at);return true}
  const to=at+step
  if(to>=0&&to<cells.length&&(Math.abs(step)===10||Math.floor(at/10)===Math.floor(to/10))){at=to;paint()}
  return true
 }
 function index(e){
  const rect=board.getBoundingClientRect()
  const u=Math.floor((e.offsetX*board.width/rect.width-pad)/s)
  const v=Math.floor((e.offsetY*board.height/rect.height-pad)/s)
  return u>=0&&u<10&&v>=0&&v<5?v*10+u:-1
 }
 function cancel(){
  if(press)clearTimeout(press.timer)
  press=null
 }
 function interrupt(){
  if(press?.pick)$('fishHint').textContent='已取消取色。按 I、右键或长按再试一次。'
  cancel()
 }
 board.onfocus=()=>{
  if(missing?.length&&board.matches?.(':focus-visible'))paint('方向键移动，按 I 取色。回车补一颗，N 换一处。')
 }
 board.oncontextmenu=e=>e.preventDefault()
 board.onpointerdown=e=>{
  if(press)return interrupt()
  const i=index(e)
  if(!missing?.length||!(cells[i]>=0)||![0,2].includes(e.button))return
  board.setPointerCapture(e.pointerId)
  at=i;paint()
  press={id:e.pointerId,x:e.offsetX,y:e.offsetY,pick:e.button===2}
  if(e.pointerType==='touch'){
   const held=press
   held.timer=setTimeout(()=>{
    if(press!==held)return
    if(document.hidden||!$('modal').open||$('practiceColors').hidden)return cancel()
    held.pick=true
    paint('滑到想选的颜色，松开取色。移出小鱼取消。')
   },400)
  }
 }
 board.onpointermove=e=>{
  if(!missing?.length||press&&press.id!==e.pointerId)return
  if(press&&!press.pick&&Math.hypot(press.x-e.offsetX,press.y-e.offsetY)>4)return cancel()
  const i=index(e)
  if(cells[i]>=0&&i!==at){at=i;paint()}
 }
 board.onpointerup=e=>{
  if(!press||press.id!==e.pointerId)return
  const take=press.pick,i=index(e),moved=Math.hypot(press.x-e.offsetX,press.y-e.offsetY)>4
  cancel()
  if(!take&&moved||!(cells[i]>=0))return paint('已取消。移到小鱼身上再试试。')
  at=i
  if(take)sample()
  else fill(i)
 }
 board.onpointercancel=board.onlostpointercapture=interrupt
 return {reset,cancel:interrupt,key}
}
