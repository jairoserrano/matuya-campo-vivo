"""Libros de cuentas de cada parte del pueblo (opción `libros`).

La tienda, la alcaldía, las veredas, la empresa de energía, las juntas, los negocios y cada casa llevan un
libro. Cada peso que entra o sale queda anotado en el momento en que se mueve, con su concepto.

**Cómo se anota.** La plata la mueven más de cien funciones del modelo. En vez de pedirle a cada una que
escriba en un libro, la caja misma es la que anota (`Caja`): al cambiar su saldo guarda cuánto cambió y qué
función lo cambió. CONCEPTOS dice cómo se llama ese movimiento. Así ningún pago queda por fuera, tampoco los
que se programen después.

**Qué se revisa.** Cada minuto el saldo del libro se compara con la plata que hay en la caja. Si no coinciden,
la diferencia se anota como «Sin anotar». Al cierre del día se suma todo el pueblo: lo que entró menos lo que
salió debe ser igual a lo que vino de fuera menos lo que se fue (`externo.py`). Lo que sobre o falte apareció
o desapareció sin que nadie lo pagara, y se muestra con el concepto que lo produjo.

Solo mide: no mueve plata ni cambia ninguna decisión. Los libros de las casas son de la investigación, no del
pueblo: ningún agente los lee.
"""

import sys
from copy import deepcopy

EPS = 1e-9
CLOSE = 1439  # el día se cierra a las 23:59
KEEP_LINES = 240  # renglones recientes que se guardan por libro
KEEP_HOME_LINES = 60  # los de cada casa: son muchas
KEEP_DAYS = 60  # días de cuadre del pueblo que se guardan
OUTSIDE = {"banco"}  # lleva libro, pero su plata no es del pueblo
LOST = "Sin anotar"
CHANGED = "Canje de moneda"
OPENING = "Saldo con que se abre el libro"
STARTED = "Caja nueva"
CLOSING = "Caja que se cierra"
MOVED = "Mudanza: la persona llega o se va con su plata"

# Lo que anotaron las cajas desde el último minuto. El mundo avanza bajo un solo bloqueo (live.World.lock).
_rows = []


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("libros", False)


# ---- Cómo se llama cada movimiento ----

def kind(names):
    return lambda f: names.get(f.get("kind"), str(f.get("kind")))


CALLER = object()  # el nombre lo da la función que la llamó

# El mismo nombre a los dos lados de un pago: el signo dice quién pagó y quién cobró.
CONCEPTOS = {
    "abasto.direct": "Compra directa a un vecino",
    "abasto.order": "Encargo a la tienda",
    "abasto.deliveries": "Encargo a la tienda",
    "agenda.observe": "Trabajo de una cita acordada",
    "aperos.boost": "Alquiler de aperos",
    "aperos.buy": "Compra de aperos",
    "bonds.apply": "Asesoría pagada a un vecino",
    "cementerio.coffin": "Ataúd",
    "circuito.match": "Jornal acordado",
    "circuito.finish": "Pago al terminar un trabajo",
    "circulacion.capital": "Capital que llega de fuera a la tienda",
    "circulacion.distribute": "Reparto de excedentes de la vereda",
    "commons.day": "Aporte para lo común",
    "credito.ask": "Préstamo del banco",
    "credito.collect": "Cuota del banco",
    "dynamics.death": "Herencia",
    "empresas.launch": "Capital de un negocio",
    "empresas.observe": "Sueldo de un negocio",
    "empresas.supply": "Surtido de un negocio",
    "empresas.retail": "Compra en un negocio",
    "emergencia.market": "Préstamo entre vecinos",
    "empresas.close": "Cierre de cuentas de un negocio",
    "energia.company": "Operación de la planta de energía",
    "energia.settle": "Recibo de la luz",
    "energia.streetlights": "Alumbrado público",
    "energia.consider": "Panel solar",
    "escala.scale": CHANGED,
    "escala.shop": CHANGED,
    "estates.transact": "Compra o venta de tierra",
    "externo.pagar": lambda f: str(f.get("concept", "Pago")).capitalize(),
    "fabricas.buy_from_homes": lambda f: "Compra de leche" if f.get("k") == "milk" else "Compra a las casas",
    "fabricas.day": "Venta de la fábrica",
    "fabricas.deliver": "Entrega de la fábrica a la tienda",
    "families.share": "Reparto dentro de la casa",
    "families.count": "Apoyo a familias",
    "ferreteria.restock": "Surtido de la ferretería",
    "ferreteria.buy": "Compra en la ferretería",
    "ferreteria.consigned": "Pago de mercancía en consignación",
    "ferreteria.settle": "Pago de mercancía pendiente",
    "gobierno.giro": "Transferencia de la Nación",
    "gobierno.slots": "Gasto de una partida",
    "gobierno.collect_ica": "Industria y comercio",
    "gobierno.apply_tax": "Impuesto predial",
    "gobierno.course": "Curso de la alcaldía",
    "granja.settle": "Venta de animales y productos",
    "granja.fair": "Compra de animales en la feria",
    "hato.earn": "Venta de ganado",
    "hato.bull": "Servicio de toro",
    "hato.cattle": "Medicina para el ganado",
    "households.build": "Mejora de la casa",
    "households.day": "Gasto de la casa",
    "households.account": "Cuidado pagado",
    "initiatives.contract": "Contrato de una iniciativa",
    "initiatives.account": "Pago de una iniciativa",
    "land.work": "Jornal",
    "land.distribute": "Reparto de la cosecha vendida",
    "linderos.answer": "Arreglo de linderos",
    "linderos.palms": "Venta de palma",
    "live.edit": "Cambio hecho por la administración",
    "livelihoods.lease": "Arriendo de tierra",
    "livelihoods.deposit": CALLER,
    "livelihoods.day": "Pago de una venta a plazo o una deuda",
    "livelihoods.credit": "Préstamo entre vecinos",
    "livelihoods.exchange": "Venta de cosecha a compradores",
    "madera.invest": "Inversión en el aserradero",
    "madera.answer": "Compra de madera",
    "madera.sell": "Venta de madera",
    "madera.post": "Postes de la red eléctrica",
    "madera.refill": "Gas o leña para cocinar",
    "madera.spend": "Gas o leña para cocinar",
    "metasbdi.buy_inputs": "Compra de insumos",
    "movilidad.maintain": "Gasolina y taller de motos",
    "movilidad.dispatch": "Pasaje",
    "movilidad.settle": "Compra de moto o bicicleta",
    "movilidad.inherit": "Herencia",
    "municipal.account": "Sueldo de servicios municipales",
    "obras.refund": "Devolución del ahorro para la casa",
    "obras.save": "Ahorro para la casa",
    "obras.prepare": "Materiales para la casa",
    "obras.execute": "Obra de la casa",
    "oficios.prepare": "Prestación o impuesto de oficios",
    "oficios.account": "Sueldo de un cargo",
    "panaderia.release": "Harina en consignación",
    "panaderia.sale": "Venta de pan",
    "paradero.send_school": "Transporte escolar",
    "perturbaciones.steal": "Robo",
    "plaza.credit_home": CALLER,
    "plaza.deal": "Comida entre vecinos",
    "plaza.collect": "Pago del fiado",
    "poblacion.leisure_spend": "Gasto de diversión",
    "pueblo.region": "Viajes y visitantes",
    "pueblo.commerce": "Comisión por atender en la tienda",
    "recursos.buy_water": "Compra de agua",
    "respuesta.treasury": "Obra con presupuesto",
    "respuesta.advance": "Obra con presupuesto",
    "respuesta.quota": "Cuota para un convite",
    "respuesta.gather": "Devolución de cuotas",
    "respuesta.answer": "Proyecto de la gobernación",
    "respuesta.materials": "Materiales de una obra pública",
    "respuesta.finish": "Sobrante de una obra",
    "respuesta.fees": "Cuota de la junta",
    "respuesta.tank_orders": "Agua en carrotanque",
    "respuesta.observe": "Trabajo en una obra pública",
    "ritmos.pay": lambda f: "Ronda nocturna" if f.get("public") else "Turno de noche",
    "ritmos.food": "Comida servida o mercado de madrugada",
    "rural.settle": "Cierre de cuentas de la vereda",
    "salud.prescribe": "Medicinas",
    "salud.kit_dose": "Medicina del botiquín",
    "salud.restock_kit": "Surtido del botiquín",
    "salud.buy_public": "Medicinas del puesto de salud",
    "semillas.obtain": "Compra de semilla",
    "semillas.control": "Control de plagas",
    "siembra.stakes": "Estacas de yuca",
    "society.close_market": "Venta de cosecha de la vereda",
    "tendero.invest": "Capital que pone el tendero o un socio",
    "tendero.borrow": "Préstamo del banco",
    "tendero.repay": "Cuota del banco",
    "tendero.dividends": "Reparto de ganancias de la tienda",
    "tejido.transfer": CALLER,
    "tejido.incident": "Hurto",
    "tejido.justice": "Reparación por un hurto",
    "tejido.assembly": "Fondo común y ayudas",
    "tendero.household": "Comida de la casa del tendero",
    "tendero.stores_day": "Capital o cierre de una tienda de barrio",
    "territorio.repair": "Arreglo de una vía",
    "trading.pay": CALLER,
    "trading.buy": "Comida de la tienda",
    "trading.source": "Cosecha vendida a la tienda",
    "trading.trade": kind(dict(family="Cosecha vendida a la tienda", village="Cosecha vendida a la tienda",
                               imports="Comida traída de fuera", exports="Venta a compradores de fuera",
                               retail="Comida de la tienda")),
    "transito.dispatch": "Pasaje de bus",
    "viajes.hand_over": "Compra traída de la cabecera",
    "vivienda.credit": CALLER,
    "vivienda.sell": "Compra de una casa",
    "vivienda.service": "Arriendo o cuota de la casa",
    "vivienda.settle": "Compra o reparto de una casa",
}


def concept(frame):
    """Sube desde quien escribió en la caja hasta la función que tiene nombre en CONCEPTOS."""
    seen = None
    for _ in range(6):
        if frame is None:
            break
        key = f"{frame.f_globals.get('__name__', '').rsplit('.', 1)[-1]}.{frame.f_code.co_name}"
        name = CONCEPTOS.get(key)
        seen = seen or key
        if isinstance(name, str):
            return name
        if name is not None and name is not CALLER:
            return name(frame.f_locals)
        frame = frame.f_back
    return f"Sin nombre ({seen})"


# ---- La caja que anota ----

class Caja(dict):
    """Un diccionario igual a los demás, que anota cuando cambia el campo donde está la plata."""

    __slots__ = ("libro", "campo")

    def __setitem__(self, k, v):
        if k == self.campo:
            delta = v - self.get(k, 0.0)
            if delta:
                _rows.append((self.libro, delta, concept(sys._getframe(1))))
        dict.__setitem__(self, k, v)

    def update(self, *args, **kw):
        new = dict(*args, **kw)
        if self.campo in new:
            delta = new[self.campo] - self.get(self.campo, 0.0)
            if delta:
                _rows.append((self.libro, delta, concept(sys._getframe(1))))
        dict.update(self, new)

    def __deepcopy__(self, memo):
        c = Caja.__new__(Caja)
        memo[id(self)] = c
        c.libro, c.campo = self.libro, self.campo
        dict.update(c, {k: deepcopy(v, memo) for k, v in self.items()})
        return c

    def __reduce__(self):
        return dict, (dict(self),)


def box(o, book, field):
    c = Caja.__new__(Caja)
    c.libro, c.campo = book, field
    dict.update(c, o)
    return c


def places(w):
    """Todas las cajas del pueblo: (contenedor, clave, libro, campo). Aquí se decide quién lleva libro."""
    s = w.get("society", {})
    if "state" in s:
        yield s, "state", "alcaldia", "budget"
    for i in range(len(s.get("groups", ()))):
        yield s["groups"], i, f"vereda:{i}", "cash"
    if "shop" in w:
        yield w, "shop", "tienda", "cash"
    if "energia" in w:
        yield w, "energia", "energia", "cash"
    if "credito" in w:
        yield w, "credito", "banco", "capital"
    lab = w.get("lab", {})
    for i in range(len(lab.get("buyers", ()))):
        yield lab["buyers"], i, f"comprador:{i}", "cash"
    if "economics" in lab:
        yield lab, "economics", "garantia", "escrow"
    social = lab.get("socialBook", {})
    if "pueblo" in social:
        yield social, "pueblo", "fondo", "fund"
    firms = social.get("enterprise", {}).get("firms", {})
    for k in firms:
        yield firms, k, f"negocio:{k}", "cash"
    plans = social.get("housing", {}).get("plans", {})
    for k in plans:
        yield plans, k, f"ahorro:{k}", "fund"
    stores = (w.get("tendero") or {}).get("stores", [])
    for i, x in enumerate(stores):
        yield stores, i, f"barrio:{x['home']}", "cash"
    r = w.get("respuesta") or {}
    for k in r.get("boards", {}):
        yield r["boards"], k, f"junta:{k}", "fund"
    for i, p in enumerate(r.get("promises", [])):
        yield r["promises"], i, f"obra:{p['id']}", "fund"
    people = w.get("farmers", [])
    for i, a in enumerate(people):
        yield people, i, f"persona:{a.get('uid') or 'C' + str(a['id'])}", "cash"


def um(account):
    """El ahorro para construir se lleva en centésimas de UM (campo/obras.py); lo demás, en UM."""
    return 0.01 if account.startswith("ahorro:") else 1.0


def held(w):
    """Plata pagada por adelantado que todavía no es de nadie: (libro, valor, concepto)."""
    from . import respuesta
    if w.get("shop", {}).get("anticipos") is not None:
        yield "anticipos", w["shop"]["anticipos"], "Encargo a la tienda"
    if "respuesta" in w:
        homes = (w["respuesta"].get("tank") or {}).get("homes", {})
        yield "carrotanque", respuesta.TANK_PRICE * len(homes), "Agua en carrotanque"


def owner(w, book):
    """Nombre y tipo del libro, y quién responde por él."""
    sort, _, ref = book.partition(":")
    home = lambda k: next((h for h in w["homes"] if h["id"] == int(k)), None)
    contracts = w.get("village", {}).get("contracts", {})
    if sort == "tienda":
        return "Tienda del pueblo", (w.get("tendero") or {}).get("keeper") or contracts.get("Tienda", {}).get("uid")
    if sort == "alcaldia":
        return "Alcaldía", w.get("gobierno", {}).get("mayor")
    if sort == "vereda":
        return "Vereda " + w["society"]["groups"][int(ref)]["name"], None
    if sort == "energia":
        return "Empresa de energía", contracts.get("Electricidad", {}).get("uid")
    if sort == "banco":
        return "Banco de la cabecera", None
    if sort == "comprador":
        return "Comprador de fuera · " + w["lab"]["buyers"][int(ref)]["name"], None
    if sort == "anticipos":
        return "Encargos pagados por adelantado", None
    if sort == "carrotanque":
        return "Agua pagada por adelantado", None
    if sort == "garantia":
        return "Ventas a plazo por cobrar", None
    if sort == "fondo":
        return "Fondo común", contracts.get("Liderazgo comunitario", {}).get("uid")
    if sort == "negocio":
        f = w["lab"]["socialBook"]["enterprise"]["firms"].get(ref, {})
        goods = dict(eggs="huevos", milk="leche", oil="aceite")
        return f"Negocio de {goods.get(f.get('good'), f.get('good') or 'varios')} · H{f.get('home', '?')}", f.get("owner")
    if sort == "barrio":
        s = next((s for s in w["tendero"]["stores"] if str(s["home"]) == ref), {})
        return f"Tienda de barrio · H{ref}", s.get("owner")
    if sort == "junta":
        return f"Junta · {ref}", None
    if sort == "obra":
        p = next((p for p in w["respuesta"]["promises"] if str(p["id"]) == ref), {})
        return f"Obra pública · {p.get('asset', ref)}", p.get("mayor")
    if sort == "casa":
        h = home(ref)
        return h["name"] if h else f"H{ref}", None
    return book, None


def book_of(account, homes):
    """La plata de las personas y el ahorro para construir van al libro de la casa."""
    sort, _, ref = account.partition(":")
    if sort == "persona":
        return f"casa:{homes.get(ref, 0)}"
    return f"casa:{ref}" if sort == "ahorro" else account


# ---- Cada minuto ----

def state(w):
    return w.setdefault("libros", dict(desde=w["day"], saldo={}, hoy={}, lineas={}, casa={}, dias=[]))


def open_books(w, only_people=False):
    """Pone la caja que anota donde haya un diccionario común. Lo llama live.advance al copiar el mundo."""
    if not enabled(w):
        if "libros" in w:
            close_all(w)
        return
    for holder, k, account, field in list(places(w)):
        if only_people and not account.startswith("persona:"):
            continue
        o = holder[k]
        if type(o) is not Caja or o.libro != account:
            holder[k] = box(o, account, field)


def close_all(w):
    """Al apagar la opción todo vuelve a ser un diccionario común. El historial ya guardado se queda."""
    for holder, k, _, _ in list(places(w)):
        if type(holder[k]) is Caja:
            holder[k] = dict(holder[k])
    w.pop("libros")
    _rows.clear()


def write(w, st, book, delta, name):
    row = st["hoy"].setdefault(book, {}).setdefault(name, [0.0, 0.0])
    row[delta < 0] += abs(delta)
    lines = st["lineas"].setdefault(book, [])
    if lines and lines[-1][:3] == [w["day"], w["minute"], name] and (lines[-1][3] < 0) == (delta < 0):
        lines[-1][3] += delta  # varias personas de la casa en el mismo pago
        return
    lines.append([w["day"], w["minute"], name, delta])
    keep = KEEP_HOME_LINES if book.startswith("casa:") else KEEP_LINES
    if len(lines) > keep:
        del lines[: len(lines) - keep]


def observe(w, history=None):
    """Pasa al libro lo que anotaron las cajas, lo compara con la plata que hay y cierra el día."""
    rows = list(_rows)
    _rows.clear()
    if not enabled(w):
        return
    st = state(w)
    first = not st["saldo"]
    if first:
        st["base"] = frontier(w)  # lo de hoy antes de abrir los libros no cuenta en el cuadre
    now = {account: float(holder[k].get(field, 0.0) or 0.0) * um(account) for holder, k, account, field in places(w)}
    apart = {}
    for account, value, name in held(w):
        now[account], apart[account] = float(value), name
    old = st["casa"]
    homes = {a.get("uid") or f"C{a['id']}": a["home"] for a in w["farmers"]}
    where = {**homes, **old}  # lo de este minuto se anota en la casa donde estaba la persona
    for account, delta, name in rows:
        delta *= um(account)
        if account in st["saldo"]:
            st["saldo"][account] += delta
            write(w, st, book_of(account, where), delta, name)
    for account, there in now.items():
        fresh = account not in st["saldo"]
        gap = there - st["saldo"].get(account, 0.0)
        if abs(gap) > 1e-6:
            write(w, st, book_of(account, where), gap, OPENING if first else apart.get(account) or
                  (STARTED if fresh else LOST))
        st["saldo"][account] = there
    for account in [a for a in st["saldo"] if a not in now]:
        left = st["saldo"].pop(account)
        if abs(left) > 1e-6:
            write(w, st, book_of(account, where), -left, CLOSING)
    for uid, home in homes.items():
        cash = now.get(f"persona:{uid}", 0.0)
        if old.get(uid, home) != home and abs(cash) > EPS:
            write(w, st, f"casa:{old[uid]}", -cash, MOVED)
            write(w, st, f"casa:{home}", cash, MOVED)
    st["casa"] = homes
    if w["minute"] == CLOSE:
        close_day(w, st, history)


# ---- El cierre del día ----

def balances(w, st):
    out = {}
    for account, value in st["saldo"].items():
        book = book_of(account, st["casa"])
        out[book] = out.get(book, 0.0) + value
    return out


def frontier(w):
    """Lo que `externo` anotó hoy: plata que vino de fuera y plata que se fue."""
    rows = w.get("externo", {}).get("dias", [])
    row = rows[-1] if rows and rows[-1]["day"] == w["day"] else {}
    return [sum(row.get("entradas", {}).values()), sum(row.get("salidas", {}).values())]


def audit(w, st):
    """¿Cuadra el pueblo? Neto por concepto, sin los libros de fuera ni el saldo inicial."""
    net = {}
    for book, concepts in st["hoy"].items():
        if book.partition(":")[0] in OUTSIDE:
            continue
        for name, (inn, off) in concepts.items():
            net[name] = net.get(name, 0.0) + inn - off
    net.pop(OPENING, None)
    changed = net.pop(CHANGED, 0.0)  # cambiar los precios de la comida no mueve plata: cambia lo que vale
    came, left = frontier(w)
    if "base" in st:
        before = st.pop("base")
        came, left = came - before[0], left - before[1]
    total = sum(net.values())
    more = dict(canje=round(changed, 2)) if changed else {}
    return dict(day=w["day"], **more, neto=round(total, 2), entra=round(came, 2), sale=round(left, 2),
                diferencia=round(total - (came - left), 2) + 0.0,
                conceptos={k: round(v, 2) for k, v in sorted(net.items(), key=lambda x: -abs(x[1])) if abs(v) > 0.005})


def close_day(w, st, history):
    today, now = st["hoy"], balances(w, st)
    st["dias"] = [*st["dias"][-(KEEP_DAYS - 1):], audit(w, st)]
    if history is not None:
        books, lines = [], []
        for book in sorted({*today, *now}):
            concepts = today.get(book, {})
            inn, off = (sum(v[i] for v in concepts.values()) for i in (0, 1))
            lost = concepts.get(LOST, (0.0, 0.0))
            end = now.get(book, 0.0)
            books.append((book, round(end - inn + off, 4), round(inn, 4), round(off, 4), round(end, 4),
                          round(lost[0] - lost[1], 4)))
            lines += [(book, name, round(v[0], 4), round(v[1], 4)) for name, v in sorted(concepts.items())]
        history.daily(w, "libros", books)
        history.daily(w, "asientos", lines)
    st["hoy"] = {}
    st["lineas"] = {k: v for k, v in st["lineas"].items() if k in now}


# ---- Lo que muestra la página ----

def report(w, book=None):
    if "libros" not in w:
        return dict(activo=False)
    st = w["libros"]
    today, now = st["hoy"], balances(w, st)
    if book:
        if book not in now:
            raise KeyError(book)
        name, who = owner(w, book)
        left, lines = now[book], []
        for day, minute, text, delta in reversed(st["lineas"].get(book, [])):
            lines.append(dict(day=day, minute=minute, concepto=text, monto=round(delta, 4), saldo=round(left, 2)))
            left -= delta
        return dict(activo=True, libro=book, nombre=name, responsable=who, saldo=round(now[book], 2), renglones=lines,
                    hoy=[dict(concepto=k, entra=round(v[0], 2), sale=round(v[1], 2))
                         for k, v in sorted(today.get(book, {}).items(), key=lambda x: -sum(x[1]))])
    rows = []
    for b, value in now.items():
        name, who = owner(w, b)
        inn, off = (sum(v[i] for v in today.get(b, {}).values()) for i in (0, 1))
        rows.append(dict(libro=b, tipo=b.partition(":")[0], nombre=name, responsable=who, saldo=round(value, 2),
                         entra=round(inn, 2), sale=round(off, 2)))
    return dict(activo=True, day=w["day"], minute=w["minute"], desde=st["desde"], libros=rows, cuadre=st["dias"][-14:])
