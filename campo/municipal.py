"""Servicios municipales. El turno propone el destino, BESA decide y confirma."""
from math import hypot
from .evidence import event, profile, stream
from . import gobierno

SITES = {
    "Mercado": (-6, 8),
    "Plaza": (0, 5.5),
    "Colegio": (17, 7),
    "Cancha": (-13, -14),
    "Alcaldía": (1.5, 8),
}
SANITATION = {"Barrido": ("Barriendo", "loose"), "Recolección": ("Recogiendo residuos", "bags")}
TEACH = "Enseñando"
SAMPLE = 32


def _record(s, name, z, t, background, crowd):
    """Describir el aporte agregado sin atribuírselo a una persona.

    Se mantienen como máximo 32 procedencias por zona. El resto del inventario
    sigue en loose. Los guardados previos no permiten inferir su procedencia.
    """
    flow = s["wasteFlow"]
    activity = crowd // 8
    flow["background"] += background
    flow["activity"] += activity
    if not crowd:
        flow["quiet"] += background
    flow["last"][name] = dict(minute=t, background=background, activity=activity, crowd=crowd)
    samples = s.setdefault("wasteSample", {})
    n = min(z["loose"], SAMPLE)
    old = samples.get(name, "")[:n].ljust(n, "?")
    samples[name] = (old + "F" * background + "A" * min(SAMPLE, activity))[:SAMPLE]


def prepare(w, by):
    day, t = w["day"], w["minute"]
    state = w.setdefault("municipal", dict(
        zones={name: dict(x=x, y=y, loose=0, bags=0) for name, (x, y) in SITES.items()},
        generated=0, removed=0, payroll=0, day=0,
    ))
    if day != state["day"]:
        state.update(day=day, taught=0, uncovered=0, staff={}, paid={}, cover={})
    state.update(working={}, routes={}, teacher=None)
    zones = state["zones"]
    flow = state.get("wasteFlow")
    if not flow or flow["day"] != day:
        flow = state["wasteFlow"] = dict(day=day, since=t, background=0, activity=0, quiet=0, last={})
    if 360 <= t < 1200 and t % 15 == 0 and flow.get("pulse") != t:
        flow["pulse"] = t
        for name, z in zones.items():
            crowd = sum(not a.get("indoors") and hypot(a["x"]-z["x"], a["y"]-z["y"]) < 5
                        for a in by.values())
            if name == "Colegio" and t in (420, 720) and (w["life"]["attendance"] or {}).get("day") == day:
                crowd += (w["life"]["attendance"] or {}).get("present", 0)
            rng = stream(w, "waste", day, t, name)
            background = int(rng.random() < (0.5 if name == "Mercado" else 0.2))
            amount = background + crowd // 8
            if amount:
                _record(state, name, z, t, background, crowd)
            z["loose"] += amount
            state["generated"] += amount
    return state


def appoint(w, by, jobs):
    state = prepare(w, by)
    book = w["lab"]["socialBook"]
    d, t = w["day"], w["minute"]
    if not w["lab"]["flags"]["socialLife"] or d >= book.get("until", 0):
        return
    state["staff"] = book["staff"].copy()
    if not 375 <= t < 1020:
        return

    def free(a):
        return (a and not a["absent"] and not a["careDuty"] and not a["houseTask"]
                and not a["outing"] and not a["assignment"] and a.get("energy", 100) >= 18
                and profile(w, a)["ill"] <= d)

    for job, uid in state["staff"].items():
        if job not in SANITATION and t >= 720:
            continue
        if job == "Docencia":
            if d % 7 in (6, 0):
                continue
        elif t < 390:
            continue
        action, x, y = jobs[job]
        if job in SANITATION:
            if 720 <= t < 840:
                continue
            _, field = SANITATION[job]
            zones = state["zones"]
            key = max(zones, key=lambda k: zones[k][field])
            current = state.setdefault("target", {}).get(job)
            if current and zones[current][field]:
                key = current
            z = zones[key]
            if not z[field]:
                continue
            state["target"][job] = key
            x, y = z["x"], z["y"] - (0.5 if field == "bags" else 0)
        a = by.get(state["cover"].get(job, uid))
        if not free(a):
            a = by.get(uid)
        if not free(a) and (job == "Docencia" or job in SANITATION):
            a = min((p for p in by.values() if not p.get("contract") and p["uid"] not in book["staff"].values()
                     and p["uid"] not in state["cover"].values()
                     and p["age"] >= 18 and free(p)),
                    key=lambda p: hypot(p["x"]-x, p["y"]-y) - 3*profile(w, p)["skill"],
                    default=None)
        if not free(a):
            state["cover"].pop(job, None)
            continue
        if a["uid"] != uid:
            state["cover"][job] = a["uid"]
            state["staff"][job] = a["uid"]
        else:
            state["cover"].pop(job, None)
        if job in SANITATION:
            state["routes"][a["uid"]] = key
        a.update(assignment=action, destX=x, destY=y)


def account(w, jobs):
    s = w["municipal"]
    people = {a["uid"]: a for a in w["farmers"]}
    t = w["minute"]
    for job, uid in s["staff"].items():
        a = people.get(uid)
        if not a or a["action"] != jobs[job][0]:
            continue
        if job == "Docencia":
            if not 420 <= t < 720 or not (w["life"]["attendance"] or {}).get("present"):
                continue
            s["teacher"] = uid
            s["taught"] += 1
            from .territorio import service
            quality = min(1,service(w,"Colegio")/80)
            if "Dirección escolar" in w.get("village",{}).get("working",{}):
                quality=min(1,quality+.05)
            for h in w["homes"]:
                for pupil in h["relatives"]:
                    if pupil.get("action") == "En la escuela":
                        pupil["skill"] = min(1, pupil.get("skill", 0) + quality*0.0004 / 300)
                        pupil["lastTeacher"] = uid
        if job in SANITATION:
            key = s["routes"].get(uid)
            if not key:
                continue
            z = s["zones"][key]
            field = SANITATION[job][1]
            if not z[field] or hypot(a["x"]-z["x"], a["y"]-z["y"]) > 1.6:
                continue
            z[field] -= 1
            if field == "loose":
                z["bags"] += 1
                samples = s.get("wasteSample", {})
                if key in samples:
                    samples[key] = samples[key][:z["loose"]]
            else:
                s["removed"] += 1
        s["working"][job] = uid
        gov = w["society"]["state"]
        if gov["budget"] >= 0.02 and gobierno.can(w, "nómina", 0.02):
            gov["budget"] -= 0.02
            gobierno.charge(w, "nómina", 0.02)
            a["cash"] += 0.02
            a["earnings"] += 0.02
            s["payroll"] = round(s["payroll"] + 0.02, 2)
            s["paid"][uid] = round(s["paid"].get(uid, 0) + 0.02, 2)
    if 420 <= t < 720 and not s["teacher"] and any(
        r.get("action") == "En la escuela" for h in w["homes"] for r in h["relatives"]
    ):
        s["uncovered"] += 1
    if t == 1020:
        for uid, amount in s["paid"].items():
            a = people.get(uid)
            if a:
                event(w, "nómina", f"Servicio municipal · {amount:.2f} UM", a["id"], a["home"], amount=amount)
