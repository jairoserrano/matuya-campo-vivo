"""Observar barrido, recogida y procedencia usando respuestas consecutivas de /live.

Requiere <tick>.gz privados de una jornada activa. No mueve operarios ni escribe
en la partida. El control de cámara y la sonda se inyectan solo en esta prueba.
"""

import argparse
import json
from pathlib import Path

from fluidez import local_clock, percentile
from medir import PROBE, chromium, prepare, sync_playwright

MONITOR = PROBE + r"""
window.followCleanup=async ({ticks,zone})=>{
  const {x,y}=state.municipal.zones[zone]
  const bins=scene.getObjectByName('Aseo · contenedores')
  const lids=scene.getObjectByName('Aseo · tapas')
  const papers=scene.getObjectByName('Aseo · residuos sueltos')
  const point=(i)=>Array.from(bins.instanceMatrix.array.slice(16*i+12,16*i+15))
  const coords=Array.from({length:bins.count},(_,i)=>point(i))
  if(coords.length!==Object.keys(state.municipal.zones).length)throw Error('Faltan contenedores')
  const sites=Object.keys(state.municipal.zones)
  const key=sites.indexOf(zone),[bx,by]=coords[key]
  const ax=bx-.26,ay=by-1.41
  view.restore({mode:'walk',target:[ax,ay,0],position:[0,0,0],zoom:1,
    yaw:Math.atan2(bx-ax,by-ay),pitch:-.103,fov:76})
  const jobs=[['Barrido','escoba'],['Recolección','reciclaje']]
  const cache=new Map(),trace=[],frames=[],problems=new Set()
  const check=(ok,note)=>{if(!ok)problems.add(note)}
  const load=t=>{
    if(t&&!cache.has(t))cache.set(t,fetch('/paso/'+t).then(r=>
      new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text()))
  }
  const original=renderer.render.bind(renderer)
  const last=new Map()
  let peaks={},packet
  function audit(){
    const s=state.municipal
    const inventory=Object.values(s.zones)
    check(s.generated===s.removed+inventory.reduce((n,z)=>n+z.loose+z.bags,0),'Inventario')
    check(papers.count<=inventory.reduce((n,z)=>n+Math.min(32,z.loose),0),'Sueltos')
    check(coords.every((p,i)=>p.every((v,k)=>point(i)[k]===v)),'Contenedor desplazado')
    const crew=[]
    for(const [role,tool] of jobs){
      const uid=s.working[role]
      if(!uid||s.routes[uid]!==zone)continue
      const a=[...agents.values()].find(m=>m.person?.uid===uid)
      check(a?.cleanup?.zone===zone,'Sin acceso '+role)
      crew.push({role,tool,a})
    }
    packet={tick:state.tick,crew,open:0,total:0}
    trace.push(packet)
  }
  renderer.render=(...args)=>{
    original(...args)
    if(!packet)return
    const now=performance.now()
    frames.push(now)
    packet.total++
    const up=lids.instanceMatrix.array[key*16+10]<.65
    if(up)packet.open++
    for(const c of packet.crew){
      const m=c.a
      if(!m)continue
      const {x,y}=m.root.position
      const ready=!!m.cleanup?.settled
      const visible=m.close&&m.rig?.root.children.some(o=>o.visible&&o.name===c.tool)
      c.steps=(c.steps||0)+Number(!!m.moving)
      c.ready=(c.ready||0)+Number(ready)
      c.tools=(c.tools||0)+Number(!!visible)
      c.confined=(c.confined||0)+Number(!!m.confined)
      c.near=+Math.hypot(x-bx,y-by).toFixed(3)
      if(visible)check(ready&&!m.moving,'Herramienta en camino '+c.role)
      const prev=last.get(m)
      if(prev&&now-prev.now<100){
        const d=Math.hypot(x-prev.x,y-prev.y)*3.2
        peaks[c.role]=Math.max(peaks[c.role]||0,+d.toFixed(4))
        if(d>.48)check(false,'Salto '+c.role+' '+packet.tick)
      }
      last.set(m,{now,x,y})
    }
  }
  ticks.slice(1,5).forEach(load)
  await new Promise(r=>setTimeout(r,1450))
  const rate=1000/state.speed,start=performance.now()
  audit()
  for(let i=1;i<ticks.length;i++){
    const t=ticks[i],raw=await cache.get(t)
    cache.delete(t)
    await new Promise(r=>setTimeout(r,Math.max(0,start+i*rate-performance.now())))
    state=JSON.parse(raw)
    if(state.tick!==t||state.error||state.paused||1000/state.speed!==rate)throw Error('Paso incompatible '+t)
    show()
    audit()
    load(ticks[i+4])
  }
  await new Promise(r=>setTimeout(r,rate))
  renderer.render=original
  for(const p of trace)for(const c of p.crew)delete c.a
  return {frames,peaks,trace,problems:[...problems],coords,inventory:document.querySelector('#waste').innerText,
     origin:document.querySelector('#wasteOrigin').innerText}
}
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("muestras", type=Path)
    parser.add_argument("zona")
    parser.add_argument("--inicio", type=int, default=0)
    parser.add_argument("--fin", type=int, default=2**53)
    parser.add_argument("--salida", type=Path)
    parser.add_argument("--webkit", action="store_true")
    parser.add_argument("--exigir", action="store_true")
    args = parser.parse_args()
    samples = {int(f.stem): f.read_bytes() for f in args.muestras.glob("*.gz")
               if f.stem.isdecimal() and args.inicio <= int(f.stem) <= args.fin}
    ticks = sorted(samples)
    if len(ticks) < 2 or ticks[-1] - ticks[0] + 1 != len(ticks):
        parser.error("Se necesitan pasos consecutivos.")
    with sync_playwright() as pw:
        b = pw.webkit.launch() if args.webkit else chromium(pw, None)
        p, errors = prepare(b, dict(sorted(samples.items())), MONITOR, transform=local_clock, motion="no-preference")
        p.wait_for_function("window.bench?.samples.length>4")
        p.select_option("#quality", "2", force=True)
        p.click("#lifeTab")
        p.locator("#serviceBlock details").evaluate("d=>d.open=true")
        result = p.evaluate("o=>followCleanup(o)", {"ticks": ticks, "zone": args.zona})
        if args.salida:
            p.locator("main>section canvas").first.screenshot(path=args.salida.with_suffix(".jpg"))
        assert not errors, errors
        b.close()
    times = result.pop("frames")
    gaps = [b - a for a, b in zip(times, times[1:])]
    roles = {c["role"] for row in result["trace"] for c in row["crew"]}
    totals = {role: sum(c["tools"] for row in result["trace"] for c in row["crew"] if c["role"] == role)
              for role in sorted(roles)}
    result.update(n=len(times), frames_ms_p95=percentile(gaps, .95), tools=totals)
    if args.salida:
        args.salida.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    print({k: result[k] for k in ("n", "frames_ms_p95", "peaks", "tools", "problems")})
    if args.exigir:
        assert totals and min(totals.values()) and any(t["open"] for t in result["trace"])
        assert result["inventory"] and result["origin"] and not result["problems"]


if __name__ == "__main__":
    main()
