"""Coordinación de escenarios. Las opciones y las memorias viajan con el mundo."""

from . import ebdi, aprendizaje, agenda, inmuebles, vivienda, circuito, empresas, transporte, movilidad, transito, ritmos, pueblo
from . import incertidumbre as risk
from . import dynamics, perception, livelihoods, commons, households, initiatives
from .evidence import event, profile, climate

from . import lifecourse, bonds, municipal, territorio, oficios, memoria, gobierno, banco, semillas, ferreteria, circulacion, granja, fabricas, faenas, selva, peligros, clima, plagas, credito, choques, preparacion, adjudicacion, via, baldios, parametros, emociones, indices, poblacion, perturbaciones, capacitacion, yuca, talleres, abasto, plaza, tendero, viajes, salud, siembra, respuesta, cementerio, madera, energia, piramide, cultivos, hato, linderos, aperos, amplio, finca, escala, libros, civil, allegados

FLAGS = dict(
    ebdi=True,
    reflection=True,
    careers=True,
    infrastructure=True,
    housingMarket=True,
    mortgages=True,
    psychology=True,
    socialLife=True,
    lifePlans=True,
    initiatives=False,
    council=False,
    workshops=False,
    maintenance=True,
    regionalSkills=True,
    personality=True,
    households=True,
    roads=True,
    avoidance=True,
    commerce=True,
    enterprises=True,
    vehicles=True,
    mobility=True,
    traffic=True,
    rhythms=True,
    costumbres=True,
    despensas=True,
    **{k:True for k in pueblo.emergencia.FLAGS},
    **{k:True for k in pueblo.SWITCHES},
    coordination=True,
    credit=False,
    water=True,
    climate=True,
    culture=True,
    migration=False,
    drought=False,
    closure=False,
    crisis=False,
    demography=False,
    relations=False,
    auxilio=False,
    gobierno=False,
    redVial=False,
    transferencias=False,
    sinMagia=False,
    selva=False,
    fronteraAgricola=False,
    peligros=False,
    clima=False,
    fao56=False,
    gradosDia=False,
    contagio=False,
    creditoFormal=False,
    radiacion=False,
    preparacion=False,
    choques=False,
    adjudicacion=False,
    viaLluvia=False,
    anegamiento=False,
    interesInformal=False,
    baldios=False,
    indicesTesis=False,
    productividad=False,
    apreciacion=False,
    difuso=False,
    poblacionTesis=False,
    recursos=False,
    metasTesis=False,
    perturbaciones=False,
    capacitacion=False,
    lluviaTesis=False,
    angstrom=False,
    pAjustada=False,
    biomasaTesis=False,
    yuca=False,
    abasto=False,
    plaza=False,
    tendero=False,
    viajes=False,
    saludReal=False,
    aprendeSiembra=False,
    respuesta=False,
    busReal=False,
    cedePaso=False,
    cementerio=False,
    madera=False,
    energia=False,
    piramide=False,
    bdiIntegral=False,
    cultivosBolivar=False,
    hato=False,
    linderos=False,
    aperos=False,
    bienestarAmplio=False,
    cuentasFinca=False,
    escalaReal=False,
    libros=False,
    registroCivil=False,
    casaFamiliar=False,
)


def setup(w, seed=381):
    if "lab" in w:
        for k, v in FLAGS.items():
            w["lab"]["flags"].setdefault(k, v)
        w["lab"].setdefault("learningMode", "C")
        risk.setup(w)
        dynamics.setup(w)
        lifecourse.setup(w)
        bonds.setup(w)
        parametros.apply(w)
        return
    w["lab"] = dict(
        mode="C",
        learningMode="C",
        seed=seed,
        flags=FLAGS.copy(),
        events=[],
        outbox=[],
        counts={},
        people={},
        started=w["tick"],
        policy="turns",
    )
    risk.setup(w)
    if w["tick"] == 0:
        lifecourse.initial_children(w)
    perception.setup(w)
    for module in (commons, households, livelihoods, dynamics):
        module.setup(w)
    lifecourse.setup(w)
    bonds.setup(w)
    event(w, "inicio", "Matuya · configuración inicial")


def configure(w, c):
    l = w["lab"]
    k = c.get("key")
    v = c.get("value")
    if not isinstance(k, str):
        raise ValueError("Escenario inválido")
    if k == "learningMode" and isinstance(v, str) and v in aprendizaje.MODES:
        l[k] = v
    elif k in risk.DEFAULTS:
        risk.configure(w, k, v)
    elif k == "incident":
        risk.start(w, v, True, c.get("peak"), c.get("hours"))
    elif k == "mode" and v in ("A", "B", "C"):
        if v != l["mode"]:
            l.update(mode=v, mail=[], requests=[], permits={})
            for case in l["cases"].values():
                case["known"] = {a: m for a, m in case["known"].items() if not m["via"]}
    elif k == "policy" and v in ("current", "turns", "emergency"):
        l[k] = v
    elif k == "param":
        return parametros.configure(w, c.get("name"), v)
    elif k in FLAGS and type(v) == bool:
        l["flags"][k] = v
        if k == "closure" and "via" in w:
            # La decisión manual prevalece sobre el temporizador de reapertura.
            w["via"]["auto"] = False
        if k == "viaLluvia" and not v and w.get("via", {}).get("auto"):
            via.day(w)
    elif k in ("balance", "ages") and v is True:
        if not w["paused"] or w["tick"] != l["started"]:
            raise ValueError("Ajuste solo al inicio de una copia pausada")
        return getattr(dynamics, k)(w)
    elif k == "signal" and type(v) == int and 0 <= v < len(w["plots"]):
        z = w["plots"][v]
        if z["alert"] or z["pest"] or z["crop"] == "empty":
            raise ValueError("Usa un cultivo sin alerta")
        z["alert"] = True
        perception.register(w, v, "ensayo", True)
    elif k == "lease":
        return livelihoods.lease(w, c)
    elif k == "proposal":
        return commons.propose(w)
    elif k == "build":
        return households.build(w, c)
    else:
        raise ValueError("Opción desconocida")
    event(w, "política", f"{k} → {v}")


def crops(w):
    """Al abrir un mundo guardado: sus cultivos entran a las tablas antes del primer paso.

    A medianoche las plantas crecen antes de `before`, así que un reinicio en el minuto 1439 no los encontraba.
    """
    flags = (w.get("lab") or {}).get("flags", {})
    if flags.get("yuca") or w.get("yucaReady"):
        yuca.register()
    if flags.get("cultivosBolivar") or w.get("cultivosReady"):
        cultivos.register()


def before(w):
    l = w["lab"]
    parametros.apply(w)
    flags = l["flags"]
    risk.advance(w)
    transporte.advance(w)
    if flags.get("yuca") or w.get("yucaReady"):
        # Un mundo que ya tuvo yuca la conserva (parcelas y despensas la tienen), también tras
        # reiniciar el servidor o apagar la opción. Inventarios al día cada medianoche.
        yuca.register()
        if w["minute"] == 0 or not w.get("yucaReady"):
            yuca.ensure(w)
            w["yucaReady"] = True
    cultivos.ready(w)
    escala.ready(w)
    if w["minute"] == 0 and flags["climate"]:
        w["weather"] = clima.weather(w) if flags.get("clima") else climate(w)
        w["weather"].update(fao56=bool(flags.get("fao56")), gdd=bool(flags.get("gradosDia")),
                            contagio=bool(flags.get("contagio")), radiacion=bool(flags.get("radiacion")),
                            anegamiento=bool(flags.get("anegamiento")),
                            pAjustada=bool(flags.get("pAjustada")), biomasaTesis=bool(flags.get("biomasaTesis")),
                            cultivosBolivar=bool(flags.get("cultivosBolivar")))
        choques.day(w)
        via.day(w)
        if flags.get("fao56"):
            from .agro import assign_soils
            from .evidence import stream as _stream
            assign_soils(w, _stream)
    if w["minute"] == 540:
        credito.day(w)  # horario del banco: cuotas y solicitudes
        adjudicacion.day(w)
        baldios.day(w)
    if flags["relations"] and w["minute"] % 60 == 0:
        dynamics.reconcile(w)
    tension = {}
    if flags["relations"]:
        for key in l["dynamics"]["tensions"]:
            u = int(key.split("-")[0])
            tension[u] = tension.get(u, 0) + 1
    people = {a["id"]: a for a in w["farmers"]}
    for a in people.values():
        p = profile(w, a)
        a.update(
            assignment="",
            helpHome=0,
            absent=p["away"] > w["day"],
            pressure=risk.pressure(w, a, a["home"]),
            friction=min(4, tension.get(a["id"], 0)),
            curiosity=p["curiosity"],
            duty=p["duty"],
            resilience=p["resilience"],
        )
    livelihoods.day(w, people)
    tenants = {z["tenant"] for z in w["plots"] if z["tenant"]}
    for a in people.values():
        a["rents"] = a["id"] in tenants
    territorio.start(w)
    if vivienda.enabled(w) and not l.get("titlesInitialized"):
        vivienda.register(w)
        l["titlesInitialized"]=True
    oficios.prepare(w, people)
    ebdi.update(w)
    emociones.prepare(w)
    commons.day(w, people)
    if w["minute"] == 0:
        respuesta.tanks(w)
    households.day(w, people)
    if w["minute"] == 330:
        initiatives.morning(w, people)
        if flags["lifePlans"]:
            lifecourse.plan(w, people)
    perception.prepare(w, people)


def schedule(w):
    people = {a["id"]: a for a in w["farmers"]}
    commons.assign(w, people)
    oficios.assign(w, people)
    households.assign(w, people)
    if w["minute"] == 359:
        circuito.prepare(w,people)
    initiatives.schedule(w, people)
    bonds.schedule(w, people)
    lifecourse.learn(w)
    if w["lab"]["flags"]["lifePlans"]:
        lifecourse.assign(w, people)
    agenda.invite(w,people)
    agenda.schedule(w,people)
    empresas.prepare(w,people)
    vivienda.prepare(w,people)
    ebdi.schedule(w, people)
    movilidad.prepare(w,people)
    transito.prepare(w,people)
    pueblo.prepare(w)
    ritmos.prepare(w,people)
    selva.schedule(w, people)
    salud.schedule(w, people)
    respuesta.schedule(w, people)
    linderos.schedule(w, people)
    plaza.schedule(w, people)
    madera.schedule(w, people)
    faenas.schedule(w, people)
    abasto.schedule(w, people)
    preparacion.schedule(w, people)
    civil.schedule(w, people)
    # Al final: un entierro y encender la planta pasan por delante de las demás faenas.
    energia.schedule(w, people)
    cementerio.schedule(w, people)


def after(w, accounts):
    l = w["lab"]
    for a in w["farmers"]:
        p = profile(w, a)
        old = accounts[a["id"]]
        if (a["x"], a["y"]) != (old["x"], old["y"]):
            p["travel"] += 1
        case = l["cases"].get(str(a["focus"]))
        if case and a["effect"] == "visit":
            case["visits"] += 1
        if a.get("reason") != old.get("reason") and (
            a.get("reports") or a.get("assignment")
        ):
            event(
                w,
                "decisión",
                f"{a['action']} · {a['reason']} · {a.get('alternatives', 0)} opciones de parcela · avisos {a.get('reports', [])}",
                a["id"],
                a["home"],
                a["focus"],
            )
        if a["effect"] == "inspect":
            perception.close(w, a["focus"], a)
        if a.get("stranded") and not old.get("stranded"):
            event(w, "sin ruta", f"C{a['id']} · camino bloqueado", a["id"], a["home"])
    if l["flags"]["avoidance"] and l["flags"]["roads"]:
        totals = l.setdefault(
            "passages", dict(start=w["tick"], detours=0, waits=0, yields=0)
        )
        outside = [a for a in w["farmers"] if not a.get("indoors")]
        outside.extend(
            r for h in w["homes"] for r in h["relatives"] if r.get("mapX") is not None
        )
        for code, key in (
            ("desvío", "detours"),
            ("espera", "waits"),
            ("cede", "yields"),
        ):
            totals[key] += sum(a.get("passage") == code for a in outside)
        totals["outside"] = len(outside)
        totals["running"] = sum(a.get("gait") == "Corriendo" for a in outside)
        totals["waiting"] = sum(a.get("passage") == "espera" for a in outside)
    ritmos.observe(w)
    selva.observe(w)
    viajes.observe(w)
    salud.observe(w)
    respuesta.observe(w)
    plaza.observe(w)
    tendero.observe(w)
    faenas.observe(w)
    abasto.observe(w)
    cementerio.observe(w)
    linderos.observe(w)
    finca.observe(w)
    madera.observe(w)
    preparacion.observe(w)
    peligros.observe(w)
    baldios.observe(w)
    pueblo.after(w)
    movilidad.settle(w)
    oficios.account(w)
    agenda.agree(w)
    agenda.observe(w)
    empresas.observe(w)
    vivienda.settle(w)
    if w["minute"] == 359 and circuito.active(w):
        circuito.decide(w)
    municipal.account(w, bonds.JOBS)
    households.account(w)
    commons.account(w)
    if l["flags"]["workshops"]:
        initiatives.account(w, {a["id"]: a for a in w["farmers"]})


def flush(w, history):
    rows = w["lab"]["outbox"]
    if rows and history:
        history.lab(rows)
    rows.clear()


def bridge(w, data, engine):
    flags = w["lab"]["flags"]
    data.update(
        vehicles=transito.obstacles(w),
        agendas=ebdi.proposals(w, data.get("residents", [])),
        choiceSeed=w["lab"]["seed"],
        variability=risk.knob(w, "variability"),
        emotionWeight=risk.knob(w, "emotion"),
        limited=w["lab"]["mode"] != "A",
        personal=flags["personality"],
        routing=flags["roads"],
        avoidance=flags["avoidance"] and flags["roads"],
        patience=bool(flags.get("cedePaso")),
    )
    if data["avoidance"] and data.get("residents") and transito.active(w):
        data["incoming"] = transito.obstacles(w, upcoming=True)
    if flags.get("auxilio"):
        transito.auxilio.bridge(w, data, {a["uid"]: a for a in w["farmers"]})
    if not data["routing"]:
        engine.network = None
        return
    fences = tuple(i for i, z in enumerate(w["plots"]) if z["fenced"])
    # AX11: clases de vía por medio de transporte y río del mapa ampliado.
    data.update(half=w.get("town", {}).get("half", 0), modal=bool(flags.get("redVial")))
    signature = (
        data["half"],
        data["modal"],
        w.get("townRevision", 0),
        inmuebles.obstacles(w),
        talleres.walls(w),
        cementerio.walls(w),
        energia.walls(w),
        flags["closure"],
        fences,
        tuple(h.get("level", 1) for h in w["homes"]),
    )
    if getattr(engine, "network", None) == signature:
        return
    engine.network = signature
    data["walls"] = road_walls(w, fences)


def road_walls(w, fences):
    """Geometría compartida por BESA y las pruebas del plano del visor."""
    walls = [[h["x"], h["y"], 0.86, 0.52] for h in w["homes"]]
    walls.extend([x,y,1,.85] for x,y in inmuebles.obstacles(w))
    walls.extend(talleres.walls(w))
    walls.extend(list(r) for r in (*cementerio.walls(w), *energia.walls(w)))
    walls.extend(
        [
            [0, 0, 1.4, 1.4],
            [-6, 11, 2.6, 1.05],
            [1.5, 11.5, 2.45, 1.1],
            [9.3, 10.5, 1.6, 1.25],
            [-16, 11, 2.2, 1.04],
            [17, 11, 2.2, 1.04],
            [-6, -16, 1.6, 1.25],
            [-15.4, 1.9, 2.1, 1.05],
            [15.3, 1.9, 2.1, 1.05],
        ]
    )
    for i in fences:
        z = w["plots"][i]
        walls.append([z["x"], z["y"], 1.91, 1.85, 1])
    if w["lab"]["flags"]["closure"]:
        walls.append([0, 28, 5, 0.25])
    # Monte en tala o ya abierto: se puede caminar por él (Paths.java, entradas de 6 valores).
    walls.extend(selva.opening(w))
    return walls
