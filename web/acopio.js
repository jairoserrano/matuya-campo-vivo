// Contenedor de aseo. Dos geometrías compartidas por todas las zonas,
// con bisagra en la parte posterior y el cuerpo hueco. Medidas en metros.
import * as T from 'three'
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js'
import {units} from './medidas.js'

const dark=0x124038,green=0x206057,lip=0x35756a,inner=0x112b2d
const bright=0xefd28a,rubber=0x24272a,metal=0x8e9999
export function binParts(){
 const group=[],color=new T.Color()
 function part(hex,g){
   color.setHex(hex)
   const rgb=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
   for(let i=0;i<rgb.count;i++)rgb.setXYZ(i,color.r,color.g,color.b)
   g.setAttribute('color',rgb)
   group.push(g)
   return g
 }
 function turn(hex,curve){
   return part(hex,new T.LatheGeometry(curve.map(([r,h])=>new T.Vector2(r,h)),32)
     .rotateX(Math.PI/2))
 }
 function block(hex,x,y,z,w,d,h){
   return part(hex,new T.BoxGeometry(w,d,h)).translate(x,y,z)
 }
 function rod(hex,x,y,z,r,l){
   return part(hex,new T.CylinderGeometry(r,r,l,12)).rotateZ(Math.PI/2).translate(x,y,z)
 }
 function join(){
   const g=mergeGeometries(group)
   for(const p of group)p.dispose()
   group.length=0
   return g.scale(units(1),units(1),units(1))
 }
 // Ruedas posteriores, tope delantero y camisa reforzada.
 turn(dark,[[0,.047],[.249,.047],[.278,.083],[.283,.151]])
 turn(green,[[.283,.151],[.329,.79],[.342,.819],[.342,.916],[.351,.943]])
 turn(bright,[[.347,.841],[.347,.893]])
 turn(lip,[[.351,.943],[.37,.943],[.374,.98],[.363,1.0],[.33,1.0]])
 turn(inner,[[.33,1.0],[.276,.172],[0,.172]])
 for(const s of [-1,1]){
   rod(rubber,s*.214,.188,.077,.077,.049)
   rod(metal,s*.214,.188,.077,.033,.056)
   block(dark,s*.136,-.187,.036,.075,.102,.072)
   block(dark,s*.145,.307,.965,.066,.082,.096)
 }
 rod(metal,0,.337,1.013,.023,.381)
 for(let i=-4;i<12;i++){
   const a=i*Math.PI/8
   if(i===0)continue
   block(lip,0,0,0,.022,.024,.569).rotateX(.072).translate(0,-.303,.471).rotateZ(a)
 }
 // Pictograma calado de papelera en el frente, sin fichero de imagen.
 for(const s of [-1,1])block(bright,0,0,0,.014,.014,.183)
   .rotateX(.073).rotateY(s*.13).translate(.076*s,-.316,.531)
 block(bright,0,-.327,.636,.207,.015,.019)
 block(bright,0,-.312,.442,.142,.016,.014)
 for(const x of [-.035,0,.035])block(bright,x,-.318,.535,.011,.015,.116)
 const body=join()
 turn(dark,[[0,1.003],[.382,1.003],[.382,1.04],[.352,1.046]])
 turn(green,[[.352,1.046],[.295,1.069],[0,1.075]])
 for(const x of [-.097,.097])block(lip,x,-.204,1.084,.03,.029,.064)
 rod(lip,0,-.204,1.115,.015,.22)
 const lid=join().translate(0,-units(.337),-units(1.013))
 return {body,lid,hinge:new T.Vector3(0,units(.337),units(1.013))}
}
