// Each portable backup is scoped to one work. Other works, local paths and
// storage credentials never enter the file.
const backupFormat='bead-backup-1',recovery=new Map()
let reviewing=null,restoring=false,fileVisit=0
function resetArtDownloads(){
 $('packArt').disabled=$('portable').disabled=false
 $('packArt').textContent='仅作品包'
 $('portable').textContent='下载完整备份'
}
function showSaveOptions(){
 fileVisit++
 resetArtDownloads()
 const done=filled.reduce((a,b)=>a+b,0)
 $('filedesc').textContent=ART.title+' · '+w+' × '+h+' · 已拼 '+fmt(done)+' / '+fmt(total)+' 颗'
 pngBusy(false,false)
 $('one').textContent='第 '+pad(st)+' 层蓝图'
 $('one').hidden=N===1
 $('mine').disabled=$('reset').disabled=!done
 $('fileMessage').textContent=''
 $('recover').hidden=!recovery.has(workID)
}
function saveJSON(value,name){
 download(new Blob([JSON.stringify(value)],{type:'application/json'}),name+'.json')
 $('modal').close()
}
function compatibleBoards(a,b){
 if(identity(a)!==identity(b)||a.palette.length!==b.palette.length||a.boards.length!==b.boards.length)return false
 if(a.palette.some((p,i)=>p[0]!==b.palette[i][0]||p[2].toLowerCase()!==b.palette[i][2].toLowerCase()))return false
 return a.boards.every(board=>{
  const match=b.boards.find(other=>sizeID(other)===sizeID(board))
  return match&&match.layers.length===board.layers.length&&board.layers.every((v,i)=>v===match.layers[i])
 })
}
function portableData(art){
 const entry={current:key,boards:{...snapshots,[key]:snapshot()}}
 verifyEntry(art,entry)
 return {format:backupFormat,art,entry}
}
$('backup').onclick=()=>saveJSON(snapshot(),base+'-'+key+'-进度')
async function saveArtFile(withProgress){
 const source=ART,visit=fileVisit,task=online&&deferredArt.get(source)
 const active=()=>visit===fileVisit&&source===ART&&$('modal').open&&!$('manage').hidden
 if(!active()||$('portable').disabled)return
 $('portable').disabled=$('packArt').disabled=true
 $(withProgress?'portable':'packArt').textContent='准备中…'
 $('fileMessage').textContent=''
 try{
  // Never export the generated thumbnail in place of the original.
  if(task&&!await loadOriginal(source)){
   if(active())$('fileMessage').textContent=task.mismatch?
    '原画和当前图纸版本不同。请先下载本尺寸进度，再重新打开工坊。':
    '未能读取原图，请检查网络后重试。也可先下载本尺寸进度。'
   return
  }
  if(!active())return
  if(withProgress)saveJSON(portableData(source),base+'-完整备份.beadsave')
  else saveJSON(source,base+'.bead')
 }catch{
  if(active())$('fileMessage').textContent='未能生成文件。请先下载本尺寸进度，再重试。'
 }finally{if(visit===fileVisit)resetArtDownloads()}
}
$('portable').onclick=()=>saveArtFile(true)
$('packArt').onclick=()=>saveArtFile(false)
async function readBackupFile(file){
 if(file.size>24000000)throw Error('备份文件过大。')
 const value=JSON.parse((await file.text()).replace(/^\uFEFF/,''))
 // An imported ID may belong to the other collection still being read.
 // Compare it with the existing board before offering a replacement.
 const incoming=value?.format===backupFormat?value.art:value?.format==='bead-art-1'?value:null
 if(online&&webRemainder&&incoming&&!catalog.has(identity(incoming)))await webRemainder
 return value
}
function restorePlan(value){
 let art=ART,entry
 if(value?.format===backupFormat){
  const incoming=verifyArt(value.art)
  const existing=catalog.get(identity(incoming))
  if(existing&&!compatibleBoards(existing,incoming))throw Error('编号相同但图纸不同。')
  art=existing||incoming
  entry=value.entry
 }else if(ART?.legacy?.book&&value?.format===ART.legacy.book){
  const entries=value.boards.map(convert)
  const current=entries.find(v=>parseInt(v.size)===value.current)||entries[0]
  entry={current:current.size,boards:Object.fromEntries(entries.map(v=>[v.size,v]))}
 }else{
  const saved=convert(value)
  entry={current:saved.size,boards:{[saved.size]:saved}}
 }
 if(!entry?.boards||typeof entry.current!=='string'||!Object.hasOwn(entry.boards,entry.current))throw Error('进度信息有误。')
 verifyEntry(art,entry)
 const id=identity(art),before=book.works[id]?.boards||{}
 verifyEntry(art,book.works[id])
 return {id,art,entry,before:{...before}}
}
function beadCount(saved){
 let count=0
 for(let v of decode(saved.placed))while(v){v&=v-1;count++}
 return count
}
function previewRestore(value){
 const plan=restorePlan(value)
 const {art,entry,before,id}=plan
 $('importCover').src=art.reference
 $('importName').textContent=art.title
 $('importMeta').textContent=(catalog.has(id)?'作品库已有此图':'将加入作品库')+' · '+art.lessons.length+' 层 · '+art.palette.length+' 色'
 $('importSizes').replaceChildren()
 $('importError').textContent=''
 for(const [size,saved] of Object.entries(entry.boards)){
  const row=document.createElement('label'),title=document.createElement('span'),box=document.createElement('input')
  const old=document.createElement('span'),next=document.createElement('b')
  row.className='importLine'
  box.type='checkbox';box.value=size;box.checked=true
  box.onchange=()=>{$('confirmImport').disabled=!selectedSizes().length}
  title.append(box,size.replace('x',' × '))
  old.textContent=before[size]?fmt(beadCount(before[size])):'未开始'
  next.textContent=fmt(beadCount(saved))
  row.append(title,old,next)
  $('importSizes').append(row)
 }
 reviewing=plan
 $('confirmImport').disabled=false
 $('importReview').showModal()
}
function selectedSizes(){
 return [...$('importSizes').querySelectorAll('input:checked')].map(box=>box.value)
}
function checkRestore(plan){
 if(online&&webBlocked)throw Error('本页已暂停保存，请先备份当前进度并重新打开。')
 const latest=book.works[plan.id]?.boards||{}
 for(const size of Object.keys(plan.entry.boards)){
  if(latest[size]?.placed!==plan.before[size]?.placed)throw Error('当前进度有变化，请重新核对备份。')
 }
}
function replaceBoards(plan,sizes){
 const {art,id,entry}=plan
 if(!sizes.length||sizes.some(size=>!Object.hasOwn(entry.boards,size)))throw Error('请选择有效尺寸。')
 checkRestore(plan)
 commitView()
 const current=sizes.includes(entry.current)?entry.current:sizes[0]
 const boards={...book.works[id]?.boards},saved={}
 for(const size of sizes){
  if(boards[size])saved[size]=boards[size]
  boards[size]=entry.boards[size]
 }
 // A one-step restore point exists only in this page and only for sizes
 // that were actually overwritten. Restoring it uses the same review dialog.
 if(Object.keys(saved).length){
  recovery.set(id,{current:saved[current]?current:Object.keys(saved)[0],boards:saved})
 }
 book.works[id]={current,boards}
 if(online)webDirty=true
 selectWork(art)
}
$('restore').onclick=()=>$('input').click()
$('input').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 const visit=fileVisit,active=()=>visit===fileVisit&&$('modal').open&&!$('manage').hidden
 $('fileMessage').textContent='正在核对备份…'
 try{
  const value=await readBackupFile(file)
  if(active()){$('fileMessage').textContent='';previewRestore(value)}
 }catch{if(active())$('fileMessage').textContent='无法导入。请核对文件和图纸版本。单尺寸进度需先打开对应作品。'}
}
$('recover').onclick=()=>previewRestore({format:backupFormat,art:ART,entry:recovery.get(workID)})
$('cancelImport').onclick=$('backImport').onclick=()=>$('importReview').close()
$('importReview').onclose=()=>{reviewing=null;$('importCover').removeAttribute('src')}
$('confirmImport').onclick=async()=>{
 const plan=reviewing,sizes=selectedSizes()
 if(!plan||!sizes.length||restoring)return
 const dialog=$('importReview')
 restoring=true
 for(const box of $('importSizes').querySelectorAll('input'))box.disabled=true
 $('confirmImport').disabled=true
 $('cancelImport').disabled=$('backImport').disabled=true
 dialog.oncancel=e=>e.preventDefault()
 try{
  checkRestore(plan)
  if(!catalog.has(plan.id))await storeArtwork(plan.art)
  replaceBoards(plan,sizes)
  dialog.close();$('modal').close();$('shelf').close()
  note('已恢复 '+sizes.length+' 个尺寸的进度')
 }catch(e){
  $('importError').textContent=/[\u4e00-\u9fff]/.test(e.message)?e.message:'未能恢复，请检查文件、存储空间和权限。'
 }finally{
  restoring=false
  for(const box of $('importSizes').querySelectorAll('input'))box.disabled=false
  dialog.oncancel=null
  $('confirmImport').disabled=$('cancelImport').disabled=$('backImport').disabled=false
 }
}
$('reset').onclick=()=>{
 if(online&&webBlocked){$('fileMessage').textContent='本页已暂停保存，请先备份并重新打开。';return}
 if(!confirm('清空 '+w+' × '+h+' 已拼的 '+fmt(filled.reduce((a,b)=>a+b,0))+' 颗？其他尺寸不变。关闭网页前可在这里撤回。'))return
 const empty={project:workID,size:key,stage:1,placed:encode(new Uint8Array(m.length*Math.ceil(N/8)))}
 replaceBoards(restorePlan(empty),[key])
 $('modal').close();note('已清空 · 可在存档中撤回')
}
