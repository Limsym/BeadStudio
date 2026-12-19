// Three touching rows demonstrate the difference between N and D. The
// example has its own queue and never enters the artwork's drawing history.
const resetPractice=(()=>{
 const board=$('practiceBoard'),next=$('practiceNext'),place=$('practicePlace')
 const rows=[[0,3],[2,4],[5,2]]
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
    const v=i<current?y-5:y+s+5
    g.fillStyle=previewBlue;g.fillRect(x+4,v-3,n*s-8,6)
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
 $('practiceReset').onclick=reset
 $('modal').onkeydown=e=>{
  if(!$('modal').open||$('how').hidden||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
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
 return reset
})()
