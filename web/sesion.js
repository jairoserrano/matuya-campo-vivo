// Sesión: muestra quién está conectado, permite salir y lleva a la entrada si la sesión vence.
(()=>{
  const go=()=>{location.href='login.html?next='+encodeURIComponent(location.pathname+location.search)}
  const native=window.fetch.bind(window)
  window.fetch=async(...args)=>{
    const r=await native(...args)
    if(r.status===401&&!String(args[0]).includes('login'))go()
    return r
  }
  window.matuyaSesion=native('sesion',{headers:{Accept:'application/json'}}).then(r=>r.ok?r.json():null).catch(()=>null)
  window.matuyaSesion.then(s=>{
    if(!s)return
    document.documentElement.dataset.rol=s.rol
    const slot=document.getElementById('sesionSlot')
    if(!slot)return
    const summary=document.createElement('summary')
    summary.setAttribute('aria-label','Cuenta de '+s.usuario+' · '+s.rol)
    const avatar=document.createElement('span')
    avatar.className='mh-avatar'
    avatar.textContent=s.usuario[0].toUpperCase()
    const name=document.createElement('span')
    name.className='mh-username'
    name.textContent=s.usuario
    summary.append(avatar,name)
    const panel=document.createElement('div')
    panel.className='mh-panel'
    const user=document.createElement('div'),role=document.createElement('small')
    user.className='mh-profile'
    role.textContent=s.rol==='admin'?'Administrador':'Lector'
    user.append(s.usuario,role)
    panel.append(user)
    function link(text,href){
      const a=document.createElement('a')
      a.textContent=text;a.href=href
      if(location.pathname.endsWith('/'+href))a.setAttribute('aria-current','page')
      panel.append(a)
    }
    link('Mi cuenta','cuenta.html')
    link('Parámetros','parametros.html')
    if(s.rol==='admin')link('Administrar','admin.html')
    const out=document.createElement('button')
    out.type='button';out.textContent='Salir'
    out.onclick=()=>native('logout',{method:'POST',headers:{'X-Campo':'1'}}).finally(()=>location.href='login.html')
    panel.append(out)
    slot.replaceChildren(summary,panel)
  })
})()
