const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto')
const ctx=vm.createContext({colorBytes:p=>p.map(c=>c[2].match(/../g).map(s=>parseInt(s,16)))})
for(const name of ['physical-colors','physical-optimizer'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../docs/程序',name+'.js'),'utf8'),ctx)
const opt=vm.runInContext('PhysicalOptimizer',ctx),codes=new Set(vm.runInContext('PhysicalColorLibrary.colors.map(c=>c[0])',ctx))
const plain=v=>JSON.parse(JSON.stringify(v))
const fixtures=[
 ['袋底洞-绿门',43,43,2,'e8215bacec702f33439c5de770972f69d63e0eabe2909b931055a01ae4e14333'],
 ['指环王-03-甘道夫',48,60,3,'7e647f3a9530993243e63dfdbab6559ff9ce701e6c9820854044651f67a357a1'],
 ['指环王-02-瑞文戴尔',160,200,2,'7372dee9b1eaa8a2756dbbee68bf071adbb5f0b23528bd75d9cc1b5355e5ef1a'],
 ['初音未来-海边末班车',64,96,2,'7cf928f1e91da43417f1ba109e02dbc0ecb86f9e25e3cedbbd0f79eea5b7e133']
]
for(const [name,w,h,count,sha] of fixtures)test('approved candidate mapping: '+name,()=>{
 const art=require('../docs/作品/'+name+'.bead.json'),board=art.boards.find(b=>b.w===w&&b.h===h)
 const grid=new Uint8Array(w*h).fill(255)
 for(const layer of board.layers)Buffer.from(layer,'base64').forEach((c,i)=>{if(c!==255)grid[i]=c})
 const before=grid.slice(),original=JSON.stringify(art.palette),indices=[...new Set(grid)].filter(c=>c!==255).sort((a,b)=>a-b)
 const picks=opt.recommendations(art.palette,grid,w,h)
 assert.equal(picks.length,count)
 assert.ok(picks.every(p=>p.codes.length===art.palette.length&&p.codes.every(c=>codes.has(c))))
 assert.equal(crypto.createHash('sha256').update(JSON.stringify(picks.map(p=>indices.map(i=>p.codes[i])))).digest('hex'),sha)
 assert.deepEqual(grid,before);assert.equal(JSON.stringify(art.palette),original)
})
test('restricted palette, unused colors, single-color and empty drawings are safe',()=>{
 const palette=[['A','red','ff0000'],['B','white','ffffff'],['C','unused','333333']]
 const grid=[0,1,255,1,0,255]
 const picks=opt.recommendations(palette,grid,3,2,['H1','F1'])
 assert.ok(picks.length>=1&&picks.length<=3)
 assert.ok(picks.every(p=>p.codes.length===3&&p.codes.every(c=>['H1','F1'].includes(c))))
 assert.equal(opt.recommendations(palette,[0,255],2,1,['H1']).length,1)
 assert.equal(opt.recommendations(palette,[255],1,1).length,0)
 assert.throws(()=>opt.recommendations(palette,grid,3,2,['invalid']))
})
test('orthogonal components and articulation points, without modifying grid',()=>{
 assert.deepEqual(plain(opt.structure([0,0,0,255,255,255,255,255,0],3,3)),{components:2,isolated:1,smallest:1,singleConnections:1})
 assert.deepEqual(plain(opt.structure([0,0,0,0],2,2)),{components:1,isolated:0,smallest:4,singleConnections:0})
 assert.deepEqual(plain(opt.structure([0,255,255,0],2,2)),{components:2,isolated:2,smallest:1,singleConnections:0})
})
