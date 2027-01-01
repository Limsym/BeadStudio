// Named alternatives are deliberately independent
// of the currently applied physical palette and of all online play progress.
const PhysicalSchemeLibrary=(()=>{
 const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 function open({storage,work,board,version,signature,paletteLength,validCodes}){
  const key='BeadStudio:physical-scheme-library:1:'+encodeURIComponent(work)+'/'+encodeURIComponent(board)+'/'+encodeURIComponent(version);
  const valid=new Set(validCodes),validMap=codes=>Array.isArray(codes)&&codes.length===paletteLength&&codes.every(c=>valid.has(c));
  const empty=()=>({schema:1,version,signature,nextId:1,schemes:[]});
  const nameOf=name=>{const n=String(name).trim();if(!n||n.length>60)throw Error('请输入 1–60 字的方案名称');return n};
  function read(){
   const raw=storage.getItem(key);if(raw===null)return empty();
   let data;try{data=JSON.parse(raw)}catch{throw Error('已保存配色记录无法读取，不会覆盖原记录')}
   if(data?.schema!==1||data.version!==version||data.signature!==signature||
     !Number.isSafeInteger(data.nextId)||data.nextId<1||!Array.isArray(data.schemes)||
     !data.schemes.every(s=>s&&typeof s.id==='string'&&/^s[1-9]\d*$/.test(s.id)&&Number(s.id.slice(1))<data.nextId&&
       typeof s.name==='string'&&s.name.trim()===s.name&&s.name.length>0&&s.name.length<=60&&validMap(s.codes))||
     new Set(data.schemes.map(s=>s.id)).size!==data.schemes.length||new Set(data.schemes.map(s=>s.name)).size!==data.schemes.length)
    throw Error('配色记录与当前作品或色卡版本不匹配，不会覆盖原记录');
   return data
  }
  const write=data=>storage.setItem(key,JSON.stringify(data));
  function add(name,codes){
   const data=read(),n=nameOf(name);if(!validMap(codes))throw Error('无效的替换色号');
   if(data.schemes.some(s=>s.name===n))throw Error('已存在同名方案');
   const scheme={id:'s'+data.nextId++,name:n,codes:codes.slice()};
   data.schemes.push(scheme);write(data);return scheme
  }
  function get(id){const s=read().schemes.find(s=>s.id===id);if(!s)throw Error('方案不存在');return s}
  function rename(id,name){
   const data=read(),s=data.schemes.find(s=>s.id===id),n=nameOf(name);
   if(!s)throw Error('方案不存在');if(data.schemes.some(s=>s.id!==id&&s.name===n))throw Error('已存在同名方案');
   s.name=n;write(data);return s
  }
  function remove(id){
   const data=read();if(!data.schemes.some(s=>s.id===id))throw Error('方案不存在');
   data.schemes=data.schemes.filter(s=>s.id!==id);write(data)
  }
  function captureLegacy(record,name='此前保存的配色'){
   if(!record||record.version!==version||record.signature!==signature||!validMap(record.codes))throw Error('此前保存的配色与当前图纸不匹配');
   const found=read().schemes.find(s=>same(s.codes,record.codes));return found||add(name,record.codes)
  }
  // Migrate the old active mapping once, only before a collection exists.
  // Even an empty existing collection is intentional (do not resurrect deletes).
  function initialize(record){
   if(!record||storage.getItem(key)!==null)return null;
   return captureLegacy(record);
  }
  return Object.freeze({key,list:()=>read().schemes,get,add,rename,remove,copy:(id,name)=>add(name,get(id).codes),initialize})
 }
 return Object.freeze({open});
})();
if(typeof module!=='undefined')module.exports=PhysicalSchemeLibrary;
