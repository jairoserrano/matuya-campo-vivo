"""Emplazamiento de fábricas. Una huella para el visor, Paths y el despacho.

Se resuelve al crear la instalación o importar una partida anterior. Nunca en
cada minuto. Las puertas y los destinos usan la cuadrícula de 0,5 de Paths.
"""

from .dynamics import SITES

RX, RY = 0.62, 0.50
# Límites de las vías de territory.js. Se reserva también el giro del vehículo.
ROWS = (-23.5, -20.5, -13, -9, -6.5, -3.5, 0, 3.5, 6.5, 14.5, 17.5, 20.5)


def road(town, x, y, a=RX, b=RY):
    u, v = abs(x), abs(y)
    pitch, core = town["pitch"], town["core"]
    edge = pitch * core
    if max(u+a, v+b) >= edge:
        for t, half in ((u, a), (v, b)):
            n = round(t / pitch)
            width = .6 if not n else .46 if n % core == 0 else .22
            if abs(t - n*pitch) < width + half + .08:
                return True
    if max(u-a, v-b) > edge:
        return False
    if u < .83+a or abs(u-22) < .69+a:
        return True
    if -13.7-b < y < 7.7+b and abs(u-9.5) < .69+a:
        return True
    return any(abs(y-r) < (.83 if r == 0 else .69)+b and
               u < (edge if abs(r) < 7 else 22)+a+.7 for r in ROWS)


def bounds(w, p):
    # Conservar libres edificios cívicos, plaza, cancha, mercado y paradas.
    yield 0, 2.5, 10.4, 10.4
    yield -13, -16, 3.35, 2.1
    yield -6, -16, 2.15, 1.65
    for sign in (-1, 1):
        yield 16*sign, 10.5, 3.5, 2.1
        yield 15.4*sign, 1.9, 2.3, 1.45
    for x, y in SITES:
        yield x, y, 1.15, 1.06
    for h in w["homes"]:
        x, y = h["x"], h["y"]
        yield x, y-.12, 1.20, 1.04
        yield x+.9, y+1.1, .64, .64
        if h.get("rural"):
            yield x+1.55, y+1.25, .26, .26
            yield x-1.58, y+.59, .21, .21
            yield x, y-1.84, 2.22, .08
        elif h["id"] % 3 == 0:
            dx = -1.1 if min(abs(abs(x+1.1)-k) for k in (9.5, 22)) < .5 else 1.1
            yield x+dx, y+.86, .23, .23
    for i, z in enumerate(w["plots"]):
        if i != p.get("plot"):
            yield z["x"], z["y"], 2.03, 2.03
    grave = (w.get("cementerio") or {}).get("site")
    if grave:
        yield grave["x"], grave["y"], 2.03, 2.03
    machine = (w.get("energia") or {}).get("plant")
    if machine and machine is not p and "workX" in machine:
        yield machine["x"], machine["y"], RX+.15, RY+.15
        yield machine["workX"], machine["workY"], .36, .36
    for other in w["fabricas"]["plants"].values():
        if other is not p and "workX" in other:
            yield other["x"], other["y"], RX+.15, RY+.15
            yield other["workX"], other["workY"], .36, .36


def locate(w, p):
    if "town" not in w or "x" not in p or "workX" in p:
        return
    town = w["town"]
    x0, y0 = p["x"], p["y"]
    obstacles = list(bounds(w, p))
    occupied = [(a["x"], a["y"]) for a in w["farmers"]
                if not a.get("absent") and not a.get("indoors")]
    occupied.extend((m["x"], m["y"]) for m in w.get("traffic", {}).get("parked", []))

    def clear(x, y, a, b):
        return all(abs(x-u) >= a+r+.06 or abs(y-v) >= b+s+.06 for u, v, r, s in obstacles)

    def install(x, y, sign):
        front = x + sign
        if (road(town, x, y) or not clear(x, y, RX, RY)
                or not clear(front, y, .22, .22)
                or not clear(front, y+.5, .15, .15) and not clear(front, y-.5, .15, .15)):
            return False
        if any(abs(x-u) < RX+.22 and abs(y-v) < RY+.22 for u, v in occupied):
            return False
        p.update(x=x, y=y, workX=front, workY=y, halfWidth=RX, halfDepth=RY)
        return True

    if p.get("plot") is not None:
        z = w["plots"][p["plot"]]
        # Esquina interior, con puerta hacia el centro y sin tapar el portón.
        for dy in (-1, 1):
            for dx in (-1, 1):
                x = round(2*z["x"])/2 + dx
                y = round(2*z["y"])/2 + dy
                if install(x, y, -dx):
                    return
    # Patio libre más cercano. Preferir los huecos próximos al ancla original.
    limit = (town["rings"] * town["pitch"] - .7) * 2
    for radius in (4, 12, 30, 68):
        candidates = ((i/2, j/2) for i in range(round(2*x0)-radius, round(2*x0)+radius+1)
                      for j in range(round(2*y0)-radius, round(2*y0)+radius+1)
                      if max(abs(i), abs(j)) <= limit)
        for x, y in sorted(candidates, key=lambda pt: (pt[0]-x0)**2 + (pt[1]-y0)**2):
            if install(x, y, 1) or install(x, y, -1):
                return
    # Sin solar válido se conserva el inventario y se vuelve a buscar al día
    # siguiente, sin construir encima de otra cosa ni detener el reloj.
    p.pop("x", None)
    p.pop("y", None)
    p["deferredUntil"] = w["day"] + 1


def walls(w):
    if not w.get("lab", {}).get("flags", {}).get("sinMagia"):
        return ()
    return tuple((p["x"], p["y"], p["halfWidth"], p["halfDepth"])
                 for p in w.get("fabricas", {}).get("plants", {}).values() if "workX" in p)
