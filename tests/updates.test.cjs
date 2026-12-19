// Run with node --test tests/*.test.cjs. No browser or network required.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const read=file=>fs.readFileSync(path.join(__dirname,'../docs',file),'utf8')
const html=read('index.html'),source=read('程序/updates.js')
const releases=[...html.matchAll(/<article data-release="(\d+)">([\s\S]*?)<\/article>/g)]
const current=releases[0][1],key='BeadStudio:lastSeenRelease'

test('release IDs increase with publication date and each notice has a summary',()=>{
 assert.match(html,/id="openUpdates"[^>]*aria-controls="updates"/)
 assert.match(html,/src="程序\/updates\.js\?v=\d+"/)
 assert.match(html,/href="程序\/updates\.css\?v=\d+"/)
 assert.equal(releases.length,(html.match(/<article data-release=/g)||[]).length)
 for(const [i,[,id,content]] of releases.entries()){
  assert.match(id,/^\d{10}$/)
  if(i)assert.ok(releases[i-1][1]>id,'Use a new ID and keep the latest entry first')
  const date=content.match(/<time datetime="([0-9-]+)"/)[1]
  assert.equal(date.replaceAll('-',''),id.slice(0,8))
  assert.match(content,/<li data-brief/)
 }
})

test('December release leads with pick and find, separates fixes and ranks zoom last',()=>{
 const content=releases.find(([,id])=>id==='2026121901')[2]
 const [,features,improvements,fixes]=content.split(/<h3>.*?<\/h3>/)
 const titles=s=>[...s.matchAll(/<b>([^<]+)<\/b>/g)].map(m=>m[1])
 assert.deepEqual(titles(features).slice(0,2),['快速取色','查找余色'])
 assert.match(features,/右键[^<]+<kbd>I<\/kbd>/)
 assert.match(features,/找本色[^<]+<kbd>Q<\/kbd>/)
 assert.equal(titles(improvements).at(-1),'自定义缩放')
 assert.doesNotMatch(features+improvements,/十字光标/)
 assert.match(fixes,/十字光标.*放大镜/)
 assert.match(fixes,/标签页.*冲突/)
})

test('the guided release has a short actionable summary and keeps fixes separate',()=>{
 const content=releases.find(([,id])=>id==='2026122001')[2]
 const groups=[...content.matchAll(/<h3>([^<]+)<\/h3>\s*<ul>([\s\S]*?)<\/ul>/g)]
 assert.deepEqual(groups.map(g=>g[1]),['新功能','体验改进','Bug 修复'])
 const brief=groups.map(g=>[...g[2].matchAll(/<li data-brief[^>]*>([\s\S]*?)<\/li>/g)].map(m=>m[1]))
 assert.deepEqual(brief.map(items=>items.length),[2,1,1])
 const [place,pick]=brief[0]
 assert.match(place,/<kbd>D<\/kbd>[\s\S]*<kbd>N<\/kbd>.*<kbd>Shift<\/kbd>/)
 assert.match(place,/id="tryPractice"[^>]*aria-controls="modal">试拼三段/)
 assert.match(pick,/蓝图.*[\s\S]*右键.*<kbd>I<\/kbd>.*长按.*<kbd>Q<\/kbd>/)
 assert.match(brief[1][0],/下一处.*蓝线/)
 assert.match(brief[2][0],/松手.*画外/)
})

function storage(){
 const data=new Map()
 return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
}

// Simulate successful and interrupted launches, including capture of native
// dialog close events before the target's own close handler runs.
function launch({release=current,local=storage(),session=storage(),ready=true,hash='',hidden=false,bad=false}={}){
 const events=()=>({
  listeners:{},
  addEventListener(type,fn,capture){this.listeners[type]={fn,capture}},
  fire(type,target){this.listeners[type]?.fn({target})}
 })
 const nodes={}
 for(const [,id] of html.matchAll(/ id="([^"]+)"/g)){
  const classes=new Set()
  nodes[id]={...events(),dataset:{},focus(){},scrollTop:0,
   classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),
    toggle:(c,on)=>on?classes.add(c):classes.delete(c),contains:c=>classes.has(c)}}
 }
 nodes.releaseList.querySelector=()=>({dataset:{release}})
 nodes.disk.dataset.state=bad?'bad':'ok'
 const popup=nodes.updates,location={hash,pathname:'/BeadStudio/',search:'?keep=1'}
 const history={replaceState(state,title,url){this.replaced=url;location.hash=''}}
 const document={...events(),hidden,other:!ready,querySelector:()=>document.other||popup.open}
 const window={...events(),localStorage:local,sessionStorage:session}
 let opens=0
 popup.open=false
 popup.showModal=()=>{opens++;popup.open=true}
 popup.close=()=>{
  popup.open=false
  if(document.listeners.close?.capture)document.fire('close',popup)
  popup.fire('close',popup)
 }
 const context={window,document,location,history,ready,ART:ready?{}:null,op:null,
  touches:new Map(),navigating:null,$:id=>nodes[id]}
 vm.runInNewContext(source,context)
 return {nodes,popup,context,document,window,location,history,opens:()=>opens}
}

test('show once after a successful startup, never on each load or work change',()=>{
 const local=storage()
 local.setItem('BeadStudio:online:1','untouched')
 const page=launch({ready:false,local})
 assert.equal(page.opens(),0)
 assert.equal(local.getItem(key),null)
 page.context.ready=true
 page.document.fire('close')
 assert.equal(page.opens(),0)
 page.context.ART={}
 page.document.fire('close')
 assert.equal(page.opens(),0,'the empty-library picker is still open')
 page.document.other=false
 page.document.fire('close')
 assert.equal(page.opens(),1)
 assert.equal(page.nodes.updatesTitle.textContent,'本次更新')
 assert.ok(page.popup.classList.contains('brief'))
 assert.equal(local.getItem(key),current)
 assert.equal(local.getItem('BeadStudio:online:1'),'untouched')
 assert.equal(local.data.size,2)
 page.nodes.dismissUpdates.onclick()
 page.document.fire('visibilitychange')
 page.document.fire('close')
 assert.equal(page.opens(),1)
 assert.equal(launch({local}).opens(),0)
})

test('a new release notifies once, even after skipping updates or reopening a stale tab',()=>{
 const local=storage()
 local.setItem(key,'2025010101')
 const page=launch({local})
 assert.equal(page.opens(),1)
 const newer=launch({local,release:'2099123102'})
 assert.equal(newer.opens(),1)
 assert.equal(launch({local,release:'2099123102'}).opens(),0)
 const old=launch({local})
 assert.equal(old.opens(),0)
 old.nodes.openUpdates.onclick()
 assert.equal(old.nodes.updatesTitle.textContent,'更新日志')
 assert.equal(local.getItem(key),'2099123102')
})

test('summary expands in place, can be dismissed or reopened, and scroll resets',()=>{
 const {popup,nodes,opens}=launch()
 nodes.releaseList.scrollTop=80
 nodes.allUpdates.onclick()
 assert.equal(opens(),1)
 assert.equal(nodes.releaseList.scrollTop,0)
 assert.ok(!popup.classList.contains('brief')&&nodes.allUpdates.hidden)
 nodes.closeUpdates.onclick()
 assert.ok(!popup.open)
 nodes.openUpdates.onclick()
 assert.equal(opens(),2)
 assert.equal(nodes.updatesTitle.textContent,'更新日志')
 popup.close() // Escape
 assert.equal(opens(),2)
})

test('background tabs and storage warnings do not steal focus or consume an unread notice',()=>{
 const local=storage(),background=launch({hidden:true,local})
 assert.equal(background.opens(),0)
 assert.equal(local.getItem(key),null)
 const paused=launch({local,bad:true})
 assert.equal(paused.opens(),0)
 assert.equal(local.getItem(key),null)
 assert.ok(paused.nodes.openUpdates.classList.contains('unread'))
 paused.nodes.openUpdates.onclick()
 assert.equal(paused.opens(),1)
 assert.ok(!paused.nodes.openUpdates.classList.contains('unread'))
 background.document.hidden=false
 background.document.fire('visibilitychange')
 assert.equal(background.opens(),0)
})

test('storage restrictions fall back to the tab and never break manual access',()=>{
 const denied={getItem(){throw Error('denied')},setItem(){throw Error('denied')}}
 const session=storage()
 assert.equal(launch({local:denied,session}).opens(),1)
 assert.equal(launch({local:denied,session}).opens(),0)
 const page=launch({local:denied,session:denied})
 page.popup.close()
 page.nodes.openUpdates.onclick()
 assert.ok(page.popup.open)
})

test('trial opens the isolated guide after dismissing either summary or complete log',()=>{
 for(const hash of ['','#updates']){
  const local=storage(),p=launch({local,hash})
  let trials=0
  p.nodes.help.click=()=>{
   assert.ok(!p.popup.open)
   p.document.other=true
   trials++
  }
  p.nodes.tryPractice.onclick()
  assert.equal(trials,1)
  assert.ok(!p.popup.open)
  p.document.other=false;p.document.fire('close')
  assert.equal(p.opens(),1)
  assert.equal(launch({local}).opens(),0)
  assert.equal(local.getItem(key),current)
  assert.equal(p.location.hash,'')
 }
})

test('a direct link opens the complete log and closes once, retaining the query string',()=>{
 const p=launch({hash:'#updates'})
 assert.equal(p.nodes.updatesTitle.textContent,'更新日志')
 assert.equal(p.opens(),1)
 p.popup.close()
 assert.equal(p.opens(),1)
 assert.equal(p.history.replaced,'/BeadStudio/?keep=1')
 p.location.hash='#updates'
 p.window.fire('hashchange')
 assert.equal(p.opens(),2)
 assert.ok(!p.popup.classList.contains('brief'))
})
