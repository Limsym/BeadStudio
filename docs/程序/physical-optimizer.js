// Stage two: deterministic joint mapping and quality/diversity screening.
// Pure computation. Uses the existing digital palette and visible composite,
// never writes to an artwork, grid, progress or local storage.
const PhysicalOptimizer=(()=>{
const assert={ok:(v,message)=>{if(!v)throw Error(message||'Physical optimizer invariant')}}
const lib=PhysicalColorLibrary;
const labHex=hex=>physicalLab(hex.match(/../g).map(v=>parseInt(v,16))).map(v=>100*v)
const L=lib.colors.map(c=>labHex(c[2])),asLab=c=>labHex(c[2]),recommend=physicalRecommendations;
const sub=(a,b)=>a.map((v,i)=>v-b[i]),sq=a=>a.reduce((s,x)=>s+x*x,0),norm=a=>Math.sqrt(sq(a));
const id=new Map(lib.colors.map((c,i)=>[c[0],i]));
const chroma=v=>Math.hypot(v[1],v[2]);
const hueError=(p,q)=>{
 const a=chroma(p),b=chroma(q);if(a<1e-9||b<1e-9)return 180;
 return Math.acos(Math.max(-1,Math.min(1,(p[1]*q[1]+p[2]*q[2])/(a*b))))*180/Math.PI;
};
function mulWeight(values){const s=values.reduce((a,b)=>a+b,0),q=values.reduce((a,b)=>a+Math.sqrt(b),0);return values.map(x=>.75*x/s+.25*Math.sqrt(x)/q)}
function makeModel(palette,raw,w,h,allowed){
 const indices=[...new Set(raw)].filter(x=>x!==255).sort((a,b)=>a-b),rel=new Map(indices.map((v,i)=>[v,i]));
 const grid=Array.from(raw,c=>c===255?255:rel.get(c)),pal=indices.map(i=>palette[i]),lab=pal.map(asLab),n=pal.length;
 assert.ok(grid.every(x=>x===255||Number.isInteger(x)&&x<n));
 const count=Array(n).fill(0),pairs=new Map();
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,u=grid[i];if(u===255)continue;count[u]++;
  for(const j of [x+1<w?i+1:-1,y+1<h?i+w:-1]){
   if(j<0)continue;const v=grid[j];if(v===255||v===u)continue;const [a,b]=u<v?[u,v]:[v,u];const key=a*n+b;pairs.set(key,(pairs.get(key)||0)+1);
  }
 }
 const weights=mulWeight(count),edges=[...pairs].map(([k,count])=>{const i=Math.floor(k/n),j=k%n,d=sub(lab[i],lab[j]);return {i,j,count,d,dist:norm(d)}}),edgeweights=mulWeight(edges.map(e=>e.count));
 edges.forEach((e,k)=>e.weight=edgeweights[k]);
 const allowedSet=new Set(allowed);assert.ok(allowedSet.size&&allowed.every(x=>id.has(x)));
 // Match the exact stage-one ranking; limit default stage-two search to 15 close choices.
 const ranks=Array.from(recommend(pal),r=>Array.from(r,x=>x.code).filter(c=>allowedSet.has(c)).map(c=>id.get(c)));
 const costs=lab.map((p,i)=>L.map(q=>sq(sub(p,q))*weights[i]));
 const neighbor=Array.from({length:n},()=>[]);edges.forEach(e=>{neighbor[e.i].push(e);neighbor[e.j].push(e)});
 const area=count.map(c=>c/count.reduce((s,x)=>s+x,0));
 // T is independent of the boundary metric. Penalize area-weighted chroma
 // and hue drift, and systematic shifts in average L, a, b and chroma.
 const toneLocal=lab.map((p,i)=>L.map(q=>{
  const dc=chroma(q)-chroma(p),dl=q[0]-p[0],ab2=(q[1]-p[1])**2+(q[2]-p[2])**2;
  return area[i]*(dc*dc+.5*Math.max(0,ab2-dc*dc)+.25*dl*dl);
 }));
 const toneDiff=lab.map((p,i)=>L.map(q=>[q[0]-p[0],q[1]-p[1],q[2]-p[2],chroma(q)-chroma(p)].map(x=>x*area[i])));
 const overCost=lab.map((p,i)=>L.map(q=>area[i]*Math.max(0,chroma(q)-chroma(p))**2));
 return {w,h,grid,pal,n,lab,count,area,indices,edges,weights,neighbor,ranks,costs,toneLocal,toneDiff,overCost,allowedSet};
}
function pairCost(e,p,q){
 const d=sub(L[p],L[q]);
 const lost=Math.max(0,e.dist-norm(d));
 // Penalize the change in the complete perceptual contrast vector, loss of
 // edge contrast, and reversal of clearly separated original lightness.
 const inv=Math.abs(e.d[0])>=2.5?Math.max(0,-Math.sign(e.d[0])*d[0]):0;
 const strongLoss=e.dist>=6?Math.max(0,.5*e.dist-norm(d)):0;
 return e.weight*(sq(sub(d,e.d))+1.5*lost*lost+2*inv*inv+16*strongLoss*strongLoss);
}
function globalTone(m,vec){const sum=[0,0,0,0];vec.forEach((c,i)=>m.toneDiff[i][c].forEach((v,k)=>sum[k]+=v));return sum;}
function detailScore(m,vec){let u=0,p=0,t=0,o=0;vec.forEach((c,i)=>{u+=m.costs[i][c];t+=m.toneLocal[i][c];o+=m.overCost[i][c]});for(const e of m.edges)p+=pairCost(e,vec[e.i],vec[e.j]);t+=sq(globalTone(m,vec));return {u,p,t,o}}
function score(m,vec,lambda,mu=0,nu=0){const {u,p,t,o}=detailScore(m,vec);return u+lambda*p+mu*t+nu*o}
let state=0x5582;const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function solve(m,lambda=1.5,locked={},starts=20,mu=0,nu=0){
 state=0x5582;
 const base=m.ranks.map(r=>r[0]);
 // The joint objective must not buy local contrast improvements by moving a
 // color to a distant hue or creating a large saturation error. Baseline is
 // always feasible; explicit user locks override these default guardrails.
 const options=m.ranks.map((r,i)=>{
  if(Object.hasOwn(locked,i))return [id.get(locked[i])];
  const p=m.lab[i],q=L[base[i]],nearest=norm(sub(p,q)),c=chroma(p),bc=chroma(q),h=hueError(p,q);
  return r.slice(0,15).filter(j=>{
   if(j===base[i])return true;const t=L[j],tc=chroma(t);
   return norm(sub(p,t))<=nearest+Math.max(1.5,.20*nearest)&&
    Math.abs(tc-c)<=Math.abs(bc-c)+1.5&&
    (c<3.5||((tc>=Math.min(bc,c*.55))&&hueError(p,t)<=h+10));
  });
 });
 for(const x of Object.values(locked))assert.ok(m.allowedSet.has(x));
 const inds=Array.from({length:m.n},(_,i)=>i);let best=null,bestScore=Infinity;
 const initial=base.map((c,i)=>Object.hasOwn(locked,i)?id.get(locked[i]):c);
 // Protect every originally salient boundary that the initial feasible
 // mapping retained. Prevent newly severe contrast collapse, not just an
 // improvement in aggregate error. Locks are applied before establishing
 // the reference for this guard so intentional choices remain possible.
 const ref=e=>sub(L[initial[e.i]],L[initial[e.j]]);
 const guard=new Set(m.edges.filter(e=>e.dist>=6&&norm(ref(e))>=.5*e.dist));
 const lightGuard=new Set(m.edges.filter(e=>Math.abs(e.d[0])>=2.5&&Math.sign(e.d[0])*ref(e)[0]>=-0.5));
 const mergeGuard=new Set(m.edges.filter(e=>e.dist>=3&&initial[e.i]!==initial[e.j]));
 const admissible=(e,p,q)=>(!guard.has(e)||norm(sub(L[p],L[q]))>=.5*e.dist-1e-10)&&(!lightGuard.has(e)||Math.sign(e.d[0])*(L[p][0]-L[q][0])>=-0.5)&&(!mergeGuard.has(e)||p!==q);
 for(let k=0;k<starts;k++){
  let v=initial.slice();
  if(k%3===0&&k>0)for(const i of shuffle(inds.slice())){
   const o=options[i],c=o[Math.floor(random()*Math.min(o.length,5))];
   if(m.neighbor[i].every(e=>admissible(e,e.i===i?c:v[e.i],e.j===i?c:v[e.j])))v[i]=c;
  }
  for(let iter=0;iter<40;iter++){
   let changed=0;
   const order=k===0&&iter===0?inds.slice().sort((i,j)=>m.count[j]-m.count[i]):shuffle(inds.slice());
   for(const i of order){
    let chosen=v[i],min=Infinity;
    const prev=v[i],global=globalTone(m,v);
    for(const c of options[i]){
     if(!m.neighbor[i].every(e=>admissible(e,e.i===i?c:v[e.i],e.j===i?c:v[e.j])))continue;
     let s=m.costs[i][c];for(const e of m.neighbor[i])s+=lambda*pairCost(e,e.i===i?c:v[e.i],e.j===i?c:v[e.j]);
     if(mu)s+=mu*(m.toneLocal[i][c]+sq(global.map((g,k)=>g-m.toneDiff[i][prev][k]+m.toneDiff[i][c][k])));
     if(nu)s+=nu*m.overCost[i][c];
     if(s<min-1e-10||Math.abs(s-min)<1e-10&&c===v[i]){min=s;chosen=c}
    }
    if(chosen!==v[i]){v[i]=chosen;changed++}
   }
   if(!changed)break;
  }
  const s=score(m,v,lambda,mu,nu);if(s<bestScore-1e-10){best=v;bestScore=s}
 }
 assert.ok(bestScore<=score(m,initial,lambda,mu,nu)+1e-7);
 assert.ok(best.every(c=>m.allowedSet.has(lib.colors[c][0])));
 assert.ok(m.edges.every(e=>admissible(e,best[e.i],best[e.j])));
 return best;
}
function metrics(m,v){
 const d=v.map((c,i)=>norm(sub(m.lab[i],L[c]))),total=m.count.reduce((a,b)=>a+b,0),edgeTotal=m.edges.reduce((s,e)=>s+e.count,0);
 let edgeSq=0,lossSq=0,weak=0,merged=0,flipped=0,strong=0;
 for(const e of m.edges){const q=sub(L[v[e.i]],L[v[e.j]]);edgeSq+=e.count*sq(sub(e.d,q));lossSq+=e.count*Math.max(0,e.dist-norm(q))**2;
  if(e.dist>=6){strong+=e.count;if(norm(q)<.5*e.dist)weak+=e.count}
  if(v[e.i]===v[e.j])merged+=e.count;
  if(Math.abs(e.d[0])>=2.5&&Math.sign(e.d[0])*q[0]<-0.5)flipped+=e.count;
 }
 const bias=globalTone(m,v), origC=m.lab.reduce((s,p,i)=>s+m.area[i]*chroma(p),0);
 let chromaMAE=0,lightMAE=0,hueSum=0,hueWeight=0,oversat=0,undersat=0;
 v.forEach((c,i)=>{
  const p=m.lab[i],q=L[c],dc=chroma(q)-chroma(p),a=m.area[i];
  chromaMAE+=a*Math.abs(dc);lightMAE+=a*Math.abs(q[0]-p[0]);
  // Ignore hue angle on almost-neutral pixels. Weight by original chroma.
  if(chroma(p)>=3.5){hueSum+=a*chroma(p)*hueError(p,q);hueWeight+=a*chroma(p)}
  if(dc>3)oversat+=a;
  if(dc<-3)undersat+=a;
 });
 return {colors:new Set(v).size,meanColor:d.reduce((s,v,i)=>s+v*m.count[i],0)/total,maxColor:Math.max(...d),edgeRMS:Math.sqrt(edgeSq/Math.max(1,edgeTotal)),contrastLossRMS:Math.sqrt(lossSq/Math.max(1,edgeTotal)),severelyWeakened:weak,strongEdges:strong,collapsedEdges:merged,reversedLightness:flipped,edgeTotal,meanLightBias:bias[0],meanABShift:Math.hypot(bias[1],bias[2]),meanChromaBias:bias[3],chromaBiasPct:100*bias[3]/Math.max(origC,.1),chromaMAE,lightMAE,hueMAE:hueWeight?hueSum/hueWeight:0,overChromaPct:100*oversat,underChromaPct:100*undersat,...detailScore(m,v)};
}

const LIMITS=Object.freeze({maxCandidates:3,minRms:1.15,minDistinctArea:5,minMean:0.25,distinctThreshold:3});
const AXIS_EPS=[.025,.025,.045]; // meaningful relative gain: color, edges, tone
function qualityGuard(candidate,base){
 const m=candidate.metrics,b=base.metrics,why=[];
 if(m.meanColor>b.meanColor+Math.max(.35,.12*b.meanColor))why.push('单色偏差过大');
 if(m.edgeRMS>b.edgeRMS*1.03||m.contrastLossRMS>b.contrastLossRMS*1.10)why.push('色块层次退步');
 if(m.severelyWeakened>b.severelyWeakened||m.reversedLightness>b.reversedLightness)why.push('明显边界或明暗反转增多');
 if(m.collapsedEdges>b.collapsedEdges+Math.max(1,.005*b.edgeTotal))why.push('额外合色过多');
 if(Math.abs(m.chromaBiasPct)>Math.max(16,Math.abs(b.chromaBiasPct)+8)||m.overChromaPct>b.overChromaPct+15||m.chromaMAE>b.chromaMAE+.45)why.push('彩度偏移过大');
 if(m.hueMAE>b.hueMAE+2||Math.abs(m.meanLightBias)>Math.abs(b.meanLightBias)+2.5)why.push('色相或明度退步');
 return why;
}
function axes(v,b){
 const m=v.metrics,base=b.metrics,ratio=(x,y,floor=.001)=>1+(x-y)/Math.max(y,floor);
 return [ratio(m.meanColor,base.meanColor),.5*ratio(m.edgeRMS,base.edgeRMS)+.5*ratio(m.contrastLossRMS,base.contrastLossRMS),ratio(m.t+1.5*m.o,base.t+1.5*base.o,1)];
}
function distance(a,v,w,toLab){
 let sum=0,sq=0,area=0,large=0;
 for(let i=0;i<a.counts.length;i++){
  const n=a.counts[i],p=toLab(v.render[i]),q=toLab(w.render[i]),d=Math.hypot(...p.map((x,j)=>x-q[j]));
  sum+=n*d;sq+=n*d*d;if(d>=LIMITS.distinctThreshold)area+=n;if(d>=6)large+=n;
 }
 return {rms:Math.sqrt(sq/a.pixels),mean:sum/a.pixels,areaPct:100*area/a.pixels,largePct:100*large/a.pixels};
}
function visuallyDifferent(d){return d.rms>=LIMITS.minRms&&d.mean>=LIMITS.minMean&&(d.areaPct>=LIMITS.minDistinctArea||d.largePct>=2&&d.rms>=2);}
const dominates=(a,b)=>a.every((v,j)=>v<=b[j]+1e-9)&&a.some((v,j)=>v<b[j]-1e-9);
const balance=a=>.5*a[0]+.3*a[1]+.2*a[2];
function selectCandidates(art,toLab){
 const base=art.variants.find(v=>v.id==='base');assert.ok(base,'Stage-one fallback is required');
 const byKey=new Map();for(const v of [base,...art.variants.filter(v=>v!==base)]){const key=v.codes.join('|');if(byKey.has(key))byKey.get(key).aliases.push(v.id);else byKey.set(key,{...v,aliases:[v.id]});}
 const unique=[...byKey.values()];
 const screened=unique.map(v=>({...v,axes:axes(v,base),rejected:qualityGuard(v,base)}));
 const eligible=screened.filter(v=>!v.rejected.length);
 const pareto=eligible.filter(v=>!eligible.some(q=>q!==v&&dominates(q.axes,v.axes)));
 assert.ok(eligible.some(v=>v.id==='base'));
 // The first recommendation is a conservative, high-quality starting point.
 // It can replace the nearest-color fallback if it has a real balance gain.
 const conservative=eligible.filter(v=>v.metrics.meanColor<=base.metrics.meanColor*1.05+.01&&v.metrics.overChromaPct<=base.metrics.overChromaPct+4&&Math.abs(v.metrics.chromaBiasPct)<=Math.max(8,Math.abs(base.metrics.chromaBiasPct)+3));
 const ordered=conservative.slice().sort((a,b)=>balance(a.axes)-balance(b.axes)||a.id.localeCompare(b.id));
 const fallback=eligible.find(v=>v.id==='base');
 const first=balance(ordered[0].axes)<balance(fallback.axes)-.005?ordered[0]:fallback;
 const selected=[{...first,reason:'综合保守推荐'}];
 // A follow-on option must supply a meaningful new quality advantage and be
 // visibly different from every already selected option. No fixed quota.
 while(selected.length<LIMITS.maxCandidates){
  const best=[0,1,2].map(j=>Math.min(...selected.map(v=>v.axes[j])));
  const choices=[];
  for(const v of pareto){
   if(selected.some(q=>q.id===v.id))continue;
   const distances=selected.map(q=>distance(art,v,q,toLab));if(!distances.every(visuallyDifferent))continue;
   const gains=best.map((b,j)=>(b-v.axes[j])/Math.max(b,.001));
   const good=gains.map((g,j)=>g>=AXIS_EPS[j]?g:0);const strength=Math.max(...good);if(!strength)continue;
   const axis=good.indexOf(strength);
   // Rank by new quality benefit; for a near tie, prefer more balanced color.
   choices.push({v,axis,strength,balanced:balance(v.axes),distance:Math.min(...distances.map(d=>d.rms))});
  }
  if(!choices.length)break;
  const strongest=Math.max(...choices.map(c=>c.strength));
  const nearTie=choices.filter(c=>c.strength>=strongest-.015).sort((a,b)=>a.balanced-b.balanced||b.distance-a.distance||a.v.id.localeCompare(b.v.id));
  const {v,axis}=nearTie[0];selected.push({...v,reason:['色彩还原候选','层次保留候选','色调控制候选'][axis]});
 }
 const pairs=[];for(let i=0;i<selected.length;i++)for(let j=0;j<i;j++){const d=distance(art,selected[i],selected[j],toLab);assert.ok(visuallyDifferent(d));pairs.push({a:j+1,b:i+1,...d});}
 assert.ok(selected.length>=1&&selected.length<=LIMITS.maxCandidates);
 assert.ok(selected.every(v=>!v.rejected.length&&v.render.length===art.sourcePalette.length));
 return {selected,pairs,counts:{generated:art.variants.length,unique:unique.length,eligible:eligible.length,pareto:pareto.length,recommended:selected.length},screened:screened.map(v=>({id:v.id,aliases:v.aliases,axes:v.axes,metrics:v.metrics,rejected:v.rejected,pareto:pareto.some(q=>q.id===v.id),selected:selected.some(q=>q.id===v.id)}))};
}

const profiles=[{id:'base',lambda:0,mu:0,nu:0,label:'阶段一 · 逐色匹配'},...([.5,1.5,3].flatMap(lambda=>[0,1,3,8].map(mu=>({id:`e${lambda}t${mu}`,lambda,mu,nu:0,label:`E=${lambda} T=${mu}`})))),...([.5,1.5,3].flatMap(lambda=>[1,3,8].map(nu=>({id:`e${lambda}t3o${nu}`,lambda,mu:3,nu,label:`E=${lambda} T=3 O=${nu}`}))))];

function* generate(palette,grid,w,h,allowed=lib.colors.map(c=>c[0])){
 if(!allowed.length||!grid.some(c=>c!==255))return [];
 const m=makeModel(palette,grid,w,h,allowed),base=m.ranks.map(r=>r[0]),variants=[];
 // Split candidate search into resumable steps. Large palettes use fewer
 // restarts to bound UI latency; typical artworks retain the offline settings.
 const starts=m.n<=32?20:m.n<=64?8:4;
 for(const s of profiles){
  const v=s.id==='base'?base:solve(m,s.lambda,{},starts,s.mu,s.nu);
  variants.push({...s,metrics:metrics(m,v),codes:v.map(i=>lib.colors[i][0]),render:v.map(i=>lib.colors[i][2])});
  yield variants.length/profiles.length;
 }
 const art={variants,sourcePalette:m.pal,counts:m.count,pixels:m.count.reduce((a,b)=>a+b,0)};
 const picks=selectCandidates(art,labHex).selected;
 // Hidden original colors remain valid codes, but do not influence selection.
 const defaultCodes=physicalRecommendations(palette).map(r=>r.find(c=>m.allowedSet.has(c.code)).code);
 return picks.map(v=>{
  const codes=defaultCodes.slice();
  m.indices.forEach((original,i)=>codes[original]=v.codes[i]);
  return {id:v.id,codes,metrics:v.metrics,reason:v.reason};
 });
}
function recommendations(palette,grid,w,h,allowed){
 const job=generate(palette,grid,w,h,allowed);let step=job.next();
 while(!step.done)step=job.next();return step.value
}
// Iterative Tarjan DFS over occupied grid cells: orthogonal connectivity only.
// Articulation points indicate single-bead connections; no automatic repair.
function structure(grid,w,h){
 const n=w*h,disc=new Int32Array(n),low=new Int32Array(n),parent=new Int32Array(n).fill(-1),cut=new Uint8Array(n),sizes=[];
 let time=0;
 const neighbor=(i,k)=>k===0?(i%w?i-1:-1):k===1?(i%w<w-1?i+1:-1):k===2?(i>=w?i-w:-1):(i+w<n?i+w:-1);
 for(let root=0;root<n;root++){
  if(grid[root]===255||disc[root])continue;
  disc[root]=low[root]=++time;let size=1;
  const stack=[{i:root,k:0,children:0}];
  while(stack.length){
   const f=stack[stack.length-1],i=f.i;
   if(f.k<4){
    const j=neighbor(i,f.k++);if(j<0||grid[j]===255||j===parent[i])continue;
    if(!disc[j]){parent[j]=i;f.children++;disc[j]=low[j]=++time;size++;stack.push({i:j,k:0,children:0})}
    else low[i]=Math.min(low[i],disc[j]);
   }else{
    stack.pop();const p=parent[i];
    if(p<0){if(f.children>1)cut[i]=1}
    else{low[p]=Math.min(low[p],low[i]);if(parent[p]>=0&&low[i]>=disc[p])cut[p]=1}
   }
  }
  sizes.push(size)
 }
 return {components:sizes.length,isolated:sizes.filter(n=>n===1).length,smallest:sizes.length?Math.min(...sizes):0,singleConnections:cut.reduce((s,x)=>s+x,0)};
}
return Object.freeze({generate,recommendations,structure})
})();
