"""El bus siempre está en algún lugar (opción `busReal`).

Antes el bus público y el colectivo escolar existían solo durante el viaje: aparecían en la calle, se
borraban al llegar, y el viaje siguiente podía salir de otro paradero sin que nadie los llevara. Aquí:

1. **Quedan estacionados** a un lado de la vía, cerca del paradero donde terminaron, y la gente los rodea.
2. **Solo sale un viaje de donde está el bus.** Si no está, no hay a qué subirse.
3. **Alguien lo lleva vacío.** El horario es público. Quien esté cerca del bus, pueda conducir y quiera
   hacerlo lo lleva al paradero del próximo viaje. Cobra lo mismo que por cualquier viaje, y el municipio
   paga el combustible. Sin conductor, sin plata o sin tiempo para llegar, el bus se queda donde está.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import ceil

WEST, EAST, LANE = -22, 17, 6.5
TRY = 5  # cada cuántos minutos se pregunta quién puede llevar el bus público (D)
WINDOW = (360, 1260)  # de 06:00 a 21:00 se puede llevar vacío (D)
SLACK = 14  # minutos de más que se calculan por cruces y esperas (D)
SIZE = (1.4, 0.5)  # medio largo y medio ancho: la misma huella del bus en marcha (transito.obstacles)
# Dónde se estaciona cerca de cada paradero: espacio libre medido en el mapa, fuera del carril.
SLOTS = {
    "Bus": {WEST: (-19.5, 7.25), -6: (-2.6, 7.25), EAST: (24.2, 7.25)},
    "Colectivo": {WEST: (-24.5, 7.25), EAST: (16.0, 7.25)},
}


def enabled(w):
    from . import movilidad
    return movilidad.enabled(w) and w["lab"]["flags"].get("busReal", False)


def state(w):
    """Dónde quedó cada bus. La primera vez, donde terminó su último viaje registrado."""
    if "buses" not in w:
        from . import movilidad
        b = movilidad.book(w)
        last = next((r["end"] for r in b.get("trafficLog", []) if r["kind"] in ("Bus", "Traslado vacío") and "end" in r), WEST)
        trip = next(iter(b.get("journeys", [])), None)
        w["buses"] = {
            "Bus": dict(stop=last if last in SLOTS["Bus"] else WEST),
            "Colectivo": dict(stop=EAST if trip and not trip["back"] else WEST),
        }
        refresh(w)
    return w["buses"]


def moving(w, kind, upcoming=False):
    if kind == "Bus":
        return any(c["kind"] == "Bus" and not (upcoming and c.get("arrived"))
                   for c in w.get("traffic", {}).get("cars", []))
    trip = w.get("bus")
    return bool(trip) and not (upcoming and w["minute"] + 1 > trip["start"] + 28)


def refresh(w):
    """Al final del minuto: lo que necesita el mapa para dibujarlos."""
    if not enabled(w):
        w.pop("buses", None)
        return
    for kind, row in state(w).items():
        x, y = SLOTS[kind][row["stop"]]
        row.update(x=x, y=y, moving=moving(w, kind))


def arrive(w, kind, stop):
    if enabled(w):
        state(w)[kind]["stop"] = stop


def at(w, kind, stop):
    """¿Está el bus en ese paradero, listo para salir?"""
    return state(w)[kind]["stop"] == stop and not moving(w, kind)


def parked(w, upcoming=False):
    """Huellas de los buses estacionados. No cambia el mundo."""
    if not enabled(w):
        return []
    rows = []
    for kind, row in w.get("buses", {}).items():
        if moving(w, kind, upcoming):
            continue
        stop = row["stop"]
        if kind == "Colectivo" and w.get("bus"):
            stop = WEST if w["bus"]["back"] else EAST
        rows.append([*SLOTS[kind][stop], *SIZE])
    return rows


# ---- Bus público ----


def duration(a, b, rain):
    return ceil(abs(b - a) / (0.84 if rain else 1.2)) + SLACK


def errand(w):
    """A qué paradero hace falta llevar el bus vacío para el próximo viaje que se alcance a cumplir."""
    from .transito import TIMES
    t = w["minute"]
    if not WINDOW[0] <= t <= WINDOW[1] or moving(w, "Bus") or w.get("bus"):
        return None
    stop = state(w)["Bus"]["stop"]
    first = min(TIMES)
    coming = [(k, TIMES[k][0]) for k in sorted(TIMES) if k > t] + [(1440 + first, TIMES[first][0])]
    rain = w["weather"]["rain"] > 10
    for when, origin in coming:
        if origin == stop:
            return None
        if t + duration(stop, origin, rain) <= when:
            return origin
    return None


# ---- Colectivo escolar ----


def school_errand(w):
    """El colectivo amanece en el oeste. Solo espera en la escuela a los niños que llevó."""
    from . import movilidad
    t = w["minute"]
    if t % TRY != 2 or not WINDOW[0] <= t <= WINDOW[1] or not enabled(w):
        return False
    if moving(w, "Colectivo") or moving(w, "Bus") or state(w)["Colectivo"]["stop"] != EAST:
        return False
    return t > 720 or movilidad.book(w).get("outDay") != w["day"]


def send_school(w, b, by, offers):
    from . import movilidad
    gov = w["society"]["state"]
    drivers = [by[u] for u, v in offers.items() if v.get("volunteer") and u in by and not by[u].get("careDuty")]
    if not drivers or not gov["enabled"] or gov["budget"] < 0.84:
        return
    a = min(drivers, key=lambda a: (a.get("contract") != "Transporte", a["id"]))
    gov["budget"] -= 0.84
    a["cash"] += 0.60
    a["earnings"] += 0.60
    movilidad.outside(w, b, "combustible del bus", 0.24)
    w["bus"] = dict(day=w["day"], start=w["minute"] + 1, back=True, driver=a["uid"], adults=[], children=[],
                    fares=0.0, subsidy=0.84, empty=True, x=EAST, y=LANE)
    movilidad.note(w, "Traslado vacío", a["uid"], 0.60)
