"""Mercado minorista. Cantidades en kg equivalentes y pagos en UM."""

from .incertidumbre import knob, intensity
from . import empresas, escala, externo, transporte
from .society import BASE, EPS, inventory, move, record

# Participación de la canasta y costo mayorista de los complementos.
EXTRAS = {"eggs": (0.04, 1.8), "milk": (0.05, 1.2), "oil": (0.01, 3.2)}
SHARE = sum(v[0] for v in EXTRAS.values())
DECAY = dict(
    corn=0.002,
    banana=0.04,
    beans=0.003,
    yam=0.008,
    rice=0.002,
    eggs=0.01,
    milk=0.08,
    oil=0.001,
)


def setup(w):
    if "shop" not in w:
        w["schema"] = 9
        w["shop"] = dict(
            cash=1200.0,
            reserve=2,
            markup=0.15,
            truck=100,
            day=0,
            stock=dict.fromkeys(DECAY, 0.0),
            prices={},
            summary={},
            flows={},
            recent=[],
        )
    for h in w["homes"]:
        h.setdefault("pantry", inventory())
        h.setdefault("receipt", None)


def configure(w, c):
    key, value = c.get("setting"), c.get("value")
    allowed = {
        "reserve": (0, 2, 7),
        "markup": (0, 0.15, 0.3),
        "truck": (0, 25, 100, 250),
    }
    if (
        not isinstance(key, str)
        or type(value) not in (int, float)
        or value not in allowed.get(key, ())
    ):
        raise ValueError("Política de mercado inválida")
    w["shop"][key] = value
    record(
        w,
        dict(
            reserve="Reserva familiar en días",
            markup="Margen de la plaza",
            truck="Carga diaria en kg",
        )[key]
        + f" · {value}",
    )


def harvest(w, z, kg):
    """Separar la parte privada antes de contabilizar la entrada cooperativa."""
    if not z["owner"]:
        return kg
    owner = next(a for a in w["farmers"] if a["id"] == (z.get("tenant") or z["owner"]))
    home = w["homes"][owner["home"] - 1]
    from . import circulacion
    if circulacion.enabled(w):
        return circulacion.harvest(w, z, kg, owner, home)
    home["pantry"][z["crop"]] += kg * 0.25
    return kg * 0.75


def own_food(w, h):
    """Descontar comida propia de la demanda comunitaria."""
    f = h["food"]
    stock = h["pantry"]
    loss = sum(stock[k] * DECAY[k] for k in stock)
    from .ferreteria import compost
    compost(w, h, loss)
    for k in stock:
        stock[k] *= 1 - DECAY[k]
    f["own"] = move(stock, max(0, f["need"] * (1 - SHARE) - f["garden"]))
    f["communalNeed"] = max(0, f["need"] * (1 - SHARE) - f["garden"] - f["own"])
    h["receipt"] = dict(
        day=w["day"],
        sold=0.0,
        earned=0.0,
        purchased=0.0,
        spent=0.0,
        loss=loss,
        unavailable=0.0,
        unaffordable=0.0,
        items={},
    )
    return f["communalNeed"]


def wallet(members):
    return sum(a["cash"] for a in members)


def pay(members, amount):
    """Pago en proporción al saldo individual, sin crédito implícito."""
    total = wallet(members)
    if total > 0:
        for a in members:
            a["cash"] = max(0.0, a["cash"] * (1 - amount / total))


class Exchange:
    def __init__(self, w):
        self.w = w
        self.s = w["shop"]
        self.stock = self.s["stock"]
        self.ledger = []
        self.flow = {}
        self.members = {h["id"]: [] for h in w["homes"]}
        for a in w["farmers"]:
            self.members[a["home"]].append(a)
        self.budget = self.s["cash"]
        self.left = transporte.capacity(w) * (
            0.4 if w.get("lab", {}).get("flags", {}).get("closure") else 1
        )
        from .territorio import service
        if w.get("lab",{}).get("flags",{}).get("infrastructure"):
            shifts = w.get("village",{}).get("shifts",{})
            road = min(service(w,"Vía norte"),service(w,"Vía sur"))
            self.left *= min(1,(road+10*(shifts.get("Transporte",0)>=60))/80)
            self.left *= min(1,service(w,"Mercado")/75)
        self.cost = {k: w["society"]["market"]["prices"][k] for k in BASE}
        self.left *= 1 - .8*intensity(w,"ambiental")
        factor = 1 + knob(w,"volatility")*intensity(w,"económico")
        self.cost.update({k: escala.price(w, k, c)*factor for k, (_, c) in EXTRAS.items()})
        self.s["prices"] = {
            k: round(p * (1 + self.s["markup"]), 4) for k, p in self.cost.items()
        }

    def cash(self):
        """Caja disponible para comprar mercancía (con sinMagia, por encima de la reserva)."""
        from .circulacion import spendable
        from .tendero import is_open
        if not is_open(self.w):
            return 0.0
        return spendable(self.w, self.s["cash"])

    def trade(self, kind, party, k, amount, price, incoming):
        if amount <= EPS:
            return 0.0
        value = amount * price
        self.stock[k] += amount if incoming else -amount
        self.s["cash"] += -value if incoming else value
        self.ledger.append((kind, party, k, amount, price, value))
        self.flow[k][kind] += amount
        if kind == "exports":
            externo.entrada(self.w, "venta de cosecha fuera", value)
        elif kind == "imports":
            externo.salida(self.w, "comida de fuera", value)
        return value

    def open(self):
        for k, qty in self.stock.items():
            self.flow[k] = dict(
                opening=qty,
                loss=0.0,
                family=0.0,
                village=0.0,
                imports=0.0,
                retail=0.0,
                exports=0.0,
            )
            shifts=self.w.get("village",{}).get("shifts",{})
            active=self.w.get("lab",{}).get("flags",{}).get("careers")
            handling=1-.1*sum(shifts.get(job,0)>=60 for job in ("Comercio","Tienda")) if active else 1
            self.trade("loss", 0, k, qty * DECAY[k]*handling, 0, False)

    def source(self, homes, needs):
        # Oferta familiar limitada por caja y espacio de acopio. Se rota el primer turno.
        for h in homes:
            family = self.members[h["id"]]
            if not family:
                continue
            stock = h["pantry"]
            floor = (
                h["reserveDays"]
                if self.w.get("lab", {}).get("flags", {}).get("commerce")
                else self.s["reserve"]
            ) * h["food"]["need"] * (1 - SHARE)
            from .aprendizaje import protect
            surplus=sum(stock.values())-protect(self.w,h,floor)
            for k in sorted(stock, key=stock.get, reverse=True):
                price = self.cost[k]
                qty = min(
                    surplus, stock[k], self.cash() / price, 200 - self.stock[k]
                )
                if qty <= EPS:
                    continue
                revenue = self.trade("family", h["id"], k, qty, price, True)
                surplus -= qty
                stock[k] -= qty
                for a in family:
                    a["cash"] += revenue / len(family)
                    a["earnings"] += revenue / len(family)
                h["receipt"]["sold"] += qty
                h["receipt"]["earned"] += revenue
        # Las veredas pueden cubrir la demanda remanente de otra vereda.
        for i, g in enumerate(self.w["society"]["groups"]):
            stock = g["stock"]
            extra = sum(stock.values()) - 7 * needs[i]
            for k in sorted(stock, key=stock.get, reverse=True):
                gap = self.gap - sum(self.stock[p] for p in BASE)
                price = self.cost[k]
                qty = min(extra, gap, stock[k], self.cash() / price)
                if qty <= EPS:
                    continue
                paid = self.trade("village", i, k, qty, price, True)
                stock[k] -= qty
                extra -= qty
                g["cash"] += paid
                g["sold"] += qty
                self.w["rural"]["channels"][i]["net"] += paid

    def ship(self, total):
        # El mayorista externo compra solamente lo que sobra después de reservar la demanda local.
        excess = sum(self.stock[k] for k in BASE) - self.gap
        for k in sorted(BASE, key=self.stock.get, reverse=True):
            qty = min(excess, self.stock[k], 40 * self.w["society"]["market"]["demand"])
            if qty > EPS:
                self.trade("exports", 0, k, qty, self.cost[k] * 1.05, False)
                excess -= qty
        # Camión externo. Un viaje diario, caro y con menos capacidad si llueve.
        wet = self.w["weather"]["rain"] > 10
        if wet:
            self.left *= 0.6
        self.stores=empresas.Shops(self.w,DECAY)
        cargo = {
            k: max(0, total * share - self.stock[k] - self.stores.stock(k)) for k, (share, _) in EXTRAS.items()
        }
        cargo["corn"] = max(0, self.gap - sum(self.stock[k] for k in BASE))
        freight = 1.2 if wet else 1.05
        cost = sum(q * escala.outside(self.w, k, self.cost[k]) * freight for k, q in cargo.items())
        ratio = min(
            1,
            self.left / max(EPS, sum(cargo.values())),
            1 if self.stores.all else self.cash() / max(EPS, cost),
        )
        for k, q in cargo.items():
            price = escala.outside(self.w, k, self.cost[k]) * freight
            qty = self.stores.supply(k,q*ratio,price)
            if self.stores.all:
                qty=min(qty,self.cash()/price)
            if qty <= EPS:
                continue
            self.trade("imports", 0, k, qty, price, True)
            self.s["prices"][k] = round(price * (1 + self.s["markup"]), 4)

        imported = sum(row[3] for row in self.ledger if row[0]=="imports")
        transporte.unload(self.w, imported + sum(f["bought"] for f in self.stores.all))

    def sell(self, h, staples, extras):
        f = h["food"]
        receipt = h["receipt"]
        family = self.members[h["id"]]

        def buy(k, target):
            price = self.s["prices"][k]
            qty = min(target, self.stock[k], wallet(family) / price)
            if qty <= EPS:
                return 0.0
            paid = self.trade("retail", h["id"], k, qty, price, False)
            pay(family, paid)
            receipt["items"][k] = receipt["items"].get(k,0)+qty
            receipt["spent"] += paid
            receipt["purchased"] += qty
            return qty

        # Repartir cupos de compra proporcionales cuando no hay mercancía suficiente.
        basic = f["missing"]
        available = basic * staples
        for k in sorted(BASE, key=self.s["prices"].get):
            available -= buy(k, available)
        receipt["unavailable"] = basic * (1 - staples)
        from .granja import own_extras
        for k, (share, _) in EXTRAS.items():
            target = f["need"] * share
            # Sin magia: primero los huevos, la leche o el aceite propios.
            mine = own_extras(self.w, h, k, target)
            f["own"] += mine
            target -= mine
            receipt["unavailable"] += target * (1 - extras[k])
            self.stores.retail(k,h,target*extras[k],self.s["prices"][k],buy,lambda amount:pay(family,amount),lambda:wallet(family))
        f["community"] = f["received"]
        f["received"] += f["own"] + receipt["purchased"]
        f["missing"] = max(0, f["need"] - f["garden"] - f["received"])
        receipt["unaffordable"] = max(0, f["missing"] - receipt["unavailable"])

    def close(self, needs):
        w, s = self.w, self.s
        if s["day"] >= w["day"]:
            return []
        self.open()
        offset = w["day"] % len(w["homes"])
        homes = w["homes"][offset:] + w["homes"][:offset]
        total = sum(h["food"]["need"] for h in homes)
        self.gap = sum(h["food"]["missing"] for h in homes)
        self.source(homes, needs)
        self.ship(total)
        staples = min(1, sum(self.stock[k] for k in BASE) / max(EPS, self.gap))
        extras = {
            k: min(1, (self.stock[k]+self.stores.stock(k)) / max(EPS, total * share))
            for k, (share, _) in EXTRAS.items()
        }
        for h in homes:
            self.sell(h, staples, extras)
        self.stores.close(self)
        for i, g in enumerate(w["society"]["groups"]):
            missing = sum(h["food"]["missing"] for h in homes if h["side"] == i)
            g["shortfall"] += missing - g["missing"]
            g["missing"] = missing
        summary = {
            kind: sum(row[5] for row in self.ledger if row[0] == kind)
            for kind in ("retail", "imports", "exports", "family", "village")
        }
        summary.update(
            opening=self.budget,
            closing=s["cash"],
            truck=s["truck"],
            markup=s["markup"],
            reserve=s["reserve"],
        )
        for k in self.flow:
            self.flow[k]["closing"] = self.stock[k]
            self.flow[k]["price"] = s["prices"][k]
        s.update(
            day=w["day"], flows=self.flow, summary=summary, recent=self.ledger[-6:]
        )
        record(
            w,
            f"Plaza · {summary['retail']:.1f} UM en ventas a familias · {summary['imports']:.1f} UM en compras externas",
        )
        return self.ledger
