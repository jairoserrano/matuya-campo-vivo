"""Agendas de hogares, relevo, oficios, salud, cultura y movilidad temporal."""

from math import hypot
from .evidence import profile, stream, event
from .trading import wallet, pay
from . import externo, selva, tendero, salud

JOBS = {"Comercio": (-6, 8), "Transporte": (21.5, 0), "Taller": (-22, -10)}
FESTS = [
    ("Feria de semillas", 9, 8),
    ("Fiesta del pueblo", 0, 4),
    ("Torneo de fútbol", -13, -15),
    ("Encuentro de saberes", 16, 9),
]


def setup(w):
    w["lab"].update(
        favors={}, calendar={}, remittances=0, generations=0, healthDays=0, workIncome=0
    )
    for h in w["homes"]:
        h.update(level=1, rota=0, relief=0, offered=0, waterOK=True)
    for a in w["farmers"]:
        p = profile(w, a)
        person = w["life"]["people"][str(a["id"])]
        # Mantener las preferencias que difieren de la inicial del escenario clásico.
        if person["choice"] == ("faith", "secular", "free")[(a["id"] - 1) % 3]:
            person["choice"] = (
                "faith"
                if p["tradition"] > 0.67
                else "secular"
                if p["social"] > 0.43
                else "free"
            )


def build(w, c):
    n = c.get("value")
    if type(n) != int or not 1 <= n <= len(w["homes"]):
        raise ValueError("Hogar inválido")
    h = w["homes"][n - 1]
    members = [a for a in w["farmers"] if a["home"] == n]
    if h.get("buildPlan") or h.get("unfinished"):
        raise ValueError("Hay una obra en curso")
    if "deed" in h and not any(a["uid"] == h["deed"]["owner"] for a in members):
        raise ValueError("Se requiere un titular residente")
    if h["level"] >= 2 or wallet(members) < 25:
        raise ValueError("Se requiere una vivienda básica y 25 UM")
    pay(members, 25)
    w["society"]["groups"][h["side"]]["cash"] += 25
    h["level"] = 2
    w["townRevision"] = w.get("townRevision", 0) + 1
    event(w, "vivienda", f"H{n} amplió su vivienda y su despensa", home=n, amount=25)


def day(w, people):
    l = w["lab"]
    flags = l["flags"]
    d = w["day"]
    t = w["minute"]
    if t == 0 or not l["calendar"]:
        title, x, y = FESTS[((d - 1) // 7) % len(FESTS)]
        l["calendar"] = dict(
            day=d,
            name=title if d % 7 == 6 else "Domingo" if d % 7 == 0 else "Día de trabajo",
            x=x,
            y=y,
        )
        for h in w["homes"]:
            for r in h["relatives"]:
                if r["age"] >= 18 and "path" not in r and r["role"].startswith("Hij"):
                    r["path"] = stream(w, "graduate", h["id"], d).choice(
                        ["Aprendizaje agrícola", "Estudios", "Oficio"]
                    )
                    l["generations"] += 1
                    event(w, "mayoría de edad", r["path"], home=h["id"])
        for a in people.values():
            p = profile(w, a)
            p.update(shift=0, plan="", planned=0)
            if p["away"] == d:
                p["away"] = 0
                if p.pop("apprenticeship", False):
                    p["skill"] = min(1, p["skill"] + 0.06)
                    event(
                        w,
                        "oficio regional",
                        "Regreso con experiencia en taller",
                        a["id"],
                        a["home"],
                    )
                event(w, "retorno", "Regresó al hogar", a["id"], a["home"])
            elif p["away"] > d:
                a["cash"] += 3
                a["earnings"] += 3
                l["remittances"] += 3
                externo.entrada(w, "remesa", 3)
                event(
                    w,
                    "remesa",
                    "Trabajo fuera del pueblo",
                    a["id"],
                    a["home"],
                    amount=3,
                )
            if (
                flags["households"]
                and not salud.enabled(w)  # con `saludReal` cada enfermedad tiene causa
                and not a["absent"]
                and not p["ill"] > d
                and stream(w, "health", d, a["id"]).random()
                < 0.006 + (0.012 if not w["homes"][a["home"] - 1]["waterOK"] else 0)
            ):
                p["ill"] = d + 2
                w["life"]["people"][str(a["id"])]["due"] = d
                event(
                    w,
                    "salud",
                    "Reposo temporal y solicitud de consulta",
                    a["id"],
                    a["home"],
                )
    if t == 330 and flags["culture"]:
        for h in w["homes"]:
            for r in h["relatives"]:
                if "path" not in r:
                    continue
                r["days"] = r.get("days", 0) + 1
                if r["path"] == "Oficio" and d % 7 in (1, 2, 3, 4, 5) and h["members"]:
                    a = people[h["members"][0]]
                    a["cash"] += 2
                    a["earnings"] += 2
                    l["workIncome"] += 2
                    externo.entrada(w, "oficio de familiar fuera", 2)
                    event(
                        w,
                        "oficio",
                        "Ingreso de familiar adulto",
                        home=h["id"],
                        amount=2,
                    )
                elif r["path"] == "Aprendizaje agrícola" and h["members"]:
                    p = profile(w, people[h["members"][0]])
                    p["skill"] = min(1, p["skill"] + 0.001)
                elif r["path"] == "Estudios" and d % 7 in (1, 2, 3, 4, 5):
                    r["studyDays"] = r.get("studyDays", 0) + 1
    if t == 330 and flags["migration"] and d % 7 == 1:
        for h in w["homes"]:
            available = [
                people[i]
                for i in h["members"]
                if not people[i]["absent"] and profile(w, people[i])["ill"] <= d
            ]
            if len(available) < 2 or wallet(available) > 25:
                continue
            eligible = [
                a
                for a in available
                if not a["titles"]
                and profile(w, a)["attachment"] < 0.28
                and 18 <= a["age"] < 55
            ]
            if eligible:
                a = eligible[0]
                if selva.enabled(w):
                    selva.leave(w, a, 7, "Trabajo temporal durante 7 días")
                    continue
                profile(w, a)["away"] = d + 7
                a["absent"] = True
                event(w, "viaje", "Trabajo temporal durante 7 días", a["id"], h["id"])
    if (
        t == 330
        and d % 7 == 2
        and flags.get("regionalSkills")
        and flags["workshops"]
        and not flags["closure"]
    ):
        # Una plaza semanal de intercambio. Se conserva al menos otro adulto en casa.
        options = []
        for a in people.values():
            p = profile(w, a)
            if (
                a["age"] >= 18
                and not a["absent"]
                and not a.get("contract")
                and not a["titles"]
                and not a.get("employer")
                and not a.get("careDuty")
                and p["ill"] <= d
                and p["curiosity"] > 0.6
                and p["skill"] < 0.5
                and p.get("nextTrip", 0) <= d
                and any(
                    i != a["id"]
                    and i in people
                    and people[i]["age"] >= 18
                    and not people[i]["absent"]
                    for i in w["homes"][a["home"] - 1]["members"]
                )
            ):
                options.append(a)
        if options:
            a = max(
                options,
                key=lambda x: profile(w, x)["curiosity"] - profile(w, x)["skill"],
            )
            if selva.enabled(w):
                selva.leave(w, a, 4, "Aprendizaje regional de cuatro días", apprenticeship=True, nextTrip=d + 56)
            else:
                profile(w, a).update(away=d + 4, apprenticeship=True, nextTrip=d + 56)
                a["absent"] = True
                event(w, "viaje", "Aprendizaje regional de cuatro días", a["id"], a["home"])
    if t == 361 and flags["households"]:
        for a in people.values():
            p = profile(w, a)
            if (
                not a["titles"]
                and not a.get("rents")
                and not a["employer"]
                and not a.get("contract")
                and not a["absent"]
                and p["ill"] <= d
                and not tendero.discouraged(w, p)
                and not (
                    flags.get("socialLife")
                    and a["uid"] in l["socialBook"]["staff"].values()
                )
                and (
                    p["ambition"] > 0.53
                    or (
                        flags["initiatives"]
                        and p.get("goal") in ("Aprender un oficio", "Asegurar ingresos")
                    )
                )
                and not any(
                    s["worker"] == a["id"] and s["day"] == d
                    for s in l.get("shifts", [])
                    if flags["workshops"]
                )
            ):
                p["plan"] = p["job"]
                p["dest"] = JOBS[p["job"]]
                p["planned"] = d
    if t == 840 and flags["culture"]:
        for a in people.values():
            p = profile(w, a)
            if d % 7 == 6 and p["social"] > 0.42 and a.get("energy", 90) > 25:
                cal = l["calendar"]
                p.update(
                    plan=cal["name"],
                    dest=[
                        cal["x"] + p["social"] * 3 - 1.5,
                        cal["y"] + p["risk"] * 1.5 - 1,
                    ],
                    planned=d,
                )


def negotiate(w, people):
    """Un bloque estable por hogar. La aceptación se reevalúa si alguien falta."""
    l = w["lab"]
    t = w["minute"]
    if not l["flags"]["households"] or not (360 <= t < 720 or 840 <= t < 1080):
        return
    assigned = set()
    for a in people.values():
        a["careDuty"] = False
    for h in w["homes"]:
        if h["provided"] >= h["target"] or not h["members"]:
            continue

        def can(a):
            return (
                a["id"] not in assigned
                and not a["absent"]
                and profile(w, a)["ill"] <= w["day"]
                and a.get("energy", 90) > 18
            )

        current = people.get(h["rota"])
        if current and can(current) and h.get("until", 0) > w["tick"]:
            pick = current
        else:
            pool = [people[i] for i in h["members"] if can(people[i])]

            def cost(a):
                p = profile(w, a)
                return (
                    a["careToday"]
                    + a["domesticToday"]
                    + p["hours"] * 0.015
                    + 70 * bool(a["employer"])
                    + 35 * bool(a["titles"])
                    + a.get("stress", 15)
                    + (25 if a["cash"] < 4 and a["employer"] else 0)
                    - 15 * p["skill"]
                    - 50 * p["duty"]
                    + 0.5 * hypot(a["x"] - h["x"], a["y"] - h["y"])
                )

            pick = min(pool, key=cost, default=None)
            if not pick or cost(pick) > 135:
                peers = {
                    j
                    for i in h["members"]
                    for j in profile(w, people[i])["contacts"]
                    if j in people
                }
                options = []
                for j in sorted(peers):
                    b = people[j]
                    host = w["homes"][b["home"] - 1]
                    if (
                        not can(b)
                        or host == h
                        or b["employer"]
                        or host["provided"] < host["target"]
                    ):
                        continue
                    debt = l["favors"].get(f"{b['home']}-{h['id']}", 0)
                    if debt > 0 or profile(w, b)["solidarity"] > 0.68:
                        options.append((cost(b) - min(120, debt), j))
                if options:
                    pick = people[min(options)[1]]
            if not pick:
                h["rota"] = 0
                continue
            h.update(rota=pick["id"], until=w["tick"] + 120)
            reason = (
                "Relevo vecinal"
                if pick["home"] != h["id"]
                else "Reparto según disponibilidad, carga y compromisos"
            )
            event(
                w,
                "acuerdo",
                reason
                + f" · H{h['id']} · {len(pool)} disponibles en casa · coste individual {cost(pick):.1f} · turno hasta 120 min",
                pick["id"],
                h["id"],
            )
        pick["careDuty"] = True
        assigned.add(pick["id"])
        if pick["home"] != h["id"]:
            pick.update(helpHome=h["id"], helpX=h["x"], helpY=h["y"])


def assign(w, people):
    l = w["lab"]
    d = w["day"]
    t = w["minute"]
    for a in people.values():
        p = profile(w, a)
        if a["absent"]:
            a.update(outing="", houseTask=0, careDuty=False)
            continue
        if p["ill"] > d and 360 <= t < 1080 and a["outing"] != "En consulta":
            a.update(assignment="Reposo", careDuty=False, houseTask=0)
            continue
        if a["assignment"] or p["planned"] != d or a["careDuty"] or a["houseTask"]:
            continue
        job = p["plan"] in JOBS
        if (
            job and l["flags"]["households"] and 420 <= t < 720 and not a["outing"]
        ) or (
            not job
            and l["flags"]["culture"]
            and 840 <= t < 1020
            and a["outing"] != "En formación"
        ):
            a.update(assignment=p["plan"], destX=p["dest"][0], destY=p["dest"][1])


def account(w):
    l = w["lab"]
    for a in w["farmers"]:
        p = profile(w, a)
        h = a["home"]
        act = a["action"]
        if act in ("Cuidando", "Cocinando", "En la huerta"):
            p["hours"] += 1
        if act == "Cuidando" and a.get("helpHome"):
            dest = a["helpHome"]
            p["help"] += 1
            w["homes"][dest - 1]["relief"] += 1
            debt = f"{h}-{dest}"
            owed = f"{dest}-{h}"
            if l["favors"].get(debt, 0) > 0:
                l["favors"][debt] -= 1
            else:
                l["favors"][owed] = l["favors"].get(owed, 0) + 1
        if act == "En formación" or act in (
            "Feria de semillas",
            "Encuentro de saberes",
        ):
            p["skill"] = min(1, p["skill"] + 0.0003)
        if act == "En reposo":
            l["healthDays"] += 1
        if act in JOBS:
            p["shift"] += 1
            if p["shift"] == 1 and not tendero.hires(w, a, act):
                p.update(plan="", planned=0)  # no hay trabajo: se devuelve
            elif p["shift"] == 90:
                amount = round(3 + p["skill"], 2)
                if externo.enabled(w):
                    # Sin magia: paga la tienda con su caja; si no alcanza, queda impago.
                    amount = externo.pagar(w, w["shop"], "cash", amount, a, act, h)
                    l["workIncome"] += amount
                    event(w, "oficio", act + " · pago de la tienda", a["id"], h, amount=amount)
                else:
                    a["cash"] += amount
                    a["earnings"] += amount
                    l["workIncome"] += amount
                    event(w, "oficio", act + " · pago externo", a["id"], h, amount=amount)
