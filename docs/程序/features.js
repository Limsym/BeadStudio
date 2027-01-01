// Lightweight workshop controls are also needed before the editor or PNG renderer is loaded.
// Each size and colour setting gets its own palette and progress. Link versions without
// rewriting an older artwork, including versions made before resizing.
function isPicture(a){
 return a?.series==='图片制版'&&a.id.startsWith('pic-')&&a.lessons.length===1&&a.boards.length===1
}
function samePicture(a,b){
 return isPicture(a)&&isPicture(b)&&(a.pictureRoot||a.id)===(b.pictureRoot||b.id)&&a.reference===b.reference
}
function pictureSizes(a){
 return [...catalog.values()].filter(b=>samePicture(a,b)).sort((a,b)=>longEdge(a)-longEdge(b)||pictureLimit(a)-pictureLimit(b))
}
function longEdge(a){
 const b=a.boards[0]
 return Math.max(b.w,b.h)
}
function pictureSizeLabel(art,progress){
 const b=art.boards[0],t=pictureTolerance(art),meta=measureBoard(b)
 const colors=meta.colors+'色'+(t==null?'':' · '+mergeLevels[t].label)
 const placed=progress?progress.placed:0,correct=progress?progress.correct:0
 const state=!placed?'未开始':correct>=meta.total?'已完成':'已拼 '+progressText(correct,meta.total)
 return b.w+'×'+b.h+'　'+colors+(art.pixelTidy?' · 已整理':'')+' · '+state
}
function pictureSaved(art,saved){
 return saved??book?.works?.[identity(art)]?.boards?.[sizeID(art.boards[0])]
}
function addPictureSizes(a){
 const menu=$('size')
 menu.children[0].textContent=pictureSizeLabel(a,savedProgress(pictureSaved(a)))
 for(const other of pictureSizes(a)){
  if(identity(a)===identity(other))continue
  menu.append(new Option(pictureSizeLabel(other,savedProgress(pictureSaved(other))),'picture:'+identity(other)))
 }
 menu.append(new Option('调整长边格数和颜色…','resize'))
}
function pictureLimit(a){
 if(Number.isInteger(a.colorLimit)&&a.colorLimit>=a.palette.length&&a.colorLimit<=128)return a.colorLimit
 // The first picture maker had only three choices and stored no ceiling.
 return [16,32,48].find(n=>n>=a.palette.length)||a.palette.length
}
function pictureTolerance(a){
 const t=a.colorTolerance
 return Number.isInteger(t)&&mergeLevels[t]&&a.colorLimit===mergeLevels[t].max?t:null
}
// These are craft defaults, not visibility thresholds. The RMS error
// controls the whole chart. The peak error protects small accents.
const mergeLevels=[
 {label:'细致',rms:.032,peak:.105,max:12},
 {label:'均衡',rms:.052,peak:.16,max:8},
 {label:'精简',rms:.085,peak:.19,max:6}
]

let reviewSaving=false
function download(blob,file){
 const url=URL.createObjectURL(blob)
 try{
  const el=document.createElement('a')
  el.href=url;el.download=file;el.click()
 }finally{setTimeout(()=>URL.revokeObjectURL(url),60000)}
}
function pngBusy(review,busy){
 const controls=$(review?'exportView':'imageGrid')
 if(review){reviewSaving=busy;$('playAgain').disabled=busy}
 controls.disabled=busy||review&&(reviewFailed||reviewHold!==null)
 controls.setAttribute('aria-busy',busy)
 if(review)controls.textContent=busy?'正在生成…':showingFinish?'保存成品图':'导出当前画面 PNG'
 else $('imageStyle').textContent=busy?'正在生成 PNG…':(pixel?'方块像素':'拼豆')+' · PNG'
}
function dialog(help){
 if(op||touches.size)return
 $('caption').textContent=help?'新手指南':'存档与导出'
 $('how').hidden=!help
 $('manage').hidden=help
 if(help){
  resetPractice();$('how').scrollTop=0
  const active=ART?.boards.find(b=>sizeID(b)===key)
  $('antsOption').hidden=!online||active?.transparent===true
  $('antsLink').href=active&&playableChart(active)?'ants/?chart='+encodeURIComponent(chartKey(ART,active)):'ants/'
 }
 else showSaveOptions()
 $('modal').showModal();$('modal').scrollTop=0
}
$('close').onclick=()=>$('modal').close();$('help').onclick=()=>dialog(true);$('files').onclick=()=>dialog(false)
ref.onload=draw

// Classic scripts work from both an HTTPS site and a downloaded file: folder.
// Deduplicate overlapping requests and let the next action retry a failed file.
const optionalScripts=new Map()
function loadFeature(file){
 if(!optionalScripts.has(file)){
  const request=new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='程序/'+file
   script.onload=()=>resolve()
   script.onerror=()=>{script.remove();reject(Error(file))}
   document.head.append(script)
  }).catch(error=>{optionalScripts.delete(file);throw error})
  optionalScripts.set(file,request)
 }
 return optionalScripts.get(file)
}
function loadEditor(){
 // Neither file calls the other during script initialization.
 return Promise.all([loadFeature('pixel-art.js?v=1'),loadFeature('picture.js?v=20')])
}
function editorReady(){
 return typeof openPictureFile==='function'&&typeof tidyGrid==='function'
}
function clearPicture(){
 if(editorReady())resetPictureEditor()
}
$('fromPicture').onclick=$('replacePic').onclick=()=>$('picture').click()
$('picture').onchange=async e=>{
 const file=e.target.files[0]
 e.target.value=''
 if(!file||!$('shelf').open)return
 if(!editorReady()){
  const current=shelfTask()
  msg('正在载入图片制版工具…')
  try{await loadEditor()}catch{
   if(current())msg('制版工具未能载入，请重新选择图片再试。')
   return
  }
  if(!current())return
  msg('');clearPicture()
 }
 return openPictureFile(file)
}
async function resizePicture(){
 if(!editorReady()){
  const art=ART
  note('正在载入图片制版工具…')
  try{await loadEditor()}catch{
   if(ART===art)note('制版工具未能载入，请重新选择调整尺寸。')
   return
  }
  if(art!==ART||op||touches.size||document.querySelector('dialog[open]'))return
 }
 return editPictureSize()
}
async function openReview(through,finish=false){
 if(typeof showReview!=='function'){
  const art=ART,size=key
  note('正在载入作品预览…')
   try{await loadFeature('output.js?v=20')}catch{
   if(art===ART&&size===key)note('预览未能载入，请再次点击预览。')
   return
  }
  if(art!==ART||size!==key||document.hidden||document.querySelector('dialog[open]')||
     navigating!==null||finish&&!boardComplete())return
 }
 return showReview(through,finish)
}
async function exportPicture(layer){
 if(typeof output!=='function'){
  const visit=fileVisit
  const active=()=>visit===fileVisit&&$('modal').open&&!$('manage').hidden&&!$('importReview').open
  pngBusy(false,true)
  try{await loadFeature('output.js?v=20')}catch{
   if(active())$('fileMessage').textContent='导出工具未能载入，请重试。'
   return
  }finally{if(visit===fileVisit)pngBusy(false,false)}
  if(!active())return
 }
 return output(layer)
}
$('demo').onclick=()=>exportPicture(-2)
$('one').onclick=()=>exportPicture(st)
$('all').onclick=()=>exportPicture(0)
$('mine').onclick=()=>exportPicture(-1)
$('review').onclick=()=>openReview()
$('reviewHere').onclick=()=>boardComplete()?playAgain():openReview(st)
