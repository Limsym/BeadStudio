// The primary design keeps its original save key, even after adding a sibling.
const dimensions=b=>b.w+'x'+b.h
const sizeID=b=>dimensions(b)+(b.variant?'-'+b.variant:''), identity=a=>a.id+'@'+a.revision

// Both the optional folder shortcut and personal artwork live in IndexedDB.
// A blocked upgrade must not hold the start screen open. Ignore late success
// after a rejection, especially for a write the user was told had failed.
function localRecord(database,table,write,request){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open(database,1)
  let blocked=false
  open.onblocked=()=>{
   blocked=true
   reject(Error('本机作品库暂时被占用。请关闭其他工坊页面后重试。'))
  }
  open.onupgradeneeded=()=>{
   if(blocked)open.transaction.abort()
   else open.result.createObjectStore(table)
  }
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
   const db=open.result
   if(blocked){db.close();return}
   db.onversionchange=()=>db.close()
   try{
    const tx=db.transaction(table,write?'readwrite':'readonly')
    const result=request(tx.objectStore(table))
    tx.oncomplete=()=>{db.close();resolve(result.result)}
    tx.onabort=()=>{db.close();reject(tx.error)}
   }catch(e){db.close();reject(e)}
  }
 })
}
// Personal charts include both image conversions and imported artwork packs.
// Remember their provenance without adding fields to the published format.
const personalCharts=new WeakSet()
async function userArt(a){
 const data=await localRecord('BeadStudioBrowserArtV1','art',!!a,store=>a?store.add(a,identity(a)):store.getAll())
 if(a)personalCharts.add(a)
 else for(const chart of data)if(chart&&typeof chart==='object')personalCharts.add(chart)
 return data
}

// Only original charts and the maker's own pictures are offered as levels.
// The two apps use this key for navigation, never as a shared progress record.
const antCharts=new Map([
 ['orange-cat-nap','作品/橘猫-团子打盹.bead.json'],
 ['lighthouse-after-rain','作品/雨后灯塔.bead.json']
])
const chartKey=(art,board)=>identity(art)+'/'+sizeID(board)
const playableChart=(art,board)=>(antCharts.has(art.id)||personalCharts.has(art))&&Math.max(board.w,board.h)<=48

// The build uses the same allowlist as the two web entry points.
if(typeof module!=='undefined'&&module.exports)module.exports={antCharts}
