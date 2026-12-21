import * as T from 'three'
const $=id=>document.getElementById(id)
const money=value=>value.toLocaleString('es-CO',{maximumFractionDigits:2})+' UM'

export function titles(edit,show){
 let command,busy=false,parcel=-1
 const owner=$('owner')
 owner.onchange=show
 for(const op of ['fund','invest','buy','fence','list']){
   $(op).onchange=op==='invest'?send:null
   if(op!=='invest')$(op).onclick=send
   async function send(){
     if(!command||busy)return
     busy=true
     try{
       await edit({...command,op,value:$('invest').checked,amount:Number($('amount').value)})
     }finally{busy=false;show()}
   }
 }
 return (w,i)=>{
   const z=w.plots[i],book=w.land
   if(!w.farmers.length){$('deed').hidden=true;return}
   if(parcel!==i){
     parcel=i
     if(z.owner)owner.value=z.owner
   }
   const a=w.farmers.find(f=>f.id===+owner.value)||w.farmers[0]
   if(+owner.value!==a.id)owner.value=a.id
   command={id:a.id,revision:book.revision,plot:i}
   const own=z.owner===a.id,price=book.price+(z.fenced?book.fencePrice:0)
   const group=w.society.groups[z.community].name
   const seller=z.owner?'C'+z.owner:group
   $('property').textContent=(z.owner?'Titular '+seller:'Tierra comunal')+(z.fenced?' · Cercada':' · Sin cerca')+(z.listed?' · En venta':'')
   const lots=w.plots.flatMap((p,k)=>p.owner===a.id?['P'+(k+1)]:[])
   $('account').textContent=money(a.cash)+' · '+(lots.length?lots.join(', '):'Sin tierra')+(a.emotion?'\n'+a.emotion+' · '+a.trigger:'')
   $('feelings').textContent='Alegría '+Math.round(a.joy??45)+'% · Estrés '+Math.round(a.stress??15)+'% · Conexión '+Math.round(a.connection??48)+'%'
   const listed=!z.owner||z.listed
   const last=!z.owner&&w.plots.filter(p=>!p.owner&&p.district===z.district).length<=1
   $('buy').hidden=own||!listed
   $('buy').disabled=busy||a.cash<price||last
   $('buy').textContent='Comprar · '+money(price)
   $('list').hidden=!own
   $('list').textContent=z.listed?'Retirar oferta':'Ofrecer · '+money(price)
   $('fence').hidden=!own||z.fenced
   $('fence').disabled=busy||a.cash<book.fencePrice
   $('fence').textContent='Cercar · '+money(book.fencePrice)
   $('seller').textContent=own?(z.listed?'Selecciona al comprador para cerrar la venta.':z.fenced?'Acceso del hogar y sus jornaleros.':'El pago por la cerca va a '+group+'.') :
      !listed?'El titular debe ofrecer la parcela primero.':last?'Última parcela comunal reservada.':a.cash<price?'Saldo insuficiente.':'Pago a '+seller+'.'
   $('invest').checked=book.investors.includes(a.id)
   $('reserveInfo').textContent='A las 05:55 puede cercar o comprar hasta tener tres parcelas. Reserva '+money(book.reserve)+'.'
   $('fund').textContent='Emitir UM para C'+a.id
   $('finance').textContent='Emisión '+money(book.issued)+' · Compraventas '+money(book.sales)+' · Cercas '+money(book.construction)+'\n'+
      book.journal.map(e=>'D'+e.day+' · '+e.text).join('\n')
 }
}

// Postes y dos travesaños por tramo, con una entrada en el lindero sur.
const timberGeometry=new T.BoxGeometry()
export function buildFence(points,finish){
 const parts=[],matrix=new T.Matrix4()
 function timber(x,y,z,w,d,h,angle=0){
   matrix.makeRotationZ(angle).scale(new T.Vector3(w,d,h)).setPosition(x,y,z)
   parts.push(matrix.clone())
 }
 points.forEach((p,i)=>{
   const q=points[(i+1)%points.length],angle=Math.atan2(q.y-p.y,q.x-p.x)
   const n=5,length=p.distanceTo(q)/n
   for(let j=0;j<n;j++){
     const post=p.clone().lerp(q,j/n)
     timber(post.x,post.y,.33,.087,.087,.72)
     if(i===0&&j===2)continue
     const mid=p.clone().lerp(q,(j+.5)/n)
     for(const z of [.26,.54])timber(mid.x,mid.y,z,length,.055,.078,angle)
   }
 })
 const fence=new T.InstancedMesh(timberGeometry,finish||new T.MeshStandardMaterial(),parts.length)
 const wood=new T.Color()
 parts.forEach((m,i)=>{
   fence.setMatrixAt(i,m)
   fence.setColorAt(i,wood.setHex(i%3===0?0x85502f:0xa66b3f).multiplyScalar(.97+.08*Math.sin(i*7)))
 })
 fence.castShadow=fence.receiveShadow=true
 return fence
}
