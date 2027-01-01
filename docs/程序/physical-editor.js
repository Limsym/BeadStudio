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
  selected:physicalStats.counts.findIndex(Boolean),schemes:[],allowed:null}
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
function renderPhysicalSchemes(){
 const draft=physicalDraft,root=$('physicalSchemes')
 root.replaceChildren()
 if(!draft)return
 draft.schemes.forEach((scheme,i)=>{
  const b=document.createElement('button'),canvas=document.createElement('canvas'),label=document.createElement('span')
  b.type='button';b.className='materialScheme'
  b.setAttribute('aria-pressed',String(scheme.codes.every((code,c)=>code===draft.codes[c])))
  canvas.width=w;canvas.height=h;canvas.setAttribute('aria-label','方案 '+(i+1))
  const colors=resolvePhysicalColors(scheme.codes)
  paintGrid(canvas,[finalGrid],colorBytes(colors))
  const usage=physicalUsage(finalGrid,P.length,colors)
  label.textContent=(i===0?'推荐方案':'方案 '+(i+1))+' · '+usage.groups.length+' 色'
  b.append(canvas,label);b.onclick=()=>applyPhysicalRecommendation(i);root.append(b)
 })
}
function applyPhysicalRecommendation(i){
 if(!physicalDraft?.schemes[i])return
 physicalDraft.codes=physicalDraft.schemes[i].codes.slice()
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
 for(const [id,colors] of [['physicalOriginal',P],['physicalCandidate',scheme.colors]]){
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
$('physicalReplacement').onchange=e=>setPhysicalDraftCode(e.target.value)
$('physicalReset').onclick=()=>{
 if(!physicalDraft)return
 physicalDraft.codes=(physicalDraft.schemes[0]?.codes||automaticPhysical().automatic).slice()
 $('physicalEditorError').textContent=''
 renderPhysicalEditor()
}
$('physicalSave').onclick=savePhysicalEditor
$('physicalCancel').onclick=$('closePhysicalEditor').onclick=()=>$('physicalEditor').close()
$('physicalEditor').onclose=()=>{physicalDraft=null}
