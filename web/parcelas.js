import * as T from 'three'
import {buildFence} from './estates.js'
import {planting,foliage,inside,cropMaterial,gridOf,workRows} from './plantas.js'
import {laneOptions,noLanes} from './surcos.js'
import {seen,phaseOf,cropLevel,development,moistureOf,ripening} from './fenologia.js'
import {cropAtlas,cell,soilDetail} from './superficies.js'
import {finishId} from './materiales.js'
import {coatSoil} from './paisaje.js'

const color=new T.Color()
const smooth=T.MathUtils.smoothstep
const soilPlane=new T.Plane(new T.Vector3(0,0,1),.02)
const point=new T.Vector3()

export function hitPlot(ray,plots){
 if(!ray.intersectPlane(soilPlane,point))return -1
 return plots.findIndex(p=>p.active&&inside(point.x,point.y,p.pts,0))
}

// Bordes, laterales y tierra comparten una geometría. El índice contiene solo
// parcelas dentro de la vista y el atributo cultivo cambia sin recrear mallas.
function terrain(scene,plots,grid){
 const xyz=[],uv=[],tint=[],state=[]
 for(const p of plots){
   const {pts,center,box}=p
   const size=box.getSize(new T.Vector2())
   p.start=xyz.length/3
   p.faces=[]
   for(const v of pts){
     const x=v.x-center.x,y=v.y-center.y
     const sx=center.x+x*.93,sy=center.y+y*.9
     xyz.push(v.x,v.y,-.54,v.x,v.y,-.02,sx,sy,0,sx,sy,0)
     uv.push(0,0,0,0,0,0,.5+x/size.x,.5+y/size.y)
     tint.push(1,1,1,1,1,1,1,1,1,1,1,1)
     state.push(-1,0,0,0,-1,0,0,0,-1,0,0,0,0,0,0,0)
   }
   for(const [a,b,c] of T.ShapeUtils.triangulateShape(pts.slice(),[])){
     p.faces.push(p.start+a*4+3,p.start+b*4+3,p.start+c*4+3)
   }
   const ccw=!T.ShapeUtils.isClockWise(pts)
   for(let i=0;i<pts.length;i++){
     const j=(i+1)%pts.length
     const a=p.start+(ccw?i:j)*4,b=p.start+(ccw?j:i)*4
     p.faces.push(a,b,b+1,a,b+1,a+1,a+1,b+1,b+2,a+1,b+2,a+2)
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setAttribute('color',new T.Float32BufferAttribute(tint,3))
 geo.setAttribute('crop',new T.Float32BufferAttribute(state,4))
 geo.setAttribute('soil',new T.BufferAttribute(new Float32Array(state.length),4))
 geo.setIndex(plots.flatMap(p=>p.faces))
 geo.index.setUsage(T.DynamicDrawUsage)
 geo.computeVertexNormals()
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true})
 const atlas=cropAtlas(),grain=soilDetail()
 material.onBeforeCompile=shader=>{
   shader.uniforms.harvest={value:atlas}
   shader.uniforms.grain={value:grain}
   const varyings='varying vec4 bed, furrow; varying vec2 st, field;\n'
   shader.vertexShader='attribute vec4 crop, soil;\n'+varyings+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     bed=crop; furrow=soil; st=uv; field=position.xy;
   `)
   shader.fragmentShader='uniform sampler2D harvest, grain;\n'+varyings+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 slopeBed=vec2(0.);
     float wetBed=0.;
     if (bed.x>=-.5){
       float kind=floor(bed.x+.5);
       vec4 clod=texture2D(grain,field*1.76);
       float loam=texture2D(grain,field*.32).r-.5;
       float moisture=furrow.z;
       vec3 soilColor=mix(vec3(.31,.146,.061),vec3(.15,.067,.033),moisture);
       soilColor*=vec3(1.+.08*furrow.w,1.+.18*furrow.w,1.+.17*furrow.w);
       soilColor*=.62+.78*clod.r+.65*loam;
       soilColor+=clod.a*vec3(.082,.064,.044);
       // Detalle PBR de tierra
       float ridges=6.28318*(furrow.x+.043*loam);
       float furrowStrength=(1.-smoothstep(.08,.52,fwidth(furrow.x)))*(kind==2. ? .26 : .91);
       float root=1.-smoothstep(.0,.46,length(fract(furrow.xy+.5)-.5));
       float cover=smoothstep(.0,.56,bed.y);
       float contact=(.17+.23*cover)*root*bed.w*step(.5,kind);
       soilColor*=1.+.13*cos(ridges)*furrowStrength-contact;
       slopeBed=(clod.gb-.5)*.64+vec2(.17*sin(ridges)*furrowStrength,0.);
       wetBed=moisture*(1.-cover*(1.-bed.w));
       float flags=floor(bed.z+.5);
       // Tierra desnuda y plantas densas no necesitan leer el atlas.
       vec3 fieldColor=soilColor;
       if(flags>=4. || bed.w<.9999){
         vec2 uvBed=.024+st*.952;
         vec2 cell=vec2(mod(kind,3.),floor(kind/3.));
         vec3 leaves=texture2D(harvest,(uvBed+cell)/vec2(3.,2.)).rgb;
         vec3 injury=vec3(1.);
         if(mod(flags,4.)>=2.)injury=mix(injury,vec3(1.62,.74,.67),smoothstep(-.08,.06,loam));
         float straw=smoothstep(.85,1.,bed.y)*float(kind==1.||kind==4.);
         // Entre las instancias lejanas conservar la lectura de los surcos.
         // Se reutilizan sus coordenadas y las tres muestras ya tomadas.
         if(flags>=4.){
           vec2 jitter=vec2(.78*(clod.r-.5),.53*loam)+.19*(leaves.rg-.23);
           vec2 offset=fract(furrow.xy+.5+jitter)-.5;
           float width=kind==3. ? .35 : kind==4. ? .55 : .46;
           float row=length(offset*vec2(1./width,kind==5. ? 2.05 : kind==1. ? 1.72 : 1.15));
           float greens=1.-smoothstep(.24,1.12,row+.38*(clod.r-.5));
           float edge=1.-smoothstep(.45,.49,max(abs(st.x-.5),abs(st.y-.5)));
           vec3 blades=kind==1. ? vec3(.16,.22,.026) : kind==4. ?
              vec3(.098,.158,.018) : vec3(.058,.17,.031);
           blades*=injury*mix(vec3(1.),vec3(1.58,.99,.76),straw);
           blades*=max(.28,.13+1.10*clod.r+.57*leaves.g+.83*loam);
           soilColor=mix(soilColor,blades,greens*cover*edge*.93);
         }
         leaves*=injury*mix(vec3(.76,.94,.84),vec3(1.24,.89,.62),straw);
         fieldColor=mix(soilColor,leaves,(.12+.88*cover)*(1.-bed.w));
       }
       vec3 dry=fieldColor*vec3(1.22,.87,.62)+vec3(.07,.035,.014);
       diffuseColor.rgb=mix(fieldColor,dry,mod(flags,2.));
     }
   `).replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     roughnessFactor-=.26*wetBed;
   `).replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     normal=normalize(normal+mat3(viewMatrix)*vec3(slopeBed,0.));
   `)
   if(grid?.landscape)coatSoil(shader,grid.landscape.uniforms)
 }
 const mesh=new T.Mesh(geo,material)
 mesh.receiveShadow=true
 scene.add(mesh)
 const {crop,color:tints,soil,position}=geo.attributes
 function paint(p,z,border,coverage,phase,rain,severity){
   if(p.border!==border){
     p.border=border
     color.set(border)
     for(let i=0;i<p.pts.length;i++){
       const k=p.start+i*4
       tints.setXYZ(k,color.r*.59,color.g*.54,color.b*.48)
       tints.setXYZ(k+1,color.r,color.g,color.b)
       tints.setXYZ(k+2,color.r*.8,color.g*.8,color.b*.8)
     }
     tints.needsUpdate=true
   }
   const growth=phase<0?0:z.growth
   const moisture=Math.min(1,moistureOf(z)+(z.dry?0:rain))
   const soilChanged=p.moisture!==moisture||p.soil!==z.soil||p.kind!==z.crop
   // bed.z combina sequedad (1), plaga (2) y relleno de hileras (4).
   // El plátano conserva todas sus raíces. En parcelas con talleres se
   // respeta la calle despejada por planting, sin simular hojas en el paso.
   const flags=severity|(p.level===1&&!p.buildings&&z.crop!=='banana'?4:0)
   if(!soilChanged&&p.phase===growth&&p.flags===flags&&p.coverage===coverage)return
   if(soilChanged){
     p.moisture=moisture;p.soil=z.soil
     const {x0,y0,dx,dy}=gridOf(z.crop,p.box)
     const texture=z.soil?.includes('aren')?1:z.soil?.includes('arcill')?-1:0
     for(let i=0;i<p.pts.length;i++){
       const k=p.start+i*4+3
       soil.setXYZW(k,(position.getX(k)-x0)/dx,(position.getY(k)-y0)/dy,moisture,texture)
     }
     soil.needsUpdate=true
   }
   p.phase=growth;p.flags=flags;p.coverage=coverage;p.kind=z.crop
   const id=phase<0?0:Math.max(0,cell(z.crop))
   for(let i=0;i<p.pts.length;i++)crop.setXYZW(p.start+i*4+3,id,growth/100,flags,coverage)
   crop.needsUpdate=true
 }
 function filter(){
   let count=0
   for(const p of plots)if(p.active){
     geo.index.array.set(p.faces,count)
     count+=p.faces.length
   }
   geo.setDrawRange(0,count)
   geo.index.needsUpdate=true
 }
 return {paint,filter,dispose(){atlas.dispose();grain.dispose()}}
}

function flags(scene,count){
 const geo=new T.BoxGeometry()
 const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial(),count*4)
 mesh.frustumCulled=false
 scene.add(mesh)
 const transform=new T.Matrix4()
 function block(hex,x,y,z,w,d,h){
   transform.makeScale(w,d,h).setPosition(x,y,z)
   mesh.setMatrixAt(mesh.count,transform);mesh.setColorAt(mesh.count++,color.set(hex))
 }
 function add(x,y){
   block(0x744c2c,x,y,.88,.048,.048,1.76)
   block(0xff501f,x+.29,y,1.59,.58,.055,.38)
   block(0xfff5cc,x+.29,y-.031,1.63,.048,.01,.17)
   block(0xfff5cc,x+.29,y-.031,1.49,.048,.01,.04)
 }
 function finish(){
   mesh.visible=mesh.count>0
   if(mesh.visible)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
 }
 return {add,begin:()=>mesh.count=0,finish}
}

// Sembrar una vez por parcela y reutilizar sus posiciones. Una llamada
// por especie, etapa y detalle visible. Al cambiar de hora o de cámara
// solo se copian al búfer los grupos en los que cambió alguna planta.
function plantBatches(scene){
 const groups=new Map(),breeze={value:0},material=cropMaterial(breeze)
 function begin(now){
   breeze.value=now*.001
   for(const b of groups.values()){b.num=0;b.count=0;b.dirty=false}
 }
 function include(field,geometry,shade,height=1,width=1,stress=0,ripe=0){
   if(!field.count)return
   const key=2*geometry.id+Number(shade)
   let b=groups.get(key)
   if(!b){
     b={geometry,shade,fields:[],num:0,count:0}
     groups.set(key,b)
   }
   if(b.fields[b.num]!==field||field.height!==height||field.width!==width||field.stress!==stress||field.key!==key||field.ripe!==ripe)b.dirty=true
   field.height=height;field.width=width;field.stress=stress;field.key=key;field.ripe=ripe
   b.fields[b.num++]=field
   b.count+=field.count
 }
 function finish(){
   for(const b of groups.values()){
     b.fields.length=b.num
     if(!b.count){if(b.mesh)b.mesh.visible=false;continue}
     let mesh=b.mesh
     if(!mesh||mesh.instanceMatrix.count<b.count){
       if(mesh){mesh.removeFromParent();mesh.dispose()}
       const capacity=Math.max(48,Math.ceil(b.count*1.25))
       mesh=b.mesh=new T.InstancedMesh(b.geometry,material,capacity)
       mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3)
       mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
       mesh.instanceColor.setUsage(T.DynamicDrawUsage)
       mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.castShadow=b.shade
       scene.add(mesh);b.dirty=true
     }
     mesh.visible=true
     if(!b.dirty&&mesh.count===b.count)continue
     mesh.count=b.count
     const matrices=mesh.instanceMatrix.array,tints=mesh.instanceColor.array
     let offset=0
     for(const f of b.fields){
       const end=offset+f.count
       matrices.set(f.matrix,offset*16)
       tints.set(f.colors,offset*3)
       if(f.height!==1||f.width!==1)for(let i=offset;i<end;i++){
         const j=i*16
         matrices[j]*=f.width;matrices[j+1]*=f.width
         matrices[j+4]*=f.width;matrices[j+5]*=f.width
         matrices[j+10]*=f.height
       }
       if(f.stress||f.ripe){
         const dry=f.stress&1,pest=f.stress&2
         const red=dry ? 1.68 : 1+.44*f.ripe
         const green=dry ? .76 : 1-.035*f.ripe
         const blue=dry ? .72 : 1-.08*f.ripe
         for(let i=offset;i<end;i++){
           const j=i*3
           const spot=pest&&tints[j+1]<.96
           tints[j]*=spot?red+.61:red
           tints[j+1]*=spot?green*.70:green
           tints[j+2]*=spot?blue*.71:blue
         }
       }
       offset=end
     }
     for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
       a.clearUpdateRanges()
       a.addUpdateRange(0,b.count*a.itemSize)
       a.needsUpdate=true
     }
   }
 }
 return {begin,include,finish,material}
}

export function parcels(scene,zones,boot,grid){
 const plots=zones.map(({polygon,region},i)=>{
   const pts=region||polygon.map(([x,y])=>new T.Vector2((x-y)/141.42,(x+y-2160)/141.42))
   const box=new T.Box2().setFromPoints(pts),center=box.getCenter(new T.Vector2())
   const bounds=new T.Sphere(new T.Vector3(center.x,center.y,.65),Math.hypot(box.min.distanceTo(center),1.25))
   return {pts,box,center,bounds,district:boot.plots[i].district||0}
 })
 const base=terrain(scene,plots,grid),alerts=flags(scene,plots.length)
 const label=new T.LineLoop(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xfff8b1}))
 scene.add(label)
 const cache=new Set(),beds=plantBatches(scene)
 let current,selection
 function discard(p){
   p.field=null;p.dense=null;p.sparse=null;cache.delete(p)
 }
 // El índice de BESA es base cero. En las respuestas sin id explícito es
 // también el identificador estable de la parcela. Ninguna vista, nivel
 // de detalle o selección de interfaz interviene en estos tramos.
 function workLanes(index,ax,ay,radius=.72){
   const p=plots[index],z=current?.plots[index]
   if(!Number.isInteger(index)||!p||!z||z.use==='potrero'||!Number.isFinite(ax)||
       !Number.isFinite(ay)||!Number.isFinite(radius)||radius<=0)return noLanes
   const phase=phaseOf(z),identity=Number.isInteger(z.id)?z.id:index
   radius=Math.min(.85,radius)
   let work=p.work
   if(!work||work.crop!==z.crop||work.plan!==p.plan){
     const bed=workRows(z.crop,p.pts,index,p.buildings)
     work=p.work={crop:z.crop,plan:p.plan,bed,queries:[]}
   }
   if(!work.bed)return noLanes
   for(const q of work.queries){
     if(q.x===ax&&q.y===ay&&q.radius===radius&&q.phase===phase&&q.identity===identity)return q.lanes
   }
   const lanes=inside(ax,ay,work.bed.inner,0)?
     laneOptions(work.bed,p.buildings||[],phase,ax,ay,radius,identity):noLanes
   if(work.queries.length>=4)work.queries.shift()
   work.queries.push({x:ax,y:ay,radius,phase,identity,lanes})
   return lanes
 }
 function update(w,index,communities){
   if(index!==selection){
     selection=index
     label.geometry.dispose()
     if(index>=0)label.geometry=new T.BufferGeometry().setFromPoints(plots[index].pts)
     label.position.z=.026
   }
   current=w.plots.some(z=>z.use==='palma')?{...w,plots:w.plots.map(z=>seen(z,w.day))}:w
   const occupied=new Map()
   if(w.lab?.flags?.sinMagia)for(const b of Object.values(w.fabricas?.plants||{})){
     if(b.x==null||b.plot==null)continue
     if(!occupied.has(b.plot))occupied.set(b.plot,[])
     occupied.get(b.plot).push(b)
   }
   for(const [i,p] of plots.entries()){
     const z=current.plots[i]
     p.buildings=occupied.get(i)
     const plan=p.buildings?.map(b=>[b.x,b.y,b.workX,b.workY,b.halfWidth,b.halfDepth].join(',')).join('/')
     if(p.field&&(p.kind!==z.crop||plan!==p.plan))discard(p)
     p.plan=plan
     p.rim=communities?communities[z.community]:i===selection?0xffda55:0xd4ac70
     if(z.fenced&&!p.fence){p.fence=buildFence(p.pts,grid.coating?.(finishId.wood));scene.add(p.fence)}
     // La misma cerca física se conserva aunque se oculte su dibujo.
     if(p.fence&&p.wasFenced!==!!z.fenced){
       p.wasFenced=!!z.fenced
       grid.physics.fence(i,p.fence,p.wasFenced)
       p.recover=p.wasFenced
     }
   }
 }
 function frame(view,camera,frustum,lab,now,vegetation,threshold=39,quality=1,reach=1){
   if(!current)return
   let changed=false
   const rain=Math.min(.17,Math.max(0,(current.weather?.rain||0)*.006))
   alerts.begin()
   beds.begin(now)
   for(let i=0;i<plots.length;i++){
     const p=plots[i],z=current.plots[i]
     if(p.recover){p.recover=false;view.recover()}
     const active=frustum.intersectsSphere(p.bounds)&&view.centered(point.copy(p.bounds.center).project(camera))
     if(active!==p.active){p.active=active;changed=true}
     if(!active){
       if(p.field)p.field.visible=false
       if(p.fence)p.fence.visible=false
       continue
     }
     // La perspectiva de la repetición calcula la distancia en 3D.
     const pixels=view.pixels(point.set(p.center.x,p.center.y,0))
     const scale=pixels*reach
     if(p.fence)p.fence.visible=p.wasFenced&&scale>=7
     if(z.alert&&lab?.visible(i))alerts.add(z.x+.44,z.y)
     const phase=vegetation?phaseOf(z):-1
     const planted=phase>=0
     const level=p.level=planted?cropLevel(scale,p.level,threshold,quality):0
     const amount=level?smooth(scale*(.56+.44*quality),15,36):planted?0:1
     const severity=(z.dry?1:0)|(z.pest&&planted?2:0)
     base.paint(p,z,p.rim,amount,phase,rain,severity)
     if(!level){if(p.field)p.field.visible=false;continue}
     const slot=level===1?'sparse':'dense'
     if(!p[slot]){
       p[slot]=planting(z.crop,p.pts,i,true,p.buildings,level===1)
       cache.add(p)
     }
     const field=p.field=p[slot]
     field.visible=true
     const progress=development(z.growth)
     const height=progress*(.23+.77*amount)
     const ripe=ripening(z.crop,z.growth)
     const outline=p.outline=level===1&&pixels<(p.outline?17.5:15.5)
     const geometry=foliage(z.crop,outline?0:level,phase),width=Math.sqrt(progress)
     if(level===1)beds.include(field,geometry,false,height,width,severity,ripe)
     else for(const group of field.segments){
       if(frustum.intersectsBox(group.bounds))beds.include(group,geometry,quality>.14,height,width,severity,ripe)
     }
     if(field.guides&&phase>0)beds.include(field.guides,foliage('stake',1),false)
     if(level===3&&quality>.25)beds.include(field.verge,foliage('verge',1),false,1,1,z.dry?1:0)
   }
   beds.finish()
   if(changed)base.filter()
   label.visible=selection>=0&&plots[selection].active
   alerts.finish()
   if(cache.size>64)for(const p of cache){
     if(!p.field.visible)discard(p)
     if(cache.size<=64)break
   }
 }
 return {plots,frame,update,workLanes,dispose:base.dispose,cropMaterial:beds.material}
}
