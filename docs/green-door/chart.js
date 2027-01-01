
// Snapshot of garden-green-door@1, board 0. Index 255 is unoccupied.
const cells=atob('//////////////////////////////////////////////////////////////////////////////////8AAAD///////////////////////////////////////////8AAAD///8ACAkA////////////////////////////////////////AAAAAAgHAAAACAgFAAAAAAD/////////////////////////////////AAgJCQcHBQALCwAFAAAEBAEBAAAA////////////////////////////AAcHAAAFAAALAwQLAAgHBwAEBAQEBAAA/////////////////////////wAAAAsLAAgFAAoLAAUAAAABBAMDAwQEBAD//////////////////////wAAAAsKCwsABQAAAAUGAAAAAAIDAwMCAgEBAAD/////////////////AAgJCAALBAQKAAUAAAAAAAYGBgYGAAAAAgIBAwMAAP//////////////AAcHBwYACgsLCgAGBgYGBQgICAgIBQYGBgAAAgIDAwAA/////////////wAABQAACAAKCgAGCAgICAUICAgIBwUGBgYGAAACAgMDAP////////////8ACwAGCAgGAAAFCAgICAgFCQgIBwcFBgYGBgYAAAECBAMA////////////AAoABwUAAAAABggICAgIBQkIBwcHBQYGBgYGBgAAAQEDAwD//////////wAKAAYIBwAABgUICAgICAUJBwcHBwUGBgYGBgUGBgACAgMA////////////BgUABwUABggFCQgICAgFCAcHBwcFBgYGBgYFBgYAAQIDAwD/////////AAAAAwAABggIBQkICAgIBQgHBwcHBQYGBgYGBQYFBgACAgMA////////AAAACwsAAAYICAUJCAgIBwUHBwcHBwUGCAYGBgUGBQYAAQICAP///////wAACwMECwAHCAgFCQgIBwcFBwcHBwcFBggGBgYFBgUFAAECAgIA//////8AAAAKCwAACAgIBQkIBwcHBQcHBwcHBQYIBgYGBQYFBQYAAQEBAP///////wAAAAAHAAgICAUJBwcHBwUHAAAABwUGCAYGBgUFBQUGAAECAgD///////8AAAUABQYICAgFCAcHBwcFAAQEAwAFBggGBgYFBQUFBgABAgIA////////AAgHAAAHCAgIBQgHBwcHBQAEAwMABQYGBgYGBQYFBQUAAQICAP//////AAgHBgAABwgIBwUHBwcHBwUAAwICAAUGBgYGBgUGBQUFAAECAgD//////wAHBQAAAAcIBwcFBwcHBwcFBwAAAAcFBgYGBgYFBgUFBQABAgIA////////AAABAQAHBwcHBQcHBwcHBQcHBQUFBQYGBgYGBQUFBQUAAQEBAP///////wAEBAMCAAcHBwUHBwcHBwUHBwcHBwUGBgYGBgUFBQUAAQICAQD/////////AAQDAgAHBwcFBwcHBwcFBwcHBwcFBgYGBgYFBQUFAAECAgD//////////wAEAwIABgcHBQcHBwcHBQcHBwcHBQYGBgYGBQUFBQACAgIA//////////8ABAQCAgAGBwUHBwcHBwUHBwcHBwUGBgYGBQUFBQABAgICAP///////////wAEAgIAAAYFBwcHBgYFBwcHBgYFBgYGBQUFBQAAAgICAP////////////8ABAEBAgAABQYGBgYGBQYGBgYGBQYGBQUFBQAAAQEBAgAAAP///////////wABAwICAAAGBgYGBgUGBgYGBgUFBQUFBQAAAQICAQAICQD/////////////AAMDAgEAAAYGBgYFBgYGBgUFBQUFBQAAAQICAgAICAYA/////////////wAAAwMCAQAABQUGBQUFBQUFBQUFBQAAAQIAAAAIBgcFAP//////////////AAADAwECAQAAAAUFBQUFBQUAAgIBAgEACAkHBQcFAAD///////////////8AAAEBAgICAQEAAAAAAAAAAQEBAgIBAAcICAYFAAgIBwD///////////////8AAwMDAgICAQEBAQEBAQICAgICAQAFBQYHBggJBwYA////////////////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAUFBQcHBgUA////////////////AAIDCAgIAwQEBAQEBAQDAwMDAwICAgAAAAAAAAD/////////////////AAMECAgIAwMDAwMDAQMDAwMICAgDAwICAP///////////////////////wABAgICAgIBAQICAQICAgICAgICAgIBAQD/////////////////////////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//////////////////////////////////////////////////////////////////////w==')
const codes='H6 F10 G10 A13 A11 B9 B12 B8 B17 B29 E6 F14'.split(' ')
const hex='2C2C2C 874628 DA8C42 FEC667 FEDB99 2A5037 1A6E3D 1D9B54 9EB33E C6DF5F EB4172 FCADB2'.split(' ')
const byId=id=>document.getElementById(id)
const svg=document.querySelector('svg'),frame=byId('frame')
const counts=codes.map(()=>0), groups=codes.map(()=>'')
let grid='',labels=''
for(let j=0;j<=43;j++){
 const p=24*(j+1)
 grid+='<path d="M24 '+p+'h1032 M'+p+' 24v1032" stroke="'+(j%5===0||j===43?'#72877e':'#cbd5ce')+'" stroke-width="'+(j%5===0||j===43?2:0.7)+'"/>'
 if(j===43)break
 for(const edge of [12,1068]){
  labels+='<text x="'+edge+'" y="'+(p+17)+'">'+(j+1)+'</text><text x="'+(p+12)+'" y="'+(edge+5)+'">'+(j+1)+'</text>'
 }
}
for(let j=0;j<cells.length;j++){
 const k=cells.charCodeAt(j)
 if(k===255)continue
 counts[k]++
 const x=24*(1+j%43), y=24*(1+Math.floor(j/43))
 groups[k]+='<rect x="'+x+'" y="'+y+'" width="24" height="24"/><text x="'+(x+12)+'" y="'+(y+4+12)+'" fill="'+([0,1,5,6].includes(k)?'white':'#121c18')+'">'+codes[k]+'</text>'
}
svg.innerHTML=groups.map((s,k)=>'<g id="layer'+k+'" fill="#'+hex[k]+'" font-size="11">'+s+'</g>').join('')+grid+'<g fill="#244e40" font-size="14">'+labels+'</g>'
const buttons=codes.map((code,k)=>{
 const b=document.createElement('button')
 b.innerHTML='<i style="background:#'+hex[k]+'"></i>'+code
 b.setAttribute('aria-label',code+'，'+counts[k]+' 颗')
 b.onclick=()=>show(k)
 return b
})
for(const k of [0,1,2,3,4,5,6,7,8,9,10,11])byId('colors').append(buttons[k])
function show(k){
 buttons.forEach((b,i)=>{
  b.setAttribute('aria-pressed',String(i===k))
  byId('layer'+i).style.display=k<0||k===i?'':'none'
 })
 byId('all').setAttribute('aria-pressed',String(k<0))
 byId('info').textContent=k<0?'12 色 · 1272 颗':codes[k]+' · '+counts[k]+' 颗'
 history.replaceState(null,'',k<0?location.pathname+location.search:'#'+codes[k])
}
byId('all').onclick=()=>show(-1)
let scale=1
function zoom(next){
 const ratio=next/scale
 const x=(frame.scrollLeft+frame.clientWidth/2)*ratio,y=(frame.scrollTop+frame.clientHeight/2)*ratio
 scale=next
 svg.style.width=scale*100+'%'
 frame.scrollLeft=scale===1?0:x-frame.clientWidth/2
 frame.scrollTop=scale===1?0:y-frame.clientHeight/2
}
byId('fit').onclick=()=>zoom(1)
byId('less').onclick=()=>zoom(Math.max(1,scale-1))
byId('more').onclick=()=>zoom(Math.min(6,scale+1))
show(codes.indexOf(location.hash.slice(1)))
