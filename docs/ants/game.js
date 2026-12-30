import {LANES,stalled,flatten,plan,front,start,dispatch,replay,hint} from './puzzle.js'
import {logo,thumbnail,display} from './board.js'
import {meadow} from './meadow.js'

const $=id=>document.getElementById(id),make=tag=>document.createElement(tag)
const prefix='BeadStudio:ants:1:'
const prefs={}
const board=display($('board'),progress,teamFinished,prefs,$('zoom'))
let levels=[],level,state,busy=false,audio
let sound=read('sound')!=='off'
const params=new URLSearchParams(location.search)
const requested=params.get('chart')||read('last')
const warnings=new Set()
function warn(message){
 warnings.add(message)
 $('warning').textContent=[...warnings].join(' ')
 $('warning').hidden=false
}
function read(key){
 try{return localStorage.getItem(prefix+key)}catch{return null}
}
function write(key,value){
 try{localStorage.setItem(prefix+key,value)}
 catch{warn('浏览器无法保存游戏进度，关闭页面后会丢失本局记录。')}
}
function previous(chart){
 const record=JSON.parse(read(chart.key))
 if(record&&record.keep===undefined)
  record.keep=[0,1,2,3].map(i=>record.history.filter(j=>j===i).length)
 return record?.pattern===chart.pattern?record:null
}
function saved(chart,record){
 try{
  if(record)return replay(chart,record.history)
 }catch{warn('有一份搬豆进度无法读取，已从头开始。')}
 return start(chart)
}
function save(){
 const {key,pattern,seed,keep,limit}=level,{history,moved}=state
 write(key,JSON.stringify({pattern,seed,keep,limit,history,moved}))
}
const previews=new WeakMap()
let strip, builtins=0
function addPersonal(art,b){
 if(!playableChart(b))return
 const key=chartKey(art,b)
 if(levels.some(l=>l.key===key))return
 const chart=flatten(art,b)
 const variant=art.boards.length>1?' · '+(b.name||sizeID(b)):''
 levels.push({...chart,title:art.title+variant,key,pattern:antPattern(chart.cells),count:new Set(chart.cells).size,
  colors:art.palette.map(c=>'#'+c[2]),names:art.palette.map(c=>c[1])})
}
let packed=typeof DecompressionStream==='function'
async function load(url,cache='default'){
 const response=await fetch(url,{cache,signal:window.AbortSignal?.timeout?.(15000)})
 if(!response.ok)throw Error('HTTP '+response.status)
 return response
}
async function unpack(url,cache){
 const res=await load(url,cache)
 return new Response(res.body.pipeThrough(new DecompressionStream('deflate')))
}
async function catalog(){
 if(packed)try{
  const data=await (await unpack('./catalog.bin','no-cache')).json()
  const style=make('style')
  style.textContent=data.css
  document.head.append(style)
  return data
 }catch{packed=false}
 const style=make('link')
 style.rel='stylesheet'
 style.href='./game.css?v=10'
 document.head.append(style)
 return (await load('./levels.json','no-cache')).json()
}
// Cache each grid on first use.
async function materialize(entry){
 if(entry.cells)return
 const file=antFile(entry.key),query='?v='+entry.version,n=entry.w*entry.h
 let palette,cells
 if(packed&&Math.max(entry.w,entry.h)>48){
  const res=await unpack('./packed/'+file.replace(/\.json$/,'.bin')+query)
  const bytes=new Uint8Array(await res.arrayBuffer())
  cells=bytes.subarray(0,n)
  palette=JSON.parse(new TextDecoder().decode(bytes.subarray(n)))
 }else{
  const data=await (await load('./levels/'+file+query)).json()
  if(data.key!==entry.key)throw Error('关卡不匹配')
  cells=Uint8Array.from(atob(data.cells),v=>v.charCodeAt(0))
  palette=data.palette
 }
 const colors=[],names=[]
 for(const [i,name,hex] of palette){
  if(!Number.isInteger(i)||i<0||i>=128||!/^([0-9a-f]{6})$/i.test(hex))throw Error('色卡有误')
  colors[i]='#'+hex
  names[i]=name
 }
 if(cells.length!==n||antPattern(cells)!==entry.pattern||
    !cells.every(i=>colors[i]))throw Error('关卡版本已改变')
 Object.assign(entry,{cells,colors,names})
}
async function init(){
 logo($('mascot'))
 document.querySelector('link[rel=icon]').href=$('mascot').toDataURL()
 meadow($('scene'))
 window.addEventListener('resize',()=>meadow($('scene')))
 showSound()
 const personal=userArt().catch(()=>{warn('本机作品库暂时无法读取，仍可玩内置关卡。');return []})
 try{
  const manifest=await catalog()
  levels=manifest.levels.filter(playableChart)
  strip=manifest.covers
  builtins=levels.length
 }catch{warn('无法读取关卡目录，请检查网络后刷新。')}
 document.body.classList.add('ready')
 for(const a of await personal){
  try{for(const b of a.boards)addPersonal(a,b)}
  catch{warn('一张自制图纸格式有误，已跳过。')}
 }
 if(!levels.length){
  $('notice').textContent='没有可用的图纸，请刷新重试'
  $('notice').hidden=false
  return
 }
 const selected=levels.find(l=>l.key===requested)
 if(params.has('chart')&&!selected)warn('当前浏览器找不到指定图纸，已打开第一关。')
 await choose(selected||levels[0])
}
async function choose(chart){
 if(busy)return
 busy=true
 $('controls').inert=$('settings').disabled=true
 $('notice').textContent='正在读取图纸…'
 $('notice').hidden=false
 try{
  await materialize(chart)
  let record
  try{record=previous(chart)}catch{warn('存档无法读取，已从头开始。')}
  const limit=record?.history?.length?record.limit??32:prefs.workers
  const next=plan(chart,record?record.seed??0:undefined,record?.keep,limit)
  state=saved(next,record)
  level=next
 }catch{
  $('notice').hidden=!!level
  $('notice').textContent='关卡加载失败，请重试或选关'
  result('未能打开关卡','请检查网络后重试。已经玩过的关卡可以在本页继续玩。',[
   action('选关',picker),action('重试',()=>choose(chart),'gold')])
  return
 }finally{
  busy=false
  $('controls').inert=$('settings').disabled=!level
 }
 $('notice').hidden=true
 const number=String(levels.indexOf(chart)+1).padStart(2,'0')
 $('number').textContent=antDifficulty(level)+' · '+number
 $('number').dataset.tier=antDifficulty(level)
 $('title').textContent=$('title').title=level.title
 thumbnail($('picture'),level)
 $('detail').textContent=level.w+' × '+level.h+' 格 · '+level.count+' 色'
 $('studio').href='../?ant='+encodeURIComponent(level.key)
 $('studio').title='在像素花园打开《'+level.title+'》'
 $('total').textContent=$('progress').max=level.cells.length
 history.replaceState(null,'','?chart='+encodeURIComponent(level.key))
 write('last',level.key)
 render()
 outcome()
}
function progress(n){
 $('moved').textContent=$('progress').value=n
}
function box(b,i){
 const playable=i!==undefined&&b
 const node=make(playable?'button':'div')
 if(!b){node.className='vacant';return node}
 node.className=b.count>99?'box big':'box'
 node.style.setProperty('--c',level.colors[b.color])
 node.textContent=b.count
 const label=level.names[b.color]+' · '+b.count+' 颗'
 node.title=label
 node.setAttribute('aria-label',playable?'第 '+(i+1)+' 列，'+label:label)
 if(playable){
  node.disabled=busy||board.full(i)
  node.onclick=()=>move(i)
 }
 return node
}
function controls(message){
 const waiting=state.waiting,running=board.active(),stuck=stalled(level,state)
 const left=level.lanes.reduce((n,l,i)=>n+l.length-state.heads[i],0)
 $('amount').textContent=running+'/'+Math.max(running,prefs.teams)+' 队 · 剩 '+left+' 盒'
 $('settings').disabled=busy
 for(const [row,id] of ['boxes','later','third'].entries()){
  const list=$(id)
  for(let i=0;i<LANES;i++){
   const old=list.children[i],b=front(level,state,i,row)
   if(!old||old.box!==b){
    const node=box(b,row?undefined:i)
    node.box=b
    if(old)old.replaceWith(node)
    else list.append(node)
   }else if(!row&&b){
    old.classList.remove('suggested')
    old.disabled=busy||board.full(i)
   }
  }
 }
 $('undo').disabled=busy||!state.history.length
 $('hint').disabled=busy||board.full()||!left||stuck
 $('restart').disabled=busy
 $('choose').disabled=busy||!!running
 $('skip').hidden=!running
 $('restart').hidden=!!running
 $('tip').textContent=message||(board.full()?'等一队搬完，就能继续派队':
  running&&(!left||stuck)?'小蚂蚁正在把豆子搬回洞口':
  running?'已有 '+running+' 队出发，可以继续选盒':
  stuck?'没有可派的队伍，请撤回或重来':
  !left?'已搬空画板，去像素花园拼出这幅画吧！':
  level.limit!==prefs.workers?'本局上限 '+level.limit+' 颗，重来换成 '+prefs.workers+' 颗':
  !state.history.length&&!$('zoom').hidden?'点图放大，点首排盒子派队':
  !state.history.length?'点第一排，最多 '+prefs.teams+' 队同时搬':
  waiting.length?'先搬别的颜色，缺豆的队伍会自动继续':'先选能碰到画面边缘的颜色')
}
function render(message){
 board.set(level,state)
 const canvas=$('board')
 canvas.closest('.shell').style.setProperty('--ratio',canvas.height/canvas.width)
 progress(state.moved)
 controls(message)
}
function teamFinished(){
 controls()
 if(!board.active()){
  pop(680)
  outcome()
 }
}
function move(i){
 if(!level||busy||board.full(i)||!front(level,state,i)||$('dialog').open)return
 const box=front(level,state,i)
 const {next,taken,deliveries}=dispatch(level,state,i)
 state=next
 save()
 pop(taken.length?470:180)
 board.play(next,taken,deliveries,box)
 controls(taken.length?undefined:'这队在等同色豆，先搬别的颜色')
 shiftColumn(i)
 if(!board.active()){
  progress(state.moved)
  outcome()
 }
}
function shiftColumn(i){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const rows=['boxes','later','third'].map(id=>$(id).children[i])
 const rects=rows.map(node=>node.getBoundingClientRect())
 rows.forEach((node,k)=>{
  if(node.className==='vacant')return
  const box=rects[k],from=rects[k+1]
  const dy=from?from.top-box.top+(from.height-box.height)/2:box.height*.7
  node.animate?.([{transform:'translateY('+dy+'px) scaleY('+(from?from.height/box.height:1)+')',
   opacity:from?1-k*.22-.22:0},{}],{duration:260,easing:'ease-out'})
 })
}
function undo(){
 if(busy||!state?.history.length)return
 state=replay(level,state.history.slice(0,-1))
 save()
 render('已撤回上一步')
 pop(300)
}
function showHint(){
 if(!level||busy||board.full())return
 const i=hint(level,state)
 if(i===null)return
 if(board.full(i)){controls('等第 '+(i+1)+' 队回来再选这一列');return}
 const b=front(level,state,i)
 const count=dispatch(level,state,i).taken.length
 controls('选第 '+(i+1)+' 列的'+level.names[b.color]+'盒'+(count?'，这步能搬 '+count+' 颗':'，先腾出后排的盒子'))
 $('boxes').children[i].classList.add('suggested')
}
function modal(id,title){
 for(const name of ['picker','help','result','tuning'])$(name).hidden=id!==name
 $('heading').textContent=title
 if(!$('dialog').open)$('dialog').showModal()
}
function action(text,fn,style=''){
 const btn=make('button')
 btn.className='btn '+style
 btn.textContent=text
 btn.onclick=()=>{$('dialog').close();fn()}
 return btn
}
function restart(){
 level=plan(level,1+Math.floor(Math.random()*2147483646),null,prefs.workers)
 state=start(level)
 save()
 render()
}
function result(title,message,actions,finished=false){
 $('finished').hidden=!finished
 if(finished)thumbnail($('finished'),level)
 $('description').textContent=message
 $('choices').replaceChildren(...actions)
 modal('result',title)
}
function outcome(){
 if(board.active())return
 if(stalled(level,state)){
  result('没有可派的队伍','还有豆子没搬完，撤回一步换一列试试。',[
   action('重来',restart),action('撤回一步',undo,'gold')])
 }else if(state.moved===state.grid.length){
  const next=levels[levels.findIndex(l=>l.key===level.key)+1]
  result('搬运完成！','用了 '+state.history.length+' 步，搬完了《'+level.title+'》的 '+state.moved+' 颗豆子。',[
   action('再玩一次',restart),next?action('下一关',()=>choose(next),'gold'):action('选关',picker,'gold'),
   action('去像素花园拼这幅画',()=>location.assign($('studio').href),'mint')],true)
 }
}
function picker(){
 if(busy)return
 const list=$('levels'),query=$('query')
 let tier=0
 query.value=''
 function filter(){
  const term=query.value.trim().toLowerCase().replace(/\s/g,'').replace(/(\d)[x*](?=\d)/g,'$1×')
  let matches=0
  for(const [i,item] of [...list.children].entries()){
   const chart=levels[i]
   const title=chart.title.toLowerCase().replace(/\s/g,'')+' '+chart.w+'×'+chart.h
   item.hidden=!!tier&&item.dataset.tier!==antTiers[tier-1]||!title.includes(term)
   if(!item.hidden)matches++
  }
  $('empty').hidden=!!matches
  list.scrollTop=0
 }
 query.oninput=filter
 const filters=['全部',...antTiers].map((label,index)=>{
  const button=make('button')
  button.textContent=label
  button.onclick=()=>{
   tier=index
   for(const other of filters)other.setAttribute('aria-pressed',String(button===other))
   filter()
  }
  return button
 })
 $('filters').replaceChildren(...filters)
 list.replaceChildren(...levels.map((chart,i)=>{
  const button=make('button')
  const description=make('span'),detail=make('small')
  const current=chart.key===level?.key
  let moved=0
  try{moved=current?state.moved:previous(chart)?.moved||0}catch{}
  let preview=previews.get(chart)
  if(!preview&&chart.cells){
   preview=make('canvas')
   thumbnail(preview,chart)
   previews.set(chart,preview)
  }else if(!preview){
   preview=make('span')
   preview.className='cover'
   preview.style.backgroundImage='url(./covers.png?v='+strip+')'
   preview.style.backgroundPositionY=100*i/Math.max(1,builtins-1)+'%'
  }
  button.className='level'
  button.dataset.tier=antDifficulty(chart)
  button.setAttribute('aria-current',String(current))
  description.textContent=String(i+1).padStart(2,'0')+' · '+chart.title
  detail.textContent=chart.w+'×'+chart.h+' · '+chart.count+' 色 · '+
   (moved===chart.w*chart.h?'已通关':moved?'已搬 '+moved+' 颗':'未开始')
  const badge=make('b')
  badge.textContent=badge.dataset.tier=button.dataset.tier
  description.append(detail)
  button.append(preview,description,badge)
  button.onclick=()=>{$('dialog').close();choose(chart)}
  return button
 }))
 filters[0].click()
 modal('picker','选择关卡')
 list.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'})
}
function pop(hz){
 if(!sound||!window.AudioContext)return
 try{
  audio??=new AudioContext()
  const t=audio.currentTime,osc=audio.createOscillator(),vol=audio.createGain()
  osc.frequency.setValueAtTime(hz,t)
  osc.frequency.exponentialRampToValueAtTime(hz*.35,t+.09)
  vol.gain.setValueAtTime(.065,t)
  vol.gain.exponentialRampToValueAtTime(.0001,t+.1)
  osc.connect(vol).connect(audio.destination)
  osc.start(t);osc.stop(t+.11)
 }catch{}
}
function showSound(){
 $('sound').setAttribute('aria-pressed',String(sound))
 $('speaker').setAttribute('d',sound?'M16 8q4 4 0 8m3-12q7 8 0 16':'m16 9 6 6m-6 0 6-6')
}
let editing=false
function settings(){
 let saved
 try{saved=JSON.parse(read('settings'))}catch{}
 if(saved?.teams===4&&!saved.lanes)saved.teams=LANES
 for(const [key,title,min,max,step,value,suffix] of [
  ['speed','移动速度',.25,4,.25,1,' 倍'],
  ['size','蚂蚁大小',.5,2,.1,1,' 格'],
  ['teams','同时搬运的队伍',1,LANES,1,LANES,' 队'],
  ['workers','每队蚂蚁上限',1,256,1,32,' 只']
 ]){
  const row=make('label'),slider=make('input'),out=make('output')
  Object.assign(slider,{type:'range',id:key,min,max,step,defaultValue:value})
  slider.setAttribute('aria-label',title)
  if(Number.isFinite(saved?.[key]))slider.value=saved[key]
  prefs[key]=slider.valueAsNumber
  slider.oninput=()=>{
   out.value=slider.value+suffix
   if(key==='workers')$('quota').textContent=slider.value
   slider.setAttribute('aria-valuetext',out.value)
  }
  row.append(title,out,slider)
  $('sliders').append(row)
 }
 const sliders=[...$('sliders').querySelectorAll('input')]
 function fill(reset){
  for(const s of sliders){
   s.value=reset?s.defaultValue:prefs[s.id]
   s.oninput()
  }
 }
 $('settings').onclick=()=>{
  board.pause()
  editing=true
  fill(false)
  modal('tuning','蚂蚁设置')
 }
 $('defaults').onclick=()=>fill(true)
 $('tuning').onsubmit=e=>{
  e.preventDefault()
  for(const s of sliders)prefs[s.id]=s.valueAsNumber
  write('settings',JSON.stringify({...prefs,lanes:LANES}))
  if(level.limit!==prefs.workers){
   if(state.history.length)return result('按新上限分盒？','本局每盒上限 '+level.limit+' 颗。重来会清空本局进度，每盒最多 '+prefs.workers+' 颗。',[
    action('保留本局',()=>{}),action('重来',restart,'gold')])
   restart()
  }
  $('dialog').close()
 }
}
settings()
$('sound').onclick=()=>{sound=!sound;write('sound',sound?'on':'off');showSound();pop(450)}
$('rules').onclick=()=>modal('help','怎么玩')
$('choose').onclick=picker
$('closeDialog').onclick=()=>$('dialog').close()
$('dialog').onclose=()=>{
 if(editing){
  editing=false
  board.resume()
  controls()
 }
 if(!level&&!busy&&levels.length&&!$('dialog').open)picker()
}
$('skip').onclick=()=>{
 if(!board.active())return
 render()
 outcome()
}
$('undo').onclick=undo
$('hint').onclick=showHint
$('restart').onclick=()=>{
 if(!level||busy)return
 result('重新开始？','本关将重新分配每盒的颗数，其他关卡和拼豆进度都会保留。',[
  action('继续玩',()=>{}),action('重来',restart,'gold')])
}
document.addEventListener('keydown',e=>{
 if(!level||busy||$('dialog').open||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
 if(+e.key>=1&&+e.key<=LANES)move(+e.key-1)
 else if(e.key.toLowerCase()==='h')showHint()
 else if(e.key.toLowerCase()==='z')undo()
})
init().catch(error=>{
 document.body.classList.add('ready')
 console.error(error)
 $('notice').hidden=false
 $('notice').textContent='游戏加载失败，请刷新重试'
})
