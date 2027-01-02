let shelfDir,rootDir,catalog=new Map(),book
// A curated crop belongs to its parent artwork in browsing and navigation.
// Keep each chart's existing identity, immutable data and progress entry.
const artworkParents=new Map([['garden-green-door@1','lotr-04-shire@1']])
function familyRoot(id){
 const parent=artworkParents.get(id)
 return parent&&catalog.has(parent)?parent:id
}
function artworkFamily(art){
 const id=identity(art),root=familyRoot(id)
 const family=[catalog.get(root)||art]
 for(const [child,parent] of artworkParents)if(parent===root&&catalog.has(child))family.push(catalog.get(child))
 return family
}
function familyBoardName(art,board){
 return artworkParents.has(identity(art))?'绿门 · '+board.name:board.name
}
function updateFamilySizeOptions(menu){
 const members=artworkFamily(ART).filter(a=>identity(a)!==workID)
 if(!members.length)return
 let index=ART.boards.length
 for(const a of members)for(const b of a.boards){
  const id=identity(a),u=sizeUsage(a,b,book.works[id]?.boards?.[sizeID(b)])
  const value='family:'+id+'/'+sizeID(b)
  const label=b.w+' × '+b.h+'　'+familyBoardName(a,b)+' · '+u.colors+' 色 · '+usageStateText(u)
  const option=menu.children[index]||new Option(label,value)
  option.value=value;option.textContent=option.title=label
  if(!menu.children[index])menu.append(option)
  index++
 }
}
let familyVisit=0
async function chooseFamilySize(value){
 const [id,size]=value.slice(7).split('/'),source=ART,sourceSize=key,visit=++familyVisit
 let a=catalog.get(id)
 if(!a||!artworkFamily(ART).includes(a)||!a.boards.some(b=>sizeID(b)===size))return
 try{
  if(shelfStub(a)){note('正在读取关联图纸…');a=await ensureArtwork(a)}
  if(visit!==familyVisit||ART!==source||key!==sourceSize||op||touches.size)return
  selectWork(a,size);switchTo(1);switchSizeNote(ART.boards.findIndex(b=>sizeID(b)===key))
 }catch{if(visit===familyVisit&&ART===source)note('未能载入关联图纸，请重试。')}
}
const msg=t=>$('warning').textContent=t
// A late decode, import or save can finish after closing and reopening the
// shelf. Only the latest action on this visit may switch the active board.
let shelfRevision=0
function shelfTask(){
 const revision=++shelfRevision
 return ()=>$('shelf').open&&shelfRevision===revision
}
function resetShelf(){
 shelfRevision++
 cancelTile()
 shelfObserver?.disconnect()
 clearPicture()
}
function verifyArt(a){
 const pos=(v,x,y)=>Number.isInteger(v)&&v>=x&&v<=y
 const name=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n
 if(a.format!=='bead-art-1'||!name(a.title,48)||a.series&&!name(a.series,48)||!name(a.id,70)||!/^[a-z0-9_-]+$/.test(a.id)||!pos(a.revision,1,999999)||!Array.isArray(a.boards)||!pos(a.boards.length,1,12)||!pos(a.defaultSize,0,a.boards.length-1))throw Error('无效作品信息')
 if(!validArtTags(a.tags))throw Error('作品标签有误')
 if(!validArtCollection(a.collection))throw Error('作品归组有误')
 if(!Array.isArray(a.lessons)||!pos(a.lessons.length,1,32)||!a.lessons.every(v=>Array.isArray(v)&&name(v[0],32)&&name(v[1],400)))throw Error('图层说明有误')
 if(!Array.isArray(a.palette)||!pos(a.palette.length,1,128)||!a.palette.every(c=>Array.isArray(c)&&name(c[0],3)&&name(c[1],16)&&/^[a-f0-9]{6}$/i.test(c[2]))||new Set(a.palette.map(c=>c[0])).size!==a.palette.length)throw Error('色卡有误')
 if(!/^data:image\/(?:png|webp|jpeg);base64,[a-z0-9+/]+=*$/i.test(a.reference))throw Error('原图需内嵌')
 const ids=new Set()
 for(let b of a.boards){
  if(b.variant!==undefined&&(!name(b.variant,24)||!/^[a-z0-9][a-z0-9-]*$/.test(b.variant)))throw Error('图纸版本标识有误')
  if(!pos(b.w,8,224)||!pos(b.h,8,224)||ids.has(sizeID(b))||!Array.isArray(b.layers)||b.layers.length!==a.lessons.length)throw Error('网格或层数有误')
  if(b.variant){
   const siblings=a.boards.filter(other=>other!==b&&dimensions(other)===dimensions(b))
   if(!ids.has(dimensions(b))||!name(b.name,24)||siblings.some(other=>!name(other.name,24)||shelfTerm(other.name)===shelfTerm(b.name)))
    throw Error('同尺寸图纸须先列主版，并分别命名')
  }
  if(b.lesson!==undefined&&!name(b.lesson,400))throw Error('尺寸说明有误')
  ids.add(sizeID(b))
  b.layers.forEach((raw,i)=>{
   let data=decode(raw)
   if(data.length!==b.w*b.h||!data.some(c=>c!==255)||!data.every(c=>c<a.palette.length||(i>0||b.transparent===true&&b.layers.length===1&&!b.parts)&&c===255))throw Error('存在空层、未声明的空格或未知色号')
  })
  if(b.physicalPalettes!==undefined){
   const schemes=b.physicalPalettes
   if(b.layers.length!==1||b.parts||!Array.isArray(schemes)||!pos(schemes.length,1,12)||
    !schemes.every(p=>p&&name(p.id,24)&&/^[a-z0-9][a-z0-9-]*$/.test(p.id)&&name(p.brand,40)&&
     Array.isArray(p.colors)&&p.colors.length===a.palette.length&&
     p.colors.every(c=>Array.isArray(c)&&name(c[0],3)&&name(c[1],16)&&/^[a-f0-9]{6}$/i.test(c[2]))&&
     new Set(p.colors.map(c=>c[0])).size===p.colors.length)||
    new Set(schemes.map(p=>p.id)).size!==schemes.length)throw Error('实体色卡有误')
  }
  if(b.parts!==undefined){
   const {lessons,cells}=b.parts||{}
   if(b.layers.length!==1||!Array.isArray(lessons)||!pos(lessons.length,2,32)||typeof cells!=='string')throw Error('分层说明有误')
   const owners=decode(cells),grid=decode(b.layers[0])
   if(owners.length!==grid.length||!owners.every(s=>s>=1&&s<=lessons.length))throw Error('分层格位有误')
   lessons.forEach((row,i)=>{
    if(!Array.isArray(row)||!name(row[0],32)||!name(row[1],400)||!pos(row[3],0,grid.length-1)||
     owners[row[3]]!==i+1||a.palette[grid[row[3]]][0]!==row[2])throw Error('分层起点或提示有误')
   })
  }
 }
 return a
}
function verifyEntry(art,entry){
 if(!entry)return
 // A listing knows the dimensions but does not contain the colour layers.
 // Full cell-by-cell validation is repeated when the work is fetched.
 function matches([k,v]){
  if(!v||k!==v.size)return false
  if(!shelfStub(art))return valid(v,art)
  const b=art.boards.find(x=>sizeID(x)===k)
  return b&&v.project===identity(art)&&typeof v.placed==='string'&&
   decode(v.placed).length===b.w*b.h*Math.ceil(art.lessons.length/8)
 }
 if(!entry.boards||!entry.boards[entry.current]||!Object.entries(entry.boards).every(matches))throw Error('进度与图纸版本不符')
}
async function scan(dir,store,current=()=>true){
 const cards=new Map(),warnings=[]
 for await(let [name,f] of dir.entries()){
 if(f.kind!=='file'||!name.toLowerCase().endsWith('.bead.json'))continue
 try{
 let file=await f.getFile()
 if(file.size>16000000)throw Error('作品文件过大')
 const a=verifyArt(JSON.parse((await file.text()).replace(/^\uFEFF/,''))),id=identity(a)
 if(cards.has(id))throw Error('编号与版本重复')
 verifyEntry(a,store.works[id]);cards.set(id,a)
 }catch(e){warnings.push(name+'　'+e.message.slice(0,80))}
 }
 if(current())msg(warnings.join('\n'))

 return cards
}
async function storeArtwork(a){
 verifyArt(a)
 const id=identity(a)
 if(catalog.has(id))throw Error('作品库已有此编号和版本。')
 const content=JSON.stringify(a)
 if(new Blob([content]).size>16000000)throw Error('作品文件过大。')
 if(online)await userArt(a)
 else{
  const filename=a.title.replace(/[\\/:*?"<>|]/g,'_')+'-'+crypto.randomUUID().slice(0,8)+'.bead.json'
  const file=await shelfDir.getFileHandle(filename,{create:true})
  if((await file.getFile()).size)throw Error('作品文件已经存在。')
  const stream=await file.createWritable({mode:'exclusive'})
  try{await stream.write(content);await stream.close()}
  catch(e){try{await stream.abort()}catch{}throw e}
  const written=await file.getFile()
  if(await written.text()!==content)throw Error('作品写入未通过校验。')
 }
 catalog.set(id,a)
}
function openArtwork(art,board){
 if(workID!==identity(art)||key!==sizeID(board))selectWork(art,sizeID(board))
 else if(!placedCount())switchTo(1)
}
function shelfStub(art){return !!art?.file&&!art.palette}
let tileNotice=null
function cancelTile(){
 tileNotice?.remove?.()
 tileNotice=null
}
// Keep the dialog open until the requested edition has passed validation.
// A stale response may populate the cache but must not change the board.
async function chooseBoard(art,board,dialog,button){
 cancelTile()
 if(shelfStub(art)){
  const label=document.createElement('span')
  label.setAttribute('role','status')
  label.textContent='正在读取图纸…'
  button.append(label)
  tileNotice=label
  const visit=dialog===$('shelf')?shelfTask():()=>button.isConnected!==false
  const current=()=>tileNotice===label&&dialog.open&&visit()
  try{
   art=await ensureArtwork(art)
   if(!current())return
   const selected=art.boards.find(b=>sizeID(b)===sizeID(board))
   if(!selected)throw Error('图纸版本不匹配')
   board=selected
  }catch{
   if(current())label.textContent='未能打开，请再点一次重试'
   return
  }
  cancelTile()
 }
 openArtwork(art,board)
 dialog?.close()
}
$('updates').addEventListener('close',()=>{if(!$('updates').open&&!$('shelf').open)cancelTile()})
function openMint(dialog,button){
 const art=catalog.get(mintID)
 if(art)return chooseBoard(art,art.boards[art.defaultSize],dialog,button)
}
function collectionNumber(art){
 return art.series==='指环王'&&art.id.match(/^lotr-(\d{2})-[a-z-]+$/)?.[1]
}
function studyBoard(art){
 // Start with the lightest available design, even for a one-chart release.
 if(art&&collectionNumber(art)&&art.lessons.length===1)
  return art.boards.reduce((a,b)=>a.w*a.h<=b.w*b.h?a:b)
}
// The illustration, the pocket study and a more detailed chart each have
// their own design and progress. Browsing the original must not switch works.
let printVisit=0
async function viewPrint(art){
 cancelTile()
 const dialog=$('printView'),status=$('printInfo'),frame=$('printFrame'),download=$('printDownload')
 const visit=++printVisit,current=()=>dialog.open&&visit===printVisit
 $('printTitle').textContent=art.title
 frame.replaceChildren()
 frame.classList.remove('native')
 status.textContent='正在加载原画…'
 $('printZoom').hidden=download.hidden=$('printRetry').hidden=true
 download.removeAttribute('href')
 if(!dialog.open)dialog.showModal()
 const failed=()=>{
  if(!current())return
  status.textContent='未能加载原画，仍可继续拼图。'
  $('printRetry').hidden=false
  $('printRetry').onclick=()=>viewPrint(art)
 }
 if(shelfStub(art)){
  try{art=await ensureArtwork(art)}catch{return failed()}
  if(!current())return
 }
 if(!await loadOriginal(art))return failed()
 if(!current())return
 const img=new Image()
 img.alt=art.title
 img.onload=()=>{
  if(!current())return
  frame.replaceChildren(img)
  status.textContent=img.naturalWidth+' × '+img.naturalHeight
  download.href=art.reference
  download.download=art.title+'.'+art.reference.match(/^data:image\/(\w+)/i)[1]
  const zoom=$('printZoom')
  zoom.hidden=download.hidden=false
  zoom.textContent='看细节'
  img.onclick=zoom.onclick=e=>{
   const pointer=e?.currentTarget===img
   const k=Math.min(img.clientWidth/img.naturalWidth,img.clientHeight/img.naturalHeight)
   const x=pointer ? .5+(e.offsetX-img.clientWidth/2)/(k*img.naturalWidth) : .5
   const y=pointer ? .5+(e.offsetY-img.clientHeight/2)/(k*img.naturalHeight) : .5
   const large=frame.classList.toggle('native')
   zoom.textContent=large?'看全图':'看细节'
   frame.scrollLeft=frame.scrollWidth*x-frame.clientWidth/2
   frame.scrollTop=frame.scrollHeight*y-frame.clientHeight/2
  }
 }
 img.onerror=failed
 img.src=art.reference
}
$('closePrint').onclick=()=>$('printView').close()
$('printView').onclose=()=>{
 if($('printView').open)return
 printVisit++
 $('printFrame').replaceChildren()
 $('printDownload').removeAttribute('href')
 $('printZoom').onclick=$('printRetry').onclick=null
}
function progressText(num,sum){
 return BeadCore.progress(num,sum).text
}
// A size's real supply: every layer in a stacked work, or only the exposed
// topmost bead after switching to simplified layers. Colours come from the
// cells actually used, not from the work's whole palette.
function sizeUsage(art,board,saved){
 const id=identity(art),trim=trimmedSaved(id,saved)
 const meta=shelfStub(art)?(trim?board.visible:board):boardUsage(board,saved,id)
 const full=saved?savedProgress(saved):{placed:0,correct:0}
 if(trim&&shelfStub(art)){
  return {total:meta.total,colors:meta.colors,mode:wholeByDefault(saved)?'整幅':'精简',started:!!full.placed,
   state:full.placed?'有进度':'未开始'}
 }
 const shown=saved?(trim?visibleProgress(board,saved,true):full.placed):0
 const correct=saved?(trim?visibleProgress(board,saved):full.correct):0
 const started=full.placed>0||shown>0
 const state=!started?'未开始':trim&&!correct&&!shown?'叠画有进度':correct>=meta.total?'已完成':progressText(correct,meta.total)
 const mode=id==='miku-seaside@1'?(wholeByDefault(saved)?'整幅':trim?'精简':'叠画'):''
 return {rounds:saved?.rounds,total:meta.total,colors:meta.colors,trim,mode,any:full.placed,shown,correct,started,state}
}
function usageStateText(u){
 if(u.state==='有进度')return u.state
 if(u.rounds&&!u.rounds.credited)return '第 '+fmt(u.rounds.count+1)+' 轮 · '+progressText(u.correct,u.total)
 if(u.state==='已完成'&&u.rounds?.count>1)return '已完成 '+fmt(u.rounds.count)+' 次'
 return !u.started?'未开始':u.state==='已完成'||u.state==='叠画有进度'?u.state:'已拼 '+u.state
}
function sizeAction(u){
 return !u.started?'开始拼':u.state==='已完成'?'回看':'续拼'
}
function sizeActionMark(u){
 return u.state==='已完成'?'回看':u.started?'续拼':''
}
function usageText(u,board){
 return board.w+' × '+board.h+' · '+fmt(u.total)+' 颗 · '+u.colors+' 色'+(u.mode?' · '+u.mode:'')+
  ' · '+usageStateText(u)
}
// Each size can have its own design. Show the chart's actual cells even
// after the high-resolution painting has replaced the quick reference.
let shelfObserver
const pendingThumbs=new WeakMap()
function chartThumbnail(art,board,lazy=false){
 const icon=make(board.w,board.h)
 function drawThumb(){
  if(!shelfStub(art)){
   paintGrid(icon,board.layers.map(decode),colorBytes(art.palette))
   return
  }
  const img=new Image()
  img.onload=()=>{
   const g=icon.getContext('2d')
   g.imageSmoothingEnabled=false
   g.drawImage(img,0,0,board.w,board.h)
  }
  img.src=board.thumb
 }
 if(lazy&&shelfObserver){
  pendingThumbs.set(icon,drawThumb)
  shelfObserver.observe(icon)
 }else drawThumb()
 icon.setAttribute('aria-hidden','true')
 return icon
}
function studyButton(button,art,study,dialog){
 const size=sizeID(study),icon=chartThumbnail(art,study,dialog===$('shelf'))
 const data=book?.works?.[identity(art)]?.boards?.[size]
 const u=sizeUsage(art,study,data)
 const fine=study.w>32||study.h>32
 const current=identity(art)===workID&&size===key
 const state=usageStateText(u),action=sizeAction(u),mark=sizeActionMark(u)
 const usage=fmt(u.total)+' 颗 · '+u.colors+' 色'+(u.mode?' · '+u.mode:'')
 const nameText=familyBoardName(art,study)||'小图'
 const label=nameText+' · '+usage+' · '+study.w+' × '+study.h+' · '+state
 if(fine)button.classList.add('fine')
 button.classList.toggle('current',current)
 button.classList.toggle('resume',u.started&&u.state!=='已完成')
 button.classList.toggle('review',u.state==='已完成')
 const parent=catalog.get(familyRoot(identity(art)))
 button.title=action+(parent&&identity(parent)!==identity(art)?parent.title:art.title)+' · '+label+(current?' · 当前':'')
 button.setAttribute('aria-label',button.title)
 const box=document.createElement('span');box.className='sizeText'
 if(dialog===$('updates')){
  box.textContent=action+' '+(study.name||'小图')+' · '+usage+' · '+state
 }else{
  const name=document.createElement('span');name.className='sizeName'
  name.textContent=(mark?mark+' · ':'')+nameText+' · '+study.w+'×'+study.h
  const meta=document.createElement('small');meta.className='sizeMeta'
  meta.textContent=usage+' · '+state
  box.append(name,meta)
 }
 button.replaceChildren(icon,box)
 button.onclick=()=>chooseBoard(art,study,dialog,button)
}
// All of an illustration's sizes count as one work. Changing the
// filter never selects a chart or writes a save.
const shelfGroups={allWorks:'全部',middleWorks:'指环王',recentWorks:'本次新增'}
const shelfSeriesName=a=>a.collection||(typeof a.series==='string'&&a.series.trim())||'我的图片'
// Keep the established #lotr links and special topic/size controls. Other
// groups have no registered IDs: any new name appears directly from metadata.
const shelfSeriesKey=name=>name==='指环王'?'middleWorks':'series:'+name
const extraSeriesButtons=new Map()
let shelfSeriesOrder='',shelfTagOptions=''
const middleKinds={allKinds:'全辑',portraits:'人物',places:'场景'}
let shelfGroup='allWorks',shelfKind='allKinds',shelfRecent=null,shelfTag='',shelfStarted=false
function shelfTerm(text){
 return text.normalize('NFKC').toLowerCase().replace(/[\s·_-]/g,'').replace(/[×*]/g,'x')
}
// When the query names a specific design, show that design on the
// cover. A normal text search keeps the work's usual cover and options.
function requestedBoard(art,term){
 if(!term)return
 if(/^\d+x\d+$/.test(term))return art.boards.find(b=>sizeID(b)===term)
 return art.boards.find(b=>typeof b.name==='string'&&(shelfTerm(b.name)===term||
  editionName(art,b)&&b.name.split(/\s+/).some(word=>shelfTerm(word)===term)))
}
function familyTags(a,relatives=[]){
 return [...new Set([a,...relatives].flatMap(work=>validArtTags(work.tags)?work.tags||[]:[]))]
}
function openTag(tag){
 shelfTag=tag
 // A redundant text search for the very same label is replaced by its
 // exact tag filter. All other axes, including a different query, remain.
 if(shelfTerm($('shelfQuery').value||'')===shelfTerm(tag))$('shelfQuery').value=''
 browseShelf()
 $('clearShelfTag').focus?.()
}
function shelfDesign(){
 const term=catalog.size>1&&shelfTerm($('shelfQuery').value||'')
 return term&&[...catalog.values()].some(a=>requestedBoard(a,term))?term:''
}
function shelfButtons(labels,counts,active){
 for(const [id,label] of Object.entries(labels)){
  const button=$(id)
  button.hidden=!counts[id]
  button.textContent=label+' '+counts[id]
  button.setAttribute('aria-pressed',id===active)
 }
}
// Stable order and nodes make typing or toggling filters inexpensive and
// preserve keyboard focus and the horizontal navigation scroll position.
function seriesButtons(works){
 const counts=new Map()
 for(const {dataset:d} of works)counts.set(d.collection,(counts.get(d.collection)||0)+1)
 const names=[...counts.keys()].filter(name=>name!=='指环王')
 const tail=name=>name==='独立作品'?1:name==='我的图片'?2:0
 names.sort((a,b)=>tail(a)-tail(b)||counts.get(b)-counts.get(a))
 const order=JSON.stringify(names)
 if(order!==shelfSeriesOrder){
  shelfSeriesOrder=order
  extraSeriesButtons.clear()
  for(const name of names){
   const button=document.createElement('button'),id=shelfSeriesKey(name)
   button.type='button';button.dataset.series=name
   button.setAttribute('aria-controls','catalog')
   button.onclick=()=>{shelfKind='allKinds';browseShelf(id)}
   extraSeriesButtons.set(name,button)
  }
  $('seriesChoices').replaceChildren(...extraSeriesButtons.values())
 }
 for(const [name,button] of extraSeriesButtons){
  button.textContent=name+' '+counts.get(name)
  button.setAttribute('aria-pressed',shelfSeriesKey(name)===shelfGroup)
 }
 return counts
}
function tagChoices(works){
 const tags=[...new Set(works.flatMap(card=>JSON.parse(card.dataset.tags||'[]')))].sort()
 const select=$('shelfTagSelect'),options=JSON.stringify(tags)
 if(options!==shelfTagOptions){
  shelfTagOptions=options
  select.replaceChildren(...['',...tags].map(tag=>{
   const option=document.createElement('option')
   option.value=tag;option.textContent=tag||'全部标签'
   return option
  }))
 }
 select.value=''
 select.hidden=!!shelfTag||!tags.length
}
// Search the entire directory, but never need to construct 1,000 cards
// (and their canvases and action buttons) just to show the first page.
let shelfRows=[],shelfJump=''
const shelfBatch=24
function showShelfPage(rows){
 const list=$('catalog')
 list.replaceChildren()
 shelfObserver?.disconnect()
 const jump=shelfJump
 shelfJump=''
 const target=rows.findIndex(({dataset:d})=>jump?d.number===jump:d.work===familyRoot(workID))
 if(target>=shelfBatch)rows.unshift(...rows.splice(target,1))
 let next=0
 function appendPage(){
  for(const row of rows.slice(next,next+shelfBatch))appendTile(row)
  next+=shelfBatch
  if(next>=rows.length)return
  const more=document.createElement('button')
  more.type='button'
  more.textContent='查看更多 · 还有 '+(rows.length-next)+' 幅'
  more.onclick=()=>{
   const first=list.children.length-1
   more.remove()
   appendPage()
   list.children[first]?.querySelector?.('.artCover')?.focus?.()
  }
  list.append(more)
 }
 appendPage()
}
function filterShelf(id=shelfGroup){
 const paged=shelfRows.length>2*shelfBatch
 const works=paged?shelfRows:[...$('catalog').children].filter(card=>card.dataset.work)
 const includes=(card,group)=>{
  if(group==='recentWorks')return shelfRecent?.has(card.dataset.work)||[...artworkParents].some(([child])=>familyRoot(child)===card.dataset.work&&shelfRecent?.has(child))
  return group==='allWorks'||shelfSeriesKey(card.dataset.collection)===group
 }
 const amounts={allWorks:works.length,middleWorks:0,recentWorks:0}
 for(const key of ['middleWorks','recentWorks'])amounts[key]=works.filter(card=>includes(card,key)).length
 const validGroup=id==='allWorks'||(id==='recentWorks'?amounts.recentWorks>0:works.some(card=>includes(card,id)))
 shelfGroup=validGroup?id:'allWorks'
 seriesButtons(works)
 const recent=shelfGroup==='recentWorks',series=recent||shelfGroup==='middleWorks'
 const scoped=works.filter(card=>includes(card,shelfGroup))
 const parts={allKinds:scoped.length}
 for(const kind of ['portraits','places'])parts[kind]=scoped.filter(card=>card.dataset.kind===kind).length
 if(!series||!parts[shelfKind])shelfKind='allKinds'
 $('shelfFilters').hidden=!works.length
 const tagButton=$('clearShelfTag')
 tagButton.hidden=!shelfTag
 tagButton.textContent=shelfTag?shelfTag+' ×':''
 tagButton.setAttribute('aria-label',shelfTag?'取消标签筛选：'+shelfTag:'取消标签筛选')
 tagChoices(works)
 $('shelfGroups').hidden=!works.length
 $('middleKinds').hidden=!series||!parts.portraits||!parts.places
 if($('middleKinds').hidden)shelfKind='allKinds'
 shelfButtons(shelfGroups,amounts,shelfGroup)
 shelfButtons(recent?{...middleKinds,allKinds:'全部新作'}:middleKinds,parts,shelfKind)
 const started=$('startedWorks'),progressCount=scoped.filter(card=>card.dataset.started).length
 started.textContent='有进度 '+progressCount
 started.setAttribute('aria-pressed',shelfStarted)
 started.disabled=!progressCount&&!shelfStarted
 started.hidden=false
 const input=$('shelfQuery')
 if($('shelfFilters').hidden)input.value=''
 const term=shelfTerm(input.value||'')
 const sizeQuery=/^\d+x\d+$/.test(term)
 let shown=0,small=0
 for(const card of works){
  const inGroup=includes(card,shelfGroup)&&(shelfKind==='allKinds'||card.dataset.kind===shelfKind)&&(!shelfStarted||card.dataset.started)&&(!shelfTag||JSON.parse(card.dataset.tags||'[]').includes(shelfTag))
  if(inGroup&&card.dataset.pocket)small++
  card.hidden=!inGroup||!(sizeQuery?card.dataset.match===term:card.dataset.search.includes(term))
  if(!card.hidden)shown++
 }
 const pocket=$('pocketWorks')
 pocket.hidden=!series||(!small&&term!=='16x16')
 pocket.textContent='16×16 · '+small
 pocket.setAttribute('aria-label','16×16 小图，共 '+small+' 幅')
 pocket.setAttribute('aria-pressed',term==='16x16')
 $('shelfPrint').hidden=term!=='16x16'||!small
 $('shelfEmpty').hidden=!works.length||shown>0
 $('shelfMatches').textContent=term||shelfTag||shelfStarted?'找到 '+shown+' 幅':''
 if(paged)showShelfPage(works.filter(row=>!row.hidden))
}
function browseShelf(id=shelfGroup){
 cancelTile()
 // Keep the canvases while typing. Rebuild only when the cover changes.
 if($('catalog').dataset.design!==shelfDesign())tiles(id)
 else filterShelf(id)
 $('catalog').scrollTop=0
}
for(const id of Object.keys(shelfGroups))$(id).onclick=()=>{shelfKind='allKinds';browseShelf(id)}
$('startedWorks').onclick=()=>{shelfStarted=!shelfStarted;browseShelf()}
$('shelfTagSelect').onchange=()=>{const tag=$('shelfTagSelect').value;if(tag)openTag(tag)}
for(const id of Object.keys(middleKinds))$(id).onclick=()=>{shelfKind=id;browseShelf()}
$('shelfQuery').oninput=()=>browseShelf()
$('clearShelfTag').onclick=()=>{shelfTag='';browseShelf();($('shelfTagSelect').hidden?$('shelfQuery'):$('shelfTagSelect')).focus?.()}
$('pocketWorks').onclick=()=>{
 const box=$('shelfQuery')
 box.value=shelfTerm(box.value||'')==='16x16'?'':'16×16'
 browseShelf()
}
$('showEveryWork').onclick=()=>{
 shelfTag='';shelfStarted=false;shelfKind='allKinds'
 $('shelfQuery').value=''
 browseShelf('allWorks')
 $('shelfQuery').focus?.()
}
function tiles(group=shelfGroup,jump=''){
 let list=$('catalog');list.replaceChildren()
 shelfObserver?.disconnect()
 if(typeof IntersectionObserver==='function'&&!shelfObserver){
  shelfObserver=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries){
    if(!isIntersecting)continue
    shelfObserver.unobserve(target)
    pendingThumbs.get(target)?.()
    pendingThumbs.delete(target)
   }
  },{root:list,rootMargin:'180px'})
 }
 const design=shelfDesign()
 list.dataset.design=design
 $('dismiss').hidden=!ART
 if(!catalog.size){let t=document.createElement('p');t.textContent='还没有作品。选择一张图片，制作你的第一幅拼图。';list.append(t)}
 shelfJump=jump
 shelfRows=Array.from(catalog).filter(([id])=>familyRoot(id)===id).map(([id,a])=>{
  const study=studyBoard(a),requested=requestedBoard(a,design)
  const relatives=artworkFamily(a).filter(other=>identity(other)!==id)
  const tags=familyTags(a,relatives)
  const dataset={work:id,collection:shelfSeriesName(a),tags:JSON.stringify(tags)}
  if(requested||relatives.some(other=>requestedBoard(other,design)))dataset.match=design
  if(study){
   dataset.number=collectionNumber(a)
   if(a.boards.some(b=>sizeID(b)==='16x16'))dataset.pocket='1'
   const subject=a.subject||study.name
   if(subject==='人物'||subject==='小像')dataset.kind='portraits'
   if(subject==='场景'||subject==='小景')dataset.kind='places'
  }
  const name=id===mintID?'薄荷糖 · 入门':a.title
  dataset.search=shelfTerm([a.series,dataset.collection,a.title,a.id,name].join(' '))+
   ' '+a.boards.map(b=>typeof b.name==='string'?shelfTerm(b.name):'').join(' ')
  for(const other of relatives)dataset.search+=' '+shelfTerm([other.title,other.series,other.id,...other.boards.map(b=>b.name)].join(' '))
  dataset.search+=' '+tags.map(shelfTerm).join(' ')
  if([a,...relatives].some(other=>Object.values(book.works[identity(other)]?.boards||{}).some(saved=>savedProgress(saved).placed>0)))dataset.started='1'
  return {id,a,study,requested,dataset,relatives}
 })
 if(shelfRows.length<=2*shelfBatch)for(const row of shelfRows)appendTile(row)
 filterShelf(group)
}
function appendTile({id,a,study,requested,dataset,relatives=[]}){
 const list=$('catalog'),design=list.dataset.design
 let card=document.createElement('div'),cover,title=document.createElement('b'),by=document.createElement('small'),info=document.createElement('small')
 const e=book.works[id],pair=!!study||a.boards.length>1||relatives.length>0
 const b=requested||(!study&&a.boards.find(b=>sizeID(b)===e?.current))||a.boards[a.defaultSize]
 card.className='artCard'+(id===workID&&(!study&&!requested||key===sizeID(b))?' current':'')
 by.className='by'
 // Small single-layer pixel charts stay crisp as cover thumbnails.
 if(a.lessons.length===1&&a.boards[a.defaultSize]&&a.boards[a.defaultSize].w*a.boards[a.defaultSize].h<=1024)card.classList.add('pixelCover')
 title.textContent=a.title;by.textContent=(a.series||'我的图片')+' · '+(b.parts?.lessons.length||b.partCount||a.lessons.length)+' 层'
 if(isPicture(a)){
  const t=pictureTolerance(a)
  by.textContent='图片制版 · '+(t==null?'自定色数上限 '+pictureLimit(a):'自动'+mergeLevels[t].label)+(a.pixelTidy?' · 已整理':'')
 }
 if(requested)cover=chartThumbnail(a,b,true)
 else if(study)cover=chartThumbnail(a,a.boards.reduce((a,b)=>a.w*a.h>b.w*b.h?a:b),true)
 else{
  cover=new Image();cover.alt='';cover.loading='lazy';cover.decoding='async'
  // Chart thumbnails use their native pixels; leave imported originals smooth.
  if(!a.reference||(typeof deferredArt!=='undefined'&&deferredArt.has(a)))cover.className='pixelPreview'
  cover.src=a.reference||a.boards[a.defaultSize].thumb
 }
 if(id===mintID){
  card.classList.add('starter')
  by.textContent='初音未来 · 约 5 分钟'
  title.textContent='薄荷糖 · 入门'
 }
 if(study)by.textContent=a.series+' '+collectionNumber(a)+' · '+(b.name||'主图')
 const bu=sizeUsage(a,b,e?.boards?.[sizeID(b)])
 const action=sizeAction(bu),mark=sizeActionMark(bu)
 info.textContent=usageText(bu,b)+(id===workID&&key===sizeID(b)?' · 当前':'')
 info.title=info.textContent
 const coverButton=document.createElement('button')
 coverButton.type='button';coverButton.className='artCover'
 coverButton.append(cover)
 const bar=document.createElement('div');bar.className='artBar'
 bar.append(by)
 if(mark){
  card.classList.add(bu.state==='已完成'?'review':'resume')
  const tag=document.createElement('span')
  tag.className='resumeTag'+(bu.state==='已完成'?' review':'')
  tag.textContent=mark
  bar.append(tag)
 }
 if(study){
  const show=document.createElement('button')
  show.type='button'
  show.className='seePrint'
  show.textContent='看原画'
  show.setAttribute('aria-label','查看《'+a.title+'》原画')
  show.setAttribute('aria-haspopup','dialog')
  show.onclick=e=>{e?.stopPropagation?.();viewPrint(a)}
  bar.append(show)
 }
 coverButton.setAttribute('aria-label',action+' '+a.title+' · '+info.textContent)
 function openWork(){
  return chooseBoard(a,b,$('shelf'),coverButton)
 }
 card.onclick=openWork
 coverButton.onclick=e=>{e?.stopPropagation?.();openWork()}
 card.append(coverButton,bar,title)
 const tags=familyTags(a,relatives)
 if(tags.length){
  const labels=document.createElement('div');labels.className='artTags'
  for(const label of tags){
   const button=document.createElement('button')
   button.type='button';button.className='artTag';button.textContent=label
   button.setAttribute('aria-label','按标签筛选：'+label)
   button.setAttribute('aria-controls','catalog')
   button.onclick=e=>{e?.stopPropagation?.();openTag(label)}
   labels.append(button)
  }
  card.append(labels)
 }
 card.append(info)
 if(pair){
  const wrap=document.createElement('div')
  wrap.className='collectionPair'
  wrap.append(card)
  const otherSizes=a.boards.filter(chart=>chart!==b&&(!requested||dimensions(chart)===design))
   .sort((x,y)=>x.w*x.h-y.w*y.h)
  for(const chart of otherSizes){
   const more=document.createElement('button')
   more.className='study'
   studyButton(more,a,chart,$('shelf'))
   wrap.append(more)
  }
  for(const other of relatives)for(const chart of other.boards){
   const more=document.createElement('button');more.className='study'
   studyButton(more,other,chart,$('shelf'))
   wrap.append(more)
  }
  list.append(wrap)
 }else list.append(card)
 Object.assign(list.lastChild.dataset,dataset)
}
function openShelf(group='allWorks',target,recent=null){
 if(!ready||op||touches.size||navigating!==null)return
 if(online)loadShelfArt?.()
 resetShelf();shelfStarted=group==='startedWorks';shelfGroup=shelfStarted?'allWorks':group;shelfKind='allKinds';shelfRecent=recent;shelfTag=''
 $('shelfGroups').scrollLeft=0
 // A size link opens the matching covers without changing the active chart.
 const size=/^\d+x\d+$/.test(target)?target.replace('x','×'):''
 $('shelfQuery').value=size
 tiles(shelfGroup,target)
 $('shelf').showModal()
 const list=$('catalog')
 list.scrollTop=0
 // Only this layered design can hide saved marks under other layers.
 // Recover its exact visible progress on demand without blocking the shelf.
 const seaside=catalog.get('miku-seaside@1'),visit=shelfRevision
 if(shelfStub(seaside)&&Object.values(book.works['miku-seaside@1']?.boards||{}).some(
  saved=>trimmedSaved('miku-seaside@1',saved)&&savedProgress(saved).placed)){
  ensureArtwork(seaside).then(()=>{
   if(!$('shelf').open||visit!==shelfRevision||tileNotice)return
   const scroll=list.scrollTop
   tiles()
   list.scrollTop=scroll
  }).catch(()=>{}) // The coarse “有进度” label remains correct offline.
 }
 if(group==='recentWorks'||size)return
 const entry=[...list.children].find(card=>!card.hidden&&(target?card.dataset.number===target:card.dataset.work===familyRoot(workID)))
 if(entry){
  if(target)(entry.firstChild.querySelector?.('.artCover')||entry.firstChild).focus?.({preventScroll:true})
  entry.scrollIntoView?.({block:'nearest'})
 }
}
$('library').onclick=()=>openShelf()
$('shelf').onclose=()=>{if(!$('shelf').open)resetShelf()}
$('shelf').oncancel=e=>{
 if(!$('maker').hidden&&!$('cancelPic').disabled){e.preventDefault();$('cancelPic').click()}
 else if(!ART)e.preventDefault()
}
$('dismiss').onclick=()=>$('shelf').close()
$('reload').onclick=async()=>{
 const current=shelfTask()
 try{
 let fresh=await scan(shelfDir,book,current)
 if(!current())return
 if(ART&&!fresh.has(workID))throw Error('当前作品已移走，请保留原作品后再刷新。')
 catalog=fresh;tiles()
 }catch(e){if(current())msg(e.message)}
}
function scenery(){
 let g=$('landscape').getContext('2d')
 for(let y=0;y<21;y++)for(let x=0;x<77;x++){
 let c=y<6?'#9ecfca':y<11?'#cae1ce':'#f2dcaa'
 if((x-52)**2+(y-9)**2<38)c='#f69061'
 if(y>11+2.6*Math.cos(x*.19))c='#68a99c'
 if(y>14+2.7*Math.sin(x*.15))c='#2d7779'
 if(y>17+2.2*Math.cos(x*.16))c='#215264'
 g.fillStyle=c;g.fillRect(x*10,y*10,10,10);g.fillStyle='#23313230';g.fillRect(x*10+4,y*10+4,2,2)
 }
}
scenery()
