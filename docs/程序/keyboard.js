// N moves between runs. Arrow keys move an independent, one-bead cursor.
// It shares pointer inspection and drawing history, never a saved position.
let aimIndex=-1,shownAim=null
function canAim(){return mode===3&&(tool===0||tool===1||tool===3)}
function aiming(){return aimIndex>=0&&aimIndex===hover&&canAim()}
function setAimIndex(i){
 if((i>=0)!==(aimIndex>=0))$('info').setAttribute('aria-live',i>=0?'polite':'off')
 aimIndex=i;shownAim=null
}
function aimHint(){
 if(o[hover]!==st)return '本层空格'
 if(tool===3)return m[hover]?'回车擦除':'未放豆'
 if(m[hover])return '已拼好'
 return canDab(hover)?'回车拼一颗':'按 I 取色'
}
function aimOrigin(){
 if(hover>=0&&visiblePart([hover,hover]))return hover
 const part=focus&&guide&&visiblePart(focus)
 if(part)return part[0]
 const [left,top,right,bottom]=visibleGrid()
 if(left>=right||top>=bottom)return -1
 return Math.floor((left+right)/2)+Math.floor((top+bottom)/2)*w
}
function aimAt(i){
 if(i<0)return
 const col=i%w,row=Math.floor(i/w),[left,top,right,bottom]=visibleGrid()
 if(col<left||col>=right||row<top||row>=bottom){
  // Reveal just the edge being crossed, without changing magnification.
  const inset=scale>=16?30:0
  const shift=(p,span)=>{
   const pad=Math.min(scale*1.5,(span-inset)/2)
   return (p-Math.max(inset+pad,Math.min(p,span-pad)))/scale
  }
  if(col<left||col>=right)cx+=shift(L+(col+.5)*scale,X)
  if(row<top||row>=bottom)cy+=shift(T+(row+.5)*scale,Y)
  positionBoard();viewChanged()
 }
 inspectCell(i,true)
}
function aimKey(e){
 if(!canAim()||space||e.shiftKey||navigating!==null)return false
 if(e.key==='Escape'&&aiming()&&!expanded){
  e.preventDefault();inspectCell(-1);return true
 }
 if(e.key==='Enter'&&e.target===cvs&&aiming()){
  e.preventDefault()
  if(e.repeat||shownAim?.i!==hover||shownAim.layer!==d||shownAim.tool!==tool||
    shownAim.sel!==sel||shownAim.mark!==m[hover])return true
  if(!canDab(hover)){note(aimHint());return true}
  shownAim=null
  m[hover]=tool===3?0:1
  completeStroke([hover],tool===3?'擦除':'已拼')
  return true
 }
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return false
 if(e.target!==cvs&&hover<0&&e.target!==document.body&&![$('start'),$('previousSpot'),$('place')].includes(e.target))return false
 const i=aimOrigin()
 if(i<0)return false
 e.preventDefault()
 if(document.activeElement!==cvs)cvs.focus({preventScroll:true})
 const x=i%w,y=Math.floor(i/w)
 const dx=(e.key==='ArrowRight')-(e.key==='ArrowLeft'),dy=(e.key==='ArrowDown')-(e.key==='ArrowUp')
 aimAt(Math.max(0,Math.min(w-1,x+dx))+Math.max(0,Math.min(h-1,y+dy))*w)
 return true
}
function drawAim(g,x,y,s){
 const i=hover
 if(!visiblePart([i,i]))return
 shownAim={i,layer:d,tool,sel,mark:m[i]}
 // Four short strokes keep the cursor legible in full view, without
 // painting over the colour in its centre or adding a full grid.
 if(s>=16)return
 const a=x+s/2,b=y+s/2,gap=s/2+2
 g.save()
 if(guide&&focus&&tool===0){
  // Keep the suggested row visible, including when Enter has just
  // moved its start by one cell underneath the keyboard cursor.
  const [first,last]=focus,pad=Math.min(2,s*.5)
  g.beginPath();g.rect(0,0,X,Y)
  g.rect(L+first%w*s-pad,T+Math.floor(first/w)*s-pad,(last-first+1)*s+2*pad,s+2*pad)
  g.clip('evenodd')
 }
 g.beginPath()
 for(const sign of [-1,1]){
  g.moveTo(a+sign*gap,b);g.lineTo(a+sign*(gap+5),b)
  g.moveTo(a,b+sign*gap);g.lineTo(a,b+sign*(gap+5))
 }
 g.strokeStyle='white';g.lineWidth=3;g.stroke()
 g.strokeStyle='#143c3b';g.lineWidth=1.5;g.stroke()
 g.restore()
}
cvs.onfocus=()=>{
 if(ready&&canAim()&&cvs.matches?.(':focus-visible'))aimAt(aimOrigin())
}
cvs.onblur=()=>{if(aiming())inspectCell(-1)}
