import test from 'node:test'
import assert from 'node:assert/strict'
import {cropLevel,phaseOf,development,moistureOf,ripening} from '../../web/fenologia.js'

test('las etapas se corresponden con Agronomy.stage y la cosecha retira el follaje',()=>{
 for(const crop of ['rice','banana','yam','corn','beans']){
   const z={crop,cycle:90,growth:23}
   for(const [growth,phase] of [[0,-1],[.01,0],[14.99,0],[15,1],[49.99,1],[50,2],[84.99,2],[85,3],[100,3]]){
     assert.equal(phaseOf({...z,growth}),phase)
     assert.equal(phaseOf({crop,growth,dry:false}),phase)
   }
   for(const extra of [{crop:'empty'},{crop:'desconocido'},{cycle:0},{use:'potrero'},
     {waitingSeed:true},{prep:1},{growth:NaN},{growth:null}]){
     assert.equal(phaseOf({...z,...extra}),-1)
   }
 }
})

test('el porte progresa sin saltos en los cambios de etapa',()=>{
 let previous=0
 for(let i=0;i<=1000;i++){
   const height=development(i/10)
   assert.ok(height>=previous-1e-8&&height<=1)
   if(i>0)assert.ok(height-previous<.002)
   previous=height
 }
 assert.equal(previous,1)
})

test('la maduración gradúa el tono de la malla final y mantiene verde el plátano',()=>{
 for(const crop of ['corn','rice','beans','yam']){
   for(const growth of [undefined,NaN,-1,10,50,84.99,85])assert.equal(ripening(crop,growth),0)
   const final=ripening(crop,100)
   assert.ok(final>ripening(crop,90)&&ripening(crop,90)>0)
   assert.ok(final<=1&&ripening(crop,106)===final)
   assert.equal(development(90),development(100))
 }
 for(const crop of ['banana','empty','otro'])assert.equal(ripening(crop,100),0)
})

test('la humedad se acota y el contador histórico de encharcamientos no pinta agua',()=>{
 assert.equal(moistureOf({water:78}),.78)
 assert.equal(moistureOf({water:103}),1)
 assert.equal(moistureOf({water:-1}),0)
 assert.equal(moistureOf({water:27,dry:true}),0)
 assert.equal(moistureOf({water:18,flooded:52}),.18)
 assert.equal(moistureOf({}),.5)
})

test('el recorte conserva la fase y evita oscilaciones alrededor de los tres umbrales',()=>{
 for(const q of [0,.33,.7,1]){
   let before=0
   for(let i=0;i<400;i++){
     const level=cropLevel(i,before,39,q)
     if(level!==before){
       assert.equal(level,before+1)
       assert.equal(cropLevel(i*.94,level,39,q),level)
       assert.equal(cropLevel(i*.79,level,39,q),before)
     }
     before=level
   }
   assert.equal(before,3)
 }
})
