// Artwork-specific lessons. Group the available swatches by subject rather
// than quantity. A size can omit small highlights or add an edge colour.
const seasideLessons=[null,
 [['晚霞','C6'],['海面','B6 B1 B2 E3'],['云层','C5 C4 C3 C2 C1 B4 B3 B5'],['余光','D6 D7 D1 E7']],
 [['屋檐与立柱','A3 A1'],['电线与站台','A4 A5 A6'],['暖色倒影','D1 D2 D3 D4 D5 B1 B6 E7'],['夕照','C5 C6 C4 D6']],
 [['马尾底色','E4 E3'],['发束暗面','E2 E1 B6 B1 B2 B3 B5 A2 A3 A4'],['发丝亮面','E5 E7'],['金色轮廓','D5 D4 D3 C2 C3 C4 C5 C6 D6']],
 [['肩与手臂','D4 D3 D2 D1 D5 A6 A5'],['袖套','A2 A1 A3 A4'],['衣褶','B1 B2 B3 B6 C1'],['衣缘反光','C5 C6 D6'],['领带与滚边','E4 E3 E2 E1 E5']],
 [['上睫毛','A1'],['眼睛与眉线','E1 E2 E6 A3 A2 B6 B1 B2 B3 B5'],['脸颊与嘴角','D4 D5 D3 D2 D1 C1 C2 A6 A5 A4'],['鬓发','E3 E4 E5 E7'],['眼中微光','C6 D6 D7']],
 [['霓虹粉饰条','F2'],['耳机与发饰','A2 A1 A3 A4'],['边缘反光','D1 D4 D5 A5 A6 C3 C5 C6 E1 E2 E4 B6']],
 [['头顶与刘海','E4'],['发束间隙','E2 E1 E3 B6 B1 A1 A2 A3 A4'],['发梢','E5 E7 B5 F2 D1 D2 D4 A6'],['夕光','C2 C3 C6 D5 D6']],
 [['眼中高光','D7'],['金色轮廓','D6 C6 C5 D4 D5 A2 A3 A5 B1 B3 D1'],['细发暗线','E1 E2 B6'],['飞散的发丝','E3 E4 E5 E7']]
]
function seasideBoard(){
 return workID==='miku-seaside@1'&&N===8&&[64,96,128].includes(w)&&h*2===w*3
}
function seasideGroups(s){
 const groups=seasideLessons[s].map(([name,codes])=>({
  name,colors:codes.split(' ').map(code=>P.findIndex(c=>c[0]===code)).filter(c=>nums[s][c])
 })).filter(group=>group.colors.length)
 // Fall back gracefully if a chart has additional edge shades.
 const included=new Set(groups.flatMap(group=>group.colors))
 const extra=P.map((_,c)=>c).filter(c=>nums[s][c]&&!included.has(c))
 if(extra.length)groups.push({name:'细节',colors:extra})
 return groups
}
let seasidePlan=null,coveredMarks=null,seasideOwner=null
let wholeSea=false
function wholeByDefault(saved){return !saved||saved.workspace?.wholeSea===true}
// Keep every hidden layer in its original bit position. The single editable
// layer is a view of the topmost bead at each cell, never a new chart.
function mergeVisibleSea(){
 const shown=new Uint8Array(w*h),errors=new Map()
 seasideOwner.forEach((owner,i)=>{
  shown[i]=marks[owner][i]
  if(mistakes[owner].has(i))errors.set(i,mistakes[owner].get(i))
 })
 marks=[null,shown];mistakes=[new Map(),errors]
 N=1;layers=[null,finalGrid]
 lessons=[[],['整幅拼制','按成品的可见颜色拼，每格拼一次。','']]
}
function changeWholeSea(history){
 if(!(wholeSea||seasideBoard())||op||touches.size||navigating!==null)return
 const saved=snapshot(),viewMode=mode,full=expanded
 const previous={merge:true,wholeSea,visible:!!coveredMarks,stage:st}
 if(!history){
  historyBack.push(previous)
  if(historyBack.length>300)historyBack.shift()
  forward=[]
 }
 const dest=history||{wholeSea:!wholeSea,visible:!wholeSea,stage:1}
 saved.stage=dest.stage
 saved.workspace={...saved.workspace,wholeSea:dest.wholeSea,visibleOnly:dest.visible,solo:false,
  painting:mode>=2||!!drawingView,focus:null,outside:null,route:null,sel:-1}
 if(history)Object.assign(history,previous)
 load(ART.boards.findIndex(b=>sizeID(b)===key),saved,true)
 setMode(viewMode)
 if(full)setExpanded(true)
 if(mode===3&&guide&&(tool===0||tool===2))suggestTarget()
 invalidatePaintedView();ui();save()
 boardNote(wholeSea?'整幅拼制 · 底层进度保留':'逐层叠画 · 已恢复各层进度')
}
$('wholeSea').onclick=()=>changeWholeSea()
// Each position in this eight-layer work fits in one save byte. Keep
// covered progress separate, so editing the exposed cells cannot erase it.
function projectSeaside(bits){
 const covered=new Uint8Array(w*h),owner=new Uint8Array(w*h)
 for(let i=0;i<covered.length;i++){
  let top=N
  while(top>1&&layers[top][i]===255)top--
  owner[i]=layers[top][i]===255?0:top
  for(let s=1;s<top;s++)layers[s][i]=255
  covered[i]=(bits?.[i]||0)&~(1<<(top-1))
 }
 seasideOwner=owner
 return covered
}
// A concise cell hidden on this layer belongs to a later layer when its
// number is greater than the current one. Lower owners are earlier layers.
function reservedOwner(i){
 if(partOwner)return partOwner[i]>st?partOwner[i]:0
 return coveredMarks&&seasideOwner&&d[i]===255&&seasideOwner[i]>st?seasideOwner[i]:0
}
function reservedHint(i){
 const owner=reservedOwner(i)
 return owner?'留给第 '+owner+' 层「'+lessons[owner][0]+'」':''
}
function visibleProgress(board,saved,includeWrong=false){
 const layers=board.layers.map(decode),bits=decode(saved.placed)
 const errors=new Map(saved.offColor)
 let n=0
 for(let i=0;i<bits.length;i++){
  const top=layers.findLastIndex(layer=>layer[i]!==255)
  if(bits[i]&(1<<top)&&(includeWrong||!errors.has(top*bits.length+i)))n++
 }
 return n
}
function changeProjection(record=true){
 if(!seasideBoard()||op||touches.size||navigating!==null)return
 const prior=snapshot(),viewMode=mode,full=expanded,oldTotal=total
 const oldSel=sel
 const oldFocus=focus?focus.join():outsideTarget?outsideTarget.join():''
 if(record){
  historyBack.push({projection:true})
  if(historyBack.length>300)historyBack.shift()
  forward=[]
 }
 prior.workspace.visibleOnly=!coveredMarks
 // A blueprint with no marks still owns a camera. Rehydrate it before
 // restoring the user's tab, including when parked behind the reference.
 if(viewMode>=2||drawingView)prior.workspace.painting=true
 const origin=focus?.[0]
 load(ART.boards.findIndex(b=>sizeID(b)===key),prior,true)
 setMode(viewMode)
 if(full)setExpanded(true)
 if(mode===3&&guide&&(tool===0||tool===2)&&!focus&&!outsideTarget)suggestTarget(origin)
 invalidatePaintedView()
 ui();save()
 let message=coveredMarks?'已精简 · 少拼 '+fmt(oldTotal-total)+' 颗':'已恢复完整图层 · '+fmt(total)+' 颗'
 if(coveredMarks){
  const remaining=steps[st]-filled[st]
  const nextFocus=focus?focus.join():outsideTarget?outsideTarget.join():''
  if(remaining&&oldSel>=0&&sel!==oldSel)
   message='已精简 · '+P[oldSel][0]+' '+P[oldSel][1]+'被后层盖住，改选 '+P[sel][0]+' '+P[sel][1]+' · 少拼 '+fmt(oldTotal-total)+' 颗'
  else if(remaining&&oldFocus&&nextFocus&&nextFocus!==oldFocus)
   message='已精简 · 原位置留给后层，绿框移到最近可拼处 · 少拼 '+fmt(oldTotal-total)+' 颗'
  else message+=remaining?' · 留白留给后层':' · 本层已拼完'
 }
 boardNote(message)
}
$('visibleOnly').onclick=()=>partPlan?changeParts():changeProjection()
function seaStep(){
 const groups=seasidePlan?.[st]
 if(!groups||tool!==0||!guide||mode!==3||!counts[st][sel])return null
 const i=groups.findIndex(g=>g.colors.includes(sel))
 return i<0?null:{name:groups[i].name,label:(i+1)+'/'+groups.length}
}

// Coordinates are in the 96 × 144 reference grid. Keep an opening that
// lies inside the current view. Do not move the camera on colour changes.
function seasideOpening(runs){
 const code=P[sel][0]
 if(st===4&&code==='D4')return runs[0]
 // Open the sunset on its broad upper sky band, not a lone tip at the top
 // right. The anchor sits inside the solid C6 field on every size, where
 // the following rows widen gently and stay in the same view.
 if(st===1&&code==='C6'){
  const i=Math.floor(30*h/144)*w+Math.floor(35*w/96)
  // In concise mode later layers cut holes into the visible sky. Ignore tiny
  // leftover fragments so the opening still reads as one broad apron band.
  const broad=runs.filter(r=>!verticalRun(r)&&runCount(r)>=Math.max(8,Math.round(w/12)))
  if(broad.length)return nearestRun(broad,[i,i])
  return nearestRun(runs,[i,i])
 }
 const point=[null,[89,109],[0,0],[8,33],[26,82],[31,51],[18,60],[28,30],[45,49]][st]
 const i=Math.floor(point[1]*h/144)*w+Math.floor(point[0]*w/96)
 return nearestRun(runs,[i,i])
}
function seasidePart(i){
 const x=(i%w+.5)*96/w,y=(Math.floor(i/w)+.5)*144/h
 if(st===2){
  if(y>115)return '站台'
  if(y>27&&x<9)return '立柱'
  return ''
 }
 if(st===3)return x<38+Math.max(0,y-80)*1.65?'左马尾':'右马尾'
 if(st===5&&P[sel][0]==='A1')return x<39?'左眼':'右眼'
 if(st===6)return y>=51?'耳机':x<28?'左发饰':'右发饰'
 if(st===8&&P[sel][0]==='D7')return x<39?'左眼':'右眼'
 return ''
}
