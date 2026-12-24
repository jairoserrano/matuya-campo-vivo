"""Escenario exploratorio de María la Baja. Parámetros hipotéticos, no censales."""

from . import recursos
from .society import RATION, record
from . import externo

DECAY = dict(banana=0.04, yam=0.008, rice=0.002, corn=0.002, beans=0.003)  # daño diario de lo guardado

ROUTES = ("assembly", "farm", "fair", "association")
CHANNELS = {
    "farm": "venta en finca",
    "fair": "mercado campesino",
    "association": "acopio asociativo",
}


def setup(w):
    if "rural" not in w:
        w["schema"] = 7
        w["rural"] = dict(
            capacity=40,
            stored=28,
            limit=12,
            used=0,
            total=0,
            channels=[
                dict(
                    policy="assembly",
                    route="farm",
                    votes={},
                    fees=0,
                    loss=0,
                    householdKg=0,
                    net=0,
                    assembly=0,
                )
                for _ in range(2)
            ],
            domestic=0,
            garden=0,
            familyTasks=0,
        )
    for h in w["homes"]:
        h.setdefault("kitchen", 0)
        h.setdefault("garden", 0)
        h.setdefault("food", None)
    for a in w["farmers"]:
        a.setdefault("domestic", 0)
        a.setdefault("domesticToday", 0)
        a.setdefault("familyTasks", 0)


def configure(w, c):
    district = w["rural"]
    value = c.get("value")
    if c["op"] == "canal" and type(value) == int and value in (0, 6, 12, 24):
        district["limit"] = value
        record(w, f"Junta de riego · máximo de {value} turnos diarios")
    elif (
        c["op"] == "channel"
        and type(c.get("group")) == int
        and c["group"] in (0, 1)
        and value in ROUTES
    ):
        group = c["group"]
        channel = district["channels"][group]
        channel["policy"] = value
        if value == "assembly":
            vote(w, group)
        else:
            channel["route"] = value
            record(w, w["society"]["groups"][group]["name"] + " · " + CHANNELS[value])
    else:
        raise ValueError("Política rural inválida")


def vote(w, side):
    """Un hogar, un voto. La preferencia depende de caja, transporte y vínculos."""
    channel = w["rural"]["channels"][side]
    votes = dict.fromkeys(CHANNELS, 0)
    people = {a["id"]: a for a in w["farmers"]}
    for h in w["homes"]:
        if h["side"] != side or not h["members"]:
            continue
        members = [people[i] for i in h["members"]]
        reserve = sum(a["cash"] for a in members) / len(members)
        links = sum(a.get("solidarity", 0) for a in members) / len(members)
        if reserve < 6 or (h["food"] and h["food"]["missing"] > 0):
            pick = "farm"
        elif links >= 0.3 and (abs(h["x"]) > 22 or w["weather"]["rain"] > 10):
            pick = "association"
        else:
            pick = "fair"
        votes[pick] += 1
    channel.update(assembly=w["day"], votes=votes, route=max(votes, key=votes.get))
    record(
        w,
        w["society"]["groups"][side]["name"] + " eligió " + CHANNELS[channel["route"]],
    )


def prepare(w):
    r = w["rural"]
    t = w["minute"]
    if t == 0:
        r["used"] = 0
        for h in w["homes"]:
            h.update(kitchen=0, garden=0)
        for a in w["farmers"]:
            a["domesticToday"] = 0
    if t == 360:
        for i, ch in enumerate(r["channels"]):
            if ch["policy"] == "assembly" and (
                not ch["assembly"] or w["day"] - ch["assembly"] >= 7
            ):
                vote(w, i)
    # La primera vereda en recibir el turno cambia cada día.
    people = {a["id"]: a for a in w["farmers"]}
    available = min(r["stored"], max(0, r["limit"] - r["used"]))
    queues = [[], []]
    for i, z in enumerate(w["plots"]):
        z["ownerHome"] = people[z["owner"]]["home"] if z["owner"] else 0
        z["blocked"] = bool(z["dry"] and z["crop"] != "empty")
        # Tesis (recursos): el turno solo sirve si el hogar compró el agua para regar.
        if z["blocked"] and recursos.can_irrigate(w, z):
            queues[z["community"]].append((z["water"], i))
    for q in queues:
        q.sort(reverse=True)
    for n in range(available):
        side = (w["day"] + r["used"] + n) % 2
        q = queues[side] or queues[1 - side]
        if not q:
            break
        w["plots"][q.pop()[1]]["blocked"] = False
    for a in people.values():
        a["houseTask"] = 0
        home = w["homes"][a["home"] - 1]
        food = home["food"]
        coverage = 1 - food["missing"] / max(1, food["need"]) if food else 1
        a["meal"] = (
            coverage * (0.5 + 0.5 * home["kitchen"] / 45) if t >= 720 else coverage
        )
    if 360 <= t < 720 or 840 <= t < 1020:
        for h in w["homes"]:
            task = 1 if h["kitchen"] < 45 else 2 if h["garden"] < 30 else 0
            if not task:
                continue
            candidates = [
                people[i]
                for i in h["members"]
                if not people[i].get("absent")
                and w.get("lab", {}).get("people", {}).get(str(i), {}).get("ill", 0)
                <= w["day"]
                and not people[i].get("careDuty", False)
                and people[i].get("energy", 90) >= 20
            ]
            if candidates:
                # Continuidad durante una tarea. Alternar al terminar.
                a = min(
                    candidates,
                    key=lambda f: (
                        f.get("action")
                        != ("Cocinando" if task == 1 else "En la huerta"),
                        f.get("reason") != "Labor doméstica",
                        f["domestic"],
                        f["id"],
                    ),
                )
                a["houseTask"] = task


def account(w):
    r = w["rural"]
    for a in w["farmers"]:
        h = w["homes"][a["home"] - 1]
        if a["action"] in ("Cocinando", "En la huerta"):
            h["kitchen" if a["action"] == "Cocinando" else "garden"] += 1
            a["domestic"] += 1
            a["domesticToday"] += 1
            r["domestic"] += 1
        if not a["effect"]:
            continue
        z = w["plots"][a["focus"]]
        if a["effect"] == "water":
            if z["blocked"] or r["stored"] <= 0 or r["used"] >= r["limit"]:
                raise RuntimeError("Turno de riego no asignado")
            r["stored"] -= 1
            r["used"] += 1
            r["total"] += 1
            recursos.irrigated(w, z)
        if z["ownerHome"] == a["home"] and z["owner"] not in (a["id"], a["employer"]):
            a["familyTasks"] += 1
            r["familyTasks"] += 1


def pantry(w, own_food=None):
    """Autoconsumo de patio y merma de existencias antes del mercado."""
    needs = [0.0, 0.0]
    for h in w["homes"]:
        demand = RATION * (
            sum(not a.get("absent") for a in w["farmers"] if a["home"] == h["id"])
            + sum(0.5 if p["age"] < 12 else 1 for p in h["relatives"])
        )
        garden = min(
            demand, h["garden"] / 30 * (1.5 if w["weather"]["rain"] > 2 else 0.9) + h.pop("stew", 0.0)  # hato: sancocho
        )
        h["food"] = dict(
            day=w["day"], need=demand, garden=garden, received=0, missing=0
        )
        w["rural"]["garden"] += garden
        needs[h["side"]] += own_food(w, h) if own_food else demand - garden
    for g, ch in zip(w["society"]["groups"], w["rural"]["channels"]):
        g["privateNet"] = 0
        for crop, kg in g["stock"].items():
            loss = kg * DECAY[crop]
            g["stock"][crop] -= loss
            ch["loss"] += loss
    return needs


def settle(w, needs, before):
    for i, (g, ch) in enumerate(zip(w["society"]["groups"], w["rural"]["channels"])):
        fraction = max(0, 1 - g["missing"] / needs[i]) if needs[i] else 1
        for h in w["homes"]:
            if h["side"] != i:
                continue
            food = h["food"]
            gap = food.get("communalNeed", food["need"] - food["garden"])
            food.update(received=gap * fraction, missing=gap * (1 - fraction))
        gross = max(0, g["cash"] - before[i])
        share = {"farm": 0.23, "fair": 0.08, "association": 0.12}[ch["route"]]
        if w["weather"]["rain"] > 10:
            share += {"farm": 0.01, "fair": 0.18, "association": 0.04}[ch["route"]]
        fees = g["privateNet"] * share
        g["cash"] -= fees
        ch["fees"] += fees
        externo.salida(w, "comercialización", fees)
        ch["net"] += gross - fees
        ch["householdKg"] += needs[i] - g["missing"]
        if gross:
            record(
                w,
                f"{g['name']} · {CHANNELS[ch['route']]} · {fees:.1f} UM en comercialización",
            )
