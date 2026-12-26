import {trails,LANES} from './puzzle.js?v=6'

const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')||{matches:false}
const ink='#30202a'
function ant(g,x,y,scale,flip,step,cargo){
 g.save()
 g.translate(Math.round(x),Math.round(y))
 g.scale(flip?-scale:scale,scale)
 const pixel=(x,y,w,h,c=ink)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
 function oval(x,y,a,b,c){
  for(let i=-b;i<=b;i++){
   const d=Math.round(a*Math.sqrt(1-i*i/(b+.1)**2))
   pixel(x-d,y+i,2*d+1,1,c)
  }
 }
 for(let i=0;i<3;i++){
  const dx=-7+i*5,off=i===1?-step:step
  pixel(dx,3,2,3)
  pixel(dx+off,5,2,2)
  pixel(dx+off,7,3,1)
 }
 if(step>0)g.translate(0,-1)
 oval(-9,0,5,4,ink)
 oval(-9,-1,4,2,'#554152')
 pixel(-11,-3,3,1,'#99818a')
 oval(-2,1,4,3,ink)
 pixel(-3,-1,2,1,'#8f6b6a')
 pixel(8,-9,1,6)
 pixel(9,-10,2,2)
 pixel(3,-8,1,5)
 pixel(1,-10,2,3)
 oval(6,-1,6,6,ink)
 oval(6,-2,5,4,'#58404a')
 pixel(3,-6,4,1,'#8e7272')
 pixel(2,-5,2,1,'#8e7272')
 pixel(7,-4,4,5,'#fffcde')
 pixel(9,-3,2,3,'#1d1423')
 pixel(4,0,2,1,'#f79a6f')
 pixel(8,2,3,1,'#221424')
 if(cargo){
  pixel(-13,-14,11,11)
  pixel(-12,-13,9,9,cargo)
  pixel(-12,-13,9,2,'#ffffff65')
  pixel(-12,-6,9,2,'#421e342f')
  pixel(-11,-12,2,2,'#fffab2')
 }
 g.restore()
}

export function logo(canvas){
 const g=canvas.getContext('2d')
 ant(g,16,19,1,false,1,'#ffa527')
 g.fillStyle='#255537';g.fillRect(7,0,3,6);g.fillRect(10,0,5,4)
 g.fillStyle='#85d53c';g.fillRect(10,1,4,2)
 g.fillStyle='#fffbdb'
 const copy=document.createElement('canvas')
 copy.width=32;copy.height=28
 copy.getContext('2d').drawImage(canvas,0,0)
 g.clearRect(0,0,32,28)
 for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)g.drawImage(copy,x,y)
 g.globalCompositeOperation='source-in'
 g.fillRect(0,0,32,28)
 g.globalCompositeOperation='source-over'
 g.drawImage(copy,0,0)
}

export function thumbnail(canvas,level){
 canvas.width=level.w
 canvas.height=level.h
 const g=canvas.getContext('2d')
 level.cells.forEach((c,i)=>{
  g.fillStyle=level.colors[c]
  g.fillRect(i%level.w,Math.floor(i/level.w),1,1)
 })
}

const size=960,pad=65,span=760,homeY=883
const speed=2
export const pace=.154*speed
const lift=320/speed,drop=230/speed,spacing=350/speed,stepMs=145/speed
const homeX=port=>100+span*(port+.5)/LANES
function rounded(g,x,y,w,h,r,color){
 g.fillStyle=color
 g.beginPath()
 g.roundRect(x,y,w,h,r)
 g.fill()
}
function bead(g,x,y,s,color,carried=false){
 const gap=s*.044
 rounded(g,x+gap,y+gap,s-gap*2,s-gap*2,s*.13,color)
 if(carried){
  // Highlight stays inside the pixel.
  g.save()
  g.clip()
  g.strokeStyle='#fff7d3'
  g.lineWidth=s*.1
  g.stroke()
  g.restore()
 }
 rounded(g,x+gap,y+gap,s-gap*2,s*.14,s*.05,'#ffffff28')
 rounded(g,x+gap,y+s*.80,s-gap*2,s*.16,s*.055,'#2010212e')
}

// Delay crossings until previous workers have lifted their beads.
export function schedule(level,grid,targets,port,now,clearAt,workers=32){
 const {w,h}=level,unit=span/Math.max(w,h)
 const point=(v,n,mid)=>mid+(v+.5-n/2)*unit+(v<0?-1:v>=n?1:0)*(30-unit/2)
 const paths=trails(level,{grid},targets,port)
 const slots=[],returns=[]
 const tasks=paths.map((path,k)=>{
  let departure=now
  const points=[[homeX(port),homeY,0]]
  let travel=0,free=Infinity
  for(const [x,y] of path){
   const px=point(x,w,size/2),py=point(y,h,pad+span/2)
   const [ox,oy]=points.at(-1)
   travel+=Math.hypot(px-ox,py-oy)/pace
   points.push([px,py,travel])
   if(x>=0&&x<w&&y>=0&&y<h){
    const earliest=clearAt[y*w+x]-travel+unit/pace/2
    if(earliest>now)free=Math.min(free,points.at(-2)[2])
    departure=Math.max(departure,earliest)
   }
  }
  const target=targets[k],roundTrip=travel*2+lift
  // Keep departures and returns spaced independently.
  if(returns.length>=workers)departure=Math.max(departure,returns.shift())
  const busy=slots.flatMap(s=>[s.start,s.end-roundTrip]).sort((a,b)=>a-b)
  for(const t of busy)if(Math.abs(departure-t)<spacing)departure=t+spacing
  const pickup=departure+travel,arrival=departure+roundTrip
  returns.push(arrival+drop)
  returns.sort((a,b)=>a-b)
  slots.push({start:departure,end:arrival})
  clearAt[target]=pickup+lift
  return {points,travel,target,pickup,arrival,free}
 })
 // The leader can approach the first blocked cell immediately.
 const leader=tasks.reduce((a,b)=>a.pickup-a.travel<=b.pickup-b.travel?a:b)
 leader.lead=now
 return tasks
}

function sprite(step){
 const c=document.createElement('canvas')
 c.width=66;c.height=50
 const ctx=c.getContext('2d')
 ant(ctx,33,27,2,false,step)
 const copy=document.createElement('canvas')
 copy.width=c.width;copy.height=c.height
 const g=copy.getContext('2d')
 for(const [x,y] of [[-2,0],[2,0],[0,-2],[0,2]])g.drawImage(c,x,y)
 g.globalCompositeOperation='source-in'
 g.fillStyle='#fff7d3'
 g.fillRect(0,0,c.width,c.height)
 g.globalCompositeOperation='source-over'
 g.drawImage(c,0,0)
 return copy
}

export function display(canvas,progress,changed,prefs={speed:1,size:1,teams:LANES,workers:32}){
 const g=canvas.getContext('2d')
 const floor=document.createElement('canvas')
 const bg=floor.getContext('2d')
 canvas.width=canvas.height=floor.width=floor.height=size
 const sprites=[sprite(-1),sprite(1)]
 function drawAnt(step){
  // The visible sprite spans 58 px including its light outline.
  const scale=unit*prefs.size/58
  g.drawImage(sprites[step],-33*scale,-27*scale,66*scale,50*scale)
 }
 let teams=[]
 const queue=[]
 let level,unit,x0,y0,routed,clearAt,delivered,now=0
 // Speed changes preserve game time.
 let anchor=0,elapsed=0,paused=false
 const time=(t=performance.now())=>elapsed+Math.max(0,t-anchor)*prefs.speed
 function pause(){
  elapsed=time()
  paused=true
 }
 function resume(){
  anchor=performance.now()
  paused=false
  launch(elapsed)
  if(level){draw(elapsed);label()}
 }
 const center=i=>[x0+(i%level.w+.5)*unit,y0+(Math.floor(i/level.w)+.5)*unit]
 function tile(i,c){
  const [x,y]=center(i)
  if(c!==255)bead(bg,x-unit/2,y-unit/2,unit,level.colors[c])
  else{
   bg.fillStyle='#ead2a2'
   bg.fillRect(x-unit/2,y-unit/2,unit,unit)
   rounded(bg,x-unit*.1,y-unit*.1,unit*.2,unit*.2,4,'#ceb385')
  }
 }
 function paint(state){
  bg.clearRect(0,0,size,size)
  const w=level.w*unit,h=level.h*unit
  rounded(bg,x0-8,y0-8,w+16,h+16,14,'#755031')
  rounded(bg,x0-3,y0-3,w+6,h+6,10,'#ead2a2')
  bg.strokeStyle='#cd9c58'
  bg.lineWidth=4
  bg.lineCap='round'
  bg.setLineDash([7,15])
  bg.beginPath()
  bg.roundRect(x0-30,y0-30,w+60,h+60,25)
  bg.stroke()
  state.grid.forEach((c,i)=>tile(i,c))
 }
 function set(chart,state){
  level=chart
  teams=state.waiting.map(box=>crew(box,box.count))
  queue.length=0
  unit=span/Math.max(chart.w,chart.h)
  x0=(size-chart.w*unit)/2;y0=pad+(span-chart.h*unit)/2
  routed=state.grid.slice()
  clearAt=new Float64Array(routed.length)
  delivered=state.moved
  paint(state)
  label()
  draw(time())
 }
 function crew(box,missing){
  return {order:box.order,port:box.port,color:level.colors[box.color],name:level.names?.[box.color],left:box.count,missing}
 }
 function status(team){
  return (team.tasks?'搬':team.left===team.missing?'缺':'待')+team.left
 }
 function label(){
  const notes=teams.map(v=>'，第'+(v.port+1)+'队'+v.name+status(v)+'颗').join('')
  canvas.setAttribute('aria-label',level.title+'，'+level.w+' × '+level.h+'，剩余 '+(routed.length-delivered)+' 颗'+notes)
 }
 function active(){return teams.filter(v=>v.tasks).length}
 function full(i){return active()>=prefs.teams||teams.some(v=>v.port===i&&v.left>v.missing)}
 function launch(t){
  // Preserve pickup dependencies when a waiting box resumes in its own port.
  while(queue.length&&active()<prefs.teams){
   const {targets,team}=queue[0],port=team.port
   if(teams.some(v=>v.port===port&&v.tasks))break
   queue.shift()
   team.tasks=schedule(level,routed,targets,port,t,clearAt,prefs.workers)
   for(const i of targets)routed[i]=255
  }
 }
 function play(next,taken,orders,box){
  if(reduced.matches){set(level,next);return}
  teams.push(crew(box,0))
  for(const team of teams)
   team.missing=next.waiting.find(b=>b.order===team.order)?.count||0
  for(const [i,target] of taken.entries()){
   if(!i||orders[i]!==orders[i-1])
    queue.push({targets:[],team:teams.find(v=>v.order===orders[i])})
   queue.at(-1).targets.push(target)
  }
  launch(time())
  label()
 }
 function nest(port,t){
  const boxes=teams.filter(v=>v.port===port)
  const x=homeX(port)
  rounded(g,x-53,homeY-16,106,48,24,'#be7939')
  rounded(g,x-48,homeY-20,96,44,22,'#ebac59')
  rounded(g,x-39,homeY-12,78,32,20,'#573326')
  if(!boxes.some(v=>v.tasks)){
   g.save()
   g.translate(x,homeY-5)
   g.scale(port>1?-1:1,1)
   drawAnt(reduced.matches?1:Math.floor(t/700+port)%2)
   g.restore()
  }
  for(const [i,team] of boxes.entries()){
   g.save()
   g.translate(0,-50*i)
   badge(x,team)
   g.restore()
  }
 }
 function badge(x,team){
  const waiting=!team.tasks&&team.left===team.missing
  rounded(g,x-72,homeY+8,144,49,15,waiting?'#b44413':'#503324')
  rounded(g,x-62,homeY+15,34,34,6,'#fff9df')
  bead(g,x-61,homeY+16,32,team.color)
  g.fillStyle='#fff9df'
  g.font='bold 33px system-ui'
  g.textAlign='center'
  g.fillText(status(team),x+19,homeY+45)
 }
 function worker(task,t,color){
  const {pickup,points,travel,arrival}=task
  const loaded=t>=pickup
  const approach=task.lead===undefined?-1:Math.min(t-task.lead,task.free)
  const u=loaded?Math.max(0,travel-Math.max(0,t-pickup-lift)):Math.max(approach,travel+t-pickup)
  if(u<0)return
  let i=1
  while(i<points.length-1&&points[i][2]<u)i++
  const [ax,ay,a]=points[i-1],[bx,by,b]=points[i]
  const f=(u-a)/(b-a)
  const x=ax+(bx-ax)*f,y=ay+(by-ay)*f
  const step=Math.floor(t/stepMs+task.target*.5)%2
  const flip=(bx===ax?x>size/2:bx<ax)!==loaded
  const sink=Math.max(0,(t-arrival)/drop)
  g.save()
  g.translate(Math.round(x),Math.round(y+sink*12))
  const scale=1-sink
  g.scale(flip?-scale:scale,scale)
  drawAnt(step)
  if(loaded){
   const r=Math.min(1,(t-pickup)/lift)
   const raised=r*r*(3-2*r)
   // Slide behind the ant near the top edge.
   const rise=unit*(.5+prefs.size*(.19+step*.035))
   const height=Math.min(rise,y-unit/2-1)
   const back=Math.min(unit*.13+2*(rise-height),unit,(flip?size-x:x)-unit/2-1)
   bead(g,-unit/2-raised*back,-unit/2-raised*height,unit,color,true)
  }
  g.restore()
 }
 function draw(t){
  let finished=false
  for(const team of teams){
   if(!team.tasks)continue
   for(const task of team.tasks){
    if(!task.picked&&t>=task.pickup){
     task.picked=true
     tile(task.target,255)
    }
    if(!task.done&&t>=task.arrival+drop){
     task.done=true
     team.left--
     progress(++delivered)
     label()
    }
   }
   if(team.tasks.every(task=>task.done)){
    team.tasks=null
    finished=true
   }
  }
  if(finished){teams=teams.filter(v=>v.left);launch(t);label()}
  g.clearRect(0,0,size,size)
  g.drawImage(floor,0,0)
  for(let i=0;i<LANES;i++)nest(i,t)
  // Draw carriers last so outbound ants never obscure the lifted pixels.
  for(const loaded of [false,true])for(const team of teams)if(team.tasks){
   for(const task of team.tasks)
    if(!task.done&&(t>=task.pickup)===loaded)worker(task,t,team.color)
  }
  if(finished)changed()
 }
 function tick(t){
  if(level&&!paused&&(active()||!reduced.matches&&t-now>180)){
   draw(time(t))
   now=t
  }
  requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
 return {set,play,active,full,pause,resume}
}
