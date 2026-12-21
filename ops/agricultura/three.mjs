// Usar exactamente la copia vendorizada que resuelve el importmap del visor.
export function resolve(specifier,context,next){
 if(specifier==='three')return {url:new URL('../../web/vendor/three.js',import.meta.url).href,shortCircuit:true}
 return next(specifier,context)
}
