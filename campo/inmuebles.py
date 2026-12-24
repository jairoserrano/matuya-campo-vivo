"""Inventario de viviendas físicas, distinto del censo de hogares."""

from math import ceil


def damage(h, loss):
    before = h["condition"]
    h["condition"] = max(0, round(before - loss, 2))
    h["wearTotal"] = round(h.get("wearTotal", 0) + before - h["condition"], 4)


def improve(h, points):
    before = h["condition"]
    h["condition"] = min(100, round(before + points, 6))
    h["restored"] = round(h.get("restored", 0) + h["condition"] - before, 4)


def value(h):
    return round((12 + 25 * (h.get("level", 1) - 1)) * h.get("condition", 100) / 100, 2)


def stock(v):
    if "vacant" not in v:
        v["vacant"] = []
        if "ready" in v and v.get("constructionSite"):
            v["vacant"].append(
                dict(v["constructionSite"], lot=v["ready"], condition=100)
            )
    return v["vacant"]


def sync(v):
    v.pop("ready", None)
    v.pop("constructionSite", None)
    if stock(v):
        first = min(v["vacant"], key=lambda s: s["lot"])
        v.update(ready=first["lot"], constructionSite=dict(x=first["x"], y=first["y"]))


def occupy(v, lot, h):
    unit = next((s for s in stock(v) if s["lot"] == lot), None)
    task = v.get("tasks", {}).get("Construcción", {})
    if unit:
        v["vacant"].remove(unit)
        h["newUnit"] = True
        if "deed" in unit:
            h["deed"] = unit["deed"]
        h.update(
            condition=unit["condition"],
            level=2,
            lot=lot,
            wearTotal=unit.get("wearTotal", 0),
        )
        sync(v)
    elif task.get("lot") == lot:
        task["occupant"] = h["id"]
        h["newUnit"] = True
        h.update(
            condition=round(65 + 35 * task["work"] / 360, 2), lot=lot, unfinished=True
        )
    else:
        # Alojamiento básico de la unión sin una casa pública terminada.
        h.update(condition=65, lot=lot, unfinished=True)


def plan(w, sites, crowded):
    v = w["village"]
    first = w["lab"]["dynamics"]["weddings"] - w["lab"]["dynamics"].get("withFamily", 0)
    vacant = stock(v)
    partners = w["lab"]["dynamics"].get("partners", {})
    possible = {
        a["home"]
        for a in w.get("farmers", [])
        if 18 <= a.get("age", 0) <= 45
        and not a.get("absent")
        and str(a["id"]) not in partners
        and len(w["homes"][a["home"] - 1]["members"]) >= 2
    }
    v["potentialHomes"] = len(possible)
    v["reserveTarget"] = min(
        3, ceil(crowded / 5) + len(possible) // 7, max(0, len(sites) - first)
    )
    if "Construcción" in v["tasks"]:
        return
    shell = next(
        (
            h
            for h in w["homes"]
            if h.get("unfinished")
            and not h.get("buildPlan")
            and (not h.get("privateUntil") or h["privateUntil"] <= w["day"])
        ),
        None,
    )
    if shell:
        i = shell["lot"]
    elif len(vacant) < v["reserveTarget"]:
        taken = {s["lot"] for s in vacant}
        i = next((j for j in range(first, len(sites)) if j not in taken), None)
        if i is None:
            return
    else:
        return
    x, y = sites[i]
    task = dict(name="Vivienda " + str(i + 1), lot=i, x=x, y=y - 1.5, work=0)
    if shell:
        task["occupant"] = shell["id"]
    v["tasks"]["Construcción"] = task


def deliver(w, task):
    v = w["village"]
    if task.get("occupant"):
        h = w["homes"][task["occupant"] - 1]
        improve(h, 100)
        h["level"] = max(2, h["level"])
        h.pop("unfinished", None)
        w["townRevision"] = w.get("townRevision", 0) + 1
    else:
        stock(v).append(
            dict(
                lot=task["lot"],
                x=task["x"],
                y=task["y"] + 1.5,
                condition=100,
                day=w["day"],
            )
        )
        sync(v)
        if w.get("lab", {}).get("titlesInitialized"):
            from . import vivienda
            vivienda.register(w)
    v["built"] += 1


def obstacles(w):
    if not w.get("lab", {}).get("flags", {}).get("infrastructure"):
        return ()
    v = w.get("village", {})
    sites = [(s["x"], s["y"]) for s in v.get("vacant", [])]
    task = v.get("tasks", {}).get("Construcción")
    if task and not task.get("occupant") and task["work"]:
        sites.append((task["x"], task["y"] + 1.5))
    return tuple(sites)
