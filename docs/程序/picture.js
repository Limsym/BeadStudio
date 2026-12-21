let photo=null,draft=null,resizeSource=null,existingSize=null
// Each size gets its own palette and progress. Link versions without
// rewriting an older artwork, including versions made before resizing.
function isPicture(a){
 return a?.series==='图片制版'&&a.id.startsWith('pic-')&&a.lessons.length===1&&a.boards.length===1
}
function samePicture(a,b){
 return isPicture(a)&&isPicture(b)&&(a.pictureRoot||a.id)===(b.pictureRoot||b.id)&&a.reference===b.reference
}
function pictureSizes(a){
 return [...catalog.values()].filter(b=>samePicture(a,b)).sort((a,b)=>longEdge(a)-longEdge(b))
}
function longEdge(a){
 const b=a.boards[0]
 return Math.max(b.w,b.h)
}
function addPictureSizes(a){
 const menu=$('size')
 const {w,h}=a.boards[0]
 menu.children[0].textContent=w+' × '+h+'　'+a.palette.length+' 色'
 for(const other of pictureSizes(a)){
  if(identity(a)===identity(other))continue
  const {w,h}=other.boards[0]
  menu.append(new Option(w+' × '+h+'　'+other.palette.length+' 色','picture:'+identity(other)))
 }
 menu.append(new Option('调整长边格数…','resize'))
}
function selectedLength(){
 return Number($('length').value==='custom'?$('customLength').value:$('length').value)
}
function customField(){
 const custom=$('length').value==='custom'
 $('customRow').hidden=!custom
 $('customLength').disabled=!custom||$('length').disabled
}
function setLength(edge){
 const menu=$('length')
 menu.value=String(edge)
 if(menu.value!==String(edge)){
  menu.value='custom'
  $('customLength').value=edge
 }
 customField()
}
function pictureLimit(a){
 const limits=[16,32,48]
 return limits.includes(a.colorLimit)?a.colorLimit:limits.find(n=>n>=a.palette.length)||48
}
async function resizePicture(){
 if(!isPicture(ART)||!ready||$('shelf').open)return
 resetShelf()
 const source=resizeSource=ART
 $('shelfTitle').textContent='调整长边格数'
 $('gallery').hidden=true;$('maker').hidden=false
 $('pictureHelp').hidden=$('replacePic').hidden=true
 $('resizeHelp').hidden=false
 $('cancelPic').textContent='返回拼板'
 $('name').value=source.title;$('name').readOnly=true
 $('limit').value=pictureLimit(source)
 setLength(longEdge(source))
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
function reduceColors(rgba,limit){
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
 for(const id of ['name','length','limit','cancelPic','replacePic'])$(id).disabled=saving
 customField()
 $('limit').disabled=saving||!!existingSize
 $('createArt').disabled=saving||!draft||!!existingSize&&existingSize===resizeSource
 let action=resizeSource?'另存并开始':'保存并开始'
 if(existingSize)action=existingSize===resizeSource?'当前尺寸':'继续这个尺寸'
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
 if($('length').value==='custom'&&(!Number.isInteger(selectedLength())||selectedLength()<8||selectedLength()>224))setLength(32)
 photo=resizeSource=null;clearSample();pictureBusy(false)
 $('name').value='';$('name').readOnly=false
 $('pictureHelp').hidden=$('replacePic').hidden=false
 $('resizeHelp').hidden=true
 $('cancelPic').textContent='返回作品库'
 $('maker').hidden=true
 $('gallery').hidden=false
 $('shelfTitle').textContent='我的作品库'
}
function makePicture(){
 if(!photo||$('length').disabled)return
 clearSample()
 pictureBusy(false)
 const edge=selectedLength()
 if(!Number.isInteger(edge)||edge<8||edge>224){
  $('pictureStatus').textContent='长边请输入 8 到 224 之间的整数。'
  return
 }
 // A saved board is the authoritative preview. Resampling its JPEG again
 // could shift a colour or erase a tiny detail that the player already saw.
 existingSize=resizeSource&&pictureSizes(resizeSource).find(a=>longEdge(a)===edge)
 if(existingSize){
  draft=existingSize
  $('limit').value=pictureLimit(draft)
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
 const a=make(w,h),g=a.getContext('2d')
 g.imageSmoothingQuality='high';g.drawImage(photo,0,0,w,h)
 const rgba=g.getImageData(0,0,w,h).data
 const {colors,indices}=reduceColors(rgba,+$('limit').value)
 const palette=colors.map((color,i)=>[String.fromCharCode(65+Math.floor(i/9))+(i%9+1),'#'+color.toUpperCase(),color])
 draft={format:'bead-art-1',id:'pic-'+crypto.randomUUID(),revision:1,title:'',series:'图片制版',defaultSize:0,
  palette,colorLimit:+$('limit').value,lessons:[['整幅铺色','先从用量最大的颜色开始，放大检查细节。用「填充」铺好相连的色块，点色卡在原地换色。']],
  boards:[{w,h,name:'原比例',layers:[encode(indices)]}]}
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
$('length').onchange=()=>{
 customField()
 if(!$('customRow').hidden){
  $('customLength').value=draft?longEdge(draft):''
  $('customLength').focus?.();$('customLength').select?.()
 }
 makePicture()
}
$('customLength').oninput=$('limit').onchange=makePicture
$('cancelPic').onclick=()=>{
 if(resizeSource){$('shelf').close();return}
 resetShelf();$('fromPicture').focus?.()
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
  a.reference||=photo.toDataURL('image/jpeg',.94)
  await storeArtwork(a)
  if(!current()){if($('shelf').open)tiles();return}
  const resized=!!resizeSource
  selectWork(a);$('shelf').close()
  note(resized?'已另存新尺寸 · 可从顶部切回原尺寸':online?'作品已加入本机作品库':'作品已加入本地作品库')
 }catch{
  if(current())$('pictureStatus').textContent=online?'未能保存，请检查浏览器存储权限和剩余空间。':'未能保存，请检查作品文件夹的写入权限。'
 }finally{if(current())pictureBusy(false)}
}
