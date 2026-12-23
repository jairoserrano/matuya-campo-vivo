"""Recuerdos personales e información social. Actualizaciones por sustitución."""

from . import aprendizaje, viajes
from .evidence import event


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get(
        "reflection", False
    ) and aprendizaje.mode(w) in (
        "B",
        "C",
        "D",
    )


def key(o):
    return o.get("metric") or o["id"]


def context(a):
    return (
        "fatiga"
        if a.get("energy", 90) < 40
        else "tensión"
        if a.get("stress", 0) >= 60
        else "habitual"
    )


def recall(w, a, p, options):
    if not enabled(w):
        return
    day = w["day"]
    mode = aprendizaje.mode(w)
    ctx = context(a)
    for o in options:
        if o["tier"] == 1:
            continue
        k = key(o)
        own = [
            e
            for e in p.get("autobiography", [])
            if e["key"] == k and 0 < day - e["day"] <= 30
        ]
        advice = (
            next(
                (
                    e
                    for e in p.get("testimony", [])
                    if e["key"] == k and 0 <= day - e["day"] <= 7
                ),
                None,
            )
            if mode in ("C", "D")
            else None
        )
        # El testimonio sirve como indicio, nunca se convierte en observación propia.
        weights = [
            (0.88 ** (day - e["day"] - 1)) * (1 if e["context"] == ctx else 0.4)
            for e in own
        ]
        value = sum(weight * e["reward"] for weight, e in zip(weights, own)) / (
            1 + sum(weights)
        )
        o.update(
            recall=round(value, 5),
            samples=len(own),
            witness=advice["source"] if advice else None,
            conversation=advice["dialogue"] if advice else None,
            socialSignal=round(0.85 ** (day - advice["day"]) * advice["reward"], 5)
            if advice
            else 0,
        )


def exchange(w, item):
    if not enabled(w) or aprendizaje.mode(w) not in ("C", "D"):
        return
    people = w["lab"]["socialBook"]["people"]
    for source, target in (
        (item["source"], item["target"]),
        (item["target"], item["source"]),
    ):
        p, q = people[source], people[target]
        latest = next(iter(p.get("autobiography", [])), None)
        if not latest or not 0 <= w["day"] - latest["day"] <= 7:
            continue
        heard = q.get("testimony", [])
        if any(e["source"] == source and e["episode"] == latest["tick"] for e in heard):
            continue
        row = dict(
            source=source,
            episode=latest["tick"],
            key=latest["key"],
            goal=latest["goal"],
            reward=latest["reward"],
            day=w["day"],
            tick=w["tick"],
            dialogue=item["key"],
        )
        q["testimony"] = [row, *heard[:7]]


def alternative(w, a, p, d):
    if (
        not enabled(w)
        or not d.get("fallback")
        or d.get("minutes")
        or d.get("done")
        or d.get("blocked")
        or d.get("switched")
    ):
        return d
    if (
        w["tick"] - d["tick"] < viajes.patience(w, a, d)
        or w["minute"] > 1060
        or aprendizaje.mode(w) != d.get("learningMode")
    ):
        return d
    first = aprendizaje.selected(d)
    if first.get("workHome") or first.get("metric") or first["tier"] == 1:
        return d
    backup = next((o for o in d["options"] if o["id"] == d["fallback"]), None)
    if not backup or backup.get("metric") or backup.get("workHome"):
        return d
    updated = dict(d, initial=d["selected"], selected=d["fallback"], switched=w["tick"])
    p["intention"] = updated
    event(
        w,
        "replanificación",
        f"Sin avance en {w['tick'] - d['tick']} minutos · " + d["selected"] + " → " + updated["selected"],
        a["id"],
        a["home"],
    )
    return updated


def close(w):
    if not enabled(w):
        return
    b = w["lab"]["socialBook"]
    for a in w["farmers"]:
        p = b["people"][a["uid"]]
        d = p.get("intention")
        if not d or d["day"] != w["day"] or not d.get("situation"):
            continue
        old = p.get("autobiography", [])
        if old and old[0]["tick"] == d["tick"]:
            continue
        option = aprendizaje.selected(d)
        done = bool(d.get("done"))
        delta = round(a.get("stress", 0) - d["stressBefore"], 2)
        reward = round(
            max(
                -1,
                min(
                    1, (0.7 if done else -0.35 if d["minutes"] else -0.6) - delta / 100
                ),
            ),
            3,
        )
        row = dict(
            tick=d["tick"],
            day=d["day"],
            context=d["situation"],
            goal=d["selected"],
            key=key(option),
            minutes=d["minutes"],
            done=done,
            stressDelta=delta,
            reward=reward,
            initial=d.get("initial"),
            witness=option.get("witness"),
            adjustment=option.get("adjustment", 0),
        )
        rows = [row]
        if d.get("initial"):
            rows.append(
                dict(
                    row,
                    goal=d["initial"],
                    key=d["initial"],
                    done=False,
                    minutes=0,
                    reward=-0.6,
                    initial=None,
                    stressDelta=None,
                    witness=None,
                    adjustment=0,
                )
            )
        p["autobiography"] = (rows + old)[:16]


def report(w, p):
    d = p.get("intention", {})
    return dict(
        enabled=enabled(w),
        own=p.get("autobiography", []),
        heard=p.get("testimony", []),
        plan=d if d.get("situation") else None,
    )
