import * as T from 'three'
import {texture} from './superficies.js'
import {counter,serves} from './paso-libre.js'
import {profile} from './piezas-rurales.js'
import {ingredients} from './bodega.js'
import {bakery} from './panaderia.js'

// Las luminarias de cada puesto se hornean en su material. El número de
// focos que evalúan los edificios no depende de cuántas casetas estén abiertas.
function warm(){
 const m=new T.MeshStandardMaterial({roughness:.82})
 m.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 standPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\n standPosition=(instanceMatrix*vec4(position,1.)).xyz;')
   shader.fragmentShader='varying vec3 standPosition;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`
     #include <lights_fragment_end>
     float light=1.-smoothstep(.06,.92,length(standPosition.yz-vec2(-.21,.79)));
     reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.55,.19)*(.18+.85*light);
   `)
 }
 return m
}

function lettering(label,paint){
 const map=texture(512,112,ctx=>{
   ctx.fillStyle=paint
   ctx.fillRect(0,0,512,112)
   ctx.lineWidth=3;ctx.strokeStyle='#f9bc66'
   ctx.beginPath();ctx.roundRect(9,9,494,94,22);ctx.stroke()
   ctx.fillStyle='#fff1c6'
   ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.font='bold 74px Georgia, serif';ctx.fillText(label,256,62,350)
   for(const x of [57,455]){
     ctx.save();ctx.translate(x,56);ctx.rotate(.79);ctx.fillRect(-7,-7,14,14);ctx.restore()
   }
 })
 const sign=new T.Mesh(new T.PlaneGeometry(.754,.165),new T.MeshBasicMaterial({map}))
 sign.rotation.x=Math.PI/2;sign.position.set(0,-.148,.203)
 return sign
}

// Un único vidrio para todas las casas. Las orillas del vano reciben menos
// luz y el tono interior varía de forma estable, sin crear luces de Three.
function interior(){
 const map=texture(64,64,ctx=>{
   const light=ctx.createRadialGradient(32,23,1,32,23,47)
   light.addColorStop(0,'#ffffff')
   light.addColorStop(.55,'#fff4dd')
   light.addColorStop(1,'#ad8467')
   ctx.fillStyle=light;ctx.fillRect(0,0,64,64)
 })
 map.wrapS=map.wrapT=T.ClampToEdgeWrapping
 return new T.MeshBasicMaterial({map})
}

// Un lote de ventanas y otro de luces por puesto. No se añaden luces dinámicas.
export function nightScene(scene,panes,menu,focus){
 // La repetición recibe los turnos sin pasar por las tiendas domésticas.
 // El mercado conserva sus índices mientras no cambien surtido o puesto.
 const updateMarket=scene.getObjectByName('Surtido del mercado')?.userData.updateMarket
 const cube=new T.BoxGeometry(),bulb=new T.SphereGeometry(1,10,6)
 const matrix=(x,y,z,w,d,h)=>new T.Matrix4().makeScale(w,d,h).setPosition(x,y,z)
 const tones=[0xffd088,0xffe3ac,0xffbd79,0xffdba0].map(c=>new T.Color(c))
 const windows=new T.InstancedMesh(cube,interior(),Math.max(1,panes.length))
 windows.name='Ventanas encendidas'
 windows.frustumCulled=false
 // Reservar el atributo de color al compilar, aunque aún no haya luces.
 windows.setColorAt(0,tones[0])
 windows.count=0
 // La luz del umbral usa las mismas ventanas y horarios que el modelo.
 const porches=new T.InstancedMesh(new T.PlaneGeometry(),new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`varying vec2 uvDoor;
     void main(){
       uvDoor=uv;
       gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
     }`,
   fragmentShader:`varying vec2 uvDoor;
     void main(){
       float falloff=1.-smoothstep(.02,.50,length(uvDoor-.5));
       gl_FragColor=vec4(1.,.53,.16,.34*falloff);
     }`
 }),Math.max(1,panes.length))
 porches.name='Reflejos en los umbrales'
 porches.frustumCulled=false
 porches.count=0
 scene.add(windows,porches)
 const activePanes=new Uint8Array(panes.length),pose=new T.Matrix4()
 const awake=new Set()
 function illuminate(w){
   const night=w.night&&(w.minute>=1080||w.minute<360)
   if(!night&&!windows.count)return
   awake.clear()
   if(night){
     for(const a of w.farmers)if(a.indoors&&a.action!=='Durmiendo')awake.add(a.home)
     // El reparto eléctrico pertenece al motor. Un corte antiguo sin
     // powerOK conserva la regla original de ocupación y horario.
     if(w.lab?.flags?.infrastructure)for(const h of w.homes||[])
       if(h.powerOK===false)awake.delete(h.id)
   }
   let dirty=false
   for(let i=0;i<panes.length;i++){
     const p=panes[i],lit=Number(!p.shop&&awake.has(p.id))
     if(activePanes[i]===lit)continue
     activePanes[i]=lit;dirty=true
   }
   if(!dirty)return
   windows.count=porches.count=0
   for(let i=0;i<panes.length;i++){
     if(!activePanes[i])continue
     const {id,x,y,z,width,height,base=0}=panes[i]
     windows.setColorAt(windows.count,tones[id%tones.length])
     windows.setMatrixAt(windows.count++,pose.makeScale(width,.009,height).setPosition(x,y,z))
     if(z<.9)porches.setMatrixAt(porches.count++,
       pose.makeScale(1.26+width,1.65,1).setPosition(x,y-.09,base?base+.004:-.021))
   }
   if(windows.count)windows.instanceMatrix.needsUpdate=windows.instanceColor.needsUpdate=true
   if(porches.count)porches.instanceMatrix.needsUpdate=true
 }
 const booths=new Map(),options=new Map(),material=warm()
 const mugs=new T.CylinderGeometry(.5,.438,1,16).rotateX(Math.PI/2)
 const locations=Array.from({length:4},()=>new T.Vector3(0,0,0))
 function booth(key,x,y){
   const group=new T.Group()
   group.name='Turno '+key
   // El mercado ya tiene tres mostradores. Colgar la guirnalda del
   // toldo correspondiente en vez de superponer otro puesto de madrugada.
   const site=counter({key,x,y}),market=site.market
   const width=market?.79:1
   group.position.set(site.x,site.y,0)
   const pieces=[]
   function box(c,x,y,z,w,d,h,angle=0){
     const m=matrix(x,y,z,w,d,h)
     if(angle)m.makeRotationY(angle).scale(new T.Vector3(w,d,h)).setPosition(x,y,z)
     pieces.push([c,m])
   }
   if(!market){
     const cafe=key==='cafe',paint=cafe?0x257f76:0xd7683f
     for(const side of [-1,1]){
       box(0x774428,side,0,.554,.05,.05,1.015)
       box(0x432619,side*.76,0,.201,.061,.28,.303)
       box(0xe8bc75,side,0,.338,.064,.065,.046)
     }
     box(0x603821,0,0,.198,1.93,.265,.274)
     for(let i=-10;i<=10;i++)
       box(i%2?paint:new T.Color(paint).multiplyScalar(1.16),i*.09,-.135,.203,.086,.018,.228)
     box(0xab6132,0,0,.338,2.08,.32,.042)
     box(0xffca83,0,-.157,.339,2.08,.013,.027)
     box(0xc77a30,0,-.142,.092,1.93,.018,.021)
     for(let i=-6;i<=6;i++){
       box(i%2?paint:0xffeab8,i*.16,.073,1.04,.16,.846,.034)
       box(i%2?paint:0xffeab8,i*.16,-.35,.996,.16,.026,.079)
     }
     group.add(lettering(cafe?'Café':'Comidas',cafe?'#0a423c':'#862f20'))
     const round=[],food=[]
     const vessel=(color,x,y,z,d,h)=>round.push([color,matrix(x,y,z,d,d,h)])
     const serving=(color,x,y,z,d,h)=>food.push([color,matrix(x,y,z,d,d,h)])
     // El diámetro de la taza es 9 cm. Bandejas y vajilla son decorado.
     for(let i=-3;i<=3;i++){
       const x=i*.182,y=.011+.067*Math.sin(i*5)
       if(cafe){
         vessel(0xffead1,x,y,.362,.057,.006)
         vessel(i%2?0xe88b43:0xfff2d3,x,y,.381,.03,.033)
         serving(0x4b2110,x,y,.397,.025,.003)
         for(const s of [-1,1])box(0xffcf8c,x+.018,y,.381+s*.007,.011,.006,.004)
         box(0xffcf8c,x+.023,y,.381,.004,.006,.016)
       }else{
         vessel(0xffefd2,x,y,.367,.096,.016)
         serving(i%2?0xbb652e:0xe8b342,x,y,.379,.063,.013)
         serving(0x6d953a,x+.019,y,.387,.024,.013)
       }
     }
     for(const s of [-1,1]){
       const x=s*.78
       vessel(0x2c2929,x,0,.369,.153,.023)
       vessel(cafe?0x9b5032:0xc1b4a2,x,0,.445,.134,.133)
       vessel(0xebc283,x,0,.502,.137,.021)
       vessel(0x60554b,x,0,.523,.114,.021)
       vessel(0x282829,x,0,.546,.034,.028)
       for(const k of [-1,1])box(0x342c21,x+.081*k,0,.48,.037,.042,.016)
       box(0x633a21,s*.927,0,.935,.033,.05,.242,-s*.72)
       vessel(0x503527,x,0,.401,.135,.016)
       vessel(0x503527,x,0,.481,.135,.009)
     }
     const dishes=new T.InstancedMesh(mugs,material,round.length+food.length)
     round.concat(food).forEach(([c,m],i)=>{dishes.setMatrixAt(i,m);dishes.setColorAt(i,new T.Color(c))})
     dishes.computeBoundingSphere()
     const empty=round.length,total=dishes.count
     group.userData.serve=available=>{dishes.count=available?total:empty}
     group.add(dishes)
   }else if(key==='horno')bakery(group,box,{T,texture,profile,lettering,warm})
   const bulbs=new T.InstancedMesh(bulb,new T.MeshBasicMaterial(),13)
   const line=t=>key==='horno'?.942+.026*t*t:market?.836+.069*t*t:.801+.15*t*t
   const front=market?-.065:-.347
   if(market)for(const s of [-1,1])box(0x624031,.79*s,-.026,key==='horno'?1.006:.949,.023,.097,.025)
   for(let i=0;i<13;i++){
     const t=i/6-1,h=line(t)
     bulbs.setMatrixAt(i,matrix(t*width,front,h,.027,.027,.035))
     bulbs.setColorAt(i,new T.Color([0xffe596,0xffaf74,0xfff9d7,0x8bdfc8][i%4]))
     if(i){
       const dz=h-line(t-1/6)
       box(0x322921,(t-1/12)*width,front,h+.039-dz/2,Math.hypot(width/6,dz),.008,.008,-Math.atan2(dz,width/6))
     }
     box(0x594831,t*width,front,h+.036,.026,.026,.018)
   }
   const stand=new T.InstancedMesh(cube,material,pieces.length)
   pieces.forEach(([c,m],i)=>{stand.setMatrixAt(i,m);stand.setColorAt(i,new T.Color(c))})
   group.add(stand)
   // Dibujar el reflejo del puesto y las trece aureolas de la hilera
   // con la misma llamada. Los planos pequeños siempre miran a la cámara.
   const pool=new T.InstancedMesh(new T.PlaneGeometry(),new T.ShaderMaterial({
     transparent:true,depthWrite:false,blending:T.AdditiveBlending,
     vertexShader:`varying vec2 v;varying vec2 lamp;
       void main(){
         v=uv;
         float side=instanceMatrix[0].x;
         lamp=vec2(step(side,.8),mod(float(gl_InstanceID),2.));
         if(lamp.x<.5)gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
         else{
           vec4 p=modelViewMatrix*instanceMatrix[3];
           p.xy+=position.xy*side;
           gl_Position=projectionMatrix*p;
         }
       }`,
     fragmentShader:`varying vec2 v;varying vec2 lamp;
       void main(){
         float d=length(v-.5);
         float a=1.-smoothstep(0.,.5,d);
         vec3 tint=mix(vec3(.99,.59,.18),vec3(1.,.75,.4),lamp.x*lamp.y);
         gl_FragColor=vec4(tint,mix(.42*a,.21*a*a,lamp.x));
       }`
   }),14)
   pool.setMatrixAt(0,matrix(0,-.73,market?.1:.06,width*3.22,3.78,1))
   for(let i=0;i<13;i++){
     const t=i/6-1
     pool.setMatrixAt(i+1,matrix(t*width,front,line(t),.39,.39,.39))
   }
   group.add(bulbs,pool)
   return group
 }
 menu.addEventListener('change',()=>{
   const p=options.get(menu.value)
   if(p)focus(p.x,p.y,8)
 })
 function update(w,ready){
   let lit=0
   updateMarket?.(w)
   illuminate(w)
   for(const g of booths.values())g.visible=false
   const active=new Set()
   const available=ingredients(w)
   for(const p of w.night?.places||[]){
     const id='night-'+p.key
     active.add(id)
     if(!options.has(id)){
       const option=new Option('',id)
       menu.add(option,1)
       options.set(id,{...p,option})
     }
     const o=options.get(id).option
     const label='☾ '+p.name+' · '+(p.staff+p.visitors)
     if(o.text!==label)o.text=label
     if(serves(p,ready)){
       if(!booths.has(id)){
         const group=p.key==='horno'&&oven?oven:booth(p.key,p.x,p.y)
         booths.set(id,group)
         scene.add(group)
       }
       const stand=booths.get(id)
       stand.userData.serve?.(available,w)
       stand.visible=true
       if(lit<locations.length)locations[lit++].set(stand.position.x,stand.position.y,1)
     }
   }
   for(let i=lit;i<locations.length;i++)locations[i].z=0
   for(const [id,p] of options)if(!active.has(id)){
     if(menu.value===id)menu.value=''
     p.option.remove()
     options.delete(id)
   }
 }
 update.lights={value:locations}
 // El horno comparte las guirnaldas, rótulos y acabados de los otros
 // puestos. Prepararlo fuera de la escena y reutilizarlo al abrir el turno.
 let oven
 update.prepare=()=>booths.get('night-horno')||(oven??=booth('horno'))
 return update
}
