const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {crc32,inflateSync,gzipSync}=require('node:zlib')
const path=require('node:path')
const engine=import('../docs/ants/puzzle.js')
const docs=path.join(__dirname,'../docs')
const {chartKey,playableChart,antDifficulty,antFile,antPattern}=require('../docs/程序/art-store.js')
const {levels}=require('../docs/ants/levels.json')
const catalog=require('../docs/catalog.json')
const charts=catalog.flatMap(file=>{
 const {reference,...art}=require('../docs/'+file)
 return art.boards.filter(b=>Math.max(b.w,b.h)<=224).map(board=>({file,art,board,key:chartKey(art,board)}))
})

// Solve every board below. Repeat the more expensive permutations on the classic set,
// the layered seaside editions and the largest landscape.
const extended=charts.filter(({board,key})=>Math.max(board.w,board.h)<=48||
 key.startsWith('miku-seaside@')||key==='lotr-24-grey-havens@1/176x220')
const large=b=>Math.max(b.w,b.h)>48
const binary=key=>antFile(key).replace(/\.json$/,'.bin')
const asset=file=>fs.readFileSync(path.join(docs,'ants',file))

test('difficulty uses the long side and the save key keeps same-size variants distinct',()=>{
 for(const [edge,tier] of [[8,'入门'],[16,'入门'],[17,'休闲'],[24,'休闲'],[25,'进阶'],[32,'进阶'],[33,'挑战'],[48,'挑战'],[49,'高手'],
  [96,'高手'],[97,'大师'],[160,'大师'],[161,'史诗'],[224,'史诗'],[225,null],[7,null],[12.5,null]]){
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
 assert.deepEqual(fs.readdirSync(path.join(docs,'ants/packed')).sort(),charts.filter(c=>large(c.board)).map(c=>binary(c.key)).sort())
 assert.deepEqual(JSON.parse(inflateSync(asset('catalog.bin'))),{...require('../docs/ants/levels.json'),css:asset('game.css').toString()})
 const covers=asset('covers.png')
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
  if(large(board)){
   const packed=inflateSync(asset('packed/'+binary(key)))
   assert.deepEqual(packed.subarray(0,cells.length),Buffer.from(cells))
   assert.deepEqual(JSON.parse(packed.subarray(cells.length)),data.palette)
  }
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

for(const {art,board,key} of charts)test(key+' can be cleared using only exposed beads from the real chart',async()=>{
 const {flatten,plan,start,dispatch,front,hint,replay}=await engine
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
  for(const i of taken){
   const x=i%w,y=Math.floor(i/w)
   assert.ok(!x||!y||x===w-1||y===h-1||[i-1,i+1,i-w,i+w].some(j=>open[j]===255))
   assert.equal(open[i],front(level,state,lane).color)
   open[i]=255
  }
  assert.deepEqual(open,next.grid)
  if(!large(board)||next.moved===source.length||next.history.length%512===0)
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

test('a waiting team cannot take a second box, but three or four waiting teams can recover',async()=>{
 const {flatten,plan,start,dispatch,hint,replay,stalled}=await engine
 const cat=charts.find(c=>c.key==='orange-cat-nap@1/24x24')
 const l=plan(flatten(cat.art,cat.board),0)
 const waiting=dispatch(l,start(l),1).next
 assert.equal(waiting.moved,0)
 assert.equal(waiting.waiting.length,1)
 const freed=dispatch(l,waiting,0).next
 assert.equal(freed.waiting.length,0)
 assert.equal(freed.moved,l.lanes[0][0].count+l.lanes[1][0].count)
 assert.throws(()=>dispatch(l,waiting,1))
 for(const history of [[3,2,1],[3,2,1,4]]){
  const s=replay(l,history)
  assert.equal(s.waiting.length,history.length)
  assert.equal(stalled(l,s),false)
  assert.equal(hint(l,s),0)
  const released=dispatch(l,s,0).next
  assert.ok(released.moved>0)
  assert.deepEqual(replay(l,released.history.slice(0,-1)),s)
 }
 assert.throws(()=>replay(l,[9]))
 assert.throws(()=>replay(l,['0']))
})

test('a 256-ant team takes one whole box, and only a true dead end loses',async()=>{
 const {flatten,plan,start,front,dispatch,hint,replay,stalled}=await engine
 const {schedule}=await import('../docs/ants/board.js')
 const {art,board}=charts.find(c=>c.key==='deepseek-abyssal-light@1/48x48')
 const chart=flatten(art,board)
 const l=plan(chart,antPattern(chart.cells),null,256)
 const s=start(l)
 assert.equal(front(l,s,0).count,256)
 const {taken,deliveries}=dispatch(l,s,0)
 assert.equal(new Set(deliveries).size,1)
 assert.equal(new Set(taken).size,256)
 const trips=schedule(l,taken,0,0,256)
 assert.ok(Math.max(...trips.map(t=>t.start))<Math.min(...trips.map(t=>t.arrival)))
 const moves=[4,1,5,1,2,1,3,2,2,1,3,3,5].map(n=>n-1)
 let state=s
 for(const i of moves){
  assert.equal(stalled(l,state),false)
  state=dispatch(l,state,i).next
 }
 assert.equal(state.waiting.length,5)
 assert.ok(state.moved<state.grid.length)
 assert.equal(stalled(l,state),true)
 assert.equal(hint(l,state),null)
 assert.equal(stalled(l,replay(l,moves.slice(0,-1))),false)
 assert.deepEqual(replay(l,moves),state)
 const partial={...l,lanes:[l.lanes[0],[],[],[],[]]}
 assert.equal(stalled(partial,{...s,waiting:[front(l,s,0)]}),true)
})

test('every configured box limit is respected and a cleared chart never loses',async()=>{
 const {flatten,plan,start,dispatch,hint,stalled}=await engine
 for(const {art,board} of extended){
  const chart=flatten(art,board)
  for(const limit of [7,32,64,128,256]){
   const level=plan(chart,123,null,limit)
   assert.ok(level.lanes.flat().every(b=>b.count>0&&b.count<=limit))
   let state=start(level)
   while(state.moved<chart.cells.length){
    const next=dispatch(level,state,hint(level,state)).next
    assert.ok(next.moved>state.moved)
    state=next
   }
   assert.equal(stalled(level,state),false)
   assert.equal(hint(level,state),null)
  }
 }
 const solid={w:8,h:8,cells:new Uint8Array(64)}
 assert.equal(plan(solid,1,null,1).lanes.flat().length,64)
 for(const bad of [0,257,2.5])assert.throws(()=>plan(solid,1,null,bad))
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

test('a 224-square, 128-colour, 32-layer personal chart can be completed and restored',async()=>{
 const {flatten,plan,start,dispatch,hint,replay}=await engine
 const art={format:'bead-art-1',palette:Array.from({length:128},(_,i)=>[i,String(i),i.toString(16).padStart(6,'0')])}
 const cells=Buffer.from(Uint8Array.from({length:224*224},(_,i)=>i%128))
 const board={w:224,h:224,layers:[cells.toString('base64'),...Array(31).fill(Buffer.alloc(cells.length,255).toString('base64'))]}
 for(const invalid of [{w:225},{h:225},{layers:[...board.layers,board.layers[0]]}])
  assert.throws(()=>flatten(art,{...board,...invalid}))
 const level=plan(flatten(art,board),123,null,256)
 let state=start(level)
 while(state.moved<cells.length)state=dispatch(level,state,hint(level,state)).next
 assert.equal(state.moved,50176)
 assert.deepEqual(replay(level,state.history),state)
})

test('the published bundle is current and each direct game load fits in 64 KiB',()=>{
 const {stamp}=require('../build-ants.cjs')
 assert.ok(asset('play.js').toString().startsWith(stamp+'\n'))
 const html=asset('index.html').toString()
 const scripts=[...html.matchAll(/<script [^>]*src="([^"?]+)/g)].map(m=>m[1])
 assert.deepEqual(scripts,['../程序/art-store.js','play.js'])
 const files=['index.html',...scripts].map(asset)
 const base=files.reduce((n,b)=>n+b.length,asset('catalog.bin').length)
 const zipped=files.reduce((n,b)=>n+gzipSync(b).length,0)
 const fallback=zipped+gzipSync(asset('levels.json')).length+gzipSync(asset('game.css')).length
 const covers=asset('covers.png').length
 assert.ok(covers<=20*1024)
 for(const l of levels){
  const json=asset('levels/'+antFile(l.key))
  const payload=large(l)?asset('packed/'+binary(l.key)):json
  // The direct path fits even without HTTP compression. Covers load on demand.
  assert.ok(base+payload.length<=64*1024,l.key+' first load grew to '+(base+payload.length)+' bytes')
  assert.ok(zipped+asset('catalog.bin').length+payload.length+covers<=64*1024,l.key+' with picker')
  assert.ok(fallback+gzipSync(json).length<=64*1024,l.key+' on a browser without a decompressor')
 }
})

test('trips start below each column and only enter empty or already lifted cells',async()=>{
 const {schedule,pace}=await import('../docs/ants/board.js')
 const {plan,start,dispatch,hint,flatten}=await engine
 assert.equal(pace,.154*2)
 for(const {art,board} of extended){
  const l=plan(flatten(art,board)),{w,h}=l
  const unit=948/(Math.max(w,h)+2)
  const clear=new Float64Array(l.cells.length).fill(Infinity)
  const actual=clear.slice()
  let s=start(l)
  while(s.moved<l.cells.length){
   const lane=hint(l,s),{next,taken}=dispatch(l,s,lane)
   const tasks=schedule(l,taken,lane,100,32,clear)
   assert.deepEqual(tasks.map(task=>task.target),taken)
   assert.equal(tasks[0].start,100)
   for(const {points,start,free,pickup,travel,arrival,target} of tasks){
    assert.equal(points[0][0],960*(lane+.5)/5)
    assert.ok(points[0][1]>6+unit*(h+1))
    assert.ok(pickup-travel>=start-.001)
    assert.ok(Math.abs(arrival-pickup-travel-160)<.001)
    for(let i=1;i<points.length;i++){
     const [x,y,t]=points[i],[a,b,prev]=points[i-1]
     assert.ok(Math.abs((t-prev)*pace-Math.hypot(x-a,y-b))<.001)
     if(i>1)assert.ok(Math.abs(Math.abs(x-a)+Math.abs(y-b)-unit)<.001)
     const col=Math.floor((x-480)/unit+w/2),row=Math.floor((y-6)/unit-1)
     if(i===1)assert.equal(row,h)
     if(i===points.length-1)assert.equal(row*w+col,target)
     else if(col>=0&&col<w&&row>=0&&row<h){
      const enter=(free>prev?start:pickup-travel)+prev
      assert.ok(enter>=actual[row*w+col]-.001)
     }
    }
    assert.equal(actual[target],Infinity)
    actual[target]=pickup+160
   }
   assert.deepEqual(clear,actual)
   s=next
  }
 }
})

test('routing rejects buried beads and waits for a scheduled opening',async()=>{
 const {schedule}=await import('../docs/ants/board.js')
 const level={w:8,h:8,cells:new Uint8Array(64)}
 assert.throws(()=>schedule(level,[27],2,0))
 const clear=new Float64Array(64).fill(Infinity)
 const trips=schedule(level,[59,51,43,35],1,0,256,clear)
 const [follow]=schedule(level,[27],2,0,256,clear)
 assert.ok(follow.pickup>trips.at(-1).pickup+160)
 assert.ok(follow.free<follow.travel)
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
 assert.ok(view.full(1))
 assert.equal(view.active(),0)
 send(0)
 assert.equal(view.active(),2)
 send(2)
 send(3)
 assert.equal(view.active(),4)
 assert.equal(view.full(4),false)
 send(4)
 // A queued refill on port 3 must leave port 5 free to start.
 assert.equal(view.active(),5)
 assert.equal(view.full(4),true)
 assert.equal(view.full(),true)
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
  const s=start(l),target=w*(w-1)+Math.floor(w/10)
  const [trip]=schedule(l,[target],0,100)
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
  for(const width of widths)assert.ok(Math.abs(width-948/(w+2))<.001)
 }
})

test('each new deal varies its counts but has reproducible lanes and a complete solution',async()=>{
 const {plan,start,dispatch,flatten,hint,front}=await engine
 for(const {art,board} of extended){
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
  const trips=schedule(l,taken,0,100,workers)
  const events=trips.flatMap(t=>[[t.start,1],[t.arrival+115,-1]])
  let active=0
  for(const [,change] of events.sort(([x,i],[y,j])=>Math.abs(x-y)<.001?i-j:x-y)){
   active+=change
   assert.ok(active<=workers&&active>=0)
  }
  assert.equal(active,0)
 }
})
