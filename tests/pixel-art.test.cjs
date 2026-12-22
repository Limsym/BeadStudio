const test=require('node:test')
const assert=require('node:assert/strict')
const {tidyGrid,sampleCells}=require('../docs/程序/pixel-art.js')
const rgba=colors=>Uint8ClampedArray.from(colors.flatMap(c=>[...c,255]))
const dark=[16,16,24],light=[248,248,248],warm=[255,202,57]

test('source colours win over a false grey edge, even with an antialiased centre',()=>{
 const samples=rgba([dark,dark,light,dark,[130,130,130],light,dark,dark,light])
 assert.deepEqual(sampleCells(1,1,samples,3),rgba([dark]))
})

test('a thin diagonal survives, smooth ramps keep their middle and fine checks blend',()=>{
 const diagonal=Array.from({length:25},(_,i)=>i%6===0?light:dark)
 assert.deepEqual(sampleCells(1,1,rgba(diagonal),5),rgba([light]))
 const ramp=rgba(Array.from({length:9},(_,i)=>[i*30,i*30,i*30]))
 assert.deepEqual(sampleCells(1,1,ramp,3),rgba([[120,120,120]]))
 const checks=rgba([light,dark,warm,dark,warm,light,warm,light,dark])
 assert.deepEqual(sampleCells(1,1,checks,3),rgba([[173,155,110]]))
})

test('a two-by-two source patch never reads through a row into the next cell',()=>{
 const source=rgba([light,dark,warm,warm,dark,dark,warm,dark])
 assert.deepEqual(sampleCells(2,1,source,2),rgba([dark,warm]))
})

test('textured cells consider the whole patch and the contrast against neighbouring cells',()=>{
 const grey=v=>[v,v,v]
 // The centre is the brightest fleck. The representative greys stay
 // near the mean, with a lighter choice against dark neighbours.
 const values=[70,80,90,100,175,105,110,120,130]
 function samples(bg){
  const rows=[]
  for(let y=0;y<3;y++)rows.push(bg,bg,bg,...values.slice(3*y,3*y+3),bg,bg,bg)
  return sampleCells(3,1,rgba(rows.map(grey)),3)
 }
 const a=samples(10),b=samples(240)
 assert.ok(a[4]>b[4]&&a[4]<175&&b[4]>70)
 assert.ok(values.includes(a[4])&&values.includes(b[4]))
 assert.deepEqual([a[0],a[8],b[0],b[8]],[10,10,240,240])
})

test('only a bead with support from its neighbours changes, without row wrapping or in-place cascades',()=>{
 const palette=[dark,[20,20,28],warm]
 const grid=Uint8Array.of(
  0,0,0,0,1,
  1,0,0,0,0,
  0,0,2,0,0,
  0,1,0,0,0,
  0,0,1,0,0
 )
 const original=grid.slice()
 const corrected=tidyGrid(5,5,grid,palette,rgba(Array.from(grid,c=>palette[c])))
 assert.deepEqual(grid,original)
 assert.deepEqual(corrected,Uint8Array.of(
  0,0,0,0,0,
  0,0,0,0,0,
  0,0,2,0,0,
  0,1,0,0,0,
  0,0,1,0,0
 ))
 const corner=Uint8Array.of(1,0,2,0)
 assert.deepEqual(tidyGrid(2,2,corner,palette),Uint8Array.of(0,0,2,0))
 const noSupport=Uint8Array.of(1,0,2,3)
 assert.deepEqual(tidyGrid(2,2,noSupport,[...palette,[24,24,32]]),noSupport)
})

test('the source breaks near ties without flattening a deliberately contrasting dot',()=>{
 const palette=[[100,100,100],[134,134,134]]
 const grid=Uint8Array.of(0,0,0,0,1,0,0,0,0)
 const source=rgba(Array.from(grid,c=>palette[c]))
 assert.equal(tidyGrid(3,3,grid,palette,source)[4],1)
 source.set([118,118,118],16)
 assert.equal(tidyGrid(3,3,grid,palette,source)[4],0)
})

test('the two halo badges keep distinct eye dots, a curved marking and four star centres',()=>{
 const {boards}=require('../docs/作品/DeepSeek-向深处见微光.bead.json')
 for(const [w,x,y,side,stars] of [
  [48,25,23,1,[[5,10],[39,9],[4,21],[43,20]]],
  [64,33,30,2,[[7,13],[52,12],[6,28],[57,26]]]
 ]){
  const {layers,route,retouchedFrom}=boards.find(b=>b.w===w)
  const grid=Buffer.from(layers[0],'base64'),old=Buffer.from(retouchedFrom,'base64')
  assert.equal(grid.length,old.length)
  assert.equal(grid.filter(c=>c===30).length,4)
  for(const [sx,sy] of stars){
   const i=sy*w+sx
   assert.equal(grid[i],30)
   for(const d of [-w,w,-1,1])assert.equal(grid[i+d],28)
  }
  const eye=y*w+x
  for(let dy=-1;dy<=side;dy++)for(let dx=-1;dx<=side;dx++){
   assert.equal(grid[eye+dy*w+dx]===9,dx>=0&&dx<side&&dy>=0&&dy<side)
  }
  assert.equal(grid[eye+side+1],9)
  assert.ok(route.some(([code,name,start])=>name.includes('眼睛')&&start===eye))
  assert.ok(route.every(([,name])=>!name.includes('字')))
  // The isolated pixels in a halo should be few. Do not penalize a
  // deliberate single-cell star, pupil or flower on unrelated charts.
  function isolated(data){
   let count=0
   for(let j=1;j<w-1;j++)for(let k=1;k<w-1;k++){
    const i=j*w+k
    if([-w-1,-w,-w+1,-1,1,w-1,w,w+1].every(d=>data[i+d]!==data[i]))count++
   }
   return count
  }
  assert.ok(isolated(grid)<isolated(old)/2)
 }
})
