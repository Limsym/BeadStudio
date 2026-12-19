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
// Opening the reference and exporting a backup can race. They must use the
// same verified download, even when a new deployment reuses an artwork ID.
function loadOriginal(art){
 const task=deferredArt.get(art)
 if(!task)return Promise.resolve(true)
 if(task.pending)return task.pending
 task.failed=task.mismatch=false
 task.pending=getWebJSON('./'+task.file).then(value=>{
  const full=verifyArt(value)
  if(!compatibleBoards(art,full)){
   task.mismatch=true
   throw Error('Artwork mismatch')
  }
  art.reference=full.reference
  deferredArt.delete(art)
  if(ART===art)ref.src=art.reference
  return true
 }).catch(()=>{
  task.failed=true;task.pending=null
  if(ART===art)draw()
  return false
 })
 return task.pending
}
async function getWebJSON(url){
 const response=await fetch(url,{cache:'no-cache'})
 if(!response.ok)throw Error('HTTP '+response.status)
 return response.json()
}
let lastWebText=null,webBlocked=false,webDirty=false,webWriting=false
const changedElsewhere='另一标签页已更新当前画板。为防止覆盖，本页已暂停保存。'
const storageUnavailable='浏览器未能保存进度。请先导出进度 JSON，再检查站点存储权限和剩余空间。'
function webStatus(reason=''){
 const conflict=reason===changedElsewhere
 const state=reason?'bad':webWriting?'busy':'ok'
 const label=conflict&&!webDirty?'有新进度':reason?'未保存 · 备份':webWriting?'正在保存进度':'✓ 已存浏览器'
 const detail=reason||(webWriting?'正在保存到当前浏览器，请稍等再关闭网页。':'进度保存在当前浏览器。换设备前请下载完整备份。')
 saveIndicator(state,label,detail)
 $('saved').textContent=reason?'已暂停':webWriting?'保存中…':'自动保存'
 $('saveWarning').textContent=reason+(conflict?(webDirty?' 请先导出本页进度，再载入最新记录。':' 载入最新记录后可继续拼制。'):'')
 $('saveWarning').hidden=!reason
 $('refreshBook').hidden=!conflict
 $('retryWrite').hidden=reason!==storageUnavailable||webBlocked
}
function blockWebSave(reason){
 webBlocked=true
 webStatus(reason)
 note(reason===changedElsewhere&&!webDirty?'另一页有新进度，点顶部载入':'自动保存已暂停，请先备份')
}
// A camera change is not a drawing conflict. On a write from another tab,
// keep its other boards and this tab's live view. Never combine two different
// sets of marks for the current board or drop outstanding local changes.
function sameMarks(a,b){
 if(a&&b)return a.placed===b.placed
 return !a&&!b||!decode((a||b).placed).some(Boolean)
}
function reconcileWeb(text){
 if(text===lastWebText)return true
 if(text===null)return false
 try{
  const previous=lastWebText===null?{works:{}}:decodeBook(lastWebText)
  const remote=decodeBook(text)
  for(const [id,a] of catalog)verifyEntry(a,remote.works[id])
  for(const [id,entry] of Object.entries(book.works)){
   if(!catalog.has(id))continue
   for(const [size,mine] of Object.entries(entry.boards)){
    const old=previous.works[id]?.boards[size],theirs=remote.works[id]?.boards[size]
    const live=id===workID&&size===key
    if(!live&&sameMarks(mine,old))continue
    if(!sameMarks(theirs,old)&&!sameMarks(theirs,mine))return false
    const next=remote.works[id]??={current:size,boards:{}}
    next.boards[size]=mine
    if(live)next.current=size
   }
  }
  remote.active=workID
  snapshots=remote.works[workID].boards
  book=remote
  lastWebText=text
  return true
 }catch{return false}
}
window.addEventListener('storage',e=>{
 if(!online||!ready||webBlocked||e.key!==webKey&&e.key!==null)return
 try{
  if(!reconcileWeb(localStorage.getItem(webKey)))blockWebSave(changedElsewhere)
 }catch{blockWebSave(storageUnavailable)}
})
function commitWeb(){
 if(webBlocked)return
 try{
  if(!reconcileWeb(localStorage.getItem(webKey))){blockWebSave(changedElsewhere);return}
  const text=encodeBook()
  if(text!==lastWebText)localStorage.setItem(webKey,text)
  lastWebText=text;webDirty=false
  webStatus()
 }catch{webStatus(storageUnavailable)}
}
async function saveWeb(changed=false){
 webDirty||=changed
 if(webBlocked){
  if(changed&&!$('refreshBook').hidden)webStatus(changedElsewhere)
  return
 }
 // Serialize the read/compare/write sequence across browser tabs. A queued
 // write uses the latest in-memory book, even after another quick stroke.
 if(webWriting)return
 try{
  const locks=window.navigator?.locks
  if(!locks){commitWeb();return}
  webWriting=true
  webStatus()
  await locks.request('BeadStudio:online:write',()=>{
   webWriting=false
   commitWeb()
  })
 }catch{
  webWriting=false
  // A storage event may already have reported a conflict while we waited.
  if(!webBlocked)webStatus(storageUnavailable)
 }
}
$('refreshBook').onclick=()=>{
 if(webDirty&&!confirm('载入将放弃本页未保存的修改。请先导出进度 JSON。确定已备份并载入最新记录吗？'))return
 webDirty=false
 location.reload()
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
 await storeArtwork(a)
 selectWork(a);$('shelf').close()
}
async function webStart(){
 $('linktitle').textContent='正在打开拼豆工坊'
 $('linkdesc').textContent='正在读取图纸和本机进度…'
 linker.querySelector('.tag').textContent='BeadStudio　 /　 拼豆工坊'
 linker.querySelector('.fine').textContent='图片制版和进度保存在当前浏览器。'
 $('attach').hidden=true;linker.showModal()
 $('linker').oncancel=e=>e.preventDefault()
 $('galleryHint').textContent='作品和进度保存在当前浏览器，只在本机处理。可导入作品包或完整备份。'
 $('reload').textContent='导入作品包'
 $('reload').onclick=()=>$('packFile').click()
 $('packFile').onchange=async e=>{
  let file=e.target.files[0];e.target.value='';if(!file)return
  try{
   const value=await readBackupFile(file)
   if(value.format===backupFormat){previewRestore(value);return}
   await addWebArt(value);note('已加入本机作品库')
  }
  catch(err){msg('未添加作品，请检查文件格式、重复编号或浏览器存储权限。')}
 }
 $('whereSaved').textContent='网页版按作品和尺寸自动保存在当前浏览器。清除站点数据或换设备前，在「存档与导出」下载完整备份。新设备点「导入备份」并勾选要恢复的尺寸。也可导入原来的单尺寸 JSON。'
 try{
  const [paths,fast]=await Promise.all([getWebJSON('./catalog.json'),
   typeof DecompressionStream==='function'?getWebJSON('./preview.json').catch(()=>({})):{}])
  if(!Array.isArray(paths)||!paths.length)throw Error('Empty catalog')
  let results=await Promise.allSettled(paths.map(async file=>{
    if(!/^作品\/[^/]+\.bead\.json$/.test(file))throw Error('Invalid artwork path')
    if(fast[file])try{return await quickBoard(fast[file],file)}catch{}
    return verifyArt(await getWebJSON('./'+file))
  }))
  for(let result of results)if(result.status==='fulfilled')catalog.set(identity(result.value),result.value)
  if(!catalog.size)throw Error('Missing artwork')
  for(let art of await userArt().catch(()=>[])){
   try{verifyArt(art);if(!catalog.has(identity(art)))catalog.set(identity(art),art)}catch{}
  }
  book={format,active:'',works:{}}
  let warning=''
  try{
   lastWebText=localStorage.getItem(webKey)
   if(lastWebText!==null)book=decodeBook(lastWebText)
  }catch{
   warning=lastWebText===null?storageUnavailable:'本机存档无法读取，已保留原数据并暂停写入。请先导出当前进度，检查原存档后再继续。'
  }
  for(let [id,a] of catalog){
   try{verifyEntry(a,book.works[id])}
   catch{
    delete book.works[id]
    warning='有旧进度与当前图纸不匹配。已暂停保存以保留原数据，请先导出进度 JSON。'
   }
  }
  selectWork(catalog.get(book.active)||catalog.values().next().value)
  document.body.classList.add('connected');loading=false;ready=true
  linker.close();bounds()
  if(warning)blockWebSave(warning)
  else webStatus()
 }catch(e){
  console.error(e)
  $('linktitle').textContent='没有加载到作品'
  $('linkdesc').textContent='请检查网络连接，稍后重新加载。'
  $('attach').hidden=false;$('attach').textContent='重新加载';$('attach').onclick=()=>location.reload()
 }
}
