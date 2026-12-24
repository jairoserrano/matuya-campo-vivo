"""Tiendas de alimentos. Caja e inventario privados independientes de la plaza."""

from collections import Counter
from . import turnos
from math import hypot
from .evidence import event, profile
from . import externo, gobierno

GOODS = ("eggs", "milk", "oil")
ACTION = "Atendiendo tienda"
CAPITAL = 24
EPS = 1e-8


def enabled(w):
    flags = w.get("lab", {}).get("flags", {})
    return (
        flags.get("enterprises", False) and flags.get("commerce", False) and "shop" in w
    )


def state(w):
    return w["lab"]["socialBook"].setdefault(
        "enterprise", dict(firms={}, serial=0, log=[], days=[], cooldown={})
    )


def log(w, f, kind, amount=0, **other):
    b = state(w)
    row = dict(
        day=w["day"],
        tick=w["tick"],
        firm=f["id"],
        owner=f["owner"],
        kind=kind,
        amount=round(amount, 4),
        good=f["good"],
        **other,
    )
    b["log"] = [row, *b["log"][:179]]
    event(
        w,
        "empresa",
        f"{kind} · T{f['id']} · {f['owner']}",
        home=f["home"],
        amount=amount,
    )


def inherit(w, old, new):
    b = w["lab"].get("socialBook", {}).get("enterprise", {})
    for f in b.get("firms", {}).values():
        if f["owner"] == old:
            f["owner"] = new
            log(w, f, "Sucesión", previous=old)


def equity(w):
    owners = Counter()
    for f in (
        w["lab"].get("socialBook", {}).get("enterprise", {}).get("firms", {}).values()
    ):
        owners[f["owner"]] += f["cash"] + f["basis"]
    return owners


def prepare(w, people):
    if not enabled(w):
        return
    t = w["minute"]
    if t != 362 and not (755 if turnos.active(w) else 780) <= t < 900:
        return
    b = state(w)
    if t == 362:
        if b.get("round") == w["day"]:
            return
        b["round"] = w["day"]
        b["cooldown"] = {u: d for u, d in b["cooldown"].items() if d > w["day"]}
        owners = {f["owner"]: f for f in b["firms"].values()}
        shops = w["lab"].get("shops", {})
        for a in people.values():
            p = profile(w, a)
            if a["age"] < 18 or a["absent"] or p["ill"] > w["day"] or a.get("contract"):
                continue
            if str(a["id"]) in shops:
                continue
            previous = owners.get(a["uid"], {})
            days=w["lab"]["socialBook"].get("pueblo",{}).get("pantryDays",[])
            gap=0
            if days and w["lab"]["flags"].get("localMarket"):
                last=days[-1]
                gap=(last["requests"]-last["deliveries"])/max(1,len(w["homes"]))
            a["storeBid"] = dict(gap=gap,
                previous=previous.get("markup", 0.12),
                remaining=previous.get("stock", 0.0),
                sold=previous.get("sold", 0.0),
                risk=p["risk"],
                ambition=p["ambition"],
                skill=p["skill"],
                owner=a["uid"] in owners,
                eligible=b["cooldown"].get(a["uid"], 0) <= w["day"],
            )
        return
    if b.get("round") != w["day"]:
        return
    by = {a["uid"]: a for a in people.values()}
    turnos.relay(w, b, by, log)
    for f in b["firms"].values():
        a = by.get(f.get("worker"))
        if turnos.active(w):
            f["blocked"] = turnos.reason(a)
            if f["blocked"]:
                continue
        if (
            not a
            or f["minutes"] >= 60
            or any(
                a.get(k)
                for k in (
                    "absent",
                    "contract",
                    "assignment",
                    "careDuty",
                    "houseTask",
                    "outing",
                )
            )
        ):
            continue
        h = w["homes"][f["home"] - 1]
        a.update(assignment=ACTION, destX=h["x"], destY=h["y"])


def launch(w, b, a, k):
    b["serial"] += 1
    a["cash"] -= CAPITAL
    f = dict(
        id=b["serial"],
        owner=a["uid"],
        home=a["home"],
        good=k,
        opened=w["day"],
        cash=CAPITAL,
        stock=0.0,
        basis=0.0,
        sold=0.0,
        markup=0.12,
        sales=0.0,
        minutes=0,
        lossDays=0,
        idle=0,
        profit=0.0,
        total=0.0,
    )
    b["firms"][str(f["id"])] = f
    w["homes"][f["home"] - 1]["store"] = dict(id=f["id"], good=k)
    log(w, f, "Apertura", CAPITAL)
    return f


def hire(w, b, by):
    bids = {uid: a.pop("storeBid") for uid, a in by.items() if a.get("storeBid")}
    candidates = sorted(
        (
            by[u]
            for u, bid in bids.items()
            if bid.get("choice") == "open" and by[u]["cash"] >= CAPITAL + 8
        ),
        key=lambda a: (-bids[a["uid"]]["score"], a["id"]),
    )
    firms = b["firms"]
    occupied = {f["home"] for f in firms.values()}
    counts = Counter(f["good"] for f in firms.values())
    for a in candidates:
        if len(firms) >= 6:
            break
        if a["home"] in occupied:
            continue
        k = min(GOODS, key=lambda k: (counts[k], (GOODS.index(k) + a["id"]) % 3))
        launch(w, b, a, k)
        counts[k] += 1
        occupied.add(a["home"])
    owners = {f["owner"] for f in firms.values()}
    workers = [
        by[u]
        for u, bid in bids.items()
        if bid.get("choice") == "work" and u not in owners
    ]
    workers.sort(key=lambda a: (a["cash"], a["id"]))
    assigned = set()
    for f in firms.values():
        uid = f["owner"]
        f.update(
            minutes=0,
            worker=None,
            travelBand=None,
            relieved=None,
            selection=None,
            delays={},
            blocked=None,
            trust=None,
            reliability=None,
            outcome=None,
            farmDuty=None,
            wage=0,
            paid=0,
            stockStart=f["stock"],
            cashStart=f["cash"],
            capitalStart=f["cash"] + f["basis"],
            bought=0,
            spoilage=0,
            expenses=0,
            sales=0,
            distributed=0,
            tax=0,
            overhead=0,
            profit=0,
            price=None,
        )
        bid = bids.get(uid)
        if not bid:
            continue
        f["markup"] = bid.get("margin", 0.12)
        f["offer"] = bid.get("offer", 1.0)
        if f["cash"] >= f["offer"] + 2:
            site = w["homes"][f["home"] - 1]

            def hiring_cost(a):
                home = w["homes"][a["home"] - 1]
                distance = hypot(site["x"] - home["x"], site["y"] - home["y"])
                busy = bool(a.get("employer") or a.get("titles") or a.get("rents"))
                return (
                    int(busy),
                    int(distance // 8),
                    -turnos.reputation(w, uid, a["uid"]),
                    a["cash"],
                    distance,
                    a["id"],
                )

            worker = min(
                (
                    a
                    for a in workers
                    if a["home"] != f["home"] and bids[a["uid"]]["ask"] <= f["offer"]
                ),
                key=hiring_cost,
                default=None,
            )
            if worker:
                workers.remove(worker)
                f["selection"] = turnos.reputation(w, uid, worker["uid"])
                f["travelBand"] = hiring_cost(worker)[1]
                f["farmDuty"] = bool(hiring_cost(worker)[0])
                f.update(worker=worker["uid"], wage=bids[worker["uid"]]["ask"])
                log(w, f, "Contratación", f["wage"], worker=f["worker"])
        if not f["worker"] and uid not in assigned:
            f["worker"] = uid
        assigned.add(f["worker"])
    b["reserves"] = (
        {a["uid"]: bids[a["uid"]]["ask"] for a in workers} if turnos.active(w) else {}
    )
    for u, bid in bids.items():
        if u in owners or u in assigned or bid.get("choice") == "open":
            w["lab"]["socialBook"]["people"][u]["storeDecision"] = dict(
                bid, day=w["day"]
            )


def observe(w):
    t = w["minute"]
    if t != 362 and not 780 <= t <= 900:
        return
    b = w["lab"].get("socialBook", {}).get("enterprise", {})
    if b.get("round") != w["day"]:
        return
    by = {a["uid"]: a for a in w["farmers"]}
    if t == 362:
        if b.get("hired") != w["day"]:
            hire(w, b, by)
            b["hired"] = w["day"]
        return
    for f in b["firms"].values():
        a = by.get(f.get("worker"))
        if not a:
            continue
        if (
            t < 900
            and a.get("action") == ACTION
            and a.get("assignment") == ACTION
            and f["minutes"] < 60
        ):
            f["minutes"] += 1
        elif t < 900 and f["minutes"] < 60 and turnos.active(w):
            key = f.get("blocked") or (
                "Urgencia"
                if a.get("emergency")
                else "Trayecto"
                if a.get("action") == "En camino"
                else "Otra actividad"
            )
            delays = f.setdefault("delays", {})
            delays[key] = delays.get(key, 0) + 1
        if t == 900:
            f.setdefault("delays", {})
            turnos.finish(w, f, by, log)
        if t == 900 and f["wage"] and f["minutes"] and not f["paid"]:
            amount = round(f["wage"] * f["minutes"] / 60, 2)
            f["cash"] -= amount
            f["paid"] = amount
            a["cash"] += amount
            a["earnings"] += amount
            log(w, f, "Jornal", amount, worker=a["uid"], minutes=f["minutes"])


class Shops:
    def __init__(self, w, decay):
        self.w = w
        self.available = {k: [] for k in GOODS}
        self.all = []
        if not enabled(w):
            return
        b = state(w)
        if b.get("hired") != w["day"] or b.get("closed") == w["day"]:
            return
        self.all = list(b["firms"].values())
        self.people = {a["uid"]: a for a in w["farmers"]}
        for f in self.all:
            k = f["good"]
            f["spoilage"] = f["stock"] * decay[k]
            f["stock"] -= f["spoilage"]
            f["basis"] *= 1 - decay[k]
            f["sold"] = 0.0
            if f["minutes"] and f["owner"] in self.people:
                self.available[k].append(f)

    def stock(self, k):
        return sum(f["stock"] for f in self.available.get(k, []))

    def supply(self, k, qty, cost):
        firms = self.available.get(k, [])
        for f in firms:
            q = min(
                qty * 0.45 / len(firms) * f["minutes"] / 60,
                f["cash"] / cost,
                max(0, 18 - f["stock"]),
            )
            paid = q * cost
            f["stock"] += q
            f["basis"] += paid
            f["cash"] -= paid
            externo.salida(self.w, "comida de fuera", paid)
            f.update(bought=q, expenses=paid, price=round(cost * (1 + f["markup"]), 4))
        return qty - sum(f["bought"] for f in firms)

    def retail(self, k, h, target, price, buy, pay, wallet):
        shops = self.available[k]
        if not shops:
            return buy(k, target)

        def score(f):
            point = self.w["homes"][f["home"] - 1] if f else dict(x=0, y=0)
            distance = hypot(point["x"] - h["x"], point["y"] - h["y"])
            return (f["price"] if f else price) * (1 + min(0.12, 0.002 * distance))

        r = h["receipt"]
        remaining = target
        for f in sorted([None, *shops], key=score):
            if remaining <= EPS:
                break
            if not f:
                remaining -= buy(k, remaining)
                continue
            q = min(remaining, f["stock"], wallet() / f["price"])
            if q <= EPS:
                continue
            amount = q * f["price"]
            pay(amount)
            f["basis"] *= 1 - q / f["stock"]
            f["cash"] += amount
            f["sales"] += amount
            gobierno.gross(self.w, f"E{f['id']}", amount)
            f["sold"] += q
            f["stock"] -= q
            remaining -= q
            r["purchased"] += q
            r["spent"] += amount
            r["items"][k] = r["items"].get(k, 0) + q
            r.setdefault("stores", []).append(
                dict(firm=f["id"], good=k, qty=q, amount=amount)
            )
        return target - remaining

    def close(self, market):
        if not self.all:
            return
        w = self.w
        b = state(w)
        b["closed"] = w["day"]
        gov = w["society"]["state"]
        rows = []
        for f in self.all:
            a = self.people.get(f["owner"])
            group = w["society"]["groups"][w["homes"][f["home"] - 1]["side"]]
            overhead = min(0.12, max(0, f["cash"]))
            f["cash"] -= overhead
            group["cash"] += overhead
            profit = f["cash"] + f["basis"] - f["capitalStart"]
            tax = round(max(0, profit) * 0.1, 2) if gov["enabled"] else 0
            tax = min(tax, max(0, f["cash"]))
            gov["budget"] += tax
            f["cash"] -= tax
            profit -= tax
            f.update(
                tax=tax,
                overhead=overhead,
                profit=profit,
                total=f["total"] + profit,
                idle=0 if f["sales"] else f["idle"] + 1,
                lossDays=f["lossDays"] + 1 if profit < 0 else 0,
            )
            dividend = (
                min(max(0, profit) * 0.5, max(0, f["cash"] - CAPITAL)) if a else 0
            )
            if dividend:
                f["distributed"] = dividend
                a["cash"] += dividend
                a["earnings"] += dividend
                f["cash"] -= dividend
            rows.append(
                {
                    k: f[k]
                    for k in (
                        "id",
                        "owner",
                        "worker",
                        "good",
                        "sales",
                        "sold",
                        "bought",
                        "expenses",
                        "spoilage",
                        "profit",
                        "tax",
                        "paid",
                        "minutes",
                        "delays",
                        "selection",
                        "relieved",
                        "outcome",
                        "trust",
                        "reliability",
                        "price",
                    )
                    if k in f
                }
            )
            if (
                not a
                or (f["cash"] + f["basis"] < 2 and f["lossDays"] >= 3)
                or f["idle"] >= 14
            ):
                market.trade("family", f["home"], f["good"], f["stock"], 0, True)
                w["homes"][f["home"] - 1].pop("store", None)
                if a:
                    a["cash"] += f["cash"]
                else:
                    group["cash"] += f["cash"]
                b["cooldown"][f["owner"]] = w["day"] + 14
                log(
                    w,
                    f,
                    "Quiebra" if f["cash"] + f["basis"] < 2 else "Liquidación",
                    f["cash"],
                    returned=f["stock"],
                )
                del b["firms"][str(f["id"])]
        b["days"] = [dict(day=w["day"], rows=rows), *b["days"][:29]]


def report(w, uid, home):
    b = w["lab"]["socialBook"].get("enterprise", {})
    return dict(
        enabled=enabled(w),
        fleet=w.get("shop", {}).get("fleet", []),
        receipts=next(
            (
                (h.get("receipt") or {}).get("stores", [])
                for h in w["homes"]
                if h["id"] == home
            ),
            [],
        ),
        firms=list(b.get("firms", {}).values()),
        days=b.get("days", []),
        log=b.get("log", []),
        decision=w["lab"]["socialBook"]["people"].get(uid, {}).get("storeDecision"),
    )
