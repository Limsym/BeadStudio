import {LANES,SLOTS,flatten,plan,front,start,dispatch,replay,hint} from './puzzle.js'
import {logo,thumbnail,display} from './board.js'
import {meadow} from './meadow.js'

const $=id=>document.getElementById(id)
const prefix='BeadStudio:ants:1:'
const board=display($('board'),deliver)
let levels=[],level,state,busy=false,audio,delivery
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
 return record?.pattern===chart.pattern?record:null
}
function saved(chart){
 try{
  const record=previous(chart)
  if(record)return replay(chart,record.history)
 }catch{warn('有一份搬豆进度无法读取，已从头开始。')}
 return start(chart)
}
function save(){
 write(level.key,JSON.stringify({pattern:level.pattern,history:state.history,moved:state.moved}))
}
function addChart(art,b){
 if(!playableChart(art,b))return
 const chart=flatten(art,b),key=chartKey(art,b)
 // A small checksum catches in-place retouches that keep the same revision.
 const pattern=chart.cells.reduce((n,c)=>Math.imul(n^c,16777619),2166136261)>>>0
 if(levels.some(l=>l.key===key))return
 const variant=art.boards.length>1?' · '+(b.name||sizeID(b)):''
 levels.push({...chart,title:art.title+variant,key,pattern,colors:art.palette.map(c=>'#'+c[2]),names:art.palette.map(c=>c[1])})
}
async function init(){
 logo($('mascot'))
 meadow($('scene'))
 window.addEventListener('resize',()=>meadow($('scene')))
 showSound()
 const personal=userArt().catch(()=>{warn('本机作品库暂时无法读取，仍可玩内置关卡。');return []})
 try{
  const catalog=await loadJSON('catalog.json')
  const ready=await Promise.allSettled([...antCharts].map(async ([id,path])=>{
   if(!catalog.includes(path))throw Error('未上架')
   const art=await loadJSON(path)
   if(art.id!==id)throw Error('图纸编号有误')
   return art
  }))
  for(const item of ready){
   if(item.status==='rejected'){warn('有图纸未能加载，刷新后可重试。');continue}
   const a=item.value
   for(const b of a.boards)addChart(a,b)
  }
 }catch{warn('无法读取工坊目录，请检查网络后刷新。')}
 for(const a of await personal){
  try{for(const b of a.boards)addChart(a,b)}
  catch{warn('一张自制图纸格式有误，已跳过。')}
 }
 if(!levels.length){
  $('notice').textContent='没有可用的图纸，请刷新重试'
  $('controls').hidden=true
  return
 }
 const selected=levels.find(l=>l.key===requested)
 if(params.has('chart')&&!selected)warn('当前浏览器找不到指定图纸，已打开第一关。')
 choose(selected||levels[0])
}
async function loadJSON(path){
 const response=await fetch('../'+path,{cache:'no-cache'})
 if(!response.ok)throw Error('图纸未能加载')
 return response.json()
}
function choose(chart){
 level=plan(chart)
 state=saved(level)
 busy=false
 $('notice').hidden=true
 $('controls').inert=false
 $('number').textContent='第 '+String(levels.indexOf(chart)+1).padStart(2,'0')+' 关'
 $('title').textContent=$('title').title=level.title
 $('studio').href='../?ant='+encodeURIComponent(level.key)
 $('studio').title='在拼豆工坊打开《'+level.title+'》'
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
 const node=document.createElement(playable?'button':'div')
 if(!b){node.className='vacant';return node}
 node.className='box'
 node.style.setProperty('--c',level.colors[b.color])
 node.textContent=b.count
 const label=level.names[b.color]+' · '+b.count+' 颗'
 node.title=label
 node.setAttribute('aria-label',playable?'第 '+(i+1)+' 列，'+label:label)
 if(playable){
  node.disabled=busy||state.waiting.length>=SLOTS
  node.onclick=()=>move(i)
 }
 return node
}
function deliver(n){
 progress(n)
 const order=delivery.orders[n-delivery.before-1]
 const {node,box}=delivery.slots.get(order)
 box.count--
 node.textContent=box.count||'✓'
 node.classList.toggle('full',!box.count)
 node.title=level.names[box.color]+' · '+(box.count?box.count+' 颗':'已装满')
 node.setAttribute('aria-label',node.title)
}
function controls(message,waiting=state.waiting){
 const left=level.lanes.reduce((n,l,i)=>n+l.length-state.heads[i],0)
 $('amount').textContent='剩 '+left+' 盒'
 $('space').textContent=waiting.length+' / '+SLOTS
 $('waiting').replaceChildren(...Array.from({length:SLOTS},(_,i)=>{
  const slot=document.createElement('div')
  slot.className='slot'
  if(waiting[i]){
   const node=box(waiting[i])
   slot.append(node)
   if(delivery)delivery.slots.set(waiting[i].order,{node,box:waiting[i]})
  }
  return slot
 }))
 $('boxes').replaceChildren(...level.lanes.map((_,i)=>box(front(level,state,i),i)))
 $('later').replaceChildren(...level.lanes.map((_,i)=>box(front(level,state,i,1))))
 $('undo').disabled=busy||!state.history.length
 $('hint').disabled=busy||!left||state.waiting.length===SLOTS
 $('restart').disabled=busy
 $('choose').disabled=busy
 $('tip').textContent=message||(state.waiting.length===SLOTS?'中转槽已满，撤回一步再试试':
  !left?'已搬空画板，去工坊拼出这幅画吧！':
  !state.history.length?'点击第一排的盒子，从外沿开始搬豆':
  state.waiting.length?'露出同色豆子，中转盒就会继续装填':'先选能碰到画面边缘的颜色')
}
function render(message){
 board.set(level,state)
 progress(state.moved)
 controls(message)
}
function move(i){
 if(!level||busy||!front(level,state,i)||state.waiting.length===SLOTS||$('dialog').open)return
 const old=state
 const {next,taken,deliveries}=dispatch(level,state,i)
 busy=true
 state=next
 save()
 pop(taken.length?470:180)
 delivery={orders:deliveries,slots:new Map(),before:old.moved}
 const inTransit=[...old.waiting,front(level,old,i)].map(b=>({...b}))
 controls('小蚂蚁正在搬运…',inTransit)
 board.play(old,next,taken,()=>{
  delivery=null
  busy=false
  progress(state.moved)
  if(taken.length)pop(680)
  controls(taken.length?undefined:'这个颜色还没露出来，盒子先放中转槽')
  outcome()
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
 if(!level||busy)return
 const i=hint(level,state)
 if(i===null)return
 const b=front(level,state,i)
 const count=dispatch(level,state,i).taken.length
 controls('选第 '+(i+1)+' 列的'+level.names[b.color]+'盒'+(count?'，这步能搬 '+count+' 颗':'，先腾出后排的盒子'))
 $('boxes').children[i].classList.add('suggested')
}
function modal(id,title){
 for(const name of ['picker','help','result'])$(name).hidden=id!==name
 $('heading').textContent=title
 if(!$('dialog').open)$('dialog').showModal()
}
function action(text,fn,style=''){
 const btn=document.createElement('button')
 btn.className='btn '+style
 btn.textContent=text
 btn.onclick=()=>{$('dialog').close();fn()}
 return btn
}
function restart(){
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
 if(state.waiting.length===SLOTS){
  result('中转槽满了','三个盒子都在等里面的颜色。撤回一步，先搬走挡在外面的豆子。',[
   action('重来',restart),action('撤回一步',undo,'gold')])
 }else if(state.moved===state.grid.length){
  const next=levels[levels.findIndex(l=>l.key===level.key)+1]
  result('搬运完成！','用了 '+state.history.length+' 步，搬完了《'+level.title+'》的 '+state.moved+' 颗豆子。',[
   action('再玩一次',restart),next?action('下一关',()=>choose(next),'gold'):action('选关',picker,'gold'),
   action('去工坊拼这幅画',()=>location.assign($('studio').href),'mint')],true)
 }
}
function picker(){
 if(busy)return
 $('levels').replaceChildren(...levels.map((chart,i)=>{
  const button=document.createElement('button'),preview=document.createElement('canvas')
  const description=document.createElement('span'),detail=document.createElement('small')
  const current=chart.key===level?.key
  let moved=0
  try{moved=current?state.moved:previous(chart)?.moved||0}catch{}
  thumbnail(preview,chart)
  button.className='level'
  button.setAttribute('aria-current',String(current))
  description.textContent=(i+1)+' · '+chart.title
  detail.textContent=chart.w+' × '+chart.h+' 格　'+new Set(chart.cells).size+' 色　'+
   (moved===chart.cells.length?'已通关':moved?'已搬 '+moved+' 颗':'未开始')
  description.append(detail)
  button.append(preview,description)
  button.onclick=()=>{$('dialog').close();choose(chart)}
  return button
 }))
 modal('picker','选择关卡')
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
 $('speaker').setAttribute('href',sound?'#loud':'#quiet')
}
$('sound').onclick=()=>{sound=!sound;write('sound',sound?'on':'off');showSound();pop(450)}
$('rules').onclick=()=>modal('help','怎么玩')
$('choose').onclick=picker
$('closeDialog').onclick=()=>$('dialog').close()
$('undo').onclick=undo
$('hint').onclick=showHint
$('restart').onclick=()=>{
 if(!level||busy)return
 if(!state.history.length){render('已经是第一步了');return}
 result('重新开始？','本关将从第一步开始，其他关卡和拼豆进度都会保留。',[
  action('继续玩',()=>{}),action('重来',restart,'gold')])
}
document.addEventListener('keydown',e=>{
 if(!level||$('dialog').open||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
 if(+e.key>=1&&+e.key<=LANES)move(+e.key-1)
 else if(e.key.toLowerCase()==='h')showHint()
 else if(e.key.toLowerCase()==='z')undo()
})
init().catch(error=>{
 console.error(error)
 $('notice').hidden=false
 $('notice').textContent='游戏加载失败，请刷新重试'
})
