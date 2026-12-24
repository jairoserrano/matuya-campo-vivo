// Trazado de la red del pueblo. Solo geometría: no decide quién tiene luz.
const inside=(s,x,y,pad=0)=>Math.abs(s.x-x)<s.a+pad&&Math.abs(s.y-y)<s.b+pad

// Un poste al borde de la calle por cada grupo de casas vecinas, y los
// tramos más cortos que los unen con la planta. Mismo mapa, misma red.
export function network(homes,plant,streets,blocked=()=>false,reach=5.4,span=7){
 const free=(x,y)=>!blocked(x,y)&&!streets.some(s=>inside(s,x,y,.05))
 const sites=[]
 for(const s of streets){
   const along=s.a>=s.b,long=along?s.a:s.b,side=(along?s.b:s.a)+.2
   if(long<1.5)continue
   for(let d=-long+.6;d<long;d+=1.4)for(const k of [-1,1]){
     const x=along?s.x+d:s.x+k*side,y=along?s.y+k*side:s.y+d
     if(free(x,y))sites.push({x,y})
   }
 }
 const ordered=[...homes].sort((a,b)=>a.id-b.id)
 const poles=[{x:plant.x,y:plant.y+plant.halfDepth+.32,homes:[]}],near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
 for(const h of ordered){
   if(poles.some((p,i)=>i&&near(p,h)<reach))continue
   let best=null,d=reach
   for(const p of sites){const r=near(p,h);if(r<d&&r>.9){d=r;best=p}}
   // En las casas sueltas del campo no hay calle: el poste queda en el lindero.
   if(!best)for(const [u,v] of [[1.35,-1],[-1.35,-1],[1.35,1],[-1.35,1],[1.7,0],[-1.7,0]])
     if(!best&&free(h.x+u,h.y+v))best={x:h.x+u,y:h.y+v}
   poles.push({...(best||{x:h.x+1.35,y:h.y-1}),homes:[]})
 }
 // Árbol de menor longitud desde la planta.
 const linked=[0],left=new Set(poles.keys());left.delete(0)
 const from=new Array(poles.length).fill(0),dist=poles.map(p=>near(p,poles[0]))
 const joins=[]
 while(left.size){
   let next=-1
   for(const i of left)if(next<0||dist[i]<dist[next])next=i
   left.delete(next);linked.push(next);joins.push([from[next],next])
   for(const i of left){const d=near(poles[i],poles[next]);if(d<dist[i]){dist[i]=d;from[i]=next}}
 }
 // Los tramos largos llevan postes intermedios.
 const spans=[]
 for(const [a,b] of joins){
   const n=Math.ceil(near(poles[a],poles[b])/span)
   let last=a
   for(let k=1;k<n;k++){
     const x=poles[a].x+(poles[b].x-poles[a].x)*k/n,y=poles[a].y+(poles[b].y-poles[a].y)*k/n
     const spot=[[0,0],[.5,0],[-.5,0],[0,.5],[0,-.5],[.9,.9],[-.9,-.9],[1.3,0],[0,1.3]].find(([u,v])=>free(x+u,y+v))
     if(!spot)continue
     poles.push({x:x+spot[0],y:y+spot[1],homes:[]})
     spans.push([last,poles.length-1]);last=poles.length-1
   }
   spans.push([last,b])
 }
 for(const h of ordered){
   let best=1
   for(let i=1;i<poles.length;i++)if(near(poles[i],h)<near(poles[best]||poles[0],h))best=i
   poles[best]?.homes.push(h.id)
 }
 return {poles,spans}
}

// ¿Tiene luz esta casa ahora? Sin contadores manda la regla de siempre.
export function lit(w,h){
 if(w.lab?.flags?.energia&&h.luz)return !!h.luz.prende
 return !(w.lab?.flags?.infrastructure&&h.powerOK===false)
}
export const streetPower=w=>!w.lab?.flags?.energia||!w.energia?.now||!!w.energia.now.encendida
