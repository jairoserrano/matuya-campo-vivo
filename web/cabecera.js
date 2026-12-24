// Cabecera compartida. Los enlaces cambian de sitio sin clonarse. Así conservan
// el corte, la ficha y la hora que va escogiendo cada página.
(()=>{
 const pages={
   campo:['Campo vivo','campo.html','M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15'],
   paseo:['Paseo 3D','paseo.html','M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10'],
   repeticion:['Repetición','campo.html?replay=last','M3 10a9 9 0 1 1 1 7 M3 4v6h6 M12 7v5l3 2'],
   generaciones:['Generaciones','generaciones.html','M15.5 6.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M5 21v-1a7 7 0 0 1 14 0v1 M3 6a3 3 0 0 0 1 6 M21 6a3 3 0 0 1-1 6'],
   registro:['Registro y cuentas','registro.html','M6 3h12v18H6z M9 3v18 M12 8h3 M12 12h3 M12 16h3'],
   red:['Red de vida','vida-red.html','M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M22 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M6 15l5-7 M13 8l5 7 M8 18h8'],
   analisis:['Observatorio','analisis.html','M3 3v18h18 M7 16v-5 M13 16V5 M19 16V9'],
   estudio:['Estudio social','estudio.html','M12 6C9 3 6 3 2 4v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-4-1-7-1-10 2v15'],
   metas:['Metas entre cierres','observacion.html','M4 20V4c5-4 10 4 16 0v10c-6 4-11-4-16 0'],
   novedades:['Novedades','novedades.html','M5 20h14a2 2 0 0 0 2-2V8h-4 M5 20a2 2 0 0 1-2-2V4h14v14c0 1 .5 2 2 2 M7 8h6 M7 12h6 M7 16h3'],
   fuentes:['Fuentes y supuestos','fuentes.html','M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6 M9 16h4'],
   parametros:['Parámetros','parametros.html','M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10 M7 4h4v4H7z M13 10h4v4h-4z M7 16h4v4H7z'],
   cuenta:['Mi cuenta'],admin:['Administración'],archivo:['Archivo']
 }
 const groups=[
   ['Recorridos',['campo','paseo','repeticion']],
   ['Población',['generaciones','registro','red']],
   ['Investigación',['analisis','estudio','metas','parametros']],
   ['Proyecto',['novedades','fuentes']]
 ]
 const logo='<svg aria-hidden="true" viewBox="0 0 40 40" width="38" height="38">'+
   '<rect width="40" height="40" rx="12" fill="#dcefa9"/><circle fill="#e2992f" cx="24" cy="13" r="6"/>'+
   '<path d="M3 23Q12 10 25 24M14 29Q25 17 37 20M20 34Q27 26 36 26M6 29L12 24" fill="none" stroke="#145641" stroke-width="3.4" stroke-linecap="round"/></svg>'
 const glyph=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></svg>'
 const session=document.createElement('details')
 session.id='sesionSlot'
 let dispose
 function mount(){
   dispose?.()
   const bar=document.querySelector('header[data-page]')
   if(!bar)return
   const page=bar.dataset.page
   const live=page==='campo'
   const cut=live&&new URLSearchParams(location.search).get('tick')
   const caption=pages[cut?'archivo':page][0]
   const status=bar.querySelector('[data-state]')
   const tools=bar.querySelector('[data-tools]')
   const links=new Map([...bar.querySelectorAll('[data-go]')].map(a=>[a.dataset.go,a]))
   const brand=document.createElement('a')
   brand.className='mh-brand'
   brand.href='campo.html'
   brand.setAttribute('aria-label','Matuya · Volver al campo en vivo')
   brand.innerHTML=logo+'<span><strong>Matuya</strong><small>'+caption+'</small></span>'
   const nav=document.createElement('div')
   nav.className='mh-nav'
   nav.setAttribute('role','navigation')
   nav.setAttribute('aria-label','Secciones de Matuya')
   nav.innerHTML='<div class="mh-rail"></div><details class="mh-more"><summary aria-label="Navegar por Matuya">'+
     glyph('M3 6h18 M3 12h18 M3 18h18')+'<span>Explorar</span></summary><div class="mh-panel"></div></details>'
   const rail=nav.firstElementChild,more=nav.lastElementChild,panel=more.lastElementChild
   const sections=[]
   for(const [name,keys] of groups){
     const group=document.createElement('div')
     group.className='mh-group'
     group.innerHTML='<span>'+name+'</span>'
     for(const k of keys){
       const [text,href,path]=pages[k]
       const a=links.get(k)||document.createElement('a')
       if(!a.hasAttribute('href'))a.setAttribute('href',href)
       a.dataset.go=k
       const label=cut&&k==='campo'?'Volver al vivo':cut&&k==='generaciones'?'Archivo':a.textContent||text
       a.replaceChildren()
       a.insertAdjacentHTML('beforeend',glyph(path))
       a.append(label)
       if(!cut&&k===page)a.setAttribute('aria-current','page')
       group.append(a)
       links.set(k,a)
     }
     sections.push([group,keys])
     panel.append(group)
   }
   bar.replaceChildren(brand)
   if(status)bar.append(status)
   bar.append(nav)
   if(tools)bar.append(tools)
   session.open=false
   bar.append(session)

   // El panel conserva los destinos que no caben en la fila. Las acciones
   // locales y los botones de reproducción siempre tienen su espacio propio.
   const order=['generaciones','analisis','repeticion','paseo','red','estudio','novedades']
   if(!live||cut)order.unshift('campo')
   const widths=new Map()
   for(const k of order)rail.append(links.get(k))
   for(const k of order)widths.set(k,Math.ceil(links.get(k).getBoundingClientRect().width)+3)
   let visible=''
   function arrange(){
     if(more.open)return
     let remaining=nav.clientWidth-(matchMedia('(max-width:810px)').matches?43:90)
     const show=[]
     for(const k of order){
       if(links.get(k).hidden)continue
       if(widths.get(k)>remaining)break
       remaining-=widths.get(k)
       show.push(k)
     }
     const signature=show.join('/')||'-'
     if(signature===visible)return
     visible=signature
     const active=document.activeElement
     if(rail.contains(active)&&!show.includes(active.dataset.go))more.firstElementChild.focus({preventScroll:true})
     for(const [group,keys] of sections){
       for(const k of keys)if(!show.includes(k))group.append(links.get(k))
     }
     for(const k of show)if(links.get(k).parentNode!==rail)rail.append(links.get(k))
     more.querySelector('summary span').textContent=show.length?'Más':'Explorar'
   }
   const observer=new ResizeObserver(arrange)
   observer.observe(nav)
   arrange()
   const actions=bar.querySelector('[data-actions]')
   const compact=matchMedia('(max-width:690px)')
   function collapse(){
     if(!actions)return
     const list=tools.querySelector('.mh-shortcuts')
     actions.open=false
     if(compact.matches)actions.append(list)
     else actions.before(list)
     actions.hidden=!compact.matches
   }
   collapse()
   compact.addEventListener('change',collapse)
   // El desplegable no queda recortado por el mapa, la hoja ni el ancho
   // del teléfono. Si una página se desplaza, se cierra al perder el foco.
   const event=new AbortController()
   const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:event.signal})
   const menus=bar.querySelectorAll('details')
   function closeOutside(e){
     for(const d of menus)if(d.open&&!d.contains(e.target))d.open=false
   }
   for(const d of menus)listen(d,'toggle',()=>{
     if(!d.open){if(d===more)arrange();return}
     for(const other of menus)if(d!==other)other.open=false
     const bounds=d.getBoundingClientRect()
     const menu=d.lastElementChild
     const width=document.documentElement.clientWidth
     const left=Math.max(8,Math.min(width-menu.offsetWidth-8,bounds.right-menu.offsetWidth))
     menu.style.setProperty('--mh-left',left-bounds.left+'px')
     menu.style.setProperty('--mh-top',bounds.bottom+16+'px')
   })
   listen(bar,'click',e=>{
     if(e.target.closest('.mh-panel a, .mh-panel button,.mh-shortcuts button')){
       const d=e.target.closest('details')
       if(d)d.open=false
     }
   })
   listen(bar,'keydown',e=>{
     const d=e.target.closest('details')
     if(!d?.open)return
     if(e.key==='Escape'){
       e.preventDefault();e.stopPropagation()
       d.open=false
       d.firstElementChild.focus()
     }
     if(e.key==='ArrowDown'||e.key==='ArrowUp'){
       e.preventDefault();e.stopPropagation()
       const choices=[...d.querySelectorAll('summary,a,button:not(:disabled)')].filter(x=>x.getClientRects().length)
       const i=choices.indexOf(document.activeElement)
       choices[(i+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length].focus()
     }
   })
   listen(document,'pointerdown',closeOutside)
   listen(document,'focusin',closeOutside)
   listen(window,'resize',()=>{for(const d of menus)d.open=false})
   dispose=()=>{
     event.abort()
     observer.disconnect()
     compact.removeEventListener('change',collapse)
   }
 }
 // Repetición sustituye el cuerpo del visor conservando la sesión ya resuelta.
 window.matuyaHeader=mount
 mount()
})()
