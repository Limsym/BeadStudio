const test=require('node:test'),assert=require('node:assert/strict')
const lib=require('../docs/程序/physical-scheme-library.js')
const a=['H1','B8'],b=['H2','B9']
function fixture(){
 const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}
 const scope={storage,version:'mard-v1',work:'door@1',board:'43x43',signature:'exact',paletteLength:2,validCodes:['H1','B8','H2','B9']}
 return {store,storage,scope,book:lib.open(scope)}
}
test('old active mapping is copied once, including when collection becomes empty',()=>{
 const {store,scope,book}=fixture(),legacy={version:scope.version,signature:scope.signature,codes:a.slice()}
 store.set('active',JSON.stringify(legacy));store.set('progress','original')
 const first=book.initialize(legacy);assert.equal(book.initialize(legacy),null)
 book.remove(first.id);assert.equal(book.initialize(legacy),null)
 assert.deepEqual(lib.open(scope).list(),[])
 assert.equal(store.get('active'),JSON.stringify(legacy));assert.equal(store.get('progress'),'original')
})
test('named snapshots stay independent when copied, renamed and edited',()=>{
 const {scope,book}=fixture(),first=book.add('深绿',a),second=book.add('亮绿',b),copy=book.copy(second.id,'备用')
 book.rename(copy.id,'另一场');book.remove(second.id)
 const reopened=lib.open(scope)
 assert.deepEqual(reopened.list().map(s=>s.name),['深绿','另一场'])
 const draft=reopened.get(copy.id);draft.codes[0]='H1'
 assert.deepEqual(reopened.get(copy.id).codes,b);assert.deepEqual(reopened.get(first.id).codes,a)
})
test('separate works, board sizes and versions; invalid records and names never overwrite a collection',()=>{
 const {store,scope,book}=fixture();book.add('原方案',a);const before=store.get(book.key)
 assert.throws(()=>book.add('原方案',b));assert.throws(()=>book.add('',b));assert.throws(()=>book.add('无效色',['H1','NO']))
 assert.throws(()=>lib.open({...scope,signature:'changed'}).add('错误',a))
 for(const difference of [{work:'another@1'},{board:'64x64'},{version:'new'}]){
  const alternate=lib.open({...scope,...difference});assert.deepEqual(alternate.list(),[]);alternate.add('备用',b)
 }
 assert.equal(store.get(book.key),before)
 const broken=lib.open({...scope,storage:{getItem:()=>'{invalid',setItem:()=>assert.fail('must not replace invalid data')}})
 assert.throws(()=>broken.add('新方案',b))
})
test('quota failures preserve previous records',()=>{
 const {store,scope,book}=fixture();book.add('原方案',a);const before=store.get(book.key)
 const full=lib.open({...scope,storage:{getItem:k=>store.get(k)??null,setItem:()=>{throw Error('quota')}}})
 assert.throws(()=>full.add('新方案',b));assert.equal(store.get(book.key),before)
})
