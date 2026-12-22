// Compare bead colours in Oklab. Distances here are for choosing a bead,
// not for judging a whole drawing or a colour's importance to the subject.
const linearRGB=Array.from({length:256},(_,i)=>{
 const v=i/255
 return v<=.04045?v/12.92:((v+.055)/1.055)**2.4
})
// sRGB to Oklab, https://www.w3.org/TR/css-color-4/#color-conversion-code
function pictureLab(rgb){
 const r=linearRGB[rgb[0]],g=linearRGB[rgb[1]],b=linearRGB[rgb[2]]
 const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b)
 const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b)
 const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
 return [.2104542553*l+.793617785*m-.0040720468*s,
  1.9779984951*l-2.428592205*m+.4505937099*s,
  .0259040371*l+.7827717662*m-.808675766*s]
}
function labDistance2(a,b){
 return (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
}

// Use an n by n patch per bead. A single texture sample can miss a whole
// window or turn fine foliage into isolated light and dark specks.
function sampleCells(w,h,sub,n){
 const row=4*w*n,offsets=Array.from({length:n*n},(_,i)=>Math.floor(i/n)*row+4*(i%n))
 const axes=[4,row,row-4,row+4],tiny=Math.max(w,h)<24
 const means=new Uint8ClampedArray(4*w*h)
 // A small, fixed histogram estimates how much of the image each fill
 // covers. These bins never become the actual bead colours.
 const frequency=new Uint32Array(4096)
 const key=i=>((sub[i]>>4)<<8)|((sub[i+1]>>4)<<4)|(sub[i+2]>>4)
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
  const base=n*y*row+4*n*x
  let r=0,g=0,b=0
  for(const offset of offsets){
   const p=base+offset
   r+=sub[p];g+=sub[p+1];b+=sub[p+2]
   frequency[key(p)]++
  }
  means[i]=r/offsets.length;means[i+1]=g/offsets.length;means[i+2]=b/offsets.length;means[i+3]=255
 }
 const share=i=>frequency[key(i)]*4/sub.length
 const diff=(a,b)=>Math.max(Math.abs(sub[a]-sub[b]),Math.abs(sub[a+1]-sub[b+1]),Math.abs(sub[a+2]-sub[b+2]))
 function farthest(base,from){
  let end=from,spread=0
  for(const offset of offsets){
   const d=diff(from,base+offset)
   if(d>spread){spread=d;end=base+offset}
  }
  return end
 }
 // The centre itself can be antialiased. Find both ends of a possible
 // two-colour edge before voting, and ignore intermediate fringe samples.
 function flatFill(base){
  const middle=base+offsets[Math.floor(n*n/2)]
  const a=farthest(base,middle)
  if(a===middle)return middle
  if(diff(a,middle)<38)return -1
  const b=farthest(base,a)
  if(diff(a,b)<56)return -1
  let ca=0,cb=0
  for(const offset of offsets){
   if(diff(a,base+offset)<=12)ca++
   else if(diff(b,base+offset)<=12)cb++
  }
  if(ca+cb<.8*n*n)return -1
  // Let a small accent compete with a much larger background. At tiny
  // sizes a single bead can be most of an eye, window or flower.
  const fa=share(a),fb=share(b),boost=tiny?1.6:1.25
  if(fa<.06&&fb>.18)ca*=boost
  if(fb<.06&&fa>.18)cb*=boost
  let pick=ca===cb?(diff(a,middle)<diff(b,middle)?a:b):ca>cb?a:b
  const other=pick===a?b:a
  if(n>=3&&(!tiny||share(pick)>.06)&&diff(other,middle)<=12&&
     axes.some(step=>diff(other,middle+step)<=12&&diff(other,middle-step)<=12))pick=other
  return pick
 }
 // In a textured patch prefer a real sample near the mean. Modest local
 // contrast keeps a small highlight from fading into its neighbours.
 // If no sample is representative (e.g. fine multicolour checks), keep
 // the mean. Read neighbours from the unmodified array in every direction.
 function representative(base,i,x,y){
  const left=x?i-4:i,right=x<w-1?i+4:i,up=y?i-4*w:i,down=y<h-1?i+4*w:i
  function target(c){
   const near=(means[left+c]+means[right+c]+means[up+c]+means[down+c])/4
   const v=means[i+c]
   return v+Math.max(-18,Math.min(18,(v-near)*.4))
  }
  const r=target(0),g=target(1),b=target(2)
  let best=3*36**2,pick=-1
  for(const offset of offsets){
   const p=base+offset,d=(r-sub[p])**2+(g-sub[p+1])**2+(b-sub[p+2])**2
   if(d<best){best=d;pick=p}
  }
  return pick
 }
 const rgba=means.slice()
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
  const base=n*y*row+4*n*x
  let pick=flatFill(base)
  if(pick<0)pick=representative(base,i,x,y)
  if(pick>=0)for(let j=0;j<3;j++)rgba[i+j]=sub[pick+j]
 }
 return rgba
}

// Work from one immutable grid so choices cannot propagate along a row.
// A diagonal counts as a connection. A replacement needs an edge neighbour
// and support from at least one more bead of that colour.
function tidyGrid(w,h,grid,rgb,samples=null){
 const labs=rgb.map(pictureLab)
 const distances=labs.map(a=>labs.map(b=>Math.sqrt(labDistance2(a,b))))
 const result=Uint8Array.from(grid),votes=new Uint8Array(rgb.length)
 const offsets=[-1,1,-w,w,-w-1,-w+1,w-1,w+1]
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
  const c=grid[i]
  if((x&&grid[i-1]===c)||(x<w-1&&grid[i+1]===c)||grid[i-w]===c||grid[i+w]===c)continue
  votes.fill(0)
  for(let k=0;k<8;k++){
   if(!x&&(k===0||k===4||k===6)||x===w-1&&(k===1||k===5||k===7))continue
   const next=grid[i+offsets[k]]
   if(next!==undefined)votes[next]+=k<4?2:1
  }
  if(votes[c])continue
  let best=0,source
  for(let k=0;k<4;k++){
   if(!x&&k===0||x===w-1&&k===1)continue
   const t=grid[i+offsets[k]]
   if(t===undefined||votes[t]<3)continue
   const d=distances[c][t]
   if(d>.22)continue
   const threshold=Math.min(.115,.05+.008*votes[t])
   // For a quantized photo a cell may lie almost exactly between two
   // palette colours. Check the original before resolving that tie.
   let cost=d
   if(samples){
    source??=pictureLab(samples.subarray(4*i,4*i+3))
    const delta=Math.sqrt(labDistance2(source,labs[t]))-Math.sqrt(labDistance2(source,labs[c]))
    cost=Math.max(d*.52,delta*1.5)
   }
   if(threshold-cost>best){best=threshold-cost;result[i]=t}
  }
 }
 return result
}
if(typeof module!=='undefined')module.exports={tidyGrid,sampleCells,pictureLab,labDistance2}
