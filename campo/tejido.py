"""Instituciones locales. Los movimientos de dinero transfieren saldos existentes."""

from collections import Counter

from .evidence import stream


def record(w, b, kind, text, *users):
    row = {
        "day": w["day"],
        "minute": w["minute"],
        "kind": kind,
        "text": text,
        "users": list(users),
    }
    b["events"] = [row, *b["events"][:59]]
    b["counts"][kind] = b["counts"].get(kind, 0) + 1
    for uid in users:
        p = b["people"].get(uid)
        if p is not None:
            p["diary"] = [row, *p.get("diary", [])[:5]]


def transfer(src, sk, dst, dk, value):
    value = min(max(0, src[sk]), max(0, value))
    src[sk] -= value
    dst[dk] += value
    return value


def encounter(w, b, u, v):
    flags = w["lab"]["flags"]
    if not flags.get("vecindad") or u not in b["people"] or v not in b["people"]:
        return
    profiles = w["lab"]["socialBook"]["people"]
    p, q = b["people"][u], b["people"][v]
    rng = stream(w, "charla", w["tick"], u, v)
    if rng.random() < 0.04 + 0.12 * (p.get("load", 0) > 60):
        p["reputation"] = max(0, p["reputation"] - 0.06)
        q["reputation"] = max(0, q["reputation"] - 0.03)
        for i, j in ((u, v), (v, u)):
            link = profiles[i]["links"].get(j)
            if link:
                link["strength"] = max(0, link["strength"] - 0.25)
        record(w, b, "Desacuerdo", "Tensión en una conversación", u, v)
    else:
        for i in (p, q):
            i["reputation"] = min(1, i["reputation"] + 0.012)
        if profiles[u]["links"].get(v, {}).get("days", 0) >= 3:
            record(w, b, "Amistad", "Contacto repetido en tres jornadas o más", u, v)
    rumor = p.get("rumor")
    if (
        rumor
        and rumor["expires"] >= w["day"]
        and rumor["hops"] < 3
        and rumor["about"] != v
    ):
        q["rumor"] = {**rumor, "hops": rumor["hops"] + 1}
        record(w, b, "Rumor", "Versión sin verificar sobre un incidente", u, v)
    if flags.get("habitos") and p.get("favorite") and not q.get("favorite"):
        q["suggested"] = p["favorite"]


def justice(w, b, by):
    if not w["lab"]["flags"].get("justicia"):
        return
    for case in b["cases"]:
        if case["status"] != "Abierto" or case["due"] > w["day"]:
            continue
        u, v = case["users"]
        if u not in by or v not in by:
            case["status"] = "Archivado"
            continue
        value = transfer(by[u], "cash", by[v], "cash", case["amount"])
        case.update(
            status="Reparado" if value >= case["amount"] else "Reparación parcial",
            returned=value,
        )
        record(
            w, b, "Mediación", case["status"] + f" · {value:.2f} UM restituidas", u, v
        )


def incident(w, b, by):
    if not w["lab"]["flags"].get("justicia"):
        return
    crowd = [
        a
        for a in by.values()
        if a.get("id")
        and a["age"] >= 18
        and not a.get("indoors")
        and not a.get("absent")
    ]
    guards = sum(a["action"] == "Vigilando la plaza" for a in crowd)
    rng = stream(w, "incidente público", w["tick"])
    if len(crowd) < 3 or rng.random() > 0.18 / (1 + guards):
        return
    rng.shuffle(crowd)
    for a in crowd:
        targets = [
            x
            for x in crowd
            if x["uid"] != a["uid"]
            and x["cash"] > 0.1
            and (x["x"] - a["x"]) ** 2 + (x["y"] - a["y"]) ** 2 < 9
            and x["action"] != "Vigilando la plaza"
        ]
        if not targets or a["action"] == "Vigilando la plaza":
            continue
        victim = targets[0]
        u, v = a["uid"], victim["uid"]
        value = transfer(victim, "cash", a, "cash", 0.45)
        case = {
            "users": [u, v],
            "amount": value,
            "due": w["day"] + 1,
            "status": "Abierto",
            "day": w["day"],
        }
        b["cases"] = [case, *b["cases"][:29]]
        if w["lab"]["flags"].get("vecindad"):
            b["people"][v]["rumor"] = {"about": u, "expires": w["day"] + 3, "hops": 0}
        record(w, b, "Hurto", f"Pérdida registrada de {value:.2f} UM", u, v)
        from .emociones import appraise_home
        appraise_home(w, victim.get("home", 0), "THIEVING", "MONEY", "STRANGER")
        break


def households(w, b, by):
    flags = w["lab"]["flags"]
    if not (flags.get("convivencia") and flags["demography"] and flags["socialLife"]):
        return
    d = w["lab"]["dynamics"]
    ids = {a["id"]: a for a in by.values() if a.get("id")}
    for key, peer in list(d["partners"].items()):
        if int(key) >= peer or peer not in ids or int(key) not in ids:
            continue
        a, c = ids[int(key)], ids[peer]
        p = b["people"][a["uid"]]
        h = w["homes"][a["home"] - 1]
        tension = (
            max(a.get("stress", 0), c.get("stress", 0)) > 60
            or min(a.get("connection", 50), c.get("connection", 50)) < 18
        )
        p["strain"] = max(0, p.get("strain", 0) + (1 if tension else -1))
        if p["strain"] < 7 or "dueDay" in h:
            continue
        if stream(w, "ruptura", key, w["day"]).random() >= 0.04:
            continue
        d["partners"].pop(key, None)
        d["partners"].pop(str(peer), None)
        for x in (a, c):
            x["role"] = "Separado/a"
        p["strain"] = 0
        from . import civil
        civil.fact(w, "separacion", [a["uid"], c["uid"]], a["home"])
        from . import allegados
        allegados.separated(w, a, c)
        record(
            w,
            b,
            "Separación",
            "Fin de unión con residencia compartida",
            a["uid"],
            c["uid"],
        )


def assembly(w, b, by):
    flags = w["lab"]["flags"]
    gov = w["society"]["state"]
    if flags.get("elecciones") and gov["enabled"] and not flags.get("gobierno") and w["day"] >= b.get("nextVote", 0):
        votes = Counter(p["vote"] for p in b["people"].values() if p.get("vote"))
        if votes:
            platform = max(sorted(votes), key=votes.get)
            b.update(platform=platform, votes=dict(votes), nextVote=w["day"] + 28)
            record(w, b, "Elección", platform + f" · {sum(votes.values())} votos")
    adults = [
        a for a in by.values() if a.get("id") and a["age"] >= 18 and not a.get("absent")
    ]
    if not adults:
        return
    if flags.get("cooperativas"):
        for a in adults:
            p = b["people"][a["uid"]]
            if p.get("member") and a["cash"] > 8:
                b["dues"] += transfer(a, "cash", b, "fund", 0.08)
        poor = sorted(
            [
                a
                for a in adults
                if a["cash"] < 5 and b["people"][a["uid"]].get("member")
            ],
            key=lambda x: x["cash"],
        )
        for a in poor[:6]:
            value = transfer(b, "fund", a, "cash", 0.7)
            if value:
                record(w, b, "Auxilio", f"Caja comunitaria · {value:.2f} UM", a["uid"])
    if not (flags.get("elecciones") and gov["enabled"] and b.get("platform")):
        return
    if flags.get("gobierno"):
        return  # El alcalde elegido reparte por partidas (campo/gobierno.py).
    platform = b["platform"]
    if platform == "Cuidados":
        recipients = sorted(adults, key=lambda a: -a.get("careToday", 0))
    elif platform == "Producción":
        recipients = sorted(adults, key=lambda a: (-a.get("titles", 0), a["cash"]))
    else:
        recipients = sorted(adults, key=lambda a: a["cash"])
    for a in recipients[:5]:
        value = transfer(gov, "budget", a, "cash", 0.25)
        gov["spent"] += value
        if value:
            record(w, b, "Subsidio", platform + f" · {value:.2f} UM", a["uid"])


def committees(w, b, by):
    """Juntas de sector. Priorizan hogares con menor conexión social."""
    if not w["lab"]["flags"].get("cooperativas"):
        return
    b["boards"] = []
    for i, g in enumerate(w["society"].get("groups", [])):
        neighbors = [
            a
            for a in by.values()
            if a.get("id") and not a.get("absent") and a["community"] == i
        ]
        reps = [a for a in neighbors if b["people"][a["uid"]].get("delegate")]
        if not reps:
            continue
        chair = max(reps, key=lambda a: b["people"][a["uid"]]["reputation"])
        b["boards"].append(
            {"name": g["name"], "chair": chair["uid"], "seats": len(reps)}
        )
        isolated = [
            a
            for a in neighbors
            if a["uid"] != chair["uid"] and a.get("connection", 50) < 30
        ]
        if isolated and w["lab"]["flags"].get("socialLife"):
            from .bonds import touch

            guest = min(isolated, key=lambda a: a["connection"])
            profiles = w["lab"]["socialBook"]["people"]
            u, v = chair["uid"], guest["uid"]
            touch(profiles[u], v, w["day"])
            touch(profiles[v], u, w["day"])
            record(w, b, "Junta", "Contacto comunitario en " + g["name"], u, v)
