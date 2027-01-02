// The primary design keeps its original save key, even after adding a sibling.
const dimensions=b=>b.w+'x'+b.h
const sizeID=b=>dimensions(b)+(b.variant?'-'+b.variant:''), identity=a=>a.id+'@'+a.revision

// Optional artwork-level labels must not alter the identity or any save key.
function validArtTags(tags){
 return tags===undefined||Array.isArray(tags)&&tags.length<=12&&
  tags.every(t=>typeof t==='string'&&t.length>0&&t.length<=24&&t===t.trim()&&t.normalize('NFKC')===t)&&
  new Set(tags).size===tags.length
}

// A shelf collection is optional display metadata, never part of identity.
const validArtCollection=value=>value===undefined||typeof value==='string'&&value.length>0&&value.length<=48&&value===value.trim()&&value.normalize('NFKC')===value

// Both the optional folder shortcut and personal artwork live in IndexedDB.
// A blocked upgrade must not hold the start screen open. Ignore late success
// after a rejection, especially for a write the user was told had failed.
function localRecord(database,table,write,request){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open(database,1)
  let blocked=false
  open.onblocked=()=>{
   blocked=true
   reject(Error('本机作品库暂时被占用。请关闭其他像素花园页面后重试。'))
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
function userArt(a){
 return localRecord('BeadStudioBrowserArtV1','art',!!a,store=>a?store.add(a,identity(a)):store.getAll())
}

// Eligibility belongs to an individual board, not to the work or its cover.
const chartKey=(art,board)=>identity(art)+'/'+sizeID(board)
const antTiers=['入门','休闲','进阶','挑战','高手','大师','史诗']
function antDifficulty(board){
 const edge=Math.max(board.w,board.h)
 if(board.transparent===true)return null
 if(![board.w,board.h].every(n=>Number.isInteger(n)&&n>=8&&n<=224))return null
 return antTiers[[16,24,32,48,96,160,224].findIndex(n=>edge<=n)]
}
const playableChart=board=>antDifficulty(board)!==null
// Keep the existing per-edition saves, including retouches with unchanged revisions.
const antPattern=cells=>cells.reduce((n,c)=>Math.imul(n^c,16777619),2166136261)>>>0
const antFile=key=>key.replace('/','-')+'.json'
if(typeof module!=='undefined'&&module.exports)
 module.exports={identity,validArtTags,validArtCollection,chartKey,antTiers,antDifficulty,playableChart,antPattern,antFile}
