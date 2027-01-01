const $=id=>document.getElementById(id),cvs=$('canvas'),ctx=cvs.getContext('2d'),ref=new Image()
const pad=n=>('0'+n).slice(-2),fmt=n=>n.toLocaleString('en-US')
const make=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
function decode(text){
 const raw=atob(text),bytes=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
 return bytes
}
function encode(bytes){
 let raw=''
 for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return btoa(raw)
}
function colorBytes(palette){
 return palette.map(c=>c[2].match(/../g).map(v=>parseInt(v,16)))
}
// Make a one-pixel-per-cell image in a single upload. An empty cell keeps
// the previous layer, or remains transparent on a standalone layer icon.
function paintGrid(canvas,grids,colors=paletteRGB){
 const g=canvas.getContext('2d'),image=g.createImageData(canvas.width,canvas.height)
 const pixels=image.data
 for(const cells of grids)for(let i=0;i<cells.length;i++){
  if(cells[i]===255)continue
  const rgb=colors[cells[i]],p=4*i
  pixels[p]=rgb[0];pixels[p+1]=rgb[1];pixels[p+2]=rgb[2];pixels[p+3]=255
 }
 g.putImageData(image,0,0)
}
const online=/^https?:$/.test(location.protocol)
let pixel=false,spotlight=false,pendingOnly=false
// G hides both the route and its highlights without ending a Q search.
function showingMatches(){return mode===3&&guide&&spotlight}
let boardMeta=[]
try{pixel=localStorage.getItem('BeadStudio:style')==='pixel'}catch{}
try{pendingOnly=localStorage.getItem('BeadStudio:pendingOnly')==='1'}catch{}
function styleChange(value,initial=false){
 pixel=value;active('styles',pixel?1:0)
 if(initial)return
 try{localStorage.setItem('BeadStudio:style',pixel?'pixel':'bead')}catch{}
 if(!ART)return
 beads=css.map(bead);ui()
 if(mode===0||mode===2)note('已切换，成品和拼板中可查看效果')
}
$('round').onclick=()=>styleChange(false)
$('square').onclick=()=>styleChange(true)
styleChange(pixel,true)
let ART,P,lessons,css,paletteRGB,ink,hintInk,pixelInk,base,beads,N,workID,boardLesson=''
function editionName(art=ART,b=art.boards.find(chart=>sizeID(chart)===key)){
 return art.boards.some(other=>other!==b&&dimensions(other)===dimensions(b))?b.name:''
}
function boardLabel(art=ART,b=art.boards.find(chart=>sizeID(chart)===key)){
 const name=editionName(art,b)
 return b.w+' × '+b.h+(name?' · '+name:'')
}
const boardMetaCache=new WeakMap(),savedProgressCache=new WeakMap()
function measureBoard(b){
 let meta=boardMetaCache.get(b)
 if(meta)return meta
 let total=0;const used=new Set()
 const layers=b.layers.map(decode)
 if(layers.length>1){
  // Covered layers still cost beads in the full stack. Simplified layers only
  // need the topmost non-empty colour at each position.
  let visible=0;const shown=new Set(),n=layers[0].length
  for(let i=0;i<n;i++){
   let top=255
   for(const cells of layers){
    const value=cells[i]
    if(value!==255){total++;used.add(value);top=value}
   }
   if(top!==255){visible++;shown.add(top)}
  }
  meta={total,colors:used.size,visible:{total:visible,colors:shown.size}}
 }else{
  for(const cells of layers)for(const value of cells)if(value!==255){total++;used.add(value)}
  meta={total,colors:used.size,visible:{total,colors:used.size}}
 }
 boardMetaCache.set(b,meta)
 return meta
}
function measureArt(a){return a.boards.map(measureBoard)}
function trimmedSaved(id,saved){
 return id==='miku-seaside@1'&&(wholeByDefault(saved)||saved?.workspace?.visibleOnly===true)
}
function boardUsage(board,saved,id){
 const meta=measureBoard(board)
 return trimmedSaved(id,saved)?meta.visible:meta
}
function savedProgress(saved){
 if(!saved)return {placed:0,correct:0}
 let progress=savedProgressCache.get(saved)
 if(!progress){progress={placed:beadCount(saved),correct:correctCount(saved)};savedProgressCache.set(saved,progress)}
 return progress
}
function progressState(meta,progress){
 const {placed,correct}=progress
 return !placed?'未开始':correct>=meta.total?'已完成':'已拼 '+progressText(correct,meta.total)
}
function sizeLabel(b,meta,progress,pending,mode){
 return b.w+' × '+b.h+'　'+(b.name||'')+' · '+meta.colors+' 色'+(mode?' · '+mode:'')+' · '+(pending?'叠画有进度':progressState(meta,progress))
}
function updateSizeLabels(live){
 if(!ART||!boardMeta.length)return
 const menu=$('size')
 if(typeof isPicture==='function'&&isPicture(ART)){
  for(const option of menu.children){
   if(option.value==null||option.value==='resize')continue
   const value=String(option.value),art=value.startsWith('picture:')?catalog.get(value.slice(8)):ART
   if(!art||typeof samePicture!=='function'||!samePicture(art,ART))continue
   const progress=identity(art)===workID&&live?live:savedProgress(pictureSaved(art))
   const text=pictureSizeLabel(art,progress)
   if(option.textContent!==text)option.textContent=text
   option.title=text
  }
  syncSizePicker()
  return
 }
 ART.boards.forEach((b,index)=>{
  const option=menu.children[index]
  if(!option)return
  const id=sizeID(b),saved=snapshots[id]
  const trim=workID==='miku-seaside@1'&&(id===key&&live?!!coveredMarks:trimmedSaved(workID,saved))
  const progress=id===key&&live?live:trim&&saved?
   {placed:visibleProgress(b,saved,true),correct:visibleProgress(b,saved)}:savedProgress(saved)
  const hidden=trim&&saved?savedProgress(saved).placed:0
  const mode=workID==='miku-seaside@1'?((id===key&&live?wholeSea:wholeByDefault(saved))?'整幅':trim?'精简':'叠画'):''
  const text=sizeLabel(b,trim?boardMeta[index].visible:boardMeta[index],progress,hidden>0&&!progress.placed,mode)
  if(option.textContent!==text)option.textContent=text
  option.title=text
 })
 const current=ART.boards.findIndex(b=>sizeID(b)===key)
 if(current>=0&&menu.children[current])menu.title=menu.children[current].textContent
 updateFamilySizeOptions(menu)
 syncSizePicker()
}
let sizeMenuOpen=false
function compactSizeLabel(text){
 const gap=text.indexOf('　')
 if(gap<0)return {main:text,mode:'',state:''}
 const main=text.slice(0,gap),parts=text.slice(gap+1).split(' · ').filter(Boolean)
 if(!parts.length)return {main,mode:'',state:''}
 const state=parts[parts.length-1]
 const mode=/^\d+色$/.test(parts[0])?parts[0]:parts.slice(0,-1).filter(part=>!/^\d+ 色$/.test(part)).join(' · ')
 return {main,mode,state}
 }
function shortSizeName(name){return name==='轻量全景'?'轻量':name.split(' · ')[0]}
function syncSizePicker(){
 const menu=$('size'),pick=$('sizePick')
 if(!menu||!pick)return
 const idx=Number.isInteger(menu.selectedIndex)&&menu.selectedIndex>=0?menu.selectedIndex:(+menu.value||0)
 const option=menu.children[idx]||menu.children[0]
 const full=option?.textContent||''
 const compact=compactSizeLabel(full)
 const main=$('sizePickMain'),mode=$('sizePickMode'),short=$('sizePickModeShort'),state=$('sizePickState')
 const modeParts=compact.mode.split(' · '),modeTag=modeParts.find(part=>part==='精简'||part==='叠画')
 const shortMode=modeTag?modeParts.filter(part=>part!==modeTag).join(' · ')+' · '+modeTag:shortSizeName(compact.mode)
 if(main)main.textContent=compact.main
 if(mode)mode.textContent=compact.mode.includes(' · ')?shortMode:compact.mode
 if(short)short.textContent=shortMode
 if(state)state.textContent=compact.state?(compact.mode?' · ':'')+compact.state:''
 pick.title=full
 pick.setAttribute('aria-label','画板大小和颜色：'+full)
}
function closeSizeMenu(restoreFocus=false){
 const menu=$('sizeMenu'),pick=$('sizePick')
 if(!menu||!sizeMenuOpen)return
 sizeMenuOpen=false
 menu.hidden=true
 menu.classList.remove('open')
 menu.replaceChildren()
 if(pick)pick.setAttribute('aria-expanded','false')
 if(restoreFocus&&typeof pick?.focus==='function')pick.focus()
}
function fillSizeMenu(){
 const menu=$('sizeMenu'),select=$('size')
 if(!menu||!select)return
 const rows=[...select.children],current=String(select.value)
 menu.replaceChildren()
 rows.forEach((option,i)=>{
  const value=option.value==null?String(i):String(option.value)
  const action=value==='resize'
  const button=document.createElement('button')
  button.type='button';button.className='sizeOption';button.dataset.value=value
  button.setAttribute('role','option')
  button.setAttribute('aria-selected',value===current?'true':'false')
  if(action)button.dataset.action='resize'
  const text=document.createElement('span');text.className='sizeOptionText';text.textContent=option.textContent||''
  const hint=document.createElement('span');hint.className='sizeOptionHint';hint.textContent=action?'打开':value===current?'当前':'切换'
  button.append(text,hint)
  button.onclick=()=>chooseSizeValue(value)
  menu.append(button)
 })
}
function openSizeMenu(){
 const menu=$('sizeMenu'),pick=$('sizePick')
 if(!menu||!pick||sizeMenuOpen)return
 fillSizeMenu()
 menu.hidden=false;menu.classList.add('open')
 const rect=pick.getBoundingClientRect(),winW=window.innerWidth||(document.documentElement&&document.documentElement.clientWidth)||360,winH=window.innerHeight||(document.documentElement&&document.documentElement.clientHeight)||640
 const width=Math.max(200,Math.min(430,winW-12))
 menu.style.width=width+'px'
 const left=Number.isFinite(rect.left)?Math.min(Math.max(6,rect.left),Math.max(6,winW-6-width)):6
 let top=Number.isFinite(rect.bottom)?rect.bottom+4:48
 const height=menu.offsetHeight||Math.min(winH-16,300)
 if(Number.isFinite(top)&&top+height>winH-6)top=Math.max(6,winH-6-height)
 menu.style.left=Math.round(left)+'px';menu.style.top=Math.round(top)+'px'
 sizeMenuOpen=true
 pick.setAttribute('aria-expanded','true')
 const items=[...menu.children],active=items.find(item=>item.getAttribute?.('aria-selected')==='true')||items[0]
 if(typeof active?.focus==='function')active.focus()
}
function chooseSizeValue(value){
 const select=$('size')
 if(!select)return
 const current=String(select.value)
 closeSizeMenu(true)
 if(value===current)return
 if(![...select.children].some((option,i)=>(option.value==null?String(i):String(option.value))===value))return
 select.value=value
 if(typeof select.onchange==='function')select.onchange({target:select})
}
$('sizePick').onclick=()=>{if(sizeMenuOpen)closeSizeMenu(true);else openSizeMenu()}
window.addEventListener('resize',()=>{if(sizeMenuOpen)closeSizeMenu()})
window.addEventListener('scroll',e=>{if(sizeMenuOpen&&!$('sizeMenu')?.contains?.(e.target))closeSizeMenu()},true)
let sizeMenuDismissClick=false,sizeMenuDismissTimer=0
document.addEventListener('pointerdown',e=>{
 if(!sizeMenuOpen){
  sizeMenuDismissClick=false
  clearTimeout(sizeMenuDismissTimer)
  return
 }
 const target=e.target,menu=$('sizeMenu'),pick=$('sizePick')
 if(target===pick||target===menu||menu?.contains?.(target)||target?.closest?.('#sizePick,#sizeMenu'))return
 e.preventDefault?.();e.stopImmediatePropagation?.()
 closeSizeMenu()
 sizeMenuDismissClick=true
 clearTimeout(sizeMenuDismissTimer)
},true)
document.addEventListener('pointerup',()=>{
 if(!sizeMenuDismissClick)return
 clearTimeout(sizeMenuDismissTimer)
 sizeMenuDismissTimer=setTimeout(()=>{sizeMenuDismissClick=false},400)
},true)
document.addEventListener('pointercancel',()=>{
 clearTimeout(sizeMenuDismissTimer)
 sizeMenuDismissClick=false
},true)
document.addEventListener('click',e=>{
 if(!sizeMenuDismissClick)return
 sizeMenuDismissClick=false
 clearTimeout(sizeMenuDismissTimer)
 e.preventDefault?.();e.stopImmediatePropagation?.()
},true)
document.addEventListener('keydown',e=>{
 if(!sizeMenuOpen)return
 const menu=$('sizeMenu')
 if(e.key==='Escape'){e.preventDefault?.();e.stopPropagation?.();closeSizeMenu(true);return}
 if(!menu||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
 const items=[...menu.children]
 if(!items.length)return
 e.preventDefault?.();e.stopPropagation?.()
 const pos=items.indexOf(document.activeElement)
 let next=e.key==='Home'?0:e.key==='End'?items.length-1:(pos+(e.key==='ArrowDown'?1:-1)+items.length)%items.length
 if(typeof items[next]?.focus==='function')items[next].focus()
})
$('sizeMenu').addEventListener('focusout',()=>{
 if(!sizeMenuOpen)return
 setTimeout(()=>{
  if(!sizeMenuOpen)return
  const active=document.activeElement,menu=$('sizeMenu'),pick=$('sizePick')
  if(!menu||!pick||menu.contains?.(active)||active===pick)return
  closeSizeMenu()
 },0)
})
function switchSizeNote(index){
 const b=ART.boards[index],trim=!!coveredMarks&&workID==='miku-seaside@1'
 const meta=trim?boardMeta[index].visible:boardMeta[index]
 const size=boardLabel(ART,b),base=size+' · '+meta.colors+' 色'
 const saved=snapshots[sizeID(b)]
 const any=saved?savedProgress(saved).placed:0
 const correct=saved?(trim?visibleProgress(b,saved):savedProgress(saved).correct):0
 if(!any){note(base+' · 未开始');return}
 if(correct>=meta.total){note(base+' · 已完成 · 可回看或导出');return}
 const where=mode===3&&focus?'接着第 '+(Math.floor(focus[0]/w)+1)+' 行 '+(focus[0]%w+1)+' 列':
  mode===3&&outsideTarget?'接着上次画外的下一段':mode===3?'已恢复上次视野':'已恢复上次进度'
 note(size+' · '+where)
}
const mintID='miku-mint@1'
// Colour, subject and opening cells (one-based row/column). Keep the recipe
// tied to this revision so older saves and downloaded charts use it too.
function mintBoard(){return workID===mintID&&w===17&&h===14&&N===1&&P.map(c=>c[0]).join('')==='ABCDEFG'}
// A small design may use only a subset of the large print's colours and
// place a feature somewhere entirely different. Read each route in isolation.
// Use step labels only for the current chart. Palette IDs and stored bead
// indices are shared by all sizes, including older backups.
let recipe=null,stepNumbers=null
function chartCode(c){return stepNumbers?.[c]??P[c][0]}
// Physical colours are a display mapping only. Keep the original colour
// indices, digital palette, route and save data untouched.
let physicalScheme=null,physicalFocus=-1,physicalStyle=null,physicalRendered=null,physicalOptionsBoard=null,physicalOptionsLegacy=null,physicalStats=null
function currentPhysical(){return mode===2?physicalScheme:null}
function physicalOptions(){return ART?.boards.find(b=>sizeID(b)===key)?.physicalPalettes||[]}
const automaticPhysicalOption='auto:mard221'
function physicalCount(c){return physicalStats.groups.find(g=>g.index===physicalStats.rep[c])?.amount||0}
function physicalSelected(c){return physicalFocus>=0&&c!==255&&physicalStats.rep[c]===physicalFocus}
function physicalTitle(){return physicalFocus<0?'全图 · '+fmt(physicalStats.total)+' 颗':physicalScheme.colors[physicalFocus][0]+' · '+fmt(physicalCount(physicalFocus))+' 颗'}
function resetPhysical(){
 if(physicalScheme){paletteLayer=null;physicalRendered=null;surface=sheet=null}
 physicalScheme=physicalStyle=physicalStats=null;physicalFocus=-1
}
function setPhysicalScheme(next){
 resetPhysical()
 if(next){
  physicalScheme=next
  physicalStats=physicalUsage(finalGrid,P.length,next.colors)
  const colors=colorBytes(next.colors)
  physicalStyle={paletteRGB:colors,css:next.colors.map(c=>'#'+c[2]),ink:BeadCore.labelInk(colors,1),
   hintInk:BeadCore.labelInk(colors,.77),pixelInk:BeadCore.labelInk(colors,.52),chartCode:c=>next.colors[c][0]}
  surface=sheet=null
 }
 paletteLayer=null;physicalRendered=null
 hover=-1;clearNote();ui()
}
function choosePhysical(id){
 if(op||touches.size||navigating!==null)return
 const next=id===automaticPhysicalOption?generatedPhysicalScheme(automaticPhysical().codes):physicalOptions().find(p=>p.id===id)||null
 if(next){commitView();setMode(2)}
 setPhysicalScheme(next)
}
function focusPhysical(c){
 if(!currentPhysical()||op||touches.size||c!==-1&&!physicalStats.counts[c])return
 physicalFocus=c===-1?-1:physicalStats.rep[c]
 updatePhysicalControls();updatePalette();updateLesson();status();draw()
}
function updatePhysicalControls(){
 const board=ART.boards.find(b=>sizeID(b)===key),options=physicalOptions(),active=currentPhysical()
 const select=$('physicalPalette')
 const legacy=active&&!active.generated?active.id:null
 if(physicalOptionsBoard!==board||physicalOptionsLegacy!==legacy){
  physicalOptionsBoard=board
  physicalOptionsLegacy=legacy
  select.replaceChildren(new Option('原作色卡',''),new Option('线下 · MARD 221 自动配色',automaticPhysicalOption))
  // Existing explicit links still render their exact historical mapping,
  // but the old preset is no longer offered as a selectable palette.
  if(legacy){const option=new Option('旧链接配色 · '+active.brand,legacy);option.hidden=option.disabled=true;select.append(option)}
 }
 $('physicalControls').hidden=mode!==2&&!options.length
 select.value=active?.generated?automaticPhysicalOption:active?.id||''
 $('physicalFull').hidden=!active
 $('physicalEdit').hidden=!active?.generated
 $('all').textContent=active?'整幅实体色号图':stepNumbers?'整幅步骤图':'整幅色号图'
 $('physicalFull').setAttribute('aria-pressed',String(!!active&&physicalFocus<0))
 document.body.classList.toggle('physical-view',!!active)
}
function updatePhysicalPalette(){
 const wrap=$('colors'),scheme=currentPhysical()
 wrap.classList.toggle('pending',false)
 $('paletteHeading').textContent=scheme.brand+' 色卡'
 $('colors').setAttribute('aria-label',scheme.brand+' 色卡')
 if(physicalRendered!==scheme){
  physicalRendered=scheme;paletteLayer=null;paletteStyle=null;lastSelection=-1
  wrap.replaceChildren();wrap.scrollLeft=wrap.scrollTop=0
  for(const {index:c,amount:quantity} of physicalStats.groups){
   const b=document.createElement('button'),a=make(72,72),[code,name,hex]=scheme.colors[c]
   b.className='sw';b.dataset.color=c
   const g=a.getContext('2d');g.fillStyle='#'+hex;g.fillRect(0,0,72,72)
   const label=document.createElement('b'),subject=document.createElement('span'),amount=document.createElement('small')
   label.textContent=code;subject.textContent=name;subject.className='colorName';amount.textContent=fmt(quantity)+' 颗'
   b.title=code+' · '+name+' · '+amount.textContent;b.setAttribute('aria-label',b.title)
   b.append(a,label,subject,amount)
   b.onclick=()=>focusPhysical(physicalFocus===c?-1:c)
   wrap.append(b)
  }
 }
 for(const b of wrap.children){const on=+b.dataset.color===physicalFocus;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))}
 $('counts').textContent=physicalFocus<0?fmt(physicalStats.total)+' 颗':fmt(physicalCount(physicalFocus))+' 颗'
}
$('physicalPalette').onchange=e=>choosePhysical(e.target.value)
$('physicalFull').onclick=()=>focusPhysical(-1)

function boardRecipe(board){
 if(mintBoard())return BeadCore.mintRecipe(P.map(c=>c[0]),w)
 return N===1?BeadCore.recipe(board.route,P.map(c=>c[0]),d,colorCount):null
}
function recipeIndex(){return recipe.findIndex(s=>s.color===sel)}
// A hand-picked colour later in the route is allowed, but it is not the
// recommended next step. Keep the first unfinished step visible so a
// beginner never thinks those earlier beads were skipped.
function recipePosition(){
 if(!recipe||mode!==3||!guide||tool!==0||steps[st]===filled[st]||!counts[st][sel])return null
 const index=recipeIndex()
 if(index<0)return null
 const next=recipe.findIndex(item=>counts[st][item.color]>0)
 return {index,next,ahead:next>=0&&index>next}
}
function paletteRevealTarget(){
 const wrap=$('colors'),plan=recipePosition()
 if(plan?.ahead){
  const next=recipe[plan.next].color,swatch=[...wrap.children].find(b=>+b.dataset.color===next)
  if(swatch)return swatch
 }
 return wrap.querySelector('.on')
}
const mutedInk=BeadCore.mutedInk
function labelInk(alpha){return BeadCore.labelInk(paletteRGB,alpha)}
function selectWork(a,size){
 if(ART)commitView()
 ART=a;workID=identity(a);P=a.palette;lessons=[[],...a.lessons];N=a.lessons.length
 base=[a.series,a.title].filter(Boolean).join(' · ')
 $('foot').hidden=N===1
 const parentID=familyRoot(workID),parent=catalog.get(parentID),display=parent&&parentID!==workID?parent.title+' · 绿门':base
 document.title=display+' / 像素花园';$('currentWork').textContent=display
 $('size').replaceChildren(...a.boards.map((b,j)=>new Option(b.w+' × '+b.h+'　'+(b.name||''),j)))
 if(isPicture(a))addPictureSizes(a)
 ref.src=a.reference
 css=P.map(q=>'#'+q[2])
 paletteRGB=colorBytes(P)
 boardMeta=measureArt(a)
 ink=labelInk(1);hintInk=labelInk(.77);pixelInk=labelInk(.52)

 beads=css.map(bead)
 let entry=book.works[workID]||{current:'',boards:{}}
 snapshots={...entry.boards}
 let index=ART.boards.findIndex(b=>sizeID(b)===(size||entry.current))
 if(!zoomChosen){
  const current=a.boards[index<0?a.defaultSize:index]
  locateZoom=workID===mintID||N===1&&a.boards.some(b=>Array.isArray(b.route))||
   workID==='miku-seaside@1'&&wholeByDefault(snapshots[sizeID(current)])?1:2
  zoomLabel()
 }
 load(index<0?a.defaultSize:index);bounds()
}
const shadowRGB=BeadCore.shadowRGB
function drawBead(g,c,x,y,size,colors=css,tones=paletteRGB){
 BeadCore.drawBead(g,c,x,y,size,colors,tones)
}
function bead(color,c){
 const a=make(72,72),g=a.getContext('2d')
 if(pixel){g.fillStyle=color;g.fillRect(0,0,72,72)}
 else drawBead(g,c,0,0,72)
 return a
}
// Draw holes and highlights at the destination resolution. A partial
// layer or a close-up usually needs just a few colours from the palette.
function beadStamps(size){
 const images=[]
 return {beads,size,get(c){
  if(!images[c]){
   const a=make(size,size)
   drawBead(a.getContext('2d'),c,0,0,size)
   images[c]=a
  }
  return images[c]
 }}
}

let w,h,d,o,m,counts,nums,steps,filled,st,sel,mode=1,tool=0,solo=false,guide=true,historyBack=[],forward=[],key,snapshots={},X,Y,z,cx,cy,scale,L,T,fit,raf=0,hover=-1,focus=null,op=null,space=false,timer
let actionNotice=null,previousBrush=0
function clearNote(){
 clearTimeout(timer)
 actionNotice=null
 $('notify').textContent=$('notify').title=''
}
function clearBoardNote(){
 if(actionNotice)clearNote()
}
function note(text){
 const el=$('notify')
 actionNotice=null
 el.classList.toggle('past',false)
 el.textContent=el.title=text
 clearTimeout(timer)
 timer=setTimeout(clearNote,2400)
}
// A narrow status bar has room for one message. Keep the result under a
// stationary pointer, then give the next bead priority over that result.
// Save warnings and other notices do not follow the pointer.
function boardNote(text){
 note(text)
 actionNotice={cell:hover,past:false}
}
// marks tracks matches for the guide. A misplaced bead occupies a real
// position, but remains a target until its colour matches the chart.
let layers,marks,total,finalGrid,colorCount,mistakes,wrong,coveredColors
// A partition is a view of one flat board. Saves and backups keep one bit
// per original position, even when a colour occurs in several different parts.
let partPlan=null,partOwner=null,partOrder=null
function openParts(b,saved,bits){
 partPlan=b.parts||null
 partOwner=partOrder=null
 if(!BeadCore.shouldUseParts(partPlan,saved?.workspace?.byPart))return 1
 partOwner=decode(partPlan.cells)
 lessons=[[],...partPlan.lessons]
 N=partPlan.lessons.length
 const plan=BeadCore.partition(finalGrid,P.map(p=>p[0]),b.route,partPlan,partOwner)
 layers=plan.layers
 partOrder=plan.orders
 return BeadCore.openPart(layers,saved?.workspace?.part,bits,new Set(saved?.offColor?.map(([i])=>i)))
}
function changeParts(history=null){
 if(!partPlan||op||touches.size||navigating!==null)return
 const prior=snapshot(),viewMode=mode,full=expanded
 if(!history){
  historyBack.push({parts:true,part:partOwner?st:null})
  if(historyBack.length>300)historyBack.shift()
  forward=[]
 }
 prior.workspace.byPart=!partOwner
 prior.workspace.solo=false
 delete prior.workspace.part
 if(history){
  if(partOwner)history.part=st
  else prior.workspace.part=history.part
 }
 if(viewMode>=2||drawingView)prior.workspace.painting=true
 load(ART.boards.findIndex(b=>sizeID(b)===key),prior,true)
 setMode(viewMode)
 if(full)setExpanded(true)
 if(mode===3&&guide&&(tool===0||tool===2)&&!focus&&!outsideTarget)suggestTarget()
 invalidatePaintedView()
 ui();save()
 boardNote(partOwner?'分层引导 · 全图仍可拼':'整幅拼制 · 进度共用')
}
// Only disjoint parts can share a flat editing surface. Overlapping paint
// layers still have independent beads at the same position.
function editLayer(i){return partOwner?.[i]||st}
function freeParts(){return !!partOwner&&!solo}
function editableCell(i){return o[i]===st||freeParts()&&!!partOwner[i]}
function editColor(i){return partOwner?finalGrid[i]:d[i]}
function editPlaced(i){return placedColor(i,editLayer(i))}
function placedColor(i,s=st){
 return marks[s][i]?layers[s][i]:mistakes[s].get(i)??255
}
function occupied(s){return filled[s]+mistakes[s].size}
function creditRound(){
 if(!rounds?.credited&&boardComplete())rounds={...rounds,count:(rounds?.count||0)+1,credited:true}
}
function boardComplete(){return filled.every((n,i)=>n===steps[i])}
function placedCount(through=N){
 let count=0
 for(let s=1;s<=through;s++)count+=occupied(s)
 return count
}
function pack(){
 if(wholeSea){
  const bits=coveredMarks.slice()
  seasideOwner.forEach((s,i)=>{if(marks[1][i]||mistakes[1].has(i))bits[i]|=1<<(s-1)})
  return encode(bits)
 }
 if(partOwner){
  const bits=new Uint8Array(w*h)
  partOwner.forEach((s,i)=>bits[i]=marks[s][i]||Number(mistakes[s].has(i)))
  return encode(bits)
 }
 const n=w*h,bits=coveredMarks?coveredMarks.slice():new Uint8Array(n*Math.ceil(N/8))
 for(let k=1;k<=N;k++){
  const offset=((k-1)>>3)*n,bit=1<<((k-1)%8)
  marks[k].forEach((v,i)=>{if(v)bits[i+offset]|=bit})
  for(const i of mistakes[k].keys())bits[i+offset]|=bit
 }
 return encode(bits)
}
// Keep the old occupied-cell bitset. Only exceptions need a palette index.
// Sort by layer and cell so undo and cross-tab comparisons are deterministic.
// A completed round stays credited through undo, edits and reloads.
// Only an explicit new round can earn another completion.
let rounds=null
function snapshot(){
 const saved={project:workID,size:key,stage:partOwner?1:st,placed:pack(),workspace:workspace()}
 if(rounds)saved.rounds=rounds
 const colors=coveredColors.slice()
 for(let s=1;s<=N;s++)for(const [i,c] of mistakes[s])colors.push([partOwner?i:((wholeSea?seasideOwner[i]:s)-1)*w*h+i,c])
 if(colors.length)saved.offColor=colors.sort((a,b)=>a[0]-b[0])
 return saved
}
function occupiedAt(bits,pos,n){
 const layer=Math.floor(pos/n)
 return !!(bits[(layer>>3)*n+pos%n]&(1<<(layer%8)))
}
function valid(a,art=ART){
 if(!a||a.project!==identity(art)||!Number.isInteger(a.stage)||a.stage<1||a.stage>art.lessons.length||typeof a.placed!=='string')return false
 let b=art.boards.find(b=>sizeID(b)===a.size)
 if(!b)return false
 try{
 if(a.rounds!==undefined){
  const {count,credited,previous}=a.rounds
  if(!Number.isSafeInteger(count)||count<1||typeof credited!=='boolean')return false
  if(previous!==undefined&&(previous?.rounds!==undefined||previous?.size!==a.size||
     !valid(previous,art)||sizeUsage(art,b,previous).state!=='已完成'))return false
 }
 let n=b.w*b.h,arr=decode(a.placed),nl=b.layers.length
 if(arr.length!==n*Math.ceil(nl/8)||nl%8&&arr.subarray(arr.length-n).some(v=>v>=(1<<(nl%8))))return false
 if(a.offColor!==undefined){
  if(!Array.isArray(a.offColor)||a.offColor.length>n*nl)return false
  let last=-1
  for(const pair of a.offColor){
   if(!Array.isArray(pair)||pair.length!==2)return false
   const [pos,c]=pair
   if(!Number.isInteger(pos)||pos<=last||pos>=n*nl||!occupiedAt(arr,pos,n)||
      !Number.isInteger(c)||c<0||c>=art.palette.length)return false
   last=pos
  }
 }
 return b.layers.every((enc,j)=>decode(enc).every((v,i)=>v<255||!(arr[i+(j>>3)*n]&(1<<(j%8)))))
 }catch{return false}
}
function convert(a){
 if(valid(a))return a
 let m=ART.legacy,b=ART.boards.find(b=>b.w===a?.size)
 if(!m||!b||N>8||![m.single,m.layered].includes(a.project))throw Error('存档与作品不匹配')
 let bits=decode(a.placed)
 if(a.project===m.single){
 if(bits.length!==b.w*b.h||bits.some(v=>v>1))throw Error()
 let own=decode(b.owner),out=new Uint8Array(bits.length)
 b.layers.forEach((enc,j)=>{let done=own.every((v,i)=>v!==j+1||bits[i]);decode(enc).forEach((v,i)=>{if(v!==255&&(done||bits[i]&&own[i]===j+1))out[i]|=1<<j})})
 bits=out
 }
 let v={project:workID,size:sizeID(b),placed:encode(bits),stage:a.stage}
 if(!valid(v))throw Error()
 return v
}
function selectLayer(s){st=s;d=layers[s];m=marks[s];wrong=mistakes[s];o=d.map(c=>c===255?0:s);clearTarget()}
function topAt(i,k,placed){
 for(let j=k;j>0;j--){
  const c=placed?placedColor(i,j):layers[j][i]
  if(c!==255)return c
 }
 return 255
}
function load(index,custom,keepHistory=false){
 resetPhysical()
 cancelFinish()
 previousBrush=0
 setExpanded(false)
 clearNote()
 spotlight=false
 clearTimeout(viewTimer);viewTimer=0
 let b=ART.boards[index];$('size').value=index;w=b.w;h=b.h;key=sizeID(b)
 lessons=[[],...ART.lessons];N=ART.lessons.length
 layers=[null,...b.layers.map(decode)]
 finalGrid=new Uint8Array(w*h)
 for(let i=0;i<finalGrid.length;i++)finalGrid[i]=topAt(i,N,false)
 const usedColors=new Set(finalGrid);usedColors.delete(255);colorCount=usedColors.size
 const a=custom||snapshots[key],bits=a&&decode(a.placed)
 const part=openParts(b,a,bits)
 marks=layers.map(q=>q&&new Uint8Array(q.length))
 mistakes=layers.map(()=>new Map());coveredColors=[]
 coveredMarks=null;seasideOwner=null
 wholeSea=seasideBoard()&&wholeByDefault(a)
 if(wholeSea||seasideBoard()&&a?.workspace?.visibleOnly===true)coveredMarks=projectSeaside(bits)
 if(bits){
 if(partOwner)partOwner.forEach((s,i)=>marks[s][i]=bits[i])
 else for(let s=1;s<=N;s++)marks[s].forEach((_,i)=>marks[s][i]=layers[s][i]===255?0:bits[i+((s-1)>>3)*w*h]>>((s-1)%8)&1)
 for(const [pos,c] of a.offColor||[]){
  const i=pos%(w*h),s=partOwner?partOwner[i]:1+Math.floor(pos/(w*h))
  if(layers[s][i]===255)coveredColors.push([pos,c])
  else if(layers[s][i]!==c){marks[s][i]=0;mistakes[s].set(i,c)}
 }
 }
 if(wholeSea)mergeVisibleSea()
 sizeMap()
 bounds(false)
 $('colors').scrollTop=0
 selectLayer(wholeSea?1:partOwner?part:a?a.stage:1)
 if(!keepHistory){historyBack=[];forward=[]}
 hover=-1;sel=-1;mode=marks.some(q=>q&&q.some(Boolean))||mistakes.some(map=>map.size)||(custom&&a?.workspace?.painting===true)?3:1;tool=0;solo=false;guide=true
 nums=Array.from({length:N+1},()=>P.map(()=>0));steps=nums.map(()=>0)
 for(let s=1;s<=N;s++)layers[s].forEach(c=>{if(c!==255){nums[s][c]++;steps[s]++}})
 seasidePlan=seasideBoard()?nums.map((_,s)=>s&&seasideGroups(s)):null
 recipe=boardRecipe(b)
 stepNumbers=BeadCore.numbers(b.numberByRoute===true,recipe)
 $('paletteHeading').textContent=stepNumbers?'按步骤拼':N===1?'整幅色卡':'本层色卡'
 $('all').textContent=stepNumbers?'整幅步骤图':'整幅色号图'
 $('colors').setAttribute('aria-label',stepNumbers?'按步骤排列的色卡':$('paletteHeading').textContent)
 $('fillLayer').textContent=N===1?'填满整幅':'填满本层'
 $('fillLayer').title=N===1?'一次补齐整幅，可以撤销':'一次补齐当前图层，可以撤销'
 $('fillColor').title=N===1?'一次补齐选中的所有同色格':'一次补齐本层选中的所有同色格'
 boardLesson=!partOwner&&typeof b.lesson==='string'?b.lesson:''
 total=steps.reduce((a,b)=>a+b)
 const trim=$('visibleOnly')
 $('wholeSea').hidden=!wholeSea&&!seasidePlan
 $('wholeSea').textContent=wholeSea?'逐层叠画':'整幅拼'
 trim.hidden=!seasidePlan&&!partPlan
 trim.textContent=partPlan?(partOwner?'整幅拼':'分层引导'):'精简图层'
 $('solo').hidden=N===1
 // Partitions name the action, like the native page. The overlay option
 // keeps a fixed label and a pressed state for the current selection.
 trim.classList.toggle('on',!!coveredMarks)
 if(partPlan)trim.removeAttribute('aria-pressed')
 else trim.setAttribute('aria-pressed',!!coveredMarks)
 const meta=boardMeta[index],vis=meta.visible
 trim.title=partPlan?(partOwner?'返回整幅拼制，保留进度':'按部位推荐，也可以拼其他地方'):
  coveredMarks?'恢复叠画：'+fmt(meta.total)+' 颗 · '+meta.colors+' 色，保留已拼进度':
  '只拼成品露出的格子：'+fmt(vis.total)+' 颗 · '+vis.colors+' 色，少拼 '+fmt(meta.total-vis.total)+' 颗。可随时切回。'
 $('foot').hidden=N===1
 $('foot').textContent=partOwner?'按层推荐，全图可拼。点「只看本层」可专注当前区域。':
  coveredMarks?'每格只拼一次。空白处会由后面的图层补齐。':'逐层叠画，选中前层会隐藏后续层。'
 document.body.classList.toggle('concise',!!(coveredMarks||partOwner))
 $('layers').replaceChildren()
 for(let s=1;s<=N;s++){
 let btn=document.createElement('button');btn.className='layer';btn.innerHTML='<i>'+pad(s)+'</i><canvas></canvas><div><b></b><small></small></div><em></em>'
 btn.querySelector('b').textContent=lessons[s][0]
 const icon=btn.querySelector('canvas')
 icon.style.objectFit='contain';icon.width=w;icon.height=h
 paintGrid(icon,[layers[s]])
 btn.onclick=()=>stage(s);$('layers').append(btn)
 }
 recalc();pick();guide=filled[st]!==steps[st]
 rounds=a?.rounds??null
 creditRound()
 restoreWorkspace(a?.workspace)
 if(!keepHistory)save()
 ui();revealInList($('layers'),$('layers').children[st-1])
}
function recalc(){counts=nums.map(q=>q.slice());filled=steps.map(()=>0);for(let s=1;s<=N;s++)marks[s].forEach((v,i)=>{if(v){counts[s][layers[s][i]]--;filled[s]++}})}
function order(){
 if(partOwner)return partOrder[st]
 if(seasidePlan)return seasidePlan[st].flatMap(group=>group.colors)
 return BeadCore.colorOrder(recipe,nums[st],P.findIndex(q=>q[0]===lessons[st][2]))
}
function pick(){sel=BeadCore.pick(order(),counts[st])}
function revealInList(list,el){
 if(!el)return
 const box=list.getBoundingClientRect(),item=el.getBoundingClientRect()
 if(item.left<box.left)list.scrollLeft+=item.left-box.left-6
 else if(item.right>box.right)list.scrollLeft+=item.right-box.right+6
 if(item.top<box.top)list.scrollTop+=item.top-box.top-6
 else if(item.bottom>box.bottom)list.scrollTop+=item.bottom-box.bottom+6
}
// Continue forwards through unfinished layers. If the last one is done,
// wrap back to anything skipped earlier.
function nextOpenLayer(){
 return BeadCore.nextLayer(st,N,s=>filled[s]<steps[s])
}
function stage(s,start=false){
 if(op||s<1||s>N)return
 if(st===s&&mode>=2)return
 clearNote()
 setMode(start||mode===3?3:2)
 selectLayer(s);pick()
 if(tool===3||tool===4)tool=0
 guide=steps[st]!==filled[st]
 hover=-1
 // Only the explicit continue action moves to a new starting point.
 // Browsing layers still keeps the camera and the full lesson text.
 if(start)startTarget(!filled[st])
 save();ui()
 revealInList($('layers'),$('layers').children[s-1])
}
function switchTo(i){
 if(op)return
 if(i===0&&online)loadOriginal(ART)
 if(i!==mode){
  commitView()
  clearNote()
  setMode(i)
  ui()
 }else draw()
}
function active(id,n){
 ;[...$(id).children].forEach((el,i)=>{
  el.classList.toggle('on',i===n)
  el.setAttribute('aria-pressed',i===n)
 })
}
let paletteLayer=null,paletteStyle=null,lastSelection=-1,lastRemaining=-1,lastTotal=-1,lastUpcoming=-1
function updatePalette(){
 if(currentPhysical())return updatePhysicalPalette()
 const wrap=$('colors')
 const plan=recipePosition(),nextColor=plan?.ahead?recipe[plan.next].color:-1
 const left=counts[st].filter(n=>n>0).length,totalColors=nums[st].filter(n=>n>0).length,filtering=pendingOnly&&left>0
 $('paletteHeading').textContent=stepNumbers?'按步骤拼':N===1?'整幅色卡':'本层色卡'
 $('colors').setAttribute('aria-label',stepNumbers?'按步骤排列的色卡':$('paletteHeading').textContent)
 wrap.classList.toggle('pending',filtering)
 $('pendingOnly').disabled=!left
 $('pendingOnly').classList.toggle('on',filtering)
 $('pendingOnly').setAttribute('aria-pressed',filtering)
 $('pendingOnly').title=filtering?'显示全部颜色':'只显示还没拼完的颜色'
 $('pendingOnly').setAttribute('aria-label','仅待拼，本层共 '+totalColors+' 色，还剩 '+left+' 色未拼完')
 if(lastRemaining!==left||lastTotal!==totalColors)$('pendingColors').textContent=left+'/'+totalColors+'色'
 // Keep focus and scroll across strokes and style changes. A new layer
 // needs new controls, a style change only needs new swatch pictures.
 if(paletteLayer!==d){
  paletteLayer=d;paletteStyle=null;lastSelection=-1;lastUpcoming=-1
  wrap.replaceChildren()
  wrap.scrollTop=wrap.scrollLeft=0
  for(const c of order()){
   const b=document.createElement('button'),a=make(72,72)
   b.className='sw'
   b.dataset.color=c
   b.title='#'+P[c][2].toUpperCase()+' · 本层共 '+fmt(nums[st][c])+' 颗'
   if(stepNumbers)b.title='色号 '+P[c][0]+' · '+b.title
   if(seasidePlan)b.title=seasidePlan[st].find(group=>group.colors.includes(c)).name+' · '+b.title
   if(recipe)b.title=recipe.find(step=>step.color===c).name+' · '+b.title
   const code=document.createElement('b'),name=document.createElement('span')
   code.textContent=chartCode(c);name.textContent=P[c][1];name.className='colorName'
   b.append(a,code,name,document.createElement('small'))
   b.onclick=()=>chooseColor(c)
   wrap.append(b)
  }
 }
 for(const b of wrap.children){
  const c=+b.dataset.color,remaining=counts[st][c]
  const upcoming=c===nextColor&&remaining>0
  b.classList.toggle('upcoming',upcoming)
  if(paletteStyle!==pixel){
   const g=b.firstChild.getContext('2d')
   g.clearRect(0,0,72,72);g.drawImage(beads[c],0,0)
  }
  if(lastSelection!==sel&&(lastSelection<0||c===sel||c===lastSelection)){
   b.classList.toggle('on',c===sel)
   b.setAttribute('aria-pressed',c===sel)
  }
  if(+b.dataset.remaining===remaining&&+b.dataset.upcoming===+upcoming)continue
  b.dataset.remaining=remaining
  b.dataset.upcoming=upcoming?'1':''
  b.disabled=!remaining
  const amount=remaining?fmt(remaining)+' 颗':'已完成'
  const label=stepNumbers?'步骤 '+chartCode(c)+'，色号 '+P[c][0]+'，':chartCode(c)+' '
  b.setAttribute('aria-label',label+P[c][1]+' '+amount+(upcoming?'，推荐下一步':''))
  b.lastChild.textContent=(remaining?'':'✓ ')+(upcoming?'推荐 · ':'')+amount
 }
 paletteStyle=pixel
 if(lastSelection!==sel||lastUpcoming!==nextColor||filtering&&lastRemaining!==left){
  revealInList(wrap,paletteRevealTarget())
  lastSelection=sel;lastUpcoming=nextColor
 }
 lastRemaining=left
 lastTotal=totalColors
}
// Keep a run of swatch changes centred on the hand. A suggested colour
// can be far away. Its proposed stop is not a new starting point until
// the user goes there. A new frame, pan or layer invalidates this anchor.
let paletteOrigin=null
function palettePoint(){
 const target=focus||outsideTarget
 if(mode!==3||!guide)return
 if(paletteOrigin&&paletteOrigin.target===target){
  const i=paletteOrigin.index
  if(i==null||visiblePart([i,i]))return i
 }
 if(focus)return runMiddle(focus)
}
function rememberColorPoint(index){
 paletteOrigin={target:focus||outsideTarget,index}
}
function chooseColor(c,anchor){
 if(currentPhysical())return focusPhysical(c)
 if(op||touches.size||!counts[st][c])return
 // Only a fresh start from the demo or original needs the opening zoom.
 // A chart already has a camera. Comparing a reference parks one, too.
 if(mode<2&&!drawingView){
  sel=c;tool=0;clearTarget();locate();return
 }
 if(guide&&c===sel&&anchor==null&&(focus||outsideTarget)){
  chooseTool(0);return
 }
 clearBoardNote()
 setMode(3)
 if(anchor==null)syncPendingTarget()
 const point=anchor??palettePoint()
 sel=c;tool=0;guide=true
 // When the whole badge is visible, an untouched halo colour should
 // start on the arc its lesson names. Picking a cell still follows it.
 const arcStart=anchor==null&&z===1&&w===48&&smallWhaleGuide()&&haloBand(P[c][0])&&counts[st][c]===nums[st][c]
 suggestTarget(point,null,arcStart)
 rememberColorPoint(point)
 ui();rememberView()
 if(!focus&&z>1)boardNote(chartCode(c)+' 在画面外，点「定位下一处」')
}
function ui(){
 updatePhysicalControls()
 const done=filled.reduce((a,b)=>a+b,0),remaining=steps[st]-filled[st]
 const plan=recipePosition(),ahead=!!plan?.ahead
 document.body.classList.toggle('painting',mode===3)
 $('percent').textContent=progressText(done,total)
 $('prog').value=done/total
 const placed=placedCount()
 $('total').textContent=placed===done?fmt(done)+' / '+fmt(total)+' 颗':'拼对 '+fmt(done)+' / '+fmt(total)
 $('review').hidden=placed===0
 $('saved').hidden=placed>0
 active('layers',st-1);active('modes',mode);active('brushes',tool)
 if(!remaining||tool!==0)spotlight=false
 $('spot').hidden=mode!==3||!remaining
 $('spot').disabled=!remaining
 $('spot').textContent=showingMatches()?'退出查找':'找本色'
 for(const [id,on] of [['solo',solo],['hide',!guide],['spot',showingMatches()]]){
  $(id).classList.toggle('on',on)
  $(id).setAttribute('aria-pressed',on)
 }
 $('hide').textContent=guide?'隐藏提示':'显示提示'
 const sea=seaStep()
 for(let s=1;s<=N;s++){
  let e=$('layers').children[s-1]
  if(seasidePlan){
   const text=e.querySelector('div')
   if(sea&&s===st)text.dataset.subject=sea.label+' '+sea.name
   else delete text.dataset.subject
  }else if(recipe){
   const text=e.querySelector('div')
   if(ahead&&s===st)text.dataset.subject='推荐还差第 '+(plan.next+1)+' 步 '+chartCode(recipe[plan.next].color)+' '+P[recipe[plan.next].color][1]
   else delete text.dataset.subject
  }
  e.querySelector('small').textContent=fmt(filled[s])+' / '+fmt(steps[s])
  e.lastChild.textContent=mistakes[s].size?'!':filled[s]===steps[s]?'✓':''
  e.classList.toggle('mistaken',!!mistakes[s].size)
  e.style.setProperty('--progress',100*filled[s]/steps[s]+'%')
 }
 $('undo').disabled=!historyBack.length;$('redo').disabled=!forward.length
 $('prev').disabled=st===1;$('next').disabled=st===N
 const step=plan?plan.index:-1
 const subject=step>=0?(step+1)+'/'+recipe.length+' · '+recipe[step].name:''
 $('number').textContent=step>=0?(ahead?'手选第 '+(step+1)+' / '+recipe.length+' 步 · 推荐还差第 '+(plan.next+1)+' 步':'推荐拼法 · 第 '+(step+1)+' / '+recipe.length+' 步'):'第 '+pad(st)+' / '+pad(N)+' 层'
 $('title').textContent=step>=0?recipe[step].name:lessons[st][0]
 const color=chartCode(sel)+' '+P[sel][1]
 $('expand').hidden=mode!==3
 $('focusLayer').textContent=subject?(ahead?'手选 ':'推荐 ')+subject:pad(st)+' · '+lessons[st][0]
 if(sea){
  $('number').textContent='第 '+st+' 层 · 推荐 '+sea.label
  $('title').textContent=sea.name
  $('focusLayer').textContent=pad(st)+' · '+sea.name+' '+sea.label
 }
 if(recipe){
  const layer=$('layers').children[0]
  layer.querySelector('b').textContent=subject?(ahead?'手选 ':'推荐 ')+subject:lessons[st][0]
  layer.querySelector('i').hidden=step>=0
 }
 $('focusLayer').title='第 '+st+' 层 · '+fmt(filled[st])+' / '+fmt(steps[st])+' 颗'+
  (ahead?' · 推荐还差第 '+(plan.next+1)+' 步 '+chartCode(recipe[plan.next].color)+' '+P[recipe[plan.next].color][1]:'')
 $('focusColor').textContent=remaining?color+' · 余 '+fmt(counts[st][sel]):'本层完成 ✓'
 $('focusColor').style.setProperty('--swatch',css[sel])
 updateLesson(remaining,color)
 $('kit').hidden=mode!==3
 cvs.tabIndex=canAim()?0:-1
 $('bucket').hidden=mode===3||!remaining
 $('roundInfo').hidden=!rounds
 $('roundText').textContent=rounds?'已完成 '+fmt(rounds.count)+' 次'+(!rounds.credited?' · 第 '+fmt(rounds.count+1)+' 轮':''):''
 $('undoRound').hidden=!rounds?.previous||rounds.credited||placed>0
 $('reviewHere').hidden=!!remaining
 if(!remaining){
  const end=done===total
  $('reviewHere').textContent=end?'再拼一次':'回看这一步'
  $('reviewHere').title=end?'保留本轮成品，从第一笔重新开始':'查看拼到「'+lessons[st][0]+'」的画面'
 }
 $('hint').textContent=!remaining&&tool<=2?'本层完成 ✓':[color+' · 余 '+fmt(counts[st][sel]),'拖动自动匹配颜色','按住预览 · 移出取消',N===1||freeParts()?'拖动擦除':'仅擦除本层','拖动画布'][tool]
 $('fillColor').hidden=$('fillLayer').hidden=!remaining
 $('fillColor').textContent='填满本色 '+chartCode(sel)
 $('counts').textContent=remaining?'还差 '+fmt(remaining)+' 颗':'本层完成 ✓'
 const find=$('findMistake')
 const errors=freeParts()?mistakes.reduce((n,map)=>n+map.size,0):wrong.size
 find.hidden=!errors||mode<2
 $('counts').hidden=!find.hidden
 find.textContent='错色 '+fmt(errors)
 find.title='定位下一颗错色豆并选中图纸颜色'
 find.setAttribute('aria-label',(freeParts()?'全图':'本层')+'错色 '+fmt(errors)+' 颗，'+find.title)
 updatePalette()
 updateSizeLabels({placed,correct:done})
 status();draw()
}
function updateLesson(remaining=steps[st]-filled[st],color=chartCode(sel)+' '+P[sel][1]){
 if(currentPhysical()){
  $('number').textContent='线下拼制 · '+physicalScheme.brand
  $('title').textContent=physicalTitle()
  $('lesson').textContent=physicalScheme.generated?'参考色值非实物校准。点色号分色，空白不用放豆。'+(physicalStats.groups.some(g=>g.indices.length>1)?' 有原色合并，可调整配色。':''):'点色号突出本色，再点一次或点「全部颜色」恢复。空白不用放豆。'
  $('lesson').title=$('lesson').textContent
  return
 }
 let lesson=boardLesson||lessons[st][1]
 if(coveredMarks&&!wholeSea&&st===1)lesson='先铺晚霞，再拼海面。站台和人物的位置留白，后面的图层会补齐。'
 if(mode===3&&focus&&tool<=2&&guide){
  let [f,j]=focus,x=f%w+1,y=Math.floor(f/w)+1
  if(tool===2){
   const area=regionAt(f)
   if(area)lesson='点绿框可填入相连的 '+fmt(area.ids.length)+' 颗 '+color+'。按 N 找下一块。'
  }
  else if(tool===0&&usesTouch()&&scaleAt()<10){
   lesson=runPosition(focus,true)+'。点「拼 '+runCount(focus)+' 颗」拼好绿框。轻点画面放大后可用手指拖动。'
  }
  else if(seaStep()||partOwner&&tool===0){
   const n=runCount(focus),drag=verticalRun(focus)?'竖拖':'横拖'
   lesson=runPosition(focus,true)+' · '+color+'。'+(n===1?'点框内这一颗。':drag+'或按 D 拼 '+n+' 颗。')
   if(partOwner&&!filled[st]&&sel===partOrder[st][0])lesson=lessons[st][1]+' '+lesson
  }
  else if(recipe&&tool===0){
   const n=runCount(focus),drag=verticalRun(focus)?'竖着拖':'横着拖'
   const how=n===1?'点亮这一颗':drag+'，或按 D 拼好 '+n+' 颗'
   const plan=recipePosition(),next=plan?.ahead?recipe[plan.next]:null
    lesson=next?runPosition(focus,true)+'。'+how+'。点色卡 '+chartCode(next.color)+' '+P[next.color][1]+'可回到推荐第 '+(plan.next+1)+' 步。':
    !filled[st]&&recipe[0].color===sel&&inRun(focus,recipe[0].starts[0])?runPosition(focus,true)+'。点「拼 '+n+' 颗」或按 D 拼好绿框。拼完一色会自动换色。':
    runPosition(focus,true)+'。'+how+'。'
  }
  else lesson='第 '+y+' 行，第 '+x+(j===f?' 列。点绿框放一颗':' 至 '+(j%w+1)+' 列。沿绿框拖动，放 '+(j-f+1)+' 颗')+' '+color+'。'
 }
 if(showingMatches())lesson='亮框标出剩余的 '+fmt(counts[st][sel])+' 颗 '+color+'。'+(focus?'黄框是当前位置，按 N 找下一处。':'切换色卡可继续查找。')
 if(mode===3&&guide&&outsideTarget)lesson='第 '+(Math.floor(outsideTarget[0]/w)+1)+' 行的 '+chartCode(sel)+' 在画面外。点「'+(tool===2?'定位下一块':'定位下一处')+'」或按 N 继续。'
 if(remaining&&coveredMarks&&!wholeSea&&st===1&&!lesson.includes('留白'))lesson+=' 站台和人物留白，后层补齐。'
 if(!remaining){
  const next=nextOpenLayer()
  lesson=next?'本层 '+fmt(steps[st])+' 颗已拼好。可先回看作品，或按 N '+(filled[next]?'继续':'开始')+'第 '+next+' 层「'+lessons[next][0]+'」。':
   '全部 '+fmt(total)+' 颗已拼好。按 N 回看作品，导出自己拼好的画面。'
 }
 $('lesson').textContent=lesson
 $('lesson').title=lesson
 updateStart(remaining,color)
}
function chartState(i){
 if(currentPhysical())return finalGrid[i]===255?'透明留白 · 不用拼':physicalScheme.colors[finalGrid[i]][0]+' · '+fmt(physicalCount(finalGrid[i]))+' 颗'
 if(finalGrid[i]===255)return '透明留白 · 不用拼'
 if(freeParts()&&partOwner[i]!==st)return '第 '+partOwner[i]+' 层 · '+chartCode(finalGrid[i])
 const owner=reservedOwner(i)
 if(owner)return '留给第 '+owner+' 层'
 if(o[i]!==st)return solo?'本层空格':'下层参考'
 if(wrong.has(i))return '错放 '+chartCode(wrong.get(i))
 return m[i]?'已拼':d[i]===sel?'本色待拼':'待拼'
}
// A tablet may switch between touch, a pen and a mouse without changing
// its primary pointer. Follow the last input used on the board.
let boardInput=''
function usesTouch(){
 return boardInput?boardInput==='touch':window.matchMedia?.('(pointer: coarse)').matches
}
function pickAction(){
 if(usesTouch())return '长按取色'
 if(boardInput==='pen')return '点选色卡'
 return mode===2||rightAction.value==='pick'?'右键取色':'按 I 取色'
}
function beadState(i){
 if(!guide||op?.pan||space||tool===4)return ''
 if(wrong.has(i))return '图纸 '+chartCode(d[i])
 if(m[i])return '已拼'
 if(tool===3)return '未拼'
 return tool===0&&d[i]!==sel?pickAction():'待拼'
}
function status(pointerOnly=false){
 if(currentPhysical()){
  const text=hover>=0?Math.floor(hover/w)+1+' 行 · '+(hover%w+1)+' 列 · '+chartState(hover):
   physicalTitle()
  $('info').textContent=$('info').title=text
  $('info').classList.toggle('tracking',false);$('info').classList.toggle('preview',false);$('info').classList.toggle('inspecting',false)
  if(!pointerOnly)updateZoomStatus()
  return
 }
 const compact=X<440
 const colorName=c=>{
  const code=chartCode(c),name=P[c][1]
  // Leave room for the action next to the code on a two-line display.
  return compact&&(name.length>4||X<350&&code.length+name.length>4)?code:code+' '+name
 }
 // A gap in the current layer is still a real position under the pointer.
 // Only fall back to the suggested span once the pointer leaves the grid.
 const isHover=hover>=0&&mode>=2&&(mode===2||m[hover]||wrong.has(hover)||guide)
 const target=mode===3&&tool<=2&&guide&&focus?focus:null
 const index=isHover?hover:target?.[0]
 const label=stepNumbers?'步骤号':'色号'
 let text=['作品参考','成品示范 · '+colorCount+' 色',solo?'仅本层 · 放大看'+label:'本层蓝图 · 下层淡显',
  steps[st]===filled[st]?'本层已完成 · '+fmt(steps[st])+' 颗':guide?(scaleAt()<10&&tool!==2?smallBoardHint():pixel?'实色为已拼 · '+label+'为提示':'方格为提示 · 圆豆已拼'):'已拼至本层 · 提示关闭'][mode]
 if(aiming()||isHover&&(mode===2||o[hover]!==st)){
  const coords=(1+Math.floor(hover/w))+' 行 · '+(1+hover%w)+' 列'
  const name=o[hover]===st?(mode===2&&!compact?colorName(d[hover]):chartCode(d[hover]))+' · ':''
  text=coords+(compact?'\n':'　')+name+(mode===2?chartState(hover):aimHint())
 }else if(index!=null){
  const row=1+Math.floor(index/w),col=1+index%w
  const coords=isHover?row+' 行 · '+col+' 列':runPosition(target,compact&&target[0]!==target[1],' · ')
  const marker=isHover?'':spotlight?'黄框 ':'绿框 '
  const state=isHover?beadState(index):''
  const c=isHover&&mode===3&&wrong.has(index)?wrong.get(index):d[index]
  text=coords+(compact?'\n':'　')+marker+colorName(c)+(state?' · '+state:'')
 }else if(mode===2){
  const key='绿边 '+chartCode(sel)+(filled[st]?scale<9?' · 已拼淡显':' · 圆格已拼':'')
  text=filled[st]===steps[st]?'本层已拼完 · 全部'+label:key+(compact?'\n':' · ')+pickAction()+'开拼'
 }
 const area=activeRegion()
 if(area&&compact){
  text=chartCode(area.color)+' · '+fmt(area.ids.length)+' 颗\n'+(op?'松开填入':'填充预览')+(regionClipped(area)?' · 含画外':'')
 }else if(area)text=colorName(area.color)+' · '+(op?'松开填入 ':'将填 ')+regionCount(area)
 else if(op?.region)text='已移出范围 · 松开取消'
 if(op?.picking){
  const c=d[hover]
  const owner=hover>=0?reservedOwner(hover):0
  text=hover<0?'已移出画布 · 松开取消':c===255?(owner?'留给第 '+owner+' 层 · 滑动选色':'本层空格 · 滑动选色'):
   colorName(c)+' · '+(counts[st][c]?'松开取色':'本色已完成')
 }
 if(op?.brush===3&&!op.pan&&!op.enlarge)text='擦除 '+fmt(op.ids.length)+' 颗'+(usesTouch()?'':' · Esc 取消')
 const preview=previewStop()
 if(preview){
  const away=!visiblePart(preview)
  const coords=runPosition(preview,true),label=previewLabel(),why=previewReason(preview)
  if(heldStop)text=coords+'\n'+(away?'画外 · ':'松开前往 ')+'滑出取消'
  else if(compact)text=away?coords+'\n'+label+' · 画外':label+(why?' '+why:'')+'\n'+coords
  else text=label+' · '+runPosition(preview,false)+(why?' · '+why:'')+(away?' · 画外':'')
 }
 $('info').classList.toggle('preview',!!preview)
 $('info').classList.toggle('tracking',!$('bringFrame').hidden&&isHover&&!usesTouch())
 $('info').classList.toggle('inspecting',!!(aiming()||preview||op?.picking||op?.region||area&&hover>=0))
 if(actionNotice&&!actionNotice.past&&hover!==actionNotice.cell&&isHover){
  $('notify').classList.toggle('past',true)
  actionNotice.past=true
 }
 if($('info').textContent!==text)$('info').textContent=$('info').title=text
 if(pointerOnly)return
 updateZoomStatus()
}
function updateZoomStatus(){
 $('viewZoom').textContent=z>1?Math.round(z*100)+'%':''
 $('fitLabel').textContent=z===1&&detailView?'返回细节':'全图'
 $('fit').disabled=z===1&&!detailView
 $('minus').disabled=z<=1
 $('plus').disabled=scaleAt()>=53.99
}
function smallBoardHint(){
 if(tool===4)return '拖动画布 · 双指或滚轮缩放'
 if(usesTouch())return tool<=1?'轻点放大 · 长按取色':'轻点格子放大 · 双指缩放'
 return tool===3?'拖动擦除 · 方向键微调':'拖动连拼 · 方向键微调'
}
