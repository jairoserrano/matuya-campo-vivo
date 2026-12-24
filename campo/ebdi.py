"""Percepciones, oportunidades y evidencia de metas. La guardia BESA elige."""

from collections import Counter
from math import ceil
from .metas import GOALS
from . import aprendizaje as learn, criterios, obras, metasbdi
from .incertidumbre import knob
from .evidence import event
from . import inmuebles, biografia, ferreteria, emociones, viajes, piramide

# Las actividades exclusivas permiten confirmar la llegada y separar el viaje.
TASKS = {
    "DoVoidGoal": "Pausa fisiológica",
    "SelfEvaluationGoal": "Revisando cuentas del hogar",
    "MaintainHouseGoal": "Conservando la vivienda",
    obras.JOB: "Reparación por encargo",
    "GetPriceListGoal": "Consultando precios",
    "GetTrainingGoal": "Estudio campesino",
    "FindNewsGoal": "Escuchando el clima",
    "LeisureActivitiesGoal": "Descanso voluntario",
    "SpendFamilyTimeGoal": "En familia",
    **metasbdi.TASKS,
}
ACTIONS = {
    "En consulta": "DoHealthCareGoal",
    "En reposo": "DoHealthCareGoal",
    "Desayunando": "DoVitalsGoal",
    "Almorzando": "DoVitalsGoal",
    "Cenando": "DoVitalsGoal",
    "Comiendo": "DoVitalsGoal",
    "Durmiendo": "DoVoidGoal",
    "Siesta": "DoVoidGoal",
    "En familia": "SpendFamilyTimeGoal",
    "En encuentro religioso": "AttendReligiousEventsGoal",
    "En la cancha": "LeisureActivitiesGoal",
    "Formación práctica": "GetTrainingGoal",
    "En formación": "GetTrainingGoal",
    "Inspeccionando": "CheckCropsGoal",
    "Revisando": "CheckCropsGoal",
    "Regando": "IrrigateCropsGoal",
    "Cosechando": "HarvestCropsGoal",
    "Juego compartido": "SpendFriendsTimeGoal",
    "En encuentro vecinal": "CommunicateGoal",
    "Tiempo libre": "LeisureActivitiesGoal",
    **metasbdi.ACTIONS,
    **{v: k for k, v in TASKS.items()},
}
EVENTS = {
    "abono": "PayDebtsGoal",
    "préstamo": "LookForLoanGoal",
    "fiado": "LookForLoanGoal",
    "venta": "SellCropGoal",
    "visita": "SpendFriendsTimeGoal",
    "diálogo": "CommunicateGoal",
    "arriendo": "ObtainALandGoal",
    "alimentos": "ProvideCollaborationGoal",
    "control fitosanitario": "ManagePestsGoal",
    "nómina": "AlternativeWorkGoal",
    "jornal pagado": "WorkForOtherGoal",
    "asesoría aceptada": "GetTechAssistanceGoal",
    **metasbdi.EVENTS,
}
INITIAL = (0.15, -0.2, 0.25)


def catalog():
    return {
        k: dict(
            name=name,
            tier=tier,
            category=cat,
            status="Elección"
            if k in TASKS
            else "Actividad"
            if k in ACTIONS.values()
            else "Evento"
            if k in EVENTS.values()
            else "Pendiente",
        )
        for k, (name, tier, cat) in GOALS.items()
    }


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("ebdi", False)


def update(w):
    if not enabled(w):
        return
    # El censo puede cambiar entre pasos, incluso fuera del cierre diario.
    from .bonds import setup

    book = setup(w)["people"]
    workers = {a["id"]: a for a in w["farmers"]}
    for h in w["homes"]:
        family = [workers[i] for i in h["members"] if i in workers]
        for a in family + h["relatives"]:
            p = book[a["uid"]]
            if "axes" in p and w["minute"] not in (330, 960):
                continue
            prior = p.get("axes", INITIAL)
            lack = min(
                1,
                (h.get("food") or {}).get("missing", 0)
                / max(1, len(family) + len(h["relatives"])),
            )
            debt = min(1, h.get("debt", 0) / 20)
            strain = a.get("stress", a.get("hunger", 20)) / 100
            social = a.get("connection", 50) / 100
            titled = any(b.get("titles", 0) for b in family)
            rain = w.get("weather", {}).get("rain", 0)
            if emociones.active(w, "apreciacion"):
                # Tesis: los ejes solo cambian por eventos apreciados y por el olvido.
                emociones.settle(w, p)
                targets = None
            else:
                targets = (
                    social - strain - 0.4 * lack,
                    0.3 * titled
                    + 0.25 * bool(h.get("waterOK", True))
                    - 0.65 * debt
                    - 0.55 * lack,
                    0.5 * social
                    + 0.25 * bool(p.get("links"))
                    - 0.45 * strain
                    - 0.35 * (rain < 1),
                )
            if targets is not None:
                p["axes"] = tuple(
                    round(max(-1, min(1, 0.75 * x + 0.25 * y)), 4)
                    for x, y in zip(prior, targets)
                )
                p.pop("axesAt", None)
                p["phi"] = emociones.phi(p["axes"])
            p["beliefs"] = dict(
                tick=w["tick"],
                prior=prior,
                shortage=lack,
                debt=debt,
                stress=strain,
                contact=social,
                title=titled,
                water=h.get("waterOK", True),
                rain=rain,
                links=bool(p.get("links")),
            )


def bias(w, uid):
    if not enabled(w):
        return 0
    joy, security, _ = w["lab"]["socialBook"]["people"][uid].get("axes", INITIAL)
    return -8 * (joy + security) * knob(w, "emotion")


def agenda(w, a, p):
    h = w["homes"][a["home"] - 1]
    q = w["lab"]["people"][str(a["id"])]
    options = []

    def offer(key, base, place=None, **extra):
        _, tier, category = GOALS[key]
        x, y = place or (a["homeX"], a["homeY"])
        options.append(
            dict(
                id=key,
                action=TASKS[key],
                tier=tier,
                family=category,
                base=round(base, 4),
                x=x,
                y=y,
                **extra,
            )
        )

    if a.get("energy", 90) < 32:
        offer("DoVoidGoal", 1 - a["energy"] / 100)
    if h.get("overdue", 0) > 0:
        offer("SelfEvaluationGoal", 0.6 + min(0.4, h["overdue"] / 20))
    if (
        w["lab"]["flags"]["infrastructure"]
        and h.get("condition", 100) < 80
        and not (obras.enabled(w) and obras.current(w, a["home"]))
    ):
        offer("MaintainHouseGoal", 1 - h["condition"] / 150)
    if q["skill"] < 0.45 and q["curiosity"] > 0.55:
        offer("GetTrainingGoal", q["curiosity"] * (1 - q["skill"]), (17, 11))
    if (
        w["lab"]["flags"]["commerce"]
        and sum(h.get("pantry", {}).values()) > 2
        and p.get("quoteDay") != w["day"]
    ):
        offer("GetPriceListGoal", 0.3 + 0.45 * q["ambition"], (-6, 10))
    offer("LeisureActivitiesGoal", 0.15 + a.get("stress", 0) / 100)
    offer("FindNewsGoal", 0.45 * q["curiosity"])
    if len(h["members"]) + len(h["relatives"]) > 1:
        offer(
            "SpendFamilyTimeGoal",
            0.2 + q["social"] * (1 - a.get("connection", 50) / 100),
        )
    metasbdi.offers(w, a, p, offer)
    learn.offer(w, a, options)
    obras.propose(w, a, options, TASKS[obras.JOB])
    options = viajes.reachable(w, a, options)
    piramide.reorder(w, a, options)
    biografia.recall(w,a,p,options)
    joy, safe, hope = p["axes"]
    fuzzy = emociones.active(w, "difuso")
    for o in options:
        o["lambda"] = emociones.susceptibility(o["id"])
    if "phi" not in p:
        p["phi"] = emociones.phi(tuple(p["axes"]))
    result = dict(happiness=joy, security=safe, hope=hope, fuzzy=fuzzy, phi=p["phi"], options=options)
    if piramide.integral(w):
        result["weights"] = list(piramide.WEIGHTS)
    return result


def schedule(w, people):
    if not enabled(w) or not (viajes.EARLIEST if viajes.enabled(w) else 960) <= w["minute"] < 1080:
        return
    book = w["lab"]["socialBook"]["people"]
    for a in people.values():
        p = book[a["uid"]]
        d = p.get("intention")
        if (
            not d
            or d["day"] != w["day"]
            or d.get("done")
            or d.get("blocked")
            or d["home"] != a["home"]
        ):
            continue
        if (
            a["absent"]
            or a["assignment"]
            or a["outing"]
            or a["careDuty"]
            or a["houseTask"]
        ):
            continue
        d=biografia.alternative(w,a,p,d)
        o = next(o for o in d["options"] if o["id"] == d["selected"])
        if o.get("workHome") and (
            not obras.enabled(w) or d["learningMode"] != learn.mode(w)
        ):
            continue
        if o.get("metric") and (
            d.get("learningMode") != learn.mode(w)
            or (o["metric"] == "coverage" and w["minute"] >= 1020)
        ):
            continue
        a.update(assignment=o["action"], destX=o["x"], destY=o["y"])


def proposals(w, residents=()):
    if not enabled(w) or not (viajes.EARLIEST if viajes.enabled(w) else 960) <= w["minute"] < 1020:
        return {}
    # Una solicitud presencial programada ocupa el turno antes del selector.
    from math import hypot

    caring = {
        r["caregiver"]
        for r in residents
        if r.get("caregiver")
        and not r.get("spontaneous")
        and r["served"] < r["target"]
        and not r["commuting"]
        and (
            r["mapX"] is None
            or hypot(r["mapX"] - r["homeX"], r["mapY"] - r["homeY"]) < 2.499999
        )
    }
    result = {}
    for a in w["farmers"]:
        p = w["lab"]["socialBook"]["people"][a["uid"]]
        if p.get("intention", {}).get("day") == w["day"]:
            continue
        if (
            w["minute"] < viajes.start(w, a) + a["id"] % 30
            or a.get("goal", -1) >= 0
            or a["uid"] in caring
            or a.get("houseTask")
            or a.get("energy", 90) < 18
            or a.get("absent")
            or a.get("assignment")
            or a.get("outing")
        ):
            continue
        result[a["uid"]] = agenda(w, a, p)
    return result


def confirm(w, a, p):
    if d := a.pop("decision", None):
        d.update(
            day=w["day"],
            tick=w["tick"],
            home=a["home"],
            minutes=0,
            beliefs=p["beliefs"],
            learningMode=learn.mode(w),
            emotionWeight=knob(w, "emotion"),
            variability=knob(w, "variability"),
            criteria=criterios.profile(w, a),
            context={
                k: w["lab"]["people"][str(a["id"])].get(k)
                for k in ("skill", "curiosity", "ambition", "social")
            },
            condition=w["homes"][a["home"] - 1].get("condition"),
        )
        if biografia.enabled(w):
            d["situation"]=biografia.context(a)
        d["uid"] = a["uid"]
        option = learn.selected(d)
        if option.get("workHome"):
            obras.accept(w, a, d, option)
        if option.get("metric") == "condition":
            gap = option["target"] - d["condition"]
            blocks = max(
                1, min(3, ceil((gap - 1e-8) / 0.15), (1080 - w["minute"]) // 10)
            )
            d.update(plannedMinutes=10 * blocks, repairs=0, improvement=0.0)
        p["intention"] = d
    d = p.get("intention")
    if (
        not d
        or d.get("done")
        or d.get("blocked")
        or d["day"] != w["day"]
        or not (viajes.EARLIEST if viajes.enabled(w) else 960) <= w["minute"] < 1080
    ):
        return
    key = d["selected"]
    option = learn.selected(d)
    metric = option.get("metric")
    if option.get("workHome") and (
        not obras.enabled(w) or d["learningMode"] != learn.mode(w)
    ):
        return
    if metric and d.get("learningMode") != learn.mode(w):
        return
    action = learn.ACTIONS[metric] if metric else TASKS[key]
    if a["action"] != action or a.get("assignment") != action:
        return
    d = dict(d, minutes=d["minutes"] + 1)
    p["intention"] = d
    if d["minutes"] % 10:
        return
    h = w["homes"][a["home"] - 1]
    q = w["lab"]["people"][str(a["id"])]
    if option.get("workHome"):
        if obras.execute(w, a, d, option) or d.get("blocked"):
            return
    elif metric == "condition":
        before = h["condition"]
        if before < option["target"] - 1e-8:
            inmuebles.improve(h, ferreteria.repair(w, h, 0.15, "Reparación de vivienda"))
            d["repairs"] = d.get("repairs", 0) + 1
            d["improvement"] = round(
                d.get("improvement", 0) + h["condition"] - before, 4
            )
        if h["condition"] < option["target"] - 1e-8 and d["minutes"] < d.get(
            "plannedMinutes", 10
        ):
            return
    elif key == "MaintainHouseGoal":
        inmuebles.improve(h, ferreteria.repair(w, h, 0.15, "Mantenimiento de vivienda"))
    elif key == "GetTrainingGoal":
        q["skill"] = min(1, q["skill"] + 0.003)
    elif key == "GetPriceListGoal":
        p.update(quoteDay=w["day"], quote=dict(w["shop"]["prices"]))
    elif key == "FindNewsGoal":
        p["forecast"] = dict(w["weather"])
    elif key == "SelfEvaluationGoal":
        p["accounts"] = dict(debt=h["debt"], cash=a["cash"])
    elif key == "LeisureActivitiesGoal":
        from .poblacion import leisure_spend
        leisure_spend(w, a)
    elif key in metasbdi.TASKS:
        if not metasbdi.execute(w, a, d, option):
            return
    d.update(done=w["tick"], stressAfter=a.get("stress"))
    event(
        w,
        "intención realizada",
        learn.KINDS[metric] if metric else GOALS[key][0],
        a["id"],
        a["home"],
    )


def observe(w):
    if w["minute"] == 959:
        obras.prepare(w)
    if w["minute"] == 1080:
        obras.close(w)
    if not enabled(w):
        return
    b = w["lab"]["socialBook"]
    if b.get("activityDay") != w["day"]:
        b.update(activityDay=w["day"], activity={}, transactions={})
    for a in w["farmers"]:
        confirm(w, a, b["people"][a["uid"]])
    counts = Counter(ACTIONS.get(a.get("action")) for a in w["farmers"])
    counts.update(
        ACTIONS.get(a.get("action")) for h in w["homes"] for a in h["relatives"]
    )
    for k, n in counts.items():
        if k:
            b["activity"][k] = b["activity"].get(k, 0) + n
    if w["minute"] == 1080:
        biografia.close(w)
        learn.close(w)
        plans = [
            p["intention"]
            for p in b["people"].values()
            if p.get("intention", {}).get("day") == w["day"]
        ]
        completed = [i for i in plans if i.get("done")]
        b["goalDays"] = [
            *b.get("goalDays", [])[-29:],
            dict(
                day=w["day"],
                people=len(plans),
                households=len({i["home"] for i in plans}),
                completed=len(completed),
                delta=round(
                    sum(i["stressAfter"] - i["stressBefore"] for i in completed)
                    / len(completed),
                    2,
                )
                if completed
                else None,
            ),
        ]
    for e in w["lab"]["outbox"]:
        detail = e.get("dialogue") or {}
        if detail.get("kind") == "asesoría" and detail.get("status") == "aceptada":
            key = EVENTS["asesoría aceptada"]
            b["transactions"][key] = b["transactions"].get(key, 0) + 1
        if k := EVENTS.get(e["kind"]):
            b["transactions"][k] = b["transactions"].get(k, 0) + 1


def report(w, home):
    b = w["lab"]["socialBook"]
    plans = [
        p["intention"]
        for p in b["people"].values()
        if p.get("intention", {}).get("day") == w["day"]
    ]

    def total(rows):
        return dict(
            selected=Counter(x["selected"] for x in rows),
            done=Counter(x["selected"] for x in rows if x.get("done")),
            households=len({x["home"] for x in rows}),
            minutes=sum(x["minutes"] for x in rows),
        )

    return dict(
        days=b.get("goalDays", []),
        cases=[
            dict(uid=i["uid"], goal=i["selected"], home=i["home"], minutes=i["minutes"])
            for i in plans
        ],
        catalog=catalog(),
        town=total(plans),
        family=total([x for x in plans if x["home"] == home]),
        activity=b.get("activity", {}),
        events=b.get("transactions", {}),
    )
