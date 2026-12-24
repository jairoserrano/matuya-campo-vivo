"""Jornadas que cruzan medianoche, turnos presenciales y encuentros."""

from collections import defaultdict
from math import hypot

from . import escala, panaderia
from .evidence import profile, stream

# Horario en minutos de la tarde de referencia. 1440 representa medianoche.
SITES = {
    "plaza": (
        "Plaza y comidas",
        5,
        0,
        1080,
        1350,
        4,
        32,
        "Sirviendo comidas",
        "Compartiendo en la plaza",
    ),
    "cafe": (
        "Café y música",
        -5,
        0,
        1160,
        1515,
        4,
        30,
        "Atendiendo el café",
        "Escuchando música",
    ),
    "horno": ("Panadería", -8, 8, 1490, 1770, 4, 15, "Horneando pan", "Comprando pan"),
    "mercado": (
        "Mercado de madrugada",
        -5,
        8,
        1605,
        1800,
        8,
        40,
        "Vendiendo en la madrugada",
        "Mercando temprano",
    ),
    "ronda": ("Ronda nocturna", 1, 5, 1170, 1460, 3, 0, "Vigilando la plaza", ""),
    "relevo": ("Ronda de madrugada", 1, 5, 1430, 1780, 3, 0, "Vigilando la plaza", ""),
}
PUBLIC = {"ronda", "relevo"}
NIGHT_PAY = 0.012  # UM por minuto que la tienda paga en un turno de noche: unos 9.000 COP la hora (D)
LOCAL = {
    "plaza": "Restaurante de la plaza",
    "cafe": "Café bar y música",
    "horno": "Tienda de pan",
    "mercado": "Mercado de madrugada",
}


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("rhythms", False) and "town" in w


def hour(w):
    return w["minute"] + (1440 if w["minute"] < 720 else 0)


def night(w):
    return w["day"] - int(w["minute"] < 720)


def clock(w, a, day):
    uid = a["uid"]
    age = a["age"]
    rng = stream(w, "descanso", uid, day)
    offset = stream(w, "cronotipo", uid).randint(-50, 70) + rng.randint(-16, 16)
    if age < 18:
        bed = (1160 if age < 6 else 1200 if age < 12 else 1250) + offset // 2
        wake = min(
            1815,
            bed + (635 if age < 6 else 590 if age < 12 else 545) + rng.randint(-12, 12),
        )
    else:
        bed = 1260 + offset - 42 * (age >= 60)
        wake = bed + 465 + rng.randint(-20, 27)
    return {"bed": bed, "wake": wake}


def build(w, people, day, previous):
    plans = {u: clock(w, a, day) for u, a in people.items()}
    for h in w["homes"]:
        for a in h["relatives"]:
            plans[a["uid"]] = clock(w, a, day)
    rng = stream(w, "turnos nocturnos", day)
    pool = {}
    for u, a in people.items():
        p = profile(w, a)
        if a["age"] >= 18 and not a.get("absent") and p["ill"] <= w["day"]:
            pool[u] = (p, rng.random())
    from . import tendero
    offered = tendero.night(w, previous, day)
    # Rotación, proximidad y continuidad de la mañana siguiente.
    for k, (name, x, y, start, end, n, _, job, _) in SITES.items():

        def score(u, x=x, y=y, k=k):
            a = people[u]
            p, draw = pool[u]
            distance = hypot(a["homeX"] - x, a["homeY"] - y)
            return (
                previous.get(u, {}).get("staff", False),
                distance * 0.06
                - draw
                - p["duty"]
                - 0.3 * (u in previous and previous[u].get("site") == k),
                u,
            )

        candidates = [
            u
            for u in pool
            if not people[u].get("contract")
            and people[u]["age"] < 66
            and not people[u].get("absent")
            and hypot(people[u]["homeX"] - x, people[u]["homeY"] - y) <= 25
        ]
        for i, u in enumerate(sorted(candidates, key=score)[:offered.get(k, n)]):
            pool.pop(u)
            p = plans[u]
            p.update(
                site=k,
                staff=True,
                start=start - rng.randint(12, 36),
                end=end + rng.randint(0, 12),
                action=job,
                slot=i,
            )
            if start < 1400:
                p["bed"] = p["end"] + 25
                p["wake"] = p["bed"] + rng.randint(435, 480)
            else:
                p["wake"] = p["start"]
                p["bed"] = p["wake"] - rng.randint(400, 450)
    learned = (
        w["lab"]["socialBook"].get("pueblo", {}).get("people", {})
        if w["lab"]["flags"].get("habitos")
        else {}
    )
    norms = (
        w["lab"]["socialBook"].get("pueblo", {}).get("traditions", {})
        if w["lab"]["flags"].get("costumbres")
        else {}
    )

    def influence(a, k):
        return min(
            0.22, 1.5 * norms.get(str(a.get("community")) + "/" + k, {}).get("value", 0)
        )

    weekend = (day - 1) % 7 in (4, 5)
    for k, (name, x, y, start, end, n, limit, _, visit) in SITES.items():
        if not limit:
            continue
        festival = weekend and k in ("plaza", "cafe")

        def priority(u, x=x, y=y, k=k):
            p, draw = pool[u]
            a = people[u]
            return (
                draw
                + influence(a, k)
                + 0.35 * learned.get(u, {}).get("habits", {}).get(k, 0)
                + 0.1 * (learned.get(u, {}).get("suggested") == k)
                - 0.5 * (learned.get(u, {}).get("goal") == "Recuperar sueño")
                + 0.55 * p["social"]
                + 0.25 * p["curiosity"]
                - 0.016 * hypot(a["homeX"] - x, a["homeY"] - y)
                - 0.35 * (previous.get(u, {}).get("site") == k)
            )

        order = sorted(pool, key=priority, reverse=True)
        for i, u in enumerate(order[: limit + 10 * festival]):
            if priority(u) < 0.38:
                break
            pool.pop(u)
            p = plans[u]
            arrival = rng.randint(start + 10, end - 35)
            length = (
                rng.randint(40, 100) if k in ("plaza", "cafe") else rng.randint(22, 53)
            )
            p.update(
                site=k,
                staff=False,
                collective=influence(people[u], k),
                start=arrival - 25,
                end=min(end, arrival + length),
                action=visit,
                slot=i + n,
            )
            if start < 1400:
                p["bed"] = max(p["bed"], p["end"] + 18)
                p["wake"] = max(p["wake"], p["bed"] + 420)
            else:
                p["wake"] = min(p["wake"], p["start"])
                p["bed"] = min(p["bed"], p["wake"] - 425)
    return {"day": day, "plans": plans, "hours": {}, "weekend": weekend}


# La malla de Paths tiene pasos de 0,5 unidades. Los destinos de los
# puestos se mantienen en celdas distintas delante de los tres toldos.
POSTS = {
    "horno": (-8, -7.5, -8.5, -9),
    "mercado": (-4, -6, -4.5, -5.5, -3.5, -6.5, -3, -7),
}
LINES = {
    "horno": (-7.5, -8, -8.5, -9, -7),
    "mercado": (-4, -6, -4.5, -5.5, -3.5, -6.5, -5, -3),
}

# En la variante física la caja solo cuenta el tiempo de atención presencial.
# Esperar en otra fila o llegar desde la calle no equivale a pagar.
CHECKOUT_MINUTES = 3
HANDOVER_MINUTES = 3


def arrival_order(uid, plan):
    return plan.get("joined", float("inf")), plan.get("slot", 0), uid


def since_sale(w, plan):
    """Un rechazo también libera la ventanilla, pero nunca produce recibo."""
    tick = plan.get("purchase", {}).get("tick", plan.get("refused"))
    return None if tick is None else w["tick"] - tick


def lanes_for(w, key, clients, count):
    """Solo el frente de la cola elige caja. No cambiar de lugar a medio pago."""
    if not count or key != "mercado" or not w["lab"]["flags"].get("sinMagia"):
        return {}
    # Dos cajas. Al quedar libre la primera, quien ocupaba la segunda
    # termina allí y la siguiente persona se acerca a la primera.
    front = []
    for uid, plan in clients:
        ago = since_sale(w, plan)
        if ago is not None and ago >= HANDOVER_MINUTES:
            continue
        front.append((uid, plan.get("counter"), ago))
        if len(front) == count:
            break
    lanes = {}
    for uid, desk, ago in front:
        if (desk and desk["lane"] < count and desk["lane"] not in lanes.values()
                and (ago is not None or desk["last"] >= w["tick"] - 1)):
            lanes[uid] = desk["lane"]
    for uid, _, _ in front:
        if uid not in lanes:
            lanes[uid] = next(i for i in range(count) if i not in lanes.values())
    return lanes


def destinations(w, plans, people, t):
    """El orden de llegada manda tanto en la ruta como en la atención."""
    queues = defaultdict(list)
    for u, p in plans.items():
        key = p.get("site")
        if (key not in POSTS or u not in people or people[u].get("absent")
                or p.get("declined") or not p["start"] <= t < p["end"]):
            continue
        queues[key, p["staff"]].append((u, p))
    out = {}
    for (key, staff), members in queues.items():
        columns = POSTS[key] if staff else LINES[key]
        members.sort(key=lambda pair: arrival_order(*pair))
        lanes = {} if staff else lanes_for(w, key, members, 2)
        # Quien acaba de recibir su compra se retira por el lateral.
        rank = 0
        for u, p in members:
            elapsed = since_sale(w, p)
            if elapsed is not None:
                if elapsed >= HANDOVER_MINUTES + 2:
                    continue
                if elapsed >= HANDOVER_MINUTES:
                    x = -8 if key == "horno" else -5
                    if key == "mercado" and p.get("counter"):
                        x = -3 if p["counter"]["lane"] == 0 else -6.5
                    out[u] = (x, 7.5 - .5 * (elapsed - HANDOVER_MINUTES))
                    continue
            row, col = divmod(lanes.get(u, rank), len(columns))
            out[u] = (columns[col], 8.5 if staff else 8 - row * .5)
            rank += 1
    return out


def prepare(w, people):
    if not enabled(w):
        w.pop("night", None)
        return
    t = hour(w)
    if 720 <= t < 960:
        w.pop("night", None)
        return
    book = w["lab"]["socialBook"]
    day = night(w)
    b = book.get("rhythm", {})
    by = {a["uid"]: a for a in people.values()}
    if b.get("day") != day:
        b = book["rhythm"] = build(w, by, day, b.get("plans", {}))
    targets = destinations(w, b["plans"], by, t)
    for u, a in by.items():
        p = b["plans"].get(u)
        if not p or a.get("absent"):
            continue
        sleeping = p["bed"] <= t < p["wake"]
        r = {"sleeping": sleeping, "snack": p.pop("snack", False)}
        if (p.get("site") and p["start"] <= t < p["end"] and not p.get("declined")
                and (p["site"] not in POSTS or u in targets)):
            k = p["site"]
            _, x, y, _, _, _, _, _, _ = SITES[k]
            i = p["slot"]
            if k in PUBLIC:
                x, y = [(-8, 6), (-2, 3), (7, 6), (0, -3)][(i + t // 33) % 4]
            elif k in ("plaza", "cafe"):
                x += (i % 9 - 4) * 0.5
                y = (i // 9 - 2) * 0.36
            else:
                x, y = targets[u]
            r.update(
                company=p.pop("company", False),
                activity=p["action"],
                staff=p["staff"],
                x=x,
                y=y,
                accepted=p.get("accepted", False),
            )
        a["rhythm"] = r


def resident(w, a, row):
    if not enabled(w):
        return
    p = w["lab"]["socialBook"].get("rhythm", {}).get("plans", {}).get(a["uid"])
    if p and 720 <= hour(w) < 960:
        return
    if p:
        row.update(customSleep=True, asleep=p["bed"] <= hour(w) < p["wake"])


def pay(w, a, p):
    public = p["site"] in PUBLIC
    source = w["society"]["state"] if public else w["shop"]
    key = "budget" if public else "cash"
    if public and not source["enabled"]:
        return
    amount = min(max(0, source[key]), 0.015 if public else NIGHT_PAY)
    source[key] -= amount
    if public:
        source["spent"] += amount
    a["cash"] += amount
    a["earnings"] += amount
    p["paid"] = p.get("paid", 0) + amount


def food(w, a, p):
    if p.get("purchase"):
        return "served"
    if not w["lab"]["flags"].get("commerce"):
        return "disabled"
    from . import tendero
    if not tendero.is_open(w):
        return "empty"
    s = w["shop"]
    market = p["site"] == "mercado"
    qty = 0.45 if market else panaderia.KG
    product = next(
        (
            k
            for k in ("corn", "rice", "banana", "yam", "beans")
            if s["stock"].get(k, 0) >= qty and s["prices"].get(k, 0) > 0
        ),
        None,
    )
    if not product:
        return "empty"
    amount = qty * s["prices"][product]
    amount = round(amount if market else escala.served(w, amount * 1.4), 4)
    if amount <= 0:
        return "unpriced"
    if a["cash"] < amount:
        return "funds"
    a["cash"] -= amount
    s["cash"] += amount
    s["stock"][product] -= qty
    if market:
        pantry = w["homes"][a["home"] - 1]["pantry"]
        pantry[product] = pantry.get(product, 0) + qty
    else:
        p["snack"] = True
    p["purchase"] = {
        "product": product,
        "qty": qty,
        "amount": amount,
        "minute": w["minute"],
        "tick": w["tick"],
    }
    return "served"


def pair(w, group):
    from . import bonds

    if not bonds.enabled(w):
        return
    free = [
        (a["uid"], p) for a, p in group if not p.get("partner") and p["minutes"] >= 3
    ]
    stream(w, "tertulia", w["tick"]).shuffle(free)
    profiles = w["lab"]["socialBook"]["people"]
    for (u, p), (v, q) in zip(free[::2], free[1::2]):
        bonds.touch(profiles[u], v, w["day"])
        bonds.touch(profiles[v], u, w["day"])
        p["partner"], q["partner"] = v, u
        from . import tejido

        b = w["lab"]["socialBook"].get("pueblo")
        if b:
            tejido.encounter(w, b, u, v)


def present_at(a, x, y, radius=1.05):
    # Paths permite un puesto contiguo si la celda está ocupada.
    return ("x" not in a or "y" not in a
            or hypot(a["x"] - x, a["y"] - y) <= radius)


def checkout(w, key, buyer, plan, staff, rank):
    """Validar el último tramo y una atención ininterrumpida en la misma caja."""
    x = LINES[key][rank]
    if not w["lab"]["flags"].get("sinMagia"):
        if not present_at(buyer, x, 8, .75):
            return "approaching"
        return None if any(present_at(s, x, 8.5, .75) for s in staff) else "staff"

    def here(person, y, radius):
        return ("x" in person and "y" in person and not person.get("riding")
                and present_at(person, x, y, radius))

    # El mostrador admite una celda lateral de la misma fila. Paths reserva
    # medias unidades y puede haber otro cliente en el centro del frente.
    # No despachar desde la segunda fila, en diagonal o desde otra calle.
    if not here(buyer, 8, .51) or abs(buyer["y"] - 8) > .24:
        return "approaching"
    # Quien saca el pan también puede despacharlo si trabaja a solas.
    host = staff[1 if key == "horno" and len(staff) > 1 else rank]
    if (not here(host, 8.5, .51) or abs(host["y"] - 8.5) > .24
            or abs(host["x"] - buyer["x"]) > .51):
        return "staff"
    now = w["tick"]
    desk = plan.get("counter")
    if (not desk or desk["lane"] != rank or desk["host"] != host["uid"]
            or not now - 1 <= desk["last"] <= now):
        desk = plan["counter"] = dict(lane=rank, host=host["uid"], since=now)
    desk["last"] = now
    if now - desk["since"] < CHECKOUT_MINUTES:
        return "waiting"
    return None


def show_receipt(result, uid, plan):
    """Datos de la operación confirmada, sin copiar la ficha económica del hogar."""
    receipt = plan.get("purchase")
    if not receipt or "counter" not in plan:
        return
    desk = plan["counter"]
    result.setdefault("receipts", {})[uid] = dict(
        lane=desk["lane"], host=desk["host"], tick=receipt["tick"],
        item=receipt.get("item", receipt["product"]), qty=receipt["qty"], amount=receipt["amount"],
    )


def serve(w, b, key, group, t, start, end):
    """Cola presencial. Solo abre una caja por empleado que está en su puesto."""
    order = sorted(group, key=lambda pair: arrival_order(pair[0]["uid"], pair[1]))
    staff = [a for a, p in order if p["staff"]]
    visitors = [(a, p) for a, p in order if not p["staff"]]
    result = {"workers": [a["uid"] for a in staff], "line": [], "orders": {}}
    bread = key == "horno"
    batch = None
    if bread and panaderia.enabled(w):
        # Solo comprometer masa para quienes pueden llegar antes de la
        # siguiente tanda, en vez de hornear para todo el cupo de la noche.
        demand = sum(
            1 for p in b["plans"].values()
            if p.get("site") == key and not p["staff"] and not p.get("declined")
            and not p.get("purchase") and "refused" not in p
            and p.get("start", t) <= t + panaderia.DURATION < p.get("end", end)
        )
        at_oven = any(present_at(a, -8, 8.5, .75) for a in staff)
        batch = panaderia.work(w, at_oven, end - t, demand)
    lanes = min(len(staff), 1 if bread else 2) if key in POSTS else len(visitors)
    positions = lanes_for(w, key, ((a["uid"], p) for a, p in visitors), lanes)
    if positions:
        result["lanes"] = positions
    for a, p in visitors:
        uid = a["uid"]
        ago = since_sale(w, p)
        if ago is not None:
            if key in POSTS and ago < HANDOVER_MINUTES:
                result["line"].append(uid)
            result["orders"][uid] = ("funds" if "refused" in p else
                                      "served" if ago < HANDOVER_MINUTES else "collected")
            show_receipt(result, uid, p)
            continue
        rank = positions.get(uid, len(result["line"]))
        result["line"].append(uid)
        if not w["lab"]["flags"].get("commerce"):
            status = "disabled"
        elif not staff:
            status = "staff"
        elif t < start or t >= end:
            status = "closed"
        elif rank >= lanes:
            status = "waiting"
        elif key in POSTS and (pending := checkout(w, key, a, p, staff, rank)):
            status = pending
        elif p["minutes"] < 3:
            status = "waiting"
        else:
            status = panaderia.sale(w, a, p, batch) if batch is not None else food(w, a, p)
            if status == "funds" and key in POSTS:
                p["refused"] = w["tick"]
            show_receipt(result, uid, p)
            if p.get("purchase") and w["lab"]["flags"].get("locales"):
                p["attendants"] = result["workers"].copy()
        result["orders"][uid] = status
    if batch is not None:
        flour = len(batch["flour"]) + panaderia.units(w["shop"]["stock"].get("corn", 0))
        result["oven"] = dict(phase=panaderia.phase(batch), count=len(batch["tray"]),
                              elapsed=batch["elapsed"], ready=len(batch["bread"]), flour=flour)
    return result


def observe(w):
    if not enabled(w) or 720 <= hour(w) < 960:
        return
    b = w["lab"]["socialBook"]["rhythm"]
    t = hour(w)
    present = defaultdict(list)
    sleeping = 0
    for a in w["farmers"]:
        r = a.pop("rhythm", None)
        p = b["plans"].get(a["uid"])
        if not p:
            continue
        if a["action"] == "Durmiendo":
            p["slept"] = p.get("slept", 0) + 1
            sleeping += 1
        if not r or not r.get("activity"):
            continue
        if r.get("declined"):
            p["declined"] = True
        if r.get("accepted"):
            p["accepted"] = True
        if (a["action"] != r["activity"] or r.get("declined") or a.get("absent")
                or a.get("indoors") or a.get("stranded")):
            continue
        if p["site"] in POSTS and "x" in r and not present_at(a, r["x"], r["y"], 1.5):
            continue
        p.setdefault("arrival", w["minute"])
        p.setdefault("joined", w["tick"])
        p["minutes"] = p.get("minutes", 0) + 1
        present[p["site"]].append((a, p))
    for h in w["homes"]:
        for a in h["relatives"]:
            p = b["plans"].get(a["uid"])
            if p and a.get("action") == "Durmiendo":
                p["slept"] = p.get("slept", 0) + 1
    places = []
    for k, (name, x, y, start, end, *_) in SITES.items():
        group = present[k]
        staff = sum(p["staff"] for a, p in group)
        if k not in PUBLIC and len(group) > 1:
            for a, p in group:
                p["company"] = True
            if t % 15 == 0:
                pair(w, group)
        for a, p in group:
            if p["staff"]:
                pay(w, a, p)
        active = bool(group) or start <= t < end
        service = None
        if k not in PUBLIC and (active or k == "horno" and t == end):
            service = serve(w, b, k, group, t, start, end)
        if active:
            places.append(
                {
                    "key": k,
                    "name": LOCAL.get(k, name)
                    if w["lab"]["flags"].get("locales")
                    else name,
                    "x": x,
                    "y": y,
                    "staff": staff,
                    "visitors": len(group) - staff,
                    **({"service": service} if service is not None else {}),
                }
            )
    w["night"] = {
        "day": b["day"],
        "places": places,
        "sleeping": sleeping,
        "festival": b["weekend"],
    }
    if t % 30 == 0:
        b["hours"][str(t)] = {
            "minute": w["minute"],
            "sleeping": sleeping,
            "staff": sum(x["staff"] for x in places),
            "visitors": sum(x["visitors"] for x in places),
        }


def report(w, uid):
    b = w["lab"].get("socialBook", {}).get("rhythm", {})
    if not enabled(w) or not b:
        return None
    plans = b["plans"]
    rows = [dict(uid=u, **p) for u, p in plans.items() if "site" in p]
    return {
        "day": b["day"],
        "person": plans.get(uid),
        "hours": list(b["hours"].values()),
        "rows": rows,
    }
