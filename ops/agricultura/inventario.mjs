// Ejecutar desde la raíz con Node y sin dependencias instaladas.
// Regeneración local. El visor nunca lee este informe ni lo descarga.
import {register} from 'node:module'
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {metresPerUnit,units} from '../../web/medidas.js'
import {development} from '../../web/fenologia.js'

register('./three.mjs',import.meta.url)
const T=await import('three')
const {botanicalMesh}=await import('../../web/botanica.js')
const {ruralAnatomy}=await import('../../web/anatomia-rural.js')
const {coats}=await import('../../web/corral.js')
const {tuft}=await import('../../web/piezas-rurales.js')
const {soilDetail,cropAtlas,texture,crops,tints}=await import('../../web/superficies.js')

const assets=[]
function digest(blocks){
 const h=createHash('sha256')
 let bytes=0
 for(const a of blocks){
   const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength)
   h.update(b)
   bytes+=b.length
 }
 return {sha256:h.digest('hex'),bytes}
}
function mesh(g,source,lod,material,scale=[1,1,1],extra={}){
 const attributes=Object.keys(g.attributes).sort().map(k=>g.attributes[k].array)
 if(g.index)attributes.push(g.index.array)
 if(attributes.some(a=>!a.every(Number.isFinite)))throw Error('Geometría no finita '+g.name)
 if(!g.boundingBox)g.computeBoundingBox()
 const sizes=g.boundingBox.getSize(new T.Vector3()).toArray()
 const dimensionsM=sizes.map((v,i)=>Number((v*scale[i]*metresPerUnit).toFixed(4)))
 const triangles=(g.index?.count??g.attributes.position.count)/3
 assets.push({id:g.name,source,lod,...extra,...digest(attributes),triangles,dimensionsM,material})
}
for(const crop of ['banana','corn','rice','yam','beans'])for(let phase=0;phase<4;phase++){
 const growth=[10,40,75,100][phase],height=development(growth),width=Math.sqrt(height)
 for(let level=1;level<=3;level++){
   const spread=level===1&&crop!=='banana'&&crop!=='corn'?width*1.22:width
   mesh(botanicalMesh(crop,phase,level),'botanica.js',level,'foliage',[spread,spread,height],{growth})
 }
}
mesh(botanicalMesh('verge',3,1),'botanica.js',3,'foliage')
mesh(botanicalMesh('stake',3,1),'botanica.js',[2,3],'foliage',[units(.029),units(.029),units(1.6)])
tuft.name='agricultura/pasto'
mesh(tuft,'piezas-rurales.js',[1,2],'grass',[.091,.091,.069])
const models=ruralAnatomy()
for(const g of [models.cow,models.skull,models.tail,models.hen,models.beak,models.foot])mesh(g,'anatomia-rural.js',2,'coat')
for(const rows of [models.hens,models.cows])rows.forEach((g,level)=>mesh(g,'anatomia-rural.js',level,'coat'))
const materials=new Map()
coats(materials)
const shader={vertexShader:'',fragmentShader:'',uniforms:{}}
materials.get(models.skull).onBeforeCompile(shader)
for(const [name,source,map] of [['pelo','corral.js',shader.uniforms.fibre.value],['suelo','superficies.js',soilDetail()]]){
 const {data,width,height}=map.image
 assets.push({id:'agricultura/'+name,source,format:'RGBA8',pixels:[width,height],...digest([data])})
}
// El rasterizador del navegador puede variar el antialias. Fijar la receta
// del atlas en vez de declarar un hash de píxeles distinto por plataforma.
const recipe=Buffer.from([texture.toString(),cropAtlas.toString(),JSON.stringify({crops,tints})].join('\n'))
assets.push({id:'agricultura/atlas',source:'superficies.js',format:'receta JS',pixels:[768,512],...digest([recipe])})
const report={
 version:1,date:'2026-12-21',author:'Matuya y colaboradores del fork',
 license:'MIT',licenseUrl:'../../../LICENSE',redistribution:'Conservar los avisos de autoría y licencia del código.',
 sourceUrl:'../../{source}',type:'procedural',
 measurements:'Malla en metros a escala nominal de la etapa indicada. Los soportes usan la sección del poste y las piezas animales la pose de reposo.',
 transforms:'Conversión de metros a unidades locales, colocación determinista e instancias. El visor añade variación de talla, orientación, viento y gestos.',
 integrity:'SHA-256 y bytes de atributos ordenados por nombre seguidos del índice, o RGBA8 de la textura sin mipmaps. En el atlas se mide el código de la receta.',
 materials:{
   foliage:{type:'MeshStandardMaterial',textures:[]},
   grass:{type:'MeshStandardMaterial',textures:[]},
   coat:{type:'MeshStandardMaterial',textures:['agricultura/pelo']},
   terrain:{type:'MeshStandardMaterial',textures:['agricultura/suelo','agricultura/atlas']}
 },
 assets
}
const folder=new URL('../../web/assets/agricultura/',import.meta.url)
const path=new URL('inventario.json',folder)
const output=JSON.stringify(report,null,2)+'\n'
if(process.argv.includes('--check')){
 if(readFileSync(path,'utf8')!==output)throw Error('Inventario desactualizado. Ejecuta node ops/agricultura/inventario.mjs')
}else{
 mkdirSync(folder,{recursive:true})
 writeFileSync(path,output)
}
console.log(assets.length+' recursos, '+assets.reduce((n,a)=>n+a.bytes,0)+' bytes de atributos, índices, mapas y receta')
