"""Movilidad personal y colectivo escolar. Las transacciones ocurren en el servidor."""

from math import hypot
from . import externo, paradero
from .evidence import profile

WEST, EAST, LANE = -22, 17, 6.5
PRICES = {"Moto": 72, "Bicicleta": 18}
CAPACITY = 12


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("mobility", False) and "town" in w


def book(w):
    return w["lab"]["socialBook"].setdefault(
        "mobility", dict(fleet={}, journal=[], journeys=[], external=0)
    )


def note(w, kind, uid, amount, **details):
    b = book(w)
    b["journal"] = [
        dict(
            day=w["day"],
            minute=w["minute"],
            kind=kind,
            uid=uid,
            amount=round(amount, 4),
            **details,
        ),
        *b["journal"][:119],
    ]


def position(trip, t):
    p = max(0, min(1, (t - trip["start"]) / 28))
    return (WEST + (EAST - WEST) * (1 - p if trip["back"] else p), LANE)


def rider(w, a, row):
    if not enabled(w) and not w.get("bus"):
        return
    uid = a["uid"]
    b = book(w)
    if uid in b.get("offers", []):
        row["busOffer"] = True
    trip = w.get("bus")
    if trip and uid in trip["children"]:
        row.update(
            bus=True,
            commuting=True,
            mapX=trip["x"],
            mapY=trip["y"],
            leavingSchool=False,
        )


def outside(w, b, concept, amount):
    """Plata del transporte que se va del pueblo; con signo menos, la que entra."""
    b["external"] += amount
    if amount > 0:
        externo.salida(w, concept, amount)
    else:
        externo.entrada(w, concept, -amount)


def maintain(w, b, by):
    mechanic = w.get("village", {}).get("contracts", {}).get("Mecánica", {}).get("uid")
    worker = by.get(mechanic)
    slots = 3
    for v in sorted(b["fleet"].values(), key=lambda x: x["condition"]):
        a = by.get(v["owner"])
        if not a or a.get("absent"):
            continue
        if v["kind"] == "Moto" and v["fuel"] < 1 and a["cash"] >= 10:
            charge = round((4 - v["fuel"]) * 0.5, 4)
            a["cash"] -= charge
            v["fuel"] = 4
            outside(w, b, "gasolina", charge)
            note(w, "Combustible", a["uid"], charge)
        if (
            slots
            and worker
            and worker != a
            and not worker.get("absent")
            and v["condition"] < 70
            and a["cash"] >= 10
        ):
            slots -= 1
            a["cash"] -= 2
            worker["cash"] += 1.5
            worker["earnings"] += 1.5
            outside(w, b, "repuestos de motos y bicicletas", 0.5)
            v["condition"] = min(100, v["condition"] + 35)
            note(w, "Taller", a["uid"], 2, peer=mechanic)


def prepare(w, people):
    t = w["minute"]
    if not enabled(w) and not w.get("bus"):
        return
    b = book(w)
    by = {a["uid"]: a for a in people.values()}
    if w.get("bus") and (w["bus"]["day"] != w["day"] or t > w["bus"]["start"] + 28):
        paradero.arrive(w, "Colectivo", WEST if w.pop("bus")["back"] else EAST)
    b.pop("offers", None)
    if not enabled(w) and not w.get("bus"):
        return
    if t == 350 and b.get("serviced") != w["day"]:
        maintain(w, b, by)
        b["serviced"] = w["day"]
    here = not paradero.enabled(w) or t not in (390, 720) or paradero.at(w, "Colectivo", WEST if t == 390 else EAST)
    if t in (390, 720) and (w["day"] - 1) % 7 < 5 and here:
        b["offers"] = [
            r["uid"]
            for h in w["homes"]
            for r in h["relatives"]
            if (
                t == 390
                and r.get("departure")
                and hypot(h["x"] - WEST, h["y"] - LANE) <= 7
            )
            or (
                t == 720
                and r.get("attended")
                and r["uid"] in b.get("outbound", [])
                and b.get("outDay") == w["day"]
            )
        ]
    fleet = b["fleet"]
    occupied = {by[u]["home"] for u in fleet if u in by} if t == 350 else set()
    trip = w.get("bus")
    errand = paradero.school_errand(w)
    if trip:
        trip["x"], trip["y"] = position(trip, t)
    for uid, a in by.items():
        if a["age"] < 18 or a.get("absent"):
            continue
        v = fleet.get(uid)
        offer = {}
        if t == 350 and not v and a["home"] not in occupied:
            offer.update(
                shop=True,
                need=hypot(a["homeX"], a["homeY"]),
                skill=profile(w, a)["skill"],
            )
        if v:
            offer.update(vehicle=v["kind"], fuel=v["fuel"], condition=v["condition"])
        if b.get("offers") and not any(
            a.get(k) for k in ("assignment", "careDuty", "outing")
        ):
            east = t == 720
            if hypot(a["x"] - (EAST if east else WEST), a["y"] - LANE) <= 7:
                offer.update(
                    driver=not a.get("contract") or a["contract"] == "Transporte",
                    passenger=(a["homeX"] < -12 if east else a["homeX"] > 8),
                    reserve=8,
                )
        if errand and hypot(a["x"] - EAST, a["y"] - LANE) <= 7 and not any(
            a.get(k) for k in ("assignment", "careDuty", "outing")
        ):
            offer.update(driver=not a.get("contract") or a["contract"] == "Transporte", passenger=False, reserve=8)
        if trip and uid in [trip["driver"], *trip["adults"]]:
            a.update(careDuty=False, houseTask=0, assignment="", outing="")
            offer.update(
                ride="Conduciendo colectivo"
                if uid == trip["driver"]
                else "En colectivo",
                x=trip["x"],
                y=trip["y"],
            )
        if offer:
            a["travel"] = offer


def dispatch(w, b, by, offers):
    t = w["minute"]
    back = t == 720
    if b.get("scheduled") == w["tick"]:
        return
    b["scheduled"] = w["tick"]
    children = [
        (r["uid"], h)
        for h in w["homes"]
        for r in h["relatives"]
        if r.pop("busYes", False) and r["uid"] in b.get("offers", [])
    ]
    drivers = [
        by[u]
        for u, v in offers.items()
        if v.get("volunteer") and not by[u].get("careDuty")
    ]
    gov = w["society"]["state"]
    why = (
        "Sin conductor"
        if not drivers
        else "Sin presupuesto"
        if not gov["enabled"] or gov["budget"] < 0.84
        else ""
    )
    if not children:
        return
    if why:
        note(w, why, None, 0)
        return
    driver = min(
        drivers,
        key=lambda a: (
            a.get("contract") != "Transporte",
            hypot(a["x"] - (EAST if back else WEST), a["y"] - LANE),
            a["id"],
        ),
    )
    uid = driver["uid"]
    selected = children[:CAPACITY]
    adults = [
        u
        for u, v in offers.items()
        if v.get("ticket") and u != uid and by[u]["cash"] >= 8.12
    ][: CAPACITY - len(selected)]
    riders = [u for u, h in selected]
    fares = 0
    for u, h in selected:
        payer = max(
            (by[x] for x in by if by[x]["home"] == h["id"]),
            key=lambda a: a["cash"],
            default=None,
        )
        if payer and payer["cash"] >= 8.04:
            payer["cash"] -= 0.04
            fares += 0.04
            note(w, "Pasaje escolar", u, 0.04, peer=payer["uid"])
    for u in adults:
        by[u]["cash"] -= 0.12
        fares += 0.12
        note(w, "Pasaje", u, 0.12, peer=uid)
    # Salario y suministro de combustible. El municipio cubre la diferencia.
    gov["budget"] += fares - 0.84
    driver["cash"] += 0.60
    driver["earnings"] += 0.60
    outside(w, b, "combustible del bus", 0.24)
    if not back:
        b.update(outbound=riders, outDay=w["day"])
    trip = dict(
        day=w["day"],
        start=t + 1,
        back=back,
        driver=uid,
        adults=adults,
        children=riders,
        fares=round(fares, 2),
        subsidy=round(0.84 - fares, 2),
    )
    b["journeys"] = [trip, *b["journeys"][:29]]
    w["bus"] = dict(trip, x=EAST if back else WEST, y=LANE)
    note(w, "Conducción", uid, 0.60)


def settle(w):
    from . import transito
    if not enabled(w) and not w.get("bus") and "traffic" not in w:
        paradero.refresh(w)
        return
    b = book(w)
    by = {a["uid"]: a for a in w["farmers"]}
    offers = {u: a.pop("travel") for u, a in by.items() if a.get("travel")}
    t = w["minute"]
    if t in (390, 720):
        dispatch(w, b, by, offers)
    elif paradero.school_errand(w):
        paradero.send_school(w, b, by, offers)
    if t == 350:
        reserved = set()
        candidates = [u for u, v in offers.items() if v.get("choice") in PRICES]
        for uid in sorted(candidates, key=lambda u: (-offers[u]["need"], u)):
            a = by[uid]
            kind = offers[uid]["choice"]
            price = PRICES[kind]
            if (
                len(reserved) >= 6
                or a["home"] in reserved
                or a["cash"] < price + 8
                or uid in b["fleet"]
            ):
                continue
            reserved.add(a["home"])
            a["cash"] -= price
            outside(w, b, "motos y bicicletas", price)
            b["fleet"][uid] = dict(
                owner=uid,
                kind=kind,
                price=price,
                day=w["day"],
                fuel=4 if kind == "Moto" else 0,
                condition=100,
                distance=0,
            )
            note(w, kind, uid, price)
    for u, v in offers.items():
        d = v.get("distance", 0)
        if d <= 0 or u not in b["fleet"]:
            continue
        vehicle = b["fleet"][u]
        vehicle["distance"] += d
        vehicle["condition"] = max(0, vehicle["condition"] - 0.012 * d)
        if vehicle["kind"] == "Moto":
            vehicle["fuel"] = max(0, vehicle["fuel"] - 0.02 * d)
        by[u]["riding"] = vehicle["kind"]
    transito.settle(w,by,offers)
    paradero.refresh(w)


def report(w, uid):
    b = w["lab"].get("socialBook", {}).get("mobility", {})
    return dict(
        enabled=enabled(w),
        fleet=list(b.get("fleet", {}).values()),
        journeys=b.get("journeys", []),
        journal=b.get("journal", []),
        external=b.get("external", 0),
        bus=w.get("bus"),
        traffic=w.get("traffic"),
        trafficLog=b.get("trafficLog",[]),
    )


def inherit(w, old, new):
    b = w["lab"].get("socialBook", {}).get("mobility", {})
    fleet = b.get("fleet", {})
    if old in fleet:
        v = fleet.pop(old)
        if new in fleet:
            # Liquidación al proveedor de la segunda unidad.
            value = v["price"] * v["condition"] / 100
            next(a for a in w["farmers"] if a["uid"] == new)["cash"] += value
            outside(w, b, "motos y bicicletas", -value)
            note(w, "Venta heredada", new, value)
        else:
            v["owner"] = new
            fleet[new] = v
