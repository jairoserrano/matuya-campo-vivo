// Textos y cuentas de la página de registro que se pueden probar sin navegador.
export const tipos={nacimiento:'Nacimiento',matrimonio:'Matrimonio',separacion:'Separación',defuncion:'Defunción'}
export const titulo=t=>t==='separacion'?'Nota de separación':'Registro civil de '+(tipos[t]||t).toLowerCase()
export const hora=m=>[Math.floor(m/60),m%60].map(n=>String(n).padStart(2,'0')).join(':')
export const saldo=x=>{const v=Math.abs(x)<.005?0:x;return v.toLocaleString('es-CO',{minimumFractionDigits:2,maximumFractionDigits:2})}
export const agrupa=(rows,key)=>{const out={};for(const r of rows)(out[key(r)]??=[]).push(r);return out}
