"""La tienda la lleva una persona, y puede quebrar (opción `tendero`).

La caja de la tienda se vació porque pagaba el turno de todo el que salía a trabajar en «Comercio»,
«Taller» o «Transporte», lo necesitara o no. Con esta opción alguien responde por el negocio:

1. **Contratar**: la tienda paga solo a quien necesita y mientras tenga caja. Quien llega y no
   encuentra trabajo lo recuerda y no vuelve en una semana.
2. **Precios**: si se acabó lo que había, sube un poco el margen; si se queda sin vender, lo baja.
3. **Salir de apuros**: con la caja en rojo pone de su bolsillo, busca un socio entre la gente con la
   que se encuentra o pide un préstamo en el banco de la cabecera, según su carácter.
4. **Cerrar**: si pasan cuatro semanas sin ventas y nadie ayudó, cierra. Los clientes se enteran al
   encontrar la puerta cerrada.
5. **Turnos de noche** (con `escalaReal`): quien atiende mira cada semana qué dejó cada puesto después de
   pagar la mercancía y ofrece los turnos que esas ventas alcanzan a pagar.
6. **La oportunidad de otro**: quien encontró la tienda cerrada y tiene con qué puede reabrirla. Y quien
   volvió varias veces de la plaza sin comida puede abrir una tienda de barrio en su casa: la surte
   comprando en los puestos y responde con su propia plata.

El dinero solo cambia de manos: del bolsillo del tendero o del socio a la caja, y del banco (externo) a
la caja con cuotas. Valores marcados (D): propuesta delegada, funcional mientras no se revise.
"""

from math import hypot

from .evidence import event, profile, stream
from .society import BASE
from . import escala, externo

EPS = 1e-9
CLOSING = 1085  # 18:05: el tendero hace cuentas después del mercado (D)
JOBS = {"Comercio": 1, "Transporte": 1}  # ayudantes que la tienda necesita al día (D)
NO_WORK = 7  # días que alguien tarda en volver a preguntar por trabajo (D)
LOW_CASH = 300.0  # por debajo de esto el negocio está en apuros (circulacion.SHOP_RESERVE)
GOAL_CASH = 1200.0  # capital de trabajo (circulacion.SHOP_CAPITAL)
OWN_SHARE = 0.25  # parte de su plata que el tendero arriesga de una vez (D)
PARTNER_SHARE = 0.15  # parte de su plata que arriesga un socio (D)
PARTNER_RISK = 0.45  # riesgo + ambición medios que acepta entrar de socio (D)
MARKUP = (0.05, 0.35)  # margen mínimo y máximo (D)
MARKUP_STEP = 0.01  # (D)
QUIET = 28  # días sin vender con que se cierra (D)
SEEN = 21  # días que se recuerda haber encontrado cerrado (D)
OPEN_AMBITION = 0.6  # ambición con que alguien abre un negocio (D)
STORE_CAPITAL = 300.0  # lo que se pone para abrir una tienda de barrio (D)
STORE_SAVINGS = 3  # veces ese capital que hay que tener en la casa (D)
EMPTY_TRIPS = 2  # idas a la plaza sin encontrar comida que muestran la oportunidad (D)
STORE_NEAR = 12.0  # distancia a otra tienda que ya se ve desde la casa (D)
STORE_STOCK = 120.0  # kg que caben en una tienda de barrio (D)
STORE_LOAD = 50.0  # kg por viaje de surtido, en carretilla (D)
SIGN = 5.0  # distancia a la que se ve el letrero (D)
DIVIDEND_DAY = 28  # cada cuánto se reparte la ganancia (D)
NIGHT_REVIEW = 7  # noches de cuentas antes de decidir los turnos de un puesto (D)
NIGHT_RETRY = 28  # días que un puesto cerrado espera antes de probar otra vez con una persona (D)


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("tendero", False)


def state(w):
    return w.setdefault("tendero", dict(keeper=None, partners={}, loan=None, closed=0, lastSale=w["day"],
                                        asked={}, hired={}, day=0, stores=[], log=[]))


def is_open(w):
    return not enabled(w) or not state(w)["closed"]


def person(w, uid):
    return next((a for a in w["farmers"] if a["uid"] == uid), None) if uid else None


def tell(w, text, a=None, amount=0.0):
    st = state(w)
    st["log"] = [dict(day=w["day"], text=text), *st["log"][:29]]
    event(w, "tienda", text, a["id"] if a else 0, a["home"] if a else 0, amount=amount)


# ---- Contratar ----


def hires(w, a, act):
    """¿La tienda le da el turno a esta persona? Se sabe al llegar."""
    if not enabled(w):
        return True
    st = state(w)
    if st["hired"].get("day") != w["day"]:
        st["hired"] = dict(day=w["day"])
    n = st["hired"].get(act, 0)
    if is_open(w) and w["shop"]["cash"] >= escala.food(w, LOW_CASH) and n < JOBS.get(act, 0):
        st["hired"][act] = n + 1
        return True
    profile(w, a)["noWork"] = w["day"] + NO_WORK
    return False


def discouraged(w, p):
    return enabled(w) and p.get("noWork", 0) > w["day"]


def night(w, plans, day):
    """Cuántos turnos ofrece esta noche en cada puesto. Vacío: los de siempre (ritmos.SITES).

    `plans` es la noche anterior. Solo usa lo que quien atiende ve en su cuaderno: lo vendido, lo que
    costó la mercancía, los turnos que dio y a cuánta gente no se alcanzó a atender.
    """
    if not enabled(w) or "escala" not in w or not is_open(w) or not state(w)["keeper"]:
        return {}
    from . import ritmos
    prices = w["society"]["market"]["prices"]
    book = state(w).setdefault("noches", {})
    for k, (name, _, _, start, end, most, *_) in ritmos.SITES.items():
        if k in ritmos.PUBLIC:
            continue
        r = book.setdefault(k, dict(turnos=most, desde=day, noches=0, dados=0, ventas=0.0, mercancia=0.0, sinAtender=0))
        here = [p for p in plans.values() if p.get("site") == k]
        if here and r["turnos"]:
            r["noches"] += 1
            r["dados"] += sum(1 for p in here if p["staff"])
            for p in here:
                sale = p.get("purchase")
                if sale:
                    r["ventas"] += sale["amount"]
                    r["mercancia"] += sale["qty"] * prices.get(sale["product"], 0.0)
                elif not p["staff"] and p.get("minutes", 0) >= 3 and "refused" not in p:
                    r["sinAtender"] += 1
        before = r["turnos"]
        if not before:
            if day - r["desde"] < NIGHT_RETRY:
                continue
            r["turnos"] = 1
        elif r["noches"] < NIGHT_REVIEW:
            continue
        else:
            pays = (r["ventas"] - r["mercancia"]) / r["noches"] / (ritmos.NIGHT_PAY * (end - start))
            if pays < before:
                r["turnos"] = max(0, int(pays))
            elif pays >= before + 1 and r["sinAtender"] and before < most:
                r["turnos"] = before + 1
        r.update(desde=day, noches=0, dados=0, ventas=0.0, mercancia=0.0, sinAtender=0)
        if r["turnos"] != before:
            a = person(w, state(w)["keeper"])
            tell(w, f"{name}: " + (f"pasa de {before} a {r['turnos']} turnos por noche" if r["turnos"] else "cierra, no paga ni un turno"), a)
    return {k: r["turnos"] for k, r in book.items()}


# ---- Las cuentas del día ----


def keeper(w):
    """Quien tiene el contrato de la tienda la recibe la primera vez; después responde quien la tenga."""
    st = state(w)
    a = person(w, st["keeper"])
    if a or st["closed"]:
        return a
    contracts = w.get("village", {}).get("contracts", {})
    for job in ("Tienda", "Comercio"):
        a = person(w, contracts.get(job, {}).get("uid"))
        if a:
            st["keeper"] = a["uid"]
            tell(w, f"C{a['id']} queda a cargo de la tienda", a)
            return a
    return None


def day(w):
    if not enabled(w) or w["minute"] != CLOSING or "shop" not in w:
        return
    st = state(w)
    s = w["shop"]
    if st["day"] == w["day"]:
        return
    st["day"] = w["day"]
    stores_day(w)
    if st["closed"]:
        reopen(w)
        return
    a = keeper(w)
    if not a:
        return
    sold = s.get("summary", {}).get("retail", 0.0) if s.get("day") == w["day"] else 0.0
    if s["cash"] > st.get("cash", s["cash"]) + EPS or sold > EPS:
        st["lastSale"] = w["day"]
    st["cash"] = s["cash"]
    prices(w, s, sold)
    repay(w, s)
    dividends(w, s, a)
    st["trouble"] = s["cash"] < escala.food(w, LOW_CASH)
    if st["trouble"]:
        rescue(w, s, a)
    if s["cash"] < escala.food(w, LOW_CASH) and w["day"] - st["lastSale"] >= QUIET:
        close(w, s, a)


def prices(w, s, sold):
    left = sum(s["stock"].get(k, 0.0) for k in BASE)
    if sold > EPS and left <= 1:
        s["markup"] = round(min(MARKUP[1], s["markup"] + MARKUP_STEP), 3)
    elif left > 50 and sold <= EPS:
        s["markup"] = round(max(MARKUP[0], s["markup"] - MARKUP_STEP), 3)


def invest(w, a, amount):
    st = state(w)
    a["cash"] -= amount
    w["shop"]["cash"] += amount
    st["partners"][a["uid"]] = round(st["partners"].get(a["uid"], 0.0) + amount, 4)


def goal(w):
    """Capital de trabajo. Con `escalaReal`, el de la comida más lo que cuesta surtir la ferretería."""
    from . import ferreteria
    extra = ferreteria.capital(w) if "escala" in w and ferreteria.enabled(w) else 0.0
    return escala.food(w, GOAL_CASH) + extra


def rescue(w, s, a):
    """Un intento por día, en el orden que le sale a cada persona."""
    st = state(w)
    p = profile(w, a)
    order = sorted([("own", p["attachment"] + p["duty"]), ("bank", p["risk"] + p["ambition"])],
                   key=lambda x: -x[1])
    for way, _ in order:
        if way == "own" and st.get("ownDay", -99) + QUIET <= w["day"]:
            amount = min(goal(w) - s["cash"], a["cash"] * OWN_SHARE)
            if amount >= escala.food(w, 10):
                st["ownDay"] = w["day"]
                invest(w, a, amount)
                tell(w, f"C{a['id']} puso {amount:.0f} UM de su bolsillo en la tienda", a, amount)
                return
        if way == "bank" and not st["loan"] and borrow(w, s, a):
            return
    # Socio: solo se le pregunta a quien se encontró hoy cara a cara (observe).


def borrow(w, s, a):
    from . import credito, selva
    if not credito.enabled(w):
        return False
    b, loan = credito.bank(w), credito.amount()
    if b["capital"] <= loan:
        return False
    b["capital"] -= loan
    b["granted"] += 1
    s["cash"] += loan
    state(w)["loan"] = dict(amount=loan, paid=0, next=w["day"] + credito.MONTH, late=0)
    externo.entrada(w, "crédito formal", loan)
    tell(w, f"C{a['id']} sacó un préstamo de {loan:.0f} UM para la tienda", a, loan)
    if selva.enabled(w) and not a.get("absent"):
        selva.leave(w, a, 1, "Trámite de crédito para la tienda")
    return True


def repay(w, s):
    from . import credito
    st = state(w)
    loan = st["loan"]
    if not loan or w["day"] < loan["next"]:
        return
    due = loan["amount"] / credito.TERMS
    if s["cash"] < due:
        loan.update(late=loan["late"] + 1, next=w["day"] + 1)
        return
    s["cash"] -= due
    credito.bank(w)["capital"] += due
    externo.salida(w, "cuota de crédito", due)
    loan.update(paid=loan["paid"] + 1, next=loan["next"] + credito.MONTH)
    if loan["paid"] >= credito.TERMS:
        st["loan"] = None
        tell(w, "La tienda terminó de pagar su préstamo")


def dividends(w, s, a):
    """La ganancia por encima del capital de trabajo se reparte según lo que puso cada quien."""
    st = state(w)
    extra = s["cash"] - goal(w)
    if "escala" in w and st["loan"]:
        return  # el préstamo del banco es mayor que el capital de la tienda: primero se paga
    if w["day"] % DIVIDEND_DAY or extra <= escala.food(w, 1) or not st["partners"]:
        return
    live = {u: v for u, v in st["partners"].items() if person(w, u)}
    total = sum(live.values())
    if total <= EPS:
        return
    for u, v in live.items():
        b = person(w, u)
        b["cash"] += extra * v / total
        b["earnings"] = b.get("earnings", 0) + extra * v / total
    s["cash"] -= extra
    tell(w, f"La tienda repartió {extra:.0f} UM de ganancia entre {len(live)}", a, extra)


def close(w, s, a):
    st = state(w)
    st.update(closed=w["day"], keeper=None, trouble=False)
    tell(w, f"C{a['id']} cerró la tienda: {w['day'] - st['lastSale']} días sin vender", a)


def reopen(w):
    """Alguien que encontró cerrado y tiene con qué toma el negocio."""
    st = state(w)
    options = [a for a in w["farmers"]
               if w["day"] - profile(w, a).get("sawClosed", -999) <= SEEN and a["age"] >= 18
               and not a.get("absent") and not a.get("contract") and profile(w, a)["ambition"] >= OPEN_AMBITION
               and a["cash"] >= escala.food(w, GOAL_CASH)]
    if not options:
        return
    a = max(options, key=lambda a: (profile(w, a)["ambition"], a["id"]))
    st.update(closed=0, keeper=a["uid"], lastSale=w["day"])
    start = escala.food(w, GOAL_CASH / 2)
    invest(w, a, start)
    tell(w, f"C{a['id']} reabrió la tienda con {start:.0f} UM", a, start)


# ---- Encuentros: el socio y el letrero ----


def observe(w):
    if not enabled(w) or "shop" not in w:
        return
    day(w)
    st = state(w)
    t = w["minute"]
    if st["closed"] and 420 <= t < 1260:
        for a in w["farmers"]:
            if near(a, -5.0, 7.4, 2.0):
                profile(w, a)["sawClosed"] = w["day"]
    if 420 <= t < 1260 and t % 5 == 0:
        signs(w)
    if st.get("trouble") and 420 <= t < 1200:
        meet(w)


def near(a, x, y, reach):
    return "x" in a and not a.get("indoors") and hypot(a["x"] - x, a["y"] - y) <= reach


def meet(w):
    """El tendero le propone entrar de socio a una persona conocida que se cruza en el camino."""
    st = state(w)
    a = person(w, st["keeper"])
    if not a or a.get("absent") or "x" not in a or st.get("askedDay") == w["day"]:
        return
    contacts = set(profile(w, a)["contacts"])
    for b in w["farmers"]:
        if b["id"] not in contacts or b["home"] == a["home"] or b["age"] < 18:
            continue
        if st["asked"].get(b["uid"], -999) + QUIET > w["day"] or hypot(a["x"] - b["x"], a["y"] - b["y"]) > 1.5:
            continue
        st["asked"][b["uid"]] = st["askedDay"] = w["day"]
        p = profile(w, b)
        from .plaza import trust
        amount = min(goal(w) - w["shop"]["cash"], b["cash"] * PARTNER_SHARE)
        if (p["risk"] + p["ambition"]) / 2 >= PARTNER_RISK and trust(w, b, a) >= 0.5 and amount >= escala.food(w, 10):
            invest(w, b, amount)
            tell(w, f"C{b['id']} entró de socio de la tienda con {amount:.0f} UM", b, amount)
        else:
            event(w, "tienda", f"C{b['id']} no quiso entrar de socio de la tienda", b["id"], b["home"], peer=a["id"])
        return


# ---- Tiendas de barrio ----


def selling(w, home):
    if not enabled(w):
        return None
    return next((s for s in state(w)["stores"] if s["home"] == home), None)


def purse(w, home):
    """La caja de la tienda de barrio, con la forma que usa trading.pay."""
    store = selling(w, home)
    return [store] if store else []


def restocks(w, s):
    """¿Sale hoy a surtir? Hace falta un dueño, plata en la caja y espacio en los estantes."""
    return bool(person(w, s["owner"])) and sum(s["stock"].values()) <= STORE_STOCK / 2 and s["cash"] >= escala.food(w, 10)


def household(w, h):
    """La familia del tendero come de su propia tienda y le paga a la caja el precio de plaza.

    Toma lo de pocos días y deja lo demás en los estantes. No cuenta como venta: una tienda que solo le
    vende a su dueño también cierra.
    """
    from . import plaza, viajes
    from .trading import pay, wallet
    store = selling(w, h["id"])
    if not store:
        return
    people = plaza.family(w, h["id"])
    wanted = max(0.0, viajes.low_days(w, plaza.LOW_DAYS) * plaza.need(h) - plaza.base_stock(h))
    for k in sorted((k for k in BASE if store["stock"].get(k, 0.0) > EPS), key=lambda k: plaza.local(w, k)):
        price = plaza.local(w, k)
        q = min(wanted, store["stock"][k], wallet(people) / price) if price > 0 else 0.0
        if q > EPS:
            pay(people, q * price)
            store["cash"] += q * price
            store["stock"][k] -= q
            h["pantry"][k] = h["pantry"].get(k, 0.0) + q
            wanted -= q


def feeds(w, h):
    """Un solo viaje alcanza para la tienda y la casa si la familia puede pagar su parte."""
    from . import plaza
    from .trading import wallet
    store = selling(w, h["id"])
    prices = [plaza.local(w, k) for k in BASE if plaza.local(w, k) > 0]
    return bool(store and prices and restocks(w, store)
                and wallet(plaza.family(w, h["id"])) >= plaza.need(h) * min(prices))


def wants(w, r):
    store = selling(w, r["home"])
    if not store:
        return 0.0
    return min(STORE_LOAD, STORE_STOCK - sum(store["stock"].values())) - sum(r["basket"].values())


def receive(w, r):
    store = selling(w, r["home"])
    stock = store["stock"] if store else w["homes"][r["home"] - 1]["pantry"]
    for k, q in r["basket"].items():
        stock[k] = stock.get(k, 0.0) + q
    if store:
        household(w, w["homes"][r["home"] - 1])


def signs(w):
    """Quien pasa por delante ve el letrero y lo recuerda."""
    from .plaza import memory
    for s in state(w)["stores"]:
        h = w["homes"][s["home"] - 1]
        for a in w["farmers"]:
            if a["home"] != s["home"] and near(a, h["x"], h["y"], SIGN):
                memory(w["homes"][a["home"] - 1])["sellers"][str(s["home"])] = w["day"]


def stores_day(w):
    from . import plaza
    from .trading import DECAY
    if not plaza.enabled(w):
        return
    st = state(w)
    capital = escala.food(w, STORE_CAPITAL)
    by = {h["id"]: h for h in w["homes"]}
    for s in st["stores"][:]:
        for k in s["stock"]:
            s["stock"][k] *= 1 - DECAY.get(k, 0.0)
        a = person(w, s["owner"])
        left = sum(s["stock"].values())
        if s["sales"] > EPS:
            s["markup"] = min(MARKUP[1], s["markup"] + MARKUP_STEP) if left < 5 else s["markup"]
        elif left > STORE_STOCK / 2:
            s["markup"] = max(MARKUP[0], s["markup"] - MARKUP_STEP)
        s["markup"] = round(s["markup"], 3)
        s["history"] = [*s.get("history", [])[-59:], round(s["sales"], 2)]
        s["sales"] = 0.0
        gone = not a or a["home"] != s["home"]
        if gone or w["day"] - s["lastSale"] >= QUIET:
            for k, q in s["stock"].items():
                by[s["home"]]["pantry"][k] = by[s["home"]]["pantry"].get(k, 0.0) + q
            heirs = [a] if a else [b for b in w["farmers"] if b["home"] == s["home"]]
            for b in heirs:
                b["cash"] += s["cash"] / len(heirs)
            if not heirs:
                w["society"]["groups"][by[s["home"]]["side"]]["cash"] += s["cash"]
            st["stores"].remove(s)
            tell(w, f"Cerró la tienda de barrio de H{s['home']}", a)
    for h in w["homes"]:
        m = h.get("mercado")
        if not m or m["empty"] < EMPTY_TRIPS or selling(w, h["id"]):
            continue
        if any(hypot(by[s["home"]]["x"] - h["x"], by[s["home"]]["y"] - h["y"]) < STORE_NEAR for s in st["stores"]):
            continue
        a = next((a for a in w["farmers"] if a["home"] == h["id"] and a["age"] >= 18 and not a.get("absent")
                  and not a.get("contract") and profile(w, a)["ambition"] >= OPEN_AMBITION
                  and a["cash"] >= capital * STORE_SAVINGS), None)
        if not a:
            continue
        a["cash"] -= capital
        m["empty"] = 0
        st["stores"].append(dict(home=h["id"], owner=a["uid"], cash=capital, stock={}, markup=0.15,
                                 since=w["day"], lastSale=w["day"], sales=0.0))
        tell(w, f"C{a['id']} abrió una tienda de barrio en su casa con {capital:.0f} UM", a, capital)


def morning(w):
    """El dueño sale a surtir si le queda poco. Lo llama plaza.opening."""
    from . import plaza
    if not enabled(w):
        return
    trips = plaza.state(w)["trips"]
    for s in state(w)["stores"]:
        if not restocks(w, s):
            continue
        if any(t["home"] == s["home"] and t["purpose"] == "surtir" for t in trips):
            continue
        r = plaza.trip(s["home"], "plaza" if plaza.market_day(w) else "puerta", "surtir")
        r["who"] = person(w, s["owner"])["id"]
        trips.append(r)
