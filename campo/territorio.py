"""Inventario público, vivienda y demanda. Los índices se expresan sobre 100."""

from .incertidumbre import knob, intensity
from .evidence import event, stream
from .dynamics import SITES
from . import inmuebles, gobierno, energia

ASSETS = {
    "Acueducto": (2, 8, "Mecánica"),
    "Colegio": (17, 8, "Mecánica"),
    "Centro de salud": (-16, 8, "Mecánica"),
    "Mercado": (-6, 8, "Mecánica"),
    "Vía norte": (0, 14.5, "Obras viales"),
    "Vía sur": (0, -14.5, "Obras viales"),
    "Red eléctrica": (1, 8, "Electricidad"),
}


def enabled(w):
    return w["lab"]["flags"].get("infrastructure", False)


def start(w):
    if "village" not in w:
        w["village"] = dict(
            contracts={},
            tasks={},
            working={},
            shifts={},
            due={},
            assets={},
            faults=0,
            repairs=0,
            recycled=0,
            built=0,
            paid=0,
            pension=0,
            taxes=0,
            days=[],
            zones={},
        )
    v = w["village"]
    if not enabled(w):
        return
    for name, (x, y, job) in ASSETS.items():
        if name not in v["assets"]:
            v["assets"][name] = dict(
                x=x,
                y=y,
                job=job,
                condition=round(stream(w, "initialAsset", name).uniform(69, 97), 2),
            )
    for h in w["homes"]:
        if "condition" not in h:
            h["condition"] = round(
                stream(w, "homeCondition", h["id"]).uniform(70, 99), 2
            )
    if v.get("date") == w["day"]:
        return
    v["date"] = w["day"]
    day = w["day"]
    for name, asset in v["assets"].items():
        rng = stream(w, "breakdown", day, name)
        wear = knob(w, "wear") / 0.3
        fault = rng.random() < 0.035 * wear
        asset["condition"] = round(
            max(
                0,
                asset["condition"]
                - wear * rng.uniform(0.4, 1.8)
                - wear * min(2, w["weather"]["rain"] * 0.04)
                - 32 * fault,
            ),
            2,
        )
        if fault:
            v["faults"] += 1
            event(w, "avería", name + " · avería")
    households = w["homes"]
    demand = 0
    by = {a["id"]: a for a in w["farmers"]}
    for h in households:
        n = len(h["members"]) + len(h["relatives"])
        wear = knob(w, "wear") / 0.3
        rain = w["weather"]["rain"]
        leak = max(0, 70 - h["condition"]) / 70
        inmuebles.damage(h, wear * (0.08 + 0.035 * n + 0.005 * rain) * (1 + leak))
        h["powerDemand"] = round(0.8 + 0.45 * n + 0.15 * h["level"], 2)
        demand += h["powerDemand"]
    for unit in inmuebles.stock(v):
        inmuebles.damage(
            unit, knob(w, "wear") / 0.3 * (0.08 + 0.005 * w["weather"]["rain"])
        )
    if energia.enabled(w):
        energia.supply(w, households, v)
    else:
        available = 520 * v["assets"]["Red eléctrica"]["condition"] / 100
        used = 0
        for h in sorted(households, key=lambda h: (h["id"] + day) % len(households)):
            h["powerOK"] = used + h["powerDemand"] <= available
            if h["powerOK"]:
                used += h["powerDemand"]
        v.update(
            power=round(used, 2),
            demand=round(demand, 2),
            outages=sum(not h["powerOK"] for h in households),
        )
    # Dos sectores urbanos y la periferia, con límites fijados por la geometría.
    for label in ("Norte", "Sur", "Rural"):
        homes = [h for h in households if sector(h) == label]
        if homes:
            v["zones"][label] = dict(
                homes=len(homes),
                cash=round(
                    sum(by[i]["cash"] for h in homes for i in h["members"])
                    / len(homes),
                    2,
                ),
                condition=round(sum(h["condition"] for h in homes) / len(homes), 2),
                outages=sum(not h["powerOK"] for h in homes),
            )
    plan(w)


def sector(h):
    return "Rural" if h["rural"] else "Norte" if h["y"] >= 0 else "Sur"


def plan(w):
    v = w["village"]
    tasks = v["tasks"]
    for name, a in sorted(v["assets"].items(), key=lambda it: it[1]["condition"]):
        if a["condition"] < 85:
            tasks.setdefault(a["job"], dict(name=name, x=a["x"], y=a["y"], work=0))
    h = min(
        (h for h in w["homes"] if not h.get("unfinished")),
        key=lambda h: h["condition"],
        default=None,
    )
    if h and h["condition"] < 85:
        tasks.setdefault(
            "Carpintería",
            dict(
                name="H" + str(h["id"]), home=h["id"], x=h["x"], y=h["y"] - 1.5, work=0
            ),
        )
    # Preparar una vivienda para emancipación, sin inventar residentes.
    crowded = sum(len(h["members"]) + len(h["relatives"]) >= 5 for h in w["homes"])
    v["pressure"] = crowded
    inmuebles.plan(w, SITES, crowded)


def repair(w, job, task, a):
    v = w["village"]
    cost = 12 if job == "Construcción" else 3
    gov = w["society"]["state"]
    if not task["work"]:
        if not gov["enabled"] or gov["budget"] < cost or not gobierno.can(w, gobierno.task_item(task), cost):
            return
        gov["budget"] -= cost
        gobierno.charge(w, gobierno.task_item(task), cost)
        w["society"]["groups"][a["community"]]["cash"] += cost
        event(
            w,
            "obra",
            f"Materiales · {task['name']} · {cost} UM",
            a["id"],
            a["home"],
            amount=cost,
        )
    task["work"] += (0.5 + knob(w, "recovery")) * (
        1 - 0.75 * intensity(w, "institucional")
    )
    if task["work"] < (360 if job == "Construcción" else 90):
        return
    if "lot" in task:
        inmuebles.deliver(w, task)
    else:
        target = (
            w["homes"][task["home"] - 1]
            if "home" in task
            else v["assets"][task["name"]]
        )
        inmuebles.improve(target, 100)
        v["repairs"] += 1
    event(w, "obra", "Terminada · " + task["name"], a["id"], a["home"])
    del v["tasks"][job]


def service(w, name):
    if "lab" not in w or not enabled(w):
        return 100
    return w.get("village", {}).get("assets", {}).get(name, {}).get("condition", 100)
