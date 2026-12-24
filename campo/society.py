"""Economía experimental en kg y unidades monetarias ficticias (UM)."""

from . import choques
from itertools import combinations
from .agro import PROFILES
from . import gobierno, externo, escala

BASE = dict(corn=2, banana=1, beans=4, yam=3, rice=2.5)
RATION = 3
EPS = 1e-8


def inventory(corn=0):
    return {k: float(corn if k == "corn" else 0) for k in PROFILES}


def group(name, corn):
    return dict(
        name=name,
        stock=inventory(corn),
        cash=0.0,
        sold=0.0,
        harvested=0.0,
        eaten=0.0,
        received=0.0,
        given=0.0,
        aid=0.0,
        missing=0.0,
        shortfall=0.0,
        members=[],
    )


def move(stock, amount, target=None):
    """Extrae primero el producto de mayor existencia."""
    total = 0.0
    for crop in sorted(stock, key=stock.get, reverse=True):
        qty = min(stock[crop], max(0.0, amount - total))
        stock[crop] -= qty
        if target is not None:
            target[crop] += qty
        total += qty
    return total


def record(w, text):
    s = w["society"]
    s["events"] = [dict(day=w["day"], text=text), *s["events"][:15]]


class Society:
    def setup(self, w):
        if "society" not in w:
            w["schema"] = 3
            w["society"] = dict(
                groups=[group("La Loma", 55), group("La Vega", 6)],
                market=dict(demand=1, prices=BASE.copy(), sold=0.0, paid=0.0),
                state=dict(
                    enabled=True,
                    tax=0.0,
                    budget=600.0,
                    spent=0.0,
                    stock=inventory(),
                    aid=0.0,
                    bought=0.0,
                ),
                mutual=True,
                links=[],
                events=[],
                closed=0,
                shared=0.0,
                jobs=0,
            )
            # La posición actual puede corresponder a una visita fuera del hogar.
            for i, farmer in enumerate(w["farmers"]):
                farmer["community"] = i % 2
            for z in w["plots"]:
                z["community"] = int(z["x"] >= 0)
        self.members(w)

    def members(self, w):
        s = w["society"]
        for g in s["groups"]:
            g["members"] = []
        for a in w["farmers"]:
            c = a.setdefault("community", int(a["x"] >= 0))
            s["groups"][c]["members"].append(a["id"])
        ids = sorted(a["id"] for a in w["farmers"])
        district = {a["id"]: a.get("district", 0) for a in w["farmers"]}
        existing = {(e["a"], e["b"]): e for e in s["links"]}
        s["links"] = [
            existing.get((i, j), dict(a=i, b=j, ab=0, ba=0, trust=0.5, last=0))
            for i, j in combinations(ids, 2)
            if district[i] == district[j] or (i, j) in existing or (j - i) % 49 == 0
        ]

    def configure(self, w, c):
        s = w["society"]
        value = c.get("value")
        op = c["op"]
        if op == "demand" and type(value) in (float, int) and value in (0.5, 1, 2):
            s["market"]["demand"] = value
            text = f"Demanda ×{value}"
        elif op in ("public", "mutual") and type(value) is bool:
            if op == "public":
                s["state"]["enabled"] = value
            else:
                s["mutual"] = value
            text = ("Compras públicas" if op == "public" else "Ayuda mutua") + (
                " activadas" if value else " desactivadas"
            )
        elif op == "join" and type(value) is int and value in (0, 1):
            a = next((a for a in w["farmers"] if a["id"] == c.get("id")), None)
            if not a:
                raise ValueError("Campesino ausente")
            a["community"] = value
            self.members(w)
            text = f"C{a['id']} pertenece a " + s["groups"][value]["name"]
        else:
            raise ValueError("Configuración social inválida")
        record(w, text)

    def prepare(self, w):
        s = w["society"]
        # El agente percibe su comunidad y la confianza en sus vecinos.
        for z in w["plots"]:
            z["priceIndex"] = s["market"]["prices"].get(z["crop"], 1) / escala.price(
                w, z["crop"], BASE.get(z["crop"], 1)
            )
        people = {a["id"]: a["community"] for a in w["farmers"]}
        trust = dict.fromkeys(people, 0.0)
        neighbors = dict.fromkeys(people, 0)
        if s["mutual"]:
            for e in s["links"]:
                if people[e["a"]] != people[e["b"]]:
                    neighbors[e["a"]] += 1
                    neighbors[e["b"]] += 1
                    trust[e["a"]] += e["trust"]
                    trust[e["b"]] += e["trust"]
        for a in w["farmers"]:
            g = s["groups"][a["community"]]
            a["solidarity"] = trust[a["id"]] / max(1, neighbors[a["id"]])
            a["need"] = sum(g["stock"].values()) < RATION * len(g["members"]) * 3

    def support(self, w, donors, recipients):
        s = w["society"]
        options = [
            e
            for e in s["links"]
            if (e["a"] in donors and e["b"] in recipients)
            or (e["b"] in donors and e["a"] in recipients)
        ]
        if not options:
            return
        e = min(options, key=lambda e: (e["last"], e["ab"] + e["ba"]))
        direction = "ab" if e["a"] in donors else "ba"
        e[direction] += 1
        e["last"] = w["day"]
        e["trust"] = min(1.0, e["trust"] + (0.06 if min(e["ab"], e["ba"]) else 0.03))

    def work(self, w, a, z, kg):
        s = w["society"]
        g = s["groups"][z["community"]]
        if kg:
            g["stock"][z["crop"]] += kg
            g["harvested"] += kg
        if (
            s["mutual"]
            and g["members"]
            and a["community"] != z["community"]
            and a["effect"] in ("inspect", "water", "harvest")
        ):
            self.support(w, [a["id"]], g["members"])
            s["jobs"] += 1
            record(w, f"C{a['id']} colaboró con {g['name']}")

    def close_market(self, w, needs=None):
        s = w["society"]
        if s["closed"] >= w["day"]:
            return
        s["closed"] = w["day"]
        groups = s["groups"]
        market, gov = s["market"], s["state"]
        if needs is None:
            needs = [RATION * len(g["members"]) for g in groups]
        for link in s["links"]:
            if link["last"] < w["day"]:
                link["trust"] = max(0.2, link["trust"] - 0.01)
        for i, g in enumerate(groups):
            other = groups[1 - i]
            links = [
                e
                for e in s["links"]
                if (e["a"] in g["members"]) != (e["b"] in g["members"])
            ]
            if not s["mutual"] or not links:
                continue
            trust = sum(e["trust"] for e in links) / len(links)
            spare = sum(g["stock"].values()) - 7 * needs[i]
            gap = 3 * needs[1 - i] - sum(other["stock"].values())
            kg = move(g["stock"], min(spare, gap, trust * 6), other["stock"])
            if kg > EPS:
                self.support(w, g["members"], other["members"])
                g["given"] += kg
                other["received"] += kg
                s["shared"] += kg
                record(w, f"{g['name']} compartió {kg:.1f} kg con {other['name']}")
        # Oferta conjunta. Cada grupo retiene siete días de consumo.
        offers = []
        for g, n in zip(groups, needs):
            stock = sum(g["stock"].values())
            fraction = max(0.0, 1 - 7 * n / stock) if stock else 0.0
            offers.append({k: v * fraction for k, v in g["stock"].items()})
        old_private, old_public = market["sold"], gov["bought"]
        for crop, base in BASE.items():
            supply = sum(o[crop] for o in offers)
            demand = 80 * market["demand"]
            base *= w.get("lab", {}).get("prices", {}).get(crop, 1)
            base *= choques.factor(w, "crop", crop) * escala.ratio(w, crop)
            price = round(base * max(0.5, min(1.8, 2 * demand / (demand + supply))), 5 if "escala" in w else 2)
            market["prices"][crop] = price
            if supply < EPS:
                continue
            public = (
                min(
                    supply * 0.3,
                    gobierno.available(w, "alimentación", gov["budget"]) / price,
                    max(0.0, 60 - sum(gov["stock"].values())),
                )
                if gov["enabled"]
                else 0.0
            )
            private = min(demand, supply - public)
            cost = price * public
            gov["budget"] = max(0.0, gov["budget"] - cost)
            gobierno.charge(w, "alimentación", cost)
            gov["spent"] += cost
            gov["stock"][crop] += public
            gov["bought"] += public
            market["sold"] += private
            market["paid"] += price * private
            externo.entrada(w, "venta de cosecha fuera", price * private)
            # Con gobierno elegido, las entidades pagan industria y comercio cada 28 días.
            tax = 0.05 * price * private if gov["enabled"] and not gobierno.enabled(w) else 0.0
            gov["tax"] += tax
            gov["budget"] += tax
            for g, o in zip(groups, offers):
                kg = (public + private) * o[crop] / supply
                g["stock"][crop] = max(0.0, g["stock"][crop] - kg)
                g["cash"] += price * kg - tax * o[crop] / supply
                g["sold"] += kg
                if "rural" in w:
                    g["privateNet"] = (
                        g.get("privateNet", 0)
                        + (price * private - tax) * o[crop] / supply
                    )
        for g, n in zip(groups, needs):
            if gov["enabled"]:
                kg = move(gov["stock"], n - sum(g["stock"].values()), g["stock"])
                g["aid"] += kg
                gov["aid"] += kg
                if kg > EPS:
                    record(w, f"Apoyo público a {g['name']} · {kg:.1f} kg")
            consumed = move(g["stock"], n)
            g["eaten"] += consumed
            g["missing"] = max(0.0, n - consumed)
            g["shortfall"] += g["missing"]
        record(
            w,
            f"Cierre · mercado {market['sold'] - old_private:.1f} kg · gobierno {gov['bought'] - old_public:.1f} kg",
        )

    def report(self, w):
        s = w["society"]
        return dict(
            privateKg=s["market"]["sold"],
            publicKg=s["state"]["bought"],
            budget=s["state"]["budget"],
            aidKg=s["state"]["aid"],
            sharedKg=s["shared"],
            deficitKg=sum(g["shortfall"] for g in s["groups"]),
            jobs=s["jobs"],
            trust=[e["trust"] for e in s["links"]],
        )
