"""Vecinos que invaden y monocultivo de palma (opción `linderos`).

Trabajo futuro de la tesis (sección 8.2): «incluir interacciones con monocultivos» y «simular diferentes tipos de
vecinos invasores».

El pueblo está rodeado de monte. Detrás hay dos fincas grandes: una ganadería y una de búfalos. Mientras el monte está
en pie, los animales no pasan. **Donde alguien tumbó el monte queda un portillo**, y de noche entran a la parcela
vecina, comen y pisan el cultivo. El búfalo rompe la cerca; la res casi siempre la respeta.

- Nadie se entera hasta que alguien los ve. Quien pasa y conoce a la familia le avisa.
- Alguien de la casa va a espantarlos. Desde el día siguiente reclama el daño; la finca paga, paga una parte o se niega.
- Después de una invasión la familia cerca la parcela: con material de la ferretería (que puede venir del aserradero) o,
  si no hay, con cerca viva, que no cuesta pero tarda un año en cerrar.

**Palma.** Una empresa ofrece arrendar parcelas junto a los portillos del oeste. La familia acepta si no tiene quién las
trabaje o si el canon supera lo que espera de su cultivo. Mientras dura el contrato la parcela no da comida y la palma
gasta agua del reservorio en los días secos.

La plata de los vecinos viene de fuera y queda en la cuenta externa.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import hypot

from .evidence import event, profile, stream
from . import externo

EPS = 1e-9
REACH = 7.0  # distancia del portillo a la parcela que alcanzan (una parcela y un camino)
NIGHT = 60  # entran a la 01:00 (D)
ENTER = 0.02  # probabilidad por noche con el portillo del todo abierto y sin cerca (D)
DRY = 1.6  # con el pasto seco entran más (D)
HERD = (2, 5)  # animales por entrada (D)
EATS = 0.25  # kg de cultivo que come y pisa un animal por minuto (D)
FENCE_STOPS = {"ganado": 0.95, "búfalos": 0.6}  # parte de las entradas que evita una cerca nueva (D)
BREAKS = {"ganado": 5.0, "búfalos": 30.0}  # puntos que le quitan a la cerca al pasar (D)
SIGHT = 9.0  # distancia a la que alguien ve los animales (D)
WARN = 15  # minutos que tarda el aviso a la familia (D)
DRIVE = 12  # minutos para sacarlos (D)
STAY = 1440  # si nadie los saca, se van al día (D)
CLAIM = (420, 600)  # reclamo: 07:00–10:00 desde el día siguiente (D)
CLAIM_DAYS = 4  # mañanas en que la familia lo intenta; después lo deja así (D)
CLAIM_MINUTES = 10  # (D)
PAYS = {"ganado": (0.45, 0.25), "búfalos": (0.25, 0.25)}  # paga todo, paga la mitad (D)
FENCE_UNITS = 60.0  # unidades de material para cercar una parcela (D)
FENCE_MINUTES = 240  # media jornada (D)
FENCE_HOURS = (360, 660)  # 06:00–11:00 (D)
FENCE_WEAR = 0.05  # puntos por día (D)
MEMORY = 90  # días en que la familia recuerda la invasión y busca cercar (D)
LIVE_DAYS = 365  # la cerca viva cierra en un año (D)
LIVE_MAX = 80.0  # y protege algo menos que una de postes (D)
WAITS = 14  # días buscando material antes de sembrar la cerca viva (D)

OFFER_EVERY = 30  # días entre dos rondas de la empresa de palma (D)
RENT = 6.0  # UM por parcela y mes: 75.000 COP (D)
LEASE = 5 * 365  # días de contrato (D)
PALM_WATER = 2.0  # unidades del reservorio por parcela de palma en un día seco (D)

CHASE = "Espantando ganado ajeno"
TALK = "Reclamando al vecino"
FENCE = "Cercando la parcela"


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("linderos", False)


def state(w):
    return w.setdefault("linderos", dict(inside={}, claims=[], entries=0, lost=0.0, paid=0.0, fences=0, leases=0, log=[]))


def side(z):
    """Búfalos al este y al sur; ganado en lo demás."""
    x, y = z["x"], z["y"]
    return "búfalos" if (x > 0 if abs(x) >= abs(y) else y < 0) else "ganado"


def opening(w, z):
    """Portillo más abierto junto a la parcela: (fracción tumbada, lote)."""
    best = 0.0, None
    for l in (w.get("selva") or {}).get("lots", {}).values():
        if hypot(l["x"] - z["x"], l["y"] - z["y"]) > REACH:
            continue
        cut = 1.0 if l["stage"] != "tala" else min(1.0, l["work"] / max(1, l.get("need", 9600)))
        if cut > best[0]:
            best = cut, l
    return best


def guard(w, z):
    """Estado de la cerca, 0 a 100. La viva va cerrando con los meses."""
    live = min(1.0, (w["day"] - z["cercaViva"]) / LIVE_DAYS) * LIVE_MAX if z.get("cercaViva") else 0.0
    return max(z.get("cerca", 0.0), live)


def home_of(w, z):
    from .emociones import holder_home
    return holder_home(w, z)


def night(w):
    st = state(w)
    dry = w["weather"]["rain"] <= 0
    for i, z in enumerate(w["plots"]):
        if z.get("cerca"):
            z["cerca"] = max(0.0, z["cerca"] - FENCE_WEAR)
        if not z.get("cycle") or z.get("prep") or str(i) in st["inside"] or z.get("biomass", 0) <= 1:
            continue
        cut, lot = opening(w, z)
        if cut <= 0.05:
            continue
        kind = side(z)
        r = stream(w, "vecino", i, w["day"])
        p = ENTER * cut * (DRY if dry else 1.0) * (1 - FENCE_STOPS[kind] * guard(w, z) / 100)
        if r.random() >= p:
            continue
        n = r.randint(*HERD)
        st["inside"][str(i)] = dict(tick=w["tick"], day=w["day"], n=n, kind=kind, minutes=0, kg=0.0, told={}, seen=0,
                                    fromX=lot["x"], fromY=lot["y"])
        st["entries"] += 1
        if z.get("cerca"):
            z["cerca"] = max(0.0, z["cerca"] - BREAKS[kind])


def graze(w, z, x):
    """Diez minutos de daño."""
    kg = min(z.get("biomass", 0.0), 10 * EATS * x["n"])
    z["biomass"] -= kg
    z["loss"] = z.get("loss", 0) + kg
    x["kg"] += kg


def look(w, z, x):
    """Quien pasa los ve. Si vive ahí ya lo sabe; si conoce a la familia, le avisa."""
    home = home_of(w, z)
    if not home or str(home) in x["told"]:
        return
    kin = {a["id"] for a in w["farmers"] if a["home"] == home}
    for a in w["farmers"]:
        if a.get("absent") or a.get("indoors") or hypot(a["x"] - z["x"], a["y"] - z["y"]) > SIGHT:
            continue
        x["seen"] += 1
        if a["home"] == home:
            x["told"][str(home)] = w["tick"]
            return
        if kin & set(profile(w, a).get("contacts", [])):
            x["told"][str(home)] = w["tick"] + WARN
            event(w, "vecinos", f"C{a['id']} avisa que hay {x['kind']} en una parcela de H{home}", a["id"], a["home"])
            return


def leave(w, i, x, by=None):
    st = state(w)
    z = w["plots"][int(i)]
    del st["inside"][i]
    st["lost"] += x["kg"]
    home = home_of(w, z)
    price = (w.get("society") or {}).get("market", {}).get("prices", {}).get(z["crop"], 0.0)
    row = dict(plot=int(i), home=home, day=w["day"], kind=x["kind"], n=x["n"], kg=round(x["kg"], 1),
               value=round(x["kg"] * price, 2))
    st["log"] = [row, *st["log"][:29]]
    z["invaded"] = w["day"]
    event(w, "vecinos", f"{x['n']} {'reses' if x['kind'] == 'ganado' else x['kind']} dañaron {x['kg']:.0f} kg en P{int(i) + 1}" +
          (f" · C{by} los sacó" if by else " · se fueron solos"), by or 0, home or 0, int(i), amount=x["kg"])
    if home and by and x["kg"] > 1:
        st["claims"].append(dict(row, due=w["day"] + 1, minutes=0, x=z["x"], y=z["y"]))


def answer(w, c, a):
    """La finca responde al reclamo."""
    st = state(w)
    full, half = PAYS[c["kind"]]
    u = stream(w, "reclamo", c["plot"], c["day"]).random()
    paid = c["value"] * (1.0 if u < full else 0.5 if u < full + half else 0.0)
    if paid > EPS:
        a["cash"] += paid
        st["paid"] += paid
        externo.entrada(w, "daños pagados por un vecino", paid)
    event(w, "vecinos", f"La finca de {c['kind']} " + ("pagó el daño" if paid >= c["value"] - EPS and paid else
          "pagó la mitad del daño" if paid else "se negó a pagar el daño") + f" a H{c['home']}", a["id"], a["home"],
          c["plot"], amount=paid)


def fences(w):
    """Cada mañana, quien fue invadido y sigue sin cerca busca con qué cercar."""
    from . import ferreteria
    for i, z in enumerate(w["plots"]):
        if w["day"] - z.get("invaded", -9999) > MEMORY or guard(w, z) >= 40 or z.get("cercar") or z.get("cercaViva"):
            continue
        home = home_of(w, z)
        family = [a for a in w["farmers"] if a["home"] == home] if home else []
        if not family:
            continue
        have = z.get("postes", 0.0)
        have += ferreteria.buy(w, "materiales", FENCE_UNITS - have, family, "Cerca", home, i) if have < FENCE_UNITS else 0
        z["postes"] = have
        z.setdefault("cercaDesde", w["day"])
        if have >= FENCE_UNITS - EPS:
            z["cercar"] = dict(kind="postes", minutes=0)
        elif w["day"] - z["cercaDesde"] >= WAITS:
            z["cercar"] = dict(kind="viva", minutes=0)


def fenced(w, i, z, a):
    st = state(w)
    kind = z.pop("cercar")["kind"]
    z.pop("cercaDesde", None)
    if kind == "postes":
        z.pop("postes", None)
        z["cerca"] = 100.0
    else:
        z["cercaViva"] = w["day"]
    st["fences"] += 1
    event(w, "vecinos", f"C{a['id']} cercó P{i + 1} con " + ("postes" if kind == "postes" else "estacas vivas"),
          a["id"], a["home"], i)


# ---- La palma ----

def workers(w, home):
    return [a for a in w["farmers"] if a["home"] == home and 16 <= a.get("age", 30) < 68 and not a.get("absent")]


def expected(w, z, a):
    """Lo que la familia espera por mes de esa parcela, con lo que sabe."""
    from .agro import PROFILES
    from .cultivos import reference
    crop = z["crop"]
    if crop not in PROFILES:
        return 0.0
    known = profile(w, a).get("siembra", {})
    kg = known.get("kg", {}).get(crop) or reference(w, crop)
    price = known.get("price", {}).get(crop) or (w.get("society") or {}).get("market", {}).get("prices", {}).get(crop, 0.0)
    return 30 * kg * price / PROFILES[crop]["days"]


def offers(w):
    """La empresa de palma visita a quienes tienen parcela junto a los portillos del oeste."""
    from . import agro, semillas
    st = state(w)
    for i, z in enumerate(w["plots"]):
        if z["x"] >= 0 or z.get("use") or z.get("tenant") or opening(w, z)[0] < 0.5:
            continue
        home = home_of(w, z)
        a = semillas.holder(w, z)
        if not home or a is None:
            continue
        idle = not workers(w, home)
        if not idle and RENT <= expected(w, z, a):
            continue
        semillas.cancel(w, z)
        agro.clear_cycle(z)
        z.update(use="palma", crop="empty", cycle=0, age=0, biomass=0.0, growth=0, stage="Palma arrendada", pest=False,
                 alert=False, urgent=False, dry=False, version=z.get("version", 0) + 1, palmSince=w["day"],
                 palmUntil=w["day"] + LEASE)
        st["leases"] += 1
        event(w, "vecinos", f"H{home} arrendó P{i + 1} a la empresa de palma: " +
              ("no tiene quién la trabaje" if idle else "paga más de lo que esperaba cosechar"), a["id"], home, i, amount=RENT)


def palms(w):
    """Canon mensual, agua y fin del contrato."""
    r = w.get("rural")
    for i, z in enumerate(w["plots"]):
        if z.get("use") != "palma":
            continue
        if w["weather"]["rain"] <= 0 and r and "stored" in r:
            r["stored"] = max(0, r["stored"] - PALM_WATER)
        home = home_of(w, z)
        family = [a for a in w["farmers"] if a["home"] == home]
        if family and (w["day"] - z["palmSince"]) % 30 == 0:
            for a in family:
                a["cash"] += RENT / len(family)
            externo.entrada(w, "arriendo de palma", RENT)
        if w["day"] >= z["palmUntil"]:
            for k in ("use", "palmSince", "palmUntil"):
                z.pop(k)
            z.update(stage="Sin cultivo", fertility=max(20, z.get("fertility", 60) - 15))
            event(w, "vecinos", f"Terminó el arriendo de palma en P{i + 1}", 0, home or 0, i)


# ---- El día ----

def schedule(w, people):
    if not enabled(w):
        return
    from .faenas import assign, pick
    st = state(w)
    t = w["minute"]

    def go(home, action, x, y):
        a = pick(w, home, action)
        if a and a.get("age", 30) >= 15:
            assign(a, action, x, y)
            a["lastChore"] = action

    for i, x in st["inside"].items():
        z = w["plots"][int(i)]
        home = home_of(w, z)
        if home and x["told"].get(str(home), 1e18) <= w["tick"] and 270 <= t < 1260:
            go(home, CHASE, z["x"], z["y"])
    if CLAIM[0] <= t < CLAIM[1]:
        for c in st["claims"]:
            if c["due"] <= w["day"]:
                go(c["home"], TALK, c["x"], c["y"])
    if FENCE_HOURS[0] <= t < FENCE_HOURS[1]:
        for z in w["plots"]:
            home = z.get("cercar") and home_of(w, z)
            if home:
                go(home, FENCE, z["x"], z["y"])


def observe(w):
    if not enabled(w):
        return
    st = state(w)
    t = w["minute"]
    if t == NIGHT:
        night(w)
    if t == 330:
        fences(w)
        st["claims"] = [c for c in st["claims"] if c["due"] + CLAIM_DAYS > w["day"]]
    if t == 0:
        palms(w)
        if w["day"] % OFFER_EVERY == 10:
            offers(w)
    if t % 10 == 0:
        for i, x in list(st["inside"].items()):
            z = w["plots"][int(i)]
            if not z.get("cycle") or w["tick"] - x["tick"] >= STAY:
                leave(w, i, x)
                continue
            graze(w, z, x)
            look(w, z, x)
    busy = [a for a in w["farmers"] if a.get("action") in (CHASE, TALK, FENCE) and a["action"] == a.get("assignment")]
    for a in busy:
        if a["action"] == CHASE:
            for i, x in list(st["inside"].items()):
                z = w["plots"][int(i)]
                if home_of(w, z) == a["home"] and hypot(a["x"] - z["x"], a["y"] - z["y"]) <= 2:
                    x["minutes"] += 1
                    if x["minutes"] >= DRIVE:
                        leave(w, i, x, a["id"])
                    break
        elif a["action"] == TALK:
            c = next((c for c in st["claims"] if c["home"] == a["home"] and c["due"] <= w["day"]), None)
            if c:
                c["minutes"] += 1
                if c["minutes"] >= CLAIM_MINUTES:
                    st["claims"].remove(c)
                    answer(w, c, a)
        else:
            for i, z in enumerate(w["plots"]):
                if z.get("cercar") and home_of(w, z) == a["home"] and hypot(a["x"] - z["x"], a["y"] - z["y"]) <= 2:
                    z["cercar"]["minutes"] += 1
                    if z["cercar"]["minutes"] >= FENCE_MINUTES:
                        fenced(w, i, z, a)
                    break


def summary(w):
    st = state(w)
    return dict(inside=len(st["inside"]), entries=st["entries"], lost=round(st["lost"]), paid=round(st["paid"], 1),
                fences=sum(guard(w, z) >= 40 for z in w["plots"]), palma=sum(z.get("use") == "palma" for z in w["plots"]),
                open=sum(opening(w, z)[0] > 0.05 for z in w["plots"]))
