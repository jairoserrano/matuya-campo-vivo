// "¿Por qué hizo esto?": lo que la persona sabía, quería y descartó. Se abre al tocarla en el mapa.
export function reasons(inspect){
 const box=document.createElement('section')
 box.id='whyPanel';box.hidden=true;box.setAttribute('role','dialog');box.setAttribute('aria-label','¿Por qué hizo esto?')
 box.style.cssText='position:fixed;z-index:25;right:14px;bottom:14px;width:min(340px,calc(100vw - 28px));max-height:min(60vh,520px);overflow:auto;padding:12px 14px;border-radius:12px;background:rgba(18,38,33,.96);color:#f4efe2;font:13.5px/1.45 system-ui,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.4)'
 document.body.append(box)
 let asked=0,current=null
 const close=()=>{box.hidden=true;current=null}
 const line=(tag,text,style='')=>{const e=document.createElement(tag);e.textContent=text;e.style.cssText=style;return e}
 function list(title,rows,empty){
   box.append(line('h4',title,'margin:10px 0 3px;font-size:12.5px;color:#dbbd7e'))
   if(!rows.length){box.append(line('div',empty,'opacity:.75'));return}
   const ul=document.createElement('ul');ul.style.cssText='margin:0;padding-left:17px'
   for(const r of rows)ul.append(line('li',r))
   box.append(ul)
 }
 async function open(uid,portrait=()=>inspect(uid)){
   const turn=++asked;current=uid
   let d
   try{
     const r=await fetch('porque?uid='+encodeURIComponent(uid),{headers:{'X-Campo':'1'}})
     if(!r.ok)throw 0
     d=await r.json()
   }catch{if(turn===asked){close();portrait()}return}
   if(turn!==asked)return
   box.replaceChildren()
   const top=line('div','','display:flex;justify-content:space-between;gap:8px;align-items:start')
   const x=line('button','×','background:none;border:0;color:inherit;font-size:20px;line-height:1;cursor:pointer;padding:0 4px');x.setAttribute('aria-label','Cerrar');x.onclick=close
   top.append(line('strong',uid+' · ¿Por qué hizo esto?'),x);box.append(top)
   box.append(line('div',(d.now||'Sin acción')+(d.reason&&d.reason!==d.now?' · '+d.reason:''),'margin-top:4px'))
   list('Quería',d.wanted,'Seguir su rutina de cada día')
   list('Sabía',d.knew,'Nada especial')
   list('Descartó',d.discarded,'No tuvo que escoger')
   const more=line('button','Ver su retrato','margin-top:10px;padding:5px 9px;border-radius:7px;border:1px solid #dbbd7e;background:none;color:inherit;cursor:pointer')
   more.onclick=()=>{close();portrait()};box.append(more)
   box.hidden=false
 }
 addEventListener('keydown',e=>{if(e.key==='Escape')close()})
 return {open,close,get uid(){return current}}
}
