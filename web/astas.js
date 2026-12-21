import * as T from 'three'
import {units} from './medidas.js'

// El borde del alero, el pavimento y el eje del asta se miden en la misma
// planta. La driza queda fuera del tubo. El paño se ata a sus dos extremos.
export function flagSites(eave,hallFloor,schoolFloor){
 function mast(name,x,y,base,h,w,d,tricolor){
   const top=base+units(h),high=top-units(.24),drop=units(d)
   const width=units(w),tie=x+units(.102),foot=units(.235)
   // La tela solo avanza a sotavento. Dejar libre el barrido de la punta
   // y el zócalo antes de decidir a qué altura nacen las ramas vecinas.
   const half=(tie+width-x+foot)/2
   const space={x:x-foot+half,y,a:half,b:width,top:high+.09*width}
   return {name,x,y,base,top,high,drop,width,tricolor,tie,radius:units(.076),foot,space}
 }
 return [
   mast('Alcaldía',eave+units(.8),8.84,hallFloor,10,3,2,true),
   mast('Escuela',19.2,8.82,schoolFloor,8.5,2.25,1.2,false)
 ]
}

// Franjas y dobladillos en las coordenadas de costura. El tejido se funde
// al alejarse y la luz que atraviesa la tela procede del sol de la escena.
function fabric(){
 const material=new T.MeshStandardMaterial({roughness:.94,side:T.DoubleSide})
 material.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec3 pattern; varying vec3 stitch;\n'+shader.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\n stitch=pattern;')
   shader.fragmentShader='varying vec3 stitch;\n'+shader.fragmentShader
     .replace('#include <color_fragment>',`
       #include <color_fragment>
       vec2 cloth=stitch.xy;
       vec2 pixel=max(fwidth(cloth),vec2(.00001));
       float aa=pixel.y*.5;
       vec3 dye=vec3(.99,.61,.019);
       if(stitch.z>.5){
         dye=mix(dye,vec3(.012,.074,.40),smoothstep(.5-aa,.5+aa,cloth.y));
         dye=mix(dye,vec3(.69,.022,.037),smoothstep(.75-aa,.75+aa,cloth.y));
       }
       vec2 edge=min(cloth,1.-cloth);
       vec2 seam=vec2(.009,.016);
       vec2 hem=1.-smoothstep(seam-pixel,seam+pixel,edge);
       float tape=1.-smoothstep(.022-pixel.x,.022+pixel.x,cloth.x);
       vec2 thread=cloth*vec2(220.,140.);
       vec2 grain=sin(6.283185*thread)*(1.-smoothstep(vec2(.22),vec2(.5),fwidth(thread)));
       vec2 line=(1.-smoothstep(vec2(0.),1.3*pixel,abs(edge-seam)))*min(vec2(1.),.18*seam/pixel);
       diffuseColor.rgb*=mix(dye,vec3(.90,.81,.62),tape)*
         (1.-.17*max(hem.x,hem.y)+.22*max(line.x,line.y)+.055*(grain.x+grain.y));`)
     .replace('#include <lights_fragment_end>',`
       #include <lights_fragment_end>
       #if NUM_DIR_LIGHTS > 0
         vec3 ray=directionalLights[0].direction;
         float through=max(0.,-dot(normal,ray));
         float alignment=clamp(-dot(geometryViewDir,ray),0.,1.);
         float forward=.18*pow(alignment,8.)+.42*smoothstep(.993,1.,alignment);
         reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*
           through*(.14+forward)*(1.-.52*max(tape,max(hem.x,hem.y)));
       #endif`)
 }
 return material
}

const across=32,down=8,stride=across+1
// Integrar la tangente de cada tramo conserva el largo de la tela al
// plegarse. La fase viaja desde los amarres hacia el extremo libre.
function ripple(position,start,mast,time){
 const {x,y,tie,high,drop,width}=mast
 const place=.73*x+.37*y
 const gust=.5+.34*Math.sin(1.73*time+place)+.16*Math.sin(3.5*time+1.7*place)
 const bearing=Math.atan(.36)+.13*Math.sin(time*.73)+.05*Math.sin(time*1.73+place)
 const dx=Math.cos(bearing),dy=Math.sin(bearing),step=width/across
 const phase=5.7*time+place-.66*Math.cos(1.73*time+place)
 for(let j=0;j<=down;j++){
   const v=j/down
   let px=tie,py=y,pz=high-v*drop
   position.setXYZ(start++,px,py,pz)
   for(let i=1;i<=across;i++){
     const u=(i-.5)/across
     const wave=11.8*width*u-phase+.46*v
     const fold=(.26+.39*gust)*Math.sin(wave)+.21*u*Math.sin(1.82*wave-1.23*time+v*.5)
       +.17*u*u*Math.sin(2.41*wave-2.7*time+1.21*v)
     const slope=-.06-(1.-gust)*(.14+.28*u)+.15*u*Math.cos(wave-.7)
     const run=step/Math.sqrt(1+fold*fold+slope*slope)
     px+=run*(dx-dy*fold)
     py+=run*(dy+dx*fold)
     pz+=run*slope
     position.setXYZ(start++,px,py,pz)
   }
 }
 return start
}

export function flagCloth(masts){
 // Dos paños en una llamada de dibujo, solo con posiciones y normales
 // dinámicas. Con pausa o movimiento reducido el reloj queda fijo.
 const geometry=new T.BufferGeometry(),indices=[],pattern=[]
 const areas=[]
 for(const m of masts){
   const start=pattern.length/3
   for(let j=0;j<=down;j++)for(let i=0;i<=across;i++){
     const k=start+j*stride+i
     pattern.push(i/across,j/down,+m.tricolor)
     if(i<across&&j<down)indices.push(k,k+stride,k+1,k+1,k+stride,k+stride+1)
   }
   areas.push(new T.Box3(new T.Vector3(m.tie,m.y-m.width,m.high-m.drop-m.width),
     new T.Vector3(m.tie+m.width,m.y+m.width,m.space.top)))
 }
 const dynamic=()=>new T.BufferAttribute(new Float32Array(pattern.length),3).setUsage(T.DynamicDrawUsage)
 const position=dynamic()
 geometry.setAttribute('position',position)
 geometry.setAttribute('normal',dynamic())
 geometry.setAttribute('pattern',new T.Float32BufferAttribute(pattern,3))
 geometry.setIndex(indices)
 const mesh=new T.Mesh(geometry,fabric())
 mesh.name='Banderas de la Alcaldía y la escuela'
 mesh.userData.detail=mesh.userData.precompile=true
 mesh.receiveShadow=true
 // Las astas están a más de 45 m entre sí. La esfera conjunta incluiría
 // toda la calle aunque las dos banderas estuvieran fuera del encuadre.
 mesh.frustumCulled=false
 const clip=new T.Frustum(),matrix=new T.Matrix4()
 const perFlag=across*down*6
 let last
 function frame(seconds,camera){
   if(camera)clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   let first=areas.length,end=0
   for(let i=0;i<areas.length;i++)if(!camera||clip.intersectsBox(areas[i])){
     first=Math.min(first,i)
     end=i+1
   }
   mesh.visible=end>0
   if(!mesh.visible)return
   geometry.setDrawRange(first*perFlag,(end-first)*perFlag)
   if(last===seconds)return
   last=seconds
   let offset=0
   for(const m of masts)offset=ripple(position,offset,m,seconds)
   position.needsUpdate=true
   geometry.computeVertexNormals()
 }
 frame(0)
 return {mesh,frame}
}
