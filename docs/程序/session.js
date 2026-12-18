const format='bead-library-1',rw={mode:'readwrite'},linker=$('linker'),where=location.pathname
let handle=null,previous=null,lastText='',pending='',busy=false,loading=true,ready=false,initing=false
function statusFile(state,title){
 $('disk').dataset.state=state;$('disk').textContent=title
 $('saved').textContent=state==='ok'?'文件已保存':state==='bad'?'未写入':'保存中…'
}

function encodeBook(){return JSON.stringify(book)}
function decodeBook(text){
 const value=JSON.parse(text.replace(/^\uFEFF/,''))
 if(value.format!==format||typeof value.active!=='string'||!value.works||typeof value.works!=='object'||Array.isArray(value.works))throw Error('工坊进度格式不符。')
 return value
}
async function remember(h){
 return new Promise((resolve,reject)=>{
  let open=indexedDB.open('BeadStudioDirectoryV1',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('links')
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
   let db=open.result
   try{let tx=db.transaction('links',h?'readwrite':'readonly'),s=tx.objectStore('links'),req=h?s.put(h,where):s.get(where)
   tx.oncomplete=()=>{resolve(req.result);db.close()};tx.onabort=()=>{reject(tx.error);db.close()}}
   catch(e){db.close();reject(e)}
  }
 })
}
function tell(msg){$('message').textContent=msg}
function save(viewOnly=false){
 clearTimeout(viewTimer);viewTimer=0
 const previousMarks=snapshots[key]?.placed
 if(viewOnly&&snapshots[key])snapshots[key].workspace=workspace()
 else snapshots[key]=snapshot()
 book.active=workID;book.works[workID]={current:key,boards:snapshots}
 if(loading)return
 if(online){
  const changed=previousMarks===undefined?filled.some(Boolean):previousMarks!==snapshots[key].placed
  saveWeb(changed);return
 }
 if(!handle)return
 pending=encodeBook()
 statusFile('busy','正在写入…')
 flush()
}
async function readFile(f){
 let a=await f.getFile()
 if(a.size>64000000||a.size<32)throw Error('文件大小异常，未修改。请重新选择工坊文件夹。')
 return await a.text()
}
let lastError=''
async function flush(){
 if(busy||!handle)return
 busy=true
 try{
  while(pending){
   let data=pending
   if(data!==lastText){
    await navigator.locks.request('bead-book-write',async()=>{
      let now=await readFile(handle)
      if(now!==lastText&&now!==data)throw Error('磁盘进度已被别处修改。已停止写入，以免覆盖。请先用「存档与导出」备份当前尺寸，再重新打开网页。')
      if(now!==data){
       let stream=await handle.createWritable({mode:'exclusive'})
       try{
        if(await readFile(handle)!==now)throw Error('文件已更新，请先备份当前尺寸，再重新打开网页。')
        await stream.write(data);await stream.close()
       }catch(e){try{await stream.abort()}catch{}throw e}
       if(await readFile(handle)!==data)throw Error('写入后校验未通过，暂时不要复制文件夹。')
      }
    })
    lastText=data
   }
   if(data===pending)pending=''
  }
  lastError='';statusFile('ok','✓ 已写入文件')
 }catch(e){
  lastError=e.message&&/[\u4e00-\u9fff]/.test(e.message)?e.message:'写入未完成，请检查文件是否被移动、锁定或失去权限。点上方按钮重试，或先导出单尺寸备份。'
  statusFile('bad','未保存 · 重试');note('未写入文件，请点顶部重试')
 }finally{busy=false}
}
function showLink(){
 if(!linker.open)linker.showModal()
 $('back').hidden=!ready
 $('choose').hidden=!previous||ready
 $('attach').hidden=false
 $('attach').textContent=ready?'重试写入':previous?'继续上次的工坊':'选择工坊文件夹'
}
async function connect(f,auto=false){
 let permission=await f.queryPermission(rw)
 if(permission!=='granted'){
  if(auto){showLink();return}
  previous=f
  showLink();$('attach').textContent='允许保存到 '+f.name
  if(!navigator.userActivation.isActive){tell('已选中工坊文件夹，请点击下方按钮授权写入。');return}
  if(await f.requestPermission(rw)!=='granted')throw Error('需要允许修改工坊文件夹，才能自动保存。')
 }

 const works=await f.getDirectoryHandle('作品')
 let file
 try{file=await f.getFileHandle('进度.json')}catch(e){
  if(e.name!=='NotFoundError')throw e
  await f.getFileHandle('index.html')
  file=await f.getFileHandle('进度.json',{create:true})
  if((await file.getFile()).size===0){
   let stream=await file.createWritable({mode:'exclusive'})
   await stream.write(JSON.stringify({format,active:'',works:{}}));await stream.close()
  }
 }
 const text=await readFile(file),state=decodeBook(text),contents=await scan(works,state)
 handle=file;previous=rootDir=f;shelfDir=works;lastText=text;loading=true;catalog=contents;book=state
 let active=catalog.get(book.active)||catalog.values().next().value
 if(active)selectWork(active)
 loading=false;ready=true;document.body.classList.add('connected')
 remember(f).catch(()=>{})
 statusFile('ok','✓ 已写入文件');linker.close()
 if($('warning').textContent)note('部分作品未加载，请查看作品库')
 if(!active){tiles();$('shelf').showModal();return}
 $('layers').children[st-1].scrollIntoView({block:'nearest',inline:'nearest'})
}
async function openFile(other=false){
 if(initing)return
 initing=true;tell('')
 try{
  if(ready){
   if(await rootDir.requestPermission(rw)==='granted'){await flush();if(!pending)linker.close();else tell(lastError)}
   else tell('未取得保存权限，请先备份当前尺寸。')
   return
  }
  let f=other?null:previous
  if(!f){
   f=await window.showDirectoryPicker({id:'bead-studio',mode:'readwrite'})
  }
  await connect(f)
 }catch(e){if(e.name!=='AbortError')tell(/[\u4e00-\u9fff]/.test(e.message)?e.message:'无法连接，请选择同时含有「作品」目录和进度.json 的拼豆工坊文件夹。')}
 finally{initing=false}
}
$('attach').onclick=()=>openFile()
$('choose').onclick=()=>openFile(true)
$('back').onclick=()=>linker.close()
linker.oncancel=e=>{if(!ready)e.preventDefault()}
$('disk').onclick=()=>{
 if(pending&&!busy){showLink();tell(lastError);return}
 note(busy?'请等写入完成再复制':'已保存到 '+handle.name+'，可以复制整个文件夹')
}
window.addEventListener('beforeunload',e=>{if(pending||busy||webDirty){e.preventDefault();e.returnValue=true}})
async function acceptDrop(e){
 e.preventDefault()
 linker.classList.remove('over')
 if(online||ready||initing||!e.dataTransfer.items.length)return
 let item=e.dataTransfer.items[0]
 if(item.kind!=='file'||!item.getAsFileSystemHandle){tell('请点下方按钮选择工坊文件夹。');return}
 initing=true
 try{
 let f=await item.getAsFileSystemHandle()
 if(!f||f.kind!=='directory')throw Error('请选择目录')
 await f.getDirectoryHandle('作品')
 previous=f;showLink()
 if(await f.queryPermission(rw)==='granted')await connect(f,true)
 else{$('attach').textContent='允许保存到 '+f.name;tell('');$('linkdesc').textContent='已找到工坊，点击下方按钮允许读取作品和保存进度。'}
 }catch{tell('请拖入包含「作品」目录和进度.json 的拼豆工坊文件夹。')}finally{initing=false}
}
window.addEventListener('dragover',e=>{e.preventDefault();if(!ready)linker.classList.add('over')})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)linker.classList.remove('over')})
window.addEventListener('drop',acceptDrop)
async function begin(){
 new ResizeObserver(bounds).observe($('work'))
 if(online){await webStart();return}
 showLink();statusFile('busy','等待连接')
 if(!window.showDirectoryPicker||!navigator.locks){
  $('attach').hidden=true;tell('这个浏览器不能直接写入文件，请用桌面版 Edge 或 Chrome 打开此 HTML。');return
 }
 $('attach').disabled=true
 try{
  previous=await remember().catch(()=>null)
  if(previous)await connect(previous,true)
 }catch{previous=null;tell('上次的工坊文件夹不可用，请重新选择。')}
 finally{$('attach').disabled=false;if(!ready)showLink()}
}
begin()
