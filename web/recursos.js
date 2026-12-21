// El catálogo se conserva durante la visita. Un recurso binario sólo se
// mantiene mientras alguien lo usa. Las plantillas son compartidas e inmutables.
const catalogs=new Map(), cache=new Map()
const validId=/^[a-z0-9-]+\/[a-z0-9-]+$/
const abortError=()=>new DOMException('Carga cancelada','AbortError')
const here=path=>new URL(path,import.meta.url)
async function local(path,signal){
 const res=await fetch(here(path),{signal,mode:'same-origin',redirect:'error'})
 if(!res.ok)throw Error(`${path} (HTTP ${res.status})`)
 return res
}
async function catalog(category){
 if(!catalogs.has(category)){
  const reading=local('assets/'+category+'/catalogo.json').then(r=>r.json()).then(doc=>{
   if(doc.version!==1||!Array.isArray(doc.assets))throw Error('Catálogo incompatible: '+category)
   const items=new Map()
   for(const a of doc.assets){
    if(!validId.test(a.id)||!a.id.startsWith(category+'/')||items.has(a.id)||
        !/^(glb|ktx2|webp)$/.test(a.type)||a.path!=='assets/'+a.id+'.'+a.type||
        !Number.isSafeInteger(a.bytes)||a.bytes<=0||!/^[\da-f]{64}$/.test(a.sha256)){
     throw Error('Ficha inválida: '+a.id)
    }
    items.set(a.id,a)
   }
   return items
  }).catch(error=>{catalogs.delete(category);throw error})
  catalogs.set(category,reading)
 }
 return catalogs.get(category)
}
async function bytes(id,type,signal){
 const info=(await catalog(id.split('/')[0])).get(id)
 if(!info||info.type!==type)throw Error('Recurso desconocido: '+id)
 if(signal.aborted)throw abortError()
 if(!globalThis.crypto?.subtle)throw Error('La verificación de recursos requiere HTTPS o localhost')
 const buffer=await (await local(info.path,signal)).arrayBuffer()
 if(buffer.byteLength!==info.bytes)throw Error('Tamaño incorrecto: '+id)
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))
 if(info.sha256!==Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')){
  throw Error('Huella incorrecta: '+id)
 }
 if(signal.aborted)throw abortError()
 return buffer
}

// Cancelar una vista no interrumpe otra que todavía espera el mismo archivo.
// También se libera un resultado tardío si el descodificador no se puede parar.
async function acquire(id,type,decode,signal){
 if(!validId.test(id))throw Error('Identificador inválido: '+id)
 if(signal?.aborted)throw abortError()
 const key=type+':'+id
 let entry=cache.get(key)
 if(!entry){
  const controller=new AbortController()
  entry={controller,users:0}
  entry.pending=bytes(id,type,controller.signal).then(decode).then(result=>{
   if(entry.users===0)result.dispose()
   else entry.dispose=result.dispose
   return result.value
  })
  cache.set(key,entry)
 }
 ++entry.users
 return new Promise((resolve,reject)=>{
  let active=true
  function release(){
   if(!active)return
   active=false
   signal?.removeEventListener('abort',cancel)
   if(--entry.users===0){
    cache.delete(key)
    entry.controller.abort()
    entry.dispose?.()
   }
  }
  function cancel(){release();reject(abortError())}
  signal?.addEventListener('abort',cancel,{once:true})
  entry.pending.then(value=>{
   if(!active)return
   signal?.removeEventListener('abort',cancel)
   resolve({...value,release})
  },err=>{release();reject(err)})
 })
}

function glbJSON(buffer){
 const header=new DataView(buffer)
 if(buffer.byteLength<20||header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||
    header.getUint32(8,true)!==buffer.byteLength||header.getUint32(16,true)!==0x4e4f534a){
  throw Error('Se esperaba un GLB 2.0')
 }
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,header.getUint32(12,true))))
 if([...(json.buffers||[]),...(json.images||[])].some(a=>'uri' in a)){
  throw Error('El GLB debe contener todos sus recursos')
 }
 return json
}
function disposeGLTF(scenes){
 const assets=new Set()
 for(const scene of scenes)scene.traverse(o=>{
  if(o.geometry)assets.add(o.geometry)
  if(o.skeleton)assets.add(o.skeleton)
  for(const mat of [].concat(o.material||[])){
   assets.add(mat)
   for(const t of Object.values(mat))if(t?.isTexture)assets.add(t)
  }
 })
 const bitmaps=new Set()
 for(const asset of assets){
  if(asset.isTexture&&asset.image?.close)bitmaps.add(asset.image)
  asset.dispose()
 }
 for(const image of bitmaps)image.close()
}
async function model(buffer){
 const json=glbJSON(buffer)
 const {GLTFLoader}=await import('./vendor/loaders/GLTFLoader.js')
 const loader=new GLTFLoader()
 if(json.extensionsUsed?.includes('EXT_meshopt_compression')){
  const {MeshoptDecoder}=await import('./vendor/libs/meshopt_decoder.module.js')
  loader.setMeshoptDecoder(MeshoptDecoder)
 }
 const doc=await loader.parseAsync(buffer,'')
 return {value:{scene:doc.scene},dispose:()=>disposeGLTF(doc.scenes)}
}

export function loadModel(id,{signal}={}){return acquire(id,'glb',model,signal)}

// Una visita suele pedir un solo atlas. Compartir el transcodificador en
// cambios rápidos de perfil y soltar la memoria WASM al terminar la ráfaga.
const readers=new WeakMap()
async function atlas(buffer,renderer){
 const {KTX2Loader}=await import('./vendor/loaders/KTX2Loader.js')
 const {RepeatWrapping,NoColorSpace}=await import('three')
 let reader=readers.get(renderer)
 if(!reader){
   const loader=new KTX2Loader().detectSupport(renderer)
   loader.setTranscoderPath(here('vendor/libs/basis/').href)
   // Un trabajador por archivo concurrente, con margen para la aplicación
   // y la simulación. Los atlas de 13 capas se transcodifican de una vez.
   const cores=navigator.hardwareConcurrency||2
   loader.setWorkerLimit(Math.max(1,Math.min(2,Math.floor(cores/4))))
   readers.set(renderer,reader={loader,consumers:0})
 }
 clearTimeout(reader.stop)
 reader.consumers++
 let timer
 try{
   // En r160 la entrada que acepta el ArrayBuffer verificado es interna.
   // Evitar un segundo fetch de un blob y otra copia de hasta 16 MiB.
   // Revisar junto a tests/visor/materiales.py al actualizar Three.
   const texture=await Promise.race([
     reader.loader._createTexture(buffer),
     new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tiempo agotado al abrir KTX2')),20000)})
   ])
   texture.wrapS=texture.wrapT=RepeatWrapping
   texture.colorSpace=NoColorSpace
   texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
   return {value:{texture},dispose:()=>texture.dispose()}
 }finally{
   clearTimeout(timer)
   if(!--reader.consumers)reader.stop=setTimeout(()=>{
     reader.loader.dispose()
     readers.delete(renderer)
   },2500)
 }
}
export function loadAtlas(id,renderer,{signal}={}){
 // KTX2Loader r160 consulta estas extensiones cuando termina la descarga.
 // Hacerlo al encargar el atlas, antes de encolar los programas del campo.
 // Three guarda las respuestas por contexto. Una consulta tardía obliga
 // a Metal a terminar de enlazar toda la cola antes de devolver el control.
 for(const name of ['WEBGL_compressed_texture_astc','WEBGL_compressed_texture_etc1',
   'WEBGL_compressed_texture_etc','WEBGL_compressed_texture_s3tc','EXT_texture_compression_bptc',
   'WEBGL_compressed_texture_pvrtc','WEBKIT_WEBGL_compressed_texture_pvrtc']){
   renderer.extensions.has(name)
 }
 renderer.capabilities.getMaxAnisotropy()
 return acquire(id,'ktx2',buffer=>atlas(buffer,renderer),signal)
}
