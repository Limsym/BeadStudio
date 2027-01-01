// Drafts never touch the original palette, board cells or progress store.
let physicalDraft=null
const physicalChip=(hex)=>{
 const chip=document.createElement('span')
 chip.className='materialChip';chip.style.background='#'+hex
 return chip
}
function openPhysicalEditor(){
 if(!currentPhysical()?.generated||op||touches.size)return
 const auto=automaticPhysical()
 physicalDraft={grid:finalGrid,work:workID,key,codes:auto.codes.slice(),
  selected:physicalStats.counts.findIndex(Boolean),schemes:[],allowed:null,
  saved:[],savedId:'',compareId:'',library:null}
 $('physicalSavedName').value=''
 $('physicalSavedStatus').textContent='方案保存在此浏览器中；另存不会应用到图纸。'
 try{
  physicalDraft.library=PhysicalSchemeLibrary.open({storage:localStorage,work:workID,board:key,
   version:PhysicalColorLibrary.version,signature:physicalSignature(P,finalGrid,w,h),
   paletteLength:P.length,validCodes:PhysicalColorLibrary.colors.map(c=>c[0])})
  // The old active mapping stays where it is. Capture it as a named snapshot
  // only when the collection is first created; deletion never resurrects it.
  physicalDraft.library.initialize(physicalRecord())
 }catch{$('physicalSavedStatus').textContent='无法读取或迁移已保存方案，原有记录未覆盖。'}
 const select=$('physicalReplacement')
 select.replaceChildren(...PhysicalColorLibrary.colors.map(c=>new Option(c[0]+' · #'+c[2].toUpperCase(),c[0])))
 $('physicalEditorError').textContent=''
 $('physicalEditor').showModal()
 $('physicalAvailable').value=''
 $('physicalSchemes').replaceChildren()
 const structure=PhysicalOptimizer.structure(finalGrid,w,h)
 $('physicalStructure').textContent=structure.components>1||structure.singleConnections?
  '熨烫结构提示：'+structure.components+' 个独立区域，'+structure.isolated+' 个孤立单格，'+structure.singleConnections+' 个单点连接。仅供参考，图纸不会改动。':'熨烫结构检查：非空格连通，无单点连接。'
 renderPhysicalEditor()
 startPhysicalRecommendations()
}
function physicalSchemeCard(codes,label,chosen,action){
 const b=document.createElement('button'),canvas=document.createElement('canvas'),caption=document.createElement('span')
 b.type='button';b.className='materialScheme'
 b.setAttribute('aria-pressed',String(chosen))
 canvas.width=w;canvas.height=h;canvas.setAttribute('aria-label',label)
 const colors=resolvePhysicalColors(codes)
 paintGrid(canvas,[finalGrid],colorBytes(colors))
 const usage=physicalUsage(finalGrid,P.length,colors)
 caption.textContent=label+' · '+usage.groups.length+' 色'
 b.append(canvas,caption);b.onclick=action
 return b
}
function renderPhysicalSchemes(){
 const draft=physicalDraft,root=$('physicalSchemes')
 root.replaceChildren()
 if(!draft)return
 draft.schemes.forEach((scheme,i)=>root.append(physicalSchemeCard(scheme.codes,i===0?'推荐方案':'方案 '+(i+1),
  scheme.codes.every((code,c)=>code===draft.codes[c]),()=>applyPhysicalRecommendation(i))))
}
function clearPhysicalSavedSelection(){
 const draft=physicalDraft
 if(draft?.savedId){draft.savedId='';$('physicalSavedName').value=''}
}
function renderPhysicalSavedSchemes(){
 const draft=physicalDraft,root=$('physicalSavedSchemes'),compare=$('physicalCompare')
 root.replaceChildren();draft.saved=[]
 let ready=false
 try{if(draft.library){draft.saved=draft.library.list();ready=true}}
 catch{$('physicalSavedStatus').textContent='已保存方案无法读取，记录不会被覆盖。'}
 if(!draft.saved.some(s=>s.id===draft.savedId))clearPhysicalSavedSelection()
 if(!draft.saved.some(s=>s.id===draft.compareId))draft.compareId=''
 for(const s of draft.saved)root.append(physicalSchemeCard(s.codes,s.name,s.id===draft.savedId,()=>applyPhysicalSaved(s.id)))
 compare.replaceChildren(new Option('原作',''),...draft.saved.map(s=>new Option(s.name,s.id)))
 compare.value=draft.compareId;compare.hidden=!draft.saved.length;$('physicalCompareLabel').hidden=!!draft.saved.length
 $('physicalSavedName').disabled=!ready
 $('physicalSaveNamed').disabled=!ready
 $('physicalRenameSaved').hidden=$('physicalDeleteSaved').hidden=!draft.savedId
}
function applyPhysicalSaved(id){
 const draft=physicalDraft;if(!draft)return
 try{
  const s=draft.library.get(id)
  draft.codes=s.codes.slice();draft.savedId=id;$('physicalSavedName').value=s.name
  $('physicalSavedStatus').textContent='已载入「'+s.name+'」，仍可逐色修改或另存。'
  $('physicalEditorError').textContent=''
  renderPhysicalEditor()
 }catch{$('physicalSavedStatus').textContent='无法载入方案，请重新打开编辑器。'}
}
function savePhysicalNamed(){
 const draft=physicalDraft
 if(!draft?.library||draft.grid!==finalGrid||draft.work!==workID||draft.key!==key)return
 try{
  const names=new Set(draft.library.list().map(s=>s.name))
  let i=1;while(names.has('方案 '+i))i++
  const s=draft.library.add($('physicalSavedName').value.trim()||'方案 '+i,draft.codes)
  draft.savedId=s.id;$('physicalSavedName').value=s.name
  $('physicalSavedStatus').textContent='已另存「'+s.name+'」，当前图纸未改变。'
  renderPhysicalEditor()
 }catch(e){$('physicalSavedStatus').textContent='未能另存：'+e.message}
}
function renamePhysicalSaved(){
 const draft=physicalDraft
 if(!draft?.savedId)return
 try{
  const s=draft.library.rename(draft.savedId,$('physicalSavedName').value)
  $('physicalSavedStatus').textContent='已改名为「'+s.name+'」。'
  renderPhysicalEditor()
 }catch(e){$('physicalSavedStatus').textContent='未能改名：'+e.message}
}
function deletePhysicalSaved(){
 const draft=physicalDraft
 if(!draft?.savedId)return
 try{
  const s=draft.library.get(draft.savedId)
  if(!window.confirm('删除「'+s.name+'」？当前图纸与拼豆进度不会改变。'))return
  draft.library.remove(s.id);clearPhysicalSavedSelection()
  $('physicalSavedStatus').textContent='已删除「'+s.name+'」，当前配色未改变。'
  renderPhysicalEditor()
 }catch(e){$('physicalSavedStatus').textContent='未能删除：'+e.message}
}
function applyPhysicalRecommendation(i){
 if(!physicalDraft?.schemes[i])return
 physicalDraft.codes=physicalDraft.schemes[i].codes.slice()
 clearPhysicalSavedSelection()
 $('physicalEditorError').textContent=''
 renderPhysicalEditor()
}
function startPhysicalRecommendations(){
 const draft=physicalDraft;if(!draft)return
 const codes=[...new Set($('physicalAvailable').value.trim().toUpperCase().split(/[\s,，、;；]+/).filter(Boolean))]
 const allowed=codes.length?codes:PhysicalColorLibrary.colors.map(c=>c[0])
 if(!resolvePhysicalColors(allowed)){$('physicalOptimizeStatus').textContent='存在无效色号，请核对后重新推荐。';return}
 draft.allowed=codes.length?new Set(codes):null
 draft.schemes=[];renderPhysicalSchemes()
 const job=PhysicalOptimizer.generate(P,finalGrid,w,h,allowed)
 draft.job=job
 $('physicalOptimizeStatus').textContent='正在对比配色…'
 const next=()=>{
  if(physicalDraft!==draft||draft.job!==job||draft.grid!==finalGrid)return
  try{
   const result=job.next()
   if(!result.done){$('physicalOptimizeStatus').textContent='正在对比配色 '+Math.round(result.value*100)+'%';setTimeout(next,0);return}
   draft.schemes=result.value
   $('physicalOptimizeStatus').textContent=draft.schemes.length?'点击方案应用，再按需要逐色调整。':'暂无可推荐方案。'
   renderPhysicalEditor()
  }catch{$('physicalOptimizeStatus').textContent='未能完成优化，可继续手动选色或重新推荐。'}
 }
 setTimeout(next,0)
}
function renderPhysicalEditor(){
 const draft=physicalDraft
 if(!draft)return
 const auto=automaticPhysical(),scheme=generatedPhysicalScheme(draft.codes)
 const usage=physicalUsage(finalGrid,P.length,scheme.colors),used=usage.counts.filter(Boolean).length
 renderPhysicalSavedSchemes()
 const reference=draft.saved.find(s=>s.id===draft.compareId)
 for(const [id,colors] of [['physicalOriginal',reference?resolvePhysicalColors(reference.codes):P],['physicalCandidate',scheme.colors]]){
  const canvas=$(id);canvas.width=w;canvas.height=h
  paintGrid(canvas,[finalGrid],colorBytes(colors))
 }
 $('physicalEditorSummary').textContent=w+' × '+h+' · '+fmt(usage.total)+' 颗 · '+used+' → '+usage.groups.length+' 色'
 const merged=usage.groups.filter(g=>g.indices.length>1)
 $('physicalMergeWarning').textContent=merged.length?'合色：'+merged.map(g=>g.indices.map(i=>P[i][0]).join('、')+' → '+g.code).join('；')+'。如需保留层次，可手工改色。':'所有原作颜色仍各自对应不同色号。'
 const origins=$('physicalOrigins')
 origins.replaceChildren()
 usage.counts.forEach((n,c)=>{
  if(!n)return
  const b=document.createElement('button')
  b.type='button';b.className='materialOrigin'
  b.setAttribute('aria-pressed',String(c===draft.selected))
  b.setAttribute('aria-label',P[c][0]+' '+P[c][1]+' → '+draft.codes[c]+' · '+fmt(n)+' 颗')
  const code=document.createElement('span');code.textContent=P[c][0]+' → '+draft.codes[c]
  b.append(physicalChip(P[c][2]),code)
  b.onclick=()=>{draft.selected=c;renderPhysicalEditor()}
  origins.append(b)
 })
 const c=draft.selected,original=P[c],replacement=scheme.colors[c]
 $('physicalOriginLabel').textContent=original[0]+' · '+original[1]+' · '+fmt(usage.counts[c])+' 颗'
 $('physicalOriginChip').style.background='#'+original[2]
 $('physicalReplacementChip').style.background='#'+replacement[2]
 $('physicalReplacement').value=draft.codes[c]
 const candidates=$('physicalCandidates')
 candidates.replaceChildren()
 auto.recommended[c].filter(row=>!draft.allowed||draft.allowed.has(row.code)).slice(0,3).forEach(({code},i)=>{
  const row=PhysicalColorLibrary.colors.find(v=>v[0]===code)
  const b=document.createElement('button')
  b.type='button';b.className='materialChoice'
  b.setAttribute('aria-pressed',String(code===replacement[0]))
  const label=document.createElement('span');label.textContent=(i===0?'推荐 · ':'')+code
  b.append(physicalChip(row[2]),label)
  b.onclick=()=>setPhysicalDraftCode(code)
  candidates.append(b)
 })
 renderPhysicalSchemes()
 if(draft.allowed){
  const outside=usage.groups.filter(g=>!draft.allowed.has(g.code)).map(g=>g.code)
  if(outside.length)$('physicalMergeWarning').textContent+=' 当前配色仍使用未列入现场清单的 '+outside.join('、')+'，可选推荐方案或手工替换。'
 }
}
function setPhysicalDraftCode(code){
 if(!physicalDraft||!resolvePhysicalColors([code]))return
 if(physicalDraft.codes[physicalDraft.selected]!==code)clearPhysicalSavedSelection()
 physicalDraft.codes[physicalDraft.selected]=code
 $('physicalEditorError').textContent=''
 renderPhysicalEditor()
}
function savePhysicalEditor(){
 const draft=physicalDraft
 if(!draft||draft.grid!==finalGrid||draft.work!==workID||draft.key!==key)return
 if(!persistPhysical(draft.codes)){
  $('physicalEditorError').textContent='未能保存到浏览器，当前调整仍在预览中。请检查本地存储空间。'
  return
 }
 choosePhysical(automaticPhysicalOption)
 $('physicalEditor').close()
 note('实体配色已独立保存')
}
$('physicalEdit').onclick=openPhysicalEditor
$('physicalOptimize').onclick=startPhysicalRecommendations
$('physicalCompare').onchange=e=>{
 if(!physicalDraft)return
 physicalDraft.compareId=e.target.value
 renderPhysicalEditor()
}
$('physicalSaveNamed').onclick=savePhysicalNamed
$('physicalRenameSaved').onclick=renamePhysicalSaved
$('physicalDeleteSaved').onclick=deletePhysicalSaved
$('physicalReplacement').onchange=e=>setPhysicalDraftCode(e.target.value)
$('physicalReset').onclick=()=>{
 if(!physicalDraft)return
 physicalDraft.codes=(physicalDraft.schemes[0]?.codes||automaticPhysical().automatic).slice()
 clearPhysicalSavedSelection()
 $('physicalEditorError').textContent=''
 renderPhysicalEditor()
}
$('physicalSave').onclick=savePhysicalEditor
$('physicalCancel').onclick=$('closePhysicalEditor').onclick=()=>$('physicalEditor').close()
$('physicalEditor').onclose=()=>{physicalDraft=null}
