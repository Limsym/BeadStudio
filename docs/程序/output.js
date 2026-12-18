function chart(s){
 let d=s?layers[s]:finalGrid,o=d.map(c=>c===255?0:s)
 let S=26,M=64,W=Math.max(1200,w*S+2*M),H=h*S,u=222,cols=Math.floor((W-100)/258),list=P.map((_,i)=>i).filter(c=>s?nums[s][c]:d.includes(c))
 let a=make(W,H+u+135+Math.ceil(list.length/cols)*55),g=a.getContext('2d')
 g.fillStyle='#fffef9';g.fillRect(0,0,W,a.height);g.textBaseline='middle'
 function label(x,y,t,f=25,c='#234144'){g.fillStyle=c;g.font='600 '+f+'px "Microsoft YaHei UI",sans-serif';g.fillText(t,x,y,W-2*M)}
 label(M,57,base+'      ·      '+(s?pad(s)+'   '+lessons[s][0]:'整幅色号图'),42)
 label(M,125,w+' × '+h+'     /     '+fmt(s?steps[s]:d.length)+' 颗     /     每 8 格一组     /     '+(s?'只拼带色号的格子，淡色显示前序图层。':'从左上角第 1 行、第 1 列开始。'),24,'#427872')
 g.textAlign='center'
 for(let x=0;x<w;x++)for(let y=0;y<h;y++){
 let i=x+y*w,c=d[i],p=M+x*S,q=u+y*S
 if(s&&c===255)c=topAt(i,s-1,false);if(c!==255){g.globalAlpha=s&&o[i]<s?.21:1;g.fillStyle=css[c];g.fillRect(p,q,S,S);g.globalAlpha=1
 if(!s||s===o[i]){g.fillStyle=ink[c];g.font='bold 15px Consolas,monospace';g.fillText(P[c][0],p+S/2,q+S/2+1)}}
 }
 for(let k=0;k<2;k++)for(let i=0;i<=(k?h:w);i++){
 let p=M+(k?0:i*S),q=u+(k?i*S:0)
 g.strokeStyle=i%8?'#41504f33':'#1d4146c9';g.lineWidth=i%8?1:2;g.beginPath();g.moveTo(p,q);g.lineTo(p+(k?w*S:0),q+(k?0:H));g.stroke()
 if(i<(k?h:w))for(let j of [0,1])label(k?(j?w*S+1.5*M:M/2):p+S/2,k?q+S/2:(j?u+H+28:u-28),i+1,i%8?14:16,i%8?'#516767':'#007565')
 }
 g.textAlign='left';list.forEach((c,i)=>{let x=M+i%cols*(W-2*M)/cols,y=u+H+98+Math.floor(i/cols)*55;g.drawImage(beads[c],x,y-20,40,40)
 label(x+51,y,P[c][0]+'  '+P[c][1]+'  × '+(s?nums[s][c]:d.reduce((n,v)=>n+(v===c),0)),21)})
 return a
}
function result(which,through=N){
 let S=16,a=make(w*S,h*S),g=a.getContext('2d')
 g.fillStyle=which?'#f7f4ea':'#776461';g.fillRect(0,0,a.width,a.height)
 finalGrid.forEach((c,i)=>{if(which)c=topAt(i,through,true);if(c===255)return;let u=i%w*S,v=Math.floor(i/w)*S;if(pixel){g.fillStyle=css[c];g.fillRect(u,v,S,S)}else g.drawImage(beads[c],u,v,S,S)})
 return a
}
function download(url,file){let el=document.createElement('a');el.href=url;el.download=file;el.click();$('modal').close()}
function savePng(canvas,name){
 canvas.toBlob(blob=>{
  if(!blob){note('图片过大，请换桌面浏览器');return}
  const url=URL.createObjectURL(blob)
  download(url,name+'.png')
  setTimeout(()=>URL.revokeObjectURL(url),60000)
 })
}
function styleSuffix(){return pixel?'-方块像素':'-拼豆'}
function output(s){
 const name=s<0?(s===-1?'我的作品':'完整示范')+styleSuffix():s?pad(s)+lessons[s][0]:'总图'
 savePng(s<0?result(s===-1):chart(s),base+'-'+w+'-'+name)
}

// Use exactly the same composite for viewing and exporting. The timeline is
// independent of the drawing layer, camera, tools and undo history.
function updateReview(){
 const layer=+$('through').value
 const count=filled.slice(1,layer+1).reduce((a,b)=>a+b,0)
 $('earlier').disabled=layer<=1
 $('later').disabled=layer>=N
 $('viewStats').textContent=w+' × '+h+'　·　'+fmt(count)+' 颗　·　'+(pixel?'方块像素':'拼豆')
 $('viewLayer').textContent='叠加至 '+pad(layer)+' / '+pad(N)+'　'+lessons[layer][0]
 $('through').setAttribute('aria-valuetext',$('viewLayer').textContent)
 const canvas=result(true,layer)
 canvas.setAttribute('aria-label',base+'，已拼至第 '+layer+' 层')
 canvas.classList.toggle('pixel',pixel)
 $('frame').replaceChildren(canvas)
 $('exportView').disabled=!count
}
function openReview(){
 if(op||!filled.some(Boolean))return
 $('through').max=N
 $('through').value=filled.findLastIndex(n=>n>0)
 $('timeline').hidden=N===1
 $('viewTitle').textContent=base
 updateReview()
 $('viewer').showModal()
}
$('review').onclick=openReview
$('earlier').onclick=()=>{$('through').stepDown();updateReview()}
$('later').onclick=()=>{$('through').stepUp();updateReview()}
$('through').oninput=updateReview
$('exportView').onclick=()=>{
 const layer=+$('through').value
 savePng($('frame').firstChild,base+'-'+w+'-我的作品'+(layer<N?'-至第'+pad(layer)+'层':'')+styleSuffix())
}
$('resume').onclick=$('closeView').onclick=()=>$('viewer').close()
$('viewer').onclose=()=>$('frame').replaceChildren()
$('backup').onclick=()=>download('data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(snapshot())),base+'-'+w+'-进度.json')
$('restore').onclick=()=>$('input').click()
$('input').onchange=async e=>{let f=e.target.files[0];if(!f)return;e.target.value=''
 try{
 if(f.size>5000000)throw Error()
 let a=JSON.parse(await f.text())
 if(ART.legacy?.book&&a.format===ART.legacy.book){
 let entries=a.boards.map(convert)
 if(!entries.length||!confirm('导入旧随身版的全部尺寸？将覆盖本作品对应的尺寸，其他作品不变。'))return
 entries.forEach(v=>snapshots[v.size]=v)
 a=entries.find(v=>parseInt(v.size)===a.current)||entries[0]
 }else{
 a=convert(a)
 if(!confirm('用备份覆盖当前作品 '+a.size+' 的进度？其他尺寸不受影响。'))return
 }
 load(ART.boards.findIndex(b=>sizeID(b)===a.size),a);$('modal').close();note('进度已恢复')
 }catch{alert('文件格式或作品不匹配，未导入。')}}
$('reset').onclick=()=>{if(confirm('清空 '+w+' × '+h+' 的进度？此操作无法撤销，建议先保存进度文件。')){load(+$('size').value,{stage:1,placed:encode(new Uint8Array(m.length*Math.ceil(N/8)))});$('modal').close()}}
$('demo').onclick=()=>output(-2)
$('packArt').onclick=()=>{
 if(online&&deferredArt.has(ART)){
  download('./'+deferredArt.get(ART).file,base+'.bead.json')
  return
 }
 let url=URL.createObjectURL(new Blob([JSON.stringify(ART)],{type:'application/json'}))
 download(url,base+'.bead.json');setTimeout(()=>URL.revokeObjectURL(url),60000)
}
$('one').onclick=()=>output(st);$('all').onclick=()=>output(0);$('mine').onclick=()=>output(-1)
function dialog(help){$('caption').textContent=help?'跟着图层拼一幅画':'存档与导出';$('how').hidden=!help;$('manage').hidden=help;$('filedesc').textContent=w+' × '+h+'　/　第 '+st+' 层　'+lessons[st][0]+'。导出风格为'+(pixel?'方块像素':'拼豆')+'。我的作品只包含已拼的部分。'+(online?'换设备请备份本尺寸进度，自制图还需下载作品包。':'显示「已写入文件」后可复制整个文件夹。');$('modal').showModal();$('modal').scrollTop=0}
$('close').onclick=()=>$('modal').close();$('help').onclick=()=>dialog(true);$('files').onclick=()=>dialog(false)
ref.onload=draw
