"""Detectar cierres de cubierta coplanares y medir el parpadeo al mover la cámara."""

import argparse
from pathlib import Path
from statistics import median

from arquitectura import revision
from medir import PROBE, chromium, prepare, snapshots, sync_playwright


CHECK = PROBE + """
window.gables=()=>{
 const fronts=[...grid.fronts.values()]
 const triangles=[]
 for(const m of grid.closeups)if(m.geometry.name==='Hastial'){
   const a=m.instanceMatrix.array
   for(let i=0;i<a.length;i+=16)triangles.push([a[i+12],a[i+13],Math.hypot(a[i],a[i+1])])
 }
 let count=0
 for(const f of fronts){
   const {style,x,y,s}=f
   if(style===3)continue // Azotea plana.
   const cy=style===1?y-.103*s:y
   const g=triangles.find(([u,v])=>Math.abs(x-u)<1e-4&&Math.abs(cy-v)<1e-4)
   const width=style===4?1.23*s:2*(x-f.leftWall)
   if(g&&g[2]>width+.015)count++
 }
 // Capturar desde el mismo contexto WebGL inmediatamente después de
 // cada dibujo. El bucle síncrono mantiene constantes el sol y los actores.
 const copy=document.createElement('canvas')
 const ctx=copy.getContext('2d',{willReadFrequently:true})
 const w=copy.width=canvas.width,h=copy.height=canvas.height
 const tests=[
   [24,1.53,1.2,-2.50,.114,52],[6,1.43,1.3,-2.6,.21,60],
   [10,1.47,1.33,-2.6,.751,58],[4,1.53,1.22,-2.5,.36,56],
   [9,1.34,1.2,-2.625,.205,57],[11,.206,1.5,3.05,.589,58]
 ]
 const samples=[]
 for(const [id,dx,dy,yaw,pitch,fov] of tests){
   const {x,y,style}=grid.fronts.get(id)
   const frame=t=>{
     view.restore({...view.snapshot(),mode:'walk',target:[x+dx+t,y+dy,0],yaw,pitch,fov})
     detail(view,controls.object,true)
     renderer.render(scene,controls.object)
     ctx.drawImage(canvas,0,0)
     return ctx.getImageData(w*.33,h*.03,w*.34,h*.65).data
   }
   const before=frame(0),changes=[]
   // Desplazamientos entre 0,128 mm y 0,3712 mm en la escala de calle.
   for(const t of [-.000116,-.000068,-.00004,.00004,.000067,.000114]){
     const after=frame(t)
     let changed=0
     for(let i=0;i<before.length;i+=4)
       if(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+
         Math.abs(before[i+2]-after[i+2])>150)changed++
     changes.push(changed)
   }
   samples.push({id,style,pixels:before.length/4,changes})
 }
 return {count,expected:fronts.filter(f=>f.style!==3).length,samples}
}
"""


def measure(browser, data, ref=None):
    page, errors = prepare(browser, data, CHECK, ref)
    page.wait_for_function("window.gables&&bench.samples.length>2")
    page.add_style_tag(content="main>section{width:1200px!important;height:786px!important}")
    page.wait_for_timeout(225)
    result = page.evaluate("gables()")
    page.close()
    assert not errors, errors
    print(ref or "Directorio actual", {row["id"]: max(row["changes"]) for row in result["samples"]})
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--corte", type=Path)
    parser.add_argument("--webkit", action="store_true")
    parser.add_argument("--comparar", type=revision)
    parser.add_argument("--revision", type=revision)
    args = parser.parse_args()
    data = {0: args.corte.read_bytes()} if args.corte else snapshots(381, 80, 80)
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else chromium(pw, None)
        if args.comparar:
            measure(browser, data, args.comparar)
        current = measure(browser, data, args.revision)
        assert current["count"] == current["expected"] > 0, "Hastial ausente o a ras del revoco"
        assert len({row["style"] for row in current["samples"]}) == 5
        for row in current["samples"]:
            # Tolerar el antialias y contornos que pasan de un píxel al vecino.
            assert median(row["changes"]) / row["pixels"] < .002, row
        print("Hastiales comprobados", current["count"])
        browser.close()
