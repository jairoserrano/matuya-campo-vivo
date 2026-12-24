"""Casarse y vivir en la casa de una de las dos familias (opción `casaFamiliar`).

Una pareja que se casa estrena casa mientras haya sitio en el pueblo (dynamics.SITES). Cuando se acaban los
sitios, con esta opción puede irse a vivir con una de las dos familias. Nadie reparte cupos:

1. La pareja mira las dos casas que conoce, las suyas. Prefiere la casa donde ya viven sus hijos menores,
   después la que tiene menos gente.
2. No se van a una casa donde vive la expareja de alguien de la pareja, ni a una donde ya no caben. Quien se
   muda tampoco deja a un hijo menor sin su padre ni su madre.
3. Quien va a llegar le pide permiso a cada persona adulta de esa casa, una por noche. Es una conversación
   entre dos agentes BESA (bonds.proposal): cada quien responde según su carácter y el vínculo que tiene con
   esa persona. Entre más gente hay en la casa, más vínculo hace falta.
4. Si alguien dice que no, intentan en la otra casa, y vuelven a preguntar pasado un tiempo.
5. Con todos los permisos, la pareja decide casarse como siempre. Se muda una sola persona, con su plata y sus
   cosas; sus hijos se quedan con el otro padre o madre, igual que cuando se estrena casa.

Quien no consigue casa sigue de novio o novia, y el motivo queda en el historial.
Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

ROOMS = 2  # cuartos de una casa del pueblo, sin cocina ni baño (D)
PER_ROOM = 3  # personas por cuarto; con más hay hacinamiento crítico (norma: DANE, necesidades básicas insatisfechas)
ASK = 1140  # hora de pedir permiso, en múltiplos de 30 minutos: 19:00, cuando la gente está en la casa (D)
WAIT = 21  # días de noviazgo antes de pedir permiso, los mismos que para casarse (bonds)
CROWD = 0.04  # vínculo de más que hace falta por cada persona que ya vive en la casa (D)
AGAIN_NO = 28  # días para volver a preguntar a quien dijo que no (D)
AGAIN_SHY = 7  # días para volver a intentar si no se atrevió a preguntar (D)
KIND = "permiso para vivir en la casa"


def enabled(w):
    flags = w.get("lab", {}).get("flags", {})
    return bool(flags.get("casaFamiliar") and flags.get("demography") and flags.get("socialLife"))


def used(d):
    """Sitios de casa ya ocupados: quien se casó y vive con la familia no gastó ninguno."""
    return d["weddings"] - d.get("withFamily", 0)


def full(d):
    from .dynamics import SITES
    return used(d) >= len(SITES)


def someone_stays(w, a, b):
    """Al estrenar casa se van los dos, y nadie puede dejar la suya sola. Con esta opción solo se muda una persona:
    quien vive solo puede tener pareja, y `obstacle` mira que la casa que se deja no quede sola."""
    if enabled(w) and full(w["lab"]["dynamics"]):
        return True
    return all(len(w["homes"][x["home"] - 1]["members"]) >= 2 for x in (a, b))


def books(w):
    return w["lab"]["socialBook"]["people"]


def size(h):
    return len(h["members"]) + len(h["relatives"])


def kin(a, b):
    pa, pb = set(a.get("parents", [])), set(b.get("parents", []))
    return a["uid"] in pb or b["uid"] in pa or bool(pa & pb)


def former(w, a, x):
    """¿Son expareja? Las separaciones de antes no se anotaban: se reconocen porque siguen en la misma casa."""
    known = w["lab"]["dynamics"].get("former", {})
    if x["uid"] in known.get(a["uid"], []):
        return True
    if a["home"] != x["home"] or a["uid"] in known or x["uid"] in known or kin(a, x):
        return False
    return a.get("role") == x.get("role") == "Separado/a"


def separated(w, a, x):
    if enabled(w):
        known = w["lab"]["dynamics"].setdefault("former", {})
        for u, v in ((a["uid"], x["uid"]), (x["uid"], a["uid"])):
            if v not in known.setdefault(u, []):
                known[u].append(v)


def minors(h, a):
    return [r for r in h["relatives"] if r["age"] < 18 and a["uid"] in r.get("parents", [])]


def obstacle(w, stays, moves, people):
    """Por qué no pueden vivir en la casa de `stays`; None si pueden pedir permiso."""
    h, old = w["homes"][stays["home"] - 1], w["homes"][moves["home"] - 1]
    local = [people[i] for i in h["members"] if i in people]
    if any(former(w, p, x) for p in (stays, moves) for x in local if x is not stays):
        return "expareja en la casa"
    if size(h) + 1 > ROOMS * PER_ROOM:
        return "no caben"
    if len(old["members"]) < 2:
        return "dejaría la casa sola"
    behind = {people[i]["uid"] for i in old["members"] if i in people and people[i] is not moves}
    if any(not behind & set(r["parents"]) for r in minors(old, moves)):
        return "dejaría solos a sus hijos"
    return None


def places(w, a, b):
    """Las dos casas, en el orden en que la pareja las intenta: (se queda, llega, obstáculo, personas adultas)."""
    people = {x["id"]: x for x in w["farmers"]}
    rows = []
    for stays, moves in ((a, b), (b, a)):
        h, old = w["homes"][stays["home"] - 1], w["homes"][moves["home"] - 1]
        hosts = [people[i] for i in h["members"] if i in people and i != stays["id"] and people[i]["age"] >= 18]
        rows.append((len(minors(old, moves)) - len(minors(h, stays)), size(h), h["id"], stays, moves,
                     obstacle(w, stays, moves, people), hosts))
    return [r[3:] for r in sorted(rows, key=lambda r: r[:3])]


def agreed(w, a, b):
    """(se queda, llega) si toda la gente adulta de una de las casas ya dijo que sí."""
    ps = books(w)
    for stays, moves, stop, hosts in places(w, a, b):
        said = ps[moves["uid"]].get("permits", {})
        if not stop and all(said.get(x["uid"], {}).get("ok") for x in hosts):
            return stays, moves
    return None


def request(w, a, b):
    """A quién pedirle permiso esta noche: (llega, persona de la casa), o el motivo por el que no hay a quién."""
    ps = books(w)
    reasons = []
    for stays, moves, stop, hosts in places(w, a, b):
        if stop:
            reasons.append(stop)
            continue
        said = ps[moves["uid"]].get("permits", {})
        answers = [said.get(x["uid"], {}) for x in hosts]
        no = [s for s in answers if s.get("again", 0) > w["day"]]
        if no:
            reasons.append("no se atreve a pedir permiso" if all(s.get("shy") for s in no) else "no les dieron permiso")
            continue
        ask = [x for x, s in zip(hosts, answers) if not s.get("ok") and not x.get("absent")]
        return (moves, ask[0]) if ask else None
    return " · ".join(sorted(set(reasons)))


def couples(w, active):
    ps = books(w)
    by = {a["uid"]: a for a in active.values()}
    for a in active.values():
        p = ps[a["uid"]]
        b = by.get(p.get("dating"))
        if b and a["id"] < b["id"] and ps[b["uid"]].get("dating") == a["uid"] and w["day"] - p["since"] >= WAIT:
            yield a, b


def evening(w, active, pair):
    """Conversaciones de las 19:00. `pair` evita que alguien tenga dos a la vez."""
    from . import bonds
    d = w["lab"]["dynamics"]
    if not enabled(w) or not full(d):
        return
    waiting = {}
    for a, b in couples(w, active):
        if not bonds.compatible(w, a, b) or agreed(w, a, b):
            continue
        r = request(w, a, b)
        if isinstance(r, str):
            waiting[r] = waiting.get(r, 0) + 1
            p = books(w)[a["uid"]]
            if p.get("noHome") != r:
                p["noHome"] = r
                bonds.note(w, a, b, "convivencia", f"Siguen de novios sin casa donde vivir: {r}", a["home"])
        elif r:
            for z in pair(*r, KIND):
                z["threshold"] = round(z["threshold"] + CROWD * size(w["homes"][r[1]["home"] - 1]), 3)
                yield z
    d["waitingHome"] = waiting


def answered(w, moves, host, status):
    """Lo que contestó la persona de la casa. «Omitida» es que quien llega no se atrevió a preguntar."""
    said = books(w)[moves["uid"]].setdefault("permits", {})
    if status == "aceptada":
        said[host["uid"]] = dict(day=w["day"], ok=True)
    else:
        shy = status == "omitida"
        said[host["uid"]] = dict(day=w["day"], ok=False, shy=shy, again=w["day"] + (AGAIN_SHY if shy else AGAIN_NO))


def move(w, stays, moves):
    """Quien llega cambia de casa. La plata va con la persona; la casa y la despensa siguen donde están."""
    d = w["lab"]["dynamics"]
    h = w["homes"][stays["home"] - 1]
    for p in (stays, moves):
        d["origin"].setdefault(str(p["id"]), p["home"])
        for x in w["farmers"]:
            if x["home"] == p["home"] and x is not p and former(w, p, x):
                separated(w, p, x)  # al volver a casarse ya no se reconocería por la casa
    h.setdefault("allegados", []).append(dict(uid=moves["uid"], con=stays["uid"], desde=moves["home"], day=w["day"]))
    d["withFamily"] = d.get("withFamily", 0) + 1
    moves["home"] = h["id"]
    for x in (stays, moves):
        p = books(w)[x["uid"]]
        p.pop("permits", None)
        p.pop("noHome", None)
    return h


def pairs(w, h, adults):
    """Las parejas de una casa. Con una sola, la lista es la de siempre."""
    if len(adults) <= 2:
        return [adults]
    partners = w["lab"]["dynamics"]["partners"]
    by = {a["id"]: a for a in adults}
    return [[a, by[partners[str(a["id"])]]] for a in adults if a["id"] < partners[str(a["id"])]]


def last_birth(w, h, pair):
    """Último parto. En una casa con dos familias cuenta el de esta pareja, no el de la otra."""
    if not h.get("allegados"):
        return h.get("lastBirth", -730)
    women = {a["uid"] for a in pair if a["sex"] == "F"}
    born = [r["birthday"] - 365 * (r["age"] + 1) for x in w["homes"] for r in x["relatives"]
            if women & set(r.get("parents", []))]
    return max([-730, *born, *(a.get("lostBirth", -730) for a in pair)])
