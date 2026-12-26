// Save the seed and column history to replay a board.
export const LANES=5, SLOTS=3
const EMPTY=255

export function flatten(art,board){
 const {w,h,layers}=board
 if(art.format!=='bead-art-1'||!Number.isInteger(w)||!Number.isInteger(h)||
    w<8||h<8||w>48||h>48||!Array.isArray(layers)||!layers.length||layers.length>32||
    !Array.isArray(art.palette)||!art.palette.length||art.palette.length>128||
    !art.palette.every(c=>/^[a-f\d]{6}$/i.test(c[2])))throw Error('图纸格式有误')
 const cells=new Uint8Array(w*h)
 for(const [index,layer] of layers.entries()){
  const raw=atob(layer)
  if(raw.length!==cells.length)throw Error('图层尺寸有误')
  for(let i=0;i<raw.length;i++){
   const c=raw.charCodeAt(i)
   if(c<art.palette.length)cells[i]=c
   else if(index===0||c!==EMPTY)throw Error('无效的图纸色号')
  }
 }
 return {w,h,cells}
}

function geometry(w,h){
 const adjacent=[]
 for(let i=0;i<w*h;i++){
  const x=i%w,y=Math.floor(i/w),neighbors=[]
  if(x)neighbors.push(i-1)
  if(x<w-1)neighbors.push(i+1)
  if(y)neighbors.push(i-w)
  if(y<h-1)neighbors.push(i+w)
  adjacent.push(neighbors)
 }
 return {adjacent}
}

// Exposed seeds grow through adjacent beads of the same color.
function collect(grid,shape,color,limit,visit){
 const queued=new Set(),seeds=[]
 for(let i=0;i<grid.length;i++){
  if(grid[i]!==color)continue
  const neighbors=shape.adjacent[i]
  if(neighbors.length<4||neighbors.some(n=>grid[n]===EMPTY))seeds.push(i)
 }
 let count=0
 for(let s=seeds.length-1;s>=0&&count<limit;s--){
  if(queued.has(seeds[s]))continue
  const patch=[seeds[s]]
  queued.add(seeds[s])
  for(let k=0;k<patch.length&&count<limit;k++){
   const i=patch[k]
   visit?.(i)
   grid[i]=EMPTY
   count++
   for(const n of shape.adjacent[i])if(grid[n]===color&&!queued.has(n)){
    queued.add(n)
    patch.push(n)
   }
  }
 }
 return count
}

// Deal a valid clearing sequence without reordering any column.
// Seed zero replays the original fixed-capacity saves exactly.
export function plan(chart,seed=chart.pattern||1,keep=null){
 let rng=seed
 function quota(max){
  if(!seed)return max
  rng=(Math.imul(rng,1664525)+1013904223)>>>0
  const low=Math.ceil(max*.55),high=Math.min(32,Math.ceil(max*1.3))
  return low+Math.floor(rng/4294967296*(high-low+1))
 }
 const {w,h,cells}=chart,shape=geometry(w,h),grid=cells.slice()
 const lanes=Array.from({length:keep?4:LANES},()=>[])
 const group=keep||new Set(cells).size>=LANES
 const capacity=Math.max(8,Math.min(32,Math.ceil(cells.length/24)))
 let remaining=grid.length,order=0,last=-1
 while(remaining){
  const exposed=new Map()
  grid.forEach((c,i)=>{
   const neighbors=shape.adjacent[i]
   if(c!==EMPTY&&(neighbors.length<4||neighbors.some(n=>grid[n]===EMPTY)))
    exposed.set(c,(exposed.get(c)||0)+1)
  })
  let color,score=-1
  for(const [c,n] of exposed){
   const weight=c===last&&exposed.size>1?0:n
   if(weight>score){score=weight;color=c}
  }
  const count=collect(grid,shape,color,quota(capacity))
  if(!count)throw Error('无法生成关卡')
  // Group early repeats before balancing the queues.
  const unused=lanes.find(l=>!l.length)
  const same=group&&lanes.find(l=>l.at(-1)?.color===color)
  const short=lanes.reduce((a,b)=>a.length<=b.length?a:b)
  const lane=same&&(unused||same.length<short.length+2)?same:unused||short
  lane.push({color,count,order:order++,port:lanes.indexOf(lane)})
  remaining-=count
  last=color
 }
 // Preserve played boxes and the current row of a four-column save.
 if(keep){
  const extra=lanes.flatMap((l,i)=>l.splice(keep[i]+1,Math.ceil((l.length-keep[i]-1)/LANES)))
  for(const b of extra)b.port=4
  lanes.push(extra.sort((a,b)=>a.order-b.order))
 }
 return {...chart,shape,lanes,seed,keep}
}

export function start(level){
 return {grid:level.cells.slice(),heads:Array(LANES).fill(0),waiting:[],moved:0,history:[]}
}

export function front(level,state,i,offset=0){
 return level.lanes[i]?.[state.heads[i]+offset]
}

export function dispatch(level,state,lane){
 const box=front(level,state,lane)
 if(!Number.isInteger(lane)||!box||state.waiting.length>=SLOTS||state.moved===state.grid.length)
  throw Error('当前无法派出这支蚁队')
 const next={grid:state.grid.slice(),heads:state.heads.slice(),moved:state.moved,
  history:[...state.history,lane],waiting:[...state.waiting.map(b=>({...b})),{...box}]}
 next.heads[lane]++
 const taken=[],deliveries=[]
 let changed
 do{
  changed=false
  for(const b of next.waiting){
   const n=collect(next.grid,level.shape,b.color,b.count,i=>{
    taken.push(i)
    deliveries.push(b.order)
   })
   b.count-=n
   if(n)changed=true
  }
  next.waiting=next.waiting.filter(b=>b.count)
 }while(changed&&next.waiting.length)
 next.moved+=taken.length
 return {next,taken,deliveries}
}

export function replay(level,history){
 if(!Array.isArray(history)||history.length>level.cells.length)throw Error('存档格式有误')
 return history.reduce((state,lane)=>dispatch(level,state,lane).next,start(level))
}

// Prefer a fillable box in the generated solution order.
export function hint(level,state){
 if(state.waiting.length===SLOTS||state.moved===state.grid.length)return null
 const options=level.lanes.map((_,i)=>i).filter(i=>front(level,state,i))
 options.sort((a,b)=>front(level,state,a).order-front(level,state,b).order)
 return options.find(i=>dispatch(level,state,i).next.waiting.length<=state.waiting.length)??options[0]
}

// The outer lane and vacated cells are walkable from each port.
export function trails(level,state,taken,port=0){
 const {w,h}=level,stride=w+2,len=stride*(h+2)
 const square=i=>(1+Math.floor(i/w))*stride+i%w+1
 const blocked=new Uint8Array(len),parent=new Int32Array(len),queue=new Int32Array(len)
 state.grid.forEach((c,i)=>{blocked[square(i)]=c!==EMPTY})
 const base=(h+1)*stride+1+Math.floor((port+.5)*w/LANES)
 return taken.map(i=>{
  const goal=square(i)
  blocked[goal]=0
  parent.fill(-1)
  parent[base]=base
  queue[0]=base
  let end=1
  for(let k=0;k<end&&parent[goal]<0;k++){
   const pos=queue[k]
   for(const n of [pos-stride,pos-1,pos+1,pos+stride]){
    if(parent[n]!==-1||blocked[n]||Math.abs(n%stride-pos%stride)>1)continue
    parent[n]=pos
    queue[end++]=n
   }
  }
  if(parent[goal]<0)throw Error('没有可走的搬运路线')
  const path=[]
  for(let n=goal;;n=parent[n]){
   path.push([n%stride-1,Math.floor(n/stride)-1])
   if(n===base)break
  }
  return path.reverse()
 })
}
