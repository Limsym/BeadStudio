let photo=null,draft=null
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
 $('createArt').disabled=saving||!draft
 $('createArt').textContent=saving?'正在保存…':'保存并开始'
}
function clearSample(){
 draft=null
 $('sample').getContext('2d').clearRect(0,0,240,240)
 $('pictureColors').replaceChildren()
 $('details').textContent=$('pictureStatus').textContent=''
 $('createArt').disabled=true
}
function clearPicture(){
 photo=null;clearSample();pictureBusy(false)
 $('name').value=''
 $('maker').hidden=true
 $('gallery').hidden=false
 $('shelfTitle').textContent='我的作品库'
}
function makePicture(){
 if(!photo||$('length').disabled)return
 clearSample()
 const edge=+$('length').value,f=edge/Math.max(photo.width,photo.height)
 const w=Math.round(photo.width*f),h=Math.round(photo.height*f)
 if(Math.min(w,h)<8){
  $('pictureStatus').textContent='短边至少需要 8 格。请增加长边格数，或换一张图片。'
  return
 }
 const a=make(w,h),g=a.getContext('2d')
 g.imageSmoothingQuality='high';g.drawImage(photo,0,0,w,h)
 const rgba=g.getImageData(0,0,w,h).data
 const {colors,indices}=reduceColors(rgba,+$('limit').value)
 const palette=colors.map((color,i)=>[String.fromCharCode(65+Math.floor(i/9))+(i%9+1),'#'+color.toUpperCase(),color])
 paintGrid(a,[indices],colorBytes(palette))
 const sc=$('sample').getContext('2d'),z=240/edge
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
 draft={format:'bead-art-1',id:'pic-'+crypto.randomUUID(),revision:1,title:'',series:'图片制版',defaultSize:0,
  palette,lessons:[['整幅铺色','先从用量最大的颜色开始，放大检查细节。用「填充」铺好相连的色块，点色卡在原地换色。']],
  boards:[{w,h,name:'原比例',layers:[encode(indices)]}]}
 $('createArt').disabled=false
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
$('length').onchange=$('limit').onchange=makePicture
$('cancelPic').onclick=()=>{resetShelf();$('fromPicture').focus?.()}
$('maker').onsubmit=async e=>{
 e.preventDefault()
 if(!draft||$('createArt').disabled||!$('shelf').open)return
 const a=draft
 a.title=$('name').value.trim()
 if(!a.title){$('pictureStatus').textContent='请填写作品名。';$('name').focus?.();return}
 const current=shelfTask()
 pictureBusy(true)
 $('pictureStatus').textContent=''
 try{
  a.reference||=photo.toDataURL('image/jpeg',.94)
  await storeArtwork(a)
  if(!current()){if($('shelf').open)tiles();return}
  selectWork(a);$('shelf').close()
  note(online?'作品已加入本机作品库':'作品已加入本地作品库')
 }catch{
  if(current())$('pictureStatus').textContent=online?'未能保存，请检查浏览器存储权限和剩余空间。':'未能保存，请检查作品文件夹的写入权限。'
 }finally{if(current())pictureBusy(false)}
}
