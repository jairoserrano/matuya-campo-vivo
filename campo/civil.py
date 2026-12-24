"""Registro civil del pueblo (opción `registroCivil`).

Un nacimiento, una unión, una separación o una muerte pasan en la casa. El registro solo los conoce cuando
alguien va a la alcaldía y los declara. Por eso puede haber hechos sin acta, y actas que llegan tarde.

1. **El hecho** queda pendiente en la casa donde ocurrió. Los plazos son los del Decreto 1260 de 1970: un mes
   para un nacimiento (art. 48), treinta días para un matrimonio (art. 67) y dos días para una muerte (art. 73).
2. **La diligencia**: va alguien que vivió el hecho (padre, madre, cónyuge, persona de la casa). Cada mañana
   decide si va, según su sentido del deber. Hay que encontrar en su puesto a quien ocupa el cargo de
   Administración; si no está, se pierde el viaje y toca volver.
3. **La prueba**: un nacimiento se acredita con el certificado de quien ejerce la medicina o la enfermería, y
   una muerte con el de medicina. Si no hay, con dos testigos (arts. 49 y 76), que tienen que ir también. A
   registrar un matrimonio van los dos.
4. **El acta** queda en el libro que le toca, con número, fechas, quién declaró, quién la firmó y los testigos.
   Una separación se anota además al margen del acta de matrimonio.
5. **Documentos**: con el acta de nacimiento se da un número que dura toda la vida. A los 7 años se pide la
   tarjeta de identidad y a los 18 la cédula. El documento de quien murió sigue vigente hasta que se registra
   la muerte.

El libro lo lleva la alcaldía: donde no hay notaría ni Registraduría le toca a ella (art. 118).

Al encender la opción, los hechos que ya estaban en el historial se pasan al libro como «reconstruida»: se sabe
qué pasó y cuándo, pero no quién declaró ni quién firmó. Quien vive en el pueblo ese día ya tiene documento.

El registro no cambia ninguna otra decisión: nadie pierde un derecho por no tener acta.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import hypot

from .evidence import event, profile, stream

LIMIT_BIRTH = 30  # días para registrar un nacimiento (norma: Decreto 1260 de 1970, art. 48: un mes)
LIMIT_UNION = 30  # días para registrar un matrimonio (norma: Decreto 1260 de 1970, art. 67)
LIMIT_DEATH = 2  # días para registrar una muerte (norma: Decreto 1260 de 1970, art. 73)
CARD_AGE = 7  # edad de la tarjeta de identidad (norma: Registraduría Nacional)
ADULT_AGE = 18  # edad de la cédula de ciudadanía (norma: Registraduría Nacional)
WITNESSES = 2  # testigos cuando no hay certificado (norma: Decreto 1260 de 1970, arts. 49 y 76)
OPEN_MORNING = 540  # se atiende desde las 9:00 (D)
CLOSE_MORNING = 720  # hasta las 12:00 (D)
RETRY = 30  # cada cuánto vuelve a mirar si ya se desocupó quien decidió ir hoy (D)
ATTEND = 15  # minutos que toma cada diligencia con el funcionario presente (D)
WILL_BASE = 0.15  # probabilidad diaria de ir a registrar un hecho sin sentido del deber (D)
WILL_DUTY = 0.60  # lo que suma el sentido del deber (D)
CARD_WILL = 0.10  # un documento por edad no urge: esta parte de la probabilidad anterior (D)
KEEP_LOG = 40  # trámites recientes que se guardan

OFFICE = (1.5, 8.0)  # Alcaldía (municipal.SITES)
REACH = 4.0  # cuadros alrededor del puesto donde se atiende
ERRAND = "En el registro civil"
CLERK = "Gestionando solicitudes"  # acción del cargo de Administración (oficios.JOBS)
LIMITS = dict(nacimiento="LIMIT_BIRTH", matrimonio="LIMIT_UNION", defuncion="LIMIT_DEATH")
LETTER = dict(nacimiento="N", matrimonio="M", separacion="S", defuncion="D")
NAMES = dict(nacimiento="el nacimiento de", matrimonio="la unión de", separacion="la separación de",
             defuncion="la muerte de", documento="el documento de")
DONE = "declarada"
REBUILT = "reconstruida"


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("registroCivil", False)


def state(w):
    if "civil" not in w:
        w["civil"] = dict(desde=w["day"], actas=[], pendientes=[], docs={}, serie={}, numero=0, pasado=False,
                          viajes=0, perdidos=0, log=[])
        people = sorted(residents(w), key=lambda r: (-r["age"], r["uid"]))
        for r in people:
            give(w, r, None)
    return w["civil"]


def residents(w):
    """Toda la gente viva, con su casa: agentes campesinos y familiares."""
    return [r for r, _ in living(w)]


def living(w):
    return [(a, a["home"]) for a in w["farmers"] if a.get("uid")] + \
           [(r, h["id"]) for h in w["homes"] for r in h["relatives"] if r.get("uid")]


def paper(age):
    return "cédula de ciudadanía" if age >= ADULT_AGE else "tarjeta de identidad" if age >= CARD_AGE else "registro civil"


def give(w, r, day):
    """Número propio del pueblo: no se parece a un documento real a propósito."""
    st = w["civil"]
    doc = st["docs"].get(r["uid"])
    if doc is None:
        st["numero"] += 1
        doc = st["docs"][r["uid"]] = dict(numero=f"MTY-{st['numero']:05d}")
    doc.update(clase=paper(r["age"]), dia=day)
    return doc


# ---- Los hechos: los avisan dynamics, salud y tejido en el momento en que ocurren ----

def fact(w, kind, uids, home, **data):
    if not enabled(w):
        return
    st = state(w)
    limit = LIMITS.get(kind)
    st["pendientes"].append(dict(tipo=kind, personas=list(uids), hogar=home, dia=w["day"],
                                 limite=w["day"] + globals()[limit] if limit else None, viajes=0, va=None, **data))


def born(w, r, home):
    fact(w, "nacimiento", [r["uid"]], home, padres=list(r.get("parents", [])), sexo=r.get("sex"),
         prueba=proof(w, "Medicina", "Enfermería"))


def died(w, r, home, cause):
    kin = [a["uid"] for a in w["farmers"] if a["home"] == home and a["uid"] != r["uid"]]
    fact(w, "defuncion", [r["uid"]], home, edad=r.get("age"), causa=cause, deudos=kin,
         prueba=proof(w, "Medicina"))
    if enabled(w):  # lo que esa persona tenía por registrar para sí ya no se pide
        st = state(w)
        st["pendientes"] = [p for p in st["pendientes"] if not (p["tipo"] == "documento" and p["personas"] == [r["uid"]])]


def proof(w, *jobs):
    """¿Había ese día alguien contratado que pueda certificar?"""
    posts = w.get("village", {}).get("contracts", {})
    return next((posts[k]["uid"] for k in jobs if k in posts), None)


# ---- Quién va y cuándo ----

def working_day(w):
    return w["day"] % 7 in (1, 2, 3, 4, 5)


def callers(w, p, by):
    """Personas adultas que vivieron el hecho y pueden declararlo, en orden de obligación."""
    adult = lambda a: a and a["age"] >= ADULT_AGE and not a.get("absent")
    if p["tipo"] in ("matrimonio", "separacion"):
        ids = p["personas"]
    elif p["tipo"] == "nacimiento":
        ids = p["padres"]
    elif p["tipo"] == "defuncion":
        ids = p["deudos"]
    else:
        ids = p["personas"]
    first = [by[u] for u in ids if adult(by.get(u))]
    if first or p["tipo"] in ("matrimonio", "separacion"):
        return first
    return [a for a in by.values() if a["home"] == p["hogar"] and adult(a)]


def will(w, a, p):
    base = WILL_BASE + WILL_DUTY * profile(w, a).get("duty", 0.5)
    return base * (CARD_WILL if p["tipo"] == "documento" else 1)


def ready(w, a, p=None):
    """Quien tiene un cargo pide permiso. Por un nacimiento o una muerte de la casa se deja la faena; lo demás espera."""
    if p and p["tipo"] in ("nacimiento", "defuncion"):
        from .cementerio import able
        return able(w, a) and a.get("contract") != "Administración"
    from .faenas import BUSY
    from .oficios import JOBS
    work = JOBS[a["contract"]][-1] if a.get("contract") in JOBS else None
    return (not any(a.get(k) for k in BUSY if k not in ("contract", "assignment")) and
            a.get("assignment", "") in ("", None, work) and a.get("contract") != "Administración" and
            profile(w, a).get("ill", 0) <= w["day"] and a.get("energy", 90) >= 18)


def plan(w, st, by):
    """Quién decidió ir hoy. La decisión es una por día; sale apenas se desocupa."""
    taken = {i for p in today(w, st) for i in p["va"]["van"]}
    for p in st["pendientes"]:
        if p["va"] and p["va"]["dia"] == w["day"]:
            continue
        p["va"] = None
        ref = "+".join(p["personas"])
        for a in callers(w, p, by):
            if a["id"] in taken or not ready(w, a, p) or \
                    stream(w, "registro", p["tipo"], ref, a["uid"], w["day"]).random() >= will(w, a, p):
                continue
            crew = [a["id"]]
            if p["tipo"] == "matrimonio":
                other = next((by.get(u) for u in p["personas"] if u != a["uid"]), None)
                if not other or other["id"] in taken or not ready(w, other):
                    break  # van los dos o no van
                crew.append(other["id"])
            if p["tipo"] in ("nacimiento", "defuncion") and not p.get("prueba"):
                known = set(profile(w, a).get("contacts", ()))
                pool = [b for b in by.values() if b["id"] in known and b["id"] not in taken | set(crew) and
                        b["age"] >= ADULT_AGE and ready(w, b)]
                pool.sort(key=lambda b: (hypot(b["x"] - a["x"], b["y"] - a["y"]), b["id"]))
                if len(pool) < WITNESSES:
                    break  # no encontró quién le sirviera de testigo
                crew += [b["id"] for b in pool[:WITNESSES]]
            taken.update(crew)
            p["va"] = dict(dia=w["day"], quien=a["id"], van=crew, minutos=0, llego=False)
            st["viajes"] += 1
            break


def today(w, st):
    return [p for p in st["pendientes"] if p["va"] and p["va"]["dia"] == w["day"]]


def schedule(w, people):
    """Ofrece la diligencia; ir o no lo decide cada agente BESA (energía y emergencias mandan)."""
    if not enabled(w):
        return
    if not (working_day(w) and OPEN_MORNING <= w["minute"] < CLOSE_MORNING):
        return
    from .faenas import assign
    st = state(w)
    # La última salida deja una hora para el camino y la diligencia.
    if (w["minute"] - OPEN_MORNING) % RETRY == 0 and w["minute"] <= CLOSE_MORNING - 60:
        plan(w, st, {a["uid"]: a for a in people.values()})
    n = 0
    for p in today(w, st):
        for i in p["va"]["van"]:
            a = people.get(i)
            if a and ready(w, a, p if i == p["va"]["quien"] else None):
                assign(a, ERRAND, OFFICE[0] - 1 - 0.5 * (n % 5), OFFICE[1] - 0.5 * (1 + n // 5))
                n += 1


def clerk(w):
    """Quien ocupa el cargo de Administración, si está en su puesto."""
    post = w.get("village", {}).get("contracts", {}).get("Administración")
    if not post:
        return None
    return next((a for a in w["farmers"] if a["uid"] == post["uid"] and a.get("action") == CLERK and
                 hypot(a["x"] - OFFICE[0], a["y"] - OFFICE[1]) <= REACH), None)


def observe(w, history=None):
    if not enabled(w):
        return
    st = state(w)
    if not st["pasado"] and history:
        past(w, st, history)
    if w["minute"] == 0:
        birthdays(w, st)
        birthless(w, st)
    if not working_day(w) or not OPEN_MORNING <= w["minute"] <= CLOSE_MORNING:
        return
    errands = today(w, st)
    if not errands:
        return
    if w["minute"] == CLOSE_MORNING:
        for p in errands:
            lost(w, st, p)
        return
    here = {a["id"]: a for a in w["farmers"] if a.get("action") == ERRAND}
    for p in errands:
        p["va"]["llego"] = p["va"]["llego"] or p["va"]["quien"] in here
    official = clerk(w)
    if not official:
        return
    for p in errands:  # una diligencia a la vez, en orden de llegada al libro
        if all(i in here for i in p["va"]["van"]):
            p["va"]["minutos"] += 1
            if p["va"]["minutos"] >= ATTEND:
                sign(w, st, p, here, official, history)
            return


def lost(w, st, p):
    """Se cerró la oficina y la diligencia no se hizo."""
    go, p["va"] = p["va"], None
    if not go["llego"]:
        return
    p["viajes"] += 1
    st["perdidos"] += 1
    a = next((a for a in w["farmers"] if a["id"] == go["quien"]), None)
    if a:
        why = "faltó tiempo" if go["minutos"] else "no había quien atendiera o no llegaron todos"
        event(w, "registro civil", f"{a['uid']} no pudo registrar {title(p)}: {why}", a["id"], a["home"])


def title(p):
    return f"{NAMES[p['tipo']]} {' y '.join(p['personas'])}"


# ---- El acta ----

def act(st, kind, **row):
    st["serie"][kind] = st["serie"].get(kind, 0) + 1
    row = dict(acta=f"{LETTER[kind]}-{st['serie'][kind]:04d}", tipo=kind, notas=[], **row)
    st["actas"].append(row)
    return row


def sign(w, st, p, here, official, history):
    st["pendientes"].remove(p)
    a = here[p["va"]["quien"]]
    by = {r["uid"]: r for r in residents(w)}
    if p["tipo"] == "documento":
        r = by.get(p["personas"][0])
        if r:
            doc = give(w, r, w["day"])
            tell(w, st, f"{a['uid']} recibió la {doc['clase']}" if r["uid"] == a["uid"] else
                 f"{a['uid']} sacó la {doc['clase']} de {r['uid']}", a)
        return
    late = bool(p["limite"] and w["day"] > p["limite"])
    friends = [here[i]["uid"] for i in p["va"]["van"][1:]] if p["tipo"] in ("nacimiento", "defuncion") else []
    support = "certificado del personal de salud" if p.get("prueba") else "dos testigos" if friends else \
        "declaración de los contrayentes" if p["tipo"] == "matrimonio" else "declaración de una de las partes"
    row = act(st, p["tipo"], personas=p["personas"], hogar=p["hogar"], dia=p["dia"], registrada=w["day"], tarde=late,
              declara=a["uid"], firma=official["uid"], testigos=friends, soporte=support, certifica=p.get("prueba"),
              origen=DONE, **{k: p[k] for k in ("padres", "sexo", "edad", "causa") if k in p})
    settle(w, st, row, by)
    if history is not None:
        history.daily(w, "actas", [record(row)])
    tell(w, st, f"{a['uid']} registró {title(p)} · acta {row['acta']}" + (" · fuera de plazo" if late else ""), a)


def settle(w, st, row, by):
    """Lo que un acta cambia en las demás: número propio, documento cancelado, nota al margen."""
    if row["tipo"] == "nacimiento" and row["personas"][0] in by:
        give(w, by[row["personas"][0]], row["registrada"])
    elif row["tipo"] == "defuncion":
        doc = st["docs"].get(row["personas"][0])
        if doc:
            doc["cancelado"] = row["registrada"]
    elif row["tipo"] == "separacion":
        wed = union(st, row["personas"])
        if wed:
            wed["notas"].append(dict(dia=row["registrada"], texto=f"Separación registrada en el acta {row['acta']}"))


def union(st, uids):
    return next((x for x in reversed(st["actas"]) if x["tipo"] == "matrimonio" and set(x["personas"]) == set(uids)), None)


def record(row):
    return (row["acta"], row["tipo"], " ".join(row["personas"]), row["hogar"], row["dia"], int(row["tarde"]),
            row["declara"], row["firma"], " ".join(row["testigos"]), row["soporte"], row["origen"])


def tell(w, st, text, a):
    st["log"] = [dict(dia=w["day"], minuto=w["minute"], texto=text), *st["log"][:KEEP_LOG - 1]]
    event(w, "registro civil", text, a["id"], a["home"])


# ---- Edades y documentos ----

def birthdays(w, st):
    """Quien cumple 7 o 18 años tiene un documento que ya no corresponde a su edad."""
    asked = {p["personas"][0] for p in st["pendientes"] if p["tipo"] == "documento"}
    for r, home in living(w):
        doc = st["docs"].get(r["uid"])
        if doc and doc["clase"] != paper(r["age"]) and r["uid"] not in asked:
            fact(w, "documento", [r["uid"]], home)


def birthless(w, st):
    """Quien llegó a vivir al pueblo sin pasar por un nacimiento trae su documento de afuera."""
    waiting = {p["personas"][0] for p in st["pendientes"] if p["tipo"] == "nacimiento"}
    for r in residents(w):
        if r["uid"] not in st["docs"] and r["uid"] not in waiting:
            give(w, r, None)


# ---- Lo que ya había pasado ----

def past(w, st, history):
    """Una sola vez: actas de lo que el historial ya sabe. Sin declarante ni firma, porque nadie los anotó."""
    import sqlite3
    try:
        rows = history.db.execute(
            "SELECT persona, hogar, dia, tipo, detalle FROM hitos WHERE tipo IN ('nacimiento','matrimonio',"
            "'fallecimiento') ORDER BY dia, minuto, rowid").fetchall()
    except sqlite3.Error:
        rows = []
    st["pasado"] = True
    known = {(x["tipo"], u) for x in [*st["actas"], *st["pendientes"]] for u in x["personas"]}
    by = {r["uid"]: r for r in residents(w)}
    causes = {d["uid"]: d for d in w.get("salud", {}).get("deaths", [])}
    ages = {g["uid"]: g.get("age") for g in w.get("cementerio", {}).get("graves", [])}
    pairs, facts = {}, []
    for uid, home, day, kind, text in rows:
        if kind == "matrimonio":
            if text not in pairs:
                pairs[text] = dict(tipo=kind, personas=[], dia=day, hogar=int(text.rsplit("H", 1)[-1]))
                facts.append(pairs[text])
            if uid not in pairs[text]["personas"]:
                pairs[text]["personas"].append(uid)
        elif kind == "nacimiento":
            r = by.get(uid, {})
            facts.append(dict(tipo=kind, personas=[uid], dia=day, hogar=home, padres=r.get("parents", []),
                              sexo=r.get("sex") or ("F" if "Niña" in text else "M")))
        else:
            d = causes.get(uid, {})
            facts.append(dict(tipo="defuncion", personas=[uid], dia=day, hogar=home,
                              edad=d.get("age") or ages.get(uid), causa=d.get("cause")))
    new = []
    for f in facts:
        if any((f["tipo"], u) in known for u in f["personas"]):
            continue
        kind = f.pop("tipo")
        new.append(act(st, kind, **f, registrada=w["day"], tarde=False, declara=None, firma=None, testigos=[],
                       soporte="historial del pueblo", certifica=None, origen=REBUILT))
    if new:
        history.daily(w, "actas", [record(x) for x in new])
        event(w, "registro civil", f"El registro abre con {len(new)} actas reconstruidas del historial")


# ---- Lo que muestra la página ----

def report(w):
    if "civil" not in w:
        return dict(activo=False)
    st = w["civil"]
    partners = w["lab"].get("dynamics", {}).get("partners", {})
    uid = {a["id"]: a["uid"] for a in w["farmers"]}
    dead = {x["personas"][0] for x in st["actas"] if x["tipo"] == "defuncion"} | \
           {p["personas"][0] for p in st["pendientes"] if p["tipo"] == "defuncion"}
    wed, births = {}, {}
    for x in st["actas"]:
        for u in x["personas"]:
            if x["tipo"] == "matrimonio":
                wed[u] = x
            elif x["tipo"] == "nacimiento":
                births[u] = x["acta"]
    posts = {c["uid"]: job for job, c in w.get("village", {}).get("contracts", {}).items()}
    missing = {}
    for p in st["pendientes"]:
        for u in p["personas"]:
            missing.setdefault(u, []).append(p["tipo"])
    children, people = {}, []
    for r, home in living(w):
        for u in r.get("parents", []):
            children.setdefault(u, []).append(r["uid"])
    for r, home in living(w):
        u = r["uid"]
        mate = uid.get(partners.get(str(r.get("id")))) if r.get("id") else None
        x = wed.get(u)
        former = next((v for v in x["personas"] if v != u), None) if x and not mate else None
        if r["age"] < ADULT_AGE:
            status = "Menor de edad"
        elif mate:
            status = "Casado/a"
        elif str(r.get("role", "")).startswith("Separad"):
            status = "Separado/a"
        elif former in dead:
            status = "Viudo/a"
        elif r.get("role") in ("Papá", "Mamá", "Cónyuge") or str(r.get("role", "")).startswith("Abuel"):
            status = "Sin dato"
        else:
            status = "Soltero/a"
        doc = st["docs"].get(u, {})
        people.append(dict(uid=u, edad=r["age"], sexo=r.get("sex"), hogar=home, rol=r.get("role"), estado=status,
                           pareja=mate, documento=doc.get("clase"), numero=doc.get("numero"),
                           padres=r.get("parents", []), hijos=children.get(u, []), oficio=posts.get(u),
                           union=x["acta"] if x else None, nacimiento=births.get(u), falta=missing.get(u, [])))
    alive = {p["uid"] for p in people}
    official = w.get("village", {}).get("contracts", {}).get("Administración", {}).get("uid")
    return dict(
        activo=True, day=w["day"], minute=w["minute"], desde=st["desde"], funcionario=official,
        atendiendo=clerk(w) is not None, personas=people, actas=st["actas"][::-1], log=st["log"],
        pendientes=[dict({k: v for k, v in p.items() if k != "va"}, vencida=bool(p["limite"] and w["day"] > p["limite"]))
                    for p in st["pendientes"]],
        viajes=st["viajes"], perdidos=st["perdidos"],
        vigentes=sorted(u for u, d in st["docs"].items() if u not in alive and not d.get("cancelado") and u in dead),
        hogares=[dict(id=h["id"], nombre=h["name"], rural=bool(h.get("rural"))) for h in w["homes"]],
        propiedad=property_book(w, uid))


def brief(w, last=6):
    """Lo que cabe en el menú lateral del visor: las cuentas y las últimas actas, sin recorrer el pueblo."""
    if "civil" not in w:
        return dict(activo=False)
    st = w["civil"]
    return dict(
        activo=True, day=w["day"], minute=w["minute"], actas=len(st["actas"]),
        declaradas=sum(x["origen"] == "declarada" for x in st["actas"]), pendientes=len(st["pendientes"]),
        vencidas=sum(bool(p["limite"] and w["day"] > p["limite"]) for p in st["pendientes"]),
        funcionario=w.get("village", {}).get("contracts", {}).get("Administración", {}).get("uid"),
        atendiendo=clerk(w) is not None, viajes=st["viajes"], perdidos=st["perdidos"],
        ultimas=[{k: x[k] for k in ("acta", "tipo", "personas", "dia", "origen")} for x in st["actas"][:-last - 1:-1]])


def property_book(w, uid):
    """Quién es titular hoy de cada casa y de cada parcela."""
    rows = []
    for h in [*w["homes"], *w.get("village", {}).get("vacant", [])]:
        d = h.get("deed")
        if d:
            rows.append(dict(clase="casa", ref=f"H{h['id']}" if "id" in h else f"Lote {h.get('lot', '?')}",
                             titular=d["owner"], desde=d.get("since"), valor=round(d.get("basis", 0) / 100, 2),
                             nota="con hipoteca" if d.get("loan") else ""))
    for i, z in enumerate(w["plots"]):
        rows.append(dict(clase="parcela", ref=f"P{i + 1}", titular=uid.get(z["owner"]) if z["owner"] else None, desde=None,
                         valor=None, nota=f"arrendada a {uid.get(z['tenant'], '?')}" if z.get("tenant") else ""))
    return rows
