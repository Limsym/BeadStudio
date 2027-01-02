// Static hosting uses browser-only storage. File mode is handled by session.js.
const webKey='BeadStudio:online:1'
const deferredArt=new WeakMap()
async function quickBoard(raw,file){
 const stream=new Blob([decode(raw)]).stream().pipeThrough(new DecompressionStream('gzip'))
 return boardPreview(await new Response(stream).json(),file)
}
function boardPreview(art,file){
 const b=art.boards[art.defaultSize],canvas=make(b.w,b.h)
 paintGrid(canvas,b.layers.map(decode),colorBytes(art.palette))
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
 const options={cache:'no-cache'}
 if(typeof AbortSignal!=='undefined'&&AbortSignal.timeout){
  options.signal=AbortSignal.timeout(url.endsWith('.bead.json')?90000:20000)
 }
 const response=await fetch(url,options)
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
function sameProgress(a,b){
 return sameMarks(a,b)&&JSON.stringify(a?.rounds)===JSON.stringify(b?.rounds)
}
function sameMarks(a,b){
 if(a&&b)return a.placed===b.placed&&JSON.stringify(a.offColor)===JSON.stringify(b.offColor)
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
    if(!live&&sameProgress(mine,old))continue
    if(!sameProgress(theirs,old)&&!sameProgress(theirs,mine))return false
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
// The workshop needs every edition of the requested work for save validation.
// Keep this separate from the single-board payload the game downloads.
async function gameArt(target,personal){
 const [id,size]=target.split('/')
 const result={published:true,works:[],warning:''}
 if((await personal).works.some(a=>identity(a)===id))return result
 try{
  if(!/^[a-z0-9_-]+@[0-9]+$/.test(id))throw Error('Invalid work ID')
  const {file,art}=await getWebJSON('./previews/'+id+'.json')
  if(!/^作品\/[^/]+\.bead\.json$/.test(file)||identity(art)!==id||
     !art.boards.some(b=>sizeID(b)===size&&playableChart(b)))throw Error('Unknown edition')
  result.works.push(boardPreview(art,file))
 }catch{result.warning='无法读取这张搬豆图纸。'}
 return result
}
// The static shelf contains metadata, compact thumbnails, and one starter.
// Do not hydrate a work just to display or search a card.
const previewJobs=new WeakMap(),previewQueue=[]
let previewsInFlight=0
function drainPreviews(){
 while(previewsInFlight<3&&previewQueue.length){
  const next=previewQueue.shift()
  previewsInFlight++
  next().finally(()=>{previewsInFlight--;drainPreviews()})
 }
}
function queuePreview(job){
 return new Promise((resolve,reject)=>{
  previewQueue.push(()=>job().then(resolve,reject))
  drainPreviews()
 })
}
function shelfIndex(){
 return typeof gardenShelf!=='undefined'&&gardenShelf?.format==='bead-shelf-1'?gardenShelf:null
}
function checkPreview(stub,art){
 if(identity(art)!==identity(stub)||art.boards.length!==stub.boards.length||
    art.defaultSize!==stub.defaultSize||art.lessons.length!==stub.lessons.length||
    art.boards.some((b,i)=>sizeID(b)!==sizeID(stub.boards[i])))throw Error('作品版本已变化，请刷新后再试。')
 return art
}
async function readPreview(stub){
 const shelf=shelfIndex()
 if(stub===shelf?.works[0]&&shelf.starter&&typeof DecompressionStream==='function'){
  try{return checkPreview(stub,await quickBoard(shelf.starter,stub.file))}
  catch{globalThis.performance?.mark('garden:starter-fallback')}
 }
 // A browser without streaming decompression needs at most this single
 // uncompressed preview. The original is reserved for viewing and export.
 const url='./previews/'+identity(stub)+'.json?v='+stub.version
 const data=await getWebJSON(url)
 if(data.file!==stub.file)throw Error('作品路径不匹配')
 if(globalThis.crypto?.subtle&&typeof TextEncoder!=='undefined'){
  const bytes=new TextEncoder().encode(JSON.stringify(data))
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  const version=Array.from(new Uint8Array(digest,0,6),n=>n.toString(16).padStart(2,'0')).join('')
  if(version!==stub.version)throw Error('作品数据已更新，请刷新后再试。')
 }
 return checkPreview(stub,boardPreview(data.art,data.file))
}
async function ensureArtwork(stub){
 if(stub.palette||!stub.file)return stub
 const id=identity(stub),current=catalog.get(id)
 if(current?.palette)return current
 if(!previewJobs.has(stub)){
  const task=queuePreview(async()=>{
   try{
    const art=await readPreview(stub)
    verifyEntry(art,book.works[id])
    if(catalog.get(id)===stub)catalog.set(id,art)
    return art
   }catch(error){
    globalThis.performance?.mark('garden:preview-error')
    throw error
   }finally{previewJobs.delete(stub)}
  })
  previewJobs.set(stub,task)
 }
 return previewJobs.get(stub)
}
async function publishedArt(){
 const result={published:true,works:[],warning:''}
 const shelf=shelfIndex()
 if(!Array.isArray(shelf?.works)||!shelf.works.length){
  // If the shelf script itself failed, keep the small practice board
  // available. Do not probe the whole catalog or fetch any originals.
  result.warning='作品目录未载入，刷新可重试。'
  try{
   const data=await getWebJSON('./previews/'+mintID+'.json')
   if(identity(data.art)===mintID&&/^作品\/[^/]+\.bead\.json$/.test(data.file))
    result.works.push(boardPreview(data.art,data.file))
  }catch{}
  return result
 }
 for(const a of shelf.works){
  if(!/^[a-z0-9_-]+@[0-9]+$/.test(identity(a))||!/^作品\/[^/]+\.bead\.json$/.test(a.file)||
     !/^[a-f0-9]{12}$/.test(a.version)||!validArtTags(a.tags)||!validArtCollection(a.collection)||!a.boards?.[a.defaultSize]||!a.lessons?.length){
   result.warning='部分图纸信息有误，刷新可重试。'
   continue
  }
  result.works.push(a)
 }
 return result
}
async function personalArt(){
 const result={published:false,works:[],warning:''}
 try{
  for(const a of await userArt()){
   try{result.works.push(verifyArt(a))}
   catch{result.warning='部分本机作品的格式有误，已保留原文件。'}
  }
 }catch{
  result.warning='未能读取本机作品库。请检查存储权限，关闭其他像素花园页面后刷新。'
 }
 return result
}
let webRemainder=null,loadShelfArt=null
async function webStart(){
 globalThis.performance?.mark('garden:opening')
 $('linktitle').textContent='正在打开像素花园'
 $('linkdesc').textContent='正在读取图纸和本机进度…'
 linker.querySelector('.tag').textContent='Pixel Garden　 /　 像素花园'
 linker.querySelector('.fine').textContent='图片制版和进度保存在当前浏览器。'
 $('attach').hidden=true;linker.showModal()
 $('linker').oncancel=e=>e.preventDefault()
 $('galleryHint').textContent='作品和进度保存在当前浏览器，只在本机处理。可导入作品包或完整备份。'
 $('reload').textContent='导入作品包'
 $('reload').onclick=()=>$('packFile').click()
 $('packFile').onchange=async e=>{
  let file=e.target.files[0];e.target.value='';if(!file)return
  const current=shelfTask()
  try{
   const value=await readBackupFile(file)
   if(!current())return
   if(value.format===backupFormat){previewRestore(value);return}
   await storeArtwork(value)
   if(!current()){if($('shelf').open)tiles();return}
   selectWork(value);$('shelf').close();note('已加入本机作品库')
  }
  catch(err){if(current())msg('未添加作品，请检查文件格式、重复编号或浏览器存储权限。')}
 }
 $('whereSaved').textContent='网页版按作品和尺寸自动保存在当前浏览器。清除站点数据或换设备前，在「存档与导出」下载完整备份。新设备点「导入备份」并勾选要恢复的尺寸。也可导入原来的单尺寸 JSON。'
 try{
  book={format,active:'',works:{}}
  let warning=''
  try{
   lastWebText=localStorage.getItem(webKey)
   if(lastWebText!==null)book=decodeBook(lastWebText)
  }catch{
   warning=lastWebText===null?storageUnavailable:'本机存档无法读取，已保留原数据并暂停写入。请先导出当前进度，检查原存档后再继续。'
  }
  const notices=[],hint=$('galleryHint').textContent
  function addSource(source,fromGame){
   if(source.warning)notices.push(source.warning)
   for(const a of source.works){
    const id=identity(a)
    if(catalog.has(id)){
     // Put the single preloaded preview back in catalogue order. Keep its
     // live object, including any original already fetched for this visit.
     if(catalog.get(id)===fromGame){
      catalog.delete(id)
      catalog.set(id,fromGame)
     }
     continue
    }
    try{verifyEntry(a,book.works[id])}
    catch{
     if(ready||!a.palette){
      // A late catalogue entry must not erase progress or interrupt the
      // active work. Leave the unrecognized entry in storage untouched.
      notices.push('「'+a.title+'」与旧进度不匹配，已保留存档并跳过这幅作品。')
      continue
     }
     delete book.works[id]
     warning='有旧进度与当前图纸不匹配。已暂停保存以保留原数据，请先导出进度 JSON。'
    }
    catalog.set(id,a)
   }
  }
  // Start as soon as the last used board is available. For a first visit,
  // start with the published default. A slower source only fills the shelf.
  const params=location.search?new URLSearchParams(location.search):{get:()=>null}
  const physicalTarget=params.get('work')
  const target=physicalTarget||params.get('ant')
  const myWorks=personalArt(),linked=target&&target!=='make'&&!physicalTarget
  const onlineWorks=linked?gameArt(target,myWorks):publishedArt()
  const first=await Promise.race([onlineWorks,myWorks])
  const resume=first.works.some(a=>identity(a)===book.active)
  const early=!target&&(resume||!book.active&&first.published&&first.works.length>0)
  function loadRest(source,fromGame){
   webRemainder=source.then(rest=>{
    addSource(rest,fromGame)
   if(ART&&artworkFamily(ART).length>1)updateSizeLabels()
    if($('shelf').open)tiles()
    $('galleryHint').textContent=[hint,...notices].join(' ')
    webRemainder=null
   })
  }
  if(early){
   addSource(first)
   loadRest(first.published?myWorks:onlineWorks)
  }else{
   const published=await onlineWorks
   addSource(published)
   addSource(await myWorks)
   if(linked){
    // Only browsing other works or checking an unknown import needs the full index.
    loadShelfArt=()=>{
     loadShelfArt=null
     $('galleryHint').textContent=hint+' 正在载入其余作品…'
     loadRest(publishedArt(),published.works[0])
    }
    $('openUpdates').addEventListener('click',()=>loadShelfArt?.(),{capture:true,once:true})
   }
  }
  if(!catalog.size)throw Error('Missing artwork')
  const [artID,size]=target?target.split('/'):[]
  const requested=catalog.get(artID)
  const board=requested?.boards.find(b=>sizeID(b)===size)
  const active=board?requested:catalog.get(book.active)
  let chosen=active||catalog.values().next().value
  let missed=!!(!target&&book.active&&!active)
  try{chosen=await ensureArtwork(chosen)}
  catch{
   // Limit startup recovery to one different work, never fan out. No
   // progress from an unavailable or incompatible edition is overwritten.
   const alternative=[...catalog.values()].find(a=>a!==chosen)
   if(!alternative)throw Error('没有可用图纸')
   missed=true
   notices.push('「'+chosen.title+'」未打开，进度已保留，可在作品库重试。')
   chosen=await ensureArtwork(alternative)
  }
  selectWork(chosen,board&&identity(chosen)===artID?size:undefined)
  globalThis.performance?.mark('garden:board-ready')
  globalThis.performance?.measure?.('garden:startup','garden:opening','garden:board-ready')
  $('galleryHint').textContent=[hint,...notices,early?'正在载入其余作品…':''].join(' ').trim()
  document.body.classList.add('connected');loading=false;ready=true
  if(warning)blockWebSave(warning)
  else{
   webStatus()
   if(missed)note('上次的作品暂未载入，原进度已保留')
   else if(!early&&notices.length)note('部分作品未加载，详见作品库')
  }
  linker.close();bounds()
  if(physicalTarget&&board&&workID===artID){
   choosePhysical(params.get('palette'))
   if(currentPhysical()){const group=physicalStats.groups.find(g=>g.code===location.hash.slice(1));if(group)focusPhysical(group.index)}
  }
  if(target&&!physicalTarget){
   // Consume the link once. A later refresh should resume the last edit.
   try{history.replaceState(history.state,'',location.pathname+location.hash)}catch{}
  }
  if(target&&!board&&!warning){
   openShelf()
   if(target==='make')$('fromPicture').focus()
   else msg('未找到这张图纸，请检查作品库。')
  }
 }catch(e){
  console.error(e)
  $('linktitle').textContent='没有加载到作品'
  $('linkdesc').textContent='请检查网络连接，稍后重新加载。'
  $('attach').hidden=false;$('attach').textContent='重新加载';$('attach').onclick=()=>location.reload()
 }
}
