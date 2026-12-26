const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {crc32}=require('node:zlib')
const path=require('node:path')
const engine=import('../docs/ants/puzzle.js')
const docs=path.join(__dirname,'../docs')
const {chartKey,playableChart,antDifficulty,antFile,antPattern}=require('../docs/程序/art-store.js')
const {levels}=require('../docs/ants/levels.json')
const catalog=require('../docs/catalog.json')
const charts=catalog.flatMap(file=>{
 const {reference,...art}=require('../docs/'+file)
 return art.boards.filter(b=>Math.max(b.w,b.h)<=48).map(board=>({file,art,board,key:chartKey(art,board)}))
})

test('difficulty uses the long side and the save key keeps same-size variants distinct',()=>{
 for(const [edge,tier] of [[8,'入门'],[16,'入门'],[17,'休闲'],[24,'休闲'],[25,'进阶'],[32,'进阶'],[33,'挑战'],[48,'挑战'],[49,null]]){
  for(const b of [{w:edge,h:8},{w:8,h:edge}]){
   assert.equal(antDifficulty(b),tier)
   assert.equal(playableChart(b),!!tier)
  }
 }
 const art={id:'future',revision:2},board={w:32,h:24,variant:'second'}
 assert.equal(chartKey(art,board),'future@2/32x24-second')
 assert.equal(antFile(chartKey(art,board)),'future@2-32x24-second.json')
})

test('every eligible edition has one lazy level and its complete workshop preview',async()=>{
 const {flatten}=await engine
 assert.deepEqual(levels.map(l=>l.key).sort(),charts.map(c=>c.key).sort())
 assert.deepEqual(fs.readdirSync(path.join(docs,'ants/levels')).sort(),charts.map(c=>antFile(c.key)).sort())
 const covers=fs.readFileSync(path.join(docs,'ants/covers.png'))
 assert.equal(crc32(covers),require('../docs/ants/levels.json').covers)
 assert.equal(covers.readUInt32BE(20),16*levels.length)
 for(const {art,board,key,file} of charts){
  const meta=levels.find(l=>l.key===key)
  for(const field of ['cells','palette','layers','boards','reference'])assert.ok(!(field in meta))
  assert.equal(meta.w,board.w)
  assert.equal(meta.h,board.h)
  const raw=fs.readFileSync(path.join(docs,'ants/levels',antFile(key)))
  assert.equal(crc32(raw),meta.version)
  const data=JSON.parse(raw)
  assert.deepEqual(Object.keys(data).sort(),['cells','key','palette'])
  assert.equal(data.key,key)
  const {cells}=flatten(art,board)
  assert.deepEqual(Buffer.from(data.cells,'base64'),Buffer.from(cells))
  assert.equal(meta.pattern,antPattern(cells))
  assert.equal(meta.count,new Set(cells).size)
  assert.deepEqual(data.palette,[...new Set(cells)].map(i=>[i,art.palette[i][1],art.palette[i][2]]))
  const preview=require('../docs/previews/'+key.split('/')[0]+'.json')
  assert.deepEqual(preview,{file,art})
 }
})

test('topmost nontransparent bead wins without mutating any workshop layer',async()=>{
 const {flatten}=await engine
 const art={format:'bead-art-1',palette:[['01','红','ee2110'],['02','蓝','364eaa']]}
 const layer=ns=>Buffer.from(ns).toString('base64')
 const board={w:8,h:8,layers:[layer(Array(64).fill(1)),layer([0,...Array(63).fill(255)])]}
 const before=JSON.stringify(board)
 const {cells}=flatten(art,board)
 assert.equal(cells[0],0)
 assert.ok(cells.slice(1).every(c=>c===1))
 assert.equal(JSON.stringify(board),before)
 for(const bad of [layer([1]),layer(Array(64).fill(255)),layer(Array(64).fill(5))])
  assert.throws(()=>flatten(art,{...board,layers:[bad]}))
})

for(const {art,board,key} of charts)test(key+' can be cleared from the real chart with valid ant paths',async()=>{
 const {flatten,plan,start,dispatch,front,hint,trails,replay}=await engine
 const level=plan(flatten(art,board))
 assert.equal(level.lanes.length,5)
 assert.ok(level.lanes.every(lane=>lane.length>=3))
 const source=level.cells.slice()
 let state=start(level)
 while(state.moved<source.length){
  const lane=hint(level,state)
  assert.ok(front(level,state,lane))
  const {next,taken}=dispatch(level,state,lane)
  assert.equal(taken.length,front(level,state,lane).count)
  assert.equal(next.waiting.length,0)
  const open=state.grid.slice()
  const {w,h}=level,port=front(level,state,lane).port
  assert.equal(port,lane)
  trails(level,state,taken,port).forEach((trail,k)=>{
   assert.deepEqual(trail[0],[Math.floor((port+.5)*w/5),h])
   assert.deepEqual(trail.at(-1),[taken[k]%w,Math.floor(taken[k]/w)])
   for(let j=1;j<trail.length;j++){
    const [x,y]=trail[j-1],[tx,ty]=trail[j]
    assert.ok(x>=-1&&x<=w&&y>=-1&&y<=h)
    if(x>=0&&x<w&&y>=0&&y<h)assert.equal(open[y*w+x],255)
    assert.equal(Math.abs(tx-x)+Math.abs(ty-y),1)
   }
   assert.equal(open[taken[k]],front(level,state,lane).color)
   open[taken[k]]=255
  })
  assert.deepEqual(open,next.grid)
  assert.deepEqual(replay(level,next.history),next)
  state=next
 }
 assert.equal(state.moved,board.w*board.h)
 assert.equal(hint(level,state),null)
 assert.ok(state.grid.every(c=>c===255))
 assert.deepEqual(level.cells,source)
 assert.throws(()=>dispatch(level,state,0))
})

test('four-column saves keep played boxes and their next row when opening a fifth lane',async()=>{
 const {flatten,plan,front,replay,hint,dispatch}=await engine
 const cat=charts.find(c=>c.key==='orange-cat-nap@1/24x24')
 const chart=flatten(cat.art,cat.board)
 // These two checkpoints were recorded with the four-column engine.
 for(const [seed,history,moved,pattern,top] of [
  [0,[0,1,0,2,0,1,0,3,2,3,1,2,3,1],322,3074010643,[24,12,24,24]],
  [1589352149,[0,1,0,2,0,2,0,1,0,2,0,1,0,3],270,3374951655,[13,16,16,26]]
 ]){
  const keep=[0,1,2,3].map(i=>history.filter(j=>j===i).length)
  const l=plan(chart,seed,keep)
  let s=replay(l,history)
  assert.equal(s.moved,moved)
  assert.equal(antPattern(s.grid),pattern)
  assert.deepEqual(top.map((_,i)=>front(l,s,i).count),top)
  assert.equal(front(l,s,4).port,4)
  const next=dispatch(l,s,4).next
  assert.deepEqual(replay(plan(chart,seed,keep),next.history),next)
  assert.deepEqual(replay(l,next.history.slice(0,-1)),s)
  while(s.moved<chart.cells.length)s=dispatch(l,s,hint(l,s)).next
  assert.deepEqual(s.waiting,[])
 }
})

test('blocked boxes wait, auto-fill when exposed, and undo after a loss is exact',async()=>{
 const {flatten,plan,start,dispatch,hint,replay}=await engine
 const cat=charts.find(c=>c.key==='orange-cat-nap@1/24x24')
 const l=plan(flatten(cat.art,cat.board),0)
 const waiting=dispatch(l,start(l),1).next
 assert.equal(waiting.moved,0)
 assert.equal(waiting.waiting.length,1)
 const freed=dispatch(l,waiting,0).next
 assert.equal(freed.waiting.length,0)
 assert.equal(freed.moved,l.lanes[0][0].count+l.lanes[1][0].count)
 const before=replay(l,[3,2])
 const lost=dispatch(l,before,1).next
 assert.equal(lost.waiting.length,3)
 assert.equal(hint(l,lost),null)
 assert.throws(()=>dispatch(l,lost,0))
 assert.deepEqual(replay(l,lost.history.slice(0,-1)),before)
 assert.throws(()=>replay(l,[9]))
 assert.throws(()=>replay(l,['0']))
})

test('the generated solution also works for custom sizes, solid colours and scattered pixels',async()=>{
 const {plan,start,dispatch,hint}=await engine
 let seed=17
 for(const [w,h,n] of [[8,8,1],[12,9,8],[8,48,3],[32,32,10],[48,48,128]]){
  const cells=Uint8Array.from({length:w*h},()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>16)%n)
  const level=plan({w,h,cells})
  assert.ok(level.lanes.every(lane=>lane.length))
  let s=start(level)
  while(s.moved<w*h){
   const next=dispatch(level,s,hint(level,s)).next
   assert.ok(next.moved>s.moved)
   s=next
  }
  assert.equal(s.waiting.length,0)
 }
})

test('even the largest cold start fits in 64 KiB uncompressed',()=>{
 const folder=path.join(docs,'ants')
 const files=fs.readdirSync(folder,{withFileTypes:true}).filter(f=>f.isFile()).map(f=>path.join(folder,f.name))
 files.push(path.join(docs,'程序/art-store.js'))
 // Conservatively count the picker strip too, although it is fetched separately.
 const base=files.reduce((sum,file)=>sum+fs.statSync(file).size,0)
 for(const l of levels){
  const size=base+fs.statSync(path.join(folder,'levels',antFile(l.key))).size
  assert.ok(size<=64*1024,l.key+' first load grew to '+size+' bytes')
 }
})

test('teams start below the picture, travel twice as fast and respect scheduled pickups',async()=>{
 const {schedule,pace}=await import('../docs/ants/board.js')
 const {plan,start,dispatch,hint,flatten}=await engine
 assert.equal(pace,.154*2)
 for(const {art,board} of charts){
  const l=plan(flatten(art,board)),cleared=new Float64Array(l.cells.length)
  const unit=760/Math.max(l.w,l.h)
  let s=start(l),time=100,ends=[]
  while(s.moved<l.cells.length){
   if(ends.length===5){
    time=Math.min(...ends)
    ends=ends.filter(t=>t>time)
   }
   const {next,taken}=dispatch(l,s,hint(l,s))
   const tasks=schedule(l,s.grid,taken,ends.length,time,cleared)
   assert.deepEqual(tasks.map(task=>task.target),taken)
   assert.equal(tasks.filter(task=>task.lead===time).length,1)
   ends.push(Math.max(...tasks.map(task=>task.arrival))+115)
   for(const task of tasks){
    const {points,pickup,travel,arrival,target}=task
    const start=pickup-travel
    assert.ok(start>=time-.001)
    assert.ok(points[0][1]>65+760)
    assert.ok(Math.abs(arrival-pickup-travel-160)<.001)
    assert.equal(cleared[target],pickup+160)
    for(let i=1;i<points.length;i++){
     const [x,y,t]=points[i],[a,b,prev]=points[i-1]
     assert.ok(Math.abs((t-prev)*pace-Math.hypot(x-a,y-b))<.001)
     const col=Math.floor((x-480)/unit+l.w/2),row=Math.floor((y-445)/unit+l.h/2)
     if(i===points.length-1)assert.equal(row*l.w+col,target)
     else if(col>=0&&col<l.w&&row>=0&&row<l.h){
      const safe=cleared[row*l.w+col]
      assert.ok(start+t-unit/pace/2>=safe-.001)
      if(task.lead!==undefined&&task.free>=t)assert.ok(time+t-unit/pace/2>=safe-.001)
     }
    }
   }
   s=next
  }
  assert.ok(cleared.every(t=>t>0))
 }
})

for(const seed of [1589352149,0])test('five dispatches credit on return and reset safely, seed '+seed,async t=>{
 const {display}=await import('../docs/ants/board.js')
 const {plan,start,dispatch,flatten,hint,front}=await engine
 const {art,board}=charts.find(c=>c.key==='orange-cat-nap@1/24x24')
 const level=plan({...flatten(art,board),title:art.title,colors:art.palette.map(c=>'#'+c[2])},seed)
 const ctx=new Proxy({},{get:()=>()=>{}})
 const canvas=()=>({getContext:()=>ctx,setAttribute(){}})
 let tick
 global.document={createElement:canvas}
 global.requestAnimationFrame=fn=>{tick=fn}
 t.after(()=>{delete global.requestAnimationFrame;delete global.document})
 const counts=[]
 const view=display(canvas(),n=>counts.push(n),()=>{})
 let s=start(level)
 view.set(level,s)
 const send=lane=>{
  const {next,taken,deliveries}=dispatch(level,s,lane)
  view.play(next,taken,deliveries,front(level,s,lane))
  s=next
 }
 send(1)
 assert.equal(view.active(),0)
 send(0)
 assert.equal(view.active(),2)
 send(2)
 send(3)
 assert.equal(view.active(),4)
 assert.equal(view.full(4),false)
 send(4)
 // The fixed-capacity deal has an earlier refill queued at port 3.
 assert.equal(view.active(),seed?5:4)
 assert.equal(view.full(4),true)
 assert.equal(view.full(),!!seed)
 tick(performance.now()+200)
 assert.deepEqual(counts,[])
 tick(performance.now()+1e6)
 tick(performance.now()+2e6)
 assert.equal(view.active(),0)
 assert.deepEqual(counts,Array.from({length:s.moved},(_,i)=>i+1))
 const total=s.moved
 send(hint(level,s))
 view.set(level,start(level))
 tick(performance.now()+2e6)
 assert.equal(view.active(),0)
 assert.equal(counts.length,total)
})

test('ants stay one cell wide and lifted beads keep their board size',async t=>{
 const {display,schedule}=await import('../docs/ants/board.js')
 const {plan,start}=await engine
 let tick,rect,original,carried
 const widths=[]
 const color='#145258'
 const ctx=new Proxy({
  roundRect(x,y,w,h){rect=[w,h]},
  fill(){if(this.fillStyle===color)original??=rect},
  clip(){carried=rect},
  drawImage(img,x,y,w){if(img.width===66)widths.push(w*58/66)}
 },{get:(obj,key)=>obj[key]??(()=>{})})
 const canvas=()=>({getContext:()=>ctx,setAttribute(){}})
 t.mock.method(performance,'now',()=>100)
 global.document={createElement:canvas}
 global.requestAnimationFrame=fn=>{tick=fn}
 t.after(()=>{delete global.requestAnimationFrame;delete global.document})
 const view=display(canvas(),()=>{},()=>{})
 for(const w of [8,16,24,32,48]){
  const l=plan({w,h:w,colors:[color],cells:new Uint8Array(w*w)})
  const s=start(l),target=w*(w-1)+Math.floor(w/8)
  const [trip]=schedule(l,s.grid,[target],0,100,new Float64Array(w*w))
  original=null
  widths.length=0
  view.set(l,s)
  assert.ok(original)
  view.play(s,[target],[0],{order:0,count:1,color:0,port:0})
  for(const ms of [trip.pickup+80,(trip.pickup+160+trip.arrival)/2,trip.arrival]){
   carried=null
   tick(ms)
   assert.deepEqual(carried,original)
  }
  assert.ok(widths.length>=16)
  for(const width of widths)assert.ok(Math.abs(width-760/w)<.001)
 }
})

test('each new deal varies its counts but has reproducible lanes and a complete solution',async()=>{
 const {plan,start,dispatch,flatten,hint,front}=await engine
 for(const {art,board} of charts){
  const chart=flatten(art,board)
  const first=plan(chart,123)
  assert.deepEqual(first.lanes,plan(chart,123).lanes)
  assert.notDeepEqual(first.lanes,plan(chart,456).lanes)
  for(const seed of [123,456,0xffffffff]){
   const level=plan(chart,seed),boxes=level.lanes.flat()
   assert.ok(new Set(boxes.map(b=>b.count)).size>2)
   assert.equal(boxes.reduce((n,b)=>n+b.count,0),chart.cells.length)
   let s=start(level)
   while(s.moved<chart.cells.length){
    const lane=hint(level,s),b=front(level,s,lane)
    assert.equal(b.port,lane)
    assert.ok(b.count>0&&b.count<=32)
    s=dispatch(level,s,lane).next
    assert.equal(s.waiting.length,0)
   }
  }
 }
})

test('worker limits cap simultaneous trips, including the return and deposit',async()=>{
 const {plan,start,dispatch,flatten}=await engine
 const {schedule}=await import('../docs/ants/board.js')
 const {art,board}=charts.find(c=>c.key==='orange-cat-nap@1/24x24')
 const l=plan(flatten(art,board),0),s=start(l)
 const {taken}=dispatch(l,s,0)
 for(const workers of [1,2,5,12,32,256]){
  const trips=schedule(l,s.grid,taken,0,100,new Float64Array(l.cells.length),workers)
  const events=trips.flatMap(t=>[[t.lead??(t.pickup-t.travel),1],[t.arrival+115,-1]])
  let active=0
  for(const [,change] of events.sort(([x,i],[y,j])=>Math.abs(x-y)<.001?i-j:x-y)){
   active+=change
   assert.ok(active<=workers&&active>=0)
  }
  assert.equal(active,0)
 }
})
