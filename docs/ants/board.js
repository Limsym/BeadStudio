import {LANES} from './puzzle.js'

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

const size=960,pad=6,span=size-2*pad
const speed=2
export const pace=.154*speed
const lift=320/speed,drop=230/speed,spacing=350/speed,stepMs=145/speed
const homeX=port=>size*(port+.5)/LANES
function layout({w,h}){
 const unit=span/(Math.max(w,h)+2)
 const height=Math.ceil(pad+(h+1)*unit+Math.max(36,unit/2+2))+64
 const center=(x,y)=>[size/2+(x+.5-w/2)*unit,pad+(y+1.5)*unit]
 return {unit,height,homeY:height-64,center}
}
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

const openings=grid=>Float64Array.from(grid,c=>c===255?0:Infinity)
// Wait at the last free cell until the path clears.
export function schedule(level,targets,port,now,workers=32,clear=openings(level.cells)){
 const {w,h}=level,{center,homeY}=layout(level)
 const stride=w+2,base=(h+1)*stride+1+Math.floor((port+.5)*w/LANES)
 const parent=new Int32Array(stride*(h+2))
 const cell=n=>{
  const x=n%stride-1,y=Math.floor(n/stride)-1
  return x<0||x>=w||y<0||y>=h?-1:y*w+x
 }
 // One breadth-first tree serves the whole box. A solid neighbour is
 // reachable as a destination, but can only become a step after its pickup.
 parent.fill(-1)
 parent[base]=base
 const queue=new Int32Array(parent.length)
 queue[0]=base
 let head=0,tail=1
 const ready=[],gap=targets.length>32?500/targets.length:spacing
 return targets.map((target,i)=>{
  const goal=(Math.floor(target/w)+1)*stride+target%w+1
  while(parent[goal]<0&&head<tail){
   const a=queue[head++]
   for(const b of [a-stride,a-1,a+1,a+stride]){
    if(parent[b]!==-1||Math.abs(b%stride-a%stride)>1)continue
    parent[b]=a
    if(clear[cell(b)]!==Infinity)queue[tail++]=b
   }
  }
  if(parent[goal]<0)throw Error('豆子尚未露出')
  const path=[goal]
  while(path.at(-1)!==base)path.push(parent[path.at(-1)])
  const slot=i%workers,points=[[homeX(port),homeY,0]]
  const start=Math.max(now+i*gap,ready[slot]||0)
  let departure=start,travel=0,free=Infinity
  for(const n of path.reverse()){
   const [x,y]=center(n%stride-1,Math.floor(n/stride)-1)
   const [a,b]=points.at(-1)
   if(n!==goal)departure=Math.max(departure,(clear[cell(n)]||0)-travel)
   if(departure>start)free=Math.min(free,travel)
   travel+=Math.hypot(x-a,y-b)/pace
   points.push([x,y,travel])
  }
  const pickup=departure+travel,arrival=pickup+lift+travel
  clear[target]=pickup+lift
  queue[tail++]=goal
  ready[slot]=arrival+drop
  return {points,travel,target,pickup,arrival,start,free}
 })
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

export function display(canvas,progress,changed,prefs={speed:1,size:1,teams:LANES},zoomButton){
 const g=canvas.getContext('2d')
 const art=document.createElement('canvas')
 const tiles=art.getContext('2d')
 canvas.width=art.width=size
 const sprites=[sprite(-1),sprite(1)]
 function drawAnt(step){
  const scale=unit*prefs.size/58
  g.drawImage(sprites[step],-33*scale,-27*scale,66*scale,50*scale)
 }
 let teams=[]
 const queue=[]
 let level,unit,homeY,center,clear,delivered,now=0
 let zoom=1,offsetX=0,offsetY=0,drag
 function pan(x,y){
  offsetX=Math.round(Math.min(0,Math.max(size*(1-zoom),x)))
  offsetY=Math.round(Math.min(0,Math.max((homeY-24)*(1-zoom),y)))
 }
 function magnify(x=size/2,y=(homeY-24)/2){
  zoom=zoom===1?Math.max(2,Math.ceil(16/unit)):1
  pan(size/2-x*zoom,(homeY-24)/2-y*zoom)
  zoomButton.setAttribute('aria-pressed',String(zoom>1))
  zoomButton.querySelector('span').textContent=zoom>1?'全图':'放大'
  canvas.classList.toggle('panning',zoom>1)
  draw(time())
 }
 if(zoomButton){
  zoomButton.onclick=()=>magnify()
  canvas.onpointerdown=e=>{
   if(!e.isPrimary||e.button||zoomButton.hidden||paused)return
   const rect=canvas.getBoundingClientRect(),scale=size/rect.width
   const y=(e.clientY-rect.top)*scale
   if(y>=homeY-24)return
   canvas.setPointerCapture(e.pointerId)
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:(e.clientX-rect.left)*scale,cy:y,scale,offsetX,offsetY}
  }
  canvas.onpointermove=e=>{
   if(e.pointerId!==drag?.id)return
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y
   if(Math.hypot(dx,dy)>5)drag.moved=true
   if(drag.moved&&zoom>1){
    pan(drag.offsetX+dx*drag.scale,drag.offsetY+dy*drag.scale)
    draw(time())
   }
  }
  canvas.onpointerup=e=>{
   if(e.pointerId!==drag?.id)return
   if(!drag.moved)magnify(drag.cx,drag.cy)
   drag=null
  }
  canvas.onpointercancel=()=>{drag=null}
 }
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
 function tile(i,c){
  const [x,y]=center(i%level.w,Math.floor(i/level.w))
  const a=x-unit/2,b=y-unit/2
  // Dense grids need solid, pixel-aligned cells at phone scale.
  if(unit<13){
   const X=Math.round(a),Y=Math.round(b),w=Math.round(a+unit)-X,h=Math.round(b+unit)-Y
   if(c===255)tiles.clearRect(X,Y,w,h)
   else{tiles.fillStyle=level.colors[c];tiles.fillRect(X,Y,w,h)}
  }else if(c===255)tiles.clearRect(a,b,unit,unit)
  else bead(tiles,a,b,unit,level.colors[c])
 }
 function set(chart,state){
  if(zoomButton&&level!==chart){
   zoomButton.hidden=Math.max(chart.w,chart.h)<=48
   canvas.classList.toggle('detail',!zoomButton.hidden)
   canvas.classList.remove('panning')
   zoomButton.setAttribute('aria-pressed','false')
   zoomButton.querySelector('span').textContent='放大'
   zoom=1
   drag=null
  }
  level=chart
  teams=state.waiting.map(box=>crew(box,box.count))
  queue.length=0
  const box=layout(chart)
  unit=box.unit
  homeY=box.homeY
  center=box.center
  if(art.height!==box.height)canvas.height=art.height=box.height
  delivered=state.moved
  clear=openings(state.grid)
  tiles.clearRect(0,0,size,art.height)
  state.grid.forEach((c,i)=>tile(i,c))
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
  canvas.setAttribute('aria-label',level.title+'，'+level.w+' × '+level.h+'，剩余 '+(level.cells.length-delivered)+' 颗'+notes)
 }
 function active(){return teams.filter(v=>v.tasks).length}
 function full(i){return active()>=prefs.teams||teams.some(v=>v.port===i)}
 function launch(t){
  while(queue.length){
   const {targets,team}=queue[0]
   if(!team.tasks&&(active()>=prefs.teams||teams.some(v=>v.port===team.port&&v.tasks)))break
   queue.shift()
   team.tasks??=[]
   team.tasks.push(...schedule(level,targets,team.port,t,level.limit,clear))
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
  g.fillText(status(team),x+19,homeY+45,94)
 }
 function worker(task,t,color){
  const {pickup,travel,arrival,points}=task
  const loaded=t>=pickup
  const u=loaded?Math.max(0,travel-Math.max(0,t-pickup-lift)):
   Math.max(travel+t-pickup,Math.min(t-task.start,task.free))
  if(u<0)return
  function at(d){
   let i=1,end=points.length-1
   while(i<end){
    const m=(i+end)>>>1
    if(points[m][2]<d)i=m+1
    else end=m
   }
   const [ax,ay,a]=points[i-1],[bx,by,b]=points[i],f=(d-a)/(b-a)
   return [ax+(bx-ax)*f,ay+(by-ay)*f,bx<ax]
  }
  const lead=loaded?Math.min(1,(t-pickup)/lift)*unit*.7/pace:0
  const [x,y,left]=at(Math.max(0,u-lead))
  const sink=Math.max(0,(t-arrival)/drop)
  g.save()
  g.translate(x,y+sink*12)
  g.scale((left!==loaded?-1:1)*(1-sink),1-sink)
  drawAnt(Math.floor(t/stepMs+task.target*.5)%2)
  g.restore()
  if(loaded){
   const [a,b]=at(u),s=unit*(1-sink)
   bead(g,a-s/2,b-s/2+sink*12,s,color,true)
  }
 }
 function draw(t){
  let finished=false,previous=delivered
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
    }
   }
   if(team.tasks.every(task=>task.done)){
    team.tasks=null
    finished=true
   }
  }
  if(finished){teams=teams.filter(v=>v.left);launch(t)}
  if(delivered!==previous)label()
  g.clearRect(0,0,size,canvas.height)
  if(zoom>1){
   g.save()
   g.beginPath()
   g.rect(0,0,size,homeY-24)
   g.clip()
   g.setTransform(zoom,0,0,zoom,offsetX,offsetY)
   g.imageSmoothingEnabled=false
  }
  const w=level.w*unit,h=level.h*unit
  rounded(g,(size-w)/2-pad,unit,w+2*pad,h+2*pad,12,'#754528')
  rounded(g,(size-w)/2-2,unit+pad-2,w+4,h+4,8,'#ead2a2')
  if(zoom===1)for(let i=0;i<LANES;i++)nest(i,t)
  for(const loaded of [false,true])for(const team of teams)if(team.tasks){
   for(const task of team.tasks)
    if(!task.done&&(t>=task.pickup)===loaded)worker(task,t,team.color)
  }
  // Intact beads stay above oversized sprites.
  g.drawImage(art,0,0)
  if(zoom>1){
   g.restore()
   for(let i=0;i<LANES;i++)nest(i,t)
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
