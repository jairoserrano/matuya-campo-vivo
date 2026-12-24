// Textos y cuentas de la página de registro que se pueden probar sin navegador.
export const tipos={nacimiento:'Nacimiento',matrimonio:'Matrimonio',separacion:'Separación',defuncion:'Defunción'}
export const titulo=t=>t==='separacion'?'Nota de separación':'Registro civil de '+(tipos[t]||t).toLowerCase()
export const hora=m=>[Math.floor(m/60),m%60].map(n=>String(n).padStart(2,'0')).join(':')
export const saldo=x=>{const v=Math.abs(x)<.005?0:x;return v.toLocaleString('es-CO',{minimumFractionDigits:2,maximumFractionDigits:2})}
const estantes=[['EL PUEBLO',['alcaldia','tienda','energia','fondo','vereda']],['COMERCIO',['barrio','negocio','comprador','garantia','anticipos','carrotanque','banco']],['OBRAS Y JUNTAS',['junta','obra']],['CASAS',['casa']]]
// Los libros que hay, por clase de caja y con el mayor saldo primero.
export const estante=rows=>estantes.map(([name,kinds])=>[name,rows.filter(b=>kinds.includes(b.tipo)).sort((a,b)=>b.saldo-a.saldo)]).filter(([,own])=>own.length)
export const cierre=x=>!x?'El primer cierre es a medianoche':'Día '+x.day+' · '+(Math.abs(x.diferencia)<.05?'Las cuentas del pueblo cuadran':saldo(x.diferencia)+' UM sin origen o destino conocido')
export const agrupa=(rows,key)=>{const out={};for(const r of rows)(out[key(r)]??=[]).push(r);return out}
