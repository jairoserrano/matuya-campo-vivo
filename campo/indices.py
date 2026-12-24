"""Salud, índice de productividad P e índice de bienestar W de la tesis (opción `indicesTesis`).

Fuentes (tesis = WellProdSim):
- Salud h ∈ [0, 100] por familia, inicial 100 (PeasantFamilyProfile.yml). Pierde 5 puntos cada día
  en que no cubre el mínimo vital (PeasantFamilyProfile.decreaseHealth) y se recupera U(0, 20) × el
  factor emocional cuando cubre sus necesidades (increaseHealth, DoHealthCareTask); SMCS ec. (3).
  La enfermedad del cultivo actúa por el daño a la cosecha, no por la salud (SMCS: ω_d ≈ 0).
- P = ½[Norm(dinero) + Norm(cosecha por parcela)] y W = ½[Norm(e_P − e_N) + Norm(salud)] (SMCS,
  sección III-E; tesis ec. 7.1 y 7.2, que suman dinero y producción antes de normalizar).

Adaptaciones de Matuya (D):
- El mínimo vital es la comida: un día sin cubrir la canasta del hogar (food["missing"] > 0) cuenta
  como mínimo vital sin cubrir. En Matuya la comida se compra o se cosecha; restar además 12.000
  COP diarios contaría dos veces el mismo gasto.
- La normalización mín–máx se hace entre los hogares del mismo día, no entre corridas: Matuya es
  una sola corrida larga. Si todos los hogares tienen el mismo valor, cada uno recibe 0,5.
- e_P − e_N es la suma de los tres ejes de cada persona, promediada en el hogar (las partes
  positivas menos las negativas).
- La cosecha se acumula desde que la opción se enciende; las parcelas son las tituladas o arrendadas
  por alguien del hogar (al menos una, para no dividir por cero).
"""

from .evidence import stream
from . import salud, amplio

HEALTH_START = 100.0  # tesis (PeasantFamilyProfile.yml, health: 100)
HEALTH_LOSS = 5.0  # puntos por día sin mínimo vital (tesis, decreaseHealth)
HEALTH_RECOVERY = 20.0  # máximo de U(0, 20) por día con necesidades cubiertas (tesis, increaseHealth)
CLOSE = 1080  # cierre del día de mercado, cuando ya se sabe si hubo comida (D)


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("indicesTesis", False)


def setup(w):
    from . import poblacion
    for h in w["homes"]:
        if "health" not in h:
            h["health"] = min(100.0, HEALTH_START * poblacion.variation(w, "salud", h["id"]))
        h.setdefault("harvestKg", 0.0)


def harvest(w, z, kg):
    """Lo cosechado en una parcela suma a la producción del hogar titular o arrendatario."""
    if not enabled(w) or kg <= 0:
        return
    from .emociones import holder_home
    home = holder_home(w, z)
    if home:
        h = w["homes"][home - 1]
        h["harvestKg"] = h.get("harvestKg", 0.0) + kg


def plots_by_home(w):
    people = {a["id"]: a["home"] for a in w["farmers"]}
    count = {}
    for z in w["plots"]:
        for uid in {z.get("owner"), z.get("tenant")} - {None, 0}:
            home = people.get(uid)
            if home:
                count[home] = count.get(home, 0) + 1
    return count


def norm(values):
    low, high = min(values), max(values)
    if high - low < 1e-12:
        return [0.5] * len(values)
    return [(v - low) / (high - low) for v in values]


def balance(w, h):
    from .emociones import household
    people = w["lab"]["socialBook"]["people"]
    sums = [sum(people[u]["axes"]) for u in household(w, h["id"]) if u in people and "axes" in people[u]]
    return sum(sums) / len(sums) if sums else 0.0


def home_factor(w, h):
    from .emociones import household, productivity
    uids = household(w, h["id"])
    return sum(productivity(w, u) for u in uids) / len(uids) if uids else 1.0


def day(w):
    """Al cierre del día: salud del hogar y los dos índices."""
    if not enabled(w) or w["minute"] != CLOSE:
        return
    setup(w)
    homes = [h for h in w["homes"] if h["members"] or h.get("relatives")]
    if not homes:
        return
    cash = {}
    for a in w["farmers"]:
        cash[a["home"]] = cash.get(a["home"], 0.0) + a.get("cash", 0.0)
    plots = plots_by_home(w)
    rows = []
    for h in homes:
        food = h.get("food") or {}
        unmet = food.get("day") == w["day"] and food.get("missing", 0) > 1e-6
        f = home_factor(w, h)
        if unmet:
            h["health"] = max(0.0, h["health"] - HEALTH_LOSS)
        elif h["health"] < 100 and not salud.grave(w, h["id"]):
            r = stream(w, "salud", h["id"], w["day"])
            h["health"] = min(100.0, h["health"] + r.uniform(0, HEALTH_RECOVERY) * f)
        n = max(1, plots.get(h["id"], 0))
        rows.append(dict(home=h["id"], health=round(h["health"], 3), money=round(cash.get(h["id"], 0.0), 4),
                         harvest=round(h.get("harvestKg", 0.0), 3), plots=plots.get(h["id"], 0),
                         perPlot=h.get("harvestKg", 0.0) / n, balance=round(balance(w, h), 4),
                         factor=round(f, 4), unmet=unmet))
    nm = norm([r["money"] for r in rows])
    nh = norm([r["perPlot"] for r in rows])
    nb = norm([r["balance"] for r in rows])
    ns = norm([r["health"] for r in rows])
    for r, a, b, c, d in zip(rows, nm, nh, nb, ns):
        r["P"] = round((a + b) / 2, 4)
        r["W"] = round((c + d) / 2, 4)
        w["homes"][r["home"] - 1]["tesis"] = r
    mid = lambda k: sorted(r[k] for r in rows)[len(rows) // 2]
    w["tesis"] = dict(
        day=w["day"], homes=len(rows),
        health=round(sum(r["health"] for r in rows) / len(rows), 3),
        unmet=sum(r["unmet"] for r in rows),
        P=mid("P"), W=mid("W"), balance=round(sum(r["balance"] for r in rows) / len(rows), 4),
        rows=rows,
    )
    amplio.day(w, rows, nb, ns)
    return rows
