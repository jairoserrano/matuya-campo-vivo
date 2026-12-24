"""Precios reales de la comida, en los mismos pesos que el jornal (opción `escalaReal`).

El jornal, los materiales, la luz, las motos, las casas y el crédito están a 12.500 pesos por UM
(credito.COP). La comida no: el arroz vale 2,5 UM, que serían 31.250 pesos el kilo. Con las dos escalas
mezcladas, un kilo de ñame costaba casi un día de trabajo y quien vendía una cosecha guardaba la plata de
años de jornales.

La UM sigue valiendo 12.500 pesos y el jornal sigue en 4 UM. Cambia la comida:

1. **Precio en finca por cultivo**: lo que recibe quien cultiva. Sale de fichas que traen el precio y el
   jornal del mismo año: se conserva cuántos kilos paga un jornal y se pasa al jornal de aquí (50.000).
   Donde no hay ficha se parte del precio mayorista y se descuenta la intermediación (MARGEN).
2. **Lo que llega de fuera** cuesta el precio mayorista, no el de finca, más el flete de siempre.
3. **Comida servida**: un pan o un plato valen sobre todo el trabajo de quien los hace. Tienen un precio
   propio y no solo el del ingrediente.
4. **Canje**: una sola vez, al encender, la plata que creció vendiendo comida y lo que ya se debía se
   cambian a una misma tasa: lo que valen a precios reales las cosechas que el pueblo anotó, entre lo que
   valían antes. Quien tiene plata compra ese mismo mercado que ayer.
5. **No se canjea** lo que entró en cantidades fijas de pesos: alcaldía, empresa de energía, fondo común,
   colectas para obras, ahorro para la casa, caja de las empresas pequeñas y capital del banco. Los
   préstamos y contratos nuevos tampoco cambian: ya están en pesos de verdad.

Al apagar la opción se deshace el canje. Nada se compensa: si un cultivo no paga sus jornales, se ve.
El arroz se cosecha y se come en el modelo sin pasar por un molino: lleva el precio del arroz en cáscara.
Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

from .evidence import event

FOOD_COP = 440.0  # pesos por UM de comida si aún no hay cosechas anotadas: arroz 1.100 COP/kg entre 2,5 UM (tesis, market.rice.price)
NAME = 1123.0  # COP/kg en finca: 1.011 con jornal de 45.000 (Finagro, El Carmen de Bolívar); 900 en el Caribe (Martínez Reina y otros, 2021)
PLATANO = 1125.0  # COP/kg en finca: 900 con jornal de 40.000 (Finagro, plátano, Antioquia, 2018); falta ficha del Caribe
MAIZ = 1786.0  # COP/kg en finca: 1.250 con jornal de 35.000 (Finagro, maíz tradicional, Santander, 2018); falta ficha del Caribe
ARROZ = 1513.0  # COP/kg en cáscara: precio mínimo de la Costa Norte (Resolución 241 de 2025, MinAgricultura)
FRIJOL = 3797.0  # COP/kg en finca: mayorista del Caribe 6.329 menos MARGEN; el estudio de caupí pagaba unos 2.030 en 2018
YUCA = 1384.0  # COP/kg en finca: mayorista del Caribe 2.307 menos MARGEN
AHUYAMA = 1136.0  # COP/kg en finca: mayorista del Caribe 1.894 menos MARGEN
HUEVO = 9556.0  # COP/kg mayorista: 525,6 por huevo rojo A en el Caribe, a 55 g (granja.py)
QUESO = 23230.0  # COP/kg mayorista de queso costeño en el Caribe
LECHE = 1645.0  # COP por litro sin bonificación: promedio de Sucre 1.525 y Córdoba 1.765, febrero de 2026 (Universidad de Córdoba)
ACEITE = 6238.0  # COP/kg mayorista de aceite de palma en el Caribe
SERVIDO = 2000.0  # COP por una porción servida: un pan, o algo de comer con café (D)
MARGEN = 0.40  # parte del precio mayorista que se queda en la intermediación: 0,30 de 0,75 en caupí del Caribe (Martínez Reina y otros, 2020)

GOODS = ("yam", "banana", "corn", "rice", "beans", "cassava", "ahuyama", "eggs", "milk", "oil")


def reference(good):
    """COP por kg y UM por kg que usaba el modelo. Se lee en cada llamada: el panel puede cambiar los valores."""
    from .society import BASE
    from . import fabricas, trading
    return dict(
        yam=(NAME, BASE["yam"]), banana=(PLATANO, BASE["banana"]), corn=(MAIZ, BASE["corn"]),
        rice=(ARROZ, BASE["rice"]), beans=(FRIJOL, BASE["beans"]), cassava=(YUCA, BASE.get("cassava")),
        ahuyama=(AHUYAMA, BASE.get("ahuyama")), eggs=(HUEVO, trading.EXTRAS["eggs"][1]),
        milk=(LECHE / (1 - MARGEN), trading.EXTRAS["milk"][1]), oil=(ACEITE, trading.EXTRAS["oil"][1]),
        rawMilk=(LECHE, fabricas.MILK_PRICE), cheese=(QUESO, fabricas.CHEESE_PRICE),
    ).get(good, (None, None))


def true(good, default):
    """Por cuánto se multiplica el precio de un producto para quedar en pesos de verdad."""
    from .credito import COP
    pesos, old = reference(good)
    return pesos / COP / old if old else default


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("escalaReal", False)


def factor(w):
    """Por cuánto se multiplica un valor de comida. Cambia solo cuando ya se hizo el canje."""
    return w.get("escala", 1.0)


def ratio(w, good):
    """Como `factor`, pero para el precio de un producto."""
    return true(good, w["escala"]) if "escala" in w else 1.0


def food(w, value):
    """Una cantidad de plata que nació de la comida: ahorros, cupos, capital de la tienda."""
    return value * factor(w)


def price(w, good, value):
    return value * ratio(w, good)


def outside(w, good, value):
    """Lo que cuesta traer de fuera un cultivo: allá se paga el precio mayorista, no el de finca."""
    from .society import BASE
    return value / (1 - MARGEN) if "escala" in w and good in BASE else value


def served(w, amount):
    """Una porción servida cobra también el trabajo de quien la prepara y la atiende."""
    from .credito import COP
    return max(amount, SERVIDO / COP) if "escala" in w else amount


def rate(w):
    """La tasa del canje: valor real de las cosechas anotadas entre lo que valían (opción cuentasFinca)."""
    from .credito import COP
    from .society import BASE
    old = new = 0.0
    for crop, rows in w.get("finca", {}).items():
        kg = sum(r.get("kg", 0.0) for r in rows) if isinstance(rows, list) else 0.0
        if crop in BASE and kg > 0:
            old += kg * BASE[crop]
            new += kg * BASE[crop] * true(crop, FOOD_COP / COP)
    return new / old if old else FOOD_COP / COP


def money(w, value, digits=1):
    """Un valor de comida para leer. En UM quedaría en 0,1: se escribe en pesos."""
    if "escala" not in w:
        return f"{value:.{digits}f} UM"
    from .credito import COP
    return f"{round(value * COP, -1 if value * COP < 1000 else -2):,.0f} pesos".replace(",", ".")


def ready(w):
    """Lo llama lab.before. Precios y plata guardada cambian en el mismo minuto."""
    if enabled(w) == ("escala" in w):
        return
    if enabled(w):
        r = rate(w)
        goods = {k: true(k, r) for k in GOODS}
        row = exchange(w, r, goods)
        w["escala"] = r
    else:
        r = 1 / w.pop("escala")
        goods = {k: 1 / v for k, v in w.get("canje", {}).get("productos", {}).items()}
        row = exchange(w, r, goods)
    w["canje"] = dict(day=w["day"], minute=w["minute"], tasa=r, productos=goods, **row)
    event(w, "escala", f"Canje de moneda · un hogar pasa en promedio de {row['antes']:.0f} a {row['despues']:.0f} UM "
          "y compra el mismo mercado")


def scale(o, rate, *keys):
    for k in keys:
        if type(o.get(k)) in (int, float):
            o[k] *= rate


def table(prices, rate, goods):
    """Precios guardados por producto: cada uno con su propia razón."""
    for k, v in (prices or {}).items():
        if type(v) in (int, float):
            prices[k] = v * goods.get(k, rate)


def exchange(w, rate, goods):
    """Cambia los saldos, las deudas y los precios guardados que nacieron de la comida."""
    homes = max(1, sum(bool(h.get("members")) for h in w["homes"]))
    before = sum(a["cash"] for a in w["farmers"])
    for a in w["farmers"]:
        scale(a, rate, "cash", "earnings")
    for h in w["homes"]:
        scale(h, rate, "debt", "overdue", "receivable")
    market(w, rate, goods)
    shop(w, rate, goods)
    debts(w, rate)
    memories(w, rate, goods)
    after = sum(a["cash"] for a in w["farmers"])
    return dict(antes=round(before / homes, 2), despues=round(after / homes, 2))


def market(w, rate, goods):
    s = w.get("society") or {}
    table(s.get("market", {}).get("prices"), rate, goods)
    for g in s.get("groups", ()):
        scale(g, rate, "cash", "privateNet")
    for b in w["lab"].get("buyers", ()):
        scale(b, rate, "cash", "cargo")
    # Las cosechas ya contadas se comparan con las nuevas: su valor es kilos por precio.
    for crop, rows in w.get("finca", {}).items():
        for r in rows if isinstance(rows, list) else ():
            scale(r, goods.get(crop, rate), "valor", "semilla")


def shop(w, rate, goods):
    s = w.get("shop")
    if s:
        # La tienda también vende materiales y abono, que ya están en pesos de verdad: la parte de la caja
        # que hace falta para surtirlos no se toca.
        from . import ferreteria
        keep = min(max(0.0, s["cash"]), ferreteria.capital(w)) if ferreteria.enabled(w) else 0.0
        s["cash"] = keep + (s["cash"] - keep) * rate
        table(s.get("prices"), rate, goods)
        for k, f in s.get("flows", {}).items():
            scale(f, goods.get(k, rate), "price")
        for queue in ("flour", "tray", "bread"):
            for piece in s.get("bakery", {}).get(queue, ()):
                scale(piece or {}, goods.get("corn", rate), "cost")
    t = w.get("tendero")
    if t:
        t["cash"] = s["cash"] if s else 0.0  # la última caja que miró quien atiende
        table(t.get("partners"), rate, {})
        for store in t.get("stores", ()):
            scale(store, rate, "cash", "sales")
    # Las empresas pequeñas ponen un capital fijo en pesos; solo su mercancía es comida.
    for f in w["lab"].get("socialBook", {}).get("enterprise", {}).get("firms", {}).values():
        scale(f, goods.get(f.get("good"), rate), "basis", "price")
    # Industria y comercio: las ventas de esas tiendas (E) son comida; las de reparaciones (S) no.
    gross = w.get("gobierno", {}).get("gross", {})
    scale(gross, rate, *(k for k in gross if k.startswith("E")))


def debts(w, rate):
    """Lo que ya se debía se cambia igual que la plata con que se recibió."""
    lab = w["lab"]
    rows = [*lab.get("debts", ()), *lab.get("pending", ()), *w.get("plaza", {}).get("debts", ()),
            *w.get("credito", {}).get("loans", {}).values(),
            *lab.get("socialBook", {}).get("pueblo", {}).get("creditCircle", {}).get("loans", ())]
    if (w.get("tendero") or {}).get("loan"):
        rows.append(w["tendero"]["loan"])
    for r in rows:
        scale(r, rate, "amount")
    scale(lab.get("economics", {}), rate, "escrow")


def memories(w, rate, goods):
    """Precios que cada persona recuerda y lo que esperaba ganar con su siembra."""
    for z in w["plots"]:
        table((z.get("why") or {}).get("values"), rate, goods)
    for p in w["lab"].get("people", {}).values():
        table(p.get("siembra", {}).get("price"), rate, goods)
    for p in w["lab"].get("socialBook", {}).get("people", {}).values():
        table(p.get("quote"), rate, goods)
