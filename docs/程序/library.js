let shelfDir,rootDir,catalog=new Map(),book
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
 clearPicture()
}
function verifyArt(a){
 const pos=(v,x,y)=>Number.isInteger(v)&&v>=x&&v<=y
 const name=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n
 if(a.format!=='bead-art-1'||!name(a.title,48)||a.series&&!name(a.series,48)||!name(a.id,70)||!/^[a-z0-9_-]+$/.test(a.id)||!pos(a.revision,1,999999)||!Array.isArray(a.boards)||!pos(a.boards.length,1,12)||!pos(a.defaultSize,0,a.boards.length-1))throw Error('无效作品信息')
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
   if(data.length!==b.w*b.h||!data.some(c=>c!==255)||!data.every(c=>c<a.palette.length||i>0&&c===255))throw Error('存在空层、底层空格或未知色号')
  })
 }
 return a
}
function verifyEntry(art,entry){
 if(!entry)return
 if(!entry.boards||!entry.boards[entry.current]||!Object.entries(entry.boards).every(([k,v])=>valid(v,art)&&k===v.size))throw Error('进度与图纸版本不符')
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
function openGuided(art,board){
 if(workID!==identity(art)||key!==sizeID(board))selectWork(art,sizeID(board))
 // A returning maker should keep the precise frame they left on screen.
 if(mode===1&&!filled[st])locate()
}
function openMint(){
 const art=catalog.get(mintID)
 if(art)openGuided(art,art.boards[art.defaultSize])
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
 return (num>0&&num<sum/1000?'<0.1':Math.floor(1000*num/sum)/10)+'%'
}
// A size's real supply: every layer in a stacked work, or only the exposed
// topmost bead after switching to simplified layers. Colours come from the
// cells actually used, not from the work's whole palette.
function sizeUsage(art,board,saved){
 const id=identity(art),meta=boardUsage(board,saved,id),trim=trimmedSaved(id,saved)
 const full=saved?savedProgress(saved):{placed:0,correct:0}
 const shown=saved?(trim?visibleProgress(board,saved,true):full.placed):0
 const correct=saved?(trim?visibleProgress(board,saved):full.correct):0
 const started=full.placed>0||shown>0
 const state=!started?'未开始':trim&&!correct&&!shown?'叠画有进度':correct>=meta.total?'已完成':progressText(correct,meta.total)
 const mode=id==='miku-seaside@1'?(trim?'精简':'叠画'):''
 return {rounds:saved?.rounds,total:meta.total,colors:meta.colors,trim,mode,any:full.placed,shown,correct,started,state}
}
function usageStateText(u){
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
function chartThumbnail(art,board){
 const icon=make(board.w,board.h)
 paintGrid(icon,board.layers.map(decode),colorBytes(art.palette))
 icon.setAttribute('aria-hidden','true')
 return icon
}
function studyButton(button,art,study,dialog){
 const size=sizeID(study),icon=chartThumbnail(art,study)
 const data=book?.works?.[identity(art)]?.boards?.[size]
 const u=sizeUsage(art,study,data)
 const fine=study.w>32||study.h>32
 const current=identity(art)===workID&&size===key
 const state=usageStateText(u),action=sizeAction(u),mark=sizeActionMark(u)
 const usage=fmt(u.total)+' 颗 · '+u.colors+' 色'+(u.mode?' · '+u.mode:'')
 const label=(study.name||'小图')+' · '+usage+' · '+study.w+' × '+study.h+' · '+state
 if(fine)button.classList.add('fine')
 button.classList.toggle('current',current)
 button.classList.toggle('resume',u.started&&u.state!=='已完成')
 button.classList.toggle('review',u.state==='已完成')
 button.title=action+art.title+' · '+label+(current?' · 当前':'')
 button.setAttribute('aria-label',button.title)
 const box=document.createElement('span');box.className='sizeText'
 if(dialog===$('updates')){
  box.textContent=action+' '+(study.name||'小图')+' · '+usage+' · '+state
 }else{
  const name=document.createElement('span');name.className='sizeName'
  name.textContent=(mark?mark+' · ':'')+(study.name||'小图')+' · '+study.w+'×'+study.h
  const meta=document.createElement('small');meta.className='sizeMeta'
  meta.textContent=usage+' · '+state
  box.append(name,meta)
 }
 button.replaceChildren(icon,box)
 button.onclick=()=>{dialog.close();openGuided(art,study)}
}
// All of an illustration's sizes count as one work. Changing the
// filter never selects a chart or writes a save.
const shelfGroups={allWorks:'全部',middleWorks:'指环王',recentWorks:'本次新增',startedWorks:'有进度'}
const middleKinds={allKinds:'全辑',portraits:'人物',places:'场景'}
let shelfGroup='allWorks',shelfKind='allKinds',shelfRecent=null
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
function filterShelf(id=shelfGroup){
 const list=$('catalog'),cards=[...list.children]
 const works=cards.filter(card=>card.dataset.work)
 const includes=(card,group)=>{
  if(group==='recentWorks')return shelfRecent?.has(card.dataset.work)
  if(group==='middleWorks')return card.dataset.number
  return group==='allWorks'||card.dataset.started
 }
 const amounts={}
 for(const key of Object.keys(shelfGroups))amounts[key]=works.filter(card=>includes(card,key)).length
 shelfGroup=amounts[id]?id:'allWorks'
 const recent=shelfGroup==='recentWorks',series=recent||shelfGroup==='middleWorks'
 const parts={allKinds:amounts[shelfGroup]}
 for(const kind of ['portraits','places'])parts[kind]=works.filter(card=>includes(card,shelfGroup)&&card.dataset.kind===kind).length
 if(!series||!parts[shelfKind])shelfKind='allKinds'
 $('shelfFilters').hidden=works.length<2
 $('shelfGroups').hidden=!amounts.middleWorks&&(!amounts.startedWorks||amounts.startedWorks===works.length)
 $('middleKinds').hidden=!series||!parts.portraits||!parts.places
 if($('middleKinds').hidden)shelfKind='allKinds'
 shelfButtons(shelfGroups,amounts,shelfGroup)
 shelfButtons(recent?{...middleKinds,allKinds:'全部新作'}:middleKinds,parts,shelfKind)
 const input=$('shelfQuery')
 if($('shelfFilters').hidden)input.value=''
 const term=shelfTerm(input.value||'')
 const sizeQuery=/^\d+x\d+$/.test(term)
 let shown=0,small=0
 for(const card of works){
  const inGroup=includes(card,shelfGroup)&&(shelfKind==='allKinds'||card.dataset.kind===shelfKind)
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
 $('shelfMatches').textContent=term?'找到 '+shown+' 幅':''
}
function browseShelf(id=shelfGroup){
 // Keep the canvases while typing. Rebuild only when the cover changes.
 if($('catalog').dataset.design!==shelfDesign())tiles(id)
 else filterShelf(id)
 $('catalog').scrollTop=0
}
for(const id of Object.keys(shelfGroups))$(id).onclick=()=>{shelfKind='allKinds';browseShelf(id)}
for(const id of Object.keys(middleKinds))$(id).onclick=()=>{shelfKind=id;browseShelf()}
$('shelfQuery').oninput=()=>browseShelf()
$('pocketWorks').onclick=()=>{
 const box=$('shelfQuery')
 box.value=shelfTerm(box.value||'')==='16x16'?'':'16×16'
 browseShelf()
}
$('showEveryWork').onclick=()=>{
 $('shelfQuery').value=''
 browseShelf('allWorks')
 $('shelfQuery').focus?.()
}
function tiles(group=shelfGroup){
 let list=$('catalog');list.replaceChildren()
 const game=$('antsLink'),active=ART?.boards.find(b=>sizeID(b)===key)
 game.hidden=!online
 game.href=active&&playableChart(active)?'ants/?chart='+encodeURIComponent(chartKey(ART,active)):'ants/'
 const design=shelfDesign()
 list.dataset.design=design
 $('dismiss').hidden=!ART
 if(!catalog.size){let t=document.createElement('p');t.textContent='还没有作品。选择一张图片，制作你的第一幅拼图。';list.append(t)}
 for(let [id,a] of catalog){
 let card=document.createElement('div'),cover,title=document.createElement('b'),by=document.createElement('small'),info=document.createElement('small')
 const study=studyBoard(a),requested=requestedBoard(a,design)
 const e=book.works[id],pair=!!study||a.boards.length>1
 const b=requested||(!study&&a.boards.find(b=>sizeID(b)===e?.current))||a.boards[a.defaultSize]
 card.className='artCard'+(id===workID&&(!study&&!requested||key===sizeID(b))?' current':'')
 by.className='by'
 // Small single-layer pixel charts stay crisp as cover thumbnails.
 if(a.lessons.length===1&&a.boards[a.defaultSize]&&a.boards[a.defaultSize].w*a.boards[a.defaultSize].h<=1024)card.classList.add('pixelCover')
 title.textContent=a.title;by.textContent=(a.series||'我的图片')+' · '+a.lessons.length+' 层'
 if(isPicture(a)){
  const t=pictureTolerance(a)
  by.textContent='图片制版 · '+(t==null?'自定色数上限 '+pictureLimit(a):'自动'+mergeLevels[t].label)+(a.pixelTidy?' · 已整理':'')
 }
 if(requested)cover=chartThumbnail(a,b)
 else if(study)cover=chartThumbnail(a,a.boards.reduce((a,b)=>a.w*a.h>b.w*b.h?a:b))
 else{
  cover=new Image();cover.alt='';cover.src=a.reference
 }
 if(id===mintID){
  card.classList.add('starter')
  by.textContent='初音未来 · 约 5 分钟'
  title.textContent='薄荷糖 · 入门'
 }
 if(study)by.textContent=a.series+' '+collectionNumber(a)+' · '+(b.name||'主图')
 const bu=sizeUsage(a,b,e?.boards?.[sizeID(b)])
 const started=Object.entries(e?.boards||{}).some(([,snapshot])=>savedProgress(snapshot).placed>0)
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
  if(id===mintID)openMint()
  else openGuided(a,b)
  $('shelf').close()
 }
 card.onclick=openWork
 coverButton.onclick=e=>{e?.stopPropagation?.();openWork()}
 card.append(coverButton,bar,title,info)
 // The cover may be a large painting with several playable smaller editions.
 if(online){
  const eligible=a.boards.filter(chart=>playableChart(chart)&&(!requested||chart===requested||dimensions(chart)===design))
   .sort((x,y)=>Math.max(x.w,x.h)-Math.max(y.w,y.h))
  for(const chart of eligible){
   const play=document.createElement('a')
   const multiple=eligible.some(other=>other!==chart&&dimensions(other)===dimensions(chart))
   const label=antDifficulty(chart)+' · '+chart.w+'×'+chart.h+(multiple?' '+chart.name:'')
   play.className='playAnts'
   play.textContent='搬豆 · '+label
   play.href='ants/?chart='+encodeURIComponent(chartKey(a,chart))
   play.setAttribute('aria-label','用《'+a.title+'》玩蚂蚁搬豆，'+label)
   play.onclick=e=>e.stopPropagation()
   card.append(play)
  }
 }
 if(pair){
  const wrap=document.createElement('div')
  wrap.className='collectionPair'
  if(study){
   wrap.dataset.number=collectionNumber(a)
   if(a.boards.some(b=>sizeID(b)==='16x16'))wrap.dataset.pocket='1'
   const subject=a.subject||study.name
   if(subject==='人物'||subject==='小像')wrap.dataset.kind='portraits'
   if(subject==='场景'||subject==='小景')wrap.dataset.kind='places'
  }
  wrap.append(card)
  const otherSizes=a.boards.filter(chart=>chart!==b&&(!requested||dimensions(chart)===design))
   .sort((x,y)=>x.w*x.h-y.w*y.h)
  for(const chart of otherSizes){
   const more=document.createElement('button')
   more.className='study'
   studyButton(more,a,chart,$('shelf'))
   wrap.append(more)
  }
  list.append(wrap)
 }else list.append(card)
 list.lastChild.dataset.work=id
 if(requested)list.lastChild.dataset.match=design
 // A mini chart can have its own title, such as 白树七星.
 list.lastChild.dataset.search=shelfTerm([a.series,a.title,a.id,title.textContent].join(' '))+
  ' '+a.boards.map(b=>typeof b.name==='string'?shelfTerm(b.name):'').join(' ')
 if(started)list.lastChild.dataset.started='1'
 }
 filterShelf(group)
}
function openShelf(group='allWorks',target,recent=null){
 if(!ready||op||touches.size||navigating!==null)return
 if(online)loadShelfArt?.()
 resetShelf();shelfGroup=group;shelfKind='allKinds';shelfRecent=recent
 // A size link opens the matching covers without changing the active chart.
 const size=/^\d+x\d+$/.test(target)?target.replace('x','×'):''
 $('shelfQuery').value=size
 tiles()
 $('shelf').showModal()
 const list=$('catalog')
 list.scrollTop=0
 if(group==='recentWorks'||size)return
 const entry=[...list.children].find(card=>!card.hidden&&(target?card.dataset.number===target:card.dataset.work===workID))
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
