"""Preparación del terreno antes de sembrar (opción `preparacion`).

Fuente: WellProdSim, PeasantFamily/Tasks/L3Development/PrepareLandTask.java:
"56 horas para preparar una hectárea de cultivo" (3.360 minutos). En la tesis la
tarea avanza al doble si la familia tiene ayudante. En Matuya trabajan los adultos
libres del hogar titular, cada uno suma su tiempo; la parcela mide cerca de una
hectárea (los rendimientos de crops.json son por hectárea) (D).

Mientras falte trabajo, la parcela queda sembrada en espera: el cultivo no crece
(agro.Agronomy.day). Una parcela cosechada o sembrada de nuevo (versión distinta)
pide otra preparación.
"""

from .evidence import event

ACTION = "Preparando terreno"
WORK = 56 * 60  # minutos para preparar una hectárea (tesis: PrepareLandTask, 56 h)
WINDOW = (420, 960)  # 07:00 a 16:00 (D)
COMMONS_CREW = 3  # adultos por parcela comunal en minga (D)
REACH = 2.0  # (D) media parcela: a esta distancia del centro se está trabajando en ella


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("preparacion", False)


def holder_home(w, z):
    uid = z.get("tenant") or z.get("owner")
    a = next((a for a in w["farmers"] if a["id"] == uid), None) if uid else None
    return a["home"] if a else 0


def validate(z):
    """Una labor solo es válida en la versión y el uso que la originaron."""
    if not z.get("cycle") or z.get("use") or z.get("prepared") != z.get("version"):
        z.pop("prep", None)
        z.pop("prepared", None)


def mark(w):
    """A medianoche: las parcelas recién sembradas (edad 0 o 1: el día agrícola corre antes)
    piden preparación una vez por versión."""
    for z in w["plots"]:
        validate(z)
        if (z.get("cycle") and not z.get("use") and z.get("age", 0) <= 1
                and z.get("prepared") != z.get("version")):
            z["prep"] = WORK
            z["prepared"] = z.get("version")
            z["stage"] = ACTION


def schedule(w, people):
    if not enabled(w):
        return
    if w["minute"] == 0:
        mark(w)
    if not WINDOW[0] <= w["minute"] < WINDOW[1]:
        return
    from . import faenas
    for z in w["plots"]:
        if z.get("prep", 0) <= 0:
            continue
        home = holder_home(w, z)
        if home:
            crew = [a for a in faenas.adults(w, home) if a.get("age", 30) >= 15]
            # Minga convocada por el hogar (metasbdi.LookForCollaborationGoal).
            from .metasbdi import helpers, HELPERS
            for other in helpers(w, home):
                crew += [a for a in faenas.adults(w, int(other)) if a.get("age", 30) >= 15][:HELPERS]
        else:
            # Parcela comunal: la preparan, en minga, hasta COMMONS_CREW adultos libres de
            # su comunidad (D).
            groups = w.get("society", {}).get("groups", [])
            c = z.get("community")
            ids = set(groups[c]["members"]) if c is not None and c < len(groups) else set()
            crew = [a for a in w["farmers"]
                    if a["id"] in ids and a.get("age", 30) >= 15 and faenas.free(w, a)][:COMMONS_CREW]
        for a in crew:
            if faenas.free(w, a):
                a.update(assignment=ACTION, destX=z["x"], destY=z["y"])


def observe(w):
    if not enabled(w):
        # Sin la opción nadie prepara: lo pendiente se da por hecho para no congelar parcelas.
        for z in w["plots"]:
            if z.pop("prep", None) and z.get("cycle"):
                from .agro import Agronomy
                Agronomy().stage(z)
        return
    workers = [a for a in w["farmers"] if a.get("action") == ACTION]
    if not workers:
        return
    for i, z in enumerate(w["plots"]):
        if z.get("prep", 0) <= 0:
            continue
        # Quien trabaja está sobre la parcela (destX se limpia cada minuto).
        crew = [a for a in workers if abs(a["x"] - z["x"]) <= REACH and abs(a["y"] - z["y"]) <= REACH]
        if not crew:
            continue
        # Tesis (recursos): cada quien trabaja con una herramienta del hogar titular.
        from . import recursos
        crew = recursos.crew(w, z, crew)
        if not crew:
            if z.get("toolsDay") != w["day"]:
                z["toolsDay"] = w["day"]
                event(w, "faltante", f"P{i + 1} sin herramientas para preparar", 0,
                      recursos.home_of(w, z), i)
            continue
        recursos.wear(w, z, len(crew))
        # Tesis: el factor de productividad escala el avance del trabajo (emociones.py).
        from .emociones import productivity
        z["prep"] -= sum(productivity(w, a["uid"]) if "uid" in a else 1.0 for a in crew)
        from . import aperos, finca
        finca.work(w, z, len(crew))
        z["prep"] -= aperos.boost(w, z, crew, recursos.home_of(w, z))
        if z["prep"] <= 0:
            z.pop("prep")
            from .agro import Agronomy
            Agronomy().stage(z)
            event(w, "siembra", f"P{i + 1} preparada: empieza el ciclo", crew[0]["id"], crew[0]["home"], i)
