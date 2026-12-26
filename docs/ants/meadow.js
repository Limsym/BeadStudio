// A small pixel landscape painted at an integral resolution on each resize.
export function meadow(canvas){
 const w=canvas.width=Math.round(innerWidth/Math.max(2,Math.min(3.6,innerWidth/450)))
 const h=canvas.height=Math.round(innerHeight*w/innerWidth)
 const g=canvas.getContext('2d')
 let seed=39
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const r=(a,b)=>Math.floor(a+random()*(b-a+1))
 function rect(x,y,width,height,color){
  g.fillStyle=color
  g.fillRect(Math.round(x),Math.round(y),Math.round(width),Math.round(height))
 }
 function oval(x,y,a,b,color){
  for(let j=-b;j<=b;j++){
   const d=Math.round(a*Math.sqrt(1-j*j/(b+.2)**2))
   rect(x-d,y+j,2*d+1,1,color)
  }
 }
 const sky=g.createLinearGradient(0,0,0,h*.63)
 sky.addColorStop(0,'#81d5fb')
 sky.addColorStop(.65,'#b8edf6')
 sky.addColorStop(1,'#fffbc4')
 rect(0,0,w,h,sky)
 function cloud(x,y,s){
  const puffs=[[0,0,6],[6,-3,8],[15,-9,9],[24,-6,7],[32,-2,6],[40,0,3]]
  for(let i=0;i<3;i++){
   const c=['#ccedf6','#ebfafa','#fffef2'][i]
   for(const [u,v,a] of puffs)
    oval(x+(u-i*.8)*s,y+(v-i*1.4)*s,Math.ceil(a*s),Math.ceil(a*s*.8),c)
   rect(x-s*4,y-(i*3)*s,45*s,(6-i*2)*s,c)
  }
  rect(x-13*s,y+2*s,14*s,s+1,'#fffef2')
  rect(x+40*s,y+3*s,10*s,s,'#fffef2')
 }
 const s=Math.max(.7,Math.min(w/350,h/220))
 cloud(w*.12,h*.115,s*.82)
 cloud(w*.65,h*.16,s*.65)
 cloud(w*.83,h*.28,s*1.2)
 cloud(-10,h*.38,s*1.38)
 for(let i=0;i<w/12;i++)rect(r(0,w),r(.05*h,.5*h),r(2,11),1,'#ffffff60')
 for(let i=0;i<13;i++){
  const x=r(0,w),y=r(4,.47*h)
  rect(x-1,y,3,1,'#fffef3')
  rect(x,y-1,1,3,'#fffef3')
 }
 for(let i=0;i<3;i++){
  const a=['#9cd9d6','#77c9bc','#51aaa1'][i]
  const b=['#c0e6cf','#9cdcc2','#76c8a4'][i]
  for(let x=0;x<w;x+=2){
   const y=h*(.48+i*.068)+Math.sin(x*.047+3*i)*10+Math.cos(x*.081+i)*4+Math.sin(x*.017)*6
   rect(x,y,2,h-y,a)
   rect(x,y,2,r(1,3),b)
   if(i&&random()<.5){
    const t=r(3,11)
    for(let j=0;j<t;j++)rect(x-j*.28,y-t+j,1+j*.62,2,a)
   }
  }
 }
 // Foliage silhouettes, flecks of light and stepped leaf edges.
 const back=['#3d9980','#5ab675','#83cf70','#b4df78']
 const green=['#196d67','#278858','#4eae52','#85cc50']
 const bright=['#358b4d','#59ad42','#8cc94a','#c0e34d']
 function leaves(x,y,a,colors){
  const b=Math.round(a*.78)
  oval(x,y,a,b,colors[0])
  for(let i=0;i<12;i++){
   const angle=i*Math.PI/6
   const d=Math.ceil(a*r(3,5)/10)
   oval(x+Math.cos(angle)*a*.78,y+Math.sin(angle)*b*.78,d,Math.ceil(.8*d),colors[0])
  }
  for(let k=1;k<4;k++){
   for(let i=0;i<14;i++){
    const t=r(-a*.92,a*.92)
    const j=y-b*((k-1)*.34+.19)+Math.abs(t)*.38+r(-a*.2,a*.1)
    const d=Math.max(1,Math.ceil(a*r(18,39)/100/k))
    oval(x+t,j,d,Math.ceil(.73*d),colors[k])
    if(k===3)rect(x+t+2,j-2,2,1,colors[3])
   }
  }
 }
 for(let x=0;x<w+20;x+=r(8,16))leaves(x,r(h*.64,h*.72),r(10,18),back)
 function tree(x,y,a){
  const ht=Math.floor(a*2.8)
  for(let j=0;j<ht;j++){
   const dx=Math.round(Math.sin(j*.13)*1.5)
   const d=Math.ceil(a*(.16+.22*(j/ht)**7))
   rect(x-d+dx,y-ht+j,d*2,1,'#624544')
   rect(x-d+dx+1,y-ht+j,d,1,'#a5623c')
   if(j%9<6)rect(x-d+dx+1,y-ht+j,1,1,'#df9952')
   if(j<ht*.53)rect(x+Math.floor((j-ht*.53)*.9),y-ht+j,a*.21,2,'#734236')
  }
  leaves(x-a*.56,y-ht*.76,Math.floor(a*.76),green)
  leaves(x+a*.66,y-ht*.78,Math.floor(a*.75),green)
  leaves(x,y-ht,a,bright)
 }
 const ground=h*.715
 rect(0,ground,w,h-ground,'#b6df5d')
 for(let j=0;j<w;j+=6)rect(j,ground,6,r(2,5),'#8fcd5b')
 for(let i=0;i<2;i++){
  const x=i?w-10:10
  tree(x,ground+8,Math.round(s*22))
  for(let j=0;j<4;j++)
   leaves(x+(i?-1:1)*r(-8,33),ground+4,r(8,14),j%2?bright:green)
 }
 function tuft(x,y,color){
  rect(x,y,1,3,color);rect(x-2,y+1,1,1,color)
  rect(x-1,y+2,4,1,color);rect(x+2,y,1,2,color)
 }
 for(let x=0;x<w;x++){
  const trail=h*.9+(Math.sin(x*.028+1)+Math.cos(x*.04))*.018*h+r(-1,1)
  rect(x,trail,1,h-trail,'#edb762')
  rect(x,trail+3,1,h-trail,'#ffd98a')
  if(random()<.33)rect(x,trail-2,2,2,'#d9ed73')
 }
 for(let i=0;i<w*.7;i++){
  const x=r(0,w),y=r(ground+7,h-1)
  if(y<h*.85){
   const c=['#8dc747','#dced75','#74bd52'][r(0,2)]
   if(i%3)rect(x,y,r(2,6),1,c)
   else tuft(x,y,c)
  }else if(y>h*.93)rect(x,y,r(1,5),r(1,2),i%2?'#ffedac':'#f3bb72')
 }
 function flower(x,y,c){
  rect(x,y,1,6,'#359457')
  rect(x-2,y+3,2,1,'#359457')
  rect(x-2,y-1,5,3,c);rect(x-1,y-2,3,5,c);rect(x,y,1,1,'#f99932')
 }
 function cap(x,y,a){
  rect(x-a*.42,y,a*.84,a+2,'#864c32')
  rect(x-a*.31,y+1,a*.62,a,'#ffedb7')
  oval(x,y,a,Math.round(.38*a),'#aa4333')
  for(let j=-a;j<=0;j++){
   const d=Math.floor(a*Math.sqrt(1-j*j/(a+1)**2))
   rect(x-d,y+j,d*2+1,1,j<-a*.26?'#fa553c':'#de3b2b')
  }
  oval(x-a*.32,y-a*.57,Math.round(a*.22),Math.round(a*.17),'#fff9d5')
  oval(x+a*.55,y-a*.32,Math.round(a*.15),1,'#fff9d5')
 }
 const petals=['#fffcea','#ff9aab','#fffcea','#ffcc44']
 for(let i=0;i<2;i++){
  const side=x=>i?w-1-x:x
  for(let j=0;j<7;j++)flower(side(r(5,.18*w)),r(.74*h,.85*h),petals[r(0,3)])
  for(let j=0;j<7;j++)leaves(side(j*10),h+4+j,r(12,22),j%2?green:bright)
  const x=side(28)
  cap(x,h-24,10);cap(side(43),h-18,6)
  for(let j=0;j<9;j++)flower(side(r(0,64)),h-r(4,15),petals[r(0,3)])
  leaves(side(0),h-30,15,green)
  leaves(side(1),5,20,green)
  leaves(side(19),-6,16,bright)
 }
}
