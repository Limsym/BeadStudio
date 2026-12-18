// Static hosting uses browser-only storage. File mode is handled by session.js.
const webKey='BeadStudio:online:1'
const deferredArt=new WeakMap()
async function quickBoard(raw,file){
 const stream=new Blob([decode(raw)]).stream().pipeThrough(new DecompressionStream('gzip'))
 const art=await new Response(stream).json()
 const b=art.boards[art.defaultSize],canvas=make(b.w,b.h),g=canvas.getContext('2d')
 for(const layer of b.layers)decode(layer).forEach((c,i)=>{
  if(c!==255){g.fillStyle='#'+art.palette[c][2];g.fillRect(i%b.w,Math.floor(i/b.w),1,1)}
 })
 art.reference=canvas.toDataURL()
 deferredArt.set(art,{file,pending:false,failed:false})
 return verifyArt(art)
}
async function loadOriginal(art){
 const task=deferredArt.get(art)
 if(!task||task.pending)return
 task.pending=true;task.failed=false
 try{
  const r=await fetch('./'+task.file)
  if(!r.ok)throw Error('HTTP '+r.status)
  const full=verifyArt(await r.json())
  if(identity(full)!==identity(art))throw Error('Version mismatch')
  art.reference=full.reference
  deferredArt.delete(art)
  if(ART===art)ref.src=art.reference
 }catch{
  task.failed=true;task.pending=false
  if(ART===art)draw()
 }
}
function webStatus(ok){
 $('disk').dataset.state=ok?'ok':'bad'
 $('disk').textContent=ok?'✓ 保存在本机':'请手动备份'
 $('saved').textContent=ok?'浏览器已保存':'未保存'
}
function saveWeb(){
 try{localStorage.setItem(webKey,encodeBook());webStatus(true)}
 catch{webStatus(false)}
}
function userArt(a){
 return new Promise((resolve,reject)=>{
  let request=indexedDB.open('BeadStudioBrowserArtV1',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('art')
  request.onerror=()=>reject(request.error)
  request.onsuccess=()=>{
   let db=request.result
   try{
    let tx=db.transaction('art',a?'readwrite':'readonly'),store=tx.objectStore('art')
    let r=a?store.add(a,identity(a)):store.getAll()
    tx.oncomplete=()=>{db.close();resolve(r.result)}
    tx.onabort=()=>{db.close();reject(tx.error)}
   }catch(e){db.close();reject(e)}
  }
 })
}
async function addWebArt(a){
 verifyArt(a)
 if(catalog.has(identity(a)))throw Error('作品库已有此编号和版本。')
 await userArt(a)
 catalog.set(identity(a),a);selectWork(a);$('shelf').close()
}
async function webStart(){
 $('linktitle').textContent='正在打开拼豆工坊'
 $('linkdesc').textContent='正在读取图纸和本机进度…'
 linker.querySelector('.tag').textContent='BeadStudio　 /　 拼豆工坊'
 linker.querySelector('.fine').textContent='图片制版和进度保存在当前浏览器。'
 $('attach').hidden=true;linker.showModal()
 $('linker').oncancel=e=>e.preventDefault()
 $('disk').onclick=()=>dialog(false)
 $('galleryHint').textContent='每幅作品的进度保存在当前浏览器。导入的作品和图片只在本机处理，换设备前请导出备份。'
 $('reload').textContent='导入作品包'
 $('reload').onclick=()=>$('packFile').click()
 $('packFile').onchange=async e=>{
  let file=e.target.files[0];e.target.value='';if(!file)return
  try{if(file.size>16000000)throw Error();await addWebArt(JSON.parse(await file.text()));note('已加入本机作品库')}
  catch(err){msg('未添加作品，请检查文件格式、重复编号或浏览器存储权限。')}
 }
 $('whereSaved').textContent='网页版按作品和尺寸自动保存在当前浏览器。清除站点数据或换设备前，请导出进度 JSON。自制作品还需下载作品包，在新设备先导入作品包，再恢复进度。'
 async function get(url){
  let response=await fetch(url,{cache:'no-cache'})
  if(!response.ok)throw Error('HTTP '+response.status)
  return response.json()
 }
 try{
  const [paths,fast]=await Promise.all([get('./catalog.json'),
   typeof DecompressionStream==='function'?get('./preview.json').catch(()=>({})):{}])
  if(!Array.isArray(paths)||!paths.length)throw Error('Empty catalog')
  let results=await Promise.allSettled(paths.map(async file=>{
    if(!/^作品\/[^/]+\.bead\.json$/.test(file))throw Error('Invalid artwork path')
    if(fast[file])try{return await quickBoard(fast[file],file)}catch{}
    return verifyArt(await get('./'+file))
  }))
  for(let result of results)if(result.status==='fulfilled')catalog.set(identity(result.value),result.value)
  if(!catalog.size)throw Error('Missing artwork')
  for(let art of await userArt().catch(()=>[])){
   try{verifyArt(art);if(!catalog.has(identity(art)))catalog.set(identity(art),art)}catch{}
  }
  book={format,active:'',works:{}}
  let local=true
  try{
   let raw=localStorage.getItem(webKey)
   if(raw)book=decodeBook(raw)
  }catch{local=false}
  for(let [id,a] of catalog)try{verifyEntry(a,book.works[id])}catch{delete book.works[id];msg('该作品的旧进度与当前版本不一致。')}
  selectWork(catalog.get(book.active)||catalog.values().next().value)
  document.body.classList.add('connected');loading=false;ready=true
  webStatus(local);linker.close();bounds()
 }catch(e){
  console.error(e)
  $('linktitle').textContent='没有加载到作品'
  $('linkdesc').textContent='请检查网络连接，稍后重新加载。'
  $('attach').hidden=false;$('attach').textContent='重新加载';$('attach').onclick=()=>location.reload()
 }
}
