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
  selected:physicalStats.counts.findIndex(Boolean)}
 const select=$('physicalReplacement')
 select.replaceChildren(...PhysicalColorLibrary.colors.map(c=>new Option(c[0]+' · #'+c[2].toUpperCase(),c[0])))
 $('physicalEditorError').textContent=''
 $('physicalEditor').showModal()
 renderPhysicalEditor()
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
 auto.recommended[c].slice(0,3).forEach(({code},i)=>{
  const row=PhysicalColorLibrary.colors.find(v=>v[0]===code)
  const b=document.createElement('button')
  b.type='button';b.className='materialChoice'
  b.setAttribute('aria-pressed',String(code===replacement[0]))
  const label=document.createElement('span');label.textContent=(i===0?'推荐 · ':'')+code
  b.append(physicalChip(row[2]),label)
  b.onclick=()=>setPhysicalDraftCode(code)
  candidates.append(b)
 })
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
$('physicalReplacement').onchange=e=>setPhysicalDraftCode(e.target.value)
$('physicalReset').onclick=()=>{
 if(!physicalDraft)return
 physicalDraft.codes=automaticPhysical().automatic.slice()
 $('physicalEditorError').textContent=''
 renderPhysicalEditor()
}
$('physicalSave').onclick=savePhysicalEditor
$('physicalCancel').onclick=$('closePhysicalEditor').onclick=()=>$('physicalEditor').close()
$('physicalEditor').onclose=()=>{physicalDraft=null}
