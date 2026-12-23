"""Flota externa. Un cupo de importación compartido con la plaza y las tiendas."""

from math import atan2, hypot


def enabled(w):
    return "shop" in w and w.get("lab", {}).get("flags", {}).get("vehicles", False)


def pose(w, index):
    town = w.get("town") or {}
    edge = town.get("pitch", 5.6) * town.get("rings", 10) - 1.5
    path = [
        (-edge + 3 * (1 - index), 0),
        (-9.5, 0),
        (-9.5, 6.5),
        (-6 - 2.4 * index, 6.5),
    ]
    t = w["minute"]
    start, end = 900 + 10 * index, 1050 + 10 * (1 - index)
    # Minutos que faltan para entrar o que pasaron desde que salió: el mapa lo dibuja por la carretera.
    wait = max(0, start - t, t - end - 100)
    if t < start:
        status, progress = "En bodega", 0
    elif t < 1010:
        status, progress = "Hacia la plaza", (t - start) / (1010 - start)
    elif t < end:
        status, progress = "En plaza", 1
    else:
        status, progress = (
            ("Regresando" if t < end + 100 else "En bodega"),
            min(1, (t - end) / 100),
        )
        path.reverse()
    lengths = [hypot(x - a, y - b) for (x, y), (a, b) in zip(path, path[1:])]
    left = sum(lengths) * progress
    for ((x, y), (a, b)), length in zip(zip(path, path[1:]), lengths):
        if left <= length + 1e-8:
            return dict(
                x=x + (a - x) * left / length,
                y=y + (b - y) * left / length,
                angle=atan2(b - y, a - x),
                status=status,
                wait=wait,
            )
        left -= length


def advance(w):
    s = w.get("shop", {})
    if not enabled(w):
        s.pop("fleet", None)
        s.pop("dispatch", None)
        return
    # Congelar el despacho al partir. Un recorte de cupo sí rige en el cierre.
    fleet = s.setdefault("fleet", [])
    if s.get("dispatch") != w["day"] or w["minute"] <= 900:
        memory = s.setdefault("motors", {})
        fleet = []
        for i, cap in enumerate((min(100, s["truck"]), max(0, s["truck"] - 100))):
            if cap:
                engine = memory.setdefault(str(i), dict(condition=100, trips=0))
                fleet.append(dict(id=i + 1, day=w["day"], capacity=cap, kg=0, **engine))
        s["fleet"] = fleet
        s["dispatch"] = w["day"]
    for i, v in enumerate(fleet):
        v.update(pose(w, i))


def capacity(w):
    if not enabled(w):
        return w["shop"]["truck"]
    advance(w)
    return min(
        w["shop"]["truck"],
        sum(
            v["capacity"] * min(1, v["condition"] / 75)
            for v in w["shop"]["fleet"]
            if v["status"] == "En plaza"
        ),
    )


def unload(w, kg):
    if not enabled(w):
        return
    s = w["shop"]
    if s.get("delivered") == w["day"]:
        return
    maintenance = w.get("village", {}).get("shifts", {}).get("Transporte", 0) >= 60
    for i, v in enumerate(s["fleet"]):
        if v["status"] != "En plaza":
            continue
        v["kg"] = min(kg, v["capacity"] * min(1, v["condition"] / 75))
        kg -= v["kg"]
        wear = 0.4 + v["kg"] / v["capacity"] + 0.6 * (w["weather"]["rain"] > 10)
        # Servicio preventivo del proveedor incluido en el flete.
        v["trips"] += 1
        service = 20 if v["trips"] % 14 == 0 else 0
        v["condition"] = round(
            min(100, max(40, v["condition"] - wear + maintenance + service)), 3
        )
        s["motors"][str(i)].update(condition=v["condition"], trips=v["trips"])
    s["delivered"] = w["day"]
