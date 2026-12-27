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
 const done=placedCount()
 $('filedesc').textContent=ART.title+' · '+boardLabel()+' · 已拼 '+fmt(done)+' / '+fmt(total)+' 颗'
 pngBusy(false,false)
 $('one').textContent='第 '+pad(st)+' 层蓝图'
 $('one').hidden=N===1
 $('mine').disabled=!done
 $('lastRound').hidden=!rounds?.previous||rounds.credited
 $('reset').disabled=!done&&!coveredMarks?.some(Boolean)
 if(coveredMarks)$('filedesc').textContent+='（精简图层，备份含底层进度）'
 $('fileMessage').textContent=''
 $('recover').hidden=!recovery.has(workID)
}
function saveJSON(value,name){
 download(new Blob([JSON.stringify(value)],{type:'application/json'}),name+'.json')
 $('modal').close()
}
// Keep local trial backups readable without shipping the trial artwork.
const trialLayers=new Map([
 ['lotr-05-sam@1/96x120','4b4f6923b2ad2c6752156c171aa7c75e4bfe714e85a13f43466cbc709f3be765'],
 ['lotr-08-rohan@1/80x100','e3690eb748bfd372f0b1e3d3dbab3abe55ea22a02912cfe6b8cc346a2ada0f3a']
])
const verifiedTrials=new WeakMap()
async function recognizeTrial(art){
 if(!globalThis.crypto?.subtle||!Array.isArray(art?.boards)||art.boards.length>12)return
 for(const b of art.boards){
  if(!Array.isArray(b?.layers)||b.layers.length!==1)continue
  const key=identity(art)+'/'+sizeID(b),expected=trialLayers.get(key)
  const layer=b.layers[0]
  if(!expected||typeof layer!=='string'||layer.length!==4*Math.ceil(b.w*b.h/3))continue
  const bytes=await crypto.subtle.digest('SHA-256',decode(layer))
  const hash=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')
  if(hash===expected)verifiedTrials.set(b,{key,layer})
 }
}
// The online preview and its original must describe exactly the same boards.
// A backup can predate additional sizes or a colour retouch. Only the
// installed chart can identify an earlier, position-compatible layer.
function compatibleBoards(current,source,forRestore=false){
 if(identity(current)!==identity(source))return false
 if(forRestore&&current.boards.length>source.boards.length){
  if(current.palette.length<source.palette.length)return false
 }else if(current.palette.length!==source.palette.length||current.boards.length!==source.boards.length)return false
 if(source.palette.some((p,i)=>p[0]!==current.palette[i][0]||p[2].toLowerCase()!==current.palette[i][2].toLowerCase()))return false
 return source.boards.every(board=>{
  const match=current.boards.find(other=>sizeID(other)===sizeID(board))
  if(!match||match.layers.length!==board.layers.length)return false
  if(forRestore&&board.layers.length===1){
   const layer=board.layers[0]
   if(match.retouchedFrom===layer)return true
   if(Array.isArray(match.earlierLayers)&&match.earlierLayers.includes(layer))return true
   if(Array.isArray(match.previousLayers)&&match.previousLayers.includes(layer))return true
   const trial=verifiedTrials.get(board)
   if(trial&&trial.key===identity(current)+'/'+sizeID(match)&&trial.layer===layer)return true
  }
  return board.layers.every((v,i)=>v===match.layers[i])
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
 if(online&&incoming&&!catalog.has(identity(incoming))){
  loadShelfArt?.()
  if(webRemainder)await webRemainder
 }
 if(value?.format===backupFormat){
  const match=incoming&&catalog.get(identity(incoming))
  // Compare real layers before offering to replace any local progress.
  if(online&&match?.file&&!match.palette)await ensureArtwork(match)
  await recognizeTrial(incoming)
 }
 return value
}
function restorePlan(value){
 let art=ART,entry
 if(value?.format===backupFormat){
  const incoming=verifyArt(value.art)
  const existing=catalog.get(identity(incoming))
  if(existing&&!compatibleBoards(existing,incoming,true))throw Error('编号相同但图纸不同。')
  art=existing||incoming
  entry=value.entry
  if(art.boards.length>incoming.boards.length)verifyEntry(incoming,entry)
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
function bitCount(v){
 let count=0
 while(v){v&=v-1;count++}
 return count
}
function beadCount(saved){
 return decode(saved.placed).reduce((n,v)=>n+bitCount(v),0)
}
function correctCount(saved){return beadCount(saved)-(saved.offColor?.length||0)}
function boardArea(saved){return saved.size.split('-')[0].split('x').reduce((a,b)=>a*b,1)}
// Equal totals can hide different beads, including different layers at
// the same position. Both snapshots have already passed verifyEntry.
function compareProgress(local,saved){
 const here=local&&decode(local.placed),incoming=decode(saved.placed)
 let kept=0,lost=0,added=0
 for(let i=0;i<incoming.length;i++){
  const a=here?.[i]||0,b=incoming[i]
  kept+=bitCount(a&b)
  lost+=bitCount(a&~b)
  added+=bitCount(b&~a)
 }
 let changed=0
 if(here&&(local.offColor||saved.offColor)){
  const n=boardArea(saved),a=new Map(local.offColor),b=new Map(saved.offColor)
  for(const pos of new Set([...a.keys(),...b.keys()])){
   if(occupiedAt(here,pos,n)&&occupiedAt(incoming,pos,n)&&a.get(pos)!==b.get(pos))changed++
  }
 }
 return {local:kept+lost,saved:kept+added,lost,added,changed}
}
function combineProgress(local,saved){
 if(!local)return saved
 const bits=decode(local.placed)
 if(!bits.some(Boolean)&&!local.rounds)return saved
 const extra=decode(saved.placed)
 // On shared cells the local bead wins, including its actual colour.
 const colors=local.offColor?.slice()||[]
 if(saved.offColor){
  const n=boardArea(saved)
  for(const pair of saved.offColor)if(!occupiedAt(bits,pair[0],n))colors.push(pair)
 }
 for(let i=0;i<bits.length;i++)bits[i]|=extra[i]
 // Keep the local layer and camera. Loading validates its suggested row
 // against the new marks, so a filled target cannot be placed again.
 const merged={...local,placed:encode(bits)}
 // Two devices may hold the same completion. Never sum their counts.
 if((saved.rounds?.count||0)>(local.rounds?.count||0))merged.rounds=saved.rounds
 if(colors.length)merged.offColor=colors.sort((a,b)=>a[0]-b[0])
 return merged
}
function previewRestore(value){
 const plan=restorePlan(value)
 const {art,entry,before,id}=plan
 $('importCover').src=art.reference
 $('importName').textContent=art.title
 $('importMeta').textContent=(catalog.has(id)?'作品库已有此图':'将加入作品库')+' · '+art.lessons.length+' 层 · '+art.palette.length+' 色'
 $('importSizes').replaceChildren()
 $('importError').textContent=''
 const choices=[]
 function updateSelection(){
  let lost=0,added=0,changed=0,count=0
  for(const item of choices)if(item.box.checked){
   lost+=item.lost;added+=item.added;changed+=item.changed;count++
  }
  const replace=$('confirmImport'),merge=$('mergeImport'),tip=$('importTip')
  replace.disabled=!count
  replace.textContent=lost||changed?'用备份替换':'恢复所选进度'
  replace.classList.toggle('replace',!!(lost||changed))
  merge.hidden=!(lost||changed)||!added
  tip.classList.toggle('caution',!!(lost||changed))
  if(changed)tip.textContent='替换会改动 '+fmt(changed)+' 颗的颜色'+(lost?'，并移除 '+fmt(lost)+' 颗':'')+'。'+
   (added?'合并保留本地配色，只补入空格。':'请先确认已备份当前进度。')
  else if(lost)tip.textContent='替换会移除本地独有的 '+fmt(lost)+' 颗。'+
   (added?'合并会保留它们，再补入备份中的 '+fmt(added)+' 颗。':'请先确认已备份当前进度。')
  else if(choices.some(item=>item.changed))tip.textContent='同一格的颜色不同时，相关尺寸默认不勾选。'
  else if(choices.some(item=>item.lost))tip.textContent='有些拼豆只在本地，相关尺寸默认不勾选。'+
   (choices.some(item=>item.lost&&item.added)?'勾选后可合并两边的进度。':'勾选后可用备份替换。')
  else tip.textContent=count?'只替换勾选的尺寸，其他尺寸和作品保持不变。':'请选择要恢复的尺寸。'
 }
 for(const [size,saved] of Object.entries(entry.boards)){
  const row=document.createElement('label'),title=document.createElement('span'),box=document.createElement('input')
  const old=document.createElement('span'),next=document.createElement('b')
  const diff=compareProgress(before[size],saved)
  choices.push({box,...diff})
  row.className='importLine'
  box.type='checkbox';box.value=size
  box.checked=!diff.lost&&!diff.changed&&(diff.added>0||size===entry.current)
  box.onchange=updateSelection
  const board=art.boards.find(b=>sizeID(b)===size),name=boardLabel(art,board)
  title.append(box,name)
  old.textContent=before[size]?fmt(diff.local):'未开始'
  next.textContent=fmt(diff.saved)
  const changeText=diff.changed?fmt(diff.changed)+' 颗颜色不同。':''
  box.setAttribute('aria-label',name+'，当前 '+fmt(diff.local)+' 颗，备份 '+fmt(diff.saved)+' 颗。'+changeText+
   (diff.lost?'本地独有 '+fmt(diff.lost)+' 颗，备份独有 '+fmt(diff.added)+' 颗。':''))
  row.append(title,old,next)
  const original=value?.format===backupFormat&&value.art.boards.find(b=>sizeID(b)===size)
  const recolored=original&&original.layers[0]!==board.layers[0]
  if(diff.lost||diff.changed||recolored){
   const detail=document.createElement('small')
   detail.textContent=changeText+(diff.lost?'本地独有 '+fmt(diff.lost)+' 颗 · 备份独有 '+fmt(diff.added)+' 颗。':'')+
    (recolored?'此图已修色。恢复后保留已拼位置，使用新版颜色。':'')
   row.append(detail)
  }
  $('importSizes').append(row)
 }
 reviewing=plan
 updateSelection()
 $('importReview').showModal()
}
function selectedSizes(){
 return [...$('importSizes').querySelectorAll('input:checked')].map(box=>box.value)
}
function restoreBlocked(){return online?webBlocked:fileBlocked}
const pausedRestore='已暂停保存，请先备份当前进度并重新打开工坊。'
function checkRestore(plan,sizes){
 if(restoreBlocked())throw Error(pausedRestore)
 const latest=book.works[plan.id]?.boards||{}
 for(const size of sizes){
  if(!sameProgress(latest[size],plan.before[size]))throw Error('当前进度有变化，请重新核对备份。')
 }
}
function replaceBoards(plan,sizes,combine=false){
 const {art,id,entry}=plan
 if(!sizes.length||sizes.some(size=>!Object.hasOwn(entry.boards,size)))throw Error('请选择有效尺寸。')
 commitView()
 checkRestore(plan,sizes)
 const current=sizes.includes(entry.current)?entry.current:sizes[0]
 const boards={...book.works[id]?.boards},saved={}
 for(const size of sizes){
  if(boards[size])saved[size]=boards[size]
  boards[size]=combine?combineProgress(boards[size],entry.boards[size]):entry.boards[size]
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
async function applyRestore(combine){
 const plan=reviewing,sizes=selectedSizes()
 if(!plan||!sizes.length||restoring)return
 const dialog=$('importReview')
 restoring=true
 for(const box of $('importSizes').querySelectorAll('input'))box.disabled=true
 $('confirmImport').disabled=$('mergeImport').disabled=true
 $('cancelImport').disabled=$('backImport').disabled=true
 dialog.oncancel=e=>e.preventDefault()
 try{
  checkRestore(plan,sizes)
  if(!catalog.has(plan.id))await storeArtwork(plan.art)
  replaceBoards(plan,sizes,combine)
  dialog.close();$('modal').close();$('shelf').close()
  if($('disk').dataset.state==='bad')note('仅本页已更新，请先备份')
  else note(combine?'已合并 '+sizes.length+' 个尺寸 · 可在存档中撤回':'已恢复 '+sizes.length+' 个尺寸的进度')
 }catch(e){
  $('importError').textContent=/[\u4e00-\u9fff]/.test(e.message)?e.message:'未能恢复，请检查文件、存储空间和权限。'
 }finally{
  restoring=false
  for(const box of $('importSizes').querySelectorAll('input'))box.disabled=false
  dialog.oncancel=null
  $('confirmImport').disabled=$('mergeImport').disabled=$('cancelImport').disabled=$('backImport').disabled=false
 }
}
$('confirmImport').onclick=()=>applyRestore(false)
$('mergeImport').onclick=()=>applyRestore(true)
function playAgain(){
 if(op||touches.size||navigating!==null||!boardComplete()||reviewSaving)return
 if(restoreBlocked()){
  if($('viewer').open)$('viewMessage').textContent=pausedRestore
  else note(pausedRestore)
  return
 }
 const previous=snapshot()
 delete previous.rounds
 const empty={project:workID,size:key,stage:1,placed:encode(new Uint8Array(m.length*Math.ceil(N/8))),
  rounds:{count:rounds?.count||1,credited:false,previous}}
 if(coveredMarks)empty.workspace={visibleOnly:true}
 if($('viewer').open)$('viewer').close()
 load(ART.boards.findIndex(b=>sizeID(b)===key),empty)
 locate()
 save(true)
 note('新一轮已开始 · 上一轮成品已保留')
}
$('lastRound').onclick=$('undoRound').onclick=()=>{
 if(op||touches.size||!rounds?.previous||rounds.credited)return
 if(restoreBlocked()){
  if($('modal').open)$('fileMessage').textContent=pausedRestore
  else note(pausedRestore)
  return
 }
 if(beadCount(snapshot())&&!confirm('恢复上一轮成品将替换本轮进度。其他尺寸不变。继续吗？'))return
 const saved={...rounds.previous,rounds:{count:rounds.count,credited:true}}
 replaceBoards(restorePlan(saved),[key])
 if($('modal').open)$('modal').close()
 note('已恢复上一轮成品')
}
$('reset').onclick=()=>{
 if(restoreBlocked()){$('fileMessage').textContent=pausedRestore;return}
 const amount=beadCount(snapshot()),hidden=amount-placedCount()
 const detail=hidden?'（含精简时隐藏的 '+fmt(hidden)+' 颗）':''
 if(!confirm('清空 '+w+' × '+h+' 已拼的 '+fmt(amount)+' 颗'+detail+'？其他尺寸不变。关闭网页前可在这里撤回。'))return
 const empty={project:workID,size:key,stage:1,placed:encode(new Uint8Array(m.length*Math.ceil(N/8)))}
 if(coveredMarks)empty.workspace={visibleOnly:true}
 if(rounds)empty.rounds=rounds
 replaceBoards(restorePlan(empty),[key])
 $('modal').close();note('已清空 · 可在存档中撤回')
}
