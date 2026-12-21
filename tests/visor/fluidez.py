"""Cadencia del visor con paquetes locales. Sin solicitudes a la partida ni al servidor remoto."""

import argparse
import gzip
import json
import math
from pathlib import Path
import statistics
import subprocess

from playwright.sync_api import sync_playwright

import medir

# Cada cuadro se cronometra al entrar en renderer.render. El navegador
# decodifica en cada entrega la misma cadena de /live y ejecuta show().
# Se excluyen el transporte, el arranque WebGL y el cambio de cámara.
TRACE = medir.PROBE + """
const entregas=[]
const original=renderer.render.bind(renderer)
renderer.render=(...args)=>{
  entregas.push([performance.now(),canvas.width,canvas.height])
  original(...args)
}
window.serie=async (ticks,periodo)=>{
  const raw=await Promise.all(ticks.map(async t=>{
    const r=await fetch('/paso/'+t)
    return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text()
  }))
  await new Promise(r=>setTimeout(r,450))
  samples.length=entregas.length=0
  const updates=[]
  const start=performance.now()
  for(let i=0;i<raw.length;i++){
    const due=start+(i+.5)*periodo
    await new Promise(r=>setTimeout(r,Math.max(0,due-performance.now())))
    const a=performance.now()
    state=JSON.parse(raw[i])
    if(state.tick!==ticks[i]||state.error)throw Error('Muestra incorrecta')
    show()
    updates.push(performance.now()-a)
  }
  await new Promise(r=>setTimeout(r,Math.max(0,start+periodo*raw.length-performance.now())))
  const end=performance.now()
  const row=bench.read()
  return {...row,entregas,updates,ms:end-start}
}
"""


def local_clock(name, source):
    if name != 'campo.js':
        return source
    # Sustituir solamente el sondeo inicial y los sucesivos. El mismo canal
    # de estado queda disponible tanto en el original como en el fork.
    if b'\npoll()\n' in source:
        return source.replace(b'\npoll()\n', b'\nstate=boot;show()\n')
    if b'\n   started=true\n   schedule()\n' in source:
        return source.replace(b'\n   started=true\n   schedule()\n', b'\n   started=true\n', 1)
    if b'\nschedule()\n' not in source:
        raise ValueError('Revisar el sondeo de esta versión')
    return source.replace(b'\nschedule()\n', b'\n')


def percentile(values, p):
    return round(sorted(values)[math.ceil(len(values) * p) - 1], 2)


def measure(browser, data, scene, revision=None):
    keys = list(data)
    first = json.loads(gzip.decompress(data[keys[0]]))
    period = (keys[1] - keys[0]) * 1000 / first['speed']
    assert all(b - a == keys[1] - keys[0] for a, b in zip(keys, keys[1:]))
    page, errors = medir.prepare(browser, data, TRACE, revision, transform=local_clock, motion='no-preference')
    try:
        page.wait_for_function("window.bench?.samples.length>3")
        page.add_style_tag(content="main>section{width:1125px!important;height:833px!important}")
        page.wait_for_timeout(350)
        page.evaluate("bench.overview()")
        if scene == 'walk':
            page.select_option('#destinations', 'plaza')
            page.select_option('#cameraMode', 'walk')
        elif scene != 'global':
            page.select_option('#destinations', scene)
        page.wait_for_timeout(1100)
        row = page.evaluate('([ticks,period])=>serie(ticks,period)', [keys[1:], period])
        assert not errors, errors
        draws = row.pop('entregas')
        samples = row.pop('samples')
        updates = row.pop('updates')
        assert len(draws) == len(samples) > 2
        dt = [b[0] - a[0] for a, b in zip(draws, draws[1:])]
        dims = sorted({(w, h) for t, w, h in draws})
        row.update(cuadros=len(draws), fps=round(1000 * len(draws) / row['ms'], 2),
                   p50_ms=percentile(dt, .5), p95_ms=percentile(dt, .95), p99_ms=percentile(dt, .99),
                   max_ms=round(max(dt), 2), mayores_33ms=sum(x > 1000 / 30 for x in dt),
                   llamadas=statistics.median(s[0] for s in samples), buffer=dims,
                   entregas=len(updates), actualizar_p95_ms=percentile(updates, .95))
        return row
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--muestras', type=Path, help='Directorio de respuestas .gz equidistantes de /live')
    parser.add_argument('--inicio', type=int, default=4)
    parser.add_argument('--paquetes', type=int, default=12)
    parser.add_argument('--base', help='Revisión Git anterior')
    parser.add_argument('--escenas', nargs='+', choices=['global', 'town', 'plaza', 'field', 'walk'],
                        default=['global', 'plaza', 'walk'])
    parser.add_argument('--webkit', action='store_true')
    args = parser.parse_args()
    if not 2 <= args.paquetes <= 60:
        parser.error('Elige de 2 a 60 entregas')
    if args.muestras:
        paths = sorted((int(p.stem), p) for p in args.muestras.glob('*.gz') if int(p.stem) >= args.inicio)
        data = {t: p.read_bytes() for t, p in paths[:1 + args.paquetes]}
    else:
        end = args.inicio + 4 * args.paquetes
        data = {t: raw for t, raw in medir.snapshots(678, end, 4, viewer=True).items() if t >= args.inicio}
    if len(data) != 1 + args.paquetes:
        parser.error('Faltan muestras para el intervalo')
    versions = [None]
    if args.base:
        versions.insert(0, subprocess.check_output(
            ['git', 'rev-parse', '--verify', '--end-of-options', args.base + '^{commit}'],
            text=True, cwd=medir.ROOT).strip())
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else medir.chromium(pw, None)
        try:
            for scene in args.escenas:
                for version in versions:
                    row = measure(browser, data, scene, version)
                    print(json.dumps(dict(motor=browser.version, inicio=min(data), fin=max(data),
                                          escena=scene, revision=version or 'local', **row)), flush=True)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
