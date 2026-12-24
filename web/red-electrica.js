// Trazado de la red del pueblo. Solo geometría: no decide quién tiene luz.
//
// Las líneas van por el borde de las calles, como en un pueblo de verdad: un
// poste en cada esquina donde la línea dobla o se reparte y otros entre casa y
// casa. Ningún tramo corta una manzana en diagonal ni pasa sobre un techo. La
// acometida sale del poste más cercano y llega a la fachada.
const GAP=.13      // del borde de la calle al poste
const REACH=3.4    // de una casa al eje de la calle que la atiende
const SPAN=6.6     // entre dos postes seguidos
const TURN=1.5     // lo que cuesta doblar: evita escaleras en la cuadrícula
const CROWDED=3    // un tramo que roza construcciones cuesta el triple
const WIDE=.92,DEEP=.68  // media casa, con el alero
const inside=(s,x,y,pad=0)=>Math.abs(s.x-x)<s.a+pad&&Math.abs(s.y-y)<s.b+pad
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)

// Dónde toca la acometida la fachada, viniendo de un poste.
export const facade=(h,q)=>({x:h.x+clamp(q.x-h.x,-.72,.72),y:h.y+clamp(q.y-h.y,-.6,.6)})

// Cuánto de un cable pasa sobre las casas.
export function overhead(a,b,homes,skip){
 const n=Math.max(2,Math.ceil(near(a,b)/.2));let hits=0
 for(let i=0;i<=n;i++){
   const x=a.x+(b.x-a.x)*i/n,y=a.y+(b.y-a.y)*i/n
   if(homes.some(h=>h.id!==skip&&Math.abs(h.x-x)<WIDE&&Math.abs(h.y-y)<DEEP))hits++
 }
 return hits
}

function queue(){
 const rows=[]
 return {
   get size(){return rows.length},
   push(cost,node){
     let i=rows.push([cost,node])-1
     while(i){const up=(i-1)>>1;if(rows[up][0]<=rows[i][0])break;[rows[up],rows[i]]=[rows[i],rows[up]];i=up}
   },
   pop(){
     const first=rows[0],last=rows.pop()
     if(rows.length){
       rows[0]=last
       for(let i=0;;){
         let k=2*i+1;if(k>=rows.length)break
         if(k+1<rows.length&&rows[k+1][0]<rows[k][0])k++
         if(rows[i][0]<=rows[k][0])break
         ;[rows[k],rows[i]]=[rows[i],rows[k]];i=k
       }
     }
     return first
   }
 }
}

// Cada casa se atiende desde una calle. Primero la calle con más casas al
// alcance, para no tender dos líneas donde basta una.
function assign(ordered,streets,around){
 const at=new Map(),left=new Set(ordered)
 const options=streets.map(s=>{
   const flat=s.a>=s.b,long=flat?s.a:s.b
   return ordered.filter(h=>{
     const along=flat?h.x-s.x:h.y-s.y,off=Math.abs(flat?h.y-s.y:h.x-s.x)
     if(Math.abs(along)>long||off>REACH)return false
     return !overhead(h,flat?{x:h.x,y:s.y}:{x:s.x,y:h.y},around.get(h),h.id)
   })
 })
 while(left.size){
   let best=-1,count=0,far=0
   options.forEach((list,i)=>{
     const mine=list.filter(h=>left.has(h)),s=streets[i]
     const d=mine.reduce((sum,h)=>sum+Math.abs(s.a>=s.b?h.y-s.y:h.x-s.x),0)
     if(mine.length>count||mine.length&&mine.length===count&&d<far-1e-6){best=i;count=mine.length;far=d}
   })
   if(best<0)break
   for(const h of options[best])if(left.delete(h))at.set(h,best)
 }
 return at
}

export function network(homes,plant,streets,blocked=()=>false){
 const ordered=[...homes].sort((a,b)=>a.id-b.id)
 const house={x:plant.x,y:plant.y,a:plant.halfWidth||.6,b:plant.halfDepth}
 const free=(x,y)=>!inside(house,x,y,.15)&&!streets.some(s=>inside(s,x,y,.05))&&
   !ordered.some(h=>Math.abs(h.x-x)<WIDE&&Math.abs(h.y-y)<DEEP)&&!blocked(x,y)
 const around=new Map(ordered.map(h=>[h,ordered.filter(o=>near(o,h)<6)]))
 const street=assign(ordered,streets,around)
 const root={x:plant.x,y:plant.y+plant.halfDepth+.32}

 // Dos líneas posibles por calle, una en cada borde.
 const lines=[],nodes=[]
 streets.forEach((s,i)=>{
   const flat=s.a>=s.b,long=flat?s.a:s.b,mid=flat?s.x:s.y
   for(const k of [-1,1])lines.push({street:i,flat,at:(flat?s.y:s.x)+k*((flat?s.b:s.a)+GAP),from:mid-long,to:mid+long,nodes:[],used:[],fixed:[]})
 })
 // Solo las casas junto a cada línea pueden estorbarle.
 for(const l of lines)l.rows=ordered.filter(h=>Math.abs((l.flat?h.y:h.x)-l.at)<2.6)
 const point=(l,t)=>l.flat?{x:t,y:l.at}:{x:l.at,y:t}
 const node=(l,t)=>{
   let q=l.nodes.find(q=>Math.abs(q.t-t)<1e-6)
   if(!q){q={line:l,t,corner:null,homes:[],id:nodes.length};nodes.push(q);l.nodes.push(q)}
   return q
 }
 // La red no necesita salir más allá de la última casa.
 const box=[...ordered,root],west=Math.min(...box.map(h=>h.x))-6,east=Math.max(...box.map(h=>h.x))+6
 const south=Math.min(...box.map(h=>h.y))-6,north=Math.max(...box.map(h=>h.y))+6
 const open=(x,y)=>x>west&&x<east&&y>south&&y<north&&free(x,y)
 for(const h of lines)if(h.flat)for(const v of lines)if(!v.flat){
   if(h.street===v.street||v.at<h.from-.9||v.at>h.to+.9||h.at<v.from-.9||h.at>v.to+.9||!open(v.at,h.at))continue
   const a=node(h,v.at),b=node(v,h.at)
   // Dos calles casi encimadas pueden dar la misma esquina: basta una.
   if(!a.corner&&!b.corner){a.corner=b;b.corner=a}
 }
 for(const [h,i] of street)for(const l of lines)if(l.street===i)node(l,l.flat?h.x:h.y).homes.push(h)

 const cost=[],back=[],tree=new Set(),links=new Set(),heap=queue()
 const relax=(q,d,from)=>{if(!(d>=cost[q.id])){cost[q.id]=d;back[q.id]=from;heap.push(d,q)}}
 // La planta sale en línea recta solo hasta la calle de al lado.
 let exit=null
 for(const l of lines){
   const t=l.flat?root.x:root.y,p=point(l,t)
   if(t<l.from-3||t>l.to+3||!free(p.x,p.y))continue
   const d=near(p,root)+4*overhead(root,p,ordered)
   if(!exit||d<exit.d)exit={l,t,d}
 }
 if(exit)relax(node(exit.l,exit.t),exit.d,null)
 for(const l of lines)l.nodes.sort((a,b)=>a.t-b.t).forEach((q,i)=>q.i=i)
 const stretch=(a,b)=>{
   const {line}=a,n=Math.max(1,Math.ceil(Math.abs(a.t-b.t)/.5));let hits=0
   for(let i=0;i<=n;i++){
     const p=point(a.line,a.t+(b.t-a.t)*i/n)
     if(line.rows.some(h=>Math.abs(h.x-p.x)<WIDE&&Math.abs(h.y-p.y)<DEEP)||blocked(p.x,p.y))hits++
   }
   return Math.abs(a.t-b.t)*(1+(CROWDED-1)*hits/(n+1))
 }
 // Crece desde la planta hacia la casa pendiente más cercana a lo ya tendido.
 const waiting=new Set(street.keys())
 while(heap.size&&waiting.size){
   const [d,q]=heap.pop()
   if(d>cost[q.id])continue
   if(q.homes.some(h=>waiting.has(h))){
     for(const h of q.homes)waiting.delete(h)
     for(let j=q;j&&!tree.has(j);j=back[j.id]){
       const from=back[j.id];tree.add(j);cost[j.id]=0;heap.push(0,j)
       if(!from)j.line.fixed.push(j.t),links.add(j)
       else if(from.line===j.line)j.line.used.push([Math.min(j.t,from.t),Math.max(j.t,from.t)])
       else{j.line.fixed.push(j.t);from.line.fixed.push(from.t)}
     }
     if(cost[q.id]<d)continue
   }
   const {line,i}=q
   for(const o of [line.nodes[i-1],line.nodes[i+1]])if(o)relax(o,cost[q.id]+stretch(q,o),q)
   if(q.corner)relax(q.corner,cost[q.id]+TURN,q)
 }

 const poles=[{...root,homes:[],flat:true}],spans=[]
 const pole=(p,flat)=>{
   let i=poles.findIndex((q,k)=>k&&near(q,p)<.3)
   if(i<0)i=poles.push({x:p.x,y:p.y,homes:[],flat})-1
   return i
 }
 // Un buen lugar: entre dos casas, para no tapar una fachada, o en la esquina.
 function spot(l,lo,hi,aim){
   let best=null,top=-Infinity
   for(let t=lo;t<=hi+1e-9;t+=.1){
     const p=point(l,t);if(!free(p.x,p.y))continue
     let gap=1.5
     for(const h of l.rows)gap=Math.min(gap,Math.abs((l.flat?h.x:h.y)-t))
     const corner=l.nodes.some(q=>q.corner&&Math.abs(q.t-t)<.06)?.6:0
     const score=gap+corner-.3*Math.abs(t-aim)
     if(score>top+1e-9){top=score;best=t}
   }
   return best
 }
 const runs=[]
 for(const l of lines){
   const merged=[]
   for(const [a,b] of [...l.used,...l.fixed.map(t=>[t,t])].sort((p,q)=>p[0]-q[0]||p[1]-q[1])){
     const last=merged[merged.length-1]
     if(last&&a<=last[1]+1e-6)last[1]=Math.max(last[1],b)
     else merged.push([a,b])
   }
   for(const [a,b] of merged)runs.push({l,a,b})
 }
 const covers=(q,r)=>q.t>=r.a-1e-6&&q.t<=r.b+1e-6
 for(const r of runs){
   const {l,a,b}=r,fixed=new Set(l.fixed.filter(t=>t>=a-1e-6&&t<=b+1e-6).map(t=>+t.toFixed(6)))
   // Donde se cruzan dos líneas comparten el poste de la esquina.
   for(const q of l.nodes)if(q.corner&&covers(q,r)&&runs.some(o=>o.l===q.corner.line&&covers(q.corner,o)))fixed.add(+q.t.toFixed(6))
   const at=[...fixed].sort((p,q)=>p-q)
   // La punta de la línea se queda antes de la última casa, no la pasa.
   if(!at.length||at[0]-a>1.7)at.unshift(spot(l,a,Math.min(b,a+1.7),a+1.5)??a)
   if(b-at[at.length-1]>1.7)at.push(spot(l,Math.max(a,b-1.7),b,b-1.5)??b)
   for(let i=0;i+1<at.length;i++){
     const p=at[i],q=at[i+1]
     if(q-p<=SPAN+.4)continue
     let t=null
     for(const k of [1,1.5,2.2])if(t==null){
       const hi=Math.min(p+SPAN*k,q-1.8);t=spot(l,p+2.4,hi,hi)
     }
     if(t!=null&&t>p+.5)at.splice(i+1,0,t)
   }
   r.at=at;r.fixed=fixed
 }
 // Casa que quedó lejos de todo poste: uno más, frente a ella.
 for(const [h,i] of street){
   const reach=Math.min(...runs.filter(r=>r.at.length).flatMap(r=>r.at.map(t=>near(point(r.l,t),h))))
   if(reach<=3.7)continue
   const t=l=>l.flat?h.x:h.y
   const r=runs.filter(r=>r.l.street===i&&t(r.l)>=r.a-1e-6&&t(r.l)<=r.b+1e-6)[0]
   const s=r&&spot(r.l,Math.max(r.a,t(r.l)-1.6),Math.min(r.b,t(r.l)+1.6),t(r.l))
   if(s==null)continue
   // Si la punta quedó al lado, se corre ese poste en vez de poner otro.
   const k=r.at.findIndex(o=>Math.abs(o-s)<2.2&&!r.fixed.has(+o.toFixed(6)))
   if(k===0||k>0&&k===r.at.length-1)r.at[k]=s
   else if(r.at.every(o=>Math.abs(o-s)>.5))r.at.push(s)
   r.at.sort((p,q)=>p-q)
 }
 const seen=new Set()
 const join=(a,b)=>{const k=Math.min(a,b)+'-'+Math.max(a,b);if(a!==b&&!seen.has(k)){seen.add(k);spans.push([a,b])}}
 for(const r of runs)r.at.map(t=>pole(point(r.l,t),r.l.flat)).forEach((i,k,all)=>{if(k)join(all[k-1],i)})
 for(const q of links)join(0,pole(point(q.line,q.t),q.line.flat))
 // Casa sin calle a mano: su poste en el lindero y una escuadra hasta la red.
 for(const h of ordered)if(!street.has(h)){
   const side=[[1.35,-1],[-1.35,-1],[1.35,1],[-1.35,1],[1.7,0],[-1.7,0]].find(([u,v])=>free(h.x+u,h.y+v))||[1.35,-1]
   const p={x:h.x+side[0],y:h.y+side[1]};let best=0
   poles.forEach((q,i)=>{if(near(q,p)<near(poles[best],p))best=i})
   const q=poles[best],bend=[{x:p.x,y:q.y},{x:q.x,y:p.y}].sort((a,b)=>
     overhead(q,a,ordered)+overhead(a,p,ordered)-overhead(q,b,ordered)-overhead(b,p,ordered))[0]
   let last=best
   for(const to of [bend,p]){
     const from=poles[last],n=Math.ceil(near(from,to)/SPAN),flat=Math.abs(from.y-to.y)<.05
     for(let k=1;k<=n;k++){
       const i=pole({x:from.x+(to.x-from.x)*k/n,y:from.y+(to.y-from.y)*k/n},flat)
       join(last,i);last=i
     }
   }
 }
 for(const h of ordered){
   let best=-1,least=Infinity
   for(let i=1;i<poles.length;i++){
     const d=near(poles[i],h)
     if(d>=least)continue
     const c=d+6*overhead(poles[i],facade(h,poles[i]),around.get(h),h.id)
     if(c<least){least=c;best=i}
   }
   poles[Math.max(0,best)].homes.push(h.id)
 }
 return {poles,spans}
}

// ¿Tiene luz esta casa ahora? Sin contadores manda la regla de siempre.
export function lit(w,h){
 if(w.lab?.flags?.energia&&h.luz)return !!h.luz.prende
 return !(w.lab?.flags?.infrastructure&&h.powerOK===false)
}
export const streetPower=w=>!w.lab?.flags?.energia||!w.energia?.now||!!w.energia.now.encendida
