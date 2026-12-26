const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const path=require('node:path')
const engine=import('../docs/ants/puzzle.js')
const docs=path.join(__dirname,'../docs')
const store=fs.readFileSync(path.join(docs,'程序/art-store.js'),'utf8')
const {antCharts,chartKey,playableChart,personalCharts}=vm.runInNewContext(store+
 '\n;({antCharts,chartKey,playableChart,personalCharts})')
const catalog=require('../docs/catalog.json')
const charts=[...antCharts].map(([id,file])=>{
 assert.ok(catalog.includes(file))
 const art=require(path.join(docs,file))
 assert.equal(art.id,id)
 return art
})

test('only selected original and personal workshop charts become levels, with stable edition links',()=>{
 const art={id:'picture',revision:2},b={w:32,h:24,variant:'second'}
 assert.equal(chartKey(art,b),'picture@2/32x24-second')
 assert.ok(!playableChart(art,b))
 personalCharts.add(art)
 assert.ok(playableChart(art,b))
 assert.ok(!playableChart(art,{...b,h:49}))
 for(const original of charts)assert.ok(playableChart(original,original.boards[0]))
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

for(const art of charts)test(art.title+' can be cleared from the real chart with valid ant paths',async()=>{
 const {flatten,plan,start,dispatch,front,hint,trails,replay}=await engine
 const level=plan(flatten(art,art.boards[0]))
 const source=level.cells.slice()
 let state=start(level)
 while(state.moved<source.length){
  const lane=hint(level,state)
  assert.ok(front(level,state,lane))
  const {next,taken}=dispatch(level,state,lane)
  assert.equal(taken.length,front(level,state,lane).count)
  assert.equal(next.waiting.length,0)
  const open=state.grid.slice()
  trails(level,state,taken).forEach((trail,k)=>{
   assert.ok(level.shape.rim.includes(trail[0]))
   assert.equal(trail.at(-1),taken[k])
   for(let j=1;j<trail.length;j++){
    assert.equal(open[trail[j-1]],255)
    assert.ok(level.shape.adjacent[trail[j-1]].includes(trail[j]))
   }
   assert.equal(open[taken[k]],front(level,state,lane).color)
   open[taken[k]]=255
  })
  assert.deepEqual(open,next.grid)
  assert.deepEqual(replay(level,next.history),next)
  state=next
 }
 assert.equal(state.moved,576)
 assert.equal(hint(level,state),null)
 assert.ok(state.grid.every(c=>c===255))
 assert.deepEqual(level.cells,source)
 assert.throws(()=>dispatch(level,state,0))
})

test('blocked boxes wait, auto-fill when exposed, and undo after a loss is exact',async()=>{
 const {flatten,plan,start,dispatch,hint,replay}=await engine
 const l=plan(flatten(charts[0],charts[0].boards[0]))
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
  let s=start(level)
  while(s.moved<w*h){
   const next=dispatch(level,s,hint(level,s)).next
   assert.ok(next.moved>s.moved)
   s=next
  }
  assert.equal(s.waiting.length,0)
 }
})

test('game charts match the selected workshop boards and ship no original images',()=>{
 const bundle=require('../docs/ants/charts.json')
 assert.deepEqual(Object.keys(bundle),[...antCharts.values()])
 for(const art of charts){
  const {reference,...board}=art
  assert.deepEqual(bundle[antCharts.get(art.id)],board,'Rebuild with node build-preview.cjs')
 }
 assert.doesNotMatch(JSON.stringify(bundle),/data:image/i)
})

test('the entire game plus shared runtime fits in 64 KiB before HTTP compression',()=>{
 const folder=path.join(docs,'ants')
 const files=fs.readdirSync(folder).map(name=>path.join(folder,name))
 files.push(path.join(docs,'程序/art-store.js'))
 const bytes=files.reduce((sum,file)=>sum+fs.statSync(file).size,0)
 assert.ok(bytes<=64*1024,'Game grew to '+bytes+' bytes. Load extra charts on demand.')
})
