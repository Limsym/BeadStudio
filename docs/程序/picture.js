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
function makePicture(){
 if(!photo)return
 let edge=+$('length').value,f=edge/Math.max(photo.width,photo.height)
 let w=Math.round(photo.width*f),h=Math.round(photo.height*f)
 if(Math.min(w,h)<8){draft=null;$('createArt').disabled=true;msg('图片过长，请增大网格或换一张图片。');return}
 let a=make(w,h),g=a.getContext('2d')
 g.imageSmoothingQuality='high';g.drawImage(photo,0,0,w,h)
 const rgba=g.getImageData(0,0,w,h).data
 const {colors,indices}=reduceColors(rgba,+$('limit').value)
 let palette=colors.map((color,i)=>[String.fromCharCode(65+Math.floor(i/9))+(i%9+1),'#'+color.toUpperCase(),color])
 paintGrid(a,[indices],colorBytes(palette))
 let c=$('sample'),sc=c.getContext('2d')
 sc.clearRect(0,0,240,240);sc.imageSmoothingEnabled=false;let z=240/edge;sc.drawImage(a,(240-w*z)/2,(240-h*z)/2,w*z,h*z)
 $('details').textContent=w+' × '+h+'　·　'+palette.length+' 色　·　单层拼图，透明区域以白色填充。'
 $('createArt').disabled=false;msg('')
 draft={format:'bead-art-1',id:'pic-'+crypto.randomUUID(),revision:1,title:'',series:'图片制版',defaultSize:0,
 palette,lessons:[['整幅铺色','先从用量最大的颜色开始，放大检查细节。用「填充」铺好相连的色块，点色卡在原地换色。']],
 boards:[{w,h,name:'原比例',layers:[encode(indices)]}]}
}
$('fromPicture').onclick=()=>$('picture').click()
$('picture').onchange=async e=>{
 let file=e.target.files[0];e.target.value='';if(!file)return
 try{
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>32000000)throw Error()
 const img=await createImageBitmap(file)
 let f=Math.min(1,1440/Math.max(img.width,img.height))
 photo=make(Math.max(1,Math.round(img.width*f)),Math.max(1,Math.round(img.height*f)))
 let g=photo.getContext('2d');g.fillStyle='white';g.fillRect(0,0,photo.width,photo.height);g.drawImage(img,0,0,photo.width,photo.height);img.close()
 $('name').value=file.name.replace(/\.[^.]+$/,'').slice(0,28)
 $('maker').hidden=false;makePicture();$('shelf').scrollTop=$('shelf').scrollHeight
 }catch{msg('请选择可读取的 PNG、JPEG 或 WebP 图片，文件不超过 32 MB。')}
}
$('length').onchange=$('limit').onchange=makePicture
$('cancelPic').onclick=()=>{$('maker').hidden=true;draft=photo=null;msg('')}
$('maker').onsubmit=async e=>{
 e.preventDefault();if(!draft||!$('name').value.trim())return
 let a=draft;a.title=$('name').value.trim()
 $('createArt').disabled=true
 try{
 a.reference||=photo.toDataURL('image/jpeg',.94)
 await storeArtwork(a)
 selectWork(a);$('shelf').close();draft=photo=null
 note(online?'作品已加入本机作品库':'作品已加入本地作品库')
 }catch{msg(online?'未能保存，请检查浏览器存储权限和剩余空间。':'未能保存，请检查作品文件夹的写入权限。')}
 finally{$('createArt').disabled=false}
}
