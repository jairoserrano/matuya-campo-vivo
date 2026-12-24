// Altura visual de pavimentos, caminos, jardines y parcelas. Una celda
// contiene solo las superficies cercanas. La altura nunca altera una ruta.
const cell=x=>Math.floor(x/3)
const key=(i,j)=>i*4096+j
function add(index,s){
 const dx=Math.abs(s.cos)*s.a+Math.abs(s.sin)*s.b
 const dy=Math.abs(s.sin)*s.a+Math.abs(s.cos)*s.b
 for(let i=cell(s.x-dx);i<=cell(s.x+dx);i++)for(let j=cell(s.y-dy);j<=cell(s.y+dy);j++){
   const id=key(i,j)
   if(!index.has(id))index.set(id,[])
   index.get(id).push(s)
 }
}
function rectangle(x,y,w,d,z,angle=0){
 return {x,y,z,a:w/2,b:d/2,cos:Math.cos(angle),sin:Math.sin(angle)}
}
function level(bucket,x,y,z){
 if(bucket)for(const s of bucket){
   if(s.z<=z)continue
   const dx=x-s.x,dy=y-s.y
   if(Math.abs(dx*s.cos+dy*s.sin)>s.a||Math.abs(dy*s.cos-dx*s.sin)>s.b)continue
   if(s.width){
     // Bisel rectangular. En diagonal, los dos triángulos coinciden en
     // la misma altura de esquina que se modela en la malla visible.
     const edge=Math.min(s.a-Math.abs(dx),s.b-Math.abs(dy))
     z=Math.max(z,s.base+(s.z-s.base)*Math.min(1,edge/s.width))
   }else if(!s.contains||s.contains(x,y))z=s.z
 }
 return z
}

export function footing(){
 const fixed=new Map(),trailGaps=[]
 let base=null
 function tile(x,y,w,d,z,angle){
   add(fixed,rectangle(x,y,w,d,z,angle))
 }
 function ramp(x,y,w,d,z,width,base=-.081){
   const s=rectangle(x,y,w+width*2,d+width*2,z)
   s.width=width;s.base=base
   add(fixed,s)
   trailGaps.push(s)
 }
 function plot({min,max},contains){
   const s=rectangle((min.x+max.x)/2,(min.y+max.y)/2,max.x-min.x,max.y-min.y,0)
   s.contains=contains
   add(fixed,s)
 }
 // En las laderas se consulta la misma triangulación del plano visible.
 // No ejecutar esta interpolación en la explanada central.
 function terrain(geo,town){
   const {width,height,widthSegments:n,heightSegments:m}=geo.parameters
   const {position}=geo.attributes
   const centre=town?-.081:-.13
   // El relieve empieza siempre en el mismo sitio, aunque el borde crezca con la tala.
   const flat=(town?.half??width*.5)-9
   base=(x,y)=>{
     if(Math.abs(x)<flat&&Math.abs(y)<(town?flat:17))return centre
     const a=Math.min(n,Math.max(0,(.5+x/width)*n)),b=Math.min(m,Math.max(0,(.5-y/height)*m))
     const i=Math.min(n-1,Math.floor(a)),j=Math.min(m-1,Math.floor(b)),k=j*(n+1)+i
     const u=a-i,v=b-j,r=position.getZ(k+1),t=position.getZ(k+n+1)
     return u+v<=1?(1-u-v)*position.getZ(k)+u*r+v*t:(u+v-1)*position.getZ(k+n+2)+(1-u)*t+(1-v)*r
   }
 }
 function height(x,y){
   const k=key(cell(x),cell(y))
   return .002+level(fixed.get(k),x,y,base?base(x,y):-.13)
 }
 // Pasto sin pavimento, camino, patio ni parcela encima.
 function grass(x,y){
   const z=base?base(x,y):-.13
   return level(fixed.get(key(cell(x),cell(y))),x,y,z)===z
 }
 return {tile,plot,ramp,terrain,height,grass,trailGaps}
}

// Una traza de pisadas es desgaste, no un escalón. Solo cambia cuando el
// servidor comunica un conjunto de rutas distinto. Todas comparten malla.
export function trailSurface(rows,height,trailGaps=[]){
 const points=[],uv=[],triangles=[]
 for(const [x,y,a,b,n] of rows){
   const d=Math.hypot(a-x,b-y)
   if(!d)continue
   const c=(a-x)/d,s=(b-y)/d,w=Math.min(.68,.12+.02*n)
   const cols=Math.ceil((d+.2)/.14),lines=Math.ceil(w/.13)
   // Reducir las exclusiones una vez por traza. La malla puede tener
   // centenares de caras por camino y muchos accesos pavimentados.
   const pad=.1+w/2,tx=(x+a)/2,ty=(y+b)/2
   const rx=Math.abs(x-a)/2+pad,ry=Math.abs(y-b)/2+pad
   const gaps=trailGaps.filter(g=>Math.abs(tx-g.x)<g.a+rx&&Math.abs(ty-g.y)<g.b+ry)
   const ex=(Math.abs(c)*(d+.2)/cols+Math.abs(s)*w/lines)/2
   const ey=(Math.abs(s)*(d+.2)/cols+Math.abs(c)*w/lines)/2
   for(let j=0;j<=lines;j++)for(let i=0;i<=cols;i++){
     const u=i/cols,v=j/lines,along=(d+.2)*u-.1,across=w*(v-.5)
     const px=x+c*along-s*across,py=y+s*along+c*across
     const k=points.length/3
     points.push(px,py,height(px,py)-.001)
     uv.push(u,v)
     if(!i||!j)continue
     // Probar la celda completa, también si la traza solo roza una
     // esquina de la cancha. El camino registrado se conserva en BESA.
     if(gaps.length){
       const centerX=(points[3*(k-cols-2)]+px)/2,centerY=(points[3*(k-cols-2)+1]+py)/2
       if(gaps.some(g=>Math.abs(centerX-g.x)<g.a+ex&&Math.abs(centerY-g.y)<g.b+ey))continue
     }
     triangles.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)
   }
 }
 return {points,uv,triangles}
}
