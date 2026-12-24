"""Caja, ventas con depósito en garantía, crédito y arriendo. Unidades ficticias."""

from .evidence import profile, event, SERIES, month
from .trading import wallet, pay
from .society import BASE
from . import escala, externo


def setup(w):
    l = w["lab"]
    l.update(
        debts=[],
        pending=[],
        buyers=[
            dict(
                name="Intermediario",
                cash=450,
                rate=0.84,
                days=0,
                capacity=75,
                reputation=0.76,
                cargo=0,
            ),
            dict(
                name="Acopio",
                cash=600,
                rate=1.08,
                days=2,
                capacity=95,
                reputation=0.87,
                cargo=0,
            ),
        ],
        economics=dict(
            escrow=0, loans=0, repaid=0, rent=0, exports=0, shared=0, loss=0
        ),
        prices={},
    )
    for h in w["homes"]:
        h.update(channel="Plaza", debt=0, overdue=0, receivable=0, reserveDays=2)
    for z in w["plots"]:
        z.update(tenant=0, leaseEnd=0)


def lease(w, c):
    i = c.get("plot")
    tenant = c.get("value")
    people = {p["id"]: p for p in w["farmers"]}
    if (
        type(i) != int
        or not 0 <= i < len(w["plots"])
        or type(tenant) != int
        or tenant not in people
    ):
        raise ValueError("Parcela o arrendatario inválido")
    z = w["plots"][i]
    owner = z["owner"]
    buyer = people[tenant]
    if (
        not owner
        or owner == tenant
        or z["tenant"]
        or z["listed"]
        or c.get("owner") != owner
    ):
        raise ValueError("Elige una finca privada libre y otra persona")
    if buyer["cash"] < 6:
        raise ValueError("El arriendo requiere 6 UM")
    buyer["cash"] -= 6
    buyer["employer"] = 0
    people[owner]["cash"] += 6
    z.update(tenant=tenant, leaseEnd=w["tick"] + 7 * 1440)
    w["land"]["revision"] += 1
    w["lab"]["economics"]["rent"] += 6
    event(
        w,
        "arriendo",
        f"C{tenant} paga 6 UM a C{owner} por 7 días",
        tenant,
        buyer["home"],
        i,
        6,
    )


def deposit(w, h, people, value):
    if h["members"]:
        for i in h["members"]:
            people[i]["cash"] += value / len(h["members"])
    else:
        w["society"]["groups"][h["side"]]["cash"] += value


def day(w, people):
    l = w["lab"]
    day = w["day"]
    economy = l["economics"]
    for i, z in enumerate(w["plots"]):
        if z.get("tenant") and (
            z["leaseEnd"] <= w["tick"] or not z["owner"] or z["tenant"] not in people
        ):
            z.update(tenant=0, leaseEnd=0)
            event(w, "fin de arriendo", f"P{i + 1} vuelve a su titular", plot=i)
    if w["minute"] != 360:
        return
    for b in l["buyers"]:
        # El comprador revende la carga fuera del pueblo al día siguiente.
        value = b["cargo"] * (0.88 if l["flags"]["crisis"] else 1.06)
        b.update(cash=b["cash"] + value, cargo=0)
        economy["exports"] += value
        externo.entrada(w, "reventa de compradores", value)
    for x in l["pending"][:]:
        if x["due"] > day:
            continue
        b = l["buyers"][x["buyer"]]
        if l["flags"]["closure"] and not x.get("delayed"):
            b["reputation"] = max(0.2, b["reputation"] - 0.08)
            x["delayed"] = True
            x["due"] += 1
            event(w, "demora", "Acopio aplaza un día por el cierre", home=x["home"])
            continue
        h = w["homes"][x["home"] - 1]
        deposit(w, h, people, x["amount"])
        h["receivable"] = max(0, h["receivable"] - x["amount"])
        economy["escrow"] = max(0, economy["escrow"] - x["amount"])
        b["reputation"] = min(1, b["reputation"] + 0.01)
        l["pending"].remove(x)
        event(
            w,
            "cobro",
            "Liberación de garantía de acopio",
            home=h["id"],
            amount=x["amount"],
        )
    for debt in l["debts"][:]:
        if debt["due"] > day:
            continue
        h = w["homes"][debt["home"] - 1]
        members = [people[i] for i in h["members"]]
        amount = min(debt["amount"], max(0, wallet(members) - escala.food(w, 4)))
        pay(members, amount)
        if debt["source"]:
            deposit(w, w["homes"][debt["source"] - 1], people, amount)
        else:
            w["shop"]["cash"] += amount
        debt["amount"] -= amount
        h["debt"] = max(0, h["debt"] - amount)
        economy["repaid"] += amount
        if amount:
            event(
                w,
                "abono",
                f"Pago a H{debt['source']}" if debt["source"] else "Pago a la tienda",
                home=h["id"],
                amount=amount,
            )
        h["overdue"] = debt["amount"]
        if debt["amount"] < 1e-7:
            l["debts"].remove(debt)
            h.update(debt=0, overdue=0)


INFORMAL_WEEK = 0.025  # interés semanal de un préstamo entre vecinos (D); la tienda fía sin interés

def credit(w, h, people):
    members = [people[i] for i in h["members"]]
    if h["debt"] or not members or wallet(members) >= escala.food(w, 3):
        return
    f = escala.factor(w)
    need = min(6 * f, max(0, h["food"]["missing"] * 2 * f - wallet(members)))
    if need < 0.1 * f:
        return
    src = 0
    for i in profile(w, members[0])["contacts"]:
        if i not in people:
            continue
        b = people[i]
        if (
            b["home"] != h["id"]
            and profile(w, b)["solidarity"] > 0.62
            and b["cash"] >= need + 20 * f
        ):
            src = b["home"]
            b["cash"] -= need
            break
    if not src:
        if w["shop"]["cash"] < need + 20 * f:
            return
        w["shop"]["cash"] -= need
    deposit(w, h, people, need)
    l = w["lab"]
    # Con `interesInformal`, quien presta cobra "al diez" mensual (D): 2,5 % por la semana.
    owed = need * (1 + (INFORMAL_WEEK if l["flags"].get("interesInformal") and src else 0))
    h["debt"] = owed
    l["economics"]["loans"] += need
    l["debts"].append(dict(home=h["id"], source=src, amount=owed, due=w["day"] + 7))
    event(
        w,
        "préstamo" if src else "fiado",
        f"H{src} presta a H{h['id']}" if src else "Anticipo de tienda",
        home=h["id"],
        amount=need,
    )


def prepare_market(w):
    l = w["lab"]
    flags = l["flags"]
    l["prices"] = (
        {
            k: v[month(w["day"])] * (0.65 if flags["crisis"] else 1)
            for k, v in SERIES["index"].items()
        }
        if flags["commerce"]
        else {}
    )


def exchange(w):
    l = w["lab"]
    flags = l["flags"]
    if not flags["commerce"] and not flags["credit"]:
        return
    people = {a["id"]: a for a in w["farmers"]}
    buyers = l["buyers"]
    left = [b["capacity"] * (0.55 if flags["closure"] else 1) for b in buyers]
    homes = w["homes"]
    offset = w["day"] % len(homes)
    for h in homes[offset:] + homes[:offset]:
        if not h["members"]:
            continue
        members = [people[i] for i in h["members"]]
        if flags["credit"]:
            credit(w, h, people)
        if not flags["commerce"]:
            continue
        l["economics"]["loss"] += h["receipt"]["loss"]
        p = profile(w, members[0])
        cash = wallet(members)
        h["reserveDays"] = max(
            0,
            w["shop"]["reserve"]
            + int(p["risk"] > 0.6)
            + h["level"]
            - 1
            - int(cash < 5),
        )
        # Selección por valor neto, plazo, distancia y experiencia de cobro.
        distance = (abs(h["x"]) + abs(h["y"])) / 100
        transport = distance * (0.65 if flags["closure"] else 0.25)
        scores = [
            b["rate"]
            - 0.14 * (1 - b["reputation"])
            - b["days"] * (0.12 if cash < 7 else 0.025)
            - (0.04 if j else 0)
            - (0.12 if j and flags["closure"] else 0)
            if left[j] > 0.01 and b["cash"] > 1
            else -1
            for j, b in enumerate(buyers)
        ]
        j = max(range(len(scores)), key=scores.__getitem__)
        h["channel"] = "Plaza"
        from .aprendizaje import protect
        surplus = sum(h["pantry"].values()) - protect(w,h,h["reserveDays"] * h["food"]["need"])
        if surplus <= 0 or max(scores) < 1 - transport:
            continue
        b = buyers[j]
        h["channel"] = b["name"]
        for crop in sorted(BASE, key=lambda k: h["pantry"].get(k, 0.0), reverse=True):
            price = w["society"]["market"]["prices"][crop] * b["rate"]
            qty = min(surplus, h["pantry"].get(crop, 0.0), left[j], b["cash"] / price)
            if qty < 0.001:
                continue
            amount = qty * price
            b["cash"] = max(0, b["cash"] - amount)
            b["cargo"] += amount
            left[j] -= qty
            h["pantry"][crop] -= qty
            surplus -= qty
            h["receipt"]["sold"] += qty
            if b["days"]:
                h["receivable"] += amount
                l["economics"]["escrow"] += amount
                l["pending"].append(
                    dict(home=h["id"], buyer=j, amount=amount, due=w["day"] + b["days"])
                )
            else:
                deposit(w, h, people, amount)
                h["receipt"]["earned"] += amount
            event(
                w,
                "venta",
                f"{b['name']} · {qty:.2f} kg de {crop} · plazo {b['days']} días",
                home=h["id"],
                amount=amount,
            )


ASK_DAYS = 3  # días que dura un pedido de ayuda (D)
ASKED_SOLIDARITY = 0.4  # solidaridad mínima ante un pedido directo (D)


def share(w):
    """Transferencia en especie antes del autoconsumo y las ventas."""
    l = w["lab"]
    if not l["flags"]["commerce"]:
        return
    people = {a["id"]: a for a in w["farmers"]}
    for h in w["homes"]:
        if not h["members"] or not h["food"]:
            continue
        p = profile(w, people[h["members"][0]])
        # Tesis (SearchForHelpAndNecessityGoal): quien pidió ayuda en los últimos días se atiende
        # primero, y un pedido directo basta con menos solidaridad (D).
        asked = [int(k) for k, day in h.get("asked", {}).items() if day >= w["day"] - ASK_DAYS]
        if p["solidarity"] < (ASKED_SOLIDARITY if asked else 0.55):
            continue
        excess = sum(h["pantry"].values()) - h["reserveDays"] * h["food"]["need"]
        if excess <= 0:
            continue
        homes = asked + [people[i]["home"] for i in p["contacts"] if i in people]
        for home in homes:
            other = w["homes"][home - 1]
            if h is other or not other["food"]:
                continue
            crop = max(h["pantry"], key=h["pantry"].get)
            qty = min(
                1,
                excess,
                h["pantry"][crop],
                other["food"]["missing"] - sum(other["pantry"].values()),
            )
            if qty < 0.01:
                continue
            other["pantry"][crop] = other["pantry"].get(crop, 0) + qty
            h["pantry"][crop] -= qty
            l["economics"]["shared"] += qty
            from .emociones import helped
            helped(w, other["id"])
            event(
                w,
                "alimentos",
                f"H{h['id']} comparte {crop} con H{other['id']}",
                home=h["id"],
                amount=qty,
            )
            break
