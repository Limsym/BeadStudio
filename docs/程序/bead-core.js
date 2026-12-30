// Shared by the classic web scripts and the WeChat bundle. The mini program
// build copies this file verbatim. Keep platform APIs and view state outside.
const BeadCore = (() => {
'use strict'

// The same twelve-cell mark is stamped onto charts, posters and app icons.
function gardenMark(ctx,x,y,unit) {
 const colors={o:'#fa8748',s:'#e96137',y:'#ffca59',c:'#fff7cb',g:'#106b61',m:'#38a78a'}
 const rows=[
  '....oooo....',
  '....oooo....',
  '.ooooyyoooo.',
  '.oooyccyooo.',
  '.sooyccyoos.',
  '.ssooyyooss.',
  '....ssss....',
  'mmm.ssss.ggg',
  'mmmm.gg.gggg',
  '.mmmmgggggg.',
  '..gggggggg..',
  '.....gg.....'
 ]
 rows.forEach((row,j)=>{
  for(let i=0;i<row.length;i++)if(colors[row[i]]){
   ctx.fillStyle=colors[row[i]]
   ctx.fillRect(x+i*unit,y+j*unit,unit,unit)
  }
 })
}

const whale16Eye=8*16+7
function whale16Axis(code,x,y,w){
 // Short horizontal steps round off the forehead, jaw and lower fin.
 if(code==='C')return x>=12&&y>=5&&y<13?w:1
 if(code==='07'||code==='08'&&y===3||code==='09'&&y>=12)return 1
 return w
}
function whale16Region(i){
 const w=16
 const x=i%w,y=Math.floor(i/w)
 if(y<3||y===3&&x>=13)return 'sky'
 if(y>=14)return 'floor'
 if(x>=12||y===13&&x>=8)return 'right'
 return x<8?'belly':'centre'
}
// The 48-cell halo has a break by the flukes and a wider opening
// at the whale's head. Traverse the inner arc from the head, then
// return along the outer arc. The solid outer rim has just one lap.
function haloBand(code){
 return ['S','Q','M','G'].includes(code)
}
function haloPosition([i,j]){
 const w=48
 const x=(i%w+j%w-w+1)/2,y=(Math.floor(i/w)+Math.floor(j/w)-w+1)/2
 const inner=x*x+y*y<18*18
 const turn=(Math.atan2(y,x)+Math.PI)/(2*Math.PI)
 return inner?turn:2-turn
}
function haloNext(runs,from){
 const start=haloPosition(from)
 let best=null,distance=Infinity
 for(const run of runs){
  const delta=(haloPosition(run)-start+2)%2
  if(delta<distance){best=run;distance=delta}
 }
 return best
}
function badge48Next(runs,from,code){
 const w=48
 if(haloBand(code)||code==='C')return haloNext(runs,from)
 // The bright arcs share beads with the whale and stars. Finish each
 // motif before jumping to the next one of the same material.
 if(runs.length&&['Z','02','03'].includes(code)){
  const part=([i])=>{
   const x=i%w,y=Math.floor(i/w)
   if(code==='Z')return x<21?0:x>=36||y>=35?2:1
   if(code==='03')return x<10?2:x>=42||y<=11?0:1
   return x<10&&y<25?1:x<25?0:2
  }
  const group=Math.min(...runs.map(part))
  runs=runs.filter(r=>part(r)===group)
 }
 return nearestRun(runs,from,w)
}
function whaleRuns(w,d,m,sel,code,left,top,right,bottom,skip){
 if(w===48&&!haloBand(code)&&!['07','C'].includes(code))return null
 const background=code==='C',runs=[]
 const open=i=>d[i]===sel&&!m[i]&&!skip?.[i]
 // Below the tail, the outer edge spans rows 10–28. If the player has
 // traced it first, keep three edge columns and sweep the interior in rows.
 let rightBand=29
 if(w===32&&background)for(let y=9;y<28;y++){
  if(open(y*w+w-1)){rightBand=24;break}
 }
 function axis(x,y){
  if(w===48){
   if(code==='07')return x<11?w:1
   return Math.abs(x-23.5)>Math.abs(y-23.5)?w:1
  }
  if(w===16)return whale16Axis(code,x,y,w)
  if(!background)return w
  return y>=8&&y<28&&(x<2||x>=rightBand)?w:1
 }
 for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
  const i=y*w+x
  if(!open(i))continue
  const step=axis(x,y),dx=step===1?1:0,dy=1-dx
  if(x-dx>=left&&y-dy>=top&&axis(x-dx,y-dy)===step&&open(i-step))continue
  let j=i
  for(let u=x+dx,v=y+dy;u<right&&v<bottom&&axis(u,v)===step&&open(j+step);u+=dx,v+=dy)j+=step
  runs.push([i,j])
 }
 return runs
}
function whaleNext(runs,from,w,code){
 if(w===48)return badge48Next(runs,from,code)
 const [a,b]=from
 if(code==='C'){
  if(w===16){
   // Follow the current pocket of background. The eye is the last
   // suggestion, but the player may still place it or skip to it with N.
   if(runs.length>1)runs=runs.filter(([i])=>i!==whale16Eye)
   const region=whale16Region(a),local=runs.filter(([i])=>whale16Region(i)===region)
   if(local.length)runs=local
  }
  // Edge distance makes every fragment below a long row equally close.
  // Follow aligned rows across the open background before changing sides.
  const x=a%w+b%w,y=Math.floor(a/w)+Math.floor(b/w)
  let best=null,distance=Infinity
  for(const run of runs){
   const [i,j]=run
   const gap=Math.hypot(i%w+j%w-x,Math.floor(i/w)+Math.floor(j/w)-y)
   if(gap<distance){best=run;distance=gap}
  }
  return best
 }
 // At a fork in the tail, two short runs can both touch the last column.
 // Finish the longer parallel stroke before the isolated tip.
 if(a!==b&&a%w===b%w){
  const adjacent=runs.filter(([i,j])=>Math.abs(i%w-a%w)===1&&
   Math.floor(i/w)>=Math.floor(a/w)&&Math.floor(j/w)<=Math.floor(b/w))
  if(adjacent.length>1)return adjacent.reduce((p,q)=>p[1]-p[0]>=q[1]-q[0]?p:q)
 }
 return nearestRun(runs,from,w)
}

// On the starter's small field reserve long strokes first so
// approaching a ponytail from the side won't slice it into short rows.
// Rebuild from real gaps after freehand edits, viewport changes or N skips.
function mintRuns(w,d,m,sel,left,top,right,bottom,skip){
 const open=d.map((c,i)=>c===sel&&!m[i]&&!skip?.[i]&&i%w>=left&&i%w<right&&
  Math.floor(i/w)>=top&&Math.floor(i/w)<bottom)
 const runs=[]
 while(true){
  let best=null,length=1
  for(const step of [1,w]){
   for(let i=0;i<open.length;i++){
    if(!open[i]||open[i-step]&&(step===w||i%w))continue
    let j=i
    while(open[j+step]&&(step===w||j%w<w-1))j+=step
    const n=(j-i)/step+1
    if(n>length){best=[i,j];length=n}
   }
  }
  if(!best)break
  runs.push(best)
  const step=best[0]%w===best[1]%w?w:1
  for(let i=best[0];i<=best[1];i+=step)open[i]=0
 }
 open.forEach((v,i)=>{if(v)runs.push([i,i])})
 return runs
}
// A nearby hair ornament is closer than the other eye. Keep a pair or
// a lock of hair together, even when already placed beads divide it.
function mintPart(i,code){
 const w=17
 const x=i%w+1,y=Math.floor(i/w)+1
 if(code==='A'&&(x===7||x===11)&&(y===8||y===9))return '眼睛'
 if(code!=='C'||y>=13)return ''
 return x<=3?'左马尾':x>=15?'右马尾':'刘海'
}
function mintGroup(runs,from,code){
  const part=mintPart(from[0],code)
  if(part){
   const same=runs.filter(r=>mintPart(r[0],code)===part)
   if(same.length)runs=same
   else if(part.endsWith('马尾')){
    const other=runs.filter(r=>mintPart(r[0],code).endsWith('马尾'))
    if(other.length)runs=other
   }
  }
  return runs
}

function mintRecipe(codes,w) {
 return [
  ['C','刘海与双马尾',[[2,6]]],
  ['A','眼睛与发饰',[[8,7],[8,11]]],
  ['E','脸颊与额头',[[11,9]]],
  ['B','勾勒发丝',[[4,1]]],
  ['D','发丝高光',[[3,8]]],
  ['F','腮红与微笑',[[10,6]]],
  ['G','铺好背景',[[1,1]]]
 ].map(([code,name,points])=>({
  color:codes.indexOf(code),name,starts:points.map(([y,x])=>(y-1)*w+x-1)
 }))
}
function recipe(route, codes, grid, colorCount) {
 if(!Array.isArray(route)||route.length!==colorCount)return null
 const seen=new Set(),steps=[]
 for(const item of route){
  if(!Array.isArray(item))return null
  const [code,name,start]=item,color=codes.indexOf(code)
  if(color<0||seen.has(color)||typeof name!=='string'||!name.trim()||name.length>12||
     !Number.isInteger(start)||grid[start]!==color)return null
  steps.push({color,name,starts:[start]})
  seen.add(color)
 }
 return steps
}

// Route labels are presentation only. The palette indices in saves never move.
function numbers(enabled, steps) {
 if(!enabled||!steps)return null
 const result={}
 steps.forEach(({color},i)=>{result[color]=String(i+1).padStart(2,'0')})
 return result
}
function colorOrder(steps, totals, first) {
 if(steps)return steps.map(step=>step.color)
 return Array.from(totals.keys()).filter(i=>totals[i])
  .sort((a,b)=>(b===first)-(a===first)||totals[b]-totals[a]||a-b)
}
function pick(order, counts) {
 const color=order.find(c=>counts[c]>0)
 return color===undefined?order[0]:color
}
function cycle(order, counts, color, delta) {
 const colors=order.filter(c=>counts[c]>0)
 if(!colors.length)return -1
 return colors[(colors.indexOf(color)+delta+colors.length)%colors.length]
}

// One flat save mask. Each projection exposes only its own cells and colors.
function partition(grid, codes, route, parts, owners) {
 const lessons=parts&&parts.lessons
 if(!Array.isArray(lessons)||lessons.length<2||lessons.length>32||
    owners.length!==grid.length||!owners.every(s=>s>=1&&s<=lessons.length))throw Error('分层格位有误')
 const colors=Array.isArray(route)?route.filter(Array.isArray).map(item=>codes.indexOf(item[0])):[]
 const order=Array.from(new Set(colors.concat(codes.map((_,i)=>i))))
 const layers=[null,...lessons.map(()=>new Uint8Array(grid.length).fill(255))]
 owners.forEach((s,i)=>{layers[s][i]=grid[i]})
 const orders=[[],...lessons.map((row,i)=>{
  if(!Array.isArray(row)||typeof row[0]!=='string'||!row[0].trim()||row[0].length>32||
     typeof row[1]!=='string'||!row[1].trim()||row[1].length>400||!Number.isInteger(row[3])||
     owners[row[3]]!==i+1||codes[grid[row[3]]]!==row[2])throw Error('分层起点或提示有误')
  const first=codes.indexOf(row[2]),used=new Set(layers[i+1])
  return [first,...order.filter(c=>c!==first&&used.has(c))]
 })]
 return {layers,orders}
}
function shouldUseParts(parts, choice) {
 return !!parts && choice === true
}
function openPart(layers, step, bits, wrong) {
 if(Number.isInteger(step)&&step>=1&&step<layers.length)return step
 if(!bits)return 1
 const start=layers.findIndex((layer,s)=>s&&layer.some((c,i)=>c!==255&&(!bits[i]||wrong.has(i))))
 return start<1?layers.length-1:start
}
function nextLayer(part, count, unfinished) {
 for(let i=1;i<count;i++){
  const s=(part+i-1)%count+1
  if(unfinished(s))return s
 }
 return 0
}
function contains(w,run,k) {
 return k>=run[0]&&k<=run[1]&&(run[1]===run[0]||run[0]%w!==run[1]%w||(k-run[0])%w===0)
}
function runPosition(w,[i,j],compact=false,sep=' '){
 const range=(a,b)=>a===b?a+1:(a+1)+'–'+(b+1)
 const rows=range(Math.floor(i/w),Math.floor(j/w)),cols=range(i%w,j%w)
 return compact?rows+'行 '+cols+'列':rows+' 行'+sep+cols+' 列'
}
function opening(runs, w, starts, partAnchor) {
 if(partAnchor!=null)return runs.find(r=>contains(w,r,partAnchor))||nearestRun(runs,[partAnchor,partAnchor],w)
 for(const i of starts){
  const run=runs.find(r=>contains(w,r,i))
  if(run)return run
 }
}
function progress(done,total) {
 const percent=total>0?Math.min(100,Math.floor(done*1000/total)/10):0
 return {done,total,percent,text:done>0&&percent===0?'<0.1%':percent+'%'}
}

// 255 is the empty slot. A wrong color is visible, but never counts as a match.
function setBead(grid,placed,wrong,i,c) {
 placed[i]=+(c===grid[i])
 if(c===255||placed[i])wrong.delete(i)
 else wrong.set(i,c)
}
function canDab(placed,wrong,i,brush,chosen) {
 if(brush===3)return !!placed[i]||wrong.has(i)
 return !placed[i]&&(brush!==0||wrong.get(i)!==chosen)
}
// A partition excludes cells owned by other steps. A wrong bead is still
// unfinished, so filling the color corrects it in the same undoable stroke.
function fillPending(layer,placed,selected,put){
 for(let i=0;i<layer.length;i++){
  const c=layer[i]
  if(c!==255&&!placed[i]&&(selected==null||c===selected))put(i,c)
 }
}
function runsIn(d,m,sel,w,left,top,right,bottom,skip){
 const runs=[]
 for(let y=top;y<bottom;y++){
  for(let x=left;x<right;x++){
   const i=x+y*w
   if(d[i]!==sel||m[i]||(skip&&skip[i]))continue
   let j=i
   while(x+1<right&&d[j+1]===sel&&!m[j+1]&&!(skip&&skip[j+1])){j++;x++}
   runs.push([i,j])
  }
 }
 return runs
}

// One extra pass over the remaining cells, even on the 128 × 192 board.
// A vertical stroke of n cells joins n-1 pairs, but removing those cells
// may break horizontal pairs. Keep it only when the total stroke count
// drops. A narrow post can be several columns thick: try its outer
// edge first to expose the next column. Reject a more costly partition.
function compactRuns(rows,w,length){
 const mask=new Uint8Array(length),widths=new Uint8Array(length),runs=[]
 for(const [a,b] of rows){
  mask.fill(1,a,b+1)
  widths.fill(b-a+1,a,b+1)
 }
 for(const [a,b] of rows)for(let i=a;i<=b;i++){
  if(mask[i-w]||!mask[i+w])continue
  const x=i%w
  // Two adjacent columns may only pay off together. Keep both ends
  // aligned so an overhanging crossbar (e.g. a sword) stays intact.
  let paired=x<w-1&&!mask[i-w+1]
  let end=i,cuts=0,area=0
  for(let j=i;mask[j];j+=w){
   if(x&&mask[j-1]===1)cuts++
   if(x<w-1&&mask[j+1]===1)cuts++
   if(widths[j]!==2||mask[j+1]!==1)paired=false
   area+=widths[j]
   end=j
  }
  const n=(end-i)/w+1
  const narrow=n>=5&&n>2*area/n&&cuts<=n+1
  if(n-1>cuts||narrow||paired&&n>=3&&!mask[end+w+1]){
   for(let j=i;j<=end;j+=w)mask[j]=2
   runs.push([i,end])
  }
 }
 if(!runs.length)return rows
 for(const [a,b] of rows)for(let i=a;i<=b;i++){
  if(mask[i]!==1)continue
  let j=i
  while(j<b&&mask[j+1]===1)j++
  runs.push([i,j]);i=j
 }
 // Row-major order keeps a fresh start and distance ties predictable.
 if(runs.length>=rows.length)return rows
 return runs.sort((a,b)=>a[0]-b[0])
}

// Measure edge to edge. Break ties along the row, then down.
function nearestRun(runs,from,width,cx,cy){
 const left=from?from[0]%width:cx-.5,right=from?from[1]%width:left
 const row=from?Math.floor(from[0]/width):cy-.5,bottom=from?Math.floor(from[1]/width):row
 let best=null,distance=Infinity,bias=Infinity,offset=Infinity
 for(const run of runs){
  const [i,j]=run,x=i%width,end=j%width
  const dy=Math.max(0,Math.floor(i/width)-bottom)-Math.max(0,row-Math.floor(j/width))
  const dx=Math.max(0,x-right,left-end),dist=dx*dx+dy*dy
  const order=dy===0?0:dy>0?1:2
  const shift=Math.abs(x+end-left-right)+(bottom===row?0:Math.abs(Math.floor(i/width)+Math.floor(j/width)-row-bottom))
  if(dist<distance||dist===distance&&(order<bias||order===bias&&shift<=offset)){
   best=run;distance=dist;bias=order;offset=shift
  }
 }
 return best
}

function fillRegion(d,w,i,mask,ids,blocked){
 const start=ids.length
 function add(j){mask[j]=1;ids.push(j)}
 add(i)
 for(let k=start;k<ids.length;k++){
  const v=ids[k]
  for(const j of [v-w,v+w,v%w?v-1:-1,v%w<w-1?v+1:-1]){
   if(d[j]===d[i]&&!blocked[j]&&!mask[j])add(j)
  }
 }
}

const mutedInk='#40524f'
function labelInk(paletteRGB,alpha){
 return paletteRGB.map(color=>{
  const rgb=color.map((v,i)=>{
   const c=Math.round(v*alpha+[251,251,247][i]*(1-alpha))/255
   return c<=.04045?c/12.92:((c+.055)/1.055)**2.4
  })
  const luminance=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]
  // Keep the regular ink above 4.5:1. On midtones choose black or white
  // against the actual composite, including the hint's paper backing.
  if(luminance>=.235)return '#171e21'
  return (luminance+.05)/.05>=1.05/(luminance+.05)?'#000':'#fff'
 })
}
const shadowRGB=[31,26,35]
function drawBead(g,c,x,y,size,colors,tones){
 // Draw once at the target sprite size so small beads keep a readable rim.
 g.save()
 g.translate(x+size/2,y+size/2);g.scale(size/72,size/72)
 function disk(r,fill){g.fillStyle=fill;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill()}
 function shade(x,y,u,v,stops){
  const gradient=g.createLinearGradient(x,y,u,v)
  for(const [pos,color] of stops)gradient.addColorStop(pos,color)
  return gradient
 }
 function tone(amount){
  return 'rgb('+tones[c].map((v,i)=>Math.round(v*amount+shadowRGB[i]*(1-amount))).join(',')+')'
 }
 disk(35.3,tone(.49))
 disk(34,colors[c])
 disk(34,shade(-18,-29,18,30,[[0,'#ffffff8f'],[.2,'#ffffff19'],[.53,'#ffffff00'],[.78,'#2d101710'],[1,'#230e237f']]))
 g.beginPath();g.arc(0,0,30,3.6,4.7)
 g.lineCap='round';g.lineWidth=2;g.strokeStyle='#ffffff42';g.stroke()
 disk(12,shade(-3,-10,3,11,[[0,'#20172f7a'],[.6,'#2c182623'],[1,'#ffffff8f']]))
 disk(9,tone(.25))
 disk(8,shade(0,-7,0,8,[[0,'#1717235f'],[1,'#ffffff10']]))
 g.restore()
}

const tile={placed:0,lower:128,hint:256,muted:384,chart:512,checked:640,ghost:768,paper:896,part:1024}
function paintTile(g,id,x,y,s,labels,height,stamps,style){
 const {pixel,paletteRGB,css,ink,hintInk,pixelInk,chartCode,beads}=style
 const c=id&127,kind=id-c
 if(kind===tile.paper){
  if(s>5){
   const k=Math.max(1,s*.1)
   g.fillStyle='#e0e5df';g.fillRect(x+(s-k)/2,y+(height-k)/2,k,k)
  }
  return
 }
 const tiny=s<5
 if(kind===tile.checked){
  // In a partly completed chart, small white gaps between hundreds of
  // circles would make a moiré pattern. Use a flat wash at full view.
  g.fillStyle=css[c]
  if(s<9){
   g.globalAlpha=.62;g.fillRect(x,y,s,height);g.globalAlpha=1
  }else{
   g.beginPath();g.arc(x+s/2,y+height/2,Math.min(s,height)*.46,0,Math.PI*2);g.fill()
  }
  if(labels){
   g.fillStyle=ink[c]
   g.fillText(chartCode(c),x+s/2,y+height*.53,s*.75)
  }
  return
 }
 if(kind===tile.placed||kind===tile.lower){
  if(kind===tile.lower)g.globalAlpha=.38
  if(tiny&&!pixel&&kind===tile.placed){
   // Fold the rim and soft light into the base colour of the four-pixel
   // sprite. A quieter glint and hole avoid stripes at fractional zoom.
   const tint=paletteRGB[c].map(v=>Math.round(v*.82+16))
   g.fillStyle='rgb('+tint.join(',')+')'
   g.globalAlpha=.65;g.fillRect(x,y,s,height);g.globalAlpha=1
   g.fillRect(x+s/4,y,s/2,height);g.fillRect(x,y+height/4,s,height/2)
   g.fillStyle='#ffffff22';g.fillRect(x+s/4,y,s/2,s*.1625)
   g.fillStyle='#160d252d';g.fillRect(x+s/4,y+height/4,s/2,height/2)
  }else if(pixel||tiny||kind===tile.lower&&!labels){
   g.fillStyle=css[c];g.fillRect(x,y,s,height)
  }else if(stamps||beads)g.drawImage(stamps?stamps.get(c):beads[c],x,y,s,height)
  else if(g.createLinearGradient)drawBead(g,c,x,y,s,css,paletteRGB)
  else{
   g.fillStyle=css[c];g.beginPath();g.arc(x+s/2,y+height/2,s*.48,0,Math.PI*2);g.fill()
   g.fillStyle='rgba(25,20,30,.58)';g.beginPath();g.arc(x+s/2,y+height/2,s*.13,0,Math.PI*2);g.fill()
  }
  g.globalAlpha=1
  return
 }
 const muted=kind===tile.muted||kind===tile.part,chart=kind===tile.chart,ghost=kind===tile.ghost
 const gap=s>=9?1:0
 g.globalAlpha=ghost?0.15:chart?1:kind===tile.part?0.37:muted?0.16:pixel?0.52:tiny?0.63:.77
 g.fillStyle=css[c]
 g.fillRect(x+gap,y+gap,s-2*gap,height-2*gap)
 g.globalAlpha=1
 if(kind===tile.hint){
  g.strokeStyle=gap?'#175e5c80':tiny?'#175e5c1a':'#175e5c38';g.lineWidth=gap?1:.5
  const inset=g.lineWidth/2
  g.strokeRect(x+inset,y+inset,s-2*inset,height-2*inset)
 }
 if(labels&&!ghost){
  g.fillStyle=muted?mutedInk:chart?ink[c]:pixel?pixelInk[c]:hintInk[c]
  g.fillText(chartCode(c),x+s/2,y+height*.53,s-3)
 }
}

return {gardenMark,labelInk,mutedInk,shadowRGB,drawBead,tile,paintTile,
 whale16Eye,whale16Region,haloPosition,haloBand,whaleRuns,whaleNext,mintRuns,mintPart,mintGroup,
 mintRecipe,recipe,numbers,colorOrder,pick,cycle,partition,shouldUseParts,openPart,nextLayer,
 contains,runPosition,opening,progress,canDab,setBead,runsIn,compactRuns,nearestRun,fillRegion,fillPending}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=BeadCore
