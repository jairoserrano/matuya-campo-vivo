// Umbrales de campo/ritmos.py, food(). El visor solo recibe las
// existencias de la plaza. Ni la presencia ni la cantidad prueban el pago.
export const crops={corn:'Maíz',rice:'Arroz',banana:'Plátano',yam:'Ñame',beans:'Fríjol'}
const products=Object.keys(crops)
export function supply(w,market=false){
 const enabled=w.lab?.flags?.commerce
 if(enabled===false)return 'disabled'
 if(!enabled||!w.shop?.stock)return 'unknown'
 const {stock,prices}=w.shop,qty=market?.45:.08
 let complete=true
 for(const k of products){
   if(!Number.isFinite(stock[k])){complete=false;continue}
   if(stock[k]<qty)continue
   if(!Number.isFinite(prices?.[k])){complete=false;continue}
   if(prices[k]>0)return 'ready'
 }
 return complete?'empty':'unknown'
}
