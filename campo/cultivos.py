"""Cultivos parametrizados, con el rendimiento de Bolívar y curva de crecimiento (opción `cultivosBolivar`).

Trabajo futuro de la tesis (sección 8.2): un motor de crecimiento que genere «diversos tipos de cultivos
parametrizando las características específicas de las plantas sin necesidad de programarlos directamente», y calibrado
con rendimientos. Los parámetros están en `cultivos.json`: un cultivo nuevo es un renglón más. El primero es la ahuyama.

- **Rendimiento** de cada cultivo en Bolívar: Evaluaciones Agropecuarias Municipales 2022, producción dividida por área
  cosechada (UPRA, Microanálisis 2023 de Bolívar).
- **Curva**: la biomasa sigue una S (lenta al germinar, rápida en pleno desarrollo, lenta al madurar). Una sequía o una
  plaga a mitad de ciclo cuesta mucho más que al principio o al final. La suma del ciclo sin estrés es el rendimiento
  de arriba.

El agua, la fertilidad, las plagas y la radiación actúan igual que antes sobre la ganancia de cada día. La semilla por
parcela no cambia, porque depende del área y no de lo que rinda.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

import json
from math import exp
from pathlib import Path

DATA = json.loads(Path(__file__).with_name("cultivos.json").read_text(encoding="utf-8"))
NEW = DATA["nuevos"]
CURVE = {**DATA["bolivar"], **NEW}
STEEP = 9.0  # qué tan marcada es la S (D)


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("cultivosBolivar", False)


def reference(w, crop):
    """kg que se esperan de una parcela sin estrés."""
    from .agro import PROFILES
    return CURVE[crop]["kg"] if enabled(w) and crop in CURVE else PROFILES[crop]["yieldKg"]


def grown(crop, part):
    """Fracción de la cosecha formada cuando ha pasado `part` del ciclo."""
    mid = CURVE.get(crop, {}).get("medio", 0.55)

    def s(x):
        return 1 / (1 + exp(-STEEP * (x - mid)))

    return (s(min(1.0, max(0.0, part))) - s(0)) / (s(1) - s(0))


def potential(crop, age, cycle, default):
    """kg que puede ganar hoy. `age` ya incluye el día que termina."""
    kg = CURVE.get(crop, {}).get("kg", default)
    return kg * (grown(crop, age / cycle) - grown(crop, (age - 1) / cycle))


# ---- Cultivos nuevos ----

def register():
    """Agrega los cultivos nuevos a las tablas del proceso. Idempotente."""
    from .agro import PROFILES, FAO
    from .society import BASE
    from . import rural, trading
    for crop, c in NEW.items():
        if crop in PROFILES:
            continue
        PROFILES[crop] = dict(days=c["dias"], yieldKg=c["kg"], kc=c["kc"], source=c["fuente"])
        FAO[crop] = dict(c["fao"], kc=tuple(c["fao"]["kc"]))
        BASE[crop] = round(BASE["rice"] * c["precioSobreArroz"], 2)
        trading.DECAY[crop] = rural.DECAY[crop] = c["dano"]


def ensure(w):
    """Cada inventario y cada lista de precios del mundo conoce los cultivos nuevos."""
    from . import yuca
    register()
    for crop in NEW:
        yuca.stock(w, crop)


def ready(w):
    """Lo llama lab.before. Un mundo que ya los tuvo los conserva aunque la opción se apague."""
    if not enabled(w) and not w.get("cultivosReady"):
        return
    register()
    if w["minute"] == 0 or not w.get("cultivosReady"):
        ensure(w)
        w["cultivosReady"] = True


def unregister():
    """Pruebas: cada mundo nuevo empieza sin ellos."""
    from .agro import PROFILES, FAO
    from .society import BASE
    from . import rural, trading
    for crop in NEW:
        for table in (PROFILES, FAO, BASE, trading.DECAY, rural.DECAY):
            table.pop(crop, None)
