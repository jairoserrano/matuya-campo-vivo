"""La carretera se corta con las lluvias fuertes (opción `viaLluvia`).

No viene de la tesis: es una propuesta de realismo (D). La única carretera del pueblo
(selva.py) es destapada; con aguaceros seguidos se vuelve intransitable. Mientras
está cortada se aplica el mismo cierre que la opción manual `closure`: menos
compradores, transporte más caro, la ruta no pasa y nadie sale por ella; quien ya
está afuera vuelve en la fecha prevista (D).

- Se corta si la lluvia de los últimos 3 días suma más de CUT mm (D).
- Se reabre OPEN días después del último aguacero que la mantuvo cortada (D).
No toca un cierre puesto a mano.
"""

from .evidence import event

DAYS = 3  # ventana de lluvia acumulada (D)
CUT = 80.0  # mm en 3 días (D)
OPEN = 2  # días de secado tras el último aguacero (D)


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("viaLluvia", False)


def state(w):
    return w.setdefault("via", dict(rain=[], closedUntil=0, auto=False, cuts=0))


def closed(w):
    # Es la misma salida, tanto para un cierre manual como para uno por lluvia.
    return bool(w.get("lab", {}).get("flags", {}).get("closure"))


def day(w):
    """A medianoche, con la lluvia del día que empieza."""
    flags = w["lab"]["flags"]
    s = state(w)
    if not enabled(w):
        if s["auto"]:
            s["auto"] = False
            flags["closure"] = False
        return
    s["rain"] = [*s["rain"][-(DAYS - 1):], float(w.get("weather", {}).get("rain", 0))]
    if sum(s["rain"]) > CUT:
        if not flags.get("closure"):
            s.update(auto=True, cuts=s["cuts"] + 1)
            flags["closure"] = True
            event(w, "vía", f"Carretera cortada por las lluvias ({sum(s['rain']):.0f} mm en {DAYS} días)")
        if s["auto"]:
            s["closedUntil"] = w["day"] + OPEN
    elif s["auto"] and w["day"] >= s["closedUntil"]:
        s["auto"] = False
        flags["closure"] = False
        event(w, "vía", "Carretera transitable otra vez")
