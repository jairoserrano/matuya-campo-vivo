"""Cuentas de la finca: cuánto cuesta y cuánto deja cada cosecha (opción `cuentasFinca`).

Trabajo futuro de la tesis (sección 8.2): análisis tecnoeconómico. Solo mide; no cambia ninguna decisión.

Por cada cosecha se anotan los kilos, el valor al precio del mercado de ese día y lo que se gastó en ese ciclo:

- **Trabajo**: los minutos que alguien pasó en la parcela, valorados a lo que cuesta un jornal, sea o no pagado.
- **Semilla**: los kilos sembrados al precio del mercado.
- **Abono e insumos**: lo aplicado, al precio de la ferretería.

Con eso salen el margen, la relación beneficio-costo, los jornales por cosecha y el precio de equilibrio (el precio al
que la cosecha apenas paga sus costos). El valor es el del mercado aunque la familia se coma la cosecha.

Lo que ya estaba sembrado cuando se encendió la opción tiene un trabajo que nadie anotó: esas cosechas se guardan como
incompletas y no entran en los costos.
"""

EPS = 1e-9
FIELD = {"Regando", "Inspeccionando", "Revisando", "Cosechando"}  # labores de Live.java en la parcela de `focus`
WAGE = 4.0  # UM por jornal (land.WAGE)
WORKDAY = 480  # minutos de un jornal
KEEP = 40  # cosechas recientes por cultivo (D)
NEAR = 2.0  # distancia a la parcela para contar como trabajo en ella (D)


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("cuentasFinca", False)


def observe(w):
    """Cada minuto: quién está trabajando en qué parcela."""
    if not enabled(w):
        return
    plots = w["plots"]
    if "finca" not in w:
        w["finca"] = {}
        for z in plots:
            z["cuentas"] = z["crop"] == "empty"
    for a in w["farmers"]:
        i = a.get("focus", -1)
        if a.get("action") in FIELD and 0 <= i < len(plots):
            z = plots[i]
            if abs(a["x"] - z["x"]) <= NEAR and abs(a["y"] - z["y"]) <= NEAR:
                z["labor"] = z.get("labor", 0) + 1


def work(w, z, minutes):
    """Lo llama preparacion: quienes preparan el terreno no usan `focus`."""
    if enabled(w):
        z["labor"] = z.get("labor", 0) + minutes


def spend(w, z, concept, amount):
    """Lo llaman quienes aplican abono o insumos a una parcela."""
    if enabled(w) and amount > EPS:
        z.setdefault("spent", {})
        z["spent"][concept] = round(z["spent"].get(concept, 0.0) + amount, 4)


def harvest(w, i, crop, kg):
    """Lo llama live al cosechar, antes de resembrar."""
    if not enabled(w) or kg <= 0:
        return
    from .semillas import SEED_RATE
    from .agro import PROFILES
    z = w["plots"][i]
    price = w.get("society", {}).get("market", {}).get("prices", {}).get(crop, 0.0)
    labor = z.pop("labor", 0) / WORKDAY
    spent = z.pop("spent", {})
    seed = PROFILES[crop]["yieldKg"] * SEED_RATE.get(crop, 0.0) * price
    full, z["cuentas"] = z.get("cuentas", False), True
    row = dict(day=w["day"], plot=i, completa=full, kg=round(kg, 1), valor=round(kg * price, 2), jornales=round(labor, 2),
               semilla=round(seed, 2), insumos=round(sum(spent.values()), 2), dias=PROFILES[crop]["days"], minuto=w["minute"])
    rows = w.setdefault("finca", {}).setdefault(crop, [])
    rows.append(row)
    del rows[:-KEEP]


def report(w):
    """Promedios por cultivo para el visor y las pruebas."""
    out = {}
    for crop, rows in (w.get("finca") or {}).items():
        n = len(rows)
        if not n:
            continue
        full = [r for r in rows if r.get("completa")]
        if not full:
            out[crop] = dict(n=0, parciales=n, kg=round(sum(r["kg"] for r in rows) / n),
                             valor=round(sum(r["valor"] for r in rows) / n, 1))
            continue
        partial, rows, n = n - len(full), full, len(full)
        mean = {k: sum(r[k] for r in rows) / n for k in ("kg", "valor", "jornales", "semilla", "insumos", "dias")}
        cost = mean["jornales"] * WAGE + mean["semilla"] + mean["insumos"]
        out[crop] = dict(n=n, parciales=partial, kg=round(mean["kg"]), valor=round(mean["valor"], 1), costo=round(cost, 1),
                         jornales=round(mean["jornales"], 1), margen=round(mean["valor"] - cost, 1),
                         razon=round(mean["valor"] / cost, 2) if cost > EPS else None,
                         equilibrio=round(cost / mean["kg"], 3) if mean["kg"] > EPS else None,
                         dias=round(mean["dias"]), porDia=round((mean["valor"] - cost) / max(1, mean["dias"]), 2))
    return out
