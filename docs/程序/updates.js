// The first article is the current release. Keep its read marker separate
// from the artwork, browser progress, and portable/offline saves.
;(()=>{
 const dialog=$('updates'),list=$('releaseList'),button=$('openUpdates')
 const latest=list.querySelector('article[data-release]')?.dataset.release
 if(!latest){button.hidden=true;return}
 const key='BeadStudio:lastSeenRelease'
 const stores=['localStorage','sessionStorage']
 let shown=false,direct=location.hash==='#updates'

 function seen(){
  for(const name of stores){
   try{
    const id=window[name].getItem(key)
    // A stale tab or an older offline copy must not roll this marker back.
    if(/^\d{10}$/.test(id)&&id>=latest)return true
   }catch{} // Some browsers disallow storage on file URLs.
  }
  return false
 }
 function markSeen(){
  if(seen())return
  for(const name of stores){
   try{window[name].setItem(key,latest);return}catch{}
  }
 }

 function show(brief){
  if(!ready||!ART||op||touches.size||navigating!==null)return
  if(!dialog.open&&document.querySelector('dialog[open]'))return
  dialog.classList.toggle('brief',brief)
  $('updatesTitle').textContent=brief?'本次更新':'更新日志'
  $('allUpdates').hidden=!brief
  if(!dialog.open)dialog.showModal()
  list.scrollTop=0
  $('updatesTitle').focus({preventScroll:true})
  shown=true;direct=false
  button.classList.remove('unread')
  markSeen()
 }
 button.onclick=$('allUpdates').onclick=()=>show(false)
 const practice=$('tryPractice')
 if(practice)practice.onclick=()=>{
  dialog.close()
  $('help').click()
 }
 $('closeUpdates').onclick=$('dismissUpdates').onclick=()=>dialog.close()
 dialog.addEventListener('close',()=>{
  if(location.hash==='#updates'){
   try{history.replaceState(history.state,'',location.pathname+location.search)}catch{}
  }
 })

 // Both startup paths close their connection dialog once the board is ready.
 // If another dialog is still needed (e.g. an empty library), wait for it too.
 function onReady(){
  if((shown&&!direct)||!ready||!ART||document.hidden)return
  if(document.querySelector('dialog[open]')&&!dialog.open)return
  if(direct){show(false);return}
  if(seen()){shown=true;return}
  if($('disk').dataset.state==='bad'){
   // Don't cover a warning about unsaved work.
   button.classList.add('unread')
   return
  }
  show(true)
 }
 document.addEventListener('close',onReady,true)
 document.addEventListener('visibilitychange',onReady)
 window.addEventListener('hashchange',()=>{direct=location.hash==='#updates';onReady()})
 onReady()
})()
