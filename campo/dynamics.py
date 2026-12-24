"""Extensiones optativas para el laboratorio. Ninguna muta una partida clásica."""

from pathlib import Path
import json
from itertools import accumulate
from statistics import median
from . import community, families, land, perception, rural, trading
from . import lifecourse, inmuebles, vivienda, empresas
from .evidence import event, profile, stream

ECV = json.loads(Path(__file__).with_name("ecv.json").read_text())
SITES = [(x, y) for y in (15, -15, 18, -18, 21, -21) for x in (-25, 25)]
# Ampliar por pares al norte y al sur, dentro de la ronda de cultivos.
SITES += [(sign*x, y) for x in range(2,26,3) for y in (25,-25) for sign in (-1,1)]


def setup(w):
    l = w["lab"]
    for key in ("demography", "relations"):
        l["flags"].setdefault(key, False)
    if "dynamics" in l:
        d = l["dynamics"]
        if d["calibrated"] and not d.get("ageVersion"):
            assign_ages(w)
            event(w, "edades", "Corrección de brechas generacionales")
        return
    l["dynamics"] = dict(
        origin={},
        partners={},
        swaps=[],
        tensions={},
        influence={},
        ecv=ECV,
        calibrated=False,
        births=0,
        deaths=0,
        weddings=0,
        up=0,
        down=0,
        low=0,
        days=0,
    )
    d = l["dynamics"]
    for a in w["farmers"]:
        d["origin"][str(a["id"])] = a["home"]
    for h in w["homes"]:
        adults = [
            i
            for i in h["members"]
            if next(a for a in w["farmers"] if a["id"] == i)["role"] in ("Papá", "Mamá")
        ]
        if len(adults) == 2:
            for u, v in (adults, adults[::-1]):
                d["partners"][str(u)] = v


def balance(w):
    """Intercambia la residencia de hogares completos sin transferir patrimonio."""
    l = w["lab"]
    d = l["dynamics"]
    if d["swaps"] or any(z.get("tenant") for z in w["plots"]):
        raise ValueError("Usa una copia sin ajuste ni arriendos")
    people = {a["id"]: a for a in w["farmers"]}

    def titles(h):
        return sum(people[i]["titles"] for i in h["members"])

    def money(h):
        return sum(people[i]["cash"] for i in h["members"]) / max(1, len(h["members"]))

    pairs = []
    for district in sorted(set(h["district"] for h in w["homes"])):
        homes = [h for h in w["homes"] if h["district"] == district]
        ruralhomes = [h for h in homes if h["rural"]]
        if any(titles(h) for h in ruralhomes):
            continue
        candidates = [
            (a, b)
            for a in ruralhomes
            if a["members"]
            for b in homes
            if not b["rural"] and titles(b)
        ]
        if candidates:
            pairs.append(
                min(
                    candidates,
                    key=lambda ab: (
                        abs(len(ab[0]["members"]) - len(ab[1]["members"])),
                        abs(money(ab[0]) - money(ab[1])),
                        ab[1]["id"],
                    ),
                )
            )
    if not pairs:
        raise ValueError("No hay distritos elegibles")
    for a, b in pairs:
        for k in ("x", "y", "rural", "segment"):
            a[k], b[k] = b[k], a[k]
        for h in (a, b):
            for i in h["members"]:
                if people[i].get("indoors"):
                    people[i].update(x=h["x"], y=h["y"])
        d["swaps"].append([a["id"], b["id"]])
        event(
            w,
            "residencia",
            f"H{a['id']} y H{b['id']} intercambian ubicación",
            home=b["id"],
        )
    families.refresh(w)
    for p in l["people"].values():
        p["contacts"] = []
    perception.connect(w)
    w["townRevision"] = w.get("townRevision", 0) + 1


def ages(w):
    d = w["lab"]["dynamics"]
    if d["calibrated"]:
        raise ValueError("Perfil de edades ya aplicado")

    assign_ages(w)
    event(w, "edades", "Edades sintéticas ajustadas por grupos ECV 2025")


def assign_ages(w):
    # Asignar primero hijos, después padres con límites familiares y finalmente abuelos.
    band = [(18, 29), (30, 44), (45, 59), (60, 79)]
    people = w["farmers"]
    slots = [
        band[sum((j + 0.5) / len(people) > x for x in accumulate(ECV["weights"]))]
        for j in range(len(people))
    ]
    homes = {
        h["id"]: h["relatives"] + [a for a in people if a["home"] == h["id"]]
        for h in w["homes"]
    }

    def relatives(a, prefix):
        return [r for r in homes[a["home"]] if r["role"].startswith(prefix)]

    def limits(a):
        if a["role"].startswith("Abuel"):
            return max(
                60,
                16
                + max(
                    (
                        ages.get(p.get("id"), p["age"])
                        for p in relatives(a, ("Papá", "Mamá"))
                    ),
                    default=0,
                ),
            ), 99
        if a["role"] not in ("Papá", "Mamá"):
            return 18, 79
        youngest = max(
            18,
            16
            + max(
                (ages.get(r.get("id"), r["age"]) for r in relatives(a, "Hij")),
                default=0,
            ),
        )
        oldest = min(
            [79]
            + [r["age"] - 16 if "id" not in r else 63 for r in relatives(a, "Abuel")]
        )
        return youngest, oldest

    ages = {}

    def place(a):
        lo, hi = limits(a)
        for j, (x, y) in enumerate(slots):
            if max(x, lo) <= min(y, hi):
                slots.pop(j)
                ages[a["id"]] = stream(w, "age", a["id"]).randint(
                    max(x, lo), min(y, hi)
                )
                return
        raise ValueError("Perfil de edades incompatible con las generaciones")

    for a in people:
        if a["role"].startswith("Hij"):
            place(a)
    middle = [a for a in people if not a["role"].startswith(("Hij", "Abuel"))]
    for a in sorted(
        middle, key=lambda a: (limits(a)[0], limits(a)[1], a["home"], a["id"])
    ):
        place(a)
    for a in people:
        if a["role"].startswith("Abuel"):
            place(a)
    for a in people:
        a["age"] = ages[a["id"]]
    lifecourse.setup(w)
    w["lab"]["dynamics"].update(calibrated=True, ageVersion=2)


def refresh(w):
    from .society import Society

    Society().members(w)
    land.refresh(w)
    families.refresh(w)
    families.census(w)
    rural.setup(w)
    community.setup(w)
    trading.setup(w)
    perception.connect(w)


def death(w, a, cause="vejez"):
    h = w["homes"][a["home"] - 1]
    heirs = [b for b in w["farmers"] if b["home"] == a["home"] and b != a]
    if not heirs:
        return False
    d = w["lab"]["dynamics"]
    u = a["id"]
    partner = d["partners"].pop(str(u), 0)
    if partner:
        d["partners"].pop(str(partner), None)
    heir = min(heirs, key=lambda b: (b["id"] != partner, b["id"]))
    for z in w["plots"]:
        if z["owner"] == u:
            z.update(owner=heir["id"], listed=False)
        if z["tenant"] == u:
            z.update(tenant=0, leaseEnd=0)
    for b in heirs:
        b["cash"] += a["cash"] / len(heirs)
    heir["labor"] = [i + j for i, j in zip(heir["labor"], a["labor"])]
    w["land"]["revision"] += 1
    if u in w["land"]["investors"]:
        w["land"]["investors"].remove(u)
    lifecourse.milestone(
        w, a, h["id"], "fallecimiento", f"{a['uid']} · {a['age']} años"
    )
    from .memoria import grief
    grief(w,h,a["uid"])
    from . import cementerio
    cementerio.died(w, a, h, cause)
    from . import civil
    civil.died(w, a, h["id"], cause)
    due=w.get("village",{}).get("due",{})
    if a["uid"] in due:
        due[heir["uid"]] = due.get(heir["uid"],0)+due.pop(a["uid"])
    vivienda.inherit(w,a["uid"],heir["uid"])
    empresas.inherit(w,a["uid"],heir["uid"])
    from . import movilidad
    movilidad.inherit(w,a["uid"],heir["uid"])
    w["farmers"].remove(a)
    w["life"]["people"].pop(str(u), None)
    d["deaths"] += 1
    event(
        w,
        "herencia",
        f"C{u} falleció · títulos a C{heir['id']} · saldo repartido entre {len(heirs)}",
        u,
        h["id"],
        amount=a["cash"],
        peer=heir["id"],
    )
    refresh(w)
    return True


def wedding(w, a, b):
    d = w["lab"]["dynamics"]
    from . import allegados
    crowded = allegados.full(d)
    if (
        (crowded and not allegados.enabled(w))
        or a["district"] != b["district"]
        or a["home"] == b["home"]
    ):
        return False
    if any(
        str(p["id"]) in d["partners"]
        or p["age"] < 18
        or p.get("absent")
        for p in (a, b)
    ):
        return False
    if not allegados.someone_stays(w, a, b):
        return False
    if d["origin"].get(str(a["id"]), a["home"]) == d["origin"].get(
        str(b["id"]), b["home"]
    ):
        return False
    if {a["uid"], *a.get("parents", [])} & {b["uid"], *b.get("parents", [])}:
        return False
    if crowded:
        place = allegados.agreed(w, a, b)
        if not place:
            return False
        h = allegados.move(w, *place)
        return married(w, a, b, h["id"], f"C{a['id']} y C{b['id']} se casan y viven con la familia en H{h['id']}")
    x, y = SITES[allegados.used(d)]
    n = len(w["homes"]) + 1
    h = dict(
        id=n,
        x=x,
        y=y,
        rural=False,
        side=a["community"],
        district=a["district"],
        name=f"Familia · H{n}",
        relatives=[],
        provided=0,
        yesterday=None,
        shared=0,
        level=1,
        rota=0,
        relief=0,
        offered=0,
        waterOK=True,
        segment=0 if y > 0 else 2,
        channel="Plaza",
        debt=0,
        overdue=0,
        receivable=0,
        reserveDays=2,
    )
    v = w.get("village",{})
    if v and w["lab"]["flags"].get("infrastructure"):
        inmuebles.occupy(v,allegados.used(d),h)
        if h.get("unfinished") and not h.get("newUnit") and vivienda.enabled(w):
            h["privateUntil"]=w["day"]+3
    w["homes"].append(h)
    for p in (a, b):
        d["origin"].setdefault(str(p["id"]), p["home"])
        p["home"] = n
    return married(w, a, b, n, f"C{a['id']} y C{b['id']} forman H{n}")


def married(w, a, b, n, text):
    d = w["lab"]["dynamics"]
    for p, q in [(a, b), (b, a)]:
        d["partners"][str(p["id"])] = q["id"]
        p["role"] = "Cónyuge"
    d["weddings"] += 1
    w["townRevision"] = w.get("townRevision", 0) + 1
    event(
        w,
        "matrimonio",
        text,
        agent=a["id"],
        peer=b["id"],
        home=n,
    )
    from . import civil
    civil.fact(w, "matrimonio", [a["uid"], b["uid"]], n)
    refresh(w)
    if w["lab"].get("titlesInitialized"):
        vivienda.register(w)
    return True


def birth(w, h):
    h["relatives"].append(
        dict(
            role=stream(w, "baby", h["id"], w["day"]).choice(["Hijo", "Hija"]),
            age=0,
            school=0,
            missed=0,
            attended=None,
        )
    )
    baby = h["relatives"][-1]
    lifecourse.identity(w, baby, True)
    baby.update(
        parents=h.pop(
            "expectedParents",
            [
                a["uid"]
                for a in w["farmers"]
                if a["home"] == h["id"]
                and str(a["id"]) in w["lab"]["dynamics"]["partners"]
            ],
        ),
        skill=0,
    )
    h.pop("dueDay", None)
    h["lastBirth"] = w["day"]
    h["target"] = sum(map(families.needs, h["relatives"]))
    w["lab"]["dynamics"]["births"] += 1
    from . import civil
    civil.born(w, baby, h["id"])
    lifecourse.milestone(
        w,
        baby,
        h["id"],
        "nacimiento",
        f"{baby['uid']} · {baby['category']} · H{h['id']}",
    )
    for a in w["farmers"]:
        if a["uid"] in baby["parents"]:
            event(w, "parentalidad", f"Nació {baby['uid']}", a["id"], a["home"])


def population(w):
    from . import allegados
    d = w["lab"]["dynamics"]
    day = w["day"]
    for a in w["farmers"][:]:
        if (
            a["age"] >= 60
            and stream(w, "mortality", day, a["id"]).random()
            < min(0.25, 0.015 * 1.09 ** (a["age"] - 60)) / 365
        ):
            death(w, a)
    for h in w["homes"]:
        for r in h["relatives"][:]:
            if (
                r["age"] >= 60
                and stream(w, "elder", day, h["id"], r["role"]).random()
                < min(0.25, 0.015 * 1.09 ** (r["age"] - 60)) / 365
            ):
                from .memoria import grief
                grief(w,h,r["uid"])
                from . import cementerio
                cementerio.died(w, r, h, "vejez")
                from . import civil
                civil.died(w, r, h["id"], "vejez")
                h["relatives"].remove(r)
                d["deaths"] += 1
                lifecourse.milestone(w, r, h["id"], "fallecimiento", r["role"])
            elif r["age"] >= 18 and r["role"].startswith("Hij"):
                h["relatives"].remove(r)
                w["serial"] += 1
                a = dict(
                    id=w["serial"],
                    x=h["x"],
                    y=h["y"],
                    home=h["id"],
                    community=h["side"],
                    district=h["district"],
                    cash=0,
                    role=r["role"],
                    age=r["age"],
                    goal=-1,
                    careToday=0,
                    careTotal=0,
                    careDuty=False,
                )
                a.update(
                    {
                        k: r[k]
                        for k in (
                            "energy",
                            "hunger",
                            "connection",
                            "uid",
                            "sex",
                            "birthday",
                            "parents",
                            "school",
                            "missed",
                            "path",
                        )
                        if k in r
                    }
                )
                lifecourse.identity(w, a)
                w["farmers"].append(a)
                d["origin"][str(a["id"])] = h["id"]
                event(
                    w,
                    "incorporación",
                    "Agente BESA adquiere capacidades adultas",
                    a["id"],
                    h["id"],
                )
                refresh(w)
                p = profile(w, a)
                p["skill"] = r.get("skill", 0)
                bio = w["lab"].get("socialBook", {}).get("people", {}).get(a["uid"])
                if bio and w["lab"]["flags"].get("socialLife"):
                    p.update(social=bio["social"], curiosity=bio["curiosity"])
                    p["job"] = {
                        "Estudios": "Comercio",
                        "Oficio": "Taller",
                        "Aprendizaje agrícola": "Transporte",
                    }.get(a.get("path"), p["job"])
                p["memories"] = [
                    dict(
                        day=day,
                        minute=0,
                        kind="infancia",
                        text=f"{a.get('school', 0)} días de escuela · {a.get('path', 'Transición')}",
                    )
                ]
        h["target"] = sum(map(families.needs, h["relatives"]))
        adults = [
            a
            for a in w["farmers"]
            if a["home"] == h["id"] and d["partners"].get(str(a["id"])) in h["members"]
        ]
        if h.get("dueDay", day + 1) <= day:
            from . import salud
            if salud.birth(w, h):
                birth(w, h)
            else:
                h.pop("dueDay", None)
                parents = h.pop("expectedParents", None) or []
                h["lastBirth"] = day
                if h.get("allegados"):
                    for a in adults:
                        if a["uid"] in parents:
                            a["lostBirth"] = day
        for n, pair in enumerate(allegados.pairs(w, h, adults)):
            if (
                len(pair) == 2
                and "dueDay" not in h
                and any(a["sex"] == "F" and 20 <= a["age"] < 43 for a in pair)
                and any(a["sex"] == "M" for a in pair)
                and day - allegados.last_birth(w, h, pair) >= 730
                and stream(w, "birth", day, h["id"], *([n] if n else [])).random() < 0.09 / 365
            ):
                h.update(dueDay=day + 280, expectedParents=[a["uid"] for a in pair])
                for a in pair:
                    event(
                        w,
                        "gestación",
                        f"Se espera un nacimiento el día {day + 280}",
                        a["id"],
                        h["id"],
                    )
    if day % 7 == 0 and not w["lab"]["flags"].get("socialLife"):
        pool = [
            a
            for a in w["farmers"]
            if 18 <= a["age"] <= 45 and str(a["id"]) not in d["partners"]
        ]
        for a in pool:
            if stream(w, "union", day, a["id"]).random() > 0.003:
                continue
            for b in pool:
                if b["id"] in profile(w, a)["contacts"] and wedding(w, a, b):
                    return


def feedback(w, recipient, source, false):
    l = w["lab"]
    if not l["flags"].get("relations"):
        return
    d = l["dynamics"]
    key = f"{recipient}-{source}"
    if not false:
        d["influence"][str(source)] = d["influence"].get(str(source), 0) + 1
    if false:
        d["tensions"][key] = w["day"]
        event(
            w,
            "conflicto",
            f"C{recipient} cuestiona a C{source}",
            int(recipient),
            peer=int(source),
        )
    elif key in d["tensions"]:
        del d["tensions"][key]
        event(
            w,
            "reconciliación",
            f"C{recipient} recupera confianza en C{source}",
            int(recipient),
            peer=int(source),
        )


def reconcile(w):
    l = w["lab"]
    d = l["dynamics"]
    people = {a["id"]: a for a in w["farmers"]}
    for k, day in list(d["tensions"].items()):
        u, v = map(int, k.split("-"))
        if u not in people or v not in people:
            del d["tensions"][k]
            continue
        if w["day"] - day < 2:
            continue
        a, b = people[u], people[v]
        if (
            abs(a["x"] - b["x"]) + abs(a["y"] - b["y"]) < 4
            and not a.get("absent")
            and not b.get("absent")
        ):
            l["trust"][k] = min(0.95, l["trust"].get(k, 0.4) + 0.09)
            del d["tensions"][k]
            event(w, "reconciliación", f"C{u} conversa con C{v}", u, a["home"], peer=v)


def ledger(w):
    d = w["lab"]["dynamics"]
    people = {a["id"]: a for a in w["farmers"]}
    rows = []
    for h in w["homes"]:
        n = len(h["members"]) + len(h["relatives"])
        net = sum(people[i]["cash"] for i in h["members"]) + h["receivable"] - h["debt"]
        rows.append((h, net / max(1, n)))
    values = sorted(x for _, x in rows)
    line = 0.6 * median(values)
    assets = {h["id"]: 0 for h in w["homes"]}
    for z in w["plots"]:
        if z["owner"] in people:
            assets[people[z["owner"]]["home"]] += (
                w["land"]["price"] + int(z["fenced"]) * w["land"]["fencePrice"]
            )
    business = empresas.equity(w)
    for uid,v in w["lab"].get("socialBook",{}).get("mobility",{}).get("fleet",{}).items():
        business[uid]+=v["price"]*v["condition"]/100
    residential = vivienda.equity(w,{a["uid"]:a for a in people.values()}) if (w["lab"].get("titlesInitialized") or vivienda.enabled(w)) else None
    for h, x in rows:
        # Mantener comparable la serie de capital productivo y mejoras.
        improvements = 25 * (h["level"] - 1)
        h["capital"] = assets[h["id"]] + improvements
        housing = w["lab"].get("socialBook", {}).get("housing", {})
        funds = housing.get("plans", {}).get(str(h["id"]), {}).get("fund", 0)
        value = inmuebles.value(h) if w["lab"]["flags"].get("infrastructure") else improvements
        if residential is not None:
            value=residential[h["id"]]/100
        h["worth"] = (assets[h["id"]] + sum(business[people[i]["uid"]] for i in h["members"]) + value + funds / 100
                      + x * max(1, len(h["members"]) + len(h["relatives"])))
    wealth = sorted(h["worth"] for h in w["homes"])
    total = sum(wealth)
    d["share"] = (
        sum(wealth[-max(1, round(len(wealth) / 5)) :]) / total if total > 0 else None
    )
    d.update(line=line, low=0, up=0, down=0, days=d["days"] + 1)
    for h, x in rows:
        rank = sum(v < x for v in values) + 0.5 * values.count(x)
        q = min(5, 1 + int(5 * rank / len(rows)))
        old = h.get("quintile", q)
        d["up"] += q > old
        d["down"] += q < old
        d["low"] += x < line
        h.update(
            quintile=q,
            net=x,
            lowDays=h.get("lowDays", 0) + int(x < line),
            streak=(h.get("streak", 0) + 1 if x < line else 0),
            lastQuintile=old,
        )
        if q != old:
            event(w, "movilidad", f"H{h['id']} · Q{old} → Q{q}", home=h["id"], amount=x)


def encounter(w, a, b):
    """Vínculos dirigidos por interacción en días distintos, con memoria limitada."""
    if a["home"] == b["home"] or abs(a["x"] - b["x"]) + abs(a["y"] - b["y"]) > 4:
        return
    p = profile(w, a)
    ties = p.setdefault("ties", {})
    key = str(b["id"])
    if key not in ties and len(ties) >= 12:
        del ties[min(ties, key=lambda k: (ties[k]["days"], ties[k]["last"]))]
    bond = ties.setdefault(key, dict(days=0, last=-1))
    if bond["last"] == w["day"]:
        return
    if w["day"] - bond["last"] > 30:
        bond["days"] = 0
    bond.update(days=bond["days"] + 1, last=w["day"])
    if bond["days"] == 3:
        event(
            w,
            "amistad",
            f"C{a['id']} y C{key} coincidieron en tres jornadas",
            a["id"],
            a["home"],
            peer=b["id"],
        )
    if bond["days"] >= 3 and f"{a['id']}-{key}" not in w["lab"]["dynamics"]["tensions"]:
        if b["id"] in p["contacts"]:
            p["contacts"].remove(b["id"])
        p["contacts"].insert(0, b["id"])
        del p["contacts"][14:]
