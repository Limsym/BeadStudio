let photo=null,draft=null,resizeSource=null,existingSize=null,mergedDraft=false
let picView=null,mergePanelOpen=false,mergeFocus=0
let retouchPanelOpen=false,retouchSelected=null,pendingPicture=null
// Each size and colour setting gets its own palette and progress. Link versions without
// rewriting an older artwork, including versions made before resizing.
function isPicture(a){
 return a?.series==='图片制版'&&a.id.startsWith('pic-')&&a.lessons.length===1&&a.boards.length===1
}
function samePicture(a,b){
 return isPicture(a)&&isPicture(b)&&(a.pictureRoot||a.id)===(b.pictureRoot||b.id)&&a.reference===b.reference
}
function pictureSizes(a){
 return [...catalog.values()].filter(b=>samePicture(a,b)).sort((a,b)=>longEdge(a)-longEdge(b)||pictureLimit(a)-pictureLimit(b))
}
function longEdge(a){
 const b=a.boards[0]
 return Math.max(b.w,b.h)
}
function pictureSizeLabel(art,progress){
 const b=art.boards[0],t=pictureTolerance(art),meta=measureBoard(b)
 const colors=meta.colors+'色'+(t==null?'':' · '+mergeLevels[t].label)
 const placed=progress?progress.placed:0,correct=progress?progress.correct:0
 const state=!placed?'未开始':correct>=meta.total?'已完成':'已拼 '+progressText(correct,meta.total)
 return b.w+'×'+b.h+'　'+colors+(art.pixelTidy?' · 已整理':'')+' · '+state
}
function pictureSaved(art,saved){
 return saved??book?.works?.[identity(art)]?.boards?.[sizeID(art.boards[0])]
}
function addPictureSizes(a){
 const menu=$('size')
 menu.children[0].textContent=pictureSizeLabel(a,savedProgress(pictureSaved(a)))
 for(const other of pictureSizes(a)){
  if(identity(a)===identity(other))continue
  menu.append(new Option(pictureSizeLabel(other,savedProgress(pictureSaved(other))),'picture:'+identity(other)))
 }
 menu.append(new Option('调整长边格数和颜色…','resize'))
}
function pictureValue(id){
 const value=$(id).value
 if(id==='limit'&&value==='auto')return mergeLevels[+$('tolerance').value].max
 return Number(value==='custom'?$(id==='length'?'customLength':'customLimit').value:value)
}
function customField(){
 const auto=$('limit').value==='auto'
 $('toleranceRow').hidden=!auto
 $('tolerance').disabled=!auto||$('limit').disabled
 for(const [id,input,row] of [['length','customLength','customRow'],['limit','customLimit','limitRow']]){
  const custom=$(id).value==='custom'
  $(row).hidden=!custom
  $(input).disabled=!custom||$(id).disabled
 }
}
function setPictureValue(id,value){
 const menu=$(id)
 menu.value=String(value)
 if(menu.value!==String(value)){
  menu.value='custom'
  $(id==='length'?'customLength':'customLimit').value=value
 }
 customField()
}
function pictureLimit(a){
 if(Number.isInteger(a.colorLimit)&&a.colorLimit>=a.palette.length&&a.colorLimit<=128)return a.colorLimit
 // The first picture maker had only three choices and stored no ceiling.
 return [16,32,48].find(n=>n>=a.palette.length)||a.palette.length
}
function pictureTolerance(a){
 const t=a.colorTolerance
 return Number.isInteger(t)&&mergeLevels[t]&&a.colorLimit===mergeLevels[t].max?t:null
}
function pictureControlsState(){
 return {length:$('length').value,customLength:$('customLength').value,limit:$('limit').value,
  customLimit:$('customLimit').value,tolerance:$('tolerance').value,tidy:$('tidy').checked}
}
function applyPictureControls(state){
 $('length').value=state.length;$('customLength').value=state.customLength
 $('limit').value=state.limit;$('customLimit').value=state.customLimit
 $('tolerance').value=state.tolerance;$('tidy').checked=state.tidy
 customField()
}
function syncPictureControls(a){
 const level=pictureTolerance(a)
 $('tolerance').value=String(level??1)
 $('tidy').checked=a.pixelTidy===true
 setPictureValue('limit',level==null?pictureLimit(a):'auto')
 setPictureValue('length',longEdge(a))
}
async function resizePicture(){
 if(!isPicture(ART)||!ready||$('shelf').open)return
 resetShelf()
 const source=resizeSource=ART
 $('shelfTitle').textContent='调整长边格数和颜色'
 $('gallery').hidden=true;$('maker').hidden=false
 $('pictureHelp').hidden=$('replacePic').hidden=true
 $('resizeHelp').hidden=false
 $('cancelPic').textContent='返回拼板'
 $('name').value=source.title;$('name').readOnly=true
 const level=pictureTolerance(source)
 $('tidy').checked=source.pixelTidy===true
 $('tolerance').value=String(level??1)
 setPictureValue('limit',level==null?pictureLimit(source):'auto')
 setPictureValue('length',longEdge(source))
 $('details').textContent='正在读取图片…'
 $('shelf').showModal()
 $('shelf').scrollTop=0
 $('length').focus?.({preventScroll:true})
 const current=shelfTask(),image=new Image()
 try{
  image.src=source.reference
  await image.decode()
  if(!current())return
  photo=image
  makePicture()
 }catch{
  if(current()){
   clearSample()
   $('pictureStatus').textContent='未能读取保存的图片，原图纸和进度仍可使用。'
  }
 }
}
function hex(rgb){return rgb.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('')}
// A readable everyday name sits beside the exact code and rotation. The
// screen still shows the real swatch, so this only helps players talk about
// "the near-black" or "the gold" while exact codes and counts stay visible.
function colorName(value){
 const rgb=Array.isArray(value)?value:(String(value).replace(/^#/,'').match(/../g)||['00','00','00']).map(v=>parseInt(v,16))
 if(rgb.length<3||!rgb.slice(0,3).every(Number.isFinite))return '颜色'
 const [R,G,B]=rgb.slice(0,3),r=R/255,g=G/255,b=B/255
 const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min
 const v=max,s=max?d/max:0,spread=Math.max(R,G,B)-Math.min(R,G,B)
 if(spread===0&&v===0)return '黑色'
 if(spread<=24&&v<.26)return v<.12?'近黑':'炭黑'
 if(spread<=22||(v>=.88&&spread<=55&&s<.28)){
  if(v<.42)return '深灰'
  if(v<.58)return '中灰'
  if(v<.74)return '浅灰'
  if(v<.9)return '银灰'
  if(spread<=22)return '白色'
  return R>=B+8?'米白':'冷白'
 }
 let h=0
 if(d){
  if(max===r)h=((g-b)/d)%6
  else if(max===g)h=(b-r)/d+2
  else h=(r-g)/d+4
  h*=60
  if(h<0)h+=360
 }
 if(h>=16&&h<=58){
  if(v<.45&&s>=.25)return v<.28?'深棕':'棕色'
  if(h>=32&&s>=.42&&v>=.5)return v<.62?'暗金':'金色'
  if(h<44)return v>=.82?'浅橙':'橙色'
  return v>=.86?'浅黄':'黄色'
 }
 let base
 if(h<12||h>=345)base=v>=.78&&s<.62?'粉红':'红'
 else if(h<70)base=v>=.86?'浅黄':'黄'
 else if(h<95)base='黄绿'
 else if(h<160)base=v<.45?'深绿':'绿'
 else if(h<195)base=v<.45?'深青':'青'
 else if(h<255)base=v<.45?'深蓝':'蓝'
 else if(h<295)base=v<.45?'深紫':'紫'
 else base=v>=.78&&s<.65?'粉红':'品红'
 if(v>=.82&&s<.55&&!base.startsWith('浅')&&base!=='粉红')return '浅'+base
 if(v>=.82&&s>=.55&&!base.startsWith('深')&&base!=='粉红')return '亮'+base
 if(v<.36&&!base.startsWith('深'))return '深'+base
 if(v<.5&&!base.startsWith('深'))return '暗'+base
 return base
}
function clonePalette(palette){return palette.map(c=>c.slice())}
function colorCounts(palette,indices){
 const counts=palette.map(()=>0)
 for(const c of indices)if(c<palette.length)counts[c]++
 return counts
}
function usedColorCount(palette,indices){
 return colorCounts(palette,indices).filter(n=>n>0).length
}
// A chart only needs swatches that still carry beads. Keep the surviving
// codes and colours in their existing order while dropping zero-use entries.
// The editor itself keeps every swatch until save so the last bead of a
// colour can always be changed back or undone.
function compactPicture(palette,indices){
 const used=new Set(Array.from(indices).filter(c=>c<palette.length)),map=new Uint8Array(palette.length),out=[]
 palette.forEach((color,i)=>{
  if(used.has(i)){map[i]=out.length;out.push(color.slice())}
 })
 return {palette:out,indices:Uint8Array.from(indices,c=>used.has(c)?map[c]:0)}
}
function strokeSelectedCell(sc,left,top,size,accent){
 // Draw the locating frame just outside the cell so its interior keeps the
 // real palette colour instead of being tinted by the hint.
 const pad=Math.max(1.5,Math.min(3,size*.06))
 sc.save()
 sc.lineWidth=Math.max(2,Math.min(5.6,size*.12))
 sc.strokeStyle='rgba(11,28,32,.92)'
 sc.strokeRect(left-pad,top-pad,size+pad*2,size+pad*2)
 sc.lineWidth=Math.max(1.2,Math.min(2.8,size*.06))
 sc.strokeStyle=accent
 sc.strokeRect(left-pad,top-pad,size+pad*2,size+pad*2)
 sc.restore()
}
// Merge only the chosen pair. Surviving swatches keep their exact RGB,
// code and order; every cell of the source colour becomes the target colour.
function mergeTwoColors(palette,indices,from,to){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from===to||from<0||to<0||from>=palette.length||to>=palette.length)throw Error('请选择两种不同的颜色。')
 const map=new Uint8Array(palette.length)
 for(let i=0;i<palette.length;i++)map[i]=i===from?to<from?to:to-1:i<from?i:i-1
 const outPalette=palette.filter((_,i)=>i!==from).map(c=>c.slice())
 let changed=0
 const out=new Uint8Array(indices.length)
 for(let i=0;i<indices.length;i++){
  const c=indices[i]
  if(c===from)changed++
  out[i]=map[c]
 }
 return {palette:outPalette,indices:out,changed}
}
// These are craft defaults, not visibility thresholds. The RMS error
// controls the whole chart. The peak error protects small accents.
const mergeLevels=[
 {label:'细致',rms:.032,peak:.105,max:12},
 {label:'均衡',rms:.052,peak:.16,max:8},
 {label:'精简',rms:.085,peak:.19,max:6}
]
function autoPalette(rows,level,tidy){
 const {rms,peak,max:cap}=mergeLevels[level]
 // On an already small palette the budget can afford a distinct accent
 // even if only a single bead carries it.
 const peakLimit=tidy&&rows.length<=cap?Math.min(peak,2*rms):peak
 let total=0
 for(const row of rows){row.lab=pictureLab(row.v);total+=row.count}
 const centers=[rows.reduce((a,b)=>a.count>=b.count?a:b)]
 // Grow the same sequence of palettes for every tolerance, so relaxing
 // the tolerance can never increase the number of colours.
 while(true){
  const means=centers.map(()=>[0,0,0,0])
  for(const row of rows){
   let best=Infinity
   for(let i=0;i<centers.length;i++){
    const dist=labDistance2(row.lab,centers[i].lab)
    if(dist<best){row.index=i;best=dist}
   }
   const mean=means[row.index]
   for(let i=0;i<3;i++)mean[i]+=row.lab[i]*row.count
   mean[3]+=row.count
  }
  // Choose a real sampled colour close to each weighted centroid, then
  // give the least represented cell a chance in the next palette.
  const nearest=centers.map(()=>Infinity)
  for(const mean of means)for(let i=0;i<3;i++)mean[i]/=mean[3]
  for(const row of rows){
   const i=row.index,d=labDistance2(row.lab,means[i])
   if(d<nearest[i]){nearest[i]=d;centers[i]=row}
  }
  let sum=0,max=0,worst
  for(const row of rows){
   const error=labDistance2(row.lab,centers[row.index].lab)
   sum+=error*row.count
   if(error>max){max=error;worst=row}
  }
  if(centers.length>=cap||sum<=total*rms*rms&&max<=peakLimit*peakLimit)break
  centers.push(worst)
 }
 const order=centers.map((_,i)=>i).sort((a,b)=>centers[a].lab[0]-centers[b].lab[0])
 const remap=centers.map((_,i)=>order.indexOf(i))
 for(const row of rows)row.index=remap[row.index]
 return order.map(i=>hex(centers[i].v))
}
function reduceColors(rgba,limit,level=null,tidy=false){
 // Keep one sample per distinct RGB triplet. Repeated pixels share both
 // their training weight and the final nearest-colour lookup.
 const hist=new Map(),pixels=new Array(rgba.length/4)
 for(let i=0;i<rgba.length;i+=4){
  const r=rgba[i],g=rgba[i+1],b=rgba[i+2],key=r<<16|g<<8|b
  let row=hist.get(key)
  if(!row){row={v:[r,g,b],count:0,index:0};hist.set(key,row)}
  row.count++
  pixels[i/4]=row
 }
 if(level!=null){
  const colors=autoPalette([...hist.values()],level,tidy)
  return {colors,indices:Uint8Array.from(pixels,row=>row.index)}
 }
 function group(rows){
  let sum=rows.reduce((n,r)=>n+r.count,0)
  let mean=[0,1,2].map(c=>rows.reduce((n,r)=>n+r.v[c]*r.count,0)/sum)
  let varc=mean.map((m,c)=>rows.reduce((n,r)=>n+r.count*(r.v[c]-m)**2,0)*[1,1.2,.8][c])
  let score=Math.max(...varc)
  return {rows,mean,score,axis:varc.indexOf(score),sum}
 }
 let boxes=[group([...hist.values()])]
 while(boxes.length<limit){
  boxes.sort((a,b)=>b.score-a.score)
  if(!boxes[0].score)break
  let {rows,axis,sum}=boxes.shift(),n=0,j=0
  rows.sort((a,b)=>a.v[axis]-b.v[axis])
  while(j<rows.length-1&&n<sum/2)n+=rows[j++].count
  boxes.push(group(rows.slice(0,j)),group(rows.slice(j)))
 }
 let colors=boxes.map(b=>b.mean)
 function nearest(v){
  let best=Infinity,index=0
  for(let i=0;i<colors.length;i++){
   const c=colors[i]
   const dist=(c[0]-v[0])**2+1.2*(c[1]-v[1])**2+.8*(c[2]-v[2])**2
   if(dist<best){best=dist;index=i}
  }
  return index
 }
 for(let t=0;t<4;t++){
  let slots=colors.map(()=>[0,0,0,0])
  for(let {v,count} of hist.values()){let p=slots[nearest(v)];for(let k=0;k<3;k++)p[k]+=v[k]*count;p[3]+=count}
  colors=slots.filter(c=>c[3]).map(c=>c.slice(0,3).map(v=>v/c[3]))
 }
 colors.sort((a,b)=>a.reduce((n,x,i)=>n+(x-b[i])*[3,6,1][i],0))
 const list=colors.map(hex),unique=[...new Set(list)],map=list.map(c=>unique.indexOf(c))
 for(const row of hist.values())row.index=map[nearest(row.v)]
 const indices=new Uint8Array(pixels.length)
 for(let i=0;i<pixels.length;i++)indices[i]=pixels[i].index
 return {colors:unique,indices}
}
function pictureBusy(saving){
 for(const id of ['name','length','limit','tidy','cancelPic','replacePic','openMerge','openRetouch'])$(id).disabled=saving
 customField()
 const matched=!mergedDraft&&existingSize
 $('createArt').disabled=saving||!draft||!!matched&&matched===resizeSource
 let action=resizeSource?'另存并开始':'保存并开始'
 if(matched)action=matched===resizeSource?'当前版本':'继续这个版本'
 $('createArt').textContent=saving?'正在保存…':action
 if(saving){
   for(const id of ['mergeSwap','mergeApply','mergeCompare','mergeUndo','mergeClose'])$(id).disabled=true
   for(const tile of $('mergePalette').children)tile.disabled=true
   for(const id of ['retouchLeft','retouchUp','retouchDown','retouchRight','retouchCompare','retouchUndo','retouchClose'])$(id).disabled=true
   for(const tile of $('retouchPalette').children)tile.disabled=true
   return
 }
 if(picView){updateMergeUI();updateRetouchUI()}
}
function clearSample(){
 draft=existingSize=null;mergedDraft=false;picView=null;mergePanelOpen=false;mergeFocus=0
 retouchPanelOpen=false;retouchSelected=null;pendingPicture=null
 $('sample').getContext('2d').clearRect(0,0,240,240)
 $('sample').classList.remove('picking')
 $('sample').setAttribute('aria-label','单层图纸预览')
 $('pictureColors').replaceChildren()
 $('details').textContent=$('pictureStatus').textContent=''
 $('createArt').disabled=true
 $('mergeBox').hidden=true
 $('openMerge').hidden=true
 $('openMerge').setAttribute('aria-expanded','false')
 $('retouchBox').hidden=true
 $('openRetouch').hidden=true
 $('openRetouch').setAttribute('aria-expanded','false')
 $('pictureDiscard').hidden=true
 $('retouchNote').textContent=''
 $('retouchPalette').replaceChildren()
 $('retouchSwatch').hidden=true
 $('retouchWhere').textContent='先点上方预览或左边放大格选一格'
 $('retouchCurrent').textContent='尚未选格'
 $('retouchCurrentMeta').textContent='点预览或放大格选位置'
 delete $('retouchNote').dataset.kind
 $('mergeNote').textContent=''
 $('mergePalette').replaceChildren()
 fillMergeCard('Keep',null,0);fillMergeCard('Change',null,0)
 for(const id of ['mergeCompare','mergeUndo','retouchCompare','retouchUndo'])$(id).hidden=true
}
function clearPicture(){
 const edge=pictureValue('length')
 if(!Number.isInteger(edge)||edge<8||edge>224)setPictureValue('length',32)
 $('tolerance').value='1'
 $('tidy').checked=true
 setPictureValue('limit','auto')
 photo=resizeSource=null;clearSample();pictureBusy(false)
 $('name').value='';$('name').readOnly=false
 $('pictureHelp').hidden=$('replacePic').hidden=false
 $('resizeHelp').hidden=true
 $('cancelPic').textContent='返回作品库'
 $('maker').hidden=true
 $('gallery').hidden=false
 $('shelfTitle').textContent='我的作品库'
}
function samplePicture(photo,canvas,tidy){
 const {width:w,height:h}=canvas
 const ratio=Math.min(photo.width/w,photo.height/h)
 if(tidy&&ratio>=2){
  const n=Math.max(w,h)<24&&ratio>=9?9:ratio>=5?5:ratio>=3?3:2
  const detail=make(n*w,n*h).getContext('2d')
  // Read the source fills directly, without filtering each probe.
  detail.imageSmoothingEnabled=false
  detail.drawImage(photo,0,0,n*w,n*h)
  return sampleCells(w,h,detail.getImageData(0,0,n*w,n*h).data,n)
 }
 const g=canvas.getContext('2d')
 g.imageSmoothingEnabled=!tidy||photo.width>w
 g.imageSmoothingQuality='high'
 g.drawImage(photo,0,0,w,h)
 return g.getImageData(0,0,w,h).data
}
function pictureGrid(rgba,w,h,limit,level,tidy){
 const base=reduceColors(rgba,limit,level,tidy)
 if(!tidy||base.colors.length<2)return base
 const rgb=base.colors.map(c=>c.match(/../g).map(v=>parseInt(v,16)))
 const indices=tidyGrid(w,h,base.indices,rgb,rgba)
 // A fringe may have been the last occurrence of a colour. Remove empty
 // swatches before building the recipe and reporting the bead counts.
 const used=new Set(indices),colors=[],remap=new Uint8Array(base.colors.length)
 base.colors.forEach((color,i)=>{
  if(used.has(i)){remap[i]=colors.length;colors.push(color)}
 })
 if(colors.length!==base.colors.length){
  for(let i=0;i<indices.length;i++)indices[i]=remap[indices[i]]
 }
 return {colors,indices}
}
function makePicture(force){
 if(!photo||$('length').disabled)return
 const hadEdits=!!picView?.history?.length
 if(hadEdits&&force!==true){
  // Keep the preview consistent while asking before replacing manual edits.
  pendingPicture=pictureControlsState()
  if(draft)syncPictureControls(draft)
  const summary=historySummary()
  const what=summary.retouches&&summary.merges?'逐格精修和两色合并':summary.retouches?'逐格精修':'两色合并'
  $('pictureDiscardText').textContent='当前预览还有 '+fmt(summary.total)+' 处未另存的'+what+'。换尺寸或改色数会重新制版并放弃这些修改；原图和已保存版本不会改动。'
  $('pictureDiscard').hidden=false
  return
 }
 clearSample()
 pictureBusy(false)
 const edge=pictureValue('length'),limit=pictureValue('limit')
 if(!Number.isInteger(edge)||edge<8||edge>224){
  $('pictureStatus').textContent='长边请输入 8 到 224 之间的整数。'
  return
 }
 if(!Number.isInteger(limit)||limit<1||limit>128){
  $('pictureStatus').textContent='最多颜色请输入 1 到 128 之间的整数。'
  return
 }
 // A saved board is the authoritative preview. Resampling its JPEG again
 // could shift a colour or erase a tiny detail that the player already saw.
 const level=$('limit').value==='auto'?+$('tolerance').value:null
 const tidy=$('tidy').checked
 const matches=a=>longEdge(a)===edge&&pictureLimit(a)===limit&&pictureTolerance(a)===level&&(a.pixelTidy===true)===tidy
 existingSize=resizeSource&&(matches(resizeSource)?resizeSource:pictureSizes(resizeSource).find(matches))
 if(existingSize){
  draft=existingSize
  showPicture(draft)
  if(hadEdits)$('pictureStatus').textContent='设置已更新，之前的逐格精修或手动合并已取消。'
  return
 }
 const f=edge/Math.max(photo.width,photo.height)
 const w=Math.round(photo.width*f),h=Math.round(photo.height*f)
 if(Math.min(w,h)<8){
  const min=Math.ceil(7.5*Math.max(photo.width,photo.height)/Math.min(photo.width,photo.height))
  $('pictureStatus').textContent='短边至少需要 8 格。'+(min<=224?'这张图的长边请设为 '+min+' 格或更多。':'请先裁短图片再制作。')
  return
 }
 const a=make(w,h),rgba=samplePicture(photo,a,tidy)
 const {colors,indices}=pictureGrid(rgba,w,h,limit,level,tidy)
 const palette=colors.map((color,i)=>[String.fromCharCode(65+Math.floor(i/9))+(i%9+1),'#'+color.toUpperCase(),color])
 draft={format:'bead-art-1',id:'pic-'+crypto.randomUUID(),revision:1,title:'',series:'图片制版',defaultSize:0,
  palette,colorLimit:limit,lessons:[['整幅铺色','先从用量最大的颜色开始，放大检查细节。用「填充」铺好相连的色块，点色卡在原地换色。']],
  boards:[{w,h,name:'原比例',layers:[encode(indices)]}]}
 if(level!=null)draft.colorTolerance=level
 if(tidy)draft.pixelTidy=true
 if(resizeSource){
  draft.pictureRoot=resizeSource.pictureRoot||resizeSource.id
  draft.reference=resizeSource.reference
 }
 showPicture(draft,a,indices)
 if(hadEdits)$('pictureStatus').textContent='设置已更新，之前的逐格精修或手动合并已取消。'
}
function showPicture(art,canvas,grid){
 const {palette}=art,{w,h,layers}=art.boards[0]
 const indices=Uint8Array.from(grid||decode(layers[0]))
 picView={w,h,base:{palette:clonePalette(palette),indices:Uint8Array.from(indices)},
  palette:clonePalette(palette),indices,history:[],last:null,lastRetouch:null,compare:false,notice:'',retouchNotice:'',keep:null,change:null}
 mergePanelOpen=false;mergeFocus=0;retouchPanelOpen=false;retouchSelected=null;pendingPicture=null
 $('mergeBox').hidden=true
 $('openMerge').setAttribute('aria-expanded','false')
 $('retouchBox').hidden=true
 $('openRetouch').setAttribute('aria-expanded','false')
 $('pictureDiscard').hidden=true
 renderPicture()
 pictureBusy(false)
}
function shownPicture(){
 const compare=!!(picView.compare&&picView.history.length)
 return compare?{palette:picView.base.palette,indices:picView.base.indices,compare:true}
  :{palette:picView.palette,indices:picView.indices,compare:false}
}
function mergeSelection(){
 if(!mergePanelOpen||!picView)return null
 const {change:from,keep:to}=picView
 if(from==null||to==null)return null
 if(!Number.isInteger(from)||!Number.isInteger(to)||from===to||from<0||to<0||from>=picView.palette.length||to>=picView.palette.length)return null
 return {from,to}
}
function changedPositions(){
 const {palette:basePalette,indices:baseIndices}=picView.base
 const {palette,indices}=picView,out=[]
 for(let i=0;i<indices.length;i++){
  if(basePalette[baseIndices[i]][2]!==palette[indices[i]][2])out.push(i)
 }
 return out
}
function historySummary(){
 let merges=0,retouches=0
 for(const h of picView?.history||[]){
  if(h.action==='retouch')retouches++
  else merges++
 }
 return {merges,retouches,total:merges+retouches}
}
function retouchCell(){
 if(!picView||!Number.isInteger(retouchSelected)||retouchSelected<0||retouchSelected>=picView.w*picView.h)return null
 return retouchSelected
}
function retouchWindow(){
 const w=picView.w,h=picView.h,span=5,sel=retouchCell()
 const cx=sel==null?Math.floor((w-1)/2):sel%w,cy=sel==null?Math.floor((h-1)/2):Math.floor(sel/w)
 return {x:Math.max(0,Math.min(w-span,cx-2)),y:Math.max(0,Math.min(h-span,cy-2)),span,cell:240/span}
}
function renderPicture(){
 if(!picView)return
 const {w,h}=picView,shown=shownPicture()
 const a=make(w,h)
 paintGrid(a,[shown.indices],colorBytes(shown.palette))
 const sc=$('sample').getContext('2d'),z=240/Math.max(w,h),ox=(240-w*z)/2,oy=(240-h*z)/2
 sc.imageSmoothingEnabled=false
 sc.clearRect(0,0,240,240)
 sc.drawImage(a,ox,oy,w*z,h*z)
 let mark=null,markKind=''
 if(mergePanelOpen&&!shown.compare){
  const sel=mergeSelection()
  if(sel){
   mark=[]
   for(let i=0;i<shown.indices.length;i++)if(shown.indices[i]===sel.from)mark.push(i)
   markKind='change'
  }else if(picView.keep!=null&&picView.keep<picView.palette.length){
   mark=[]
   for(let i=0;i<shown.indices.length;i++)if(shown.indices[i]===picView.keep)mark.push(i)
   markKind='keep'
  }else if(picView.history.length){mark=changedPositions();markKind='changed'}
 }
 if(shown.compare){mark=changedPositions();markKind='changed'}
 picView.mark=mark||[]
 picView.markKind=markKind
 if(mark&&mark.length){
  const mask=new Uint8Array(w*h)
  for(const i of mark)mask[i]=1
  sc.save()
  // Trace only the outline of the affected cells so large colour areas stay readable.
  sc.beginPath()
  for(const i of mark){
   const x=i%w,y=(i-x)/w,left=ox+x*z,top=oy+y*z,right=left+z,bottom=top+z
   if(x===0||!mask[i-1]){sc.moveTo(left,top);sc.lineTo(left,bottom)}
   if(x===w-1||!mask[i+1]){sc.moveTo(right,top);sc.lineTo(right,bottom)}
   if(y===0||!mask[i-w]){sc.moveTo(left,top);sc.lineTo(right,top)}
   if(y===h-1||!mask[i+w]){sc.moveTo(left,bottom);sc.lineTo(right,bottom)}
  }
  sc.lineWidth=Math.max(2,Math.min(3.5,z*.28))
  sc.strokeStyle='rgba(11,28,32,.72)';sc.stroke()
  sc.lineWidth=Math.max(1.2,Math.min(2.2,z*.16))
  sc.strokeStyle='#fff';sc.stroke()
  sc.restore()
 }
 // The selected target cell stays visible on the small preview while retouching.
 if(retouchPanelOpen&&!shown.compare){
  const picked=retouchCell()
  if(picked!=null){
   const x=picked%w,y=(picked-x)/w,left=ox+x*z,top=oy+y*z
   strokeSelectedCell(sc,left,top,z,'#ffd24a')
  }
 }
 const amounts=colorCounts(shown.palette,shown.indices)
 $('pictureColors').replaceChildren(...shown.palette.flatMap(([code,rgb],i)=>{
  if(!amounts[i])return []
  const sample=document.createElement('span')
  sample.style.background=rgb
  sample.style.flexGrow=amounts[i]
  sample.title=code+' · '+rgb+' · '+fmt(amounts[i])+' 颗'
  return sample
 }))
 const summary=historySummary()
 let text=w+' × '+h+' · '+fmt(w*h)+' 颗 · '+usedColorCount(shown.palette,shown.indices)+' 色'
 if(shown.compare)text+=summary.retouches?'（修改前）':'（合并前）'
 else if(summary.retouches&&summary.merges)text+=' · 已精修与合并'
 else if(summary.retouches)text+=' · 已逐格精修'
 else if(summary.merges)text+=' · 已手动合并'
 $('details').textContent=text
 if(retouchPanelOpen)renderRetouchLens(shown)
 pictureBusy(false)
}
function mergeCounts(){
 const counts=picView.palette.map(()=>0)
 for(const c of picView.indices)counts[c]++
 return counts
}
function colorTitle(color,count){
 return colorName(color[2])+' · '+color[0]+' '+color[1]+' · '+fmt(count)+' 颗'
}
function fillMergeCard(which,color,count){
 const card=$('merge'+which+'Card'),swatch=$('merge'+which+'Swatch')
 const name=$('merge'+which+'Name'),meta=$('merge'+which+'Meta'),keep=which==='Keep'
 if(!color){
  card.dataset.empty='true';swatch.hidden=true;swatch.style.background='transparent'
  name.textContent=keep?'想留下的颜色':'再点会变的一种'
  meta.textContent=keep?'下方色块或预览':'并入左边留下'
  card.title=''
  card.setAttribute('aria-label',keep?'尚未选择要留下的颜色':'尚未选择会变的颜色')
  return
 }
 card.dataset.empty='false';swatch.hidden=false;swatch.style.background=color[1]
 name.textContent=colorName(color[2]);meta.textContent=color[0]+' · '+fmt(count)+' 颗'
 card.title=colorTitle(color,count)
 card.setAttribute('aria-label',(keep?'留下：':'会变，并入左边留下：')+colorTitle(color,count))
}
function moveMergeFocus(index){
 const tiles=$('mergePalette').children,n=tiles.length
 if(!n)return
 const target=((index%n)+n)%n
 mergeFocus=target
 for(let i=0;i<n;i++)tiles[i].tabIndex=i===target?0:-1
 tiles[target].focus?.({preventScroll:true})
}
function renderMergePalette(disabled){
 const comparing=disabled&&!!(picView.compare&&picView.history.length)
 const shown=comparing?shownPicture():{palette:picView.palette,indices:picView.indices}
 const palette=shown.palette,counts=colorCounts(palette,shown.indices)
 const visible=palette.map((_,i)=>i).filter(i=>counts[i]>0)
 if(!visible.length){$('mergePalette').replaceChildren();return}
 if(mergeFocus<0||mergeFocus>=visible.length)mergeFocus=0
 $('mergePalette').replaceChildren(...visible.map((i,slot)=>{
  const color=palette[i]
  const role=!comparing&&i===picView.keep?'keep':!comparing&&i===picView.change?'change':''
  const count=counts[i],b=document.createElement('button')
  b.type='button';b.className='mergeTile'+(role?' '+role:'')
  if(role)b.dataset.role=role
  b.dataset.index=String(i)
  b.disabled=disabled||visible.length<2
  b.tabIndex=slot===mergeFocus?0:-1
  b.setAttribute('aria-pressed',String(!!role))
  b.setAttribute('aria-label',colorName(color[2])+'，色号 '+color[0]+'，'+color[1]+'，'+fmt(count)+' 颗'+(role==='keep'?'，已选为留下':role==='change'?'，已选为会变，并入留下':'，点选'))
  b.title=colorTitle(color,count)
  const sw=document.createElement('span');sw.className='tileSwatch';sw.style.background=color[1]
  const txt=document.createElement('span');txt.className='tileText'
  const nm=document.createElement('b');nm.textContent=colorName(color[2])
  const meta=document.createElement('small');meta.textContent=color[0]+' · '+fmt(count)+' 颗'
  txt.append(nm,meta);b.append(sw,txt)
  b.onclick=()=>pickMergeColor(i)
  b.onkeydown=e=>{
   if(e.key==='ArrowRight'||e.key==='ArrowDown'){e.preventDefault();moveMergeFocus(slot+1)}
   else if(e.key==='ArrowLeft'||e.key==='ArrowUp'){e.preventDefault();moveMergeFocus(slot-1)}
   else if(e.key==='Home'){e.preventDefault();moveMergeFocus(0)}
   else if(e.key==='End'){e.preventDefault();moveMergeFocus(visible.length-1)}
  }
  return b
 }))
}
function pickMergeColor(index){
 if(!picView||!mergePanelOpen||picView.compare)return
 if(!Number.isInteger(index)||index<0||index>=picView.palette.length)return
 const keep=picView.keep,change=picView.change
 if(keep==null){picView.keep=index;picView.change=null}
 else if(change==null){
  if(index===keep)picView.keep=null
  else picView.change=index
 }else if(index===change){picView.change=null}
 else if(index===keep){picView.keep=null;picView.change=null}
 else picView.change=index
 picView.notice='';picView.compare=false
 mergeFocus=Math.max(0,[...$('mergePalette').children].findIndex(t=>+t.dataset.index===index))
 renderPicture()
 moveMergeFocus(mergeFocus)
}
function picturePickAt(e){
 if(!picView||(!mergePanelOpen&&!retouchPanelOpen)||picView.compare)return
 const canvas=$('sample'),rect=canvas.getBoundingClientRect?.()
 if(!rect||!rect.width||!rect.height)return
 const left=rect.left||0,top=rect.top||0
 const clientX=Number.isFinite(e.clientX)?e.clientX:left+(e.offsetX||0)
 const clientY=Number.isFinite(e.clientY)?e.clientY:top+(e.offsetY||0)
 const x=(clientX-left)*240/rect.width,y=(clientY-top)*240/rect.height
 const {w,h}=picView,z=240/Math.max(w,h),ox=(240-w*z)/2,oy=(240-h*z)/2
 const gx=Math.floor((x-ox)/z),gy=Math.floor((y-oy)/z)
 if(gx<0||gy<0||gx>=w||gy>=h)return
 if(retouchPanelOpen){selectRetouchCell(gy*w+gx);return}
 pickMergeColor(picView.indices[gy*w+gx])
}
function updateMergeUI(){
 if(!picView)return
 const counts=colorCounts(picView.palette,picView.indices)
 const used=counts.filter(n=>n>0).length
 $('openMerge').hidden=used<2&&!picView.history.length
 $('openMerge').setAttribute('aria-expanded',String(mergePanelOpen))
 $('mergeClose').disabled=false
 if(!mergePanelOpen){
  $('mergeBox').hidden=true
  $('mergeNote').textContent=''
  if(!retouchPanelOpen){
   $('sample').classList.remove('picking')
   $('sample').setAttribute('aria-label','单层图纸预览')
  }
  return
 }
 $('mergeBox').hidden=false
 $('sample').classList.add('picking')
 $('sample').setAttribute('aria-label','单层图纸预览，点颜色可选中')
 const merged=picView.history.length>0,compare=merged&&picView.compare
 const keep=picView.keep,change=picView.change
 const valid=keep!=null&&change!=null&&keep!==change&&keep>=0&&change>=0&&keep<picView.palette.length&&change<picView.palette.length&&counts[keep]>0&&counts[change]>0
 $('mergeSwap').disabled=!(keep!=null&&change!=null&&keep!==change&&counts[keep]>0&&counts[change]>0)||compare
 $('mergeApply').disabled=!valid||compare
 $('mergeCompare').hidden=!merged
 $('mergeCompare').disabled=!merged
 $('mergeCompare').setAttribute('aria-pressed',String(!!compare))
 $('mergeCompare').textContent=compare?'看合并后':'对比原样'
 $('mergeUndo').hidden=!merged
 $('mergeUndo').disabled=!merged
 $('mergeUndo').textContent=picView.history.length&&picView.history.at(-1).action==='retouch'?'撤回精修':'撤销合并'
 fillMergeCard('Keep',keep!=null?picView.palette[keep]:null,keep!=null?counts[keep]:0)
 fillMergeCard('Change',change!=null?picView.palette[change]:null,change!=null?counts[change]:0)
 renderMergePalette(compare)
 let note=''
 const resave=merged&&resizeSource?' 保存时会另存为新版本，原作品与进度不变。':''
 if(valid&&!compare){
  const changed=picView.palette[change],kept=picView.palette[keep]
  note='把「'+colorName(changed[2])+' '+changed[0]+'」的 '+fmt(counts[change])+' 颗并进「'+colorName(kept[2])+' '+kept[0]+'」：前者会变成后者，其他颜色不动；白框是受影响的格子。'
 }else if(compare){
  note='正在对比合并前：原为 '+usedColorCount(picView.base.palette,picView.base.indices)+' 色，色块与预览都已切回，白框为改动处。再点「看合并后」回到当前预览。'
 }else if(keep!=null&&change!=null&&keep===change){
  note='请选择两种不同的颜色。'
 }else if(keep!=null){
  const kept=picView.palette[keep]
  note='已选「'+colorName(kept[2])+' '+kept[0]+'」留下，预览白框标出它的位置。再点一种并入它的颜色。'
 }else if(used<2){
  note='当前图纸只有 1 种在用颜色，无法再合并；可撤回上一步或对比原样。'
 }else if(picView.notice){
  note=picView.notice+resave
 }else if(picView.last){
  const m=picView.last
  note='已把「'+colorName(m.from[2])+' '+m.from[0]+'」的 '+fmt(m.changed)+' 格并入「'+colorName(m.to[2])+' '+m.to[0]+'」：'+m.beforeColors+' 色 → '+m.afterColors+' 色，其他颜色保持不变。'+resave
 }else{
  note='先点想留下的颜色，再点会变的一种。'
 }
 $('mergeNote').textContent=note
}
function openMergePanel(){
 if(!picView||usedColorCount(picView.palette,picView.indices)<2&&!picView.history.length)return
 retouchPanelOpen=false
 mergePanelOpen=true
 picView.compare=false;picView.notice='';picView.retouchNotice='';picView.keep=null;picView.change=null;mergeFocus=0
 renderPicture()
 moveMergeFocus(0)
}
function closeMergePanel(){
 mergePanelOpen=false
 if(picView){picView.compare=false;picView.notice='';picView.retouchNotice='';picView.keep=null;picView.change=null}
 mergeFocus=0
 renderPicture()
 $('openMerge').focus?.({preventScroll:true})
}
function syncMergedDraft(){
 if(!picView||!draft)return
 const compact=compactPicture(picView.palette,picView.indices)
 if(resizeSource&&draft===existingSize&&!mergedDraft){
  const src=draft
  draft={...src,id:'pic-'+crypto.randomUUID(),revision:1,palette:clonePalette(compact.palette),
   boards:[{...src.boards[0],layers:[encode(compact.indices)]}],
   colorLimit:src.colorLimit??pictureLimit(src),
   pictureRoot:resizeSource.pictureRoot||resizeSource.id,reference:resizeSource.reference}
  delete draft.boards[0].route
  mergedDraft=true
 }else{
  draft.palette=clonePalette(compact.palette)
  draft.boards[0].layers=[encode(compact.indices)]
  if(resizeSource){
   draft.pictureRoot||=resizeSource.pictureRoot||resizeSource.id
   draft.reference||=resizeSource.reference
  }
 }
}
function applyMergeChoice(){
 const sel=mergeSelection()
 if(!picView||!sel||picView.compare)return
 const {from,to}=sel
 const result=mergeTwoColors(picView.palette,picView.indices,from,to)
 if(!result.changed)return
 const fromColor=picView.palette[from],toColor=picView.palette[to]
 const beforeColors=usedColorCount(picView.palette,picView.indices),afterColors=usedColorCount(result.palette,result.indices)
 picView.history.push({palette:picView.palette,indices:picView.indices,last:picView.last,retouch:picView.lastRetouch,action:'merge'})
 picView.last={from:fromColor,to:toColor,changed:result.changed,beforeColors,afterColors}
 picView.lastRetouch=null
 picView.palette=result.palette;picView.indices=result.indices;picView.compare=false;picView.notice='';picView.retouchNotice=''
 picView.keep=null;picView.change=null
 syncMergedDraft()
 const target=to>from?to-1:to
 const after=colorCounts(picView.palette,picView.indices)
 const slots=picView.palette.map((_,i)=>i).filter(i=>after[i]>0)
 mergeFocus=Math.max(0,slots.indexOf(target))
 renderPicture()
 if($('mergePalette').children.length>1)moveMergeFocus(mergeFocus)
 else $('mergeUndo').focus?.({preventScroll:true})
}
function undoEdit(){
 if(!picView?.history.length)return
 const prev=picView.history.pop(),kind=prev.action||'merge'
 const undoneMerge=picView.last,undoneRetouch=picView.lastRetouch
 picView.palette=prev.palette;picView.indices=prev.indices;picView.last=prev.last;picView.lastRetouch=prev.retouch??null;picView.compare=false
 if(resizeSource&&existingSize&&mergedDraft&&!picView.history.length){
  draft=existingSize
  mergedDraft=false
 }else if(draft){
  const compact=compactPicture(picView.palette,picView.indices)
  draft.palette=clonePalette(compact.palette)
  draft.boards[0].layers=[encode(compact.indices)]
 }
 if(kind==='retouch'&&undoneRetouch){
  const row=Math.floor(undoneRetouch.index/picView.w)+1,col=undoneRetouch.index%picView.w+1
  const msg='已撤回上次逐格精修：第 '+row+' 行第 '+col+' 列已恢复为「'+colorName(undoneRetouch.fromColor[2])+' '+undoneRetouch.fromColor[0]+'」。'
  picView.retouchNotice=msg;picView.notice=msg
 }else if(undoneMerge){
  const msg='已撤销上次合并：「'+colorName(undoneMerge.from[2])+' '+undoneMerge.from[0]+'」的 '+fmt(undoneMerge.changed)+' 格已恢复。'
  picView.notice=msg;picView.retouchNotice=msg
 }else{picView.notice='';picView.retouchNotice=''}
 picView.keep=null;picView.change=null;mergeFocus=0
 renderPicture()
 if(mergePanelOpen&&picView.palette.length)moveMergeFocus(0)
}
function renderRetouchLens(shown){
 const canvas=$('retouchLens'),sc=canvas.getContext('2d'),win=retouchWindow(),{w}=picView,cell=win.cell
 sc.imageSmoothingEnabled=false
 sc.clearRect(0,0,240,240)
 sc.fillStyle='#e9eeea';sc.fillRect(0,0,240,240)
 for(let dy=0;dy<win.span;dy++)for(let dx=0;dx<win.span;dx++){
  const gx=win.x+dx,gy=win.y+dy,i=gy*w+gx,palette=shown.palette[shown.indices[i]]
  const left=dx*cell,top=dy*cell
  sc.fillStyle=palette?palette[1]:'#e9eeea'
  sc.fillRect(left,top,cell,cell)
  sc.strokeStyle='rgba(11,28,32,.22)';sc.lineWidth=1
  sc.strokeRect(left+.5,top+.5,cell-1,cell-1)
 }
 const picked=retouchCell()
 if(picked!=null){
  const gx=picked%w,gy=Math.floor(picked/picView.w)
  const dx=gx-win.x,dy=gy-win.y
  if(dx>=0&&dy>=0&&dx<win.span&&dy<win.span){
   const left=dx*cell,top=dy*cell
   strokeSelectedCell(sc,left,top,cell,shown.compare?'#fff':'#ffd24a')
  }
 }
 const sel=retouchCell(),ci=sel==null?null:shown.indices[sel],color=ci==null?null:shown.palette[ci]
 canvas.setAttribute('aria-label',sel==null?'放大视图；点格子选一格':'放大视图：第 '+(Math.floor(sel/w)+1)+' 行第 '+(sel%w+1)+' 列'+(color?'，'+colorName(color[2])+' '+color[0]:'')+'；点附近格子选格')
}
function renderRetouchPalette(disabled){
 const comparing=!!(picView.compare&&picView.history.length)
 const shown=shownPicture(),palette=shown.palette,counts=colorCounts(palette,shown.indices)
 const picked=retouchCell(),current=picked==null?null:shown.indices[picked]
 if(!palette.length){$('retouchPalette').replaceChildren();return}
 $('retouchPalette').replaceChildren(...palette.map((color,i)=>{
  const isCurrent=i===current,count=counts[i],b=document.createElement('button')
  b.type='button';b.className='retouchTile'
  if(isCurrent)b.dataset.role='current'
  if(!count)b.dataset.unused='true'
  b.dataset.index=String(i)
  b.disabled=disabled||comparing
  b.setAttribute('aria-pressed',String(isCurrent))
  b.setAttribute('aria-label',(isCurrent?'当前格颜色，':'')+colorName(color[2])+'，色号 '+color[0]+'，'+color[1]+'，'+fmt(count)+' 颗'+(isCurrent?'':'，点选只改所选这一格')+(!count?'，当前未使用，可点选改回这一格':''))
  b.title=colorTitle(color,count)
  const sw=document.createElement('span');sw.className='tileSwatch';sw.style.background=color[1]
  const txt=document.createElement('span');txt.className='tileText'
  const nm=document.createElement('b');nm.textContent=colorName(color[2])
  const meta=document.createElement('small');meta.textContent=color[0]+' · '+fmt(count)+' 颗'
  txt.append(nm,meta);b.append(sw,txt)
  b.onclick=()=>pickRetouchColor(i)
  return b
 }))
}
function updateRetouchUI(){
 if(!picView)return
 $('openRetouch').hidden=picView.palette.length<2
 $('openRetouch').setAttribute('aria-expanded',String(retouchPanelOpen))
 if(!retouchPanelOpen){
  $('retouchBox').hidden=true
  $('retouchNote').textContent=''
  delete $('retouchNote').dataset.kind
  return
 }
 $('retouchBox').hidden=false
 $('sample').classList.add('picking')
 $('sample').setAttribute('aria-label','单层图纸预览，点格子选择要精修的位置')
 const summary=historySummary(),merged=summary.total>0,compare=merged&&!!picView.compare
 const shown=shownPicture(),picked=retouchCell(),w=picView.w
 const counts=colorCounts(shown.palette,shown.indices)
 $('retouchCompare').hidden=!merged
 $('retouchCompare').disabled=!merged
 $('retouchCompare').setAttribute('aria-pressed',String(compare))
 $('retouchCompare').textContent=compare?'看修改后':'对比原样'
 $('retouchUndo').hidden=!merged
 $('retouchUndo').disabled=!merged
 for(const id of ['retouchLeft','retouchUp','retouchDown','retouchRight'])$(id).disabled=compare||picked==null
 const swatch=$('retouchSwatch')
 if(picked==null){
  swatch.hidden=true;swatch.style.background='transparent'
  $('retouchWhere').textContent='先点上方预览或左边放大格选一格'
  $('retouchCurrent').textContent='尚未选格'
  $('retouchCurrentMeta').textContent='点预览或放大格选位置'
 }else{
  const row=Math.floor(picked/w)+1,col=picked%w+1,ci=shown.indices[picked],color=shown.palette[ci]
  $('retouchWhere').textContent=(compare?'对比位置：':'正在改：')+'第 '+row+' 行，第 '+col+' 列'
  swatch.hidden=false;swatch.style.background=color[1]
  $('retouchCurrent').textContent=(compare?'修改前 ':'')+colorName(color[2])+' · '+color[0]
  $('retouchCurrentMeta').textContent=color[1].toUpperCase()+' · 全图 '+fmt(counts[ci])+' 颗'+(!counts[ci]?' · 未使用，可改回':'')
 }
 renderRetouchPalette(compare)
 const resave=resizeSource?' 保存时会另存为新版本，原作品、原图与进度不变。':' 保存后从空白拼板开始，原图保留。'
 let note='',kind='hint'
 if(compare){
   note='正在对比修改前：预览、放大格与色卡已切回最初图纸，白框为改动处。再点「看修改后」回到当前图纸。'
   kind='compare'
 }else if(picView.retouchNotice){
   note=picView.retouchNotice+resave
   kind='notice'
 }else if(picView.lastRetouch){
   const m=picView.lastRetouch,row=Math.floor(m.index/w)+1,col=m.index%w+1
   const empty=counts[m.from]===0
   note='已将第 '+row+' 行第 '+col+' 列的「'+colorName(m.fromColor[2])+' '+m.fromColor[0]+'」改为「'+colorName(m.toColor[2])+' '+m.toColor[0]+'」。只改了这一格，其余 '+fmt(w*picView.h-1)+' 格不变。'+(empty?'「'+m.fromColor[0]+'」现为 0 颗，仍可点下方色卡改回。':'')+resave
   kind='edit'
 }else if(picView.notice){
   note=picView.notice+resave
   kind='notice'
 }else if(picked==null){
   note='点预览或放大格选一格，再点下方色卡改这一格。'
   kind='hint'
 }else{
   const row=Math.floor(picked/w)+1,col=picked%w+1
   note='已选第 '+row+' 行第 '+col+' 列。点下方色卡只改这一格，拼板进度不变。'
   kind='selected'
 }
 $('retouchNote').textContent=note
 $('retouchNote').dataset.kind=kind
}
function selectRetouchCell(index){
 if(!picView||!retouchPanelOpen||picView.compare)return
 if(!Number.isInteger(index)||index<0||index>=picView.w*picView.h)return
 retouchSelected=index
 picView.retouchNotice='';picView.notice=''
 renderPicture()
}
function pickRetouchColor(colorIndex){
 if(!picView||!retouchPanelOpen||picView.compare)return
 const index=retouchCell()
 if(index==null){$('retouchNote').textContent='先在预览或放大格里选一格，再点色卡。';return}
 if(!Number.isInteger(colorIndex)||colorIndex<0||colorIndex>=picView.palette.length)return
 const oldIndex=picView.indices[index]
 if(oldIndex===colorIndex)return
 const oldColor=picView.palette[oldIndex],newColor=picView.palette[colorIndex]
 picView.history.push({palette:picView.palette,indices:picView.indices,last:picView.last,retouch:picView.lastRetouch,action:'retouch'})
 const next=Uint8Array.from(picView.indices);next[index]=colorIndex;picView.indices=next
 picView.last=null
 picView.lastRetouch={index,from:oldIndex,to:colorIndex,fromColor:oldColor,toColor:newColor}
 picView.compare=false;picView.notice='';picView.retouchNotice=''
 picView.keep=null;picView.change=null
 syncMergedDraft()
 renderPicture()
}
function moveRetouch(dx,dy){
 if(!picView||!retouchPanelOpen||picView.compare)return
 const picked=retouchCell(),w=picView.w,h=picView.h
 if(picked==null){selectRetouchCell(Math.floor((h-1)/2)*w+Math.floor((w-1)/2));return}
 const x=Math.max(0,Math.min(w-1,picked%w+dx)),y=Math.max(0,Math.min(h-1,Math.floor(picked/w)+dy))
 selectRetouchCell(y*w+x)
}
function retouchLensPickAt(e){
 if(!picView||!retouchPanelOpen||picView.compare)return
 const canvas=$('retouchLens'),rect=canvas.getBoundingClientRect?.()
 if(!rect||!rect.width||!rect.height)return
 const left=rect.left||0,top=rect.top||0
 const clientX=Number.isFinite(e.clientX)?e.clientX:left+(e.offsetX||0)
 const clientY=Number.isFinite(e.clientY)?e.clientY:top+(e.offsetY||0)
 const x=(clientX-left)*240/rect.width,y=(clientY-top)*240/rect.height
 const win=retouchWindow(),dx=Math.floor(x/win.cell),dy=Math.floor(y/win.cell)
 const gx=win.x+dx,gy=win.y+dy
 if(gx<0||gy<0||gx>=picView.w||gy>=picView.h)return
 selectRetouchCell(gy*picView.w+gx)
}
function openRetouchPanel(){
 if(!picView||picView.palette.length<2)return
 mergePanelOpen=false
 retouchPanelOpen=true
 picView.compare=false;picView.notice='';picView.retouchNotice='';picView.keep=null;picView.change=null
 if(retouchSelected!=null&&retouchSelected>=picView.w*picView.h)retouchSelected=null
 renderPicture()
 $('retouchLens').focus?.({preventScroll:true})
}
function closeRetouchPanel(){
 retouchPanelOpen=false
 if(picView){picView.compare=false;picView.retouchNotice='';picView.notice=''}
 renderPicture()
 $('openRetouch').focus?.({preventScroll:true})
}
$('openMerge').onclick=()=>mergePanelOpen?closeMergePanel():openMergePanel()
$('mergeClose').onclick=closeMergePanel
$('openRetouch').onclick=()=>retouchPanelOpen?closeRetouchPanel():openRetouchPanel()
$('retouchClose').onclick=closeRetouchPanel
$('sample').onclick=picturePickAt
$('retouchLens').onclick=retouchLensPickAt
$('retouchLeft').onclick=()=>moveRetouch(-1,0)
$('retouchUp').onclick=()=>moveRetouch(0,-1)
$('retouchDown').onclick=()=>moveRetouch(0,1)
$('retouchRight').onclick=()=>moveRetouch(1,0)
$('retouchLens').onkeydown=e=>{
 if(e.key==='ArrowLeft'){e.preventDefault();moveRetouch(-1,0)}
 else if(e.key==='ArrowRight'){e.preventDefault();moveRetouch(1,0)}
 else if(e.key==='ArrowUp'){e.preventDefault();moveRetouch(0,-1)}
 else if(e.key==='ArrowDown'){e.preventDefault();moveRetouch(0,1)}
}
$('retouchCompare').onclick=()=>{
 if(!picView?.history.length)return
 picView.compare=!picView.compare;picView.notice='';picView.retouchNotice=''
 renderPicture()
}
$('retouchUndo').onclick=undoEdit
$('retouchBox').onkeydown=e=>{
 if(e.key!=='Escape')return
 e.preventDefault?.();e.stopPropagation?.()
 closeRetouchPanel()
}
$('mergeSwap').onclick=()=>{
 if(!picView||picView.compare||picView.keep==null||picView.change==null||picView.keep===picView.change)return
 const keep=picView.keep;picView.keep=picView.change;picView.change=keep
 picView.notice='';picView.compare=false
 renderPicture()
}
$('mergeCompare').onclick=()=>{
 if(!picView?.history.length)return
 picView.compare=!picView.compare;picView.notice='';picView.retouchNotice=''
  if(picView.compare){picView.keep=null;picView.change=null}
  renderPicture()
}
$('mergeApply').onclick=applyMergeChoice
$('mergeUndo').onclick=undoEdit
$('mergeBox').onkeydown=e=>{
 if(e.key!=='Escape')return
 e.preventDefault?.();e.stopPropagation?.()
 closeMergePanel()
}
$('fromPicture').onclick=$('replacePic').onclick=()=>$('picture').click()
$('picture').onchange=async e=>{
 const file=e.target.files[0]
 e.target.value=''
 if(!file||!$('shelf').open)return
 const current=shelfTask()
 photo=null;clearSample()
 $('gallery').hidden=true
 $('maker').hidden=false
 $('shelfTitle').textContent='用图片制作'
 $('name').value=file.name.replace(/\.[^.]+$/,'').slice(0,28)
 $('details').textContent='正在读取图片…'
 $('shelf').scrollTop=0
 $('replacePic').focus?.({preventScroll:true})
 let img
 try{
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>32000000)throw Error()
  img=await createImageBitmap(file)
  if(!current())return
  const f=Math.min(1,1440/Math.max(img.width,img.height))
  photo=make(Math.max(1,Math.round(img.width*f)),Math.max(1,Math.round(img.height*f)))
  const g=photo.getContext('2d')
  g.fillStyle='white';g.fillRect(0,0,photo.width,photo.height)
  g.drawImage(img,0,0,photo.width,photo.height)
  makePicture()
 }catch{
  if(!current())return
  photo=null;clearSample()
  $('pictureStatus').textContent='请选择可读取的 PNG、JPEG 或 WebP 图片，文件不超过 32 MB。'
 }finally{img?.close()}
}
$('tolerance').onchange=$('tidy').onchange=()=>makePicture()
$('discardKeep').onclick=()=>{pendingPicture=null;$('pictureDiscard').hidden=true}
$('discardApply').onclick=()=>{
 if(!pendingPicture)return
 const state=pendingPicture;pendingPicture=null
 $('pictureDiscard').hidden=true
 applyPictureControls(state)
 makePicture(true)
}
for(const [id,input] of [['length','customLength'],['limit','customLimit']]){
 $(id).onchange=()=>{
  customField()
  if($(id).value==='custom'){
   let value=''
   if(draft){
    if(id==='length')value=longEdge(draft)
    else value=pictureTolerance(draft)==null?pictureLimit(draft):draft.palette.length
   }
   $(input).value=value
   $(input).focus?.();$(input).select?.()
  }
  makePicture()
 }
 $(input).oninput=()=>makePicture()
}
$('cancelPic').onclick=()=>{
 if(resizeSource){$('shelf').close();return}
 resetShelf();$('fromPicture').focus?.()
}
function pictureReference(canvas){
 // Flat artwork usually compresses well as PNG. Reopening it for a new
 // size should not introduce JPEG artefacts around every sharp edge.
 const png=canvas.toDataURL('image/png')
 return png.length<=1000000?png:canvas.toDataURL('image/jpeg',.94)
}
$('maker').onsubmit=async e=>{
 e.preventDefault()
 if(!draft||$('createArt').disabled||!$('shelf').open)return
 const a=draft
 const matched=!mergedDraft&&existingSize
 if(matched){
  selectWork(matched);$('shelf').close();return
 }
 // Always store the swatches that actually carry beads. Existing codes stay
 // untouched in their original order; the editor still keeps zero-use
 // swatches available for undoing or changing back before save.
 const layer=decode(a.boards[0].layers[0])
 if(usedColorCount(a.palette,layer)!==a.palette.length){
  const compact=compactPicture(a.palette,layer)
  a.palette=clonePalette(compact.palette);a.boards[0].layers=[encode(compact.indices)]
  delete a.boards[0].route
 }
 a.title=$('name').value.trim()
 if(!a.title){$('pictureStatus').textContent='请填写作品名。';$('name').focus?.();return}
 const current=shelfTask()
 pictureBusy(true)
 $('pictureStatus').textContent=''
 try{
  a.reference||=pictureReference(photo)
  await storeArtwork(a)
  if(!current()){if($('shelf').open)tiles();return}
  const resized=!!resizeSource
  selectWork(a);$('shelf').close()
  note(resized?'已另存新版本 · 可从顶部切回原版':online?'作品已加入本机作品库':'作品已加入本地作品库')
 }catch{
  if(current())$('pictureStatus').textContent=online?'未能保存，请检查浏览器存储权限和剩余空间。':'未能保存，请检查作品文件夹的写入权限。'
 }finally{if(current())pictureBusy(false)}
}
