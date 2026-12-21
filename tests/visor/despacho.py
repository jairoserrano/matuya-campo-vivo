"""Repetir las respuestas numeradas de /live en el paseo del mercado, sin servidor.

Cada archivo se llama <tick>.gz. Usar cortes de una misma jornada con el reloj
en marcha y velocidad constante. No se publican las fichas de la partida.
"""

import argparse
from collections import defaultdict
import gzip
import json
from pathlib import Path
from statistics import median

from fluidez import local_clock, percentile
from medir import chromium, prepare, PROBE, sync_playwright

MONITOR = PROBE + r"""
{
const list=[], changes=[], cache=new Map(), sales=new Map()
const original=renderer.render.bind(renderer)
let start,active
function sale(key){
  if(!sales.has(key))sales.set(key,{frames:0,first:null,settled:0,moving:0,
    held:0,offered:0,empty:0,doubled:0,early:0,blocked:0})
  return sales.get(key)
}
renderer.render=(...args)=>{
  if(!active)return original(...args)
  const a=performance.now()
  original(...args)
  const now=performance.now()
  list.push([now-start,now-a,renderer.info.render.calls,renderer.info.render.triangles])
  // En el encuadre fijo el reparto en dos rig no puede duplicar el paquete.
  // Se inspeccionan los nodos visibles que fueron enviados al lote de la escena.
  const deals=new Map()
  for(const m of agents.values()){
    const s=m.service
    if(!s?.exchange||(!s.serving&&s.order!=='served'))continue
    const x=s.exchange
    const id=x.key+'/'+x.uid+'/'+(x.receipt?.tick??'')
    if(!deals.has(id))deals.set(id,{held:0,offered:0})
    const pair=deals.get(id)
    if(!s.serving)pair.buyer=m
    if(!m.rig||!m.close)continue
    for(const node of m.rig.root.children){
      if(!node.visible||!['bolsa','lata','entrega'].includes(node.name))continue
      const pack=node.getObjectByName(x.key==='horno'?'Pan comprado':'Paquete del mercado')
      if(pack?.visible)pair[s.serving?'offered':'held']++
    }
  }
  for(const [id,pair] of deals){
    const m=pair.buyer
    if(!m)continue
    const r=sale(id)
    r.frames++
    r.moving+=+!!m.moving
    r.settled+=+!!m.service.settled
    r.blocked+=+!!m.confined
    r.offered+=pair.offered
    r.held+=pair.held
    if(pair.held)r.first??=r.frames
    if(pair.held&&(!m.service.settled||m.moving))r.early++
    if(pair.held+pair.offered>1)r.doubled++
    if(!pair.held&&!pair.offered)r.empty++
  }
}
window.watch=async ticks=>{
  view.restore({mode:'walk',target:[-9.32,6.98,0],position:[0,0,0],zoom:1,yaw:.823,pitch:-.096,fov:78})
  function load(t){
    if(t&&!cache.has(t))cache.set(t,fetch('/paso/'+t).then(r=>
      new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text()))
  }
  ticks.slice(1,5).forEach(load)
  await new Promise(r=>setTimeout(r,1700))
  samples.length=0
  start=performance.now();active=true
  const rate=1000/state.speed
  for(let i=1;i<ticks.length;i++){
    const t=ticks[i],raw=await cache.get(t)
    cache.delete(t)
    const due=start+rate*(t-ticks[0])
    await new Promise(r=>setTimeout(r,Math.max(0,due-performance.now())))
    const a=performance.now()
    state=JSON.parse(raw)
    const b=performance.now()
    if(state.tick!==t||state.error||state.paused||1000/state.speed!==rate)throw Error('Muestra incompatible '+t)
    show()
    changes.push([b-a,performance.now()-b,performance.now()-a,a-due])
    load(ticks[i+4])
  }
  await new Promise(r=>setTimeout(r,700))
  active=false
  return {list,changes,sales:Object.fromEntries(sales),elapsed:performance.now()-start,
    buffer:[canvas.width,canvas.height],roots:roots.length,profile:graphics.value,workers:agents.size,
    population:state.farmers.length+state.homes.reduce((n,h)=>n+(h.relatives?.length||0),0)}
}
}
"""


def run(browser, samples, profile, revision=None):
    p, errors = prepare(browser, samples, MONITOR, revision, transform=local_clock, motion="no-preference")
    try:
        p.wait_for_function("window.bench?.samples.length>4")
        p.select_option("#quality", str(profile), force=True)
        p.add_style_tag(content="main>section{width:1200px!important;height:786px!important}")
        p.wait_for_timeout(1200)
        result = p.evaluate("ticks=>watch(ticks)", list(samples))
        assert not errors, errors
    finally:
        p.close()
    rows, updates = result.pop("list"), result.pop("changes")
    dt = [b[0] - a[0] for a, b in zip(rows, rows[1:])]
    assert len(rows) > 1 and len(updates) == len(samples) - 1
    result.update(frames=len(rows), samples=len(samples), fps=round(len(rows) * 1000 / result["elapsed"], 2),
                  over33=sum(t > 1000 / 30 for t in dt), calls=median(r[2] for r in rows),
                  triangles=median(r[3] for r in rows), browser=browser.version)
    for key, vals in (("frame", dt), ("render", [x[1] for x in rows]),
                      ("parse", [x[0] for x in updates]), ("show", [x[1] for x in updates]),
                      ("update", [x[2] for x in updates]), ("late", [x[3] for x in updates])):
        result[key + "_ms"] = {**{f"p{i}": percentile(vals, i / 100) for i in (50, 95, 99)},
                               "max": round(max(vals), 2)}
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("muestras", type=Path)
    parser.add_argument("--inicio", type=int, default=0)
    parser.add_argument("--fin", type=int, default=2**53)
    parser.add_argument("--salida", type=Path)
    parser.add_argument("--webkit", action="store_true")
    parser.add_argument("--calidad", type=int, choices=range(4), default=2)
    parser.add_argument("--exigir", action="store_true", help="Validar que cada recibo observado se entregue en cámara")
    args = parser.parse_args()
    samples = {int(f.stem): f.read_bytes() for f in args.muestras.glob("*.gz")
               if f.stem.isdecimal() and args.inicio <= int(f.stem) <= args.fin}
    if len(samples) < 2:
        parser.error("Se necesitan al menos dos respuestas.")
    receipts = defaultdict(set)
    for tick, packet in samples.items():
        w = json.loads(gzip.decompress(packet))
        if tick != w["tick"] or w.get("paused") or w["speed"] <= 0:
            parser.error(f"El paso {tick} tiene un reloj o nombre incompatible")
        for site in w.get("night", {}).get("places", []):
            if site["key"] not in ("horno", "mercado"):
                continue
            service = site.get("service", {})
            for uid, status in service.get("orders", {}).items():
                if status == "served":
                    stamp = service.get("receipts", {}).get(uid, {}).get("tick", "")
                    receipts[f"{site['key']}/{uid}/{stamp}"].add(tick)
    with sync_playwright() as pw:
        b = pw.webkit.launch() if args.webkit else chromium(pw, None)
        data = run(b, dict(sorted(samples.items())), args.calidad)
        b.close()
    if args.salida:
        args.salida.write_text(json.dumps(data, indent=2) + "\n")
    sales = data.pop("sales")
    missing = sorted(set(receipts) - set(sales))
    issues = {k: s for k, s in sales.items() if not s["held"] or s["early"] or s["doubled"]}
    print(data)
    print(f"Recibos {len(receipts)}, entrega visible {sum(s['held'] > 0 for s in sales.values())}, "
          f"sin observar {missing}, incidencias {issues}")
    if args.exigir:
        assert receipts and not missing and not issues


if __name__ == "__main__":
    main()
