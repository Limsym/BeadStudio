let photo=null,draft=null,resizeSource=null,existingSize=null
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
function addPictureSizes(a){
 const menu=$('size')
 const label=art=>{
  const {w,h}=art.boards[0],t=pictureTolerance(art)
  const colors=t==null?'≤'+pictureLimit(art)+'色':art.palette.length+'色 · '+mergeLevels[t].label
  return w+'×'+h+'　'+colors+(art.pixelTidy?' · 已整理':'')
 }
 menu.children[0].textContent=label(a)
 for(const other of pictureSizes(a)){
  if(identity(a)===identity(other))continue
  menu.append(new Option(label(other),'picture:'+identity(other)))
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
 for(const id of ['name','length','limit','tidy','cancelPic','replacePic'])$(id).disabled=saving
 customField()
 $('createArt').disabled=saving||!draft||!!existingSize&&existingSize===resizeSource
 let action=resizeSource?'另存并开始':'保存并开始'
 if(existingSize)action=existingSize===resizeSource?'当前版本':'继续这个版本'
 $('createArt').textContent=saving?'正在保存…':action
}
function clearSample(){
 draft=existingSize=null
 $('sample').getContext('2d').clearRect(0,0,240,240)
 $('pictureColors').replaceChildren()
 $('details').textContent=$('pictureStatus').textContent=''
 $('createArt').disabled=true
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
 const {width:w,height:h}=canvas,g=canvas.getContext('2d')
 g.imageSmoothingEnabled=!tidy||photo.width>w
 g.imageSmoothingQuality='high'
 g.drawImage(photo,0,0,w,h)
 const rgba=g.getImageData(0,0,w,h).data
 const ratio=Math.min(photo.width/w,photo.height/h)
 if(tidy&&ratio>=2){
  const n=Math.max(w,h)<24&&ratio>=9?9:ratio>=5?5:3
  const detail=make(n*w,n*h).getContext('2d')
  // Inspect the source itself. Averaging each probe would
  // already turn two flat fills into several intermediate shades.
  detail.imageSmoothingEnabled=false
  detail.drawImage(photo,0,0,n*w,n*h)
  snapFlatEdges(rgba,w,h,detail.getImageData(0,0,n*w,n*h).data,n)
 }
 return rgba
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
function makePicture(){
 if(!photo||$('length').disabled)return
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
 existingSize=resizeSource&&pictureSizes(resizeSource).find(a=>
  longEdge(a)===edge&&pictureLimit(a)===limit&&pictureTolerance(a)===level&&(a.pixelTidy===true)===tidy)
 if(existingSize){
  draft=existingSize
  showPicture(draft)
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
}
function showPicture(art,canvas,grid){
 const {palette}=art,{w,h,layers}=art.boards[0]
 const indices=grid||decode(layers[0]),a=canvas||make(w,h)
 paintGrid(a,[indices],colorBytes(palette))
 const sc=$('sample').getContext('2d'),z=240/Math.max(w,h)
 sc.imageSmoothingEnabled=false
 sc.drawImage(a,(240-w*z)/2,(240-h*z)/2,w*z,h*z)
 const amounts=palette.map(()=>0)
 for(const c of indices)amounts[c]++
 $('pictureColors').replaceChildren(...palette.map(([code,rgb],i)=>{
  const sample=document.createElement('span')
  sample.style.background=rgb
  sample.style.flexGrow=amounts[i]
  sample.title=code+' · '+rgb+' · '+fmt(amounts[i])+' 颗'
  return sample
 }))
 $('details').textContent=w+' × '+h+' · '+fmt(w*h)+' 颗 · '+palette.length+' 色'
 pictureBusy(false)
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
$('tolerance').onchange=$('tidy').onchange=makePicture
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
 $(input).oninput=makePicture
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
 if(existingSize){
  selectWork(a);$('shelf').close();return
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
