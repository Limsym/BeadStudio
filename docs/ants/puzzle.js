// Save the seed and column history to replay a board.
export const LANES=5
const EMPTY=255

export function flatten(art,board){
 const {w,h,layers}=board
 if(art.format!=='bead-art-1'||!Number.isInteger(w)||!Number.isInteger(h)||
    w<8||h<8||w>224||h>224||!Array.isArray(layers)||!layers.length||layers.length>32||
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
 return {adjacent,classic:Math.max(w,h)<=48}
}

// Only cells on the outer edge or beside a hole are eligible. A removal
// changes the frontier of at most four neighbours, regardless of chart size.
function expose(edge,grid,i){
 const c=grid[i]
 if(c===EMPTY)return
 if(!edge.has(c))edge.set(c,new Set())
 edge.get(c).add(i)
}
function frontier(shape,grid){
 const edge=new Map()
 shape.adjacent.forEach((ns,i)=>{if(ns.length<4)expose(edge,grid,i)})
 return edge
}

function collect(grid,shape,edge,color,limit,visit){
 const seeds=edge.get(color)
 if(!seeds)return 0
 // The old deals always scanned seeds from bottom right to top left.
 const order=shape.classic?[...seeds].sort((a,b)=>b-a):seeds
 let count=0
 for(const seed of order){
  if(grid[seed]===EMPTY)continue
  const patch=new Set([seed])
  for(const i of patch){
   visit?.(i)
   grid[i]=EMPTY
   seeds.delete(i)
   for(const n of shape.adjacent[i]){
    expose(edge,grid,n)
    if(grid[n]===color)patch.add(n)
   }
   if(++count===limit)break
  }
  if(count===limit)break
 }
 if(!seeds.size)edge.delete(color)
 return count
}

// Deal a valid clearing sequence without reordering any column.
// Seed zero replays the original fixed-capacity saves exactly.
export function plan(chart,seed=chart.pattern||1,keep=null,limit=32){
 if(!Number.isInteger(limit)||limit<1||limit>256)throw Error('每盒上限有误')
 let rng=seed
 function quota(max){
  if(!seed||limit>32&&!order)return max
  rng=(Math.imul(rng,1664525)+1013904223)>>>0
  const low=Math.ceil(max*.55),high=Math.min(limit,Math.ceil(max*1.3))
  return low+Math.floor(rng/4294967296*(high-low+1))
 }
 const {w,h,cells}=chart,shape=geometry(w,h),grid=cells.slice()
 const lanes=Array.from({length:keep?4:LANES},()=>[])
 const group=keep||new Set(cells).size>=LANES
 const capacity=limit>32?limit:Math.min(limit,Math.max(8,Math.ceil(cells.length/24)))
 const edge=frontier(shape,grid)
 let remaining=grid.length,order=0,last=-1
 while(remaining){
  let color,score=-1,first=Infinity
  for(const [c,indices] of edge){
   const weight=c===last&&edge.size>1?0:indices.size
   // Keep tie-breaking stable for all pre-expansion saves.
   const index=shape.classic?Math.min(...indices):0
   if(weight>score||weight===score&&index<first){score=weight;color=c;first=index}
  }
  const count=collect(grid,shape,edge,color,quota(capacity))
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
 return {...chart,shape,lanes,seed,keep,limit}
}

export function start(level){
 return {grid:level.cells.slice(),edge:frontier(level.shape,level.cells),heads:Array(LANES).fill(0),waiting:[],moved:0,history:[]}
}

export function front(level,state,i,offset=0){
 return level.lanes[i]?.[state.heads[i]+offset]
}

function free(state,i){
 return !state.waiting.some(b=>b.port===i)
}

export function stalled(level,state){
 return state.moved<state.grid.length&&!level.lanes.some((_,i)=>free(state,i)&&front(level,state,i))
}

export function dispatch(level,state,lane){
 if(!free(state,lane))throw Error('这队还没搬完')
 return applyBox(level,state,lane)
}

function applyBox(level,state,lane,inPlace=false){
 const box=front(level,state,lane)
 if(!Number.isInteger(lane)||!box||state.moved===state.grid.length)
  throw Error('当前无法派出这支蚁队')
 const next=inPlace?state:{
  grid:state.grid.slice(),heads:state.heads.slice(),moved:state.moved,
  edge:new Map(Array.from(state.edge,([c,indices])=>[c,new Set(indices)])),
  history:state.history.slice(),waiting:state.waiting.map(b=>({...b}))
 }
 next.history.push(lane)
 next.waiting.push({...box})
 next.heads[lane]++
 const taken=[],deliveries=[]
 let changed
 do{
  changed=false
  for(const b of next.waiting){
   const n=collect(next.grid,level.shape,next.edge,b.color,b.count,i=>{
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
 // Older histories may have assigned a second box to a waiting column.
 return history.reduce((state,lane)=>applyBox(level,state,lane,true).next,start(level))
}

// Prefer a fillable box in the generated solution order.
export function hint(level,state){
 const options=level.lanes.map((_,i)=>i).filter(i=>free(state,i)&&front(level,state,i))
 options.sort((a,b)=>front(level,state,a).order-front(level,state,b).order)
 return options.find(i=>dispatch(level,state,i).next.waiting.length<=state.waiting.length)??options[0]??null
}
