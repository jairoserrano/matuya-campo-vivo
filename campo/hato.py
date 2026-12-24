"""Los animales nacen, crecen, enferman y mueren (opción `hato`).

Trabajo futuro de la tesis (sección 8.2): «modelo de crecimiento animal». Antes la vaca comprada daba leche para
siempre, nunca paría y no moría; las gallinas no envejecían.

**Vacas.** Cada res tiene sexo, edad y estado:
- La vaca da leche solo mientras cría, unos nueve meses. Después se seca hasta el parto siguiente.
- Para volver a preñarse necesita toro: el de la casa, el de alguien conocido, o el de una finca de fuera, que se paga.
- La cría toma parte de la leche, se desteta y crece. La hembra que cabe en el potrero se queda; el macho y lo que
  sobra se venden en la feria.
- Enferma. Curarla cuesta un tratamiento traído de fuera; sin él puede morir.

**Gallinas.** Van por camadas: la clueca saca pollos, que tardan cinco meses en poner. Las viejas ya no ponen y
terminan en la olla de la casa. También las matan la peste y los animales del monte.

**En un apuro** (comida que falta o cuota vencida, sin plata para cubrirla) la familia vende primero gallinas y luego
una res. Paga el comprador de la feria.

Cada familia conoce sus propios animales. La cifra `h["animals"]` se conserva para el resto del motor: gallinas en
total y reses destetadas.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from .evidence import event, profile, stream
from . import externo

EPS = 1e-9
GESTATION = 283  # días de gestación de una vaca (dato biológico)
OPEN_DAYS = 182  # del parto a la nueva preñez: con la gestación da 465 días entre partos (FEDEGAN: 450–480)
LACTATION = 270  # días en ordeño del doble propósito (D)
CALF_SHARE = 0.35  # parte de la leche que toma la cría hasta el destete (D)
WEAN = 270  # días al destete (D)
FIRST_HEAT = 1360  # edad de la primera preñez: primer parto cerca de los 54 meses (FEDEGAN)
OLD_COW = 4380  # la vaca de más de doce años se vende (D)
BIRTH_LOSS = 0.06  # crías que no sobreviven al parto (D)
SICK_COW = 0.0008  # probabilidad diaria de enfermar (D)
SICK_CALF = 0.0016  # las crías enferman el doble (D)
SICK_DAYS = 7  # duración de la enfermedad (D)
DIES = 0.25  # muere sin tratamiento (D)
DIES_TREATED = 0.03  # muere con tratamiento (D)
DRUG = 4.0  # UM del tratamiento: 50.000 COP, traído de fuera (D)
BULL = 3.0  # UM por el servicio de un toro de fuera (D)
PRICE_CALF = 35.0  # UM por ternero destetado en la feria (D)
PRICE_STEER = 60.0  # UM por res de más de año y medio: el de granja.COW_SALE (D)

CHICK_DAYS = 150  # días para que una polla criolla empiece a poner (D)
OLD_HEN = 900  # días desde los que casi no pone y va a la olla (D)
BROOD = 0.004  # probabilidad diaria de que una gallina ponedora saque pollos (D)
HATCH = 6  # pollos que saca; los machos se cuentan igual (D)
HEN_LOSS = 0.0006  # muertes diarias de gallinas grandes (D)
CHICK_LOSS = 0.004  # muertes diarias de pollos: algo menos de la mitad llega a grande (D)
FLOCK_MAX = 20  # aves por patio; las que sobran se venden (D)
HEN_SALE = 2.0  # UM por gallina vendida en la feria (D)
STEW = 1.4  # kg de carne de una gallina (D)
STEW_DAY = 0  # el sancocho es el domingo (day % 7)


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("hato", False)


def setup(w, h):
    """Los animales que ya había reciben edad y estado una sola vez (condición inicial declarada)."""
    if "herd" in h:
        return
    r = stream(w, "hato", h["id"])
    animals = h.setdefault("animals", dict(gallinas=0, vacas=0))
    h["herd"] = [dict(n=k, sex="h", born=w["day"] - r.randint(1700, 3300), calved=w["day"] - r.randint(10, OPEN_DAYS + GESTATION - 1))
                 for k in range(1, animals.get("vacas", 0) + 1)]
    for c in h["herd"]:
        if w["day"] - c["calved"] > OPEN_DAYS:
            c["due"] = c["calved"] + OPEN_DAYS + GESTATION
    n = animals.get("gallinas", 0)
    h["flock"] = [[w["day"] - r.randint(170, 700), n]] if n else []


def sync(w, h):
    """Las cifras que usan el resto del motor y el visor."""
    h["flock"] = [x for x in h["flock"] if x[1] > 0]
    h["animals"].update(vacas=sum(weaned(w, c) for c in h["herd"]), gallinas=sum(n for _, n in h["flock"]))


def add(w, h, kind, n):
    """Animales comprados en la feria."""
    if not enabled(w):
        return
    setup(w, h)
    if kind == "gallinas":
        h["flock"].append([w["day"] - CHICK_DAYS, n])
        return
    for _ in range(n):
        h["herd"].append(dict(n=serial(h), sex="h", born=w["day"] - 1900, calved=w["day"] - 30))


def serial(h):
    h["herdSerial"] = max(h.get("herdSerial", 0), max((c["n"] for c in h["herd"]), default=0)) + 1
    return h["herdSerial"]


def drop(w, h, n):
    """granja.settle vendió `n` reses por falta de potrero: salen primero los machos y las más viejas."""
    if not enabled(w):
        return
    setup(w, h)
    for c in sorted((c for c in h["herd"] if weaned(w, c)), key=lambda c: (c["sex"] == "h", c["born"]))[:n]:
        h["herd"].remove(c)


def age(w, c):
    return w["day"] - c["born"]


def weaned(w, c):
    return age(w, c) >= WEAN


def milking(w, c):
    return "calved" in c and w["day"] - c["calved"] < LACTATION


def giving(w, h):
    """¿Hay a quién ordeñar? Lo consulta faenas."""
    return not enabled(w) or "herd" not in h or any(milking(w, c) for c in h["herd"])


def load(w, h, kind):
    """(cabezas que comen, cabezas que producen) para granja.day."""
    setup(w, h)
    if kind == "gallinas":
        big = sum(n for born, n in h["flock"] if w["day"] - born >= CHICK_DAYS)
        lay = sum(n for born, n in h["flock"] if CHICK_DAYS <= w["day"] - born < OLD_HEN)
        return big + 0.4 * (sum(n for _, n in h["flock"]) - big), lay
    eat = sum(1.0 if age(w, c) >= 720 else 0.5 if weaned(w, c) else 0.1 for c in h["herd"])
    calves = {c.get("mother") for c in h["herd"] if not weaned(w, c)}
    milk = sum((1 - CALF_SHARE if c["n"] in calves else 1.0) * (0.5 if c.get("sick", 0) >= w["day"] else 1.0)
               for c in h["herd"] if milking(w, c))
    return eat, milk


def family(w, home):
    return [a for a in w["farmers"] if a["home"] == home]


def earn(w, people, amount, concept):
    for a in people:
        a["cash"] += amount / len(people)
    externo.entrada(w, concept, amount)


def bull(w, h, people):
    """El toro que consiguen: de la casa, de alguien conocido, o de fuera pagando."""
    def has(home):
        return any(c["sex"] == "m" and age(w, c) >= 600 for c in home.get("herd", ()))
    if has(h):
        return "de la casa"
    by = {a["id"]: a["home"] for a in w["farmers"]}
    for a in people:
        for i in profile(w, a).get("contacts", []):
            if i in by and has(w["homes"][by[i] - 1]):
                return f"de H{by[i]}"
    from .trading import pay, wallet
    if wallet(people) < BULL:
        return None
    pay(people, BULL)
    externo.salida(w, "servicio de toro", BULL)
    return "de una finca de fuera"


def cattle(w, h, people, st):
    from .trading import pay, wallet
    day = w["day"]
    for c in list(h["herd"]):
        r = stream(w, "res", h["id"], c["n"], day)
        # Enfermedad
        if c.get("sick", 0) == day:
            c.pop("sick")
            if r.random() < (DIES_TREATED if c.pop("treated", False) else DIES):
                h["herd"].remove(c)
                st["muertes"] += 1
                event(w, "granja", f"A H{h['id']} se le murió {name(w, c)}", home=h["id"])
                continue
        elif not c.get("sick") and r.random() < (SICK_COW if weaned(w, c) else SICK_CALF):
            c["sick"] = day + SICK_DAYS
            if people and wallet(people) >= DRUG:
                pay(people, DRUG)
                externo.salida(w, "medicina veterinaria", DRUG)
                c["treated"] = True
            event(w, "granja", f"Se enfermó {name(w, c)} de H{h['id']}" + ("" if c.get("treated") else " · sin plata para curarla"),
                  home=h["id"], amount=DRUG)
        if c["sex"] != "h":
            continue
        # Parto
        if c.get("due", 0) and day >= c["due"]:
            c.pop("due")
            c["calved"] = day
            if r.random() < BIRTH_LOSS:
                st["muertes"] += 1
                event(w, "granja", f"La vaca de H{h['id']} perdió la cría", home=h["id"])
            else:
                calf = dict(n=serial(h), sex="h" if r.random() < 0.5 else "m", born=day, mother=c["n"])
                h["herd"].append(calf)
                st["partos"] += 1
                event(w, "granja", f"Nació {name(w, calf)} en H{h['id']}", home=h["id"])
        elif not c.get("due") and age(w, c) >= FIRST_HEAT and day - c.get("calved", -9999) >= OPEN_DAYS and day % 7 == 0:
            # El celo se busca cada semana; sin toro se sigue esperando.
            whose = bull(w, h, people) if people else None
            if whose:
                c["due"] = day + GESTATION
                event(w, "granja", f"Preñada {name(w, c)} de H{h['id']} con toro {whose}", home=h["id"])


def name(w, c):
    if not weaned(w, c):
        return "una ternera" if c["sex"] == "h" else "un ternero"
    if c["sex"] == "m":
        return "un novillo"
    return "una vaca" if "calved" in c else "una novilla"


def hens(w, h, st):
    day = w["day"]
    r = stream(w, "gallinero", h["id"], day)
    born = 0
    for x in h["flock"]:
        young = day - x[0] < CHICK_DAYS
        lost = sum(r.random() < (CHICK_LOSS if young else HEN_LOSS) for _ in range(x[1]))
        x[1] -= lost
        st["muertes_aves"] += lost
        if CHICK_DAYS <= day - x[0] < OLD_HEN:
            born += sum(r.random() < BROOD for _ in range(x[1]))
    room = FLOCK_MAX - sum(n for _, n in h["flock"])
    chicks = min(born * HATCH, max(0, room))
    if chicks:
        h["flock"].append([day, chicks])
        st["pollos"] += chicks
    if day % 7 == STEW_DAY:
        old = next((x for x in h["flock"] if day - x[0] >= OLD_HEN and x[1] > 0), None)
        if old:
            old[1] -= 1
            h["stew"] = STEW
            st["ollas"] += 1


def trouble(w, h, people):
    """Lo que la casa sabe de sí misma: falta comida o hay cuota vencida, y no hay plata."""
    from .trading import wallet
    loan = (w.get("credito") or {}).get("loans", {}).get(str(h["id"]), {})
    need = (h.get("food") or {}).get("missing", 0) > EPS or loan.get("late", 0) > 0 or h.get("overdue", 0) > EPS
    return need and wallet(people) < 10


def fair(w, h, people, st):
    """Día de feria: el macho destetado, la vaca vieja, lo que no cabe y lo que pide el apuro."""
    from . import granja
    if not people:
        return
    room = granja.COWS_PER_PASTURE * len(granja.pastures(w, h))
    grown = [c for c in h["herd"] if weaned(w, c)]
    sale = [c for c in grown if c["sex"] == "m" or age(w, c) >= OLD_COW]
    keep = [c for c in grown if c not in sale]
    sale += sorted(keep, key=lambda c: c["born"])[:max(0, len(keep) - room)]
    hurry = trouble(w, h, people)
    if hurry:
        big = next((x for x in h["flock"] if w["day"] - x[0] >= CHICK_DAYS and x[1] > 0), None)
        if big:
            n = min(big[1], 4)
            big[1] -= n
            earn(w, people, n * HEN_SALE, "venta de gallinas")
            event(w, "granja", f"H{h['id']} vendió {n} gallinas por un apuro", home=h["id"], amount=n * HEN_SALE)
        elif not sale and grown:
            sale = [grown[0]]
    for c in sale:
        value = PRICE_CALF if age(w, c) < 540 else PRICE_STEER
        h["herd"].remove(c)
        earn(w, people, value, "venta de ganado")
        st["ventas"] += 1
        event(w, "granja", f"H{h['id']} vendió {name(w, c)} en la feria", home=h["id"], amount=value)


def day(w):
    """Lo llama granja.day antes de dar de comer."""
    if not enabled(w):
        return
    from . import granja
    st = w["granja"].setdefault("hato", {})
    for k in ("partos", "muertes", "ventas", "pollos", "muertes_aves", "ollas"):
        st.setdefault(k, 0)
    members = {}
    for a in w["farmers"]:
        members.setdefault(a["home"], []).append(a)
    for h in w["homes"]:
        setup(w, h)
        people = members.get(h["id"], [])
        cattle(w, h, people, st)
        hens(w, h, st)
        if w["day"] % 7 == granja.BUY_DAY:
            fair(w, h, people, st)
        sync(w, h)


def summary(w):
    homes = [h for h in w["homes"] if "herd" in h]
    herd = [c for h in homes for c in h["herd"]]
    return dict(vacas=sum(c["sex"] == "h" and "calved" in c for c in herd), ordeño=sum(milking(w, c) for c in herd),
                crias=sum(not weaned(w, c) for c in herd), preñadas=sum(bool(c.get("due")) for c in herd),
                levante=sum(weaned(w, c) and "calved" not in c for c in herd), enfermas=sum(bool(c.get("sick")) for c in herd),
                gallinas=sum(n for h in homes for b, n in h["flock"] if w["day"] - b >= CHICK_DAYS),
                pollos=sum(n for h in homes for b, n in h["flock"] if w["day"] - b < CHICK_DAYS),
                **{"total_" + k: v for k, v in w.get("granja", {}).get("hato", {}).items()})
