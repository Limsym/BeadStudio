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
  return {dataset:{},classList:{add:noop,toggle:noop},children:[],addEventListener:noop,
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
  fmt:String,isPicture:()=>false,trimmedSaved:()=>false,wholeByDefault:()=>true,editionName:()=>false,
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
 const {list,calls,opened,$,run}=fixture()
 const cards=()=>list.children.filter(node=>node.onclick)
 const button=cards()[0]
 const first=button.onclick()
 calls[0].reject(Error('offline'))
 await first
 assert.ok($('shelf').open)
 assert.match(button.firstChild.lastChild.textContent,/重试/)
 const retry=button.onclick()
 const next=cards()[1].onclick()
 calls[1].resolve(calls[1].art)
 await retry
 assert.deepEqual(opened,[])
 $('shelf').close()
 run('openShelf()')
 calls[2].resolve(calls[2].art)
 await next
 assert.deepEqual(opened,[])
 const last=cards()[0].onclick()
 calls[3].resolve(calls[3].art)
 await last
 assert.equal(opened.length,1)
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
