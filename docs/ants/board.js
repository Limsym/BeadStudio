import {trails} from './puzzle.js'

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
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
 // White sticker border.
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

const size=960,pad=65,track=33,edge=size-track*2
function alongFrame(distance){
 const d=distance%edge
 const side=Math.floor(distance/edge)%4
 return [track+[d,edge,edge-d,0][side],track+[0,d,edge,edge-d][side],side]
}
function marcher(g,distance,scale,step,cargo){
 const [x,y,side]=alongFrame(distance)
 g.save()
 g.translate(x,y)
 if(side===1)g.rotate(Math.PI/2)
 if(side===3)g.rotate(-Math.PI/2)
 ant(g,0,2,scale,side===2,step,cargo)
 g.restore()
}
function rounded(g,x,y,w,h,r,color){
 g.fillStyle=color
 g.beginPath()
 g.roundRect(x,y,w,h,r)
 g.fill()
}
function bead(g,x,y,s,color){
 const gap=s*.044
 rounded(g,x+gap,y+gap,s-gap*2,s-gap*2,s*.13,color)
 rounded(g,x+gap,y+gap,s-gap*2,s*.14,s*.05,'#ffffff28')
 rounded(g,x+gap,y+s*.80,s-gap*2,s*.16,s*.055,'#2010212e')
}

export function display(canvas,progress){
 const g=canvas.getContext('2d')
 const floor=document.createElement('canvas')
 const bg=floor.getContext('2d')
 canvas.width=canvas.height=floor.width=floor.height=size
 let level,animation,unit,x0,y0,now=0
 const center=i=>[x0+(i%level.w+.5)*unit,y0+(Math.floor(i/level.w)+.5)*unit]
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
  bg.roundRect(track,track,size-track*2,size-track*2,30)
  bg.stroke()
  state.grid.forEach((c,i)=>{
   const [x,y]=center(i)
   if(c!==255)bead(bg,x-unit/2,y-unit/2,unit,level.colors[c])
   else rounded(bg,x-unit*.1,y-unit*.1,unit*.2,unit*.2,4,'#ceb385')
  })
 }
 function set(chart,state){
  animation=null
  level=chart
  unit=(size-2*pad)/Math.max(chart.w,chart.h)
  x0=(size-chart.w*unit)/2;y0=(size-chart.h*unit)/2
  paint(state)
  canvas.setAttribute('aria-label',chart.title+'，'+chart.w+' × '+chart.h+'，剩余 '+(state.grid.length-state.moved)+' 颗')
  draw(performance.now())
 }
 function play(state,next,taken,done){
  if(reduced.matches||!taken.length){set(level,next);done();return}
  const paths=trails(level,state,taken)
  // Pickups must follow the flood order even when one trail is much longer
  // than the next. A returning ant joins the clockwise perimeter procession.
  const inbound=paths.map(path=>Math.min(360,96+path.length*23))
  const first=Math.max(...inbound)
  const tasks=paths.map((path,k)=>{
   const [x,y]=center(path[0])
   const gate=path[0]>=level.w*(level.h-1)?3*edge-x+track:
    path[0]<level.w?x-track:path[0]%level.w?edge+y-track:4*edge-y+track
   const points=[alongFrame(gate),...path.map(center)]
   const pickup=first+k*Math.min(40,1080/taken.length)
   return {gate,points,pickup,travel:inbound[k],color:level.colors[state.grid[taken[k]]]}
  })
  animation={tasks,time:performance.now(),state,next,done,picked:0}
 }
 function workers(t){
  const a=animation
  const ms=t-a.time
  const parade=[]
  let active=false
  for(const [k,task] of a.tasks.entries()){
   const {gate,points,pickup,travel,color}=task
   const elapsed=ms-pickup
   if(elapsed>=0&&k===a.picked){
    a.picked++
    const [x,y]=points.at(-1)
    bg.fillStyle='#ead2a2'
    bg.fillRect(x-unit/2,y-unit/2,unit,unit)
    rounded(bg,x-unit*.1,y-unit*.1,unit*.2,unit*.2,4,'#ceb385')
    progress(a.state.moved+a.picked)
   }
   const exit=elapsed-travel
   if(exit>=360)continue
   active=true
   if(elapsed< -travel)continue
   const step=Math.floor(ms/65+k)%2?1:-1
   if(exit>0){
    // Where multiple paths meet, show the leading carrier of each group.
    const distance=(gate+exit*.77)%(4*edge)
    if(parade.some(d=>Math.abs(d-distance)<46||Math.abs(d-distance)>4*edge-46))continue
    parade.push(distance)
    g.globalAlpha=Math.min(1,(360-exit)/85)
    marcher(g,distance,1.65,step,color)
    g.globalAlpha=1
    continue
   }
   const u=(1-Math.abs(elapsed)/travel)*(points.length-1)
   const index=Math.min(points.length-2,Math.floor(u))
   const [x,y]=points[index],[x2,y2]=points[index+1]
   const dx=x+(x2-x)*(u-index),dy=y+(y2-y)*(u-index)
   ant(g,dx,dy,Math.min(1.55,unit/20),(x2<x)!==(elapsed>=0),step,elapsed>=0?color:null)
  }
  if(!active){
   set(level,a.next)
   a.done()
  }
 }
 function draw(t){
  g.clearRect(0,0,size,size)
  g.drawImage(floor,0,0)
  for(let i=0;i<8;i++){
   const dist=((reduced.matches?0:t*.025)+edge*(.24+i*.5))%(edge*4)
   const step=reduced.matches?1:Math.floor(t/130+i)%2?1:-1
   marcher(g,dist,1.75,step,null)
  }
  if(animation)workers(t)
 }
 function tick(t){
  if(level&&(animation||!reduced.matches&&t-now>45)){
   draw(t)
   now=t
  }
  requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
 return {set,play}
}
