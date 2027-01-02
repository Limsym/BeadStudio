const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const read=name=>fs.readFileSync(path.resolve(__dirname,'../docs',name),'utf8')
const works=vm.runInNewContext(read('shelf.js')+'\n;gardenShelf.works')

// Use the production listing and event handlers, isolating only the DOM and
// the network boundary. No user storage or online connections are required.
function fixture(rows=works){
 const elements=new Map(),calls=[],opened=[],noop=()=>{}
 function node(){
  return {hidden:false,dataset:{},classList:{add:noop,toggle:noop},children:[],addEventListener:noop,
   getContext:()=>({fillRect:noop,drawImage:noop}),setAttribute:noop,
   append(...children){
    for(const child of children)child.remove=()=>this.children.splice(this.children.indexOf(child),1)
    this.children.push(...children)
   },
   replaceChildren(...children){this.children=[];this.append(...children)},
   get lastChild(){return this.children.at(-1)},get firstChild(){return this.children[0]},
   showModal(){this.open=true},close(){this.open=false;this.onclose?.()}
  }
 }
 const $=id=>{
  if(!elements.has(id))elements.set(id,node())
  return elements.get(id)
 }
 const context=vm.createContext({
  $,document:{createElement:node},make:node,Image:class{},rows,
  mintID:'miku-mint@1',online:true,ART:null,ready:true,op:false,touches:new Set(),
  navigating:null,loadShelfArt:null,workID:'',mode:0,clearPicture:noop,
  fmt:String,BeadCore:require("../docs/程序/bead-core.js"),savedProgress:saved=>saved||{placed:0,correct:0},isPicture:()=>false,trimmedSaved:()=>false,wholeByDefault:()=>true,editionName:()=>false,
  ensureArtwork(art){return new Promise((resolve,reject)=>calls.push({art,resolve,reject}))},
  selectWork(art,size){opened.push([art.id,size])}
 })
 const run=s=>vm.runInContext(s,context)
 run(read('程序/art-store.js')+'\n;'+read('程序/library.js'))
 run('book={works:{}};catalog=new Map(rows.map(a=>[identity(a),a]));openShelf()')
 return {run,$,calls,opened,list:$('catalog'),query(text){$('shelfQuery').value=text;$('shelfQuery').oninput()}}
}

test('the full catalogue is searchable before fetching any board, including same-size variants',async()=>{
 const {list,query,calls,$,opened}=fixture()
 query('圣诞')
 assert.equal($('shelfMatches').textContent,'找到 4 幅')
 query('48×60')
 const pair=list.children.find(node=>node.dataset.number==='01')
 assert.equal(pair.hidden,false)
 assert.equal(calls.length,0)
 const click=pair.children[1].onclick()
 assert.equal(calls.length,1)
 assert.ok($('shelf').open)
 calls[0].resolve(calls[0].art)
 await click
 assert.deepEqual(opened,[['lotr-01-aragorn','48x60-a2']])
 assert.equal($('shelf').open,false)
})

test('failed requests can be retried and late responses cannot steal focus',async()=>{
 const firstWork=works.find(a=>a.id==='miku-mint')
 const secondWork=works.find(a=>a.id==='lotr-01-aragorn')
 const firstID=firstWork.id+'@'+firstWork.revision,secondID=secondWork.id+'@'+secondWork.revision
 // Keep this race test on the paginated path even if the real catalogue shrinks.
 const fillers=Array.from({length:47},(_,i)=>({...firstWork,id:'retry-filler-'+i}))
 const {list,calls,opened,$,run}=fixture([firstWork,secondWork,...fillers])
 assert.match(list.lastChild.textContent,/查看更多/)
 function workCard(id){
  const entry=list.children.find(node=>node.dataset.work===id)
  assert.ok(entry,'rendered work '+id)
  return entry.className==='collectionPair'?entry.firstChild:entry
 }
 const button=workCard(firstID)
 const first=button.onclick()
 calls[0].reject(Error('offline'))
 await first
 assert.ok($('shelf').open)
 assert.match(button.firstChild.lastChild.textContent,/重试/)
 const retry=button.onclick()
 const next=workCard(secondID).onclick()
 assert.deepEqual(calls.map(({art})=>art.id),[firstWork.id,firstWork.id,secondWork.id])
 calls[1].resolve(calls[1].art)
 await retry
 assert.deepEqual(opened,[])
 $('shelf').close()
 run('openShelf()')
 calls[2].resolve(calls[2].art)
 await next
 assert.deepEqual(opened,[])
 const last=workCard(firstID).onclick()
 calls[3].resolve(calls[3].art)
 await last
 assert.deepEqual(opened,[[firstWork.id,'17x14']])
})

test('pagination starts at 49 work families, with search on both sides of the boundary',()=>{
 const source=works.find(a=>a.id==='christmas-eve-door')
 for(const count of [48,49]){
  const rows=Array.from({length:count},(_,i)=>({...source,id:'boundary-'+i}))
  const {list,query,calls,$}=fixture(rows)
  assert.equal($('allWorks').textContent,'全部 '+count)
  assert.equal(list.children.filter(node=>node.dataset.work).length,count===48?48:24)
  assert.equal(list.children.length,count===48?48:25)
  query('boundary-'+(count-1))
  const visible=list.children.filter(node=>node.dataset.work&&!node.hidden)
  assert.deepEqual(visible.map(node=>node.dataset.work),['boundary-'+(count-1)+'@1'])
  assert.equal(visible[0].hidden,false)
  assert.equal(calls.length,0)
 }
})

test('1,000 entries initially create only a page of cards, while search can still find the last work',()=>{
 const source=works.find(a=>a.id==='christmas-eve-door')
 const rows=Array.from({length:1000},(_,i)=>({...source,title:'图纸 '+i,id:'trial-'+i}))
 const {list,query,calls,$}=fixture(rows)
 assert.equal(list.children.length,25)
 assert.equal($('allWorks').textContent,'全部 1000')
 list.lastChild.onclick()
 assert.equal(list.children.length,49)
 query('trial-999')
 assert.equal(list.children.length,1)
 assert.equal(list.firstChild.dataset.work,'trial-999@1')
 assert.equal(calls.length,0)
})

test('generic artwork tags are indexed and clickable before a board is fetched',()=>{
 const {list,query,calls,$,run}=fixture()
 const initial=list.children.filter(n=>!n.hidden).length,tagged=works.filter(a=>a.tags?.includes('临摹'))
 assert.equal(tagged.length,5)
 assert.ok(tagged.every(a=>a.series==='日系少女'))
 query('临摹')
 assert.equal($('shelfMatches').textContent,'找到 5 幅')
 assert.equal(list.children.filter(n=>!n.hidden).length,5)
 const card=list.children.find(n=>!n.hidden)
 const labels=card.children.find(n=>n.className==='artTags')
 assert.equal(labels.children[0].textContent,'临摹')
 let stopped=false
 labels.children[0].onclick({stopPropagation(){stopped=true}})
 assert.ok(stopped)
 assert.equal($('shelfQuery').value,'')
 assert.equal($('clearShelfTag').textContent,'临摹 ×')
 assert.equal($('shelfMatches').textContent,'找到 5 幅')
 assert.ok(list.children.filter(n=>!n.hidden).every(n=>JSON.parse(n.dataset.tags).includes('临摹')))
 query('白发')
 assert.equal($('shelfMatches').textContent,'找到 1 幅')
 query('初音')
 assert.equal($('shelfMatches').textContent,'找到 0 幅')
 assert.ok(!$('shelfEmpty').hidden)
 $('showEveryWork').onclick()
 assert.ok($('clearShelfTag').hidden)
 assert.equal(list.children.filter(n=>!n.hidden).length,initial)
 query('临摹')
 list.children.find(n=>!n.hidden).children.find(n=>n.className==='artTags').children[0].onclick()
 $('clearShelfTag').onclick()
 assert.ok($('clearShelfTag').hidden)
 assert.equal(list.children.filter(n=>!n.hidden).length,initial)
 assert.equal(calls.length,0)
 assert.ok(run("validArtTags(undefined)&&validArtTags([])&&validArtTags(['临摹','人物'])"))
 assert.ok(run("!validArtTags('临摹')&&!validArtTags([' 临摹'])&&!validArtTags(['临摹','临摹'])"))
})

test('tag filtering works across paginated catalogues and uses exact tag labels',()=>{
 const base=works.find(a=>a.id==='christmas-eve-door')
 const rows=Array.from({length:100},(_,i)=>({...base,id:'tag-trial-'+i,tags:i===99?['临摹']:i===0?['临摹','练习']:i===1?['临摹笔记']:undefined}))
 const {list,query,calls,$}=fixture(rows)
 query('临摹')
 assert.equal($('shelfMatches').textContent,'找到 3 幅')
 list.children[0].children.find(n=>n.className==='artTags').children[0].onclick()
 assert.equal($('shelfMatches').textContent,'找到 2 幅')
 assert.deepEqual(list.children.map(n=>n.dataset.work),['tag-trial-0@1','tag-trial-99@1'])
 assert.equal(calls.length,0)
})

test('published series navigation counts family roots and groups independent works without renaming them',()=>{
 const {list,$,query,run,calls}=fixture()
 const buttons=$('seriesChoices').children
 const roots=works.filter(a=>a.id!=='garden-green-door'||!works.some(parent=>parent.id==='lotr-04-shire'))
 const expected=new Map()
 for(const a of roots){
  const group=a.collection||a.series||'我的图片'
  expected.set(group,(expected.get(group)||0)+1)
 }
 assert.equal($('allWorks').textContent,'全部 '+roots.length)
 assert.equal($('middleWorks').textContent,'指环王 '+expected.get('指环王'))
 assert.equal(buttons.length,expected.size-1)
 for(const b of buttons)assert.equal(b.textContent,b.dataset.series+' '+expected.get(b.dataset.series))
 assert.ok(buttons.some(b=>b.dataset.series==='独立作品'))
 const group=name=>buttons.find(b=>b.dataset.series===name).onclick()
 const visible=()=>list.children.filter(n=>!n.hidden)
 group('独立作品')
 assert.ok(visible().every(n=>n.dataset.collection==='独立作品'))
 for(const id of ['deepseek-abyssal-light@1','lighthouse-after-rain@1','orange-cat-nap@1'])
  assert.ok(visible().some(n=>n.dataset.work===id))
 query('DeepSeek')
 assert.ok(visible().some(n=>n.dataset.work==='deepseek-abyssal-light@1'))
 assert.equal(run("catalog.get('deepseek-abyssal-light@1').series"),'DeepSeek')
 query('独立作品')
 assert.ok(visible().every(n=>n.dataset.collection==='独立作品'))
 $('showEveryWork').onclick()
 query('绿门')
 assert.deepEqual(visible().map(n=>n.dataset.work),['lotr-04-shire@1'])
 assert.equal(calls.length,0)
})

test('series, progress, exact tag and search can be combined independently',()=>{
 const tagged=works.filter(a=>a.series==='日系少女'&&a.tags?.includes('临摹'))
 const muffins=works.filter(a=>a.series==='草莓松饼')
 const rows=[...tagged,...muffins]
 const {list,$,query,run,calls}=fixture(rows)
 const group=name=>$('seriesChoices').children.find(b=>b.dataset.series===name).onclick()
 const visible=()=>list.children.filter(n=>!n.hidden)
 const started=tagged.find(a=>a.title.includes('白发'))
 run('a=>{book.works[identity(a)]={boards:{[sizeID(a.boards[0])]:{placed:1,correct:1}}};tiles()}')(started)
 group('日系少女')
 assert.equal(visible().length,tagged.length)
 assert.equal($('startedWorks').textContent,'有进度 1')
 const before=run('JSON.stringify(book)')
 $('startedWorks').onclick()
 assert.deepEqual(visible().map(n=>n.dataset.work),[started.id+'@'+started.revision])
 query('白发')
 const label=visible()[0].children.find(n=>n.className==='artTags').children[0]
 label.onclick()
 assert.equal($('shelfQuery').value,'白发')
 assert.equal($('clearShelfTag').textContent,'临摹 ×')
 assert.equal(run('shelfGroup'),'series:日系少女')
 assert.equal(run('shelfStarted'),true)
 group('草莓松饼')
 assert.equal($('startedWorks').textContent,'有进度 0')
 assert.equal($('startedWorks').disabled,false)
 assert.equal(visible().length,0)
 assert.equal($('shelfMatches').textContent,'找到 0 幅')
 $('startedWorks').onclick()
 $('clearShelfTag').onclick()
 assert.equal($('shelfQuery').value,'白发')
 assert.equal(visible().length,0)
 query('')
 assert.equal(visible().length,muffins.length)
 $('allWorks').onclick()
 $('shelfTagSelect').value='临摹'
 $('shelfTagSelect').onchange()
 assert.equal(visible().length,tagged.length)
 $('showEveryWork').onclick()
 assert.equal(visible().length,rows.length)
 assert.equal(run('JSON.stringify(book)'),before)
 assert.equal(calls.length,0)
})

test('new series and tags are discovered automatically on a paginated shelf; missing series has a fallback',()=>{
 const base=works.find(a=>a.id==='christmas-eve-door')
 const rows=Array.from({length:100},(_,i)=>({...base,id:'series-test-'+i,series:i===99?'新系列':i===98?undefined:'另一系列',tags:i>=98?['试验']:undefined}))
 const {list,$,run,calls}=fixture(rows)
 assert.deepEqual($('seriesChoices').children.map(b=>b.textContent),['另一系列 98','新系列 1','我的图片 1'])
 $('seriesChoices').children[1].onclick()
 assert.deepEqual(list.children.map(n=>n.dataset.work),['series-test-99@1'])
 $('shelfTagSelect').value='试验';$('shelfTagSelect').onchange()
 assert.equal(list.children.length,1)
 $('allWorks').onclick()
 assert.equal(list.children.length,2)
 $('clearShelfTag').onclick()
 assert.equal(list.children.length,25)
 assert.ok(run("validArtCollection(undefined)&&validArtCollection('独立作品')&&!validArtCollection('  ')&&!validArtCollection(123)"))
 assert.equal(calls.length,0)
})
