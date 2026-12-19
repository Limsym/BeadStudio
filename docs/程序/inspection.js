// Pointer movement updates only the transparent overlay and the small detail
// canvas. Neither needs a new pass over the whole drawing.
let inspectionFrame=0
function inspectCell(index){
 if(index===hover)return
 hover=index
 if(!raf&&!inspectionFrame)inspectionFrame=requestAnimationFrame(()=>{
  inspectionFrame=0
  if(!raf)paintInspection()
 })
}
function paintInspection(){
 const g=$('overlay').getContext('2d')
 g.clearRect(0,0,X,Y)
 const showDetail=mode===3&&guide&&scale<16&&tool!==4
 if($('detail').hidden===showDetail)$('detail').hidden=!showDetail
 if(mode<2)return
 status(true)
 if(showDetail&&$('detail').clientWidth)drawCloseup()
 if(showDetail&&focus&&tool<=2&&scale<8&&!op&&!space)drawTargetTicks(g)
 if(hover<0||op?.pan||space)return
 const s=scale,x=L+hover%w*s,y=T+Math.floor(hover/w)*s
 g.save()
 if(op?.axis==='row'||op?.axis==='column'){
  const row=op.axis==='row'
  g.fillStyle='#1684751c'
  g.fillRect(row?L:x,row?y:T,row?w*s:s,row?s:h*s)
  g.strokeStyle='#075c55aa';g.lineWidth=1;g.setLineDash([3,3])
  g.strokeRect(row?L:x,row?y:T,row?w*s:s,row?s:h*s)
  g.setLineDash([])
 }
 if(s>=16){
  const left=Math.max(0,L-30),top=Math.max(0,T-30)
  g.fillStyle='#106b61'
  g.fillRect(left,y,30,s)
  g.fillRect(x,top,s,30)
  g.fillStyle='white';g.font='bold 11px Consolas,monospace'
  g.textAlign='center';g.textBaseline='middle'
  g.fillText(hover%w+1,x+s/2,top+15,s-2)
  g.fillText(Math.floor(hover/w)+1,left+15,y+s/2)
  g.beginPath();g.rect(left+30,top+30,X,Y);g.clip()
 }
 g.strokeStyle='white';g.lineWidth=s<8?1:2
 g.strokeRect(x-1,y-1,s+2,s+2)
 g.strokeStyle='#143c3b';g.lineWidth=s<8?1:1.8
 g.strokeRect(x,y,s,s)
 g.restore()
}

// Point to a small stop from both sides. Keep the drawing itself untouched
// and clear the marks as the pointer approaches the target row.
function drawTargetTicks(g){
 const [i,j]=focus,s=scale,row=Math.floor(i/w)
 if((j-i+1)*s>44)return
 if(hover>=0){
  const x=hover%w,dx=Math.max(0,i%w-x,x-j%w),dy=Math.floor(hover/w)-row
  if(Math.hypot(dx,dy)*s<=18)return
 }
 const left=L+i%w*s-5,right=L+(j%w+1)*s+5,y=T+(row+.5)*s
 g.save();g.beginPath()
 for(const [x,direction] of [[left,-1],[right,1]]){
  g.moveTo(x+direction*4,y-4)
  g.lineTo(x,y)
  g.lineTo(x+direction*4,y+4)
 }
 g.lineJoin=g.lineCap='round'
 g.strokeStyle=spotlight?'#402906':'white';g.lineWidth=4;g.stroke()
 g.strokeStyle=spotlight?'#ffcf43':'#05665a';g.lineWidth=2;g.stroke()
 g.restore()
}

function detailIndex(){
 if(hover>=0)return hover
 // Show the whole short run, or the first five beads of a longer one.
 if(focus&&tool<=2)return focus[0]+Math.min(2,Math.floor((focus[1]-focus[0])/2))
 return Math.min(w-1,Math.max(0,Math.floor(cx)))+Math.min(h-1,Math.max(0,Math.floor(cy)))*w
}
function drawCloseup(){
 const center=detailIndex(),column=center%w,row=Math.floor(center/w)
 const g=$('closeup').getContext('2d'),size=44
 g.fillStyle='#d5ded9';g.fillRect(0,0,220,220)
 g.textAlign='center';g.textBaseline='middle'
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
  const x=column+dx,y=row+dy,u=(dx+2)*size,v=(dy+2)*size
  if(x<0||x>=w||y<0||y>=h)continue
  const i=x+w*y,c=d[i]
  g.fillStyle='#fbfbf7';g.fillRect(u+1,v+1,size-2,size-2)
  if(c===255){
   const lower=solo?255:topAt(i,st-1,true)
   if(lower!==255){
    g.globalAlpha=.32;g.drawImage(beads[lower],u,v,size,size);g.globalAlpha=1
   }
  }else if(m[i]){
   g.drawImage(beads[c],u,v,size,size)
  }else{
   const muted=tool===0&&c!==sel
   g.fillStyle=css[c];g.globalAlpha=muted?.22:1
   g.fillRect(u+1,v+1,size-2,size-2);g.globalAlpha=1
   g.fillStyle=muted?'#536663':ink[c]
   g.font='bold '+(P[c][0].length>2?19:23)+'px Consolas,monospace'
   g.fillText(P[c][0],u+22,v+23,39)
  }
 }
 const target=tool<=2&&focus
 if(target){
  const [i,j]=target,x=(i%w-column+2)*size,y=(Math.floor(i/w)-row+2)*size
  if(y>=0&&y<220&&x<220&&x+(j-i+1)*size>0){
   outlineTarget(g,x+1,y+1,(j-i+1)*size-2,size-2,5)
  }
 }
 // Brackets show the actual pointer, even when the previous bead is still
 // under the mouse and the recommended run has moved to another row.
 if(hover>=0){
  g.beginPath()
  for(const dx of [-1,1])for(const dy of [-1,1]){
   g.moveTo(110+dx*8,110+dy*17)
   g.lineTo(110+dx*17,110+dy*17)
   g.lineTo(110+dx*17,110+dy*8)
  }
  g.strokeStyle='white';g.lineWidth=7;g.stroke()
  g.strokeStyle='#163143';g.lineWidth=3.5;g.stroke()
 }
 const c=d[center],empty=c===255,placed=m[center]
 const span=hover<0&&target&&target[0]!==target[1]
 const columns=span?(target[0]%w+1)+'–'+(target[1]%w+1):column+1
 $('where').textContent=(row+1)+' 行 · '+columns+' 列'
 $('cellCode').textContent=empty?'':P[c][0]
 $('cellCode').style.cssText=empty?'':'background:'+css[c]+';color:'+ink[c]
 $('cellName').textContent=empty?'本层空格':P[c][1]
 $('cellState').textContent=empty?'无需拼豆':placed?'已拼':tool===0&&c!==sel?'其他颜色':span?'待拼 '+(target[1]-target[0]+1)+' 颗':'待拼'
 $('pickHint').textContent=hover<0?'移入查看细节':empty?'':counts[st][c]?'右键取色':'本色已完成'
 if(hover>=0&&placed&&target&&c===sel&&!op){
  const [i,j]=target,goal=Math.floor(i/w)
  const dx=Math.max(0,i%w-column)-Math.max(0,column-j%w)
  $('pickHint').textContent=(spotlight?'黄框 ':'绿框 ')+arrowFor(dx,goal-row)+' '+(goal+1)+' 行'
 }
}
