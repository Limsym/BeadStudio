const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const {gunzipSync}=require('node:zlib')
const catalog=require('../docs/catalog.json'),preview=require('../docs/preview.json')
const source=fs.readFileSync(path.join(__dirname,'../docs/程序/completion.js'),'utf8')
const {completionLines,completionLine}=vm.runInNewContext(source+'\n;({completionLines,completionLine})')

test('every published work has its own greeting and every size override has a matching board',()=>{
 const keys=new Set(),lines=new Set()
 for(const file of catalog){
  const {id,boards}=JSON.parse(gunzipSync(Buffer.from(preview[file],'base64')))
  assert.ok(completionLines.has(id),file+' 缺少完工祝贺语')
  keys.add(id)
  for(const {w,h,variant} of boards){
   const size=w+'x'+h+(variant?'-'+variant:''),key=id+'/'+size
   keys.add(key)
   assert.equal(completionLine(id,size),completionLines.get(key)??completionLines.get(id))
  }
 }
 for(const [key,line] of completionLines){
  assert.ok(keys.has(key),'祝贺语找不到对应图纸 '+key)
  assert.ok(line.trim()&&!lines.has(line.trim()),key+' 祝贺语为空或与其他作品重复')
  lines.add(line.trim())
 }
 const fallback=completionLine('personal-picture','17x14')
 assert.ok(fallback.trim()&&!lines.has(fallback))
})
