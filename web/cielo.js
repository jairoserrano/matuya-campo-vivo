import * as T from 'three'
import {random} from './plantas.js'
import {solar,overcast} from './sol.js'

// Ruido periódico en una textura local. Se comparte entre capas de nubes.
// Cada píxel se genera una vez y las octavas más finas tienen mipmaps.
function cloudMap(){
 const rng=random(40251),n=256
 const pixels=new Uint8Array(4*n*n)
 const sum=new Float32Array(n*n)
 const curve=x=>x*x*(3-2*x)
 let amplitude=.51
 for(let count=4;count<=128;count*=2){
   const a=Float32Array.from({length:count**2},()=>rng()-.5)
   for(let y=0;y<n;y++){
     const v=y*count/n,j=Math.floor(v),j0=j*count,j1=((j+1)%count)*count
     const fy=curve(v-j)
     for(let x=0;x<n;x++){
       const u=x*count/n,i=Math.floor(u),k=(i+1)%count,fx=curve(u-i)
       const low=a[i+j0]+fx*(a[k+j0]-a[i+j0])
       const high=a[i+j1]+fx*(a[k+j1]-a[i+j1])
       sum[x+n*y]+=amplitude*(low+fy*(high-low))
     }
   }
   amplitude*=.55
 }
 for(let i=0;i<sum.length;i++){
   pixels[i*4]=T.MathUtils.clamp(127+301*sum[i],0,255)
   pixels[i*4+1]=rng()<.0016?101+147*rng():0
   pixels[i*4+2]=rng()*255
   pixels[i*4+3]=255
 }
 const texture=new T.DataTexture(pixels,n,n)
 texture.wrapS=texture.wrapT=T.RepeatWrapping
 texture.magFilter=T.LinearFilter
 texture.minFilter=T.LinearMipmapLinearFilter
 texture.generateMipmaps=texture.needsUpdate=true
 return texture
}

const vertex=`
 varying vec3 aim;
 void main(){
   vec2 slope=(position.xy+vec2(projectionMatrix[2].xy))/vec2(projectionMatrix[0].x,projectionMatrix[1].y);
   aim=vec3(slope,-1.)*mat3(viewMatrix);
   gl_Position=vec4(position.xy,1.,1.);
 }`

const fragment=`
 varying vec3 aim;
 uniform sampler2D clouds;
 uniform vec3 solarRay,zenith,horizon,sunTint;
 uniform float level,skyTime,cover,daylight,dusk;
 void main(){
   vec3 ray=normalize(aim);
   float up=clamp(ray.z,0.,1.);
   float alignment=max(0.,dot(ray,solarRay));
   float warm=dusk*pow(alignment,4.);
   float sunlit=smoothstep(-.02,.035,solarRay.z);
   vec3 base=mix(horizon,zenith,1.-exp(-up*2.8));
   // Más bruma hacia el horizonte y más luz en la dirección solar.
   base+=daylight*(1.-.64*cover)*(.105*pow(alignment,5.)+.42*pow(alignment,68.))*sunTint;
   base+=warm*vec3(.51,.16,.03)*(1.-up);
   vec2 uv=.159*ray.xy/(up+.073);
   vec2 wind=skyTime*vec2(.0017,.00046);
   float density=texture2D(clouds,uv+wind).r;
   vec2 detail=mat2(.82,.57,-.57,.82)*uv*3.87+wind*2.4;
   float puff=texture2D(clouds,detail).r-.5;
   density+=.36*puff;
   if(level>1.5)density+=.108*(texture2D(clouds,detail*3.1).r-.5);
   float edge=.65-.29*cover;
   float layer=smoothstep(edge-.105,edge+.146,density)*smoothstep(.004,.115,up);
   float shade=.81-.38*smoothstep(edge,edge+.36,density)+.28*puff;
   if(level>2.5){
     vec2 stepSun=solarRay.xy*.037;
     float lit=density-texture2D(clouds,uv+wind+stepSun).r;
     shade+=.46*lit;
   }
   // Luz en la parte superior de las nubes y difusión por la base.
   vec3 vapor=mix(horizon*.62,vec3(.87,.91,.94),daylight);
   vapor=mix(vapor,vec3(1.,.53,.27),warm*.6);
   vapor*=shade+.21*alignment+.28*(1.-cover);
   if(daylight<.5 && up>.02){
     float star=texture2D(clouds,1.89*ray.xy/(up+1.)).g;
     base+=vec3(.52,.59,.78)*star*star*(1.-daylight*2.)*smoothstep(.02,.28,up);
   }
   float separation=length(ray-solarRay);
   float aa=max(fwidth(separation),.00008);
   float disc=1.-smoothstep(.00465-aa,.00465+aa,separation);
   float halo=.61*exp(-separation*25.);
   base+=sunlit*(disc*4.+halo)*sunTint;
   vec3 color=mix(base,vapor,layer*.97);
   gl_FragColor=vec4(max(color,vec3(0.)),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`

const smooth=T.MathUtils.smoothstep
const C=hex=>new T.Color(hex)
const palette={
 sky:[0x08182f,0x3783c3,0x626a96],edge:[0x344971,0xb8dbea,0xffae74],
 sunlight:[0xf28b53,0xfff3df,0xffaa63],air:[0xafbcd9,0xdeefff,0xffd8b7],
 earth:[0xac9092,0xead7be,0xf8bd8e]
}
for(const key in palette)palette[key]=palette[key].map(C)
const cloudTop=C(0x829eb8),cloudBase=C(0xb6cbd1)

export function skyDome(scene,sun,hemi,clock,sky){
 const uniforms={
   clouds:{value:null},skyTime:clock,level:{value:0},cover:{value:.24},
   solarRay:{value:new T.Vector3()},zenith:{value:C(0)},horizon:{value:C(0)},
   sunTint:{value:sun.color},daylight:{value:1},dusk:{value:0}
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
 const material=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,depthWrite:false})
 const dome=new T.Mesh(geo,material)
 dome.name='Cielo de Matuya'
 dome.frustumCulled=dome.visible=false
 // Dibujar detrás de los sólidos, antes de los cristales y los halos.
 dome.renderOrder=10000
 scene.add(dome)
 const zenith=uniforms.zenith.value,horizon=uniforms.horizon.value
 function light(hour,day,weather,direction){
   const ray=uniforms.solarRay.value.copy(solar(day,hour))
   const cloud=uniforms.cover.value=overcast(weather)
   const daylight=uniforms.daylight.value=smooth(ray.z,-.124,.122)
   const dusk=uniforms.dusk.value=smooth(ray.z,-.148,-.024)*(1-smooth(ray.z,.015,.34))
   // La dirección se clava en el horizonte únicamente con la luz apagada.
   direction.copy(ray);direction.z=Math.max(.001,ray.z);direction.setLength(185)
   const mix=(color,[night,noon,warm],weight=1)=>color.copy(night).lerp(noon,daylight).lerp(warm,dusk*weight)
   mix(zenith,palette.sky,.53).lerp(cloudTop,cloud*daylight*.76)
   mix(horizon,palette.edge,.69).lerp(cloudBase,cloud*daylight*.67)
   mix(sun.color,palette.sunlight)
   mix(hemi.color,palette.air,.48)
   mix(hemi.groundColor,palette.earth,.4)
   sun.intensity=smooth(ray.z,0,.137)*(2.76+.22*dusk)*(1-.58*cloud)
   hemi.intensity=1.54+.16*daylight+.45*cloud*daylight
   scene.fog.color.copy(horizon)
   if(sky){
     sky.parentElement.style.background='linear-gradient(#'+zenith.getHexString()+',#'+horizon.getHexString()+' 57%)'
     sky.style.opacity=(1-daylight)*(1-cloud)
   }else scene.background.copy(horizon)
   return 1-daylight
 }
 function prepare(){
   uniforms.clouds.value??=cloudMap()
   dome.userData.precompile=true
 }
 function frame(camera,level){
   // En la cámara ortográfica isPerspectiveCamera es undefined. Three
   // solo omite objetos con visible === false.
   dome.visible=level>0&&camera.isPerspectiveCamera===true
   uniforms.level.value=level
   if(dome.visible&&!uniforms.clouds.value)prepare()
 }
 function dispose(){
   dome.removeFromParent();geo.dispose();material.dispose()
   uniforms.clouds.value?.dispose()
 }
 return {light,frame,prepare,dispose,uniforms}
}
