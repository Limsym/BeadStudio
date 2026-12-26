// Historical evidence for case 002. Compare with the frozen B2 artwork,
// so future changes to the live guide don't rewrite the 2026-12-26 replay.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const study=require('../docs/studies/aragorn-48/B2.bead.json')
const page=fs.readFileSync(path.join(__dirname,'../docs/studies/aragorn-48/routes.html'),'utf8')
const {pal,grid,plans}=JSON.parse(page.match(/<script id="routes" type="application\/json">([\s\S]*?)<\/script>/)[1])
const {w,h,layers}=study.boards[0]

test('both archived B2 routes cover the approved colours once in straight strokes',()=>{
 const expected=Array.from(Buffer.from(layers[0],'base64'),i=>'#'+study.palette[i][2])
 assert.deepEqual(grid.map(c=>pal[c]),expected)
 assert.equal(plans.length,2)
 for(const {ids,ends,starts} of plans){
  assert.deepEqual(ids.toSorted((a,b)=>a-b),Array.from({length:w*h},(_,i)=>i))
  assert.equal(ends.at(-1),ids.length)
  const changes=[]
  let from=0,last
  for(const [i,end] of ends.entries()){
   assert.ok(Number.isInteger(end)&&end>from)
   const first=ids[from],c=grid[first]
   if(c!==last)changes.push(i+1)
   const stride=end-from>1?ids[from+1]-first:1
   assert.ok(stride===w||stride===1&&first%w+end-from<=w)
   for(let j=from;j<end;j++){
    assert.equal(ids[j],first+(j-from)*stride)
    assert.equal(grid[ids[j]],c)
   }
   last=c;from=end
  }
  assert.deepEqual(changes,starts.map(([step])=>step))
  assert.equal(changes.length,pal.length)
 }
})

test('the B2 retrospective compares equal strokes and equal bead counts separately',()=>{
 assert.deepEqual(plans.map(p=>p.ends.length),[1067,1064])
 assert.deepEqual(plans.map(p=>p.ends[166]),[606,408])
 assert.deepEqual(plans.map(p=>p.ends.findIndex(n=>n>=1440)+1),[559,607])
 const eyes=[24,25,31,32].map(x=>21*w+x)
 assert.deepEqual(plans.map(({ids,ends})=>{
  const lastEye=Math.max(...eyes.map(cell=>ids.indexOf(cell)))
  return ends.findIndex(end=>end>lastEye)+1
 }),[55,110])
})
