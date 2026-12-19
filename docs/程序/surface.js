// The artwork format reserves at most 128 colours. Use the upper bits for
// appearance, so a paint pass can compare the composite, not just this layer.
const tile={placed:0,lower:128,hint:256,muted:384,chart:512,ghost:640,paper:768}
function tileAt(i,guiding){
 if(mode===1)return tile.placed+finalGrid[i]
 const c=d[i]
 if(mode===2){
  if(c!==255)return tile.chart+c
  return solo?tile.paper:tile.ghost+topAt(i,st-1,false)
 }
 if(m[i])return tile.placed+c
 if(guide&&c!==255)return (tool===0&&c!==sel?tile.muted:tile.hint)+c
 const lower=solo?255:topAt(i,st-1,true)
 if(lower===255)return tile.paper
 return (guiding?tile.lower:tile.placed)+lower
}

function paintTile(g,id,x,y,s,labels,height=s){
 const c=id&127,kind=id-c
 if(kind===tile.paper){
  if(s>5){
   const k=Math.max(1,s*.1)
   g.fillStyle='#e0e5df';g.fillRect(x+(s-k)/2,y+(height-k)/2,k,k)
  }
  return
 }
 const tiny=s<5
 if(kind===tile.placed||kind===tile.lower){
  if(kind===tile.lower)g.globalAlpha=.38
  if(tiny&&!pixel&&kind===tile.placed){
   // At four pixels keep one glint, a hole and translucent corners.
   g.fillStyle=css[c];g.globalAlpha=.58;g.fillRect(x,y,4,4);g.globalAlpha=1
   g.fillRect(x+1,y,2,4);g.fillRect(x,y+1,4,2)
   g.fillStyle='#ffffff3d';g.fillRect(x+1,y,2,.65)
   g.fillStyle='#160d2540';g.fillRect(x+1,y+1,2,2)
  }else if(pixel||tiny||kind===tile.lower&&!labels){
   g.fillStyle=css[c];g.fillRect(x,y,s,height)
  }else g.drawImage(beads[c],x,y,s,height)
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
  g.fillText(P[c][0],x+s/2,y+height*.53,s-3)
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
 return {canvas,g:canvas.getContext('2d'),cells:new Int16Array(w*h).fill(-1),grid:finalGrid,beads}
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
 const {cells,pixels}=surface
 let left=w,top=h,right=-1,bottom=-1
 for(let i=0;i<cells.length;i++){
  const id=tileAt(i,guiding)
  if(id===cells[i])continue
  cells[i]=id
  const x=i%w,y=Math.floor(i/w)
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=y
  let from=((id>>7)*sheet.stride+(id&127))*s,to=(y*stride+x)*s
  for(let row=0;row<s;row++){
   for(let j=0;j<s;j++)pixels[to+j]=sheet.pixels[from+j]
   from+=sheet.stride;to+=stride
  }
 }
 if(right>=0){
  surface.g.putImageData(surface.data,0,0,left*s,top*s,(right-left+1)*s,(bottom-top+1)*s)
  surface.outline=null
 }
 if(!pixel&&mode!==2)drawGaps(g,cells,L,T,scale,surface,left,top,right,bottom)
 g.save()
 g.imageSmoothingEnabled=!pixel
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
 const {g:layer,cells,canvas}=surface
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
  const i=y*w+x,id=tileAt(i,guiding)
  if(cells[i]===id)continue
  cells[i]=id
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=y
  // Give both sides of a shared edge the same physical pixel, including
  // fractional display scaling. A repaint must not touch neighbouring cells.
  const l=Math.round((L+x*scale)*dpi)/dpi,t=Math.round((T+y*scale)*dpi)/dpi
  const width=Math.round((L+(x+1)*scale)*dpi)/dpi-l,height=Math.round((T+(y+1)*scale)*dpi)/dpi-t
  if(id<tile.lower)layer.clearRect(l,t,width,height)
  else{layer.fillStyle='#fbfbf7';layer.fillRect(l,t,width,height)}
  if(id>=tile.hint&&id<tile.ghost)layer.font=id>=tile.muted&&id<tile.chart?otherFont:codeFont
  paintTile(layer,id,l,t,width,mode>=2,height)
 }
 if(!pixel&&mode!==2)drawGaps(g,cells,L,T,scale,surface,left,top,right,bottom)
 g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(canvas,0,0);g.restore()
}
