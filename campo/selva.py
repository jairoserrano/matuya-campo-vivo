"""Selva cerrada. Alrededor del pueblo hay bosque tropical denso que nadie cruza
por ahora. La única salida es la carretera del oeste, por donde entran los camiones.

Con la opción encendida, quien viaja (trabajo fuera, aprendizaje regional) no
desaparece en su casa: camina hasta la boca de la carretera y desde ahí sale.
Los días fuera cuentan desde que llega a la salida. Al volver aparece en la
carretera y camina a su casa.
"""

from math import ceil

from .evidence import event, profile, stream

ACTION = "Saliendo por la carretera"
LATE = 1200  # después de esta hora nadie emprende el camino; sigue al otro día


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("selva", False)


def exit_point(w):
    """Boca de la carretera: el anillo exterior a la altura de y = 0, lado oeste."""
    town = w.get("town") or {}
    return -town.get("pitch", 5.6) * town.get("rings", 10), 0.0


def leave(w, a, days, text, **extra):
    """Deja pendiente el viaje: la persona sigue en el pueblo hasta llegar a la salida."""
    p = profile(w, a)
    if p.get("leaving"):
        return
    p.update(extra)
    p["leaving"] = dict(days=days, text=text, since=w["day"])
    event(w, "viaje", f"{text} · camina hacia la carretera", a["id"], a["home"])


def schedule(w, people):
    frontier_schedule(w, people)
    if not enabled(w) or w["minute"] >= LATE:
        return
    x, y = exit_point(w)
    for a in people.values():
        p = profile(w, a)
        if p.get("leaving") and not p.get("away", 0) > w["day"]:
            a.update(assignment=ACTION, destX=x, destY=y)


def observe(w):
    frontier_observe(w)
    on = enabled(w)
    for a in w["farmers"]:
        p = profile(w, a)
        go = p.get("leaving")
        if not go or (on and a.get("action") != ACTION):
            continue
        from . import via
        if via.closed(w):
            continue  # carretera cortada: espera en la salida
        p.pop("leaving")
        p["away"] = w["day"] + go["days"]
        a["absent"] = True
        from . import baldios
        baldios.travel(w, a)
        if on:
            event(w, "viaje", f"{go['text']} · salió por la carretera", a["id"], a["home"])


# ---------------------------------------------------------------------------
# Frontera: tumbar monte para abrir tierra. Lento y peligroso; pocos lo hacen.
# Valores propuestos por delegación (D), pendientes de fuente del modelador.
# ---------------------------------------------------------------------------
CLEARING = "Tumbando monte"
WINDOW = (390, 690)  # 06:30 a 11:30, antes del calor fuerte (D)
JORNAL = 480  # minutos de un jornal
LOT_WORK = 20 * JORNAL  # mínimo de tumba y roza por lote: 20 jornales (M)
EXTRA_MEAN = 0.5  # trabajo adicional sorteado, exponencial: media +50 % (30 jornales) (D)
EXTRA_MAX = 2.0  # tope: 60 jornales (D)
DRY_DAYS = 15  # secado del monte tumbado antes de sembrar (D)
DECIDE = 3  # día de la semana en que el hogar lo piensa
BASE_FEAR = 0.72  # respeto a la selva aunque no se haya visto ningún accidente (D)
STOP_FEAR = 0.25  # si el miedo pasa la ganas por esto, abandona el lote (D)
HALF = 2.8  # medio lado del lote (mitad del paso de parcela)
STRIPS = 15  # última franja que se puede abrir: hasta ahí llega la red de caminos de Paths.java (M)
RIVER_BANK = 5.6  # del borde sur al otro lado del arroyo: eje 3,1 + cauce 0,9 + orilla 1,6 (M)


def frontier(w):
    """Lotes del primer anillo de selva, justo afuera del último camino de fincas."""
    from .town import ring

    town = w.get("town") or {}
    return [(x, y) for x, y in ring(town.get("rings", 10) + 1)]


def advances(w):
    """Frontera agrícola que avanza: detrás de un lote abierto se puede tumbar el siguiente."""
    return enabled(w) and w["lab"]["flags"].get("fronteraAgricola", False)


def strip(w, x, y):
    """Franja (anillo) a la que pertenece un lote: la primera de selva es rings + 1."""
    return round(max(abs(x), abs(y)) / w["town"].get("pitch", 5.6) + 0.5)


def beyond(w, h):
    """Lotes detrás de la primera franja a los que este hogar sabe que puede llegar.

    Se llega por tierra ya abierta, y el hogar solo cuenta con la que es suya o conoce
    (`knownBy`: la vio al abrirse o pasó cerca). El arroyo es el límite al sur: no se cruza."""
    if not advances(w):
        return []
    town = w["town"]
    pitch, first = town.get("pitch", 5.6), town.get("rings", 10) + 1
    south = RIVER_BANK - town["half"]
    sites = {}
    for l in land(w)["lots"].values():
        if l["stage"] != "abierto" or not l.get("home"):
            continue
        if l["home"] != h["id"] and h["id"] not in l.get("knownBy", []):
            continue
        for dx, dy in ((pitch, 0), (-pitch, 0), (0, pitch), (0, -pitch)):
            x, y = round(l["x"] + dx, 2), round(l["y"] + dy, 2)
            if first < strip(w, x, y) <= STRIPS and y - HALF >= south:
                sites[key(x, y)] = (x, y)
    return list(sites.values())


def grow(w, lot):
    """El borde del mapa crece cuando alguien trabaja una franja nueva. `half` no cambia:
    de él dependen el arroyo y la salida, que siguen donde estaban."""
    town = w["town"]
    n = strip(w, lot["x"], lot["y"])
    edge = ceil(n * town.get("pitch", 5.6) - 1e-6)
    if n <= town.get("rings", 10) + 1 or edge <= town.get("borde", town["half"]):
        return
    town["borde"] = edge
    event(w, "selva", f"El monte que se trabaja llega a la franja {n - town.get('rings', 10)}", home=lot.get("home"))


def land(w):
    return w.setdefault("selva", dict(lots={}, declined=0, decided=0))


def key(x, y):
    return f"{x:.2f},{y:.2f}"


# Texturas de suelo de WellProdSim (AgroEcosystem/Helper/Soil.java, FAO 56):
# capacidad de campo, punto de marchitez y tercer coeficiente de esa tabla, que aquí
# se usa como índice de retención. Pesos del sorteo y aptitud: propuesta (D).
SOILS = {
    "arena": dict(fc=0.17, wp=0.07, ret=0.11, weight=0.05, fit=False, why="retiene muy poca agua"),
    "arena franca": dict(fc=0.19, wp=0.10, ret=0.12, weight=0.07, fit=False, why="retiene muy poca agua"),
    "franco arenoso": dict(fc=0.28, wp=0.16, ret=0.15, weight=0.14, fit=True, why=""),
    "franco": dict(fc=0.30, wp=0.17, ret=0.18, weight=0.20, fit=True, why=""),
    "franco limoso": dict(fc=0.36, wp=0.21, ret=0.19, weight=0.14, fit=True, why=""),
    "limo": dict(fc=0.36, wp=0.22, ret=0.20, weight=0.05, fit=True, why=""),
    "franco arcillo-limoso": dict(fc=0.37, wp=0.24, ret=0.18, weight=0.12, fit=True, why=""),
    "arcillo-limoso": dict(fc=0.42, wp=0.29, ret=0.19, weight=0.10, fit=False, why="se encharca"),
    "arcilla": dict(fc=0.40, wp=0.24, ret=0.20, weight=0.13, fit=False, why="se encharca"),
}


def soil(w, lot):
    """Textura real del lote. Nadie la conoce hasta tumbarlo: solo la guarda el mundo."""
    if "soil" not in lot:
        u = stream(w, "suelo", key(lot["x"], lot["y"])).random() * sum(s["weight"] for s in SOILS.values())
        for name, s in SOILS.items():
            u -= s["weight"]
            if u <= 0:
                break
        lot["soil"] = name
    return lot["soil"]


def effort(w, lot):
    """Minutos que exige este lote: 20 jornales como mínimo y un extra sorteado
    (árboles grandes, pendiente, rastrojo). Se sortea una vez por lote."""
    if "need" not in lot:
        extra = stream(w, "monte", key(lot["x"], lot["y"])).expovariate(1 / EXTRA_MEAN)
        lot["need"] = round(LOT_WORK * (1 + min(EXTRA_MAX, extra)))
    return lot["need"]


def need(w, h):
    """Cuánta tierra le falta al hogar (0 a 1). Lo sabe el propio hogar."""
    from . import granja

    adults = [a for a in w["farmers"] if a["home"] == h["id"] and a.get("age", 30) >= 18]
    held = granja.held(w, h)
    cows = h.get("animals", {}).get("vacas", 0)
    if not held:
        return 1.0
    if cows > granja.COWS_PER_PASTURE * len(held):
        return 0.8
    if len(held) < len(adults):
        return 0.5
    return 0.0


def temperament(w, a):
    """Temperamento ante el peligro físico: el primer sorteo de la personalidad
    (evidence.profile). No cambia con talleres ni logros, que sí mueven `risk`."""
    p = profile(w, a)
    if "temperament" not in p:
        p["temperament"] = round(stream(w, "person", str(a["id"])).uniform(0.08, 0.92), 2)
    return p["temperament"]


def willing(w, a, n):
    """Ganas menos miedo. Lo decide la familia: cuenta la tolerancia al riesgo promedio
    de los adultos del hogar, por la necesidad, contra el miedo de quien iría."""
    from . import peligros

    adults = [b for b in w["farmers"] if b["home"] == a["home"] and b.get("age", 30) >= 18] or [a]
    risk = sum(temperament(w, b) for b in adults) / len(adults)
    return risk * n - (BASE_FEAR + peligros.fear(w, a["uid"]))


def opening(w):
    """Lotes en tala, secado o abiertos: BESA puede caminar por ellos."""
    return [[l["x"], l["y"], HALF, HALF, 0, 0] for l in land(w)["lots"].values() if l.get("home")]


def nearest_free(w, h):
    taken = land(w)["lots"]
    free = [(x, y) for x, y in (*frontier(w), *beyond(w, h)) if key(x, y) not in taken or not taken[key(x, y)].get("home")]
    if not free:
        return None
    return min(free, key=lambda s: (s[0] - h["x"]) ** 2 + (s[1] - h["y"]) ** 2)


def decide(w, people):
    """Una vez por semana, cada hogar con falta de tierra lo piensa."""
    s = land(w)
    by_home = {l["home"]: l for l in s["lots"].values() if l.get("home") and l["stage"] == "tala"}
    for h in w["homes"]:
        lot = by_home.get(h["id"])
        if lot:
            a = people.get(lot["worker"])
            if a and willing(w, a, max(need(w, h), 0.5)) < -STOP_FEAR:
                lot.update(home=None, worker=None, left=w["day"])
                w["townRevision"] = w.get("townRevision", 0) + 1
                event(w, "selva", f"H{h['id']} abandonó el monte a medio tumbar: miedo", a["id"], h["id"])
            continue
        n = need(w, h)
        if not n:
            continue
        adults = [a for a in people.values() if a["home"] == h["id"] and 18 <= a.get("age", 30) < 60
                  and not a.get("absent") and profile(w, a).get("ill", 0) <= w["day"]]
        if not adults:
            continue
        a = max(adults, key=lambda x: temperament(w, x))
        s["decided"] += 1
        if willing(w, a, n) <= 0:
            s["declined"] += 1
            continue
        site = nearest_free(w, h)
        if not site:
            continue
        k = key(*site)
        lot = s["lots"].setdefault(k, dict(x=site[0], y=site[1], work=0, stage="tala"))
        effort(w, lot)
        soil(w, lot)
        lot.update(home=h["id"], worker=a["id"], since=w["day"])
        if advances(w):
            grow(w, lot)
        w["townRevision"] = w.get("townRevision", 0) + 1
        event(w, "selva", f"C{a['id']} decidió tumbar monte para abrir tierra", a["id"], h["id"])


def plot_from(w, lot):
    """Parcela nueva en tierra recién abierta: copia la organización del vecino más cercano."""
    near = min(w["plots"], key=lambda z: (z["x"] - lot["x"]) ** 2 + (z["y"] - lot["y"]) ** 2)
    owner = lot["worker"]
    z = {k: near[k] for k in ("district", "segment", "community", "priceIndex") if k in near}
    z.update(
        x=lot["x"], y=lot["y"], owner=owner, ownerHome=lot["home"], tenant=0, crop="empty",
        growth=0, biomass=0.0, age=0, cycle=0, stage="Rastrojo", fertility=65.0, water=40.0,
        blocked=False, fenced=False, listed=False, leaseEnd=0, alert=False, urgent=False,
        dry=False, pest=False, loss=0, checks=0, protection=0, version=1, frontier=True,
        soil=soil(w, lot), soilFit=SOILS[soil(w, lot)]["fit"],
    )
    w["plots"].append(z)
    n = len(w["plots"])
    # Cada persona recuerda por parcela cuándo la vio: hace falta una casilla para la nueva.
    # La lista se reemplaza, no se edita: la comparte la copia del minuto anterior (live.py).
    for f in w["farmers"]:
        for k in ("seen", "last"):
            if k in f:
                f[k] = f[k] + [0] * (n - len(f[k]))
    return n - 1


def discover(w, lot, i):
    """Al abrir la tierra se ve el suelo. Lo saben quien tumbó, su hogar y quien pase cerca."""
    from . import granja

    z = w["plots"][i]
    s = SOILS[z["soil"]]
    lot["knownBy"] = sorted({lot["home"]} | {
        b["home"] for b in w["farmers"]
        if not b.get("absent") and abs(b["x"] - lot["x"]) <= 2 * HALF and abs(b["y"] - lot["y"]) <= 2 * HALF
    })
    if s["fit"]:
        event(w, "selva", f"Tierra nueva abierta: P{i + 1} · suelo {z['soil']}", lot["worker"], lot["home"])
        return
    z["stage"] = "Rastrojo · suelo no apto"
    h = next((h for h in w["homes"] if h["id"] == lot["home"]), None)
    event(w, "selva", f"P{i + 1} quedó abierta pero no sirve para cultivo: suelo {z['soil']}, {s['why']}",
          lot["worker"], lot["home"])
    if h and h.get("animals", {}).get("vacas", 0):
        granja.convert(w, h, i)


def review(w, people):
    """Revisión única (150fd3e → siguiente): entre los días 908 y 955 la decisión usó
    `risk` saturado. Se sueltan los lotes de hogares que con el temperamento no
    habrían empezado. Lo tumbado queda; otro hogar puede retomarlo."""
    s = land(w)
    if s.get("reviewed"):
        return
    s["reviewed"] = w["day"]
    homes = {h["id"]: h for h in w.get("homes", [])}
    released = 0
    for lot in s["lots"].values():
        a = people.get(lot.get("worker"))
        h = homes.get(lot.get("home"))
        if lot["stage"] != "tala" or not a or not h:
            continue
        if willing(w, a, need(w, h)) <= 0:
            lot.update(home=None, worker=None, left=w["day"])
            released += 1
            event(w, "selva", f"H{h['id']} dejó el monte tras revisar la decisión", a["id"], h["id"])
    s["released"] = released
    if released:
        w["townRevision"] = w.get("townRevision", 0) + 1


def frontier_schedule(w, people):
    if not enabled(w):
        return
    review(w, people)
    t = w["minute"]
    if t == 360 and w["day"] % 7 == DECIDE:
        decide(w, people)
    if not WINDOW[0] <= t < WINDOW[1]:
        return
    from . import faenas

    for lot in land(w)["lots"].values():
        a = people.get(lot.get("worker"))
        if lot["stage"] == "tala" and a and faenas.free(w, a):
            a.update(assignment=CLEARING, destX=lot["x"], destY=lot["y"])


def frontier_observe(w):
    if not enabled(w):
        return
    s = land(w)
    by = {a["id"]: a for a in w["farmers"]}
    for lot in s["lots"].values():
        if lot["stage"] == "tala" and lot.get("worker"):
            a = by.get(lot["worker"])
            if a and a.get("action") == CLEARING:
                lot["work"] += 1
                if lot["work"] >= effort(w, lot):
                    lot.update(stage="secado", since=w["day"])
                    w["townRevision"] = w.get("townRevision", 0) + 1
                    event(w, "selva", "Monte tumbado: queda secando", a["id"], lot["home"])
        elif lot["stage"] == "secado" and w["day"] >= lot["since"] + DRY_DAYS and w["minute"] == 0:
            lot.update(stage="abierto", plot=plot_from(w, lot), opened=w["day"])
            w["townRevision"] = w.get("townRevision", 0) + 1
            discover(w, lot, lot["plot"])
