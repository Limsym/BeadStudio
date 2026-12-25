// The artwork format reserves at most 128 colours. Use the upper bits for
// appearance, so a paint pass can compare the composite, not just this layer.
const tile={placed:0,lower:128,hint:256,muted:384,chart:512,checked:640,ghost:768,paper:896}
function chartChecked(i){return m[i]&&filled[st]<steps[st]}
function tileAt(i,guiding){
 if(mode===1)return tile.placed+finalGrid[i]
 const c=d[i]
 if(mode===2){
  if(c!==255)return (chartChecked(i)?tile.checked:tile.chart)+c
  const lower=solo?255:topAt(i,st-1,false)
  return lower===255?tile.paper:tile.ghost+lower
 }
 if(m[i])return tile.placed+c
 if(wrong.has(i))return tile.placed+wrong.get(i)
 if(guide&&c!==255)return (tool===0&&c!==sel?tile.muted:tile.hint)+c
 const lower=solo?255:topAt(i,st-1,true)
 if(lower===255)return tile.paper
 return (guiding?tile.lower:tile.placed)+lower
}

function paintTile(g,id,x,y,s,labels,height=s,stamps){
 const c=id&127,kind=id-c
 if(kind===tile.paper){
  if(s>5){
   const k=Math.max(1,s*.1)
   g.fillStyle='#e0e5df';g.fillRect(x+(s-k)/2,y+(height-k)/2,k,k)
  }
  return
 }
 const tiny=s<5
 if(kind===tile.checked){
  // In a partly completed chart, small white gaps between hundreds of
  // circles would make a moiré pattern. Use a flat wash at full view.
  g.fillStyle=css[c]
  if(s<9){
   g.globalAlpha=.62;g.fillRect(x,y,s,height);g.globalAlpha=1
  }else{
   g.beginPath();g.arc(x+s/2,y+height/2,Math.min(s,height)*.46,0,Math.PI*2);g.fill()
  }
  if(labels){
   g.fillStyle=ink[c]
   g.fillText(chartCode(c),x+s/2,y+height*.53,s*.75)
  }
  return
 }
 if(kind===tile.placed||kind===tile.lower){
  if(kind===tile.lower)g.globalAlpha=.38
  if(tiny&&!pixel&&kind===tile.placed){
   // Fold the rim and soft light into the base colour of the four-pixel
   // sprite. A quieter glint and hole avoid stripes at fractional zoom.
   const tint=paletteRGB[c].map(v=>Math.round(v*.82+16))
   g.fillStyle='rgb('+tint.join(',')+')'
   g.globalAlpha=.65;g.fillRect(x,y,4,4);g.globalAlpha=1
   g.fillRect(x+1,y,2,4);g.fillRect(x,y+1,4,2)
   g.fillStyle='#ffffff22';g.fillRect(x+1,y,2,.65)
   g.fillStyle='#160d252d';g.fillRect(x+1,y+1,2,2)
  }else if(pixel||tiny||kind===tile.lower&&!labels){
   g.fillStyle=css[c];g.fillRect(x,y,s,height)
  }else g.drawImage(stamps?stamps.get(c):beads[c],x,y,s,height)
  g.globalAlpha=1
  return
 }
 const muted=kind===tile.muted,chart=kind===tile.chart,ghost=kind===tile.ghost
 const gap=s>=9?1:0
 g.globalAlpha=ghost?.19:chart?1:muted?.16:pixel?.52:tiny?.63:.77
 g.fillStyle=css[c]
 g.fillRect(x+gap,y+gap,s-2*gap,height-2*gap)
 g.globalAlpha=1
 if(kind===tile.hint){
  g.strokeStyle=gap?'#175e5c80':tiny?'#175e5c1a':'#175e5c38';g.lineWidth=gap?1:.5
  const inset=g.lineWidth/2
  g.strokeRect(x+inset,y+inset,s-2*inset,height-2*inset)
 }
 if(labels&&!ghost){
  g.fillStyle=muted?mutedInk:chart?ink[c]:pixel?pixelInk[c]:hintInk[c]
  g.fillText(chartCode(c),x+s/2,y+height*.53,s-3)
 }
}

// One shadow sample per intersection, shared by the four surrounding beads.
// Hints, empty cells and faded layers always leave the paper visible.
function drawGaps(g,cells,x,y,s,cache={},left=0,top=0,right=w-1,bottom=h-1){
 if(!cache.gaps){
  const canvas=make(w+1,h+1),layer=canvas.getContext('2d')
  cache.gaps={canvas,layer,data:layer.createImageData(w+1,h+1)}
 }
 const {canvas,layer,data}=cache.gaps,p=data.data
 if(right>=left){
  for(let row=top;row<=bottom+1;row++){
   const a=Math.max(0,row-1)*w,b=Math.min(row,h-1)*w
   for(let col=left;col<=right+1;col++){
    const l=Math.max(0,col-1),r=Math.min(col,w-1),u=4*(row*(w+1)+col)
    const A=paletteRGB[cells[a+l]],B=paletteRGB[cells[a+r]],C=paletteRGB[cells[b+l]],D=paletteRGB[cells[b+r]]
    if(!A||!B||!C||!D){p[u+3]=0;continue}
    for(let k=0;k<3;k++)p[u+k]=(A[k]+B[k]+C[k]+D[k])*.62/4+shadowRGB[k]*.38
    p[u+3]=255
   }
  }
  layer.putImageData(data,0,0,left,top,right-left+2,bottom-top+2)
 }
 g.save();g.imageSmoothingEnabled=false
 g.beginPath();g.rect(x,y,w*s,h*s);g.clip()
 g.drawImage(canvas,x-s/2,y-s/2,(w+1)*s,(h+1)*s)
 g.restore()
}

// For a full board, draw each type of bead once, then copy its pixels.
// All sprites come from the local palette. No artwork pixels are read back.
let sheet=null
function makeSheet(s){
 const stride=P.length*s
 const canvas=make(stride,Object.keys(tile).length*s),g=canvas.getContext('2d',{willReadFrequently:true})
 for(const kind of Object.values(tile)){
  const y=kind/128*s
  if(kind!==tile.placed){g.fillStyle='#fbfbf7';g.fillRect(0,y,stride,s)}
  for(let c=0;c<P.length;c++){
   if(kind===tile.placed&&s>=5&&!pixel)drawBead(g,c,c*s,y,s)
   else paintTile(g,kind+c,c*s,y,s,false)
  }
 }
 const data=g.getImageData(0,0,stride,canvas.height).data
 return {beads,s,stride,pixels:new Uint32Array(data.buffer,data.byteOffset,data.length/4)}
}
function makeSurface(width,height){
 const canvas=make(width,height)
 return {canvas,g:canvas.getContext('2d'),cells:new Int16Array(w*h).fill(-1),edges:new Uint8Array(w*h),grid:finalGrid,beads}
}
let surface=null
// A few cream highlights can disappear against the pale lower layers.
// Give the cluster a shared edge, tapering it away for large areas like sky.
function drawPaleHints(g){
 if(tool!==0||spotlight||scale>=9||!counts[st][sel])return
 const [r,v,b]=paletteRGB[sel],light=.2126*r+.7152*v+.0722*b
 const density=counts[st][sel]/d.length
 if(light<135||density>=.05)return
 const alpha=.8*Math.min(1,(light-120)/95)*Math.min(1,(.05-density)/.04)
 if(!surface.outline){
  const mask=new Uint8Array(d.length),ids=[],hint=tile.hint+sel
  for(let i=0;i<d.length;i++)if(surface.cells[i]===hint){mask[i]=1;ids.push(i)}
  surface.outline=regionLoops({mask,ids})
 }
 g.save();traceLoops(g,surface.outline)
 g.lineWidth=Math.max(.5,Math.min(1.1,scale*.26))
 g.strokeStyle='#1c5655';g.lineJoin='round';g.globalAlpha=alpha;g.stroke()
 g.restore()
}
// A chart can contain thousands of disjoint patches. Store four edge
// flags per cell (clockwise from the top) and a fifth for the green side.
const chartGreens=[[5,102,90],[34,176,138]].map(rgb=>({
 css:'rgb('+rgb+')',pixel:new Uint32Array(Uint8Array.of(...rgb,255).buffer)[0]
}))
function chartGreen(){return chartGreens[ink[sel]==='#fff'?1:0]}
function chartMatch(i){return d[i]===sel&&!m[i]}
function chartEdges(i){
 const x=i%w,inside=chartMatch(i)
 const sides=(chartMatch(i-w)!==inside?1:0)|((x<w-1&&chartMatch(i+1))!==inside?2:0)|
  (chartMatch(i+w)!==inside?4:0)|((x>0&&chartMatch(i-1))!==inside?8:0)
 return sides&&inside?16|sides:sides
}
function paintEdges(p,at,stride,s,edge){
 const value=edge&16?chartGreen().pixel:0xffffffff
 const bottom=at+stride*(s-1)
 if(edge&1)p.fill(value,at,at+s)
 if(edge&4)p.fill(value,bottom,bottom+s)
 if(edge&2)for(let i=at;i<=bottom;i+=stride)p[i+s-1]=value
 if(edge&8)for(let i=at;i<=bottom;i+=stride)p[i]=value
}
function chartBorder(g,x,y,w,h,edge){
 const t=Math.min(w,h)>=26?2:1.5
 g.fillStyle=edge&16?chartGreen().css:'#fff'
 if(edge&1)g.fillRect(x,y,w,t)
 if(edge&2)g.fillRect(x+w-t,y,t,h)
 if(edge&4)g.fillRect(x,y+h-t,w,t)
 if(edge&8)g.fillRect(x,y,t,h)
}
function paintOverview(g,guiding){
 // Bound the backing store even for imported 224 × 224 boards.
 const s=mode===1&&pixel?1:scale<5?4:scale<9?8:Math.min(12,Math.floor(2048/Math.max(w,h)))
 if(!sheet||sheet.s!==s||sheet.beads!==beads)sheet=makeSheet(s)
 const stride=w*s
 if(!surface||surface.grid!==finalGrid||surface.beads!==beads||surface.s!==s){
  surface=makeSurface(stride,h*s)
  const data=surface.g.createImageData(stride,h*s)
  Object.assign(surface,{s,data,pixels:new Uint32Array(data.data.buffer,data.data.byteOffset,data.data.length/4)})
 }
 const {cells,pixels,edges}=surface
 const outline=mode===2&&counts[st][sel]
 let left=w,top=h,right=-1,bottom=-1
 for(let i=0;i<cells.length;i++){
  const id=tileAt(i,guiding),edge=outline?chartEdges(i):0
  if(id===cells[i]&&edge===edges[i])continue
  cells[i]=id;edges[i]=edge
  const x=i%w,y=Math.floor(i/w)
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=y
  let from=((id>>7)*sheet.stride+(id&127))*s,to=(y*stride+x)*s
  for(let row=0;row<s;row++){
   for(let j=0;j<s;j++)pixels[to+j]=sheet.pixels[from+j]
   from+=sheet.stride;to+=stride
  }
  if(edge)paintEdges(pixels,(y*stride+x)*s,stride,s,edge)
 }
 if(right>=0){
  surface.outline=null
  surface.g.putImageData(surface.data,0,0,left*s,top*s,(right-left+1)*s,(bottom-top+1)*s)
 }
 if(!pixel&&mode!==2)drawGaps(g,cells,L,T,scale,surface,left,top,right,bottom)
 g.save()
 g.imageSmoothingEnabled=mode===2||!pixel
 g.drawImage(surface.canvas,L,T,w*scale,h*scale)
 g.restore()
 if(guiding)drawPaleHints(g)
}

// At reading distance the labels need native display resolution. Cache only
// the viewport and rebuild it when the camera or device scale changes.
function paintDetail(g,guiding,x1,y1,x2,y2){
 const dpi=Math.min(2,devicePixelRatio||1)
 if(!surface||surface.grid!==finalGrid||surface.beads!==beads||surface.s||
   surface.canvas.width!==cvs.width||surface.canvas.height!==cvs.height){
  surface=makeSurface(cvs.width,cvs.height)
 }
 const {g:layer,cells,canvas,edges}=surface
 // Bound this cache to one size. Near the original 72 px the palette
 // sprites already have enough detail and can be shared across zooms.
 const size=Math.round(scale*dpi)
 let stamps
 if(!pixel&&mode!==2&&size<=48){
  if(surface.stamps?.size!==size)surface.stamps=beadStamps(size)
  stamps=surface.stamps
 }
 const outline=mode===2&&counts[st][sel]
 if(surface.scale!==scale||surface.L!==L||surface.T!==T||surface.dpi!==dpi){
  Object.assign(surface,{scale,L,T,dpi})
  layer.setTransform(dpi,0,0,dpi,0,0)
  layer.clearRect(0,0,X,Y)
  cells.fill(-1)
 }
 const codeFont=g.font,otherFont=Math.min(14,Math.floor(scale*.56))+'px Consolas,monospace'
 layer.textAlign='center';layer.textBaseline='middle'
 // Include neighbours just outside the viewport for the edge shadows.
 x1=Math.max(0,x1-1);y1=Math.max(0,y1-1);x2=Math.min(w,x2+1);y2=Math.min(h,y2+1)
 let left=w,top=h,right=-1,bottom=-1
 for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++){
  const i=y*w+x,id=tileAt(i,guiding),edge=outline?chartEdges(i):0
  if(cells[i]===id&&edges[i]===edge)continue
  cells[i]=id;edges[i]=edge
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=y
  // Give both sides of a shared edge the same physical pixel, including
  // fractional display scaling. A repaint must not touch neighbouring cells.
  const l=Math.round((L+x*scale)*dpi)/dpi,t=Math.round((T+y*scale)*dpi)/dpi
  const width=Math.round((L+(x+1)*scale)*dpi)/dpi-l,height=Math.round((T+(y+1)*scale)*dpi)/dpi-t
  if(id<tile.lower)layer.clearRect(l,t,width,height)
  else{layer.fillStyle='#fbfbf7';layer.fillRect(l,t,width,height)}
  if(id>=tile.hint&&id<tile.ghost)layer.font=id>=tile.muted&&id<tile.chart?otherFont:codeFont
  paintTile(layer,id,l,t,width,mode>=2,height,stamps)
  if(edge)chartBorder(layer,l,t,width,height,edge)
 }
 if(!pixel&&mode!==2)drawGaps(g,cells,L,T,scale,surface,left,top,right,bottom)
 g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(canvas,0,0);g.restore()
}
