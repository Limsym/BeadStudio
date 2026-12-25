'use strict'
const $=id=>document.getElementById(id)
const ranges={all:[0,0,48],native:[0,0,48],face:[15,7,24],mouth:[22,22,16],pin:[17,39,16],jaw:[19,19,24]}
const values={area:'all',medium:'flat'}
const refining=!!$('family')
if(refining)values.family='B'
const bytes=encoded=>Uint8Array.from(atob(encoded),char=>char.charCodeAt(0))
const label=item=>item.caption||(item.id==='O'?'原版':item.id)
const fileName=p=>p.id+'.bead.json'
function element(tag,text,cls){
 const el=document.createElement(tag)
 if(text)el.textContent=text
 if(cls)el.className=cls
 return el
}
async function readJSON(file){
 const r=await fetch(file)
 if(!r.ok)throw Error(file)
 return r.json()
}
async function loadPiece(item){
 const art=await readJSON(fileName(item))
 const b=art.boards[0],grid=bytes(b.layers[0]),half=bytes(item.half)
 if(b.w!==48||b.h!==60||grid.length!==2880||half.length!==360)throw Error(item.id)
 const image=new Image()
 image.src=item.id+'.png'
 await image.decode()
 const raw=element('canvas')
 raw.width=b.w;raw.height=b.h
 const g=raw.getContext('2d')
 grid.forEach((v,i)=>{
  g.fillStyle='#'+art.palette[v][2]
  g.fillRect(i%b.w,Math.floor(i/b.w),1,1)
 })
 const progress=element('canvas')
 progress.width=b.w;progress.height=b.h
 const ctx=progress.getContext('2d')
 ctx.drawImage(raw,0,0)
 ctx.fillStyle='#dedbd1'
 grid.forEach((v,i)=>{if(!(half[i>>3]&(1<<(i&7))))ctx.fillRect(i%b.w,Math.floor(i/b.w),1,1)})
 return {...item,art,grid,flat:raw,half:progress,beads:image}
}
function markChanges(before,after){
 const changed=before.grid.map((v,i)=>Number(v!==after.grid[i]))
 for(const p of [before,after]){
  const layer=element('canvas')
  layer.width=48;layer.height=60
  const ctx=layer.getContext('2d')
  ctx.drawImage(p.flat,0,0)
  ctx.fillStyle='rgba(250,247,239,0.78)'
  changed.forEach((v,i)=>{if(!v)ctx.fillRect(i%48,Math.floor(i/48),1,1)})
  p.delta=layer
  p.count=changed.reduce((n,v)=>n+v,0)
 }
}
function figure(p,large=false){
 const fig=element('figure'),caption=element('figcaption'),link=element('a','下载图纸')
 const view=element(large?'div':'button',null,large?'canvas':'picture')
 const canvas=element('canvas'),medium=values.medium,source=p[medium]
 const native=!large&&values.area==='native'
 const [x,y,width]=ranges[values.area],height=width*5/4,scale=source.width/48
 if(native)fig.classList.add('native')
 if(medium==='beads')fig.classList.add('bead')
 canvas.width=width*scale;canvas.height=height*scale
 canvas.getContext('2d').drawImage(source,x*scale,y*scale,canvas.width,canvas.height,0,0,canvas.width,canvas.height)
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label',label(p)+' · 北境游侠')
 view.append(canvas)
 if(!large){
  const title=refining?values.family+' 组 · 改前与改后':p.id==='O'?'原版放大':'原版与 '+p.id+' 稿'
  view.setAttribute('aria-label',refining?'放大'+label(p)+'并对照':p.id==='O'?'放大原版':'放大对比原版和 '+p.id)
  view.onclick=()=>{
   const pair=refining?visiblePieces():pieces.filter(t=>t.id==='O'||t===p)
   $('pair').replaceChildren(...pair.map(t=>figure(t,true)))
   $('zoomTitle').textContent=title
   $('zoom').showModal()
   $('zoom').scrollTop=0
  }
 }
 link.href=fileName(p)
 link.download='北境游侠-'+p.id+'.bead.json'
 link.setAttribute('aria-label','下载'+label(p)+'的试拼图纸')
 caption.append(label(p),link)
 fig.append(view,caption)
 return fig
}
let pieces=[]
function visiblePieces(){
 return refining?pieces.filter(p=>p.id.startsWith(values.family)):pieces
}
function refresh(){
 const visible=visiblePieces()
 $('panel').replaceChildren(...visible.map(p=>figure(p)))
 $('observations').replaceChildren(...visible.map(p=>p.observation))
 const tips=[]
 if(values.area==='native')tips.push('按 48 × 60 像素显示，浏览器缩放会影响实际大小。')
 if(values.medium==='half')tips.push('按推荐路线拼至第 1,440 颗，灰色表示尚未放豆的位置。')
 if(values.medium==='delta')tips.push('仅保留改动的 '+visible[0].count+' 格原色，其余格子已淡化。')
 tips.push(refining?'左为改前，右为改后。点图放大对照。':'点图放大，点 A、B 或 C 可与原版对照。')
 $('tip').textContent=tips.join('')
}
function voting(key){
 const form=document.querySelector('form'),choices=form.elements.pick
 const status=$('saved'),notes=$('feedback')
 try{
  const draft=JSON.parse(localStorage.getItem(key))
  if(draft){
   choices.value=draft.pick
   notes.value=draft.notes
   status.textContent='已恢复本机评语，未发送。'
  }
 }catch{status.textContent='本机暂时无法读取记录，请手动保存评语。'}
 form.oninput=()=>{
  try{
   localStorage.setItem(key,JSON.stringify({pick:choices.value,notes:notes.value}))
   status.textContent='已保存到此浏览器，未发送。'
  }catch{status.textContent='无法自动保存，请下载评审记录。'}
  $('message').textContent=''
 }
 const report=()=>['《北境游侠》48 × 60　/　'+key.split('/').at(-1),
  '本轮选择　'+(choices.value==='O'?'原版':choices.value),
  notes.value.trim()].filter(Boolean).join('\n\n')
 $('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(report());$('message').textContent='已复制，可以粘贴回对话。'}
  catch{download();$('message').textContent='浏览器无法复制，已改为下载记录。'}
 }
 function download(){
  const a=element('a')
  a.href=URL.createObjectURL(new Blob([report()+'\n'],{type:'text/markdown;charset=utf-8'}))
  a.download='北境游侠-评审记录.md'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),15000)
 }
 $('export').onclick=download
}
async function start(){
 const data=await readJSON(refining?'refine.json':'session.json')
 pieces=await Promise.all(data.pieces.map(loadPiece))
 if(refining){
  for(const id of ['B','A'])markChanges(pieces.find(p=>p.id===id),pieces.find(p=>p.id===id+'2'))
 }
 for(const group of Object.keys(values)){
  const buttons=$(group).querySelectorAll('button')
  for(const b of buttons){
   b.setAttribute('aria-pressed',String(values[group]===b.dataset.view))
   b.onclick=()=>{
    values[group]=b.dataset.view
    for(const q of buttons)q.setAttribute('aria-pressed',String(q===b))
    refresh()
   }
  }
 }
 for(const p of pieces){
  const article=element('article')
  article.append(element('h3',p.id==='O'?p.style:p.id+' · '+p.style),
   element('p',p.art.palette.length+' 色 · '+p.actions.toLocaleString('zh-CN')+' 笔 · '+p.singles+' 笔单颗','numbers'),element('p',p.note))
  p.observation=article
 }
 $('close').onclick=()=>$('zoom').close()
 voting('beadstudio/review/'+data.edition)
 refresh()
}
start().catch(()=>{
 $('panel').textContent='图纸未读全，请刷新网页，或使用离线评审页。'
 $('ballot').hidden=$('notes').hidden=true
})
