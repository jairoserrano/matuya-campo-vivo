import * as T from 'three'
import {masonry,cutStone} from './cantera.js'
import {waterGeometry,waveMap} from './chorros.js'
import {observer} from './medidas.js'
import {falls,plume} from './surtidores.js'

const stoneFinish=`
 float relief=texture2D(terrainNoise,vMapUv*vec2(1.72,3.)).g;
 diffuseColor.rgb*=.84+.29*relief;
 // Luz rasante desde las bocas sumergidas. La cenefa no emite luz.
 if(nightLevel>.001){
   float r=length(localPlace.xy);
   float h=localPlace.z;
   float foot=(1.-smoothstep(.43,.99,h))*(1.-smoothstep(.35,.48,r));
   float underside=smoothstep(.91,1.09,h)*(1.-smoothstep(1.10,1.18,h));
   float light=foot*.47+underside*.21;
   float caustic=texture2D(terrainNoise,localPlace.xy*.9+vec2(h*.7,waterTime*.125)).g;
   totalEmissiveRadiance+=nightLevel*light*diffuseColor.rgb*vec3(1.,.57,.214)*(.72+.47*caustic);
 }
`

// Coordenadas en el plano del vaso. Los radios de impacto proceden de la
// misma trayectoria que la malla. Se filtran las ondas pequeñas al alejarse.
const refraction=`
 vec3 gleam=vec3(0.);
 float froth=0.;
 float poolShade=1.;
 vec2 drift=vec2(.052,-.096)*waterTime;
 vec2 surfaceTilt=vec2(0.);
 float wet=0.;
 if(fall.x<1.5){
   vec2 p=localPlace.xy;
   bool high=fall.x>.5;
   float r=length(p);
   float sector=high?${2*Math.PI/plume.count}:${2*Math.PI/falls.count};
   float a=mod(atan(p.y,p.x+.000001)+sector*.5,sector)-sector*.5;
   float impact=high?${plume.drop}:${falls.drop};
   vec2 d=r*vec2(cos(a),sin(a))-vec2(impact,0.);
   float radius=length(d);
   vec2 axis=p/max(.001,r);
   vec2 radial=mat2(axis.x,axis.y,-axis.y,axis.x)*normalize(vec2(r-impact*cos(a),impact*sin(a))+vec2(1.e-6));
   vec3 b=texture2D(eddies,p*.53+drift).rgb;
   vec3 c=texture2D(eddies,p*.82+drift.yx).rgb;
   float grain=1.-smoothstep(.013,.066,length(fwidth(p)));
   float travel=radius*79.-waterTime*10.+1.13*b.r+.87*c.g;
   float strength=(1.-smoothstep(.04,high?.24:.43,radius))*grain;
   float wave=sin(travel);
   float wash=(1.-smoothstep(.008,.125,radius))*(.77+.3*wave);
   froth=clamp((wash*(.78+b.b+c.b))+.14*strength*smoothstep(.8,1.,wave),0.,1.);
   surfaceTilt=(b.rg+c.gr-1.)*.11+radial*(.089*wave*strength+wash*.12)*grain;
   // Gres de fondo bajo una lámina de agua. El desvío de las juntas y las
   // manchas de luz comparten el campo de pendientes de la normal.
   vec2 bend=surfaceTilt*(high?.077:.16);
   float tile=texture2D(eddies,(p+bend)*1.4).a;
   float focus=(b.b+c.b)*grain;
   float rim=high?.72:1.48;
   float edge=smoothstep(rim-.17,rim,r);
   float foot=1.-smoothstep(high?.12:.33,high?.24:.49,r);
   poolShade=1.-.4*edge-.39*foot;
   vec3 bottom=mix(vec3(.011,.178,.19),vec3(.134,.56,.507),tile);
   diffuseColor.rgb=mix((bottom+vec3(.066,.128,.132)*focus)*poolShade,vec3(.81,.92,.9),froth);
   wet=.025+.1*edge;
   float beam=(1.-smoothstep(.005,high?.13:.29,radius))*(.77+.47*focus);
   float inset=length(vec2(r-.413,1.26*a));
   float lamp=high?0.:(1.-smoothstep(.017,.064,inset))+.55*(1.-smoothstep(.03,.29,inset));
   gleam=nightLevel*(vec3(.73,.41,.116)*lamp+vec3(.27,.221,.117)*beam+
                    vec3(.008,.051,.052)*(.6+.75*tile+.89*focus));
 }else{
   // La estría se desplaza con el tiempo de vuelo, no a velocidad uniforme
   // en altura. Las gotas se iluminan con el cielo de la misma hora.
   float thread=fall.y-waterTime+.143*fall.z+fall.w;
   float flash=texture2D(eddies,vec2(thread*.83,fall.z*.31+fall.w)).b;
   froth=fall.x>3.5?.82:.15+flash*.79;
   diffuseColor.rgb=mix(vec3(.095,.378,.381),vec3(.9,.986,1.),froth);
   gleam=diffuseColor.rgb*(.16+.5*flash)*(.23+.77*daylight);
   gleam+=nightLevel*vec3(.31,.21,.102)*(.26+froth+flash);
 }
`

const reflection=`
 if(fall.x<1.5){
   vec3 eye=isOrthographic?vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z):normalize(cameraPosition-localPlace);
   vec3 up=normalize(vec3(surfaceTilt,1.));
   vec3 ray=reflect(-eye,up);
   float grazing=pow(1.-clamp(dot(up,eye),0.,1.),5.);
   vec3 sky=mix(horizon,zenith,smoothstep(.06,.94,ray.z));
   // Reflejo aproximado de la columna y del reverso de la taza, sin
   // volver a dibujar la escena desde una cámara reflejada.
   if(fall.x<.5 && reflections>.5){
     vec2 p=localPlace.xy;
     float cap=.70/max(.008,ray.z);
     float foot=clamp(-dot(p,ray.xy)/max(.001,dot(ray.xy,ray.xy)),0.,cap);
     float pillar=1.-smoothstep(.21,.258,length(p+ray.xy*foot));
     float plate=1.-smoothstep(.63,.76,length(p+ray.xy*cap));
     vec3 warm=mix(vec3(.423,.321,.199),vec3(.38,.145,.047),nightLevel);
     sky=mix(sky,warm,max(pillar,plate)*.9);
   }
   float solar=pow(max(dot(ray,solarRay),0.),196.)*smoothstep(0.,.08,solarRay.z);
   float shine=(wet+.64*grazing)*(1.-froth)*reflections;
   outgoingLight=mix(outgoingLight,sky*poolShade,shine);
   outgoingLight+=reflections*sunTint*solar*(1.-.7*cover)*(.76-.65*froth);
 }
 outgoingLight+=gleam;
`

function liquid(sky,map){
 const m=new T.MeshStandardMaterial({roughness:.218})
 m.onBeforeCompile=shader=>{
   for(const key of ['horizon','zenith','solarRay','daylight','sunTint','cover'])
     shader.uniforms[key]=sky[key]
   shader.uniforms.eddies={value:map}
   shader.vertexShader='attribute vec4 waterData; varying vec4 fall;\n'+shader.vertexShader
     .replace('#include <begin_vertex>',`
       #include <begin_vertex>
       fall=waterData;
       if(fall.x>3.5){
         float t=fract(waterTime/fall.w+fall.x);
         transformed.xy+=fall.yz*t;
         transformed.z+=${observer.gravity*.5}*fall.w*fall.w*t*(1.-t);
       }else if(fall.x>1.5){
         float along=fall.y-waterTime+fall.w;
         transformed+=objectNormal*(.0016*sin(47.*along)+.0012*sin(73.*along+fall.z));
       }
     `)
   shader.fragmentShader=`varying vec4 fall;
     uniform vec3 horizon,zenith,solarRay,sunTint;
     uniform float daylight,cover;
     uniform sampler2D eddies;
   `+shader.fragmentShader
     .replace('#include <normal_fragment_maps>',`
       #include <normal_fragment_maps>
       if(fall.x<1.5)normal=normalize(mat3(viewMatrix)*vec3(surfaceTilt,1.));
     `)
     .replace('#include <opaque_fragment>',reflection+'\n#include <opaque_fragment>')
 }
 return m
}

export function fountain(scene,sky,decorate,beds){
 const tiles=masonry(),waves=waveMap()
 const stone=new T.MeshStandardMaterial({map:tiles,vertexColors:true,roughness:.81})
 const spray=liquid(sky,waves)
 decorate(stone,'cantera',stoneFinish)
 decorate(spray,'chorros',refraction)
 const low=cutStone(false,beds),high=cutStone(true,beds)
 const bowl=new T.Mesh(low,stone),water=new T.Mesh(waterGeometry(),spray)
 bowl.name='Fuente · piedra y cenefa'
 water.name='Fuente · agua'
 bowl.receiveShadow=water.receiveShadow=bowl.castShadow=true
 scene.add(bowl,water)
 const sizes=water.geometry.userData.counts
 function frame(camera,range){
   const size=camera.projectionMatrix.elements[5]*range/
     (camera.isOrthographicCamera?1:Math.max(1,camera.position.length()))
   // Histéresis para evitar conmutaciones repetidas al borde de la plaza.
   bowl.geometry=size>(bowl.geometry===high?.089:.101)?high:low
   const level=size>.12?2:size>.023?1:0
   water.geometry.setDrawRange(0,sizes[level])
 }
 function dispose(){
   scene.remove(water,bowl)
   for(const part of [low,high,water.geometry,stone,spray,tiles,waves])part.dispose()
 }
 return {frame,dispose}
}
