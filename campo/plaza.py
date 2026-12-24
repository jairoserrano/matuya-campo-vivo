"""Comida entre vecinos: puestos en la plaza, regateo, fiado, trueque y jornal en comida (opción `plaza`).

Antes, lo que le sobraba a un hogar solo salía a las 17:00 hacia la tienda o hacia los compradores de
fuera, y a quien le faltaba lo cubría el banco de alimentos sin que nadie buscara. Aquí los hogares
se encuentran, y cada persona actúa solo con lo que vio o le contaron:

1. **Vender**: por la mañana, quien tiene en la despensa más que su propia reserva carga unos bultos y
   camina a la plaza. No sabe quién va a comprar. Si vuelve sin vender, espera más días para repetir.
2. **Buscar**: quien ve su despensa baja manda a alguien a la plaza. Al llegar mira los puestos que hay,
   escoge, regatea y lleva el mercado a la casa.
3. **Preguntar**: si no encontró, va a la casa de un vecino que recuerda haber visto vendiendo, o de una
   persona conocida. Si no hay nadie en esa casa, perdió el viaje.
4. **Pagar**: de contado; si no alcanza, trueque, fiado si hay confianza, o jornal en comida. Quien es
   solidario regala una porción a quien no tiene con qué.
5. **Trueque de cierre**: antes de recoger, dos vendedores vecinos cambian lo que al otro le falta.

El banco de alimentos queda igual: solo recibe lo que siga faltando a las 17:00.
La comida nunca se duplica: sale de la despensa al bulto, del bulto al canasto y del canasto a la casa.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from math import hypot

from .evidence import event, profile, stream
from .society import BASE
from . import escala

EPS = 1e-9
OPEN = 420  # 07:00: se decide y se carga (D)
BUY = 450  # 07:30: se sale a comprar, cuando ya hay puestos (D)
WAIT = 20  # minutos que se espera en la plaza a que llegue alguien a vender (D)
CLOSE = 690  # 11:30: se recogen los puestos (D)
BARTER = 675  # 11:15: trueque entre puestos (D)
DOOR = 840  # hasta las 14:00 se va a la casa de un vecino (D)
HOME = 1015  # el mercado llega a la despensa antes del cierre de las 17:00 (D)
WORK = (840, 960)  # jornal en comida: 14:00–16:00 (D)
LOW_DAYS = 2.0  # días de comida con los que un hogar sale a buscar (D)
BUY_DAYS = 7.0  # días que se intenta comprar en una ida (D)
CARRY = 25.0  # kg que una persona lleva a pie (D)
LOAD = 50.0  # kg que un vendedor lleva al puesto: un bulto de 50 kg (D)
MIN_LOAD = 5.0  # por menos de esto no se arma puesto (D)
FLOOR = 0.84  # precio mínimo: lo que ya paga el intermediario (livelihoods, Intermediario)
STEP = 0.05  # cuánto mueve el vendedor su precio según cómo le fue (D)
HUNGER = 0.10  # cuánto más acepta pagar quien no tiene nada en casa (D)
CREDIT = 40.0  # UM máximas que un hogar fía a otro (D)
CREDIT_DAYS = 14  # plazo del fiado (D)
WRITE_OFF = 30  # días de mora con que se da por perdido (D)
TRUST = 0.5  # confianza mínima para fiar (D)
GIVE = 0.55  # solidaridad mínima para regalar (livelihoods.share)
GIFT_DAYS = 1.0  # días de comida que se regalan de una vez (D)
VISITS = 3  # casas a las que se pregunta en una salida (D)
PAUSE_MAX = 8  # días máximos sin volver a intentar vender (D)
MEMORY = 30  # días que se recuerda quién vendía (D)
EMPTY_DAYS = 3  # días sin volver a una puerta donde no había comida (D)
SIGHT = 7.0  # distancia a la que se distingue un puesto (D)
REACH = 1.3  # distancia para tratar con alguien (D)
WAGE_HOUR = 0.5  # UM por hora de jornal: 4 UM por ocho horas (land.WAGE)
SQUARE = (-5.0, 6.5)  # entrada de la plaza, frente al mercado
SPOTS = tuple((-8.5 + i, y) for y in (5.0, 2.0) for i in range(8))  # dos filas de ocho puestos (D)
KEEP_DAYS = 400

SELL = "Vendiendo en la plaza"
SETUP = "Llevando bultos a la plaza"
PACK = "Recogiendo el puesto"
SEEK = "Buscando comida en la plaza"
STALL = "Regateando en un puesto"
ASK = "Preguntando por comida a un vecino"
CARRYING = "Llevando el mercado a la casa"
LABOR = "Pagando comida con trabajo"


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("plaza", False)


def state(w):
    return w.setdefault("plaza", dict(day=0, stalls=[], trips=[], debts=[], days=[], today={}))


def note(w, key, value=1.0):
    t = state(w)["today"]
    t[key] = round(t.get(key, 0.0) + value, 4)


def memory(h):
    """Lo que este hogar sabe del mercado: a quién ha visto vender, cómo le fue y a cuánto pide."""
    return h.setdefault("mercado", dict(sellers={}, ask={}, pause=1, next=0, empty=0))


def base_stock(h):
    return sum(max(0.0, h["pantry"].get(k, 0.0)) for k in BASE)


def need(h):
    return max(EPS, (h.get("food") or {}).get("need", 0.0))


def spare(w, h):
    """Lo que al hogar le sobra sobre su propia reserva."""
    return base_stock(h) - h.get("reserveDays", 2) * need(h)


def local(w, k):
    """Precio de plaza del día: lo conoce cualquiera que pregunte."""
    return w["society"]["market"]["prices"].get(k, 0.0)


def family(w, home):
    return [a for a in w["farmers"] if a["home"] == home]


def trust(w, a, b):
    """Confianza de la persona `a` en `b`."""
    return w["lab"].get("trust", {}).get(f"{a['id']}-{b['id']}", profile(w, a)["trust"])


def shift_trust(w, a, b, delta):
    t = w["lab"].setdefault("trust", {})
    t[f"{a['id']}-{b['id']}"] = round(max(0.0, min(0.95, trust(w, a, b) + delta)), 4)


def market_day(w):
    from . import viajes
    return viajes.market_day(w)


# ---- La mañana: cada hogar mira su despensa ----


def ask_price(w, h, k):
    p = local(w, k)
    return max(p * FLOOR, memory(h)["ask"].get(k, 1.0) * p)


def opening(w):
    """07:00. Con lo que cada hogar ve en su despensa decide vender, buscar o nada."""
    from . import tendero, viajes
    st = state(w)
    if st["day"] == w["day"]:
        return
    st.update(day=w["day"], today={})
    fair = market_day(w)
    sellers = []
    for h in w["homes"]:
        if not h.get("food") or not family(w, h["id"]):
            continue
        m = memory(h)
        if base_stock(h) < viajes.low_days(w, LOW_DAYS) * need(h):
            tendero.household(w, h)
        extra = spare(w, h)
        if extra >= MIN_LOAD:
            if fair and m["next"] <= w["day"] and not tendero.selling(w, h["id"]):
                sellers.append(h)
        elif base_stock(h) < viajes.low_days(w, LOW_DAYS) * need(h) and not tendero.feeds(w, h) and not any(
                t["home"] == h["id"] and t["purpose"] == "casa" for t in st["trips"]):
            st["trips"].append(trip(h["id"], "plaza" if fair else "puerta"))
    tendero.morning(w)
    # Los puestos son dieciséis y se turnan: quien no alcanza sitio vuelve a intentarlo otro día.
    sellers.sort(key=lambda h: stream(w, "puesto", h["id"], w["day"]).random())
    for h, (x, y) in zip(sellers, SPOTS):
        cap = viajes.load(w, LOAD)
        load, left = {}, min(cap, spare(w, h))
        # Primero algo de variedad; si queda sitio en el bulto, más de lo que abunda.
        for most in (cap / 2, cap):
            for k in sorted(BASE, key=lambda k: -h["pantry"].get(k, 0.0)):
                q = min(left, h["pantry"].get(k, 0.0), most - load.get(k, 0.0))
                if q > EPS and local(w, k) > 0:
                    h["pantry"][k] -= q
                    load[k] = load.get(k, 0.0) + q
                    left -= q
        if load:
            st["stalls"].append(dict(home=h["id"], who=None, x=x, y=y, leg="ir", stock=load,
                                     loaded=sum(load.values()), sold=0.0, earned=0.0, day=w["day"]))
    note(w, "stalls", len(st["stalls"]))
    note(w, "seekers", sum(t["day"] == 0 for t in st["trips"]))
    for t in st["trips"]:
        t["day"] = t["day"] or w["day"]


def trip(home, leg, purpose="casa"):
    return dict(home=home, who=None, leg=leg, purpose=purpose, basket={}, seen=[], target=None, day=0, bought=0.0)


# ---- Compromisos físicos: BESA decide si la persona va ----


def worker(w, row, people):
    """La persona que ya salió sigue; si aún no carga nada, otra de la casa puede reemplazarla."""
    from . import faenas
    a = people.get(row["who"])
    if a and faenas.free(w, a):
        return a
    if a and (row.get("basket") or row["leg"] not in ("ir", "plaza", "puerta")):
        return None
    a = next((x for x in people.values() if x["home"] == row["home"] and x.get("age", 30) >= 15
              and faenas.free(w, x)), None)
    if a:
        row["who"] = a["id"]
    return a


def schedule(w, people):
    if not enabled(w):
        return
    from .faenas import assign, free
    from . import viajes
    st = state(w)
    t = w["minute"]
    if t == OPEN:
        opening(w)
    if OPEN <= t < HOME:
        for s in st["stalls"]:
            a = worker(w, s, people)
            if not a:
                continue
            if s["leg"] == "vuelve" or t >= CLOSE:
                h = w["homes"][s["home"] - 1]
                assign(a, PACK, h["x"], h["y"])
            else:
                assign(a, SETUP if s["leg"] == "ir" else SELL, s["x"], s["y"])
        for r in st["trips"][:] if t >= BUY else ():
            a = worker(w, r, people)
            if not a:
                viajes.offer_favor(w, r, people)
                continue
            h = w["homes"][r["home"] - 1]
            if r["leg"] == "plaza":
                assign(a, SEEK, *SQUARE)
            elif r["leg"] == "puesto":
                s = stall_of(w, r["target"])
                assign(a, STALL, s["x"], s["y"] + 1) if s else r.update(leg="plaza", target=None)
            elif r["leg"] == "puerta":
                if r["target"] is None:
                    next_door(w, r, a)
                if r["target"] is not None:
                    g = w["homes"][r["target"] - 1]
                    assign(a, ASK, g["x"], g["y"])
            elif r["leg"] == "casa":
                if r.get("favor"):
                    h = w["homes"][r["favor"] - 1]  # primero la casa del vecino que hizo el encargo
                assign(a, CARRYING, h["x"], h["y"])
    if WORK[0] <= t < WORK[1]:
        for d in st["debts"]:
            if not d["labor"]:
                continue
            a = next((x for x in people.values() if x["home"] == d["borrower"] and x.get("age", 30) >= 15
                      and free(w, x)), None)
            if a:
                g = w["homes"][d["lender"] - 1]
                assign(a, LABOR, g["x"], g["y"])


def stall_of(w, home):
    return next((s for s in state(w)["stalls"] if s["home"] == home and s["leg"] == "vende"), None)


def next_door(w, r, a):
    """A quién preguntarle: primero a quien se vio vender, luego a personas conocidas. Nadie más."""
    from . import tendero
    h = w["homes"][r["home"] - 1]
    m = memory(h)
    m["sellers"] = {k: d for k, d in m["sellers"].items() if w["day"] - d <= MEMORY}
    m["nothing"] = {k: d for k, d in m.get("nothing", {}).items() if w["day"] - d < EMPTY_DAYS}
    where = {f["id"]: f["home"] for f in w["farmers"]}
    known = [int(k) for k in sorted(m["sellers"], key=lambda k: (-m["sellers"][k], int(k)))]
    friends = sorted((u for u in profile(w, a)["contacts"] if u in where),
                     key=lambda u: (-w["lab"].get("trust", {}).get(f"{a['id']}-{u}", 0.0), u))
    for home in [*known, *(where[u] for u in friends)]:
        # Quien surte una tienda busca a quien cosecha, no a otra tienda.
        if r["purpose"] == "surtir" and tendero.selling(w, home):
            continue
        if home != r["home"] and home not in r["seen"] and str(home) not in m["nothing"]:
            if len(r["seen"]) < VISITS and w["minute"] < DOOR:
                r["target"] = home
                return
            break
    finish_search(w, r)


def finish_search(w, r):
    r.update(leg="casa", target=None)
    if r["bought"] <= EPS:
        memory(w["homes"][r["home"] - 1])["empty"] += 1
        note(w, "emptyHanded")


# ---- El trato ----


def limit(w, h, k):
    """Lo máximo que se acepta: el precio de la tienda, algo más si en la casa no hay nada."""
    shop = w.get("shop", {}).get("prices", {}).get(k) or local(w, k) * 1.15
    return shop * (1 + (HUNGER if base_stock(h) < 0.5 * need(h) else 0.0))


def haggle(w, buyer, seller, ask, floor):
    """Quien tiene más trato social consigue mejor precio, nunca por debajo del mínimo del vendedor."""
    edge = 0.5 + 0.5 * (profile(w, buyer)["social"] - profile(w, seller)["social"])
    return ask - (ask - floor) * 0.5 * max(0.0, min(1.0, edge))


def deal(w, r, buyer, seller, stock, asking, wanted):
    """Un trato cara a cara. Devuelve los kg que pasan del vendedor al canasto."""
    from .trading import pay, wallet
    h, g = w["homes"][buyer["home"] - 1], w["homes"][seller["home"] - 1]
    got = 0.0
    if r["purpose"] == "surtir":
        from . import tendero
        purse = tendero.purse(w, h["id"])
    else:
        purse = family(w, h["id"])
    for k in sorted((k for k in BASE if stock.get(k, 0.0) > EPS), key=asking):
        ask = asking(k)
        if ask > limit(w, h, k) + EPS or ask <= 0:
            continue
        price = haggle(w, buyer, seller, ask, min(ask, local(w, k) * FLOOR))
        q = min(wanted - got, stock[k], wallet(purse) / price)
        if q > EPS:
            pay(purse, q * price)
            credit_home(w, g, q * price)
            move(stock, r, k, q)
            got += q
            r["spent"] = r.get("spent", 0.0) + q * price
            note(w, "cash", q * price)
            note(w, "sold", q)
        if got >= wanted - EPS:
            break
    if got < wanted - EPS and r["purpose"] == "casa":
        got += without_cash(w, r, h, g, buyer, seller, stock, asking, wanted - got)
    if got > EPS:
        shift_trust(w, buyer, seller, 0.01)
        shift_trust(w, seller, buyer, 0.01)
        memory(h)["sellers"][str(g["id"])] = w["day"]
        r["bought"] += got
        event(w, "plaza", f"C{seller['id']} le vendió {got:.1f} kg a C{buyer['id']}", buyer["id"], h["id"],
              amount=got, peer=seller["id"])
    return got


def move(stock, r, k, q):
    stock[k] = max(0.0, stock[k] - q)
    r["basket"][k] = r["basket"].get(k, 0.0) + q


def credit_home(w, g, value):
    """Lo cobrado entra al hogar que vendió; en una tienda de barrio, a su caja."""
    from . import tendero
    store = tendero.selling(w, g["id"])
    if store:
        store["cash"] += value
        store["sales"] += value
        store["lastSale"] = w["day"]
        return
    people = family(w, g["id"])
    for a in people:
        a["cash"] += value / len(people)
        a["earnings"] = a.get("earnings", 0) + value / len(people)


def without_cash(w, r, h, g, buyer, seller, stock, asking, wanted):
    """No alcanzó el dinero: trueque, fiado, jornal en comida o regalo. Solo para uno o dos días."""
    from . import tendero
    from .trading import wallet
    options = [k for k in sorted(BASE, key=lambda k: asking(k) or 9e9) if stock.get(k, 0.0) > EPS and asking(k) > 0]
    # Quien tiene con qué pagar y no quiso el precio no recibe fiado.
    if not options or wallet(family(w, h["id"])) > min(map(asking, options)) * 1.0:
        return 0.0
    k = options[0]
    price = asking(k)
    store = tendero.selling(w, g["id"])
    q = min(wanted, stock[k], LOW_DAYS * need(h))
    if not store:
        for mine in ("eggs", "milk"):
            value = local_extra(w, mine)
            have = h["pantry"].get(mine, 0.0)
            if have > 0.5 and value > 0 and g["pantry"].get(mine, 0.0) < 0.5:
                give = min(have, q * price / value)
                h["pantry"][mine] -= give
                g["pantry"][mine] = g["pantry"].get(mine, 0.0) + give
                move(stock, r, k, give * value / price)
                note(w, "barter", give * value / price)
                event(w, "trueque", f"C{buyer['id']} cambió {give:.1f} kg de su corral por comida con C{seller['id']}",
                      buyer["id"], h["id"], amount=give, peer=seller["id"])
                return give * value / price
    p = profile(w, seller)
    owed = sum(d["amount"] for d in state(w)["debts"] if d["borrower"] == h["id"] and d["lender"] == g["id"])
    if trust(w, seller, buyer) >= TRUST and owed + q * price <= escala.food(w, CREDIT):
        lend(w, g, h, seller, buyer, q * price, False)
        move(stock, r, k, q)
        note(w, "credit", q)
        return q
    if not store and owed <= EPS and p["ambition"] >= 0.4:
        lend(w, g, h, seller, buyer, q * price, True)
        move(stock, r, k, q)
        note(w, "labor", q)
        return q
    if not store and p["solidarity"] >= GIVE:
        q = min(q, GIFT_DAYS * need(h))
        move(stock, r, k, q)
        note(w, "gift", q)
        event(w, "ayuda", f"C{seller['id']} le regaló {q:.1f} kg a C{buyer['id']}", seller["id"], g["id"],
              amount=q, peer=buyer["id"])
        return q
    return 0.0


def local_extra(w, k):
    from .trading import EXTRAS
    return escala.price(w, k, EXTRAS[k][1])


def lend(w, g, h, seller, buyer, amount, labor):
    state(w)["debts"].append(dict(lender=g["id"], borrower=h["id"], seller=seller["id"], buyer=buyer["id"],
                                  amount=amount, due=w["day"] + CREDIT_DAYS, labor=labor, since=w["day"]))
    how = "a cambio de trabajo" if labor else "fiado"
    event(w, "fiado", f"C{seller['id']} le entrega comida a C{buyer['id']} {how} · {escala.money(w, amount)}",
          buyer["id"], h["id"], amount=amount, peer=seller["id"])


# ---- Lo que pasa cuando alguien llega ----


def here(a, x, y, reach=REACH):
    return "x" not in a or hypot(a["x"] - x, a["y"] - y) <= reach


def observe(w):
    if not enabled(w):
        return
    st = state(w)
    t = w["minute"]
    if t == 0:
        settle(w)
        return
    if t == 360:
        collect(w)
    people = {a["id"]: a for a in w["farmers"]}
    if OPEN <= t < HOME:
        for s in st["stalls"][:]:
            a = people.get(s["who"])
            if not a or a.get("action") != a.get("assignment"):
                continue
            if a["action"] == SETUP:
                s["leg"] = "vende"
            elif a["action"] == PACK:
                unload(w, s)
            elif a["action"] == SELL and sum(s["stock"].values()) <= EPS:
                s["leg"] = "vuelve"
        for r in st["trips"][:]:
            a = people.get(r["who"])
            if a and a.get("action") == a.get("assignment"):
                arrive(w, r, a, people)
        if t == BARTER:
            swap(w, people)
    if WORK[0] <= t < WORK[1]:
        for d in st["debts"][:]:
            if d["labor"] and any(a["home"] == d["borrower"] and a.get("action") == LABOR for a in people.values()):
                d["amount"] -= WAGE_HOUR / 60
                if d["amount"] <= EPS:
                    st["debts"].remove(d)
                    event(w, "fiado", f"H{d['borrower']} terminó de pagar con trabajo a H{d['lender']}", home=d["borrower"])


def wants(w, r):
    if r["purpose"] == "surtir":
        from . import tendero
        return tendero.wants(w, r)
    from .viajes import favor_wants
    return wants_home(w, r) + favor_wants(w, r) - sum(r["basket"].values())


def wants_home(w, r):
    h = w["homes"][r["home"] - 1]
    return max(0.0, min(CARRY, BUY_DAYS * need(h) - base_stock(h)))


def arrive(w, r, a, people):
    h = w["homes"][r["home"] - 1]
    act = a["action"]
    if act == SEEK and r["leg"] == "plaza":
        from . import abasto
        abasto.pick_up(w, a)
        look(w, r, a, people)
    elif act == STALL and r["leg"] == "puesto":
        s = stall_of(w, r["target"])
        r["seen"].append(r["target"])
        seller = people.get(s["who"]) if s else None
        if seller and seller.get("action") == SELL and here(seller, s["x"], s["y"]):
            g = w["homes"][s["home"] - 1]
            before = s["earned"]
            cash = sum(f["cash"] for f in family(w, g["id"]))
            got = deal(w, r, a, seller, s["stock"], lambda k: ask_price(w, g, k), wants(w, r))
            s["sold"] += got
            s["earned"] = before + sum(f["cash"] for f in family(w, g["id"])) - cash
        r["target"] = None
        look(w, r, a, people)
    elif act == ASK and r["leg"] == "puerta" and r["target"] is not None:
        door(w, r, a)
    elif act == CARRYING and r["leg"] == "casa":
        if r.get("favor"):
            from .viajes import hand_over
            hand_over(w, r, a)
            return
        store_basket(w, r, h)


def look(w, r, a, people):
    """En la plaza se ven los puestos atendidos. Se escoge el más barato entre los que se ven."""
    h = w["homes"][r["home"] - 1]
    m = memory(h)
    if wants(w, r) <= 0.5:
        r.update(leg="casa", target=None)
        return
    best = None
    for s in state(w)["stalls"]:
        seller = people.get(s["who"])
        if s["leg"] != "vende" or not seller or seller.get("action") != SELL:
            continue
        if "x" in a and hypot(a["x"] - s["x"], a["y"] - s["y"]) > SIGHT:
            continue
        m["sellers"][str(s["home"])] = w["day"]
        if s["home"] in r["seen"] or s["home"] == r["home"]:
            continue
        g = w["homes"][s["home"] - 1]
        offers = [ask_price(w, g, k) for k, q in s["stock"].items() if q > EPS]
        if offers and (best is None or min(offers) < best[0]):
            best = (min(offers), s["home"])
    if best:
        r.update(leg="puesto", target=best[1])
        return
    r["wait"] = r.get("wait", 0) + 1
    if r["bought"] <= EPS and r["wait"] < WAIT:
        r.update(leg="plaza", target=None)
        return
    talk(w, r, a)
    if r["bought"] > need(h) or r["purpose"] == "surtir" and r["bought"] > EPS:
        r.update(leg="casa", target=None)
    else:
        r.update(leg="puerta", target=None, seen=[])


def talk(w, r, a):
    """En la plaza se conversa: se cruza lo que cada quien sabe con conocidos que también estén allí."""
    mine = memory(w["homes"][r["home"] - 1])["sellers"]
    contacts = set(profile(w, a)["contacts"])
    for b in w["farmers"]:
        if b["id"] in contacts and b["home"] != a["home"] and "x" in a and hypot(a["x"] - b["x"], a["y"] - b["y"]) <= 3:
            for k, d in memory(w["homes"][b["home"] - 1])["sellers"].items():
                if int(k) != r["home"]:
                    mine[k] = max(mine.get(k, 0), d)


def door(w, r, a):
    """En la casa del vecino: hay que encontrar a alguien, y solo esa familia sabe qué le sobra."""
    from . import tendero
    home = r["target"]
    r["seen"].append(home)
    r["target"] = None
    g = w["homes"][home - 1]
    host = next((b for b in family(w, home) if not b.get("absent") and here(b, g["x"], g["y"], 2.5)), None)
    if host is None:
        note(w, "nobodyHome")
    else:
        store = tendero.selling(w, home)
        if sum(store["stock"].values()) <= EPS if store else spare(w, g) <= EPS:
            memory(w["homes"][r["home"] - 1]).setdefault("nothing", {})[str(home)] = w["day"]
        if store:
            deal(w, r, a, host, store["stock"], lambda k: store_price(w, store, k), wants(w, r))
        elif spare(w, g) > EPS:
            extra = spare(w, g)
            wanted = min(extra, wants(w, r))
            if wanted > EPS:
                deal(w, r, a, host, g["pantry"], lambda k: ask_price(w, g, k), wanted)
        else:
            memory(w["homes"][r["home"] - 1])["sellers"].pop(str(home), None)
    # Para la casa basta con lo de un día; la tienda sigue preguntando hasta llenar la carga.
    enough = r["purpose"] == "casa" and r["bought"] > need(w["homes"][r["home"] - 1])
    if enough or wants(w, r) <= 0.5:
        r["leg"] = "casa"


def store_price(w, store, k):
    return local(w, k) * (1 + store["markup"])


def swap(w, people):
    """Trueque entre puestos vecinos: cada uno da lo que le sobra y recibe lo que no tiene en casa."""
    rows = [s for s in state(w)["stalls"] if s["leg"] == "vende" and people.get(s["who"], {}).get("action") == SELL]
    rows.sort(key=lambda s: s["x"])
    for s, t in zip(rows, rows[1:]):
        g, h = w["homes"][s["home"] - 1], w["homes"][t["home"] - 1]
        lacks = lambda house, stock, k: house["pantry"].get(k, 0.0) + stock.get(k, 0.0) < need(house)
        a = next((k for k in s["stock"] if s["stock"][k] > 1 and lacks(h, t["stock"], k)), None)
        b = next((k for k in t["stock"] if t["stock"][k] > 1 and lacks(g, s["stock"], k)), None)
        if not a or not b or a == b:
            continue
        value = min(s["stock"][a] * local(w, a), t["stock"][b] * local(w, b), 10 * min(local(w, a), local(w, b)))
        qa, qb = value / local(w, a), value / local(w, b)
        s["stock"][a] -= qa
        t["stock"][b] -= qb
        s["stock"][b] = s["stock"].get(b, 0.0) + qb
        t["stock"][a] = t["stock"].get(a, 0.0) + qa
        note(w, "barter", qa + qb)
        event(w, "trueque", f"C{s['who']} y C{t['who']} cambiaron {qa:.1f} kg por {qb:.1f} kg en la plaza",
              s["who"], s["home"], amount=qa + qb, peer=t["who"])


def unload(w, s):
    """El puesto vuelve a la casa y la familia saca la cuenta: precio y si vale la pena repetir."""
    h = w["homes"][s["home"] - 1]
    m = memory(h)
    for k, q in s["stock"].items():
        h["pantry"][k] = h["pantry"].get(k, 0.0) + q
    share = s["sold"] / max(EPS, s["loaded"])
    if s["leg"] != "ir":
        for k in s["stock"]:
            old = m["ask"].get(k, 1.0)
            m["ask"][k] = round(max(FLOOR, old * (1 + STEP if share > 0.9 else 1 - STEP if share < 0.1 else 1)), 4)
        m["pause"] = 1 if share > 0.3 else min(PAUSE_MAX, m["pause"] * 2)
        m["next"] = w["day"] + m["pause"]
        m["earned"] = round(m.get("earned", 0.0) + s["earned"], 3)
        if s["sold"] > EPS:
            event(w, "plaza", f"H{h['id']} volvió de la plaza · vendió {s['sold']:.1f} de {s['loaded']:.1f} kg",
                  s["who"] or 0, h["id"], amount=s["earned"])
    state(w)["stalls"].remove(s)


def store_basket(w, r, h):
    st = state(w)
    kg = sum(r["basket"].values())
    if r["purpose"] == "surtir":
        from . import tendero
        tendero.receive(w, r)
    else:
        for k, q in r["basket"].items():
            h["pantry"][k] = h["pantry"].get(k, 0.0) + q
        if kg > EPS:
            memory(h)["empty"] = 0
            note(w, "homes")
    st["trips"].remove(r)


def settle(w):
    """Medianoche: quien no alcanzó a volver ya durmió en su casa con lo que llevaba."""
    st = state(w)
    for s in st["stalls"][:]:
        unload(w, s)
    for r in st["trips"][:]:
        store_basket(w, r, w["homes"][r["home"] - 1])
    if st["today"]:
        st["days"] = [*st["days"][-(KEEP_DAYS - 1):], dict(day=st["day"], **st["today"])]
        st["today"] = {}


def collect(w):
    """06:00: se pagan los fiados vencidos con el dinero que haya."""
    from .trading import pay, wallet
    st = state(w)
    people = {a["id"]: a for a in w["farmers"]}
    for d in st["debts"][:]:
        if d["due"] > w["day"]:
            continue
        payers = family(w, d["borrower"])
        paid = min(d["amount"], wallet(payers))
        seller, buyer = people.get(d["seller"]), people.get(d["buyer"])
        if paid > EPS and family(w, d["lender"]):
            pay(payers, paid)
            credit_home(w, w["homes"][d["lender"] - 1], paid)
            d["amount"] -= paid
        if d["amount"] <= EPS:
            st["debts"].remove(d)
            if seller and buyer:
                shift_trust(w, seller, buyer, 0.05)
            event(w, "fiado", f"H{d['borrower']} pagó su fiado a H{d['lender']}", home=d["borrower"], amount=paid)
        elif w["day"] - d["due"] >= WRITE_OFF:
            st["debts"].remove(d)
            if seller and buyer:
                shift_trust(w, seller, buyer, -0.3)
            event(w, "fiado", f"H{d['lender']} dio por perdido un fiado de H{d['borrower']}", home=d["lender"], amount=d["amount"])
