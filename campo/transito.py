"""Servicios de pasajeros, estacionamiento y respuesta vial sobre el mundo persistente."""

from math import hypot, sin
from . import movilidad, auxilio, paradero, transporte
from .evidence import stream
from .territorio import service

LANE = 6.5
# Origen, destino y modalidad. El mototaxi admite una sola plaza.
STOPS = (-22, -6, 17)
BAYS = [x + 0.62 * i for x in STOPS for i in (-1.5, -0.5, 0.5, 1.5)]
TIMES = {
    480: (-22, -6),
    540: (17, -6),
    630: (-6, 17),
    780: (-6, -22),
    870: (-22, -6),
    990: (17, -6),
    1080: (-6, -22),
    1140: (-6, 17),
}
MEDICAL = ("Medicina", "Enfermería", "Auxiliar de cuidado")


def active(w):
    return movilidad.enabled(w) and w["lab"]["flags"].get("traffic", False)


def state(w):
    return w.setdefault("traffic", dict(cars=[], alerts=[], parked=[], wait=0))


def record(w, kind, uid, **data):
    b = movilidad.book(w)
    row = dict(
        day=w["day"], minute=w["minute"], tick=w["tick"], kind=kind, uid=uid, **data
    )
    b["trafficLog"] = [row, *b.get("trafficLog", [])[:119]]


def crew(s):
    return {u for car in s["cars"] for u in [car["driver"], *car["passengers"]]} | {
        u for r in s["alerts"] for u in (r["uid"], r.get("medic")) if u
    }


def route(w):
    t = w["minute"]
    real = paradero.enabled(w)
    if t in TIMES and (not real or paradero.at(w, "Bus", TIMES[t][0])):
        return ("Bus", *TIMES[t])
    if real and t % paradero.TRY == 0 and t % 15:
        end = paradero.errand(w)
        if end is not None:
            return ("Bus", paradero.state(w)["Bus"]["stop"], end, "vacío")
    if 450 <= t <= 1170 and t % 15 == 0 and t not in (720, 735):
        return ("Mototaxi",)
    return ()


def obstacles(w, *, upcoming=False):
    """Huellas actuales o próximas, sin avanzar el transporte."""
    if not active(w):
        return []
    rows = []
    for i, v in enumerate(w.get("shop", {}).get("fleet", [])):
        if upcoming:
            v = transporte.pose({**w, "minute": w["minute"] + 1}, i)
        if v["status"] != "En bodega":
            vertical = abs(sin(v["angle"])) > 0.5
            rows.append([v["x"], v["y"], 0.48 if vertical else 1, 1 if vertical else 0.48])
    bus = w.get("bus")
    if not upcoming and bus:
        rows.append([bus["x"], LANE, 1.4, 0.5])
    if upcoming:
        # Los alumnos salen juntos. Reservar la zona de embarque antes de
        # asignar las posiciones exteriores y anticipar los dos pasos que
        # requiere salir del centro del carril hasta el andén.
        t = w["minute"]
        if not bus and t in (390, 720):
            m = w["lab"].get("socialBook", {}).get("mobility", {})
            if m.get("offers"):
                bus = {"start": t + 1, "back": t == 720}
        if bus:
            start = max(bus["start"], t)
            for minute in range(t + 1, min(start + 2, bus["start"] + 28) + 1):
                x, y = movilidad.position(bus, minute)
                rows.append([x, y, 1.4, 0.5])
    s = w.get("traffic", {})
    for c in s.get("cars", []):
        x = c["x"]
        if upcoming:
            if c.get("arrived"):
                continue
            x += planned_step(c, s, w["tick"] + 1, w["weather"]["rain"] > 10) or 0
        rows.append([x, LANE, 1.38 if c["kind"] == "Bus" else 0.52, 0.42])
    rows.extend(paradero.parked(w, upcoming))
    if upcoming:
        # El conductor ocupa su propia celda en Paths. Avisar de la barrida
        # que falta, hasta el último punto confirmado de la ruta prevista.
        for r in s.get("alerts", []):
            trip = r.get("ambulance") or {}
            if trip.get("phase") != "driving":
                continue
            i = trip["index"]
            path = trip["route"][i : i + 4]
            for (x, y), (u, v) in zip(path, path[1:]):
                rows.append([u, v, 0.6 if y == v else 0.32, 0.32 if y == v else 0.6])
    return rows


def claim(a, **attributes):
    a.update(careDuty=False, houseTask=0, assignment="", outing="")
    a.setdefault("travel", {}).update(attributes)


def offer(w, by, b, s):
    line = route(w)
    if not line or w["lab"]["flags"].get("closure"):
        return
    busy = crew(s)
    if b.get("visitDay") != w["day"]:
        b.update(visitDay=w["day"], visitors=[])
    for uid, a in by.items():
        if (
            uid in busy
            or a["age"] < 18
            or any(a.get(k) for k in ("absent", "careDuty", "assignment", "outing"))
        ):
            continue
        start = min(STOPS, key=lambda x: abs(x - a["x"]))
        if hypot(a["x"] - start, a["y"] - LANE) > 7 or (
            len(line) > 1 and start != line[1]
        ):
            continue
        end = -6 if start != -6 else (-22 if a["homeX"] < -6 else 17)
        if len(line) > 1:
            end = line[2]
        returning = abs(a["homeX"] - end) + 4 < abs(a["homeX"] - start)
        v = b["fleet"].get(uid)
        taxi = line[0] == "Mototaxi"
        private = bool(
            v
            and v["kind"] == "Moto"
            and v["fuel"] >= 0.5
            and v["condition"] >= 35
            and hypot(v.get("px", a["x"]) - start, v.get("py", a["y"]) - LANE) <= 7
        )
        allowed = a.get("contract") in (None, "", "Transporte") and (
            not taxi or private
        )
        # El agente resuelve si acepta la tarifa y si quiere ofrecer transporte.
        a.setdefault("travel", {}).update(
            line=line[0],
            origin=start,
            stop=end,
            returning=returning,
            driver=allowed,
            passenger=len(line) < 4
            and not private
            and (returning or end == -6 and uid not in b["visitors"]),
            reserve=8,
        )


def dispatch(w, b, s, by, offers):
    line = route(w)
    if not line or b.get("lastRoute") == w["tick"]:
        return
    b["lastRoute"] = w["tick"]
    gov = w["society"]["state"]
    taxi = line[0] == "Mototaxi"
    empty = len(line) > 3
    busy = crew(s)
    for start in STOPS:
        group = [
            u
            for u, o in offers.items()
            if o.get("line") == line[0]
            and o["origin"] == start
            and u in by
            and u not in busy
            and not by[u].get("careDuty")
        ]
        drivers = [u for u in group if offers[u].get("volunteer")]
        if not drivers:
            continue
        driver = min(
            drivers,
            key=lambda u: (
                by[u].get("contract") != "Transporte",
                offers[u].get("ticket", False),
                by[u]["id"],
            ),
        )
        end = offers[driver]["stop"]
        fare = 0.38 if taxi else 0.12
        pool = [
            u
            for u in group
            if u != driver
            and offers[u].get("ticket")
            and offers[u]["stop"] == end
            and by[u]["cash"] >= 8 + fare
        ]
        if not pool and not empty:
            continue
        if any(
            abs(c["x"] - start) < 3 or (c["end"] - c["start"]) * (end - start) < 0
            for c in s["cars"]
        ):
            continue
        if not taxi and (
            not gov["enabled"]
            or gov["budget"] < 0.84
            or any(c["kind"] == "Bus" for c in s["cars"])
        ):
            continue
        passengers = sorted(pool, key=lambda u: (by[u]["energy"], u))[
            : 1 if taxi else 10
        ]
        total = round(fare * len(passengers), 2)
        for u in passengers:
            by[u]["cash"] -= fare
            if end == -6:
                b.setdefault("visitors", []).append(u)
        if taxi:
            pay = total
            v = b["fleet"][driver]
            v.pop("bay", None)
            v.pop("px", None)
            v.pop("py", None)
        else:
            pay = 0.6
            gov["budget"] += total - 0.84
            movilidad.outside(w, b, "combustible del bus", 0.24)
        by[driver]["cash"] += pay
        by[driver]["earnings"] += pay
        c = dict(
            driver=driver,
            passengers=passengers,
            kind=line[0],
            start=start,
            end=end,
            x=start,
            y=LANE,
            depart=w["tick"],
            wait=0,
            fare=total,
            **({"empty": True} if empty else {}),
        )
        s["cars"].append(c)
        busy.update([driver, *passengers])
        record(
            w,
            "Traslado vacío" if empty else c["kind"],
            driver,
            passengers=passengers,
            start=start,
            end=end,
            amount=total,
        )


def planned_step(c, s, tick, rain):
    """El peatón y el vehículo consultan las mismas reglas de circulación."""
    taxi = c["kind"] == "Mototaxi"
    speed = (1.55 if taxi else 1.2) * (0.7 if rain else 1)
    delta = c["end"] - c["x"]
    step = min(speed, abs(delta)) * (1 if delta > 0 else -1)
    nx = c["x"] + step
    # Cruces semaforizados y separación longitudinal por sentido.
    red = (
        any(min(c["x"], nx) < k <= max(c["x"], nx) for k in (-9.5, 0, 9.5))
        and tick % 8 < 3
    )
    slow = any(
        other != c
        and (other["end"] - other["start"]) * delta > 0
        and (other["x"] - c["x"]) * delta > 0
        and abs(other["x"] - nx) < 2.5
        for other in s["cars"]
    )
    if (
        red
        or slow
        or any(abs(r["y"] - LANE) < 1 and abs(r["x"] - nx) < 2 for r in s["alerts"])
    ):
        return None
    return step


def advance(w, by, b, s):
    rain = w["weather"]["rain"] > 10
    for c in s["cars"][:]:
        if c.get("arrived"):
            s["cars"].remove(c)
            continue
        taxi = c["kind"] == "Mototaxi"
        step = planned_step(c, s, w["tick"], rain)
        if step is None:
            c["wait"] += 1
            s["wait"] += 1
        else:
            c["x"] += step
            if taxi:
                v = b["fleet"][c["driver"]]
                v["fuel"] = max(0, v["fuel"] - 0.02 * abs(step))
                v["distance"] += abs(step)
                v["condition"] = max(0, v["condition"] - 0.012 * abs(step))
        for uid in [c["driver"], *c["passengers"]]:
            if uid in by:
                claim(
                    by[uid],
                    ride=("Conduciendo " if uid == c["driver"] else "En ") + c["kind"],
                    x=c["x"],
                    y=LANE,
                )
        if abs(c["end"] - c["x"]) < 1e-6:
            c["arrived"] = True
            if taxi:
                b["fleet"][c["driver"]].update(px=c["x"], py=LANE)
            else:
                paradero.arrive(w, "Bus", c["end"])
            record(
                w,
                "Llegada",
                c["driver"],
                passengers=c["passengers"],
                wait=c["wait"],
                duration=w["tick"] - c["depart"],
            )


def incident(w, a, v, d, draw):
    factor = (1.8 if w["weather"]["rain"] > 10 else 1) * (
        1 + (100 - v["condition"]) / 100
    )
    factor *= 1 + max(0, 80 - service(w, "Vía norte")) / 80
    chance = min(0.05, 0.00008 * d * factor * (1.4 if v["kind"] == "Moto" else 1))
    if draw >= chance:
        return
    s = state(w)
    if a["uid"] in crew(s):
        return
    if auxilio.enabled(w):
        # Sin despacho omnisciente: gravedad, percepción y avisos (docs/03_especificacion_auxilio.md).
        auxilio.accident(w, a, v, s, chance, draw, record)
        return
    uid = a["uid"]
    v["condition"] = max(0, v["condition"] - 12)
    a["stress"] = min(100, a["stress"] + 12)
    a["energy"] = max(0, a["energy"] - 10)
    a.pop("riding", None)
    s["alerts"].append(
        dict(uid=uid, x=a["x"], y=a["y"], since=w["tick"], medic=None, care=0)
    )
    record(
        w,
        "Accidente",
        uid,
        risk=round(chance, 7),
        draw=round(draw, 7),
        x=a["x"],
        y=a["y"],
    )


def rescue_barriers(w):
    """Las señales de obras y el solar vallado solo cierran la calzada del despacho."""
    if not w.get("lab", {}).get("flags", {}).get("infrastructure"):
        return []
    tasks = w.get("village", {}).get("tasks", {})
    rows = [[t["x"], t["y"], .64, .1] for t in tasks.values()]
    build = tasks.get("Construcción")
    if build and not build.get("occupant") and not build.get("work"):
        # El cerco aparece al asignar el solar. El muro ya entra en Paths
        # al empezar la obra (inmuebles.obstacles).
        rows.append([build["x"], build["y"] + 1.5, 1, .85])
    return rows


def rescue(w, by, s):
    contracts = w.get("village", {}).get("contracts", {})
    for r in s["alerts"][:]:
        uid = r["uid"]
        elapsed = w["tick"] - r["since"]
        if uid not in by or elapsed >= 90 or r["care"] >= 5:
            helped = r["care"] >= 5
            if uid in by:
                if helped:
                    by[uid]["energy"] = min(100, by[uid]["energy"] + 5)
                else:
                    p = w["lab"]["people"][str(by[uid]["id"])]
                    p["ill"] = max(p["ill"], w["day"] + 2)
            record(
                w,
                "Atención completada" if helped else "Sin atención",
                uid,
                peer=r["medic"],
                duration=elapsed,
            )
            s["alerts"].remove(r)
            continue
        claim(by[uid], ride="Esperando auxilio", x=r["x"], y=r["y"])
        med = by.get(r["medic"])
        if not med or med.get("absent"):
            r.pop("ambulance", None)
            reserved = crew(s)
            pool = [
                by[c["uid"]]
                for k, c in contracts.items()
                if k in MEDICAL
                and c["uid"] in by
                and c["uid"] not in reserved
                and not by[c["uid"]].get("absent")
                and not by[c["uid"]].get("careDuty")
                and not by[c["uid"]].get("travel", {}).get("ride")
            ]
            if not pool:
                r["medic"] = None
                continue
            med = min(pool, key=lambda a: hypot(a["x"] - r["x"], a["y"] - r["y"]))
            r["medic"] = med["uid"]
            record(w, "Despacho sanitario", uid, peer=med["uid"])
        claim(
            med, rescue=True, x=r["x"], y=r["y"],
            ambulance=r.get("ambulance"), barriers=rescue_barriers(w),
        )


def prepare(w, people):
    if not active(w) and "traffic" not in w:
        return
    s = state(w)
    b = movilidad.book(w)
    by = {a["uid"]: a for a in people.values()}
    advance(w, by, b, s)
    if auxilio.enabled(w):
        auxilio.prepare(w, by, s)
    else:
        rescue(w, by, s)
    if not active(w):
        s["parked"] = []
        for v in b["fleet"].values():
            v.pop("px", None)
            v.pop("py", None)
            v.pop("bay", None)
        return
    for uid, v in b["fleet"].items():
        if uid in by and "px" in v and not by[uid].get("absent"):
            by[uid].setdefault("travel", {}).update(parked=True, px=v["px"], py=v["py"])
    if w["minute"] in TIMES and paradero.enabled(w) and not paradero.at(w, "Bus", TIMES[w["minute"]][0]):
        movilidad.note(w, "Sin bus", None, 0)  # el viaje no sale: el bus está en otro paradero o en camino
    offer(w, by, b, s)


def settle(w, by, offers):
    if not active(w) and "traffic" not in w:
        return
    b = movilidad.book(w)
    s = state(w)
    if auxilio.enabled(w):
        auxilio.settle(w, by, s)
    for r in [] if auxilio.enabled(w) else s["alerts"]:
        a = by.get(r["medic"])
        trip = offers.get(r["medic"], {}).get("ambulance")
        if trip is not None:
            r["ambulance"] = trip
        if (
            a
            and a.get("action") == "Atendiendo accidente"
            and hypot(a["x"] - r["x"], a["y"] - r["y"]) <= 1.5
        ):
            r["care"] += 1
    if not active(w):
        return
    dispatch(w, b, s, by, offers)
    s["parked"] = []
    busy = crew(s)
    taken = {v["bay"] for v in b["fleet"].values() if "bay" in v}
    for uid, v in b["fleet"].items():
        a = by.get(uid)
        if not a or uid in busy:
            continue
        d = offers.get(uid, {}).get("distance", 0)
        if d > 0 or "px" not in v:
            v.pop("bay", None)
            v.update(px=a["x"], py=a["y"])
        if d > 0:
            incident(w, a, v, d, stream(w, "accidente", uid, w["tick"]).random())
        elif not a.get("absent"):
            if "bay" not in v and abs(v["py"] - 5.53) < 1.3:
                slots = [
                    (hypot(v["px"] - x, v["py"] - 5.53), i, x)
                    for i, x in enumerate(BAYS)
                    if i not in taken
                ]
                if slots and min(slots)[0] <= 1.3:
                    _, i, x = min(slots)
                    taken.add(i)
                    v.update(bay=i, px=x, py=5.53)
            s["parked"].append(
                dict(uid=uid, kind=v["kind"], x=v["px"], y=v["py"], bay=v.get("bay"))
            )
