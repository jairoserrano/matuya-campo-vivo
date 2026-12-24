"""Desarrollo social experimental. La identidad uid sobrevive a los cambios de rol."""

from collections import defaultdict
from math import hypot
from .evidence import event, profile, stream
from . import dynamics, humans, municipal, allegados

JOBS = {
    "Docencia": (municipal.TEACH, 17, 8.5),
    **{job: (action, 0, 5.5) for job, (action, _) in municipal.SANITATION.items()},
    "Promoción de salud": ("Orientando en salud", -16, 11),
    "Asistencia agrícola": ("Asesorando cultivos", 9, 8),
}
PATHS = ("Estudios", "Oficio", "Aprendizaje agrícola")


def limit(n):
    return round(max(0.0, min(1.0, n)), 4)


def enabled(w):
    return w["lab"]["flags"].get("socialLife", False)


def setup(w):
    l = w["lab"]
    book = l.setdefault("socialBook", dict(people={}, pending=[], staff={}, counts={}))
    by = humans.registry(w)
    for u in list(book["people"]):
        if u not in by:
            del book["people"][u]
    for u, a in by.items():
        if u in book["people"]:
            continue
        p = profile(w, a) if a.get("id") else {}
        rng = stream(w, "persona", u)
        book["people"][u] = dict(
            security=0.5,
            social=p.get("social", round(rng.uniform(0.15, 0.85), 3)),
            curiosity=p.get("curiosity", round(rng.uniform(0.15, 0.85), 3)),
            links={},
            carers={},
            memory=[],
            mood="Calma",
            schoolScore=0,
            lessons=0,
        )
    return book


def note(w, a, b, kind, msg, home, detail=None):
    event(w, kind, msg, a.get("id", 0), home, peer=b.get("id", 0) if b else 0)
    row = w["lab"]["outbox"][-1]
    row.update(uid=a["uid"], resident=b["uid"] if b else None)
    if detail:
        row["dialogue"] = detail
    book = w["lab"]["socialBook"]
    for person in (a, b):
        if not person:
            continue
        p = book["people"][person["uid"]]
        if kind in ("vocación", "convivencia") or (
            detail and detail.get("kind") in ("noviazgo", "hogar", "clase", "asesoría")
        ):
            p["landmarks"] = [
                dict(day=w["day"], kind=kind, text=msg),
                *p.get("landmarks", [])[:11],
            ]
        p["memory"] = [
            dict(day=w["day"], minute=w["minute"], kind=kind, text=msg),
            *p["memory"][:7],
        ]


def staff(w, people):
    book = setup(w)
    d = w["day"]
    if book.get("staffVersion") == 2 and book.get("until", 0) > d and all(u in people for u in book["staff"].values()):
        return
    pool = [
        a
        for a in people.values()
        if a.get("id")
        and not a.get("contract")
        and a["age"] >= 18
        and not a.get("absent")
        and profile(w, a)["ill"] <= d
    ]
    book.update(staff={}, until=d + 7, staffVersion=2)
    for index, (job, trait) in enumerate(
        zip(JOBS, ("curiosity", "duty", "resilience", "solidarity", "skill"))
    ):
        if not pool:
            break

        def score(a):
            p = profile(w, a)
            _, x, y = JOBS[job]
            return (
                p[trait]
                + 0.35 * p["skill"]
                + 0.25 * book["people"][a["uid"]]["security"]
                + 0.5 * (a.get("path") == ("Estudios", "Oficio", "Oficio", "Oficio", "Aprendizaje agrícola")[index])
                + 0.3 * p["social"]
                - (0.04 if job == "Docencia" else 0.008) * hypot(a["homeX"] - x, a["homeY"] - y)
            )

        a = max(pool, key=score)
        pool.remove(a)
        book["staff"][job] = a["uid"]
        note(
            w,
            a,
            None,
            "especialidad",
            f"{job} · siete días · {trait} y experiencia · {score(a):.2f}",
            a["home"],
        )


def schedule(w, people):
    book = w["lab"]["socialBook"]
    if enabled(w) and (w["minute"] == 330 or book.get("staffVersion") != 2):
        staff(w, humans.registry(w))
    municipal.appoint(w, {a["uid"]: a for a in people.values()}, JOBS)


def compatible(w, a, b):
    if not a.get("id") or not b.get("id") or min(a["age"], b["age"]) < 18:
        return False
    d = w["lab"]["dynamics"]
    if a["home"] == b["home"] or a["district"] != b["district"]:
        return False
    if any(str(x["id"]) in d["partners"] or x.get("absent") for x in (a, b)):
        return False
    if not allegados.someone_stays(w, a, b):
        return False
    if d["origin"].get(str(a["id"]), a["home"]) == d["origin"].get(
        str(b["id"]), b["home"]
    ):
        return False
    return not ({a["uid"], *a.get("parents", [])} & {b["uid"], *b.get("parents", [])})


def midnight(w):
    book = setup(w)
    for p in book["people"].values():
        p["links"] = {
            v: x
            for v, x in p["links"].items()
            if v in book["people"] and w["day"] - x["last"] <= 60
        }
        if p.get("dating") not in book["people"]:
            p.pop("dating", None)
    if not enabled(w) or not w["lab"]["flags"]["demography"]:
        book["pending"] = []
        return
    by = humans.registry(w)
    for u, v in book["pending"]:
        if u not in by or v not in by:
            continue
        a, b = by[u], by[v]
        if compatible(w, a, b) and dynamics.wedding(w, a, b):
            for uid in (u, v):
                book["people"][uid].pop("dating", None)
        else:
            note(
                w,
                a,
                b,
                "convivencia",
                "Acuerdo sin ejecutar · revisar cupo o elegibilidad",
                a["home"],
            )
    book["pending"] = []


def bond(p, u):
    return p["links"].get(u, {}).get("strength", 0)


def touch(p, v, day):
    links = p["links"]
    if v not in links and len(links) >= 12:
        candidates = [k for k in links if k != p.get("dating")]
        del links[
            min(candidates, key=lambda k: (links[k]["last"], links[k]["strength"]))
        ]
    x = links.setdefault(v, dict(days=0, last=-1, strength=0))
    if x["last"] != day:
        x.update(last=day, days=x["days"] + 1, strength=limit(x["strength"] + 0.15))
    return x


def proposal(w, a, b, kind):
    p, q = (w["lab"]["socialBook"]["people"][r["uid"]] for r in (a, b))

    def desire(x, y):
        return round(
            0.16
            + 0.45 * x["social"]
            + 0.22 * x["security"]
            + 0.35 * bond(x, y["uid"])
            + 0.09 * x["curiosity"]
            - (.08 if w["lab"]["flags"].get("psychology") and x.get("mourningUntil",0)>w["day"] else 0)
            - (0.12 if x.get("declined", {}).get(y["uid"], -1) >= w["day"] else 0),
            3,
        )

    threshold = {
        "noviazgo": 0.64,
        "hogar": 0.72,
        "asesoría": 0.4,
        "clase": 0.30,
        "orientación": 0.3,
    }.get(kind, 0.43)
    z = dict(
        key=f"{w['tick']}-{a['uid']}-{b['uid']}-{kind}",
        source=a["uid"],
        target=b["uid"],
        ageA=a["age"],
        ageB=b["age"],
        kind=kind,
        threshold=threshold,
        initiative=desire(p, b),
        openness=desire(q, a),
    )
    if kind == "asesoría":
        z.update(
            offer=30 + int(p["curiosity"] * 35),
            budget=min(
                max(0, int((a["cash"] - 4) * 100)), 40 + int(p["curiosity"] * 55)
            ),
            reserve=40 + int(profile(w, b)["skill"] * 40),
        )
    return z


def opportunities(w, by, where):
    t, d = w["minute"], w["day"]
    book = w["lab"]["socialBook"]
    ps = book["people"]
    active = {a["id"]: a for a in w["farmers"]}
    used = set()

    def pair(a, b, kind):
        if a["uid"] in used or b["uid"] in used or a == b:
            return []
        used.update([a["uid"], b["uid"]])
        return [proposal(w, a, b, kind)]

    if t in (540, 570, 600, 630, 660, 690):
        for job, u in w.get("municipal", {}).get("staff", book["staff"]).items():
            if job in municipal.SANITATION:
                continue
            b = by.get(u)
            if not b or b.get("action") != JOBS[job][0]:
                continue
            if job == "Docencia":
                pool = [r for r in by.values() if r.get("action") == "En la escuela"]
                kind = "clase"
                key = lambda r: ps[r["uid"]]["lessons"]
            elif job == "Promoción de salud":
                pool = [a for a in active.values() if a.get("action") == "En consulta"]
                kind = "orientación"
                key = lambda a: -a.get("stress", 0)
            else:
                pool = [
                    a
                    for a in active.values()
                    if a["titles"]
                    and a["cash"] > 4
                    and a["home"] != b["home"]
                    and not a.get("absent")
                    and not a.get("careDuty")
                    and a.get("action") not in ("En reposo", "En consulta")
                    and a["uid"] not in book["staff"].values()
                ]
                kind = "asesoría"
                key = lambda a: profile(w, a)["skill"]
            pool = [a for a in pool if ps[a["uid"]].get("attempt") != d]
            if pool:
                recipient = min(pool, key=key)
                ps[recipient["uid"]]["attempt"] = d
                yield from pair(recipient, b, kind)
    if t in (600, 960):
        groups = defaultdict(list)
        for u, a in by.items():
            if not 5 <= a["age"] < 18:
                continue
            if t == 600 and a.get("action") == "En la escuela":
                site = "escuela"
            elif t == 960 and a.get("action") in ("Explorando", "Juego compartido"):
                site = w["homes"][where[u] - 1]["district"]
            else:
                continue
            groups[(site, a["age"] // 4)].append(a)
        for group in groups.values():
            for a in group:
                peers = [
                    b
                    for b in group
                    if b != a and b["uid"] not in used and a["uid"] not in used
                ]
                if peers:
                    b = max(
                        peers,
                        key=lambda b: (
                            bond(ps[a["uid"]], b["uid"]) + 0.1 * ps[b["uid"]]["social"]
                        ),
                    )
                    yield from pair(a, b, "amistad escolar" if t == 600 else "juego")
    if t % 30 == 0:
        for i, j, *_ in w["lab"].get("meetings", []):
            if i in active and j in active and active[i]["home"] != active[j]["home"]:
                yield from pair(active[i], active[j], "conversación")
    if t == allegados.ASK:
        yield from allegados.evening(w, active, pair)
    if t == 1170 and w["lab"]["flags"]["demography"]:
        family = allegados.enabled(w) and allegados.full(w["lab"]["dynamics"])
        for a in active.values():
            u = a["uid"]
            p = ps[u]
            if u in used or str(a["id"]) in w["lab"]["dynamics"]["partners"]:
                continue
            if p.get("dating"):
                b = by.get(p["dating"])
                if family and b and (a.get("absent") or b.get("absent")):
                    continue  # está de viaje: se ven cuando vuelva
                if b and ps[b["uid"]].get("dating") == u and compatible(w, a, b):
                    if d - p["since"] >= 21:
                        if d % 7 == 0:
                            # Sin sitio para casa nueva, solo hablan de casarse si ya tienen dónde vivir.
                            ready = not family or allegados.agreed(w, a, b)
                            yield from pair(a, b, "hogar" if ready else "encuentro de pareja")
                    else:
                        yield from pair(a, b, "encuentro de pareja")
                    continue
                p.pop("dating", None)
            peers = [
                b
                for b in active.values()
                if b["uid"] not in used
                and not ps[b["uid"]].get("dating")
                and compatible(w, a, b)
            ]
            if not peers:
                continue
            b = max(
                peers, key=lambda b: bond(p, b["uid"]) + 0.1 * ps[b["uid"]]["social"]
            )
            kind = (
                "noviazgo"
                if p["links"].get(b["uid"], {}).get("days", 0) >= 3
                else "presentación"
            )
            yield from pair(a, b, kind)


def apply(w, by, where, item):
    book = w["lab"]["socialBook"]
    u, v = item["source"], item["target"]
    a, b = by[u], by[v]
    p, q = book["people"][u], book["people"][v]
    kind = item["kind"]
    if p.get("last", {}).get("key") == item["key"]:
        return
    accepted = item["status"] == "aceptada"
    if kind in ("noviazgo", "hogar", "encuentro de pareja"):
        if not compatible(w, a, b):
            return
        if not w["lab"]["flags"]["demography"]:
            return
        if kind == "hogar" and any(
            w["day"] - r.get("since", w["day"]) < 21 for r in (p, q)
        ):
            return
        if kind == "noviazgo" and (
            p.get("dating")
            or q.get("dating")
            or p["links"].get(v, {}).get("days", 0) < 3
        ):
            return
        if kind != "noviazgo" and (p.get("dating") != v or q.get("dating") != u):
            return
    # Guardar los valores previos al acuerdo para poder reconstruir la decisión.
    item["factors"] = {
        uid: dict(
            social=x["social"],
            security=x["security"],
            curiosity=x["curiosity"],
            bond=bond(x, peer),
            recentRejection=x.get("declined", {}).get(peer, -1) >= w["day"],
        )
        for uid, x, peer in ((u, p, v), (v, q, u))
    }
    msg = f"{u} → {v} · {kind} · {item['status']} · {item['reason']}"
    if kind == "asesoría":
        msg += f" · oferta {item['offer'] / 100:.2f} · mínimo {item['reserve'] / 100:.2f} · límite {item['budget'] / 100:.2f} UM"
        if accepted and not 0 <= item["price"] <= min(
            item["budget"], int(a["cash"] * 100)
        ):
            raise ValueError("Acuerdo sin respaldo")
    if accepted:
        for x, y in ((p, v), (q, u)):
            touch(x, y, w["day"])
            x["social"] = limit(x["social"] + 0.002)
        if kind == "noviazgo":
            p.update(dating=v, since=w["day"])
            q.update(dating=u, since=w["day"])
        elif kind == "hogar":
            book["pending"].append([u, v])
        elif kind in ("clase", "orientación", "asesoría"):
            p["service"] = w["day"]
            q["services"] = q.get("services", 0) + 1
            if kind == "clase":
                p["lessons"] += 1
                p["schoolScore"] = limit(p["schoolScore"] + 0.012)
                a["skill"] = limit(a.get("skill", 0) + 0.002)
            elif kind == "orientación":
                ap = profile(w, a)
                ap["resilience"] = limit(ap["resilience"] + 0.005)
            else:
                price = item["price"] / 100
                a["cash"] -= price
                b["cash"] += price
                b["earnings"] += price
                ap = profile(w, a)
                ap["skill"] = limit(ap["skill"] + 0.004)
                msg += f" · pago {price:.2f} UM"
        elif kind in ("amistad escolar", "juego"):
            for r in (a, b):
                r["connection"] = min(100, r["connection"] + 3)
        else:
            for first, other in ((a, b), (b, a)):
                ap = profile(w, first)
                ap["contacts"] = [
                    other["id"],
                    *[i for i in ap["contacts"] if i != other["id"]][:13],
                ]
    else:
        p["social"] = limit(p["social"] - 0.001)
        if kind == "encuentro de pareja":
            p.pop("dating", None)
            q.pop("dating", None)
            msg += " · noviazgo finalizado"
    if not accepted:
        p["declined"] = {
            k: d for k, d in p.get("declined", {}).items() if d >= w["day"]
        }
        p["declined"][v] = w["day"] + 3
    counts = book["counts"]
    counts[item["status"]] = counts.get(item["status"], 0) + 1
    if item.get("counter"):
        counts["contraofertas"] = counts.get("contraofertas", 0) + 1
    item["day"] = w["day"]
    item["minute"] = w["minute"]
    p["last"] = q["last"] = item
    note(w, a, b, "diálogo", msg, where[u], item)
    if accepted:
        from .aprendizaje import transmit
        transmit(w,item)
        from .biografia import exchange
        exchange(w,item)


def development(w, by, where):
    t, d = w["minute"], w["day"]
    book = w["lab"]["socialBook"]
    ps = book["people"]
    for a in by.values():
        u = a["uid"]
        p = ps[u]
        if a.get("id"):
            if t == 1170:
                base = profile(w, a)
                for key in ("curiosity", "social"):
                    base[key] = limit(base[key] * 0.95 + p[key] * 0.05)
            continue
        m = a.get("message")
        if a["age"] < 18 and m and m["tick"] == w["tick"] and m["answer"] == "atendido":
            remember_carer(p, m["from"])
        if t != 1140 or a["age"] >= 18:
            continue
        target = humans.needs(a)
        coverage = min(1, a.get("received", 0) / max(1, target))
        p["security"] = limit(0.9 * p["security"] + 0.1 * coverage)
        a["security"] = p["security"]
        p["mood"] = (
            "Con confianza"
            if p["security"] > 0.6
            else "Busca apoyo"
            if p["security"] < 0.4
            else "Calma"
        )
        p["social"] = limit(p["social"] + 0.012 * (coverage - 0.5))
        if a.get("attended") is not None:
            p["schoolScore"] = limit(
                0.96 * p["schoolScore"]
                + 0.04
                * (
                    0.5 + 0.25 * p["curiosity"] + 0.25 * p["security"]
                    if a["attended"]
                    else 0
                )
            )
            p["curiosity"] = limit(
                p["curiosity"] + (0.004 if a["attended"] else -0.001)
            )
        if a["age"] >= 12 and (not p.get("options") or d % 7 == 0):
            mentors = [ps[v] for v in a.get("parents", []) if v in ps]
            support = sum(x["curiosity"] for x in mentors) / max(1, len(mentors))
            p["options"] = dict(
                zip(
                    PATHS,
                    [
                        round(
                            0.55 * p["schoolScore"]
                            + 0.35 * p["curiosity"]
                            + 0.1 * support,
                            3,
                        ),
                        round(
                            0.45 * p["social"]
                            + 0.25 * p["security"]
                            + 0.3 * a.get("skill", 0),
                            3,
                        ),
                        round(
                            0.35 * support
                            + 0.35 * a.get("skill", 0)
                            + 0.3 * (1 - p["social"]),
                            3,
                        ),
                    ],
                )
            )
            selected = max(p["options"], key=p["options"].get)
            if a.get("interest") != selected or not p.get("vocationalDay"):
                note(
                    w,
                    a,
                    None,
                    "vocación",
                    f"{selected} · puntuación {p['options'][selected]}",
                    where[u],
                )
            a["interest"] = selected
            p["vocationalDay"] = d
        if d % 7 == 0:
            note(
                w,
                a,
                None,
                "desarrollo",
                f"{p['mood']} · cuidado {coverage:.0%} · aprendizaje {p['schoolScore']:.2f}",
                where[u],
            )


def finish(w, bridge):
    if not enabled(w):
        return
    book = w["lab"]["socialBook"]
    if len(book["people"]) != w["humanRegistry"]["agents"]:
        book = setup(w)
    if book.get("processed") == w["tick"]:
        return
    if w["minute"] % 30 != 0:
        for h in w["homes"]:
            for a in h["relatives"]:
                m = a.get("message")
                if (
                    a["age"] < 18
                    and m
                    and m["tick"] == w["tick"]
                    and m["answer"] == "atendido"
                ):
                    remember_carer(book["people"][a["uid"]], m["from"])
        book["processed"] = w["tick"]
        return
    by = humans.registry(w)
    where = {a["uid"]: a["home"] for a in w["farmers"]}
    where.update({r["uid"]: h["id"] for h in w["homes"] for r in h["relatives"]})
    development(w, by, where)
    tasks = list(opportunities(w, by, where))
    if tasks:
        results = bridge.exchange(dict(dialogues=tasks))
        if [r["key"] for r in results] != [r["key"] for r in tasks]:
            raise RuntimeError("Intercambio BESA incompleto")
        for task, r in zip(tasks, results):
            if any(r[k] != v for k, v in task.items()) or r["status"] not in (
                "aceptada",
                "rechazada",
                "omitida",
            ):
                raise RuntimeError("Identidad o términos del diálogo alterados")
            if r["kind"] == allegados.KIND:
                allegados.answered(w, by[r["source"]], by[r["target"]], r["status"])
            if r["status"] != "omitida":
                apply(w, by, where, r)
    book["processed"] = w["tick"]


def remember_carer(p, v):
    p["carers"][v] = p["carers"].get(v, 0) + 1
    if len(p["carers"]) > 8:
        del p["carers"][min(p["carers"], key=p["carers"].get)]
