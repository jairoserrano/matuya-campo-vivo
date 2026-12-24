"""¿Por qué hizo esto? Resumen de una persona: qué sabía, qué quería y qué descartó.

Solo lee el mundo. No calcula nada nuevo: usa la misma información con que la persona decidió, y por eso
no muestra lo que ella no sabe.
"""

from . import escala
from .evidence import profile
from .metas import GOALS

CROP = dict(yam="ñame", rice="arroz", banana="plátano", corn="maíz", beans="fríjol", cassava="yuca", ahuyama="ahuyama")


def days(w, d):
    n = w["day"] - d
    return "hoy" if n <= 0 else "ayer" if n == 1 else f"hace {n} días"


def goal(o):
    return GOALS[o["id"]][0] if o["id"] in GOALS else o.get("action", o["id"])


def explain(w, uid):
    a = next((a for a in w["farmers"] if a["uid"] == uid), None)
    if a is None:
        r = next((r for h in w["homes"] for r in h["relatives"] if r["uid"] == uid), None)
        if r is None:
            raise KeyError(uid)
        h = next(h for h in w["homes"] if any(x["uid"] == uid for x in h["relatives"]))
        return dict(uid=uid, now=r.get("action", ""), reason=r.get("reason", ""), knew=[], wanted=illness(w, uid),
                    discarded=[], home=h["id"])
    h = w["homes"][a["home"] - 1]
    knew, wanted, discarded = [], [], []
    food = h.get("food") or {}
    if food.get("need"):
        from .plaza import base_stock
        knew.append(f"En su casa hay comida para {base_stock(h) / food['need']:.0f} días")
    knew.append(f"Tiene {a['cash']:.0f} UM")
    if not h.get("waterOK", True):
        knew.append("En su casa no hay servicio de agua")
    market(w, a, h, knew, wanted)
    work(w, a, h, knew, wanted)
    wanted += illness(w, uid)
    plan(w, a, wanted, discarded)
    crops(w, a, knew, wanted, discarded)
    return dict(uid=uid, home=h["id"], now=a.get("action", ""), reason=a.get("reason", ""),
                knew=knew, wanted=wanted, discarded=discarded)


def market(w, a, h, knew, wanted):
    from . import plaza, tendero
    if plaza.enabled(w):
        m = plaza.memory(h)
        seen = sorted(m["sellers"].items(), key=lambda x: -x[1])[:3]
        if seen:
            knew.append("Recuerda quién vende comida: " + ", ".join(f"H{k} ({days(w, d)})" for k, d in seen))
        for r in plaza.state(w)["trips"]:
            if r["who"] == a["id"]:
                wanted.append("Surtir su tienda" if r["purpose"] == "surtir" else "Conseguir comida para la casa: queda poca")
                if r["seen"]:
                    knew.append("Hoy ya preguntó en " + ", ".join(f"H{k}" for k in r["seen"]))
                if r.get("favor"):
                    wanted.append(f"Hacerle el mercado a H{r['favor']}, donde nadie podía salir")
        if any(s["who"] == a["id"] for s in plaza.state(w)["stalls"]):
            wanted.append("Vender en la plaza lo que le sobra a la casa")
        for d in plaza.state(w)["debts"]:
            if d["borrower"] == h["id"]:
                knew.append(f"Su casa le debe {escala.money(w, d['amount'])} a H{d['lender']}" + (" y lo paga con trabajo" if d["labor"] else ""))
    if tendero.enabled(w):
        if tendero.state(w)["keeper"] == a["uid"]:
            wanted.append("Sacar adelante la tienda" + (": la caja está en rojo" if tendero.state(w).get("trouble") else ""))
        if tendero.discouraged(w, profile(w, a)):
            knew.append("En la tienda le dijeron que no hay trabajo")


def work(w, a, h, knew, wanted):
    from . import respuesta
    if not respuesta.enabled(w):
        return
    st = respuesta.state(w)
    trust = st["trust"].get(str(h["id"]))
    if trust is not None:
        knew.append("Confía en la alcaldía" if trust > .5 else "Ya no confía en la alcaldía" if trust < .4 else "No sabe si confiar en la alcaldía")
    for p in st["promises"]:
        if a["id"] in p.get("crew", {}).get("ids", []):
            wanted.append(f"Ayudar a arreglar {p['asset']}")
        if str(h["id"]) in p["given"]:
            knew.append(f"Su casa puso {p['given'][str(h['id'])]['amount']:.1f} UM para arreglar {p['asset']}")


def illness(w, uid):
    from . import salud
    if not salud.enabled(w):
        return []
    c = salud.state(w)["cases"].get(uid)
    if not c:
        return []
    text = f"Recuperarse de {salud.NAMES[c['kind']]}" + (" (grave)" if c["severity"] >= salud.SEVERE else "")
    return [text + (", ya con tratamiento" if c["treated"] else ", sin tratamiento")]


def plan(w, a, wanted, discarded):
    d = w["lab"].get("socialBook", {}).get("people", {}).get(a["uid"], {}).get("intention")
    if not d or w["day"] - d["day"] > 1:
        return
    chosen = next((o for o in d["options"] if o["id"] == d["selected"]), None)
    if chosen:
        state = "lo logró" if d.get("done") else "en eso está" if d["day"] == w["day"] else "no lo logró"
        wanted.append(f"{goal(chosen)} (decidido {days(w, d['day'])}; {state})")
        # Pirámide que cambia (campo/piramide.py): por qué subió esa meta.
        if chosen.get("shift") and chosen["tier"] < chosen["tierBase"]:
            wanted[-1] += f". Pesó más porque {chosen['shift']}"
    for o in sorted((o for o in d["options"] if o["id"] != d["selected"]), key=lambda o: -o.get("base", 0))[:4]:
        first = " · era su primera idea, pero tardaba demasiado" if o["id"] == d.get("initial") else ""
        later = f" · {o['shift']}" if o.get("shift") and o["tier"] > o["tierBase"] else ""
        discarded.append(goal(o) + first + later)


def crops(w, a, knew, wanted, discarded):
    for i, z in enumerate(w["plots"]):
        y = z.get("why")
        if not y or y["who"] != a["id"]:
            continue
        wanted.append(f"Sembrar {CROP.get(y['crop'], y['crop'])} en P{i + 1}: {y['reason']} ({days(w, y['day'])})")
        for k, v in sorted(y["values"].items(), key=lambda x: -x[1])[:3]:
            if k != y["crop"]:
                discarded.append(f"Sembrar {CROP.get(k, k)} en P{i + 1}: esperaba {escala.money(w, v, 0)} al día")
    b = profile(w, a).get("siembra", {}).get("kg", {})
    if b:
        knew.append("Sabe cuánto dan: " + ", ".join(f"{CROP.get(k, k)} {v:,.0f} kg".replace(",", ".") for k, v in sorted(b.items(), key=lambda x: -x[1])[:4]))
