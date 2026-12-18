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
 if(hover<0||op?.pan||space)return
 const s=scale,x=L+hover%w*s,y=T+Math.floor(hover/w)*s
 g.save()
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

function detailIndex(){
 if(hover>=0)return hover
 if(focus&&tool<=2)return focus[0]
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
 for(const stroke of [9,5]){
  g.lineWidth=stroke;g.strokeStyle=stroke===9?'#fff':'#006a5c'
  g.strokeRect(87,87,46,46)
 }
 const c=d[center],empty=c===255,placed=m[center]
 $('where').textContent=(row+1)+' 行 · '+(column+1)+' 列'
 $('cellCode').textContent=empty?'':P[c][0]
 $('cellCode').style.cssText=empty?'':'background:'+css[c]+';color:'+ink[c]
 $('cellName').textContent=empty?'本层空格':P[c][1]
 $('cellState').textContent=empty?'无需拼豆':placed?'已拼':tool===0&&c!==sel?'其他颜色':'待拼'
 $('pickHint').textContent=hover<0?'移入查看细节':empty?'':counts[st][c]?'右键取色':'本色已完成'
}
