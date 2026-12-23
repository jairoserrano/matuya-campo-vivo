"""Planes privados de vivienda. Presupuesto en centavos, trabajo en bloques de 10 min."""

from math import ceil, floor
from . import aprendizaje as learn
from .evidence import event
from . import inmuebles, ferreteria

KIT, UNITS, WAGE, DAILY = 120, 3, 30, 150
STEP = 0.15
JOB = "AlternativeWorkGoal"


def enabled(w):
    return learn.mode(w) in ("B", "C", "D") and w["lab"]["flags"]["infrastructure"]


def book(w):
    return w["lab"]["socialBook"].get("housing", {})


def note(w, p, stage, reason, uid=None, amount=0):
    p["stage"] = stage
    row = dict(
        day=w["day"],
        minute=w["minute"],
        stage=stage,
        reason=reason,
        uid=uid,
        amount=amount,
    )
    p["history"] = [row, *p["history"][:11]]


def refund(w, p, members):
    if not p["fund"] or not members:
        return
    cents = p["fund"]
    for i, a in enumerate(members):
        a["cash"] += (cents // len(members) + int(i < cents % len(members))) / 100
    p["fund"] = 0
    note(w, p, "Devolución", "Saldo libre repartido entre titulares", amount=cents)


def save(w, p, members, required):
    # No retirar las últimas cinco UM de cada trabajador ni operar a crédito.
    left = min(DAILY, max(0, required - p["fund"]))
    for a in members:
        amount = min(left, max(0, floor(a["cash"] * 100 + 1e-8) - 500))
        if amount and not a.get("absent"):
            a["cash"] -= amount / 100
            p["fund"] += amount
            left -= amount
            note(
                w, p, "Aporte", "Del saldo personal al fondo familiar", a["uid"], amount
            )
        if not left:
            break


def prepare(w):
    if w["minute"] != 959:
        return
    social = w["lab"]["socialBook"]
    if not book(w) and (not enabled(w) or not learn.state(w)):
        return
    b = social.setdefault("housing", dict(plans={}, offers={}))
    if b.get("day") == w["day"]:
        return
    b.update(day=w["day"], offers={})
    workers = {a["id"]: a for a in w["farmers"]}
    memory = learn.state(w).get("persons", {})
    waiting = []
    for h in w["homes"]:
        key = str(h["id"])
        members = [workers[i] for i in h["members"] if i in workers]
        goals = []
        if enabled(w):
            for a in members:
                g = memory.get(a["uid"], {}).get("goals", {}).get("condition")
                if g and learn.eligible(w, g, a) and not a.get("absent"):
                    goals.append(g)
        p = b["plans"].get(key)
        if not goals or max(g["target"] for g in goals) <= h["condition"] + 1e-8:
            if p and (p["active"] or p["fund"]):
                p.update(active=False, invite=None)
                refund(w, p, members)
                note(
                    w,
                    p,
                    "Cumplida" if h["condition"] >= p["target"] - 1e-8 else "En pausa",
                    "Sin una meta vigente por ejecutar",
                )
            continue
        goal = max(goals, key=lambda g: g["target"])
        if not p:
            p = b["plans"][key] = dict(
                home=h["id"],
                fund=0,
                units=0,
                materials=0,
                wages=0,
                blocks=0,
                history=[],
            )
        gap = goal["target"] - h["condition"]
        p.update(
            active=True,
            day=w["day"],
            target=goal["target"],
            owner=goal["uid"],
            goal=goal["id"],
            invite=None,
            accepted=False,
            paid=False,
            contributors={},
            start=h["condition"],
            needed=ceil((gap - 1e-8) / STEP),
        )
        hire = p["needed"] > 3 or len(members) == 1
        required = (0 if p["units"] else KIT) + (WAGE if hire else 0)
        p["budget"] = required
        save(w, p, members, required)
        if not p["units"]:
            if p["fund"] < KIT:
                note(w, p, "Ahorro", "Falta dinero para materiales")
                continue
            if not w["lab"]["flags"]["commerce"]:
                note(w, p, "Compra pendiente", "Comercio desactivado")
                continue
            if ferreteria.enabled(w):
                # Sin magia: el kit sale de las existencias de la ferretería y lo cobra la tienda.
                stock = ferreteria.state(w)
                if stock["materiales"] < UNITS:
                    note(w, p, "Compra pendiente", "La ferretería no tiene materiales")
                    event(w, "faltante", f"Obra familiar H{h['id']} · materiales {UNITS} (sin existencias)",
                          home=h["id"], amount=UNITS)
                    continue
                stock["materiales"] -= UNITS
                w["shop"]["cash"] += KIT / 100
                # Si los bloques estaban en consignación, la tienda le paga al productor.
                ferreteria.consigned(w, "materiales", UNITS)
            else:
                w["society"]["groups"][h["side"]]["cash"] += KIT / 100
            p["fund"] -= KIT
            p["materials"] += KIT
            p["units"] += UNITS
            note(w, p, "Compra", "Kit de tres unidades a la cooperativa", amount=KIT)
            event(
                w,
                "materiales",
                "Compra familiar de materiales",
                home=h["id"],
                amount=KIT / 100,
            )
        note(w, p, "Trabajo familiar", "Materiales disponibles")
        if hire and p["fund"] >= WAGE:
            waiting.append((h, p))
    if not waiting:
        return
    # Una invitación por persona. El desempate rota por día.
    pool = [
        a
        for a in workers.values()
        if a["age"] >= 18
        and not (
            a.get("absent")
            or a.get("contract")
            or a.get("careDuty")
            or a.get("houseTask")
            or a.get("outing")
        )
    ]
    for h, p in sorted(
        waiting,
        key=lambda pair: (
            -pair[1]["needed"],
            (pair[0]["id"] + w["day"]) % len(w["homes"]),
        ),
    ):

        def score(a):
            skill = w["lab"]["people"][str(a["id"])].get("skill", 0.5)
            return skill - 0.01 * (abs(a["x"] - h["x"]) + abs(a["y"] - h["y"]))

        candidate = max(
            (a for a in pool if a["home"] != h["id"]), key=score, default=None
        )
        if candidate:
            pool.remove(candidate)
            u = candidate["uid"]
            b["offers"][u] = str(h["id"])
            p["invite"] = u
            note(
                w,
                p,
                "Oferta",
                "Un bloque remunerado, sujeto a elección y disponibilidad",
                u,
                WAGE,
            )


def current(w, home):
    b = book(w)
    p = b.get("plans", {}).get(str(home))
    return p if p and p["active"] and p["day"] == w["day"] else None


def available(p, condition):
    # Apartar un bloque para el jornal aceptado, sin prometer el mismo trabajo dos veces.
    reserved = p["accepted"] and not p["paid"]
    return (
        p["units"] > int(reserved) and condition + STEP * reserved < p["target"] - 1e-8
    )


def propose(w, a, options, action):
    if not enabled(w):
        return
    p = current(w, a["home"])
    if p:
        has_goal = any(o.get("metric") == "condition" for o in options)
        if (
            p["units"]
            and not has_goal
            and not any(o["id"] == "MaintainHouseGoal" for o in options)
        ):
            options.append(
                dict(
                    id="MaintainHouseGoal",
                    action="Conservando la vivienda",
                    tier=2,
                    family="productiva",
                    base=0.5,
                    x=a["homeX"],
                    y=a["homeY"],
                )
            )
        if not available(p, w["homes"][p["home"] - 1]["condition"]):
            options[:] = [
                o
                for o in options
                if o.get("metric") != "condition" and o["id"] != "MaintainHouseGoal"
            ]
        for o in options:
            if o.get("metric") == "condition" or o["id"] == "MaintainHouseGoal":
                o["workHome"] = p["home"]
    target = book(w).get("offers", {}).get(a["uid"])
    contract = current(w, target) if target else None
    if (
        contract
        and contract["invite"] == a["uid"]
        and available(contract, w["homes"][contract["home"] - 1]["condition"])
        and not contract["paid"]
    ):
        h = w["homes"][contract["home"] - 1]
        options.append(
            dict(
                id=JOB,
                action=action,
                tier=2,
                family="recursosYHabilidades",
                base=0.55 + 0.15 * (a["cash"] < 8),
                x=h["x"],
                y=h["y"],
                workHome=h["id"],
            )
        )


def accept(w, a, d, o):
    p = current(w, o["workHome"])
    if p and o["id"] == JOB and p["invite"] == a["uid"]:
        if not available(p, w["homes"][p["home"] - 1]["condition"]):
            d["blocked"] = "Encargo ya cubierto"
            return
        p["accepted"] = True
        d["wageCents"] = WAGE
        note(w, p, "Contrato", "Aceptado por BESA, pago al ejecutar", a["uid"])


def execute(w, a, d, o):
    """Retorna True si queda otro bloque del mismo plan para esta tarde."""
    p = current(w, o["workHome"])
    if not p or not enabled(w) or learn.mode(w) != d["learningMode"]:
        d["blocked"] = "Plan suspendido"
        return False
    h = w["homes"][p["home"] - 1]
    paid = o["id"] == JOB
    uid = a["uid"]
    if paid:
        valid = (
            p["invite"] == uid
            and p["accepted"]
            and not p["paid"]
            and p["fund"] >= WAGE
            and a["home"] != h["id"]
        )
    else:
        valid = a["home"] == h["id"] and available(p, h["condition"])
    target = min(p["target"], o.get("target") or p["target"])
    if not valid or not p["units"] or h["condition"] >= target - 1e-8:
        d["blocked"] = "Sin materiales, sin encargo vigente o meta ya cubierta"
        return False
    p["units"] -= 1
    p["blocks"] += 1
    p["contributors"][uid] = p["contributors"].get(uid, 0) + 1
    if paid:
        p["paid"] = True
        p["fund"] -= WAGE
        p["wages"] += WAGE
        a["cash"] += WAGE / 100
        a["earnings"] += WAGE / 100
        d["paidCents"] = WAGE
        event(
            w,
            "jornal privado",
            "Conservación de H" + str(h["id"]),
            a["id"],
            h["id"],
            amount=WAGE / 100,
        )
    before = h["condition"]
    inmuebles.improve(h,STEP)
    d["repairs"] = d.get("repairs", 0) + 1
    d["improvement"] = round(d.get("improvement", 0) + h["condition"] - before, 4)
    note(
        w,
        p,
        "Ejecución",
        "Jornal pagado" if paid else "Trabajo familiar",
        uid,
        WAGE if paid else 0,
    )
    return bool(
        available(p, h["condition"])
        and h["condition"] < target - 1e-8
        and d["minutes"] < d.get("plannedMinutes", 10)
    )


def close(w):
    b = book(w)
    if b.get("day") != w["day"] or b.get("closed") == w["day"]:
        return
    b["closed"] = w["day"]
    workers = {a["id"]: a for a in w["farmers"]}
    for p in b["plans"].values():
        if not p["active"]:
            continue
        h = w["homes"][p["home"] - 1]
        if p["invite"] and not p["paid"]:
            note(
                w,
                p,
                "Sin pago",
                "No terminó el bloque" if p["accepted"] else "Sin aceptación",
                p["invite"],
            )
        if h["condition"] >= p["target"] - 1e-8:
            p["active"] = False
            refund(w, p, [workers[i] for i in h["members"] if i in workers])
            note(w, p, "Cumplida", "Se alcanzó la condición objetivo")
        elif p["units"]:
            note(w, p, "Reprogramar", "Revisar meta y disponibilidad mañana")
        else:
            note(
                w,
                p,
                "Ahorro" if p["fund"] < KIT else "Compra pendiente",
                "Reposición de materiales pendiente",
            )


def report(w, home):
    plans = book(w).get("plans", {})
    return dict(
        family=plans.get(str(home)),
        rows=[
            {
                k: p[k]
                for k in (
                    "home",
                    "owner",
                    "goal",
                    "stage",
                    "fund",
                    "units",
                    "blocks",
                    "wages",
                    "materials",
                    "target",
                    "active",
                )
            }
            for p in plans.values()
        ],
    )
