"""Las metas pendientes de la tesis entran a la deliberación BESA (opción `metasTesis`).

Cada meta tiene, como en WellProdSim (wpsSimulator, PeasantFamily/Goals), una condición de
detección sobre lo que la persona sabe, una contribución de base c_g y una tarea. Aquí se
ofrecen en la tarde (ebdi.agenda) y compiten en Ebdi.java con las demás: nadie las ejecuta por
regla. Las que ya eran reglas del mundo (comprar semilla, insumos y abono, ir a la feria) esperan
la decisión mientras la opción está encendida.

Contribuciones de base (tesis, evaluateContribution de cada meta): conseguir herramientas, agua,
semilla, insumos, abono o animales 1,0; sembrar 0,98; preparar el terreno 0,95; pedir auxilio
0,9; derrochar tiempo y recursos 0,1; convocar minga con la segunda base de reglas difusas
(afinidad social y ϕ), o 0,6 sin emociones.

Condiciones de detección (tesis, detectGoal), con lo que Matuya sabe:
- Herramientas: menos herramientas que adultos con terreno por preparar, o ninguna (recursos.py).
- Agua: parcelas secas del hogar y sin agua comprada para regarlas (recursos.py).
- Semilla: una parcela del hogar espera semilla (semillas.py).
- Insumos: el hogar ya intentó controlar una plaga sin insumo, o no tiene y ve una alerta.
- Abono: una parcela del hogar con fertilidad bajo la meta de ferreteria.py y sin abono guardado.
- Animales: hay plata, comida para alimentarlos una semana y cupo (granja.py).
- Sembrar: una parcela del hogar sin cultivo (no potrero).
- Preparar: una parcela del hogar con preparación pendiente.
- Pedir auxilio: el hogar pasó hambre el último día o tiene menos de 15.000 COP (tesis,
  SearchForHelpAndNecessityGoal: money ≤ 15000).
- Convocar minga: más de una jornada de preparación pendiente y sin ayuda comprometida.
- Derrochar: tiene dinero (tesis: money > 0).

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from .evidence import event, profile

SHOP = (-6, 10)  # tienda y ferretería (ebdi: consulta de precios)
PRICE_C = 1.0  # c_g de las metas de conseguir recursos (tesis)
PLANT_C = 0.98  # c_g de sembrar (tesis, PlantCropGoal)
PREPARE_C = 0.95  # c_g de preparar el terreno (tesis, PrepareLandGoal)
HELP_C = 0.9  # c_g de pedir auxilio (tesis, SearchForHelpAndNecessityGoal)
WASTE_C = 0.1  # c_g de derrochar tiempo y recursos (tesis, WasteTimeAndResourcesGoal)
COLLAB_C = 0.6  # c_g de convocar minga sin emociones (tesis, LookForCollaborationGoal)
HELP_COP = 15_000  # dinero bajo el cual se pide auxilio (tesis, SearchForHelpAndNecessityGoal)
PREPARE_MIN = 60  # minutos de trabajo de una intención de preparar en la tarde (D)
INPUT_BUY = 2  # controles fitosanitarios por compra (D)
HELPERS = 2  # adultos de un hogar convocado que ayudan en la minga (D)
HELP_DAYS = 3  # días que dura el compromiso de ayudar (D)

TASKS = {
    "ObtainToolsGoal": "Comprando herramienta",
    "ObtainWaterGoal": "Pagando agua de riego",
    "ObtainSeedsGoal": "Comprando semilla",
    "ObtainPesticidesGoal": "Comprando insumo fitosanitario",
    "ObtainSuppliesGoal": "Comprando abono",
    "ObtainLivestockGoal": "Apartando animales para la feria",
    "PlantCropGoal": "Sembrando",
    "PrepareLandGoal": "Preparando terreno",
    "SearchForHelpAndNecessityGoal": "Pidiendo ayuda a un vecino",
    "LookForCollaborationGoal": "Convocando minga",
    "WasteTimeAndResourcesGoal": "Gastando en la tienda",
}
# Actividades que ya hace el mundo y cuentan como evidencia de la meta.
ACTIONS = {
    "Ordeñando": "AttendToLivestockGoal",
    "Alimentando gallinas": "AttendToLivestockGoal",
    "Tumbando monte": "DeforestingLandGoal",
    "Haciendo queso": "ProcessProductsGoal",
    "Moliendo maíz": "ProcessProductsGoal",
    "Prensando palma": "ProcessProductsGoal",
}
# Eventos de la bitácora que cuentan como evidencia.
EVENTS = {"plan": "SeekPurposeGoal", "fábrica": "SellProductsGoal"}
LONG = {"PrepareLandGoal": PREPARE_MIN}


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("metasTesis", False)


def own_plots(w, home):
    from .emociones import holder_home
    return [(i, z) for i, z in enumerate(w["plots"]) if holder_home(w, z) == home]


def crops(w):
    from .agro import PROFILES
    out = ["corn", "rice", "beans", "yam"]
    if w["lab"]["flags"].get("yuca") and "cassava" in PROFILES:
        out.append("cassava")
    from . import cultivos
    if cultivos.enabled(w):
        out += [k for k in cultivos.NEW if k in PROFILES]
    return out


def offers(w, a, p, offer):
    """Ofrece las metas detectadas. `offer(key, base, place, **extra)` es el de ebdi.agenda."""
    if not enabled(w):
        return
    from . import recursos, granja, semillas, ferreteria
    from .credito import um
    h = w["homes"][a["home"] - 1]
    plots = own_plots(w, a["home"])
    from . import aperos
    if recursos.needs_tools(w, h) or aperos.wants(w, h):
        offer("ObtainToolsGoal", PRICE_C, SHOP)
    if recursos.needs_water(w, h):
        offer("ObtainWaterGoal", PRICE_C, SHOP)
    if semillas.enabled(w) and any(z.get("waitingSeed") for _, z in plots):
        offer("ObtainSeedsGoal", PRICE_C, SHOP)
    if h.get("needInput") or (h.get("inputs", 0) < 1 and any(z.get("alert") for _, z in plots)):
        offer("ObtainPesticidesGoal", PRICE_C, SHOP)
    from . import abasto
    stored = (abasto.bodega(h)["abono"] + abasto.bodega(h)["compost"] / abasto.COMPOST_PER_ABONO
              + abasto.pending(w, h["id"], "abono") + abasto.pending(w, h["id"], "compost") / abasto.COMPOST_PER_ABONO
              if abasto.enabled(w) else h.get("abono", 0))
    if ferreteria.enabled(w) and stored < 1 and any(
            z["crop"] != "empty" and z.get("fertility", 100) < ferreteria.FERTILITY_GOAL for _, z in plots):
        offer("ObtainSuppliesGoal", PRICE_C, SHOP)
    if granja.enabled(w) and wants_animals(w, h):
        offer("ObtainLivestockGoal", PRICE_C, SHOP)
    empty = [(i, z) for i, z in plots if z["crop"] == "empty" and not z.get("use")
             and not z.get("waitingSeed") and z.get("soilFit", True)]
    if empty:
        i, z = empty[0]
        offer("PlantCropGoal", PLANT_C, (z["x"], z["y"]), plot=i)
    pending = [(i, z) for i, z in plots if z.get("prep", 0) > 0]
    if pending:
        i, z = pending[0]
        offer("PrepareLandGoal", PREPARE_C, (z["x"], z["y"]), plot=i)
        if z["prep"] > 480 and not helpers(w, a["home"]):
            other = contact_home(w, a)
            if other:
                offer("LookForCollaborationGoal", collaboration(w, a, p), (other["x"], other["y"]), peer=other["id"])
    food = h.get("food") or {}
    cash = sum(x["cash"] for x in w["farmers"] if x["home"] == a["home"])
    if food.get("missing", 0) > 1e-6 or cash <= um(HELP_COP):
        other = contact_home(w, a)
        if other:
            offer("SearchForHelpAndNecessityGoal", HELP_C, (other["x"], other["y"]), peer=other["id"])
    if a["cash"] > 0:
        offer("WasteTimeAndResourcesGoal", WASTE_C, SHOP)


def collaboration(w, a, p):
    from . import emociones, poblacion
    if not emociones.active(w, "difuso"):
        return COLLAB_C
    phi = p.get("phi") or emociones.phi(tuple(p["axes"]))
    return emociones.social_contribution(poblacion.affinity(w, a["home"], "social"), phi)


def contact_home(w, a):
    """El hogar de la primera persona conocida que vive en otra casa (perfil de contactos)."""
    people = {x["id"]: x for x in w["farmers"]}
    for i in profile(w, a).get("contacts", []):
        b = people.get(i)
        if b and b["home"] != a["home"]:
            return w["homes"][b["home"] - 1]
    return None


def helpers(w, home):
    if not enabled(w) or not w.get("homes"):
        return []
    h = w["homes"][home - 1]
    return [k for k, until in h.get("helpers", {}).items() if until >= w["day"]]


def wants_animals(w, h):
    from . import granja
    if h.get("fairIntent", -99) > w["day"] - 7:
        return False
    family = [x for x in w["farmers"] if x["home"] == h["id"]]
    animals = h.get("animals") or {}
    pantry = h.get("pantry", {})
    feed = sum(pantry.get(k, 0.0) for k in granja.FEED_ORDER)
    herd = sum(animals.get(k, 0) * x["feed"] for k, x in granja.SPECIES.items())
    hens = granja.HENS_LOT * granja.SPECIES["gallinas"]["feed"]
    return (sum(x["cash"] for x in family) >= granja.HENS_CASH and animals.get("gallinas", 0) < granja.HENS_MAX
            and feed >= granja.FEED_DAYS * (herd + hens))


def execute(w, a, d, option):
    """La tarea de la meta elegida, al cumplir el tiempo en el lugar. Devuelve False si espera."""
    key = option["id"]
    if key in LONG and d["minutes"] < LONG[key]:
        return False
    from . import recursos, semillas, ferreteria, emociones, poblacion
    h = w["homes"][a["home"] - 1]
    family = [x for x in w["farmers"] if x["home"] == a["home"]]
    if key == "ObtainToolsGoal":
        from . import aperos
        if recursos.needs_tools(w, h) or not aperos.buy(w, a):
            recursos.buy_tool(w, a)
    elif key == "ObtainWaterGoal":
        recursos.buy_water(w, a)
    elif key == "ObtainSeedsGoal":
        seeds(w, a)
    elif key == "ObtainPesticidesGoal":
        buy_inputs(w, a, family)
    elif key == "ObtainSuppliesGoal":
        got = ferreteria.buy(w, "abono", 1, family, "Abono guardado", a["home"])
        from . import abasto
        if abasto.enabled(w):
            abasto.bodega(h)["abono"] += int(got)  # lo que había en la tienda; lo demás viene en camino
        else:
            h["abono"] = h.get("abono", 0) + int(got)
    elif key == "ObtainLivestockGoal":
        h["fairIntent"] = w["day"]
        event(w, "granja", f"H{a['home']} decide comprar animales en la próxima feria", a["id"], a["home"])
    elif key == "PlantCropGoal":
        plant(w, a, option.get("plot"), d)
    elif key == "SearchForHelpAndNecessityGoal":
        from . import perturbaciones
        if perturbaciones.enabled(w) and perturbaciones.criminal(w, a["home"]):
            # Tesis: la familia con afinidad criminal roba en vez de pedir.
            perturbaciones.steal(w, a, option["peer"])
            return True
        other = w["homes"][option["peer"] - 1]
        asks = other.setdefault("asked", {})
        asks[str(a["home"])] = w["day"]
        event(w, "auxilio vecinal", f"H{a['home']} pide ayuda a H{other['id']}", a["id"], a["home"], peer=other["id"])
    elif key == "LookForCollaborationGoal":
        other = w["homes"][option["peer"] - 1]
        h.setdefault("helpers", {})[str(other["id"])] = w["day"] + HELP_DAYS
        event(w, "minga", f"H{a['home']} convoca a H{other['id']} a preparar terreno", a["id"], a["home"], peer=other["id"])
    elif key == "WasteTimeAndResourcesGoal":
        if poblacion.leisure_spend(w, a, "Derroche") > 0:
            emociones.appraise(w, a["uid"], "LEISURE", "FAMILY", "MONEY")
    return True


def seeds(w, a):
    from . import semillas, ferreteria
    from .agro import Agronomy
    for i, z in own_plots(w, a["home"]):
        if "waitingSeed" not in z or not semillas.complete(w, z, shop=True):
            continue
        ferreteria.fertilize(w, z, semillas.holder(w, z))
        Agronomy().plant(z)
        event(w, "siembra", f"P{i + 1} sembrada con semilla comprada por H{a['home']}", a["id"], a["home"], i)


def buy_inputs(w, a, family):
    from . import semillas, externo
    from .trading import wallet, pay
    s = w.get("shop")
    n = min(INPUT_BUY, int(wallet(family) / semillas.INPUT_PRICE)) if s else 0
    if n <= 0:
        event(w, "faltante", f"H{a['home']} sin dinero para insumo fitosanitario", a["id"], a["home"],
              amount=semillas.INPUT_PRICE)
        return
    pay(family, n * semillas.INPUT_PRICE)
    s["cash"] += n * (semillas.INPUT_PRICE - semillas.INPUT_COST)
    externo.salida(w, "insumos fitosanitarios", n * semillas.INPUT_COST)
    h = w["homes"][a["home"] - 1]
    h["inputs"] = h.get("inputs", 0) + n
    h.pop("needInput", None)


def expected(w, p, crop):
    """Valor esperado por día de un cultivo con lo que la persona sabe de precios (D)."""
    from .agro import PROFILES
    prices = (p.get("quote") or w.get("shop", {}).get("prices") or {})
    x = PROFILES[crop]
    from .cultivos import reference
    return reference(w, crop) * prices.get(crop, 0.0) / x["days"]


def plant(w, a, i, d):
    from . import semillas
    from .agro import Agronomy
    if i is None or w["plots"][i]["crop"] != "empty":
        return
    z = w["plots"][i]
    p = w["lab"]["socialBook"]["people"][a["uid"]]
    crop = max(crops(w), key=lambda c: (expected(w, p, c), c))
    from . import cultivos, siembra
    if crop in cultivos.NEW and not siembra.stakes(w, a, crop):
        return
    z["crop"] = crop
    z.pop("use", None)
    want = semillas.need(z) if semillas.enabled(w) else 0.0
    got = semillas.obtain(w, z, want, shop=True) if want > 0 else 0.0
    z["version"] = z.get("version", 0) + 1
    if want - got > 1e-9:
        z["seedKg"] = got
        semillas.fallow(w, z, want - got, Agronomy())
        return
    Agronomy().plant(z)
    d["crop"] = crop
    event(w, "siembra", f"P{i + 1} sembrada de {crop} por decisión de C{a['id']}", a["id"], a["home"], i)
