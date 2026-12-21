// empresas.observe exige la acción y la asignación. El tendero puede
// trabajar en otra casa. El destino enviado a Live.java durante la decisión
// queda a cero o con un valor previo al recibir el estado de vuelta.
const serving='Atendiendo tienda'
function atStore(w,h,p){
 if(!Number.isFinite(h.x)||!Number.isFinite(h.y))return false
 if(Math.abs(h.x-p.x)<1e-6&&Math.abs(h.y-p.y)<1e-6)return true
 if(w.lab?.flags?.roads===false)return false
 // Paths.at y Paths.open eligen la primera celda exterior en filas de
 // media unidad. El muro de lab.road_walls siempre tapa el primer anillo.
 // Si otro obstáculo desvía el acceso, no asumir la casa más cercana.
 const x=Math.round(h.x*2),y=Math.round(h.y*2)
 if(Math.max(Math.abs(2*p.x-x),Math.abs(2*p.y-y))!==2)return false
 const l=Math.round((h.x-.86)*2),r=Math.round((h.x+.86)*2)
 const b=Math.round((h.y-.52)*2),t=Math.round((h.y+.52)*2)
 for(let j=y-2;j<=y+2;j++)for(let i=x-2;i<=x+2;i++){
   if(i>=l&&i<=r&&j>=b&&j<=t)continue
   return p.x*2===i&&p.y*2===j
 }
 return false
}
export function storeHome(w,p){
 if(!p||p.absent||p.action!==serving||p.assignment!==serving)return null
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return null
 let home=null
 for(const h of w.homes||[]){
   if(!h.store||!atStore(w,h,p))continue
   if(home)return null
   home=h
 }
 return home
}

// Sin censo completo se conserva la presentación original del local.
export function staffedStores(w){
 if(!Array.isArray(w.farmers)||!w.farmers.length)return null
 const ids=new Set()
 for(const p of w.farmers){
   if(typeof p?.action!=='string'||typeof p.assignment!=='string')return null
   if(p.action!==serving||p.assignment!==serving||p.absent)continue
   const h=storeHome(w,p)
   if(!h)return null
   ids.add(h.id)
 }
 return ids
}
