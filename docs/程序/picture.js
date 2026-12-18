let photo=null,draft=null
function hex(rgb){return rgb.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('')}
function reduceColors(px,limit){
 let hist=new Map()
 for(let v of px){
  let k=hex(v)
  if(hist.has(k))hist.get(k).count++
  else hist.set(k,{v,count:1})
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
 function nearest(v){let best=Infinity,index=0
  colors.forEach(([r,g,b],i)=>{let dist=(r-v[0])**2+1.2*(g-v[1])**2+.8*(b-v[2])**2;if(dist<best){best=dist;index=i}})
  return index
 }
 for(let t=0;t<4;t++){
  let slots=colors.map(()=>[0,0,0,0])
  for(let {v,count} of hist.values()){let p=slots[nearest(v)];for(let k=0;k<3;k++)p[k]+=v[k]*count;p[3]+=count}
  colors=slots.filter(c=>c[3]).map(c=>c.slice(0,3).map(v=>v/c[3]))
 }
 colors.sort((a,b)=>a.reduce((n,x,i)=>n+(x-b[i])*[3,6,1][i],0))
 let list=colors.map(hex),unique=[...new Set(list)]
 return {colors:unique,indices:Uint8Array.from(px,v=>unique.indexOf(list[nearest(v)]))}
}
function makePicture(){
 if(!photo)return
 let edge=+$('length').value,f=edge/Math.max(photo.width,photo.height)
 let w=Math.round(photo.width*f),h=Math.round(photo.height*f)
 if(Math.min(w,h)<8){draft=null;$('createArt').disabled=true;msg('图片过长，请增大网格或换一张图片。');return}
 let a=make(w,h),g=a.getContext('2d')
 g.imageSmoothingQuality='high';g.drawImage(photo,0,0,w,h)
 let rgba=g.getImageData(0,0,w,h).data,px=[]
 for(let i=0;i<rgba.length;i+=4)px.push([rgba[i],rgba[i+1],rgba[i+2]])
 let {colors,indices}=reduceColors(px,+$('limit').value)
 let palette=colors.map((color,i)=>[String.fromCharCode(65+Math.floor(i/9))+(i%9+1),'#'+color.toUpperCase(),color])
 indices.forEach((k,i)=>{g.fillStyle='#'+colors[k];g.fillRect(i%w,Math.floor(i/w),1,1)})
 let c=$('sample'),sc=c.getContext('2d')
 sc.clearRect(0,0,240,240);sc.imageSmoothingEnabled=false;let z=240/edge;sc.drawImage(a,(240-w*z)/2,(240-h*z)/2,w*z,h*z)
 $('details').textContent=w+' × '+h+'　·　'+palette.length+' 色　·　单层拼图，透明区域以白色填充。'
 $('createArt').disabled=false;msg('')
 draft={format:'bead-art-1',id:'pic-'+crypto.randomUUID(),revision:1,title:'',series:'图片制版',defaultSize:0,
 reference:photo.toDataURL('image/jpeg',.94),palette,lessons:[['整幅铺色','先按面积从大到小填色，再放大检查细节。用「区域填充」完成相连的色块，也可以点色卡定位。']],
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
 verifyArt(a)
 if(online){await addWebArt(a);draft=photo=null;note('作品已加入本机作品库');return}
 let filename=a.title.replace(/[\\/:*?"<>|]/g,'_')+'-'+a.id.slice(4,12)+'.bead.json'
 let file=await shelfDir.getFileHandle(filename,{create:true})
 if((await file.getFile()).size)throw Error()
 let stream=await file.createWritable({mode:'exclusive'})
 try{await stream.write(JSON.stringify(a));await stream.close()}catch(e){try{await stream.abort()}catch{}throw e}
 let check=verifyArt(JSON.parse(await (await file.getFile()).text()))
 if(identity(check)!==identity(a))throw Error()
 catalog.set(identity(a),a);selectWork(a);$('shelf').close();draft=photo=null;note('作品已加入本地作品库')
 }catch{msg(online?'未能保存，请检查浏览器存储权限和剩余空间。':'未能保存，请检查作品文件夹的写入权限。')}
 finally{$('createArt').disabled=false}
}