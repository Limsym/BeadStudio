// The first article is the current release. Keep its read marker separate
// from the artwork, browser progress, and portable/offline saves.
;(()=>{
 const dialog=$('updates'),list=$('releaseList'),button=$('openUpdates')
 const current=list.querySelector('article[data-release]'),latest=current?.dataset.release
 if(!latest){button.hidden=true;return}
 const key='BeadStudio:lastSeenRelease'
 const stores=['localStorage','sessionStorage']
 const destination=()=>/^#(?:updates|lotr(?:-(?:\d{2}|\d{1,3}x\d{1,3}))?)$/.test(location.hash)?location.hash:''
 const fromGame=location.search?.startsWith('?ant=')
 let shown=false,direct=destination(),archive=null

 function lastSeen(){
  let newest=''
  for(const name of stores){
   try{
    const id=window[name].getItem(key)
    // A stale tab or an older offline copy must not roll this marker back.
    if(/^\d{10}$/.test(id)&&id>newest)newest=id
   }catch{} // Some browsers disallow storage on file URLs.
  }
  return newest
 }
 function markSeen(){
  if(lastSeen()>=latest)return
  for(const name of stores){
   try{window[name].setItem(key,latest);return}catch{}
  }
 }

 // Count works before the digest collapses repeated topics. A release can
 // have several sizes, and a local catalogue may only have some of them.
 function recentButton(since){
  const ids=new Set()
  for(const start of list.querySelectorAll('button[data-study]')){
   if(start.closest('article').dataset.release>since)ids.add(start.dataset.study)
  }
  if(ids.size<2)return
  const link=document.createElement('button')
  link.type='button';link.className='recentArt'
  link.setAttribute('aria-haspopup','dialog')
  const refresh=()=>{
   const available=[...ids].filter(id=>studyBoard(catalog.get(id)))
   link.hidden=available.length<2
   if(link.hidden)return
   const covers=available.slice(0,3).map(id=>{
    const art=catalog.get(id)
    return chartThumbnail(art,art.boards[art.defaultSize])
   })
   link.replaceChildren(...covers,'查看本次新增的 '+available.length+' 幅')
   link.onclick=()=>{dialog.close();openShelf('recentWorks',null,new Set(available))}
  }
  refresh()
  if(webRemainder)webRemainder.then(refresh)
  return link
 }

 // A small follow-up fix shouldn't hide the main release from a returning
 // user. Reserve the current notes, then add only unread, hand-picked tips.
 function buildSummary(since){
  const items=[...current.querySelectorAll('li[data-brief]')]
  if(!items.length)return false
  const categories=['新功能','体验改进','Bug 修复']
  const category=item=>item.parentElement.previousElementSibling.textContent.trim()
  const priority=item=>item.dataset.priority==='high'?2:item.dataset.brief==='keep'?1:0
  const byPriority=(a,b)=>priority(b)-priority(a)
  const topics=new Set(items.map(item=>item.dataset.topic))
  // Choose the most useful missed controls before capping the digest.
  // The newest example replaces an older explanation of the same shortcut.
  const extra=[...list.querySelectorAll('article+article li[data-brief="keep"]')]
   .filter(item=>item.closest('article').dataset.release>since)
   .filter(item=>{
    const topic=item.dataset.topic
    if(!topic)return true
    if(topics.has(topic))return false
    topics.add(topic)
    return true
   })
   .sort((a,b)=>categories.indexOf(category(a))-categories.indexOf(category(b))||byPriority(a,b))
   .slice(0,Math.max(0,4-items.length))
  items.push(...extra)
  // Put the essential controls first within each category, while still
  // reserving space for the release that triggered the notice.
  items.sort(byPriority)
  const digest=document.createElement('article'),date=current.querySelector('time').cloneNode(true)
  let recent=recentButton(since)
  if(extra.length)date.textContent='截至 '+date.textContent.split(' · ')[0]
  digest.append(date)
  for(const title of categories){
   const group=items.filter(item=>category(item)===title)
   if(!group.length)continue
   const heading=document.createElement('h3'),ul=document.createElement('ul')
   heading.textContent=title
   for(const item of group)ul.append(item.cloneNode(true))
   digest.append(heading,ul)
   if(recent){digest.append(recent);recent=null}
  }
  // Keep only one live copy of each button and restore the dated articles
  // intact when the user expands or dismisses the summary.
  archive=[...list.children]
  list.replaceChildren(digest)
  return extra.length>0
 }
 function restoreList(){
  if(archive){list.replaceChildren(...archive);archive=null}
 }
 function show(brief){
  if(!ready||!ART||op||touches.size||navigating!==null)return
  if(!dialog.open&&document.querySelector('dialog[open]'))return
  restoreList()
  const combined=brief&&buildSummary(lastSeen())
  dialog.classList.toggle('brief',brief)
  $('updatesTitle').textContent=combined?'近期更新':brief?'本次更新':'更新日志'
  $('allUpdates').hidden=!brief
  const practice=$('tryPractice')
  if(practice)practice.onclick=()=>{dialog.close();$('help').click()}
  const fish=$('tryFish')
  if(fish)fish.onclick=()=>{dialog.close();$('help').click();$('tryColors').click()}
  const mint=$('tryMint')
  if(mint){
   const refresh=()=>{
    const art=catalog.get(mintID)
    mint.hidden=!art
    if(art)mint.querySelector('img').src=art.reference||art.boards[art.defaultSize].thumb
   }
   refresh()
   if(mint.hidden&&webRemainder)webRemainder.then(refresh)
   mint.onclick=()=>{
    const art=catalog.get(mintID)
    if(art?.file&&!art.palette)openMint(dialog,mint)
    else{dialog.close();openMint()}
   }
  }
  // Additional charts belong to existing works. Keep them out of the
  // new-work count and hide their actions in older offline collections.
  for(const start of list.querySelectorAll('button[data-edition]')){
   const print=start.parentElement.querySelector('.seeSeries')
   const refresh=()=>{
    const art=catalog.get(start.dataset.edition)
    const board=art?.boards.find(b=>sizeID(b)===start.dataset.size)
    start.hidden=!board
    if(print)print.hidden=!board
    if(!board)return
    studyButton(start,art,board,dialog)
    if(!print)return
    print.setAttribute('aria-label','查看《'+art.title+'》原画')
    print.onclick=()=>viewPrint(art)
   }
   refresh()
   if(start.hidden&&webRemainder)webRemainder.then(refresh)
  }
  for(const start of list.querySelectorAll('button[data-study]')){
   const more=start.parentElement?.querySelector('.seeSeries')
   const refresh=()=>{
    const art=catalog.get(start.dataset.study),study=studyBoard(art)
    start.hidden=!study
    if(study)studyButton(start,art,study,dialog)
    if(more){
     more.hidden=!study
     if(study){
      const b=art.boards.reduce((a,b)=>a.w*a.h>b.w*b.h?a:b)
      const choices=art.boards.length>1
      more.replaceChildren(chartThumbnail(art,b),choices?'看插画 · 选尺寸':'在作品库查看')
      more.setAttribute('aria-label',art.title+(choices?' · 看插画和选择尺寸':' · 在作品库查看'))
      more.onclick=()=>{dialog.close();openShelf('middleWorks',collectionNumber(art))}
     }
    }
   }
   refresh()
   if(start.hidden&&webRemainder)webRemainder.then(refresh)
  }
  if(!dialog.open)dialog.showModal()
  list.scrollTop=0
  $('updatesTitle').focus({preventScroll:true})
  shown=true;direct=false
  button.classList.remove('unread')
  markSeen()
 }
 button.onclick=$('allUpdates').onclick=()=>show(false)
 $('closeUpdates').onclick=$('dismissUpdates').onclick=()=>dialog.close()
 dialog.addEventListener('close',()=>{
  if(!dialog.open)restoreList()
  if(location.hash==='#updates'){
   try{history.replaceState(history.state,'',location.pathname+location.search)}catch{}
  }
 })

 // Both startup paths close their connection dialog once the board is ready.
 // If another dialog is still needed (e.g. an empty library), wait for it too.
 function onReady(){
  if((shown&&!direct)||!ready||!ART||document.hidden)return
  if(document.querySelector('dialog[open]')&&!dialog.open)return
  if(direct==='#updates'){show(false);return}
  if(direct){
   // A link opens the shelf, leaving the previous chart and unread tips
   // untouched. A local work may have restored before the catalogue.
   if(dialog.open||op||touches.size||navigating!==null)return
   if(lastSeen()<latest)button.classList.add('unread')
   if($('disk').dataset.state==='bad')return
   if(webRemainder&&![...catalog.values()].some(studyBoard)){
    const target=direct
    webRemainder.then(()=>{if(target===direct)onReady()})
    return
   }
   openShelf('middleWorks',direct.slice(6))
   direct='';shown=true
   try{history.replaceState(history.state,'',location.pathname+location.search)}catch{}
   return
  }
  if(lastSeen()>=latest){shown=true;return}
  if(fromGame){
   button.classList.add('unread')
   shown=true
   return
  }
  if($('disk').dataset.state==='bad'){
   // Don't cover a warning about unsaved work.
   button.classList.add('unread')
   return
  }
  show(true)
 }
 document.addEventListener('close',onReady,true)
 document.addEventListener('visibilitychange',onReady)
 window.addEventListener('hashchange',()=>{direct=destination();onReady()})
 onReady()
})()
