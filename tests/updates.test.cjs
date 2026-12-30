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
  const groups=[...content.matchAll(/<h3>(新功能|体验改进|Bug 修复)<\/h3>\s*<ul>([\s\S]*?)<\/ul>/g)]
  assert.equal(groups.reduce((n,g)=>n+(g[2].match(/<li data-brief/g)||[]).length,0),
   content.match(/<li data-brief/g).length,'Every summary needs a recognized category')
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

// Keep the real headings, dates, order and opt-in flags in a small DOM
// fixture. A copied "try it" button must be wired up independently.
function articleTree(start){
 const entries=releases.slice(releases.findIndex(([,id])=>id===start))
 return entries.map(([,release,content])=>{
  const items=[],article={dataset:{release},items}
  const date=content.match(/<time [^>]+>([^<]+)/)[1]
  article.querySelector=()=>({cloneNode:()=>({textContent:date})})
  article.querySelectorAll=selector=>items.filter(i=>selector==='li[data-brief]'||i.keep)
  for(const [,textContent,rows] of content.matchAll(/<h3>([^<]+)<\/h3>\s*<ul>([\s\S]*?)<\/ul>/g)){
   const parentElement={previousElementSibling:{textContent}}
   for(const [,attrs,body] of rows.matchAll(/<li data-brief([^>]*)>([\s\S]*?)<\/li>/g)){
    const keep=attrs.startsWith('="keep"')
    const topic=attrs.match(/data-topic="([^"]+)"/)?.[1]
    const priority=attrs.match(/data-priority="([^"]+)"/)?.[1]
    const studyButtons=()=>{
     const more=body.includes('class="seeSeries"')?{hidden:true,setAttribute(){},replaceChildren(icon,label){this.icon=icon;this.label=label}}:null
     return Array.from(body.matchAll(/<button [^>]*data-(study|edition)="([^"]+)"[^>]*>/g),([tag,field,id])=>{
      const size=tag.match(/data-size="([^"]+)"/)?.[1]
      return {dataset:{[field]:id,size},hidden:true,closest:()=>article,parentElement:{querySelector:q=>q==='.seeSeries'?more:null},more}
     })
    }
    items.push({keep,buttons:studyButtons(),dataset:{brief:keep?'keep':'',topic,priority},parentElement,closest:()=>article,
     cloneNode:()=>({body,buttons:studyButtons(),practice:body.includes('id="tryPractice"')?{}:null,fish:body.includes('id="tryFish"')?{}:null,
      mint:body.includes('id="tryMint"')?{querySelector:()=>({})}:null})})
   }
  }
  return article
 })
}

// Simulate successful and interrupted launches, including capture of native
// dialog close events before the target's own close handler runs.
function launch({release=current,local=storage(),session=storage(),ready=true,hash='',hidden=false,bad=false,articles=[]}={}){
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
 const list=nodes.releaseList,original=nodes.tryPractice,fish=nodes.tryFish,mint=nodes.tryMint
 mint.querySelector=()=>({});mint.hidden=true
 list.children=articles
 list.querySelector=()=>articles[0]||{dataset:{release},querySelectorAll:()=>[]}
 list.querySelectorAll=selector=>{
  if(selector==='article+article li[data-brief="keep"]')return articles.slice(1).flatMap(a=>a.items.filter(i=>i.keep))
  if(selector==='button[data-study]'||selector==='button[data-edition]'){
   const field=selector==='button[data-study]'?'study':'edition'
   return list.children.flatMap(a=>a.items||a.children.flatMap(g=>g.children||[])).flatMap(i=>i.buttons||[]).filter(b=>b.dataset[field])
  }
  return []
 }
 list.replaceChildren=(...children)=>{
  list.children=children
  const copy=children[0].dataset?null:children[0].children.flatMap(c=>c.children||[])
  nodes.tryPractice=copy?copy.find(i=>i.practice)?.practice:original
  nodes.tryFish=copy?copy.find(i=>i.fish)?.fish:fish
  nodes.tryMint=copy?copy.find(i=>i.mint)?.mint:mint
 }
 nodes.disk.dataset.state=bad?'bad':'ok'
 const popup=nodes.updates,location={hash,pathname:'/BeadStudio/',search:'?keep=1'}
 const history={replaceState(state,title,url){this.replaced=url;location.hash=''}}
 const document={...events(),hidden,other:!ready,querySelector:()=>document.other||popup.open,
  createElement:tag=>({tag,children:[],append(...children){this.children.push(...children)},
   setAttribute(){},replaceChildren(...children){this.children=children}})}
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
  mintID:'miku-mint@1',catalog:new Map(),webRemainder:null,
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

test('a missed feature update and its follow-up share one short, ordered, actionable summary',()=>{
 const articles=articleTree('2026122002'),local=storage()
 local.setItem(key,'2026121903')
 const p=launch({articles,local}),n=p.nodes
 assert.equal(n.updatesTitle.textContent,'近期更新')
 assert.equal(p.opens(),1)
 assert.equal(n.releaseList.children.length,1)
 const [date,...groups]=n.releaseList.children[0].children
 assert.equal(date.textContent,'截至 2026 年 12 月 20 日')
 assert.deepEqual(groups.filter(c=>c.tag==='h3').map(c=>c.textContent),['新功能','体验改进','Bug 修复'])
 const items=groups.flatMap(c=>c.children).map(i=>i.body)
 assert.equal(items.length,4)
 assert.match(items[0],/一键拼好绿框/)
 assert.match(items[1],/从蓝图取色/)
 assert.match(items[2],/全图下看清下一处/)
 assert.match(items[3],/本层空格/)
 const copied=n.tryPractice
 let practice=0
 n.help.click=()=>{practice++}
 copied.onclick()
 assert.equal(practice,1)
 assert.ok(!p.popup.open)
 assert.deepEqual(n.releaseList.children,articles)
 n.openUpdates.onclick()
 assert.notEqual(n.tryPractice,copied)
 n.tryPractice.onclick()
 assert.equal(practice,2)
 assert.equal(local.getItem(key),'2026122002')
 assert.equal(launch({articles,local}).opens(),0)
})

test('expanding a catch-up restores dated articles and never repeats a read highlight',()=>{
 const articles=articleTree('2026122002'),p=launch({articles}),n=p.nodes
 assert.notEqual(n.releaseList.children[0],articles[0])
 n.allUpdates.onclick()
 assert.equal(p.opens(),1)
 assert.equal(n.updatesTitle.textContent,'更新日志')
 assert.deepEqual(n.releaseList.children,articles)
 for(const name of ['local','session']){
  const options={articles,local:storage(),session:storage()}
  options.local.setItem(key,'2026121903')
  options[name].setItem(key,'2026122001')
  const page=launch(options)
  assert.equal(page.nodes.updatesTitle.textContent,'本次更新')
  assert.ok(page.popup.classList.contains('brief'))
  const [stamp,heading,list]=page.nodes.releaseList.children[0].children
  assert.equal(stamp.textContent,'2026 年 12 月 20 日 · 第 2 次')
  assert.equal(heading.textContent,'Bug 修复')
  assert.equal(list.children.length,1)
  assert.match(list.children[0].body,/本层空格/)
  assert.ok(!page.nodes.tryPractice)
  page.nodes.allUpdates.onclick()
  assert.deepEqual(page.nodes.releaseList.children,articles)
  assert.equal(typeof page.nodes.tryPractice.onclick,'function')
 }
 const direct=launch({articles,hash:'#updates'})
 assert.equal(direct.nodes.updatesTitle.textContent,'更新日志')
 assert.equal(direct.nodes.releaseList.children[0],articles[0])
})

test('a second follow-up gives returning players one tip and keeps the practice for those who missed it',()=>{
 const articles=articleTree('2026122003')
 for(const since of ['2026121903','2026122001','2026122002']){
  const local=storage()
  local.setItem(key,since)
  const page=launch({articles,local})
  const summary=page.nodes.releaseList.children[0].children
  const groups=summary.filter(n=>n.tag==='ul')
  const catchUp=since==='2026121903'
  assert.equal(!!page.nodes.tryPractice,catchUp)
  assert.deepEqual(groups.map(n=>n.children.length),catchUp?[2,2]:[1])
  assert.match(groups.at(-1).children[0].body,/接下一行.*最近同色.*<kbd>N<\/kbd>.*已拼.*待拼/)
  page.popup.close()
  assert.equal(launch({articles,local}).opens(),0)
  page.nodes.openUpdates.onclick()
  assert.deepEqual(page.nodes.releaseList.children,articles)
 }
})

test('the restore update keeps the drawing shortcuts first and distinguishes a fix from a choice',()=>{
 const articles=articleTree('2026122004')
 for(const since of ['2026121903','2026122001','2026122002','2026122003']){
  const local=storage()
  local.setItem(key,since)
  const page=launch({articles,local})
  const groups=page.nodes.releaseList.children[0].children.filter(n=>n.tag==='ul')
  const tips=groups.flatMap(n=>n.children.map(li=>li.body))
  assert.equal(tips.length,since==='2026121903'?4:since==='2026122003'?1:2)
  if(tips.length===4){
   assert.match(tips[0],/一键拼好/)
   assert.match(tips[1],/蓝图取色/)
  }
  assert.match(groups[0].children.at(-1).body,/导入备份.*合并进度/)
  if(tips.length>1)assert.match(tips.at(-1),/下一处.*蓝线/)
  page.popup.close()
  assert.equal(launch({articles,local}).opens(),0)
 }
 const [,fixes]=releases.find(([,id])=>id==='2026122004')[2].split('<h3>Bug 修复</h3>')
 assert.match(fixes,/默认勾选空白尺寸.*不自动勾选/)
})

test('two current notes leave room for both missed drawing controls ahead of a newer improvement',()=>{
 const articles=articleTree('2026122005')
 for(const since of ['2026121903','2026122001','2026122002','2026122003','2026122004']){
  const local=storage()
  local.setItem(key,since)
  const p=launch({articles,local}),n=p.nodes
  const summary=n.releaseList.children[0].children
  const groups=summary.filter(v=>v.tag==='h3').map(v=>v.textContent)
  const tips=summary.filter(v=>v.tag==='ul').flatMap(v=>v.children.map(li=>li.body))
  assert.equal(tips.length,since==='2026121903'?4:since<'2026122003'?3:2)
  assert.equal(!!n.tryPractice,since==='2026121903')
  if(since==='2026121903'){
   assert.deepEqual(groups,['新功能','体验改进','Bug 修复'])
   assert.match(tips[0],/一键拼好绿框/)
   assert.match(tips[1],/蓝图取色.*查漏/)
  }else{
   assert.deepEqual(groups,['体验改进','Bug 修复'])
   if(since<'2026122003')assert.match(tips[0],/接下一行.*最近同色/)
  }
  assert.match(tips.at(-2),/全图.*漏豆.*蓝线.*<kbd>Q<\/kbd>/)
  assert.match(tips.at(-1),/导入备份.*合并进度.*画外.*<kbd>N<\/kbd>/)
  n.allUpdates.onclick()
  assert.deepEqual(n.releaseList.children,articles)
  p.popup.close()
  assert.equal(launch({articles,local}).opens(),0)
 }
})

test('the zoom fix follows missed controls and is the sole notice for an up-to-date board',()=>{
 const articles=articleTree('2026122006')
 for(const since of ['2026121903','2026122001','2026122005']){
  const local=storage()
  local.setItem(key,since)
  const p=launch({articles,local}),n=p.nodes
  const summary=n.releaseList.children[0].children
  const tips=summary.filter(v=>v.tag==='ul').flatMap(v=>v.children.map(li=>li.body))
  const groups=summary.filter(v=>v.tag==='h3').map(v=>v.textContent)
  if(since==='2026121903'){
   assert.deepEqual(groups,['新功能','体验改进','Bug 修复'])
   assert.equal(tips.length,4)
   assert.match(tips[0],/一键拼好绿框/)
   assert.match(tips[1],/蓝图取色.*查漏/)
   assert.match(tips[2],/接下一行.*最近同色/)
  }else if(since==='2026122001'){
   assert.deepEqual(groups,['体验改进','Bug 修复'])
   assert.equal(tips.length,2)
  }else{
   assert.deepEqual(groups,['Bug 修复'])
   assert.equal(tips.length,1)
  }
  assert.match(tips.at(-1),/放大后.*画外.*<kbd>D<\/kbd>.*<kbd>N<\/kbd>.*两端/)
  n.allUpdates.onclick()
  assert.deepEqual(n.releaseList.children,articles)
  p.popup.close()
  assert.equal(launch({articles,local}).opens(),0)
 }
})

test('the fish lesson replaces the missed pick tip, keeping both practice links working after expansion',()=>{
 const articles=articleTree('2026122007')
 for(const since of ['2026121903','2026122001','2026122006']){
  const local=storage()
  local.setItem(key,since)
  const page=launch({articles,local}),n=page.nodes
  const items=n.releaseList.children[0].children.filter(c=>c.tag==='ul').flatMap(c=>c.children.map(i=>i.body))
  assert.equal(items.length,since==='2026121903'?4:since==='2026122001'?3:2)
  assert.match(items[0],/小鱼练习取色和查漏[\s\S]*<kbd>I<.*长按.*<kbd>Q<.*<kbd>D<.*不会改动作品/)
  assert.match(items.at(-1),/显示提示后接着查漏.*<kbd>G<.*黄框.*推荐框/)
  assert.match(releases.find(([,id])=>id==='2026122007')[2],/图纸边缘.*Shift.*偏一行/)
  assert.equal(items.filter(s=>s.includes('<kbd>I</kbd>')).length,1)
  assert.equal(!!n.tryPractice,since==='2026121903')
  if(n.tryPractice)assert.match(items[1],/一键拼好绿框/)
  if(since<'2026122003')assert.match(items.at(-2),/看懂下一处/)
  const steps=[]
  n.help.click=()=>{assert.ok(!page.popup.open);steps.push('help')}
  n.tryColors.click=()=>steps.push('colors')
  const link=n.tryFish
  link.onclick()
  assert.deepEqual(steps,['help','colors'])
  assert.deepEqual(n.releaseList.children,articles)
  n.openUpdates.onclick()
  assert.notEqual(n.tryFish,link)
  n.tryPractice.onclick()
  n.openUpdates.onclick()
  n.tryFish.onclick()
  assert.deepEqual(steps,['help','colors','help','help','colors'])
  assert.equal(launch({articles,local}).opens(),0)
 }
})

test('after-stroke cues lead into the edge shortcut, without repeating an older route tip',()=>{
 const articles=articleTree('2026122008')
 for(const since of ['2026121903','2026122001','2026122006','2026122007']){
  const local=storage()
  local.setItem(key,since)
  const page=launch({articles,local}),n=page.nodes
  const items=n.releaseList.children[0].children.filter(c=>c.tag==='ul').flatMap(c=>c.children.map(i=>i.body))
  assert.equal(items.length,since==='2026121903'?4:since==='2026122007'?2:3)
  if(since<'2026122007')assert.match(items[0],/小鱼练习取色和查漏/)
  if(since<'2026122001')assert.match(items[1],/一键拼好绿框/)
  assert.match(items.at(-2),/向左接.*接下一行.*蓝线预告/)
  assert.match(items.at(-1),/移回绿框.*移回黄框.*<kbd>C<.*倍率.*<kbd>D<.*<kbd>N</)
  assert.ok(items.every(s=>!s.includes('看懂下一处怎么选')))
  n.allUpdates.onclick()
  assert.deepEqual(n.releaseList.children,articles)
  assert.match(releases.find(([,id])=>id==='2026122008')[2],/体验改进[\s\S]*两格[\s\S]*高光.*PNG[\s\S]*Bug 修复[\s\S]*换色后/)
  page.popup.close()
  assert.equal(launch({articles,local}).opens(),0)
 }
})

test('the scale fix keeps the most useful unread controls first and never repeats a read tutorial',()=>{
 const articles=articleTree('2026122009')
 for(const [seen,extra] of [
  [null,[/小鱼练习取色和查漏/,/一键拼好绿框/]],
  ['2026122001',[/小鱼练习取色和查漏/,/落豆后/]],
  ['2026122007',[/落豆后/,/把贴边的框/]],
  ['2026122008',[]]
 ]){
  const local=storage()
  if(seen)local.setItem(key,seen)
  const page=launch({articles,local}),n=page.nodes
  const groups=n.releaseList.children[0].children
  const headings=groups.filter(e=>e.tag==='h3').map(e=>e.textContent)
  assert.deepEqual(headings,[...(extra.length?['新功能']:[]),'体验改进','Bug 修复'])
  const tips=groups.filter(e=>e.tag==='ul').flatMap(e=>e.children.map(li=>li.body))
  assert.equal(tips.length,extra.length+2)
  extra.forEach((match,i)=>assert.match(tips[i],match))
  assert.match(tips.at(-2),/绿框或黄框.*蓝线.*箭头/)
  assert.match(tips.at(-1),/1\.6×.*Shift.*原来的视野和框选范围/)
  assert.equal(!!n.tryFish,!seen||seen<'2026122007')
  assert.equal(!!n.tryPractice,!seen)
  n.allUpdates.onclick()
  assert.deepEqual(n.releaseList.children,articles)
  assert.ok(n.tryFish&&n.tryPractice)
  page.popup.close()
  assert.equal(launch({articles,local}).opens(),0)
 }
})

test('Seaside explains the optional projection and how to follow the guide in full view',()=>{
 const help=releases.find(([,id])=>id==='2026122012')[2]
 assert.match(help,/精简图层[\s\S]*13,824[\s\S]*原有进度保留/)
 assert.match(help,/横排.*竖排.*全图 1×.*<kbd>D<\/kbd>.*<kbd>N<\/kbd>/)
})

test('the Seaside concise follow-up explains blanks, hidden colours and restored progress',()=>{
 const help=releases.find(([,id])=>id==='2026122405')[2]
 assert.match(help,/留白[\s\S]*第几层[\s\S]*手机[\s\S]*蓝图/)
 assert.match(help,/颜色或绿框位置被后层盖住[\s\S]*改选[\s\S]*进度和错色仍保留/)
})

test('the five-minute pattern can start from the summary or the log once the artwork is available',async()=>{
 const articles=articleTree('2026122011')
 for(const hash of ['','#updates']){
  const p=launch({articles,hash,ready:false}),{context,nodes}=p
  let started=0,arrive
  context.openMint=()=>{assert.ok(!p.popup.open);started++}
  context.ready=true;context.ART={}
  context.webRemainder=new Promise(resolve=>{arrive=resolve})
  p.document.other=false;p.document.fire('close')
  assert.ok(nodes.tryMint.hidden)
  context.catalog.set(context.mintID,{reference:'mint.png'})
  arrive();await context.webRemainder
  assert.equal(nodes.tryMint.hidden,false)
  if(!hash){
   const tips=nodes.releaseList.children[0].children.filter(c=>c.tag==='ul').flatMap(c=>c.children)
   assert.match(tips[0].body,/薄荷糖[\s\S]*238 颗[\s\S]*拼 7 颗/)
   assert.equal(tips.filter(t=>t.body.includes('薄荷糖')).length,1)
   assert.match(tips[0].body,/七步推荐拼法[\s\S]*横竖切换/)
   assert.ok(tips.length<=4&&nodes.tryFish&&nodes.tryPractice)
  }
  nodes.tryMint.onclick()
  assert.equal(started,1)
  nodes.openUpdates.onclick()
  assert.equal(nodes.tryMint.hidden,false)
  nodes.tryMint.onclick()
  assert.equal(started,2)
 }
})

test('a collection link waits for published charts and never consumes unread updates or selects a chart',async()=>{
 for(const [hash,num] of [['#lotr',''],['#lotr-02','02'],['#lotr-16x16','16x16'],['#lotr-176x220','176x220']]){
  const p=launch({hash,ready:false}),{context,document,nodes}=p
  const opened=[]
  let resolve
  context.studyBoard=a=>a?.study
  context.openShelf=(...args)=>opened.push(args)
  context.webRemainder=new Promise(r=>{resolve=r})
  context.ready=true;context.ART={id:'local'}
  document.other=false;document.fire('close')
  assert.equal(p.opens(),0)
  assert.equal(opened.length,0)
  context.catalog.set('lotr-02-rivendell@1',{study:true})
  const pending=context.webRemainder
  context.webRemainder=null
  resolve();await pending
  assert.deepEqual(opened,[['middleWorks',num]])
  assert.equal(context.ART.id,'local')
  assert.equal(p.history.replaced,'/BeadStudio/?keep=1')
  document.fire('close')
  assert.equal(p.opens(),0)
  assert.ok(nodes.openUpdates.classList.contains('unread'))
  assert.equal(p.window.localStorage.getItem(key),null)
  nodes.openUpdates.onclick()
  assert.equal(p.window.localStorage.getItem(key),current)
 }
})

test('missed artwork opens just the available new works, without selecting or marking older works',async()=>{
 const articles=articleTree('2026122016'),local=storage()
 local.setItem(key,'2026122013')
 const {context,nodes,document,popup}=launch({articles,local,ready:false})
 const ids=articles.flatMap(a=>a.items.flatMap(i=>i.buttons).map(b=>b.dataset.study).filter(Boolean))
 assert.equal(ids.length,4)
 const opened=[]
 context.openShelf=(...args)=>opened.push(args)
 context.studyBoard=art=>art?.boards[0]
 context.studyButton=()=>{}
 context.chartThumbnail=(art,b)=>b.name
 const add=id=>context.catalog.set(id,{id,defaultSize:1,boards:[{}, {name:id}]})
 let resolve
 context.webRemainder=new Promise(r=>{resolve=r})
 add(ids[0]);add(ids[3])
 context.ready=true;context.ART={}
 document.other=false;document.fire('close')
 const link=nodes.releaseList.children[0].children.find(el=>el.className==='recentArt')
 assert.ok(link.hidden)
 add(ids[2]);resolve();await context.webRemainder
 assert.ok(!link.hidden)
 assert.deepEqual(link.children,[ids[0],ids[2],'查看本次新增的 2 幅'])
 assert.equal(local.getItem(key),'2026122016')
 link.onclick()
 assert.ok(!popup.open)
 assert.equal(opened.length,1)
 assert.equal(opened[0][0],'recentWorks')
 assert.deepEqual([...opened[0][2]],[ids[0],ids[2]])
 assert.deepEqual(nodes.releaseList.children,articles)
 nodes.openUpdates.onclick()
 assert.equal(nodes.releaseList.querySelectorAll('button[data-study]').length,4)
})

test('the size-search release lists all unread designs once without displacing the main controls',()=>{
 const articles=articleTree('2026122037')
 const {context,nodes,document,popup,window}=launch({articles,ready:false})
 const ids=articles.flatMap(a=>a.items.flatMap(i=>i.buttons).map(b=>b.dataset.study).filter(Boolean))
 context.chartThumbnail=(a,b)=>b.name
 context.studyBoard=a=>a?.boards[0]
 context.studyButton=()=>{}
 for(const id of ids)context.catalog.set(id,{id,title:id,defaultSize:0,boards:[{name:id}]})
 context.ready=true;context.ART={};document.other=false;document.fire('close')
 const digest=nodes.releaseList.children[0]
 const items=digest.children.filter(c=>c.tag==='ul').flatMap(g=>g.children)
 assert.ok(items.length<=4)
 assert.match(items[0].body,/按尺寸挑图.*[\s\S]*16×16.*白树七星/)
 const file=items[0].body.match(/href="([^"]+\.pdf)" download/)[1]
 assert.ok(file.startsWith('图纸/'))
 assert.equal(fs.readFileSync(path.join(__dirname,'../docs',file)).subarray(0,5).toString('ascii'),'%PDF-')
 assert.ok(html.includes('id="shelfPrint" href="'+file+'" download hidden'))
 assert.equal(items.filter(i=>i.buttons.length).length,1)
 assert.ok(items.some(i=>i.body.includes('长行和长列')))
 const link=digest.children.find(c=>c.className==='recentArt')
 assert.deepEqual(link.children,[...ids.slice(0,3),'查看本次新增的 '+ids.length+' 幅'])
 popup.close()
 assert.ok(!launch({articles,local:window.localStorage}).popup.open)
 nodes.openUpdates.onclick()
 assert.deepEqual(nodes.releaseList.children,articles)
})

test('the whole-board update offers the existing cake without counting it as a new work',()=>{
 const articles=articleTree('2026123001'),local=storage()
 local.setItem(key,'2026122703')
 const {context,nodes,document,popup}=launch({articles,local,ready:false})
 const cake={id:'berry-pancake-tower',title:'莓酱松饼塔',boards:[{w:96,h:96}]}
 context.catalog.set(cake.id+'@1',cake)
 context.sizeID=b=>b.w+'x'+b.h
 let opened
 context.studyButton=(button,art,board,dialog)=>button.onclick=()=>{dialog.close();opened=board}
 context.ready=true;context.ART={};document.other=false;document.fire('close')
 const [start]=nodes.releaseList.querySelectorAll('button[data-edition]')
 assert.ok(popup.open && start && !start.hidden)
 assert.equal(nodes.releaseList.querySelectorAll('button[data-study]').length,0)
 start.onclick()
 assert.equal(opened,cake.boards[0])
 assert.equal(popup.open,false)
})

test('the halo badge opens from updates alongside editions without a painting button',()=>{
 const articles=articleTree('2026122703').slice(0,2),local=storage()
 local.setItem(key,'2026122701')
 const {context,nodes,document}=launch({articles,local,ready:false})
 const opened=[]
 context.sizeID=b=>b.w+'x'+b.h
 context.studyButton=(button,art,board)=>button.onclick=()=>opened.push(board.w)
 context.catalog.set('deepseek-abyssal-light@1',{title:'蓝鲸',boards:[{w:16,h:16},{w:48,h:48}]})
 context.catalog.set('christmas-fireplace-cat@1',{title:'炉火与猫',boards:[{w:80,h:100}]})
 context.ready=true;context.ART={};document.other=false;document.fire('close')
 nodes.openUpdates.onclick()
 const [whale,cat]=nodes.releaseList.querySelectorAll('button[data-edition]')
 assert.ok(!whale.hidden&&!cat.hidden&&!cat.more)
 whale.onclick();cat.onclick()
 assert.deepEqual(opened,[48,80])
})

test('a new edition opens that exact chart and its painting without counting another work',async()=>{
 const articles=articleTree('2026122039'),local=storage()
 local.setItem(key,'2026122038')
 const {context,nodes,document,popup}=launch({articles,local,ready:false})
 const hero={id:'lotr-01-aragorn',title:'阿拉贡',boards:[{w:48,h:60},{w:16,h:16}]}
 const fine={w:160,h:200},opened=[]
 context.catalog.set(hero.id+'@1',hero)
 context.studyBoard=art=>art?.boards[1]
 context.chartThumbnail=(art,board)=>board
 context.sizeID=b=>b.w+'x'+b.h
 context.studyButton=(button,art,board,dialog)=>button.onclick=()=>{dialog.close();opened.push(board)}
 context.viewPrint=art=>opened.push(art)
 let resolve
 context.webRemainder=new Promise(r=>{resolve=r})
 context.ready=true;context.ART={};document.other=false;document.fire('close')
 const editions=()=>nodes.releaseList.querySelectorAll('button[data-edition]')
 const [start]=editions()
 assert.ok(start.hidden&&start.more.hidden)
 assert.equal(nodes.releaseList.querySelectorAll('button[data-study]').length,0)
 hero.boards.push(fine);resolve();await context.webRemainder
 assert.ok(!start.hidden&&!start.more.hidden)
 start.more.onclick()
 assert.ok(popup.open&&opened[0]===hero)
 start.onclick()
 assert.ok(!popup.open&&opened[1]===fine)
 nodes.openUpdates.onclick()
 assert.notEqual(editions()[0],start)
 editions()[0].onclick()
 assert.equal(opened[2],fine)
})

test('a retouch replaces the original edition in the digest and keeps both dates in the log',()=>{
 const articles=articleTree('2026122040'),local=storage()
 local.setItem(key,'2026122038')
 const {context,nodes,document,popup}=launch({articles,local,ready:false})
 const fine={w:160,h:200},hero={title:'北境游侠',boards:[fine]}
 context.catalog.set('lotr-01-aragorn@1',hero)
 context.sizeID=b=>b.w+'x'+b.h
 context.studyBoard=()=>null
 context.studyButton=(button,art,board)=>{button.chart=board}
 context.ready=true;context.ART={};document.other=false;document.fire('close')
 const editions=()=>nodes.releaseList.querySelectorAll('button[data-edition]')
 assert.equal(editions().length,1)
 assert.equal(editions()[0].chart,fine)
 assert.equal(nodes.releaseList.querySelectorAll('button[data-study]').length,0)
 assert.ok(!nodes.releaseList.children[0].children.some(e=>e.className==='recentArt'))
 popup.close();nodes.openUpdates.onclick()
 assert.equal(editions().length,2)
})

test('the portrait notice opens Frodo’s full chart, independently of the ranger notice',()=>{
 const articles=articleTree('2026122041'),local=storage()
 local.setItem(key,'2026122039')
 const {context,nodes,document}=launch({articles,local,ready:false})
 const preview=require('../docs/preview.json'),{gunzipSync}=require('node:zlib')
 for(const file of Object.keys(preview).filter(f=>/指环王-(01|23)-/.test(f))){
  const art=JSON.parse(gunzipSync(Buffer.from(preview[file],'base64')))
  context.catalog.set(art.id+'@'+art.revision,art)
 }
 context.sizeID=b=>b.w+'x'+b.h
 context.studyButton=(button,art,board)=>button.onclick=()=>[art.id,context.sizeID(board)]
 context.ready=true;context.ART={};document.other=false;document.fire('close')
 const editions=nodes.releaseList.querySelectorAll('button[data-edition]')
 assert.equal(editions.length,2)
 assert.deepEqual(editions[0].onclick(),['lotr-23-frodo','160x200'])
 assert.deepEqual(editions[1].onclick(),['lotr-01-aragorn','160x200'])
 assert.equal(nodes.releaseList.querySelectorAll('button[data-study]').length,0)
})

test('the two redrawn ranger charts open separately and share a link to the painting',()=>{
 const articles=articleTree('2026122501'),local=storage()
 local.setItem(key,'2026122301')
 const {context,nodes,document}=launch({articles,local,ready:false})
 const hero=require('../docs/作品/指环王-01-阿拉贡.bead.json')
 context.catalog.set(hero.id+'@'+hero.revision,hero)
 context.sizeID=b=>b.w+'x'+b.h
 context.studyButton=(button,art,board)=>button.onclick=()=>board
 context.viewPrint=art=>art
 context.ready=true;context.ART={};document.other=false;document.fire('close')
 const editions=nodes.releaseList.querySelectorAll('button[data-edition]')
 assert.equal(editions.length,2)
 const [small,medium]=editions
 assert.equal(small.onclick(),hero.boards.find(b=>b.w===16))
 assert.equal(medium.onclick(),hero.boards[0])
 assert.equal(small.more,medium.more)
 assert.equal(medium.more.onclick(),hero)
 assert.equal(nodes.releaseList.querySelectorAll('button[data-study]').length,0)
})

test('the ranger release offers B2 first, then A2, without repeating the old medium notice',()=>{
 const articles=articleTree('2026122602'),local=storage()
 local.setItem(key,'2026122301')
 const {context,nodes,document}=launch({articles,local,ready:false})
 const hero=require('../docs/作品/指环王-01-阿拉贡.bead.json')
 context.catalog.set(hero.id+'@'+hero.revision,hero)
 context.sizeID=b=>b.w+'x'+b.h+(b.variant?'-'+b.variant:'')
 context.studyButton=(button,art,board)=>button.onclick=()=>board.name
 context.ready=true;context.ART={};document.other=false;document.fire('close')
 const editions=nodes.releaseList.querySelectorAll('button[data-edition]')
 assert.deepEqual(Array.from(editions,b=>b.onclick()),['B2 插画','A2 写实'])
})

test('one new work keeps its existing buttons without an extra gallery link',()=>{
 const articles=articleTree('2026122016'),local=storage()
 local.setItem(key,'2026122015')
 const {context,nodes,document}=launch({articles,local,ready:false})
 context.studyBoard=()=>null
 context.ready=true;context.ART={}
 document.other=false;document.fire('close')
 const digest=nodes.releaseList.children[0]
 assert.ok(!digest.children.some(el=>el.className==='recentArt'))
 assert.equal(nodes.releaseList.querySelectorAll('button[data-study]').length,1)
})

test('Middle-earth releases share one digest item and open the right study from the full log too',async()=>{
 const articles=articleTree(releases.find(([,id,body])=>body.includes('data-study='))[1])
 const {context,nodes,document,popup}=launch({articles,ready:false})
 const {gunzipSync}=require('node:zlib'),preview=require('../docs/preview.json')
 const expected=require('../docs/catalog.json').filter(f=>f.startsWith('作品/指环王-'))
  .reverse().map(f=>JSON.parse(gunzipSync(Buffer.from(preview[f],'base64'))).id+'@1')
 let resolve,started=[]
 context.webRemainder=new Promise(r=>{resolve=r})
 context.studyBoard=art=>art?.boards[1]||art?.boards[0]
 context.studyButton=(button,art,study,dialog)=>button.onclick=()=>{
  dialog.close();started.push(study)
 }
 context.ready=true;context.ART={}
 document.other=false;document.fire('close')
 const studies=()=>nodes.releaseList.querySelectorAll('button[data-study]')
 const [first]=studies()
 assert.equal(studies().length,1)
 assert.ok(first.hidden)
 const opened=[]
 context.openShelf=(...args)=>opened.push(args)
 context.collectionNumber=a=>a.id.slice(5,7)
 context.chartThumbnail=(art,b)=>b.name
 for(const id of expected)context.catalog.set(id,{id,defaultSize:2,boards:[{name:'standard',w:48,h:60},id,{name:'detail',w:160,h:200}]})
 resolve();await context.webRemainder
 assert.equal(first.hidden,false)
 assert.ok(first.more&&!first.more.hidden)
 assert.equal(first.more.icon,'detail')
 assert.equal(first.more.label,'看插画 · 选尺寸')
 first.onclick()
 assert.ok(!popup.open)
 assert.deepEqual(started,[expected[0]])
 nodes.openUpdates.onclick()
 assert.deepEqual(studies().map(s=>s.dataset.study),expected)
 assert.notEqual(first,studies()[0])
 studies().at(-1).onclick()
 assert.deepEqual(started,[expected[0],'lotr-01-aragorn@1'])
 nodes.openUpdates.onclick()
 studies()[0].more.onclick()
 assert.ok(!popup.open)
 assert.deepEqual(opened,[['middleWorks',expected[0].slice(5,7)]])
 assert.equal(started.length,2)
 const main={name:'主图',w:96,h:120}
 context.catalog.get(expected[0]).boards=[main]
 nodes.openUpdates.onclick()
 assert.equal(studies()[0].more.label,'在作品库查看')
 studies()[0].onclick()
 assert.equal(started.at(-1),main)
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
