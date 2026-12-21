// Producción offline. Nunca se ejecuta al servir Campo Vivo.
const {execFileSync:exec,spawnSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const sharp=require('sharp')
const sources=require('./fuentes.json')

const dir=path.resolve(__dirname,'../../web/assets/terreno')
const cache=path.resolve(process.env.MATUYA_ORIGENES||path.join(os.homedir(),'.cache/matuya/escaneos'))
const tool=process.env.TOKTX||'toktx'
const jobs=Math.max(1,Math.min(Math.floor(os.availableParallelism()/2),Math.floor(os.totalmem()/2**30/2)))
const hash=data=>createHash('sha256').update(data).digest('hex')
const binary=(program,args)=>exec(program,args,{maxBuffer:32*1024*1024})
const version=spawnSync(tool,['--version'],{encoding:'utf8'})
if(version.status!==0||!/\bv?4\.4\.2\b/.test(version.stdout+version.stderr))throw Error('Se necesita toktx 4.4.2')
sharp.concurrency(jobs)
sharp.cache(false)

function original(file){
 const out=path.join(cache,file.name)
 const ok=source=>fs.statSync(source).size===file.bytes&&hash(fs.readFileSync(source))===file.sha256
 if(!fs.existsSync(out)){
   if(process.argv.includes('--offline'))throw Error('Falta en la caché '+file.name)
   const tmp=out+'.'+process.pid
   try{
     exec('curl',['--proto','=https','--proto-redir','=https','--fail','--location','--silent','--show-error',
       '--retry','2','--max-time','120',file.download,'-o',tmp])
     if(!ok(tmp))throw Error('El origen cambió. Revisa el archivo y su licencia antes de cambiar fuentes.json')
     fs.renameSync(tmp,out)
   }finally{fs.rmSync(tmp,{force:true})}
 }
 if(!ok(out))throw Error('Fuente modificada en la caché: '+out)
 return out
}

function maps(item){
 const src=item.files.map(original)
 if(item.source==='ambientCG'){
   return ['Color','NormalGL','Roughness'].map(name=>binary('unzip',['-p',src[0],item.asset+'_1K-JPG_'+name+'.jpg']))
 }
 return ['diff','nor_gl','rough'].map(k=>src.find(f=>f.endsWith('_'+k+'_1k.jpg')))
}
const sat=x=>Math.max(0,Math.min(255,Math.round(x)))
async function layer(info,side){
 const read=input=>sharp(input).resize(side,side,{kernel:'lanczos3'}).removeAlpha().toColourspace('srgb').raw().toBuffer()
 const [albedo,normal,roughness]=await Promise.all(maps(info).map(read))
 const packed=Buffer.alloc(side*side*4),color=Buffer.alloc(side*side*4)
 const sum=[0,0,0]
 for(let j=0;j<albedo.length;j++)sum[j%3]+=albedo[j]
 const mean=sum.map(s=>s/(side*side))
 for(let i=0,j=0;i<packed.length;i+=4,j+=3){
   // Una textura lineal. XY de la normal GL, luminancia relativa centrada
   // en 0.5 y rugosidad. Para los suelos guardamos también el color original.
   const r=albedo[j]/mean[0],g=albedo[j+1]/mean[1],b=albedo[j+2]/mean[2]
   packed[i]=normal[j];packed[i+1]=normal[j+1]
   packed[i+2]=sat(127.5*(.2126*r+.7152*g+.0722*b))
   packed[i+3]=roughness[j]
   color[i]=albedo[j];color[i+1]=albedo[j+1];color[i+2]=albedo[j+2];color[i+3]=255
 }
 return {packed,color}
}

async function build(temp,side){
 const id='terreno/suelo-'+side
 const pathName='assets/'+id+'.ktx2'
 const out=path.join(temp,'suelo-'+side+'.ktx2')
 const planes=[],colors=[]
 async function png(name,buffer){
   const f=path.join(temp,name+'.png')
   await sharp(buffer,{raw:{width:side,height:side,channels:4}}).png().toFile(f)
   return f
 }
 for(const [i,src] of sources.entries()){
   const {packed,color}=await layer(src,side)
   planes.push(await png(src.id,packed))
   if(i<5)colors.push(await png(src.id+'-color',color))
 }
 const layers=[...planes,...colors]
 exec(tool,['--encode','uastc','--uastc_quality','2','--zcmp','12','--threads',String(jobs),
   '--genmipmap','--assign_oetf','linear','--assign_primaries','none','--layers',String(layers.length),
   '--target_type','RGBA',out,...layers],{stdio:'inherit'})
 const bytes=fs.readFileSync(out)
 if(bytes.readUInt32LE(20)!==side||bytes.readUInt32LE(32)!==layers.length)throw Error('Atlas incompleto')
 console.log(id,bytes.length,hash(bytes))
 return {id,path:pathName,type:'ktx2',sha256:hash(bytes),bytes:bytes.length,
   source:'Poly Haven y ambientCG. Ver el origen de cada capa en tools/superficies/fuentes.json',
   author:[...new Set(sources.map(s=>s.author))],url:sources.map(s=>s.url),
   license:'CC0-1.0',redistribution:sources[0].redistribution,date:sources[0].date,
   dimensionsM:sources.map(s=>s.dimensionsM),triangles:0,materials:sources.map(s=>s.id),
   textures:[...sources.map(s=>s.id+'-xyld'),...sources.slice(0,5).map(s=>s.id+'-rgb')],
   lod:Array.from({length:bytes.readUInt32LE(40)},(_,k)=>Math.max(1,side>>k)),
   transforms:['Lanczos3','Normal GL xy, luminancia relativa y rugosidad','Color sRGB en capas 8 a 12',
      'KTX-Software 4.4.2, KTX2 UASTC 2, Zstd 12, mipmaps lineales']}
}

async function main(){
 fs.mkdirSync(dir,{recursive:true})
 fs.mkdirSync(cache,{recursive:true})
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'matuya-'))
 try{
   // Secuencial entre resoluciones. La librería y el codificador ya usan
   // varios núcleos y así solo se conserva un conjunto de mapas en RAM.
   const assets=[]
   for(const side of [256,512,1024])assets.push(await build(temp,side))
   const catalog={version:1,assets}
   fs.writeFileSync(path.join(temp,'catalogo.json'),JSON.stringify(catalog,null,2)+'\n')
   for(const name of [...assets.map(a=>path.basename(a.path)),'catalogo.json']){
     const from=path.join(temp,name),to=path.join(dir,name)
     if(fs.existsSync(to)&&hash(fs.readFileSync(from))===hash(fs.readFileSync(to)))continue
     if(process.argv.includes('--verificar'))throw Error('Reconstrucción distinta: '+name)
     fs.copyFileSync(from,to)
   }
 }finally{fs.rmSync(temp,{force:true,recursive:true})}
}
main().catch(err=>{console.error(err);process.exitCode=1})
