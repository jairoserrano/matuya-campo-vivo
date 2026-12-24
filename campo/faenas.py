"""Faenas rurales como compromisos BESA (bandera `sinMagia`, etapa 5b).

El trabajo y el transporte no ocurren por magia: una persona camina hasta el lugar y gasta su
tiempo. Cada faena se ofrece como compromiso programado (`assignment`, `destX`, `destY`); el
agente BESA decide en Live.java si va (emergencias y energía mandan), y aquí solo se observa lo
que hizo:

| faena | horario | lugar | efecto si se hizo |
|---|---|---|---|
| ordeño | 05:30–08:00 | potrero del hogar | hay leche ese día |
| gallinas | 15:00–18:00 | patio de la casa | las gallinas comen de la despensa |
| fábrica | 14:00–16:00 | la fábrica | produce en proporción a los minutos trabajados |
| entrega | 16:00–18:00 | la tienda | al llegar, vende lo producido |
| compost | 07:00–10:00 | la parcela | al llegar, sube la fertilidad |

Valores marcados (D): propuesta delegada, funcional mientras el modelador no los revise.
"""

from .evidence import event

EPS = 1e-9
MILKING = (330, 480)  # D: se ofrece hasta que alguien llegue y ordeñe
HENS = (900, 1080)  # D
FACTORY = (840, 960)  # D
DELIVERY = (960, 1080)  # D
COMPOST = (420, 600)  # D
SHOP = (-5.0, 7.4)  # frente del mercado (ritmos.SITES["mercado"])
MIN_CHORE = 5  # minutos en el lugar para dar la faena por hecha (D)
BUSY = ("assignment", "outing", "absent", "careDuty", "houseTask", "contract")
LABEL = dict(
    bloquera="Trabajando en la bloquera",
    compostera="Volteando compost",
    quesera="Haciendo queso",
    molino="Moliendo maíz",
    trapiche="Prensando palma",
    aserradero="Aserrando madera",
)
CARGO = dict(bloquera="bloques", compostera="compost", molino="harina", trapiche="aceite", aserradero="tablas")


def enabled(w):
    return "lab" in w and w["lab"].get("flags", {}).get("sinMagia", False)


def state(w):
    st = w.setdefault("faenas", dict(compost=[], done={}))
    st.setdefault("compost", [])
    st.setdefault("done", {})
    return st


def free(w, a):
    if any(a.get(k) for k in BUSY):
        return False
    if w["lab"].get("people", {}).get(str(a["id"]), {}).get("ill", 0) > w["day"]:
        return False
    return a.get("energy", 90) >= 18


def assign(a, action, x, y):
    a.update(assignment=action, destX=x, destY=y)


def adults(w, home):
    return [a for a in w["farmers"] if a["home"] == home]


def pick(w, home, action, busy=()):
    """Quien ya va en esa faena sigue; si no, el primer adulto libre del hogar. `busy`: quienes no pueden."""
    people = [a for a in adults(w, home) if a["id"] not in busy]
    for a in people:
        if a.get("action") in (action, "En camino") and a.get("lastChore") == action and free(w, a):
            return a
    return next((a for a in people if free(w, a)), None)


def key(w, kind, ref):
    return f"{w['day']}:{kind}:{ref}"


def done(w, kind, ref):
    return state(w)["done"].get(key(w, kind, ref), 0) >= MIN_CHORE


def schedule(w, people):
    """Antes de la decisión BESA: ofrecer los compromisos del minuto."""
    if not enabled(w):
        return
    t = w["minute"]
    st = state(w)
    # Primero las fábricas: su dueño no debe quedar ocupado con las gallinas.
    plants = w.get("fabricas", {}).get("plants", {})
    if plants and (FACTORY[0] <= t < FACTORY[1] or DELIVERY[0] <= t < DELIVERY[1]):
        for name, p in plants.items():
            if "x" not in p:
                from . import fabricas
                fabricas.place(w, p)  # fábricas creadas antes de que tuvieran lugar
            a = people.get(p["owner"])
            if a is None or not free(w, a) or "x" not in p:
                continue
            if t < FACTORY[1]:
                assign(a, LABEL[p["kind"]], p.get("workX", p["x"]), p.get("workY", p["y"]))
            elif p.get("ready", 0) > EPS and p["kind"] in CARGO and not done(w, "entrega", name):
                if p["kind"] == "molino":
                    # El otro molino pudo cubrir el pedido durante este trayecto.
                    from . import fabricas, panaderia
                    p["ready"] = fabricas.room(w, p) or panaderia.requested(w, p)
                    if p["ready"] <= EPS:
                        continue
                action = f"Llevando {CARGO[p['kind']]} a la tienda"
                assign(a, action, SHOP[0] + (p["side"] * 2 - 1) * 0.8, SHOP[1])
    if MILKING[0] <= t < MILKING[1] or HENS[0] <= t < HENS[1]:
        milking = t < MILKING[1]  # las dos ventanas no se cruzan
        for h in w["homes"]:
            animals = h.get("animals") or {}
            if milking and animals.get("vacas") and h.get("pasture") is not None:
                from . import hato
                if done(w, "ordeño", h["id"]) or not hato.giving(w, h):
                    continue
                z = w["plots"][h["pasture"]]
                a = pick(w, h["id"], "Ordeñando")
                if a:
                    assign(a, "Ordeñando", z["x"], z["y"])
                    a["lastChore"] = "Ordeñando"
            elif not milking and animals.get("gallinas"):
                if done(w, "gallinas", h["id"]):
                    continue
                a = pick(w, h["id"], "Alimentando gallinas")
                if a:
                    assign(a, "Alimentando gallinas", h["x"] + 0.9, h["y"] + 1.1)
                    a["lastChore"] = "Alimentando gallinas"
    if COMPOST[0] <= t < COMPOST[1] and st["compost"]:
        for job in st["compost"]:
            if job.get("day", 0) > w["day"]:
                continue
            a = pick(w, job["home"], job["action"])
            if a:
                z = w["plots"][job["plot"]]
                assign(a, job["action"], z["x"], z["y"])
                a["lastChore"] = job["action"]


def observe(w):
    """Después de la decisión BESA: anotar quién está haciendo cada faena."""
    if not enabled(w):
        return
    st = state(w)
    today = f"{w['day']}:"
    if any(not k.startswith(today) for k in st["done"]):
        st["done"] = {k: v for k, v in st["done"].items() if k.startswith(today)}
    t = w["minute"]
    plants = w.get("fabricas", {}).get("plants", {})
    by_owner = {p["owner"]: (name, p) for name, p in plants.items()}
    for a in w["farmers"]:
        action = a.get("action")
        if not action or action != a.get("assignment"):
            continue
        if action == "Ordeñando":
            k = key(w, "ordeño", a["home"])
        elif action == "Alimentando gallinas":
            k = key(w, "gallinas", a["home"])
        elif a["id"] in by_owner and action == LABEL[by_owner[a["id"]][1]["kind"]]:
            name, p = by_owner[a["id"]]
            p["worked"] = p.get("worked", 0) + 1 if p.get("workDay") == w["day"] else 1
            p["workDay"] = w["day"]
            continue
        elif (a["id"] in by_owner and action.startswith("Llevando") and
              DELIVERY[0] <= t < DELIVERY[1] and
              action == f"Llevando {CARGO.get(by_owner[a['id']][1]['kind'])} a la tienda"):
            name, p = by_owner[a["id"]]
            k = key(w, "entrega", name)
            if st["done"].get(k, 0) == 0:
                from . import fabricas
                if a.get("absent") or a.get("indoors") or a.get("stranded"):
                    continue
                if "x" in a and "y" in a:
                    x = SHOP[0] + (p["side"] * 2 - 1) * 0.8
                    if (a["x"] - x) ** 2 + (a["y"] - SHOP[1]) ** 2 > 1.5 ** 2:
                        continue
                fabricas.deliver(w, p, a)
        elif action.startswith("Llevando ") and " a P" in action:
            job = next((j for j in st["compost"] if j["action"] == action and j["home"] == a["home"]), None)
            if job is None:
                continue
            z = w["plots"][job["plot"]]
            z["fertility"] = min(100.0, z["fertility"] + job["points"])
            st["compost"].remove(job)
            event(w, "abono", f"C{a['id']} llevó {job['what']} a P{job['plot'] + 1} · +{job['points']:.1f} de fertilidad",
                  a["id"], a["home"], job["plot"], amount=job["points"])
            continue
        else:
            continue
        st["done"][k] = st["done"].get(k, 0) + 1


def carry(w, z, home, points, what):
    """El abono comprado o el compost propio queda en casa hasta que alguien lo lleve."""
    i = w["plots"].index(z)
    for job in state(w)["compost"]:
        if job["plot"] == i:
            job["points"] += points
            job["what"] = what
            return
    state(w)["compost"].append(dict(plot=i, home=home, points=points, what=what, day=w["day"] + 1,
                                    action=f"Llevando {what} a P{i + 1}"))
