"""Adaptador entre las percepciones BESA y los procesos sociales periódicos."""

from statistics import fmean

from . import bienestar, humans, tejido, emergencia, externo
from .evidence import stream

SWITCHES = (
    "fisiologia",
    "locales",
    "habitos",
    "vecindad",
    "convivencia",
    "justicia",
    "cooperativas",
    "elecciones",
    "regionViva",
    "observatorio",
)


def book(w):
    return w["lab"].get("socialBook", {}).get("pueblo", {})


def init(w):
    b = w["lab"]["socialBook"].setdefault(
        "pueblo",
        {
            "people": {},
            "events": [],
            "counts": {},
            "fund": 0.0,
            "dues": 0.0,
            "cases": [],
            "samples": [],
            "visits": 0,
            "external": 0.0,
            "trade": {},
            "venues": {},
        },
    )
    return b


def person(w, a, h):
    p = {
        "home": h["id"],
        "reputation": 0.5,
        "health": bienestar.initial(),
        "habits": {},
    }
    p["civic"] = round(stream(w, "cívico", a["uid"]).random(), 3)
    return p


def prepare(w):
    if "town" not in w:
        return
    t = w["minute"]
    flags = w["lab"]["flags"]
    b = book(w)
    if t % 15 == 0:
        b = init(w)
        for h in w["homes"]:
            for a in h["relatives"]:
                if a["uid"] not in b["people"]:
                    b["people"][a["uid"]] = person(w, a, h)
        for a in w["farmers"]:
            if a["uid"] not in b["people"]:
                b["people"][a["uid"]] = person(w, a, w["homes"][a["home"] - 1])
    if not b:
        return
    for a in w["farmers"]:
        emergencia.assign(w, a, b)
        perceive(w, a, a, b, flags)


def perceive(w, a, row, b=None, flags=None):
    if b is None:
        b = book(w)
    if not b:
        return
    flags = flags or w["lab"]["flags"]
    p = b["people"].get(a["uid"])
    if not p:
        return
    signals = {}
    if flags.get("fisiologia"):
        h = p["health"]
        signals.update(load=h["alerta"], need=bienestar.offer(w, a, h))
    if flags.get("vecindad"):
        rumor = p.get("rumor", {})
        if rumor.get("expires", 0) >= w["day"]:
            signals["worry"] = True
    if w["minute"] == 1080 and a["age"] >= 18 and not a.get("absent"):
        signals.update(
            ballot=flags.get("elecciones", False) and w["day"] >= b.get("nextVote", 0),
            join=flags.get("cooperativas", False),
            trust=p["reputation"],
            civic=p["civic"],
            organize=stream(w, "junta", a["uid"]).random(),
            carer=a.get("careToday", 0) > 0,
            producer=a.get("titles", 0) > 0,
        )
    emergencia.offer(w, a, b, signals)
    if signals:
        row["signals"] = signals


def commerce(w, b, by):
    if not w["lab"]["flags"].get("locales"):
        return
    r = w["lab"]["socialBook"].get("rhythm", {})
    if not w["lab"]["flags"].get("rhythms") or not r:
        return
    for plan in r["plans"].values():
        receipt = plan.get("purchase")
        if not receipt or plan.get("settled"):
            continue
        plan["settled"] = True
        key = plan["site"]
        hosts = [
            by[u]
            for u, q in r["plans"].items()
            if u in by
            and q.get("staff")
            and q.get("site") == key
            and q.get("minutes")
            and u in plan.get("attendants", [u])
        ]
        venue = b["venues"].setdefault(key, {"sales": 0, "total": 0, "commission": 0})
        venue["sales"] += 1
        venue["total"] += receipt["amount"]
        if hosts:
            a = min(hosts, key=lambda x: x["cash"])
            fee = tejido.transfer(
                w["shop"], "cash", a, "cash", receipt["amount"] * 0.08
            )
            venue["commission"] += fee
            a["earnings"] += fee


def region(w, b, by):
    if not w["lab"]["flags"].get("regionViva"):
        return
    day = w["day"]
    for name in ("Cabecera del valle", "Puerto del río"):
        trade = b["trade"].setdefault(
            name, {"nights": 0, "revenue": 0, "workers": 0, "exports": 0}
        )
        rng = stream(w, "forasteros", day, name)
        hosts = [
            a
            for a in by.values()
            if a.get("id")
            and a["age"] >= 18
            and not a.get("absent")
            and w["homes"][a["home"] - 1].get("level", 1) >= 2
            and b["people"][a["uid"]]["reputation"] >= 0.45
            and a["home"] not in b.get("rooms", [])
        ]
        if (
            hosts
            and w["lab"]["flags"].get("locales")
            and not w["lab"]["flags"].get("closure")
        ):
            rng.shuffle(hosts)
            for a in hosts[: rng.randint(1, 4)]:
                if a["home"] in b["rooms"]:
                    continue
                b["rooms"].append(a["home"])
                a["cash"] += 1.2
                a["earnings"] += 1.2
                trade["nights"] += 1
                trade["revenue"] += 1.2
                b["visits"] += 1
                b["external"] += 1.2
                externo.entrada(w, "hospedaje", 1.2)
                tejido.record(
                    w, b, "Hospedaje", name + " · 1,20 UM de ingreso externo", a["uid"]
                )
        s = w["shop"]
        if w["lab"]["flags"].get("commerce") and not w["lab"]["flags"].get("closure"):
            product = max(s["stock"], key=s["stock"].get)
            qty = min(max(0, s["stock"][product] - 100), rng.randint(1, 5))
            amount = qty * s["prices"].get(product, 0)
            if amount > 0:
                s["cash"] += amount
                externo.entrada(w, "venta a visitantes", amount)
                s["stock"][product] -= qty
                trade["exports"] += qty
                trade["revenue"] += amount
                b["external"] += amount
    for a in by.values():
        b["people"][a["uid"]].pop("destination", None)
        if a.get("id") and a.get("absent"):
            name = list(b["trade"])[a["id"] % 2]
            b["trade"][name]["workers"] += 1
            b["people"][a["uid"]]["destination"] = name


def traditions(w, b, by):
    """Una visita sostenida pesa una sola vez por persona y noche."""
    flags = w["lab"]["flags"]
    if not flags.get("costumbres") or not flags.get("rhythms"):
        return
    rhythm = w["lab"]["socialBook"].get("rhythm", {})
    if rhythm.get("day") != w["day"] - 1 or b.get("lastTradition") == rhythm["day"]:
        return
    b["lastTradition"] = rhythm["day"]
    norms = b.setdefault("traditions", {})
    for sector, g in enumerate(w["society"].get("groups", [])):
        population = [
            a
            for a in by.values()
            if a.get("id")
            and a.get("community") == sector
            and a["age"] >= 18
            and not a.get("absent")
        ]
        if not population:
            continue
        visits = [rhythm["plans"].get(a["uid"], {}) for a in population]
        for site in ("plaza", "cafe", "horno", "mercado"):
            key = f"{sector}/{site}"
            p = norms.setdefault(
                key, {"name": g["name"], "site": site, "value": 0, "history": []}
            )
            n = sum(
                q.get("site") == site
                and not q.get("staff")
                and q.get("minutes", 0) >= 10
                for q in visits
            )
            old = p["value"]
            p["value"] = round(0.75 * old + 0.25 * n / len(visits), 6)
            p["history"] = [
                *p["history"][-13:],
                {
                    "day": rhythm["day"],
                    "visits": n,
                    "population": len(visits),
                    "value": p["value"],
                },
            ]
            if old < 0.05 <= p["value"] or old >= 0.05 > p["value"]:
                tejido.record(
                    w,
                    b,
                    "Costumbre",
                    g["name"]
                    + " · "
                    + site
                    + (" en ascenso" if old < 0.05 else " en descenso"),
                )


def learn(w, b, by):
    if not w["lab"]["flags"].get("habitos") or not w["lab"]["flags"].get("rhythms"):
        return
    for uid, q in w["lab"]["socialBook"].get("rhythm", {}).get("plans", {}).items():
        if not q.get("site") or uid not in by:
            continue
        p = b["people"][uid]
        habits = p["habits"]
        k = q["site"]
        score = (
            1 if q.get("purchase") or q.get("partner") or q.get("paid") else -0.3
        ) - 0.4 * (q.get("slept", 0) < 360)
        habits[k] = round(0.7 * habits.get(k, 0) + 0.3 * score, 3)
        favorite = max(habits, key=habits.get)
        p["favorite"] = favorite if habits[favorite] > 0.15 else None
        p["goal"] = (
            "Recuperar sueño"
            if p["health"]["deuda"] > 80
            else "Volver a " + favorite
            if p["favorite"]
            else "Explorar otra actividad"
        )
        p["episode"] = {
            "day": w["day"],
            "action": q["action"],
            "score": round(score, 2),
            "goal": p["goal"],
        }


def snapshot(w, b, by):
    adults = w["farmers"]
    cash = sorted(max(0, a["cash"]) for a in adults)
    n = len(cash)
    gini = (
        sum((2 * i - n - 1) * x for i, x in enumerate(cash, 1)) / (n * sum(cash))
        if sum(cash)
        else 0
    )
    current = [b["people"][u] for u in by]
    return {
        "day": w["day"],
        "minute": w["minute"],
        "people": len(by),
        "workers": n,
        "load": round(fmean(p["health"]["alerta"] for p in current), 2),
        "debt": round(fmean(p["health"]["deuda"] for p in current), 2),
        "stress": round(fmean(a.get("stress", 0) for a in adults), 2),
        "isolated": sum(a.get("connection", 50) < 22 for a in adults),
        "absent": sum(bool(a.get("absent")) for a in adults),
        "sleeping": sum(
            a.get("action") in ("Durmiendo", "Siesta") for a in by.values()
        ),
        "members": sum(bool(p.get("member")) for p in current),
        "adults": sum(a["age"] >= 18 for a in by.values()),
        "delegates": sum(bool(p.get("delegate")) for p in current),
        "gini": round(gini, 4),
        "effects": b.get("effects", 0),
        "fund": round(b["fund"], 3),
        "external": round(b["external"], 3),
    }


def after(w):
    if "town" not in w:
        return
    b = book(w)
    if not b:
        return
    t = w["minute"]
    social = w["lab"]["socialBook"]
    social["fieldActions"] = social.get("fieldActions", 0) + sum(
        bool(a.get("effect")) for a in w["farmers"]
    )
    if t % 15:
        for a in w["farmers"]:
            a.pop("signals", None)
        return
    by = humans.registry(w)
    flags = w["lab"]["flags"]
    for uid in list(b["people"]):
        if uid not in by:
            del b["people"][uid]
    for uid, a in by.items():
        p = b["people"][uid]
        signals = a.pop("signals", {}) or {}
        if t == 930 and signals.get("assembly"):
            emergencia.memory(p).update(chosen=signals.get("chosen"),score=round(signals["willingness"],3))
        if t == 1080:
            p["delegate"] = signals.get("delegate", False)
            p["member"] = signals.get("member", False)
            if w["day"] >= b.get("nextVote", 0):
                p["vote"] = signals.get("vote")
        if a.get("id"):
            p["home"] = a["home"]
        if flags.get("fisiologia"):
            h = w["homes"][p["home"] - 1]
            bienestar.update(w, a, h, p["health"])
            p["load"] = p["health"]["alerta"]
    from .vecinos import exchange

    exchange(w, b)
    emergencia.advance(w, b, by)
    commerce(w, b, by)
    if t == 1080:
        tejido.assembly(w, b, by)
        tejido.committees(w, b, by)
        b["rooms"] = []
        region(w, b, by)
    if t == 720:
        traditions(w, b, by)
        learn(w, b, by)
        tejido.households(w, b, by)
        tejido.justice(w, b, by)
    if t in (1260, 1380, 60, 180):
        tejido.incident(w, b, by)
    if t % 60 == 0 and flags.get("observatorio") and w["farmers"]:
        b["effects"] = social["fieldActions"]
        b["samples"] = [*b["samples"][-167:], snapshot(w, b, by)]
    if t % 60 == 0:
        social["fieldActions"] = 0


def report(w, uid):
    b = book(w)
    if not b:
        return None
    p = b["people"].get(uid)
    groups = []
    for index, g in enumerate(w["society"].get("groups", [])):
        members = [
            x
            for x in b["people"].values()
            if w["homes"][x["home"] - 1].get("side") == index
        ]
        if members:
            groups.append(
                {
                    "name": g["name"],
                    "people": len(members),
                    "load": round(fmean(x.get("load", 0) for x in members), 2),
                    "members": sum(bool(x.get("member")) for x in members),
                }
            )
    return dict(
        groups=groups,
        **{k: v for k, v in b.items() if k not in ("people", "rooms", "landUse")},
        person=p,
        family=[
            {"uid": u, "load": x.get("load", 0), "member": x.get("member", False)}
            for u, x in b["people"].items()
            if p and p["home"] == x["home"]
        ],
    )
