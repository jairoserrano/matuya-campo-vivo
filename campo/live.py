"""Reloj continuo, persistencia del mundo y puente local a los agentes BESA."""

import json
import os
from pathlib import Path
import subprocess
import select
import threading
from .clock import Clock
from . import humans, lab, estates, land, families, rural, community, trading
from .society import Society
from .agro import PROFILES, Agronomy, weather
from copy import deepcopy
from collections import deque
from time import perf_counter, process_time

ROOT = Path(__file__).resolve().parents[1]
STATE = Path(os.environ.get("CAMPO_STATE", ROOT / "campo/world.json"))
MAX_FARMERS = 50
CROPS = tuple(k for k in PROFILES if k != lab.yuca.CROP and k not in lab.cultivos.NEW) + ("empty",)


class Bridge:
    plot_fields = "district tenant x y crop version community owner ownerHome blocked fenced priceIndex growth alert dry urgent".split()
    sequence = 0
    plot_state = None
    exhaustive = False

    def dispatch(self, data):
        """Actualizar la caché solo una vez aceptada la secuencia."""
        if self.exhaustive:
            self.plot_state = None
            return self.exchange(dict(data, exhaustive=True))
        rows = [{k: z[k] for k in self.plot_fields if k in z} for z in data["plots"]]
        packet = dict(data, plots=rows, plotSequence=self.sequence + 1)
        old = self.plot_state
        if old is not None and len(old) == len(rows):
            delta = {i: z for i, z in enumerate(rows) if old[i] != z}
            packet.pop("plots")
            packet.update(plotBase=self.sequence, changes=delta)
        response = self.exchange(packet)
        if isinstance(response, dict) and response.get("resync"):
            response = self.exchange(
                dict(data, plots=rows, plotSequence=self.sequence + 1)
            )
        self.sequence += 1
        self.plot_state = rows
        return response

    def __init__(self):
        self.proc = subprocess.Popen(
            ["bash", str(ROOT / "campo/besa.sh"), "Live"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
        )

    def step(self, world):
        data = {k: world[k] for k in ("tick", "minute", "plots", "farmers")}
        if getattr(self, "ready", False):
            data["farmers"] = [
                {k: v for k, v in f.items() if k not in ("last", "seen")}
                for f in world["farmers"]
            ]
        if world["minute"] == 355 and "land" in world:
            book = world["land"]
            data["farmers"] = [
                dict(
                    f,
                    invest=f["id"] in book["investors"],
                    budget=f["cash"] - book["reserve"],
                )
                for f in data["farmers"]
            ]
            data.update(price=book["price"], fencePrice=book["fencePrice"])
        if "lab" in world:
            data["residents"] = humans.perceptions(world)
            lab.bridge(world, data, self)
        start = perf_counter()
        batch = self.dispatch(data)
        self.measurement = dict(
            bridgeMs=1000 * (perf_counter() - start),
            requestBytes=self.packet_size,
            agendas=len(data.get("agendas", {})),
            decisions=sum(bool(f.get("decision")) for f in batch["farmers"])
            if "lab" in world
            else 0,
            selectorMs=batch.get("agendaNs", 0) / 1e6 if isinstance(batch, dict) else 0,
        )
        self.ready = True
        if "lab" in world:
            humans.receive(world, batch)
            farmers = batch["farmers"]
        else:
            farmers = batch
        for f, old in zip(farmers, world["farmers"], strict=True):
            assert f["id"] == old["id"]
            for key in ("last", "seen"):
                f[key] = old[key] if key in old else [0] * len(world["plots"])
                if f["effect"]:
                    i = f["focus"]
                    f[key] = f[key].copy()
                    f[key][i] = (
                        world["tick"] if key == "last" else world["plots"][i]["version"]
                    )
        return farmers

    def sync(self, w):
        ids = self.exchange(
            dict(
                registryOnly=True,
                plots=w["plots"],
                farmers=w["farmers"],
                residents=[
                    dict(uid=r["uid"]) for h in w["homes"] for r in h["relatives"]
                ],
            )
        )
        humans.verify(w, ids)

    def exchange(self, data):
        payload = json.dumps(data, separators=(",", ":"))
        self.packet_size = len(payload) + 1
        print(
            payload,
            file=self.proc.stdin,
            flush=True,
        )
        timeout = 15 if getattr(self, "ready", False) else 35
        while select.select([self.proc.stdout], [], [], timeout)[0]:
            line = self.proc.stdout.readline()
            if not line:
                break
            if line.startswith("LIVE "):
                return json.loads(line[5:])
        raise RuntimeError("Motor BESA detenido")

    def close(self):
        try:
            self.proc.stdin.close()
        except BrokenPipeError:
            pass
        try:
            self.proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait()
        self.proc.stdout.close()


def initial(population=2):
    if type(population) != int or not 1 <= population <= MAX_FARMERS:
        raise ValueError("Población inicial fuera de 1–50")
    zones = json.loads((ROOT / "web/campo.json").read_text())["zones"]
    plots = []
    for i, z in enumerate(zones):
        xs, ys = zip(*z["polygon"])
        x, y = sum(xs) / len(xs), sum(ys) / len(ys)
        plots.append(
            dict(
                x=(x - y) / 141.42,
                y=(x + y - 2160) / 141.42,
                crop=(
                    "corn",
                    "banana",
                    "beans",
                    "beans",
                    "corn",
                    "banana",
                    "corn",
                    "banana",
                    "beans",
                    "corn",
                    "corn",
                    "banana",
                    "beans",
                )[i],
                version=1,
                alert=i == 8,
                dry=False,
                water=73 + i * 2,
                growth=55 + i * 3,
                checks=0,
            )
        )
    farmers = []
    for i in range(population):
        j = (1, 11)[i] if i < 2 else (i * 5) % len(plots)
        z = plots[j]
        farmers.append(
            dict(
                id=i + 1,
                x=z["x"] + (0.34 if i // 13 % 2 else -0.34) if i >= 2 else z["x"],
                y=z["y"] + (0.32 if i // 26 else -0.32) if i >= 2 else z["y"],
                goal=-1,
            )
        )
    return dict(
        tick=0,
        plots=plots,
        farmers=farmers,
        serial=population,
        paused=False,
        speed=1,
        log=[],
        inspections=0,
    )


class World:
    def __init__(
        self,
        path=STATE,
        bridge=None,
        agro=None,
        clock=None,
        climate=weather,
        autosave=True,
        society=None,
        population=2,
        regional=False,
        expand=False,
        realism=False,
        seed=381,
    ):
        self.path = path
        self.state = (
            json.loads(path.read_text()) if path.exists() else initial(population)
        )
        self.state.setdefault("harvests", 0)
        lab.crops(self.state)
        self.agro = agro or Agronomy()
        self.climate = climate
        self.autosave = autosave
        w = self.state
        if "minute" not in w:
            if path.exists():
                backup = path.with_name(path.name + ".pre-clock")
                if not backup.exists():
                    backup.write_bytes(path.read_bytes())
            w.update(
                minute=480,
                day=1,
                weather=self.climate(1),
                yieldKg=0.0,
                yieldByCrop={},
                schema=2,
            )
            for z in w["plots"]:
                self.agro.plant(z, z["growth"])
        self.society = society or Society()
        if "society" not in w and path.exists() and autosave:
            backup = path.with_name(path.name + ".pre-society")
            if not backup.exists():
                backup.write_bytes(path.read_bytes())
        self.society.setup(w)
        if regional:
            land.expand(w, self.agro)
        if "land" in w:
            families.setup(w)
            if expand or "regions" in w:
                from . import regions, town

                regions.expand(w, self.agro, self.society)
                town.layout(w)
            families.census(w)
            rural.setup(w)
            community.setup(w)
            trading.setup(w)
            estates.setup(w)
            if realism and "town" in w:
                lab.setup(w, seed)
        for plant in w.get("fabricas", {}).get("plants", {}).values():
            lab.talleres.locate(w, plant)
        for z in w["plots"]:
            if "waitingSeed" in z and not lab.semillas.reconcile(z):
                lab.semillas.cancel(w, z)
            lab.preparacion.validate(z)
        self.capacity = 300 if "regions" in w else MAX_FARMERS
        self.bridge = bridge or Bridge()
        if "lab" in w and hasattr(self.bridge, "sync"):
            self.bridge.sync(w)
        self.clock = clock or Clock()
        self.lock = threading.RLock()
        self.stop = threading.Event()
        self.error = None
        self.samples = deque(maxlen=120)
        self.history = None
        self.revision = 0

    def save(self):
        if not self.autosave:
            return
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.state, ensure_ascii=False))
        tmp.replace(self.path)

    def note(self, msg):
        w = self.state
        w["log"] = [
            dict(tick=w["tick"], day=w["day"], minute=w["minute"], text=msg),
            *w["log"][:11],
        ]

    def edit(self, c):
        w = self.state
        op = c["op"]
        if op in ("pause", "speed", "until"):
            self.clock.accrue(w)
            self.clock.changed.set()
        if op == "pause" and type(c.get("value")) is bool:
            w.pop("jumpTo", None)
            w["paused"] = c["value"]
        elif (
            op == "speed"
            and type(c.get("value")) in (float, int)
            and 0.4 <= c["value"] <= 1440
        ):
            w.pop("jumpTo", None)
            w["speed"] = c["value"]
            # No arrastrar un retraso grande al volver a la velocidad de observación.
            self.clock.pending = min(self.clock.pending, max(1, w["speed"] * 0.05))
        elif op == "until" and c.get("value") in (90, 240, 300, 360, 720, 840, 1020, 1080, 1260, 1380):
            steps = (int(c["value"]) - w["minute"]) % 1440 or 1440
            if "regions" in w:
                w["jumpTo"] = int(c["value"])
            else:
                for _ in range(steps):
                    self.advance(checkpoint=False)
            self.clock.at = self.clock.now()
            self.clock.pending = 0.0
        elif op in ("demand", "public", "mutual", "join"):
            self.society.configure(w, c)
        elif op == "shop" and "shop" in w:
            trading.configure(w, c)
        elif op in ("appointments", "seats", "gathering") and "life" in w:
            community.configure(w, c)
        elif op in ("channel", "canal") and "rural" in w:
            rural.configure(w, c)
        elif op == "care" and "care" in w and type(c.get("value")) == bool:
            w["care"]["allowance"] = c["value"]
            self.note(
                "Apoyo al cuidado " + ("activado" if c["value"] else "desactivado")
            )
        elif op == "lab" and "lab" in w:
            lab.configure(w, c)
        elif op in ("fund", "invest", "buy", "fence", "list") and "land" in w:
            estates.transact(w, c)
        elif op == "title" and "land" in w and "town" not in w:
            land.transfer(w, c)
        elif op == "remove":
            a = next((a for a in w["farmers"] if a["id"] == c["id"]), None)
            if not a:
                raise ValueError("Agente ausente")
            if "land" in w:
                w["society"]["groups"][a["community"]]["cash"] += a["cash"]
                book = w["land"]
                book["revision"] += 1
                if a["id"] in book["investors"]:
                    book["investors"].remove(a["id"])
                for plot in w["plots"]:
                    if plot["owner"] == a["id"]:
                        plot["listed"] = False
            w["farmers"].remove(a)
            self.society.members(w)
            if "lab" in w:
                for z in w["plots"]:
                    if a["id"] in (z["tenant"], z["owner"]):
                        z.update(tenant=0, leaseEnd=0)
            if "land" in w:
                land.refresh(w)
                families.refresh(w)
                w["life"]["people"].pop(str(a["id"]), None)
            self.note(f"Se retiró C{a['id']}")
        else:
            i = c["plot"]
            if type(i) != int or not 0 <= i < len(w["plots"]):
                raise ValueError("Parcela inválida")
            z = w["plots"][i]
            # La yuca se registra después de importar este módulo. Respetar
            # la opción de este mundo aunque otro la tenga activada.
            crops = CROPS
            if w.get("lab", {}).get("flags", {}).get("yuca"):
                crops = (*crops, lab.yuca.CROP)
                if op == lab.yuca.CROP:
                    lab.yuca.ensure(w)
                    w["yucaReady"] = True
            if "lab" in w and lab.cultivos.enabled(w):
                crops = (*crops, *lab.cultivos.NEW)
                if op in lab.cultivos.NEW:
                    lab.cultivos.ensure(w)
                    w["cultivosReady"] = True
            if op in crops:
                if z["crop"] == op:
                    raise ValueError("La parcela ya está así")
                lab.semillas.cancel(w, z)
                z.update(
                    crop=op,
                    version=z["version"] + 1,
                    alert=False,
                    dry=False,
                    growth=0 if op == "empty" else 28,
                    water=85,
                )
                if op != "empty":
                    z.pop("use", None)
                self.agro.plant(z)
                if op != "empty":
                    lab.semillas.reserve(w, z, self.agro)
                label = dict(
                    yam="Ñame",
                    cassava="Yuca",
                    rice="Arroz",
                    corn="Maíz",
                    banana="Plátano",
                    beans="Fríjol",
                    empty="Cultivo retirado",
                    **{k: c["nombre"].capitalize() for k, c in lab.cultivos.NEW.items()},
                )[op]
            elif op == "add":
                if len(w["farmers"]) >= self.capacity:
                    raise ValueError(f"Máximo de {self.capacity} campesinos activos")
                w["serial"] += 1
                w["farmers"].append(
                    dict(
                        id=w["serial"],
                        x=z["x"],
                        y=z["y"],
                        goal=-1,
                        district=z.get("district", 0),
                        community=z["community"],
                    )
                )
                self.society.members(w)
                if "land" in w:
                    w["farmers"][-1]["cash"] = 0
                    land.refresh(w)
                    families.refresh(w)
                    families.census(w)
                    rural.setup(w)
                    community.setup(w)
                label = f"Se incorporó C{w['serial']}"
            elif op in ("alert", "urgent", "clear", "dry") and z["crop"] != "empty":
                if op == "dry":
                    z.update(water=5, dry=True)
                else:
                    z["alert"] = op != "clear"
                    z["urgent"] = op == "urgent"
                label = dict(
                    urgent="Alerta urgente",
                    alert="Alerta de plaga",
                    clear="Alerta retirada",
                    dry="Suelo seco",
                )[op]
            else:
                raise ValueError("Acción no disponible")
            self.note(f"{label} · P{i + 1}")
            if "lab" in w and op in ("urgent", "alert", "clear", *crops):
                lab.perception.close(w, i, outcome="edición")
                if z["alert"]:
                    lab.perception.register(w, i, "operador")
        if "lab" in w:
            if op in ("remove", "add"):
                lab.lifecourse.setup(w)
                lab.bonds.setup(w)
                if hasattr(self.bridge, "sync"):
                    self.bridge.sync(w)
                lab.perception.connect(w)
                d = w["lab"]["dynamics"]
                if op == "remove":
                    partner = d["partners"].pop(str(c["id"]), None)
                    if partner:
                        d["partners"].pop(str(partner), None)
                else:
                    d["origin"][str(w["serial"])] = w["farmers"][-1]["home"]
            lab.flush(w, self.history)
        self.save()

    def performance(self):
        rows = list(self.samples)
        if not rows:
            return {}
        latencies = sorted(r["ms"] for r in rows)
        return dict(
            steps=len(rows),
            p50=latencies[(len(rows) - 1) // 2],
            p95=latencies[(len(rows) * 95 - 1) // 100],
            **{
                k: sum(r.get(k, 0) for r in rows)
                for k in (
                    "ms",
                    "pythonMs",
                    "bridgeMs",
                    "requestBytes",
                    "agendas",
                    "decisions",
                    "selectorMs",
                )
            },
        )

    def record_steps(self, w):
        """Ventanas efímeras para /live. Ninguna se guarda en la partida."""
        flags = w["lab"]["flags"]
        if not (flags["avoidance"] and flags["roads"]):
            self.steps = []
            self.walks = []
            self.mounts = []
            return
        outside, aboard, riding = {}, {}, {}
        for a in w["farmers"]:
            if not a["indoors"]:
                frame = aboard if a.get("action") == "Ambulancia en camino" else outside
                frame[a["uid"]] = (a["x"], a["y"])
                if frame is outside and a.get("riding"):
                    riding[a["uid"]] = a["riding"]
        for h in w["homes"]:
            for r in h["relatives"]:
                if r.get("mapX") is not None:
                    frame = aboard if r.get("action") == "En ruta escolar" else outside
                    frame[r["uid"]] = (r["mapX"], r["mapY"])
        # Compartir las coordenadas. La respuesta general conserva ocho
        # minutos con pasajeros. El peatón desaparece al subir al vehículo.
        tick = w["tick"]
        full = outside | aboard if aboard else outside
        self.steps = [*getattr(self, "steps", [])[-7:], (tick, full)]
        # Aproximadamente 1,33 s al acelerar. El visor descarta lotes de más
        # de 32 minutos. Guardar más no le permitiría interpolar esos lotes.
        size = min(32, max(8, round(w["speed"] * 4 / 3)))
        self.walks = [*getattr(self, "walks", [])[1 - size :], (tick, outside)]
        # El modo del último minuto puede ser distinto del que se usó
        # en ruta. Conservar solo los cambios, fuera del estado persistente.
        rides = getattr(self, "mounts", [])
        if not rides or rides[-1][1] != riding:
            # Puede haber varias bajadas en un mismo envío. Guardar la
            # plaza que se asignó en ese minuto, incluso si vuelve a salir.
            previous = rides[-1][1] if rides else {}
            off = previous.keys() - riding.keys()
            stops = [dict(row) for row in w.get("traffic", {}).get("parked", ())
                     if row["uid"] in off] if off else []
            rides.append((tick, riding, stops))
        first = self.walks[0][0]
        while len(rides) > 1 and rides[1][0] <= first:
            rides.pop(0)
        if rides[0][0] < first:
            rides[0] = (first, rides[0][1], [])
        self.mounts = rides

    def advance(self, checkpoint=True):
        started = perf_counter()
        cpu = process_time()
        # El grafo se actualiza solo al procesar efectos, bajo el mismo bloqueo.
        # Durante la decisión no se modifica y no necesita 1225 copias por minuto.
        society = self.state["society"]
        memo = (
            {}
            if self.state["minute"] == 1439 and "lab" in self.state
            else {id(society): society}
        )
        for f in self.state["farmers"]:
            for k in ("last", "seen"):
                if k in f:
                    memo[id(f[k])] = f[k]
        # Estas entradas se reemplazan completas, nunca se editan en sitio.
        book = self.state.get("lab", {}).get("socialBook", {})
        minute=self.state["minute"]
        # Los balances sociales se escriben solo en los cuartos de hora.
        if "pueblo" in book and (minute+1)%15:
            memo[id(book["pueblo"])]=book["pueblo"]
        if "appointments" in book and not (539<=minute<660 or minute==1080):
            memo[id(book["appointments"])]=book["appointments"]
        if "housing" in book and not (958<=minute<1081 or 539<=minute<660):
            memo[id(book["housing"])] = book["housing"]
        # La ronda modifica planes a las 05:59 y 06:00, y al liquidar la mañana.
        for key in ("days","log"):
            for row in book.get("enterprise",{}).get(key,[]):
                memo[id(row)]=row
        if "maintenance" in book and not (358<=minute<=359 or 419<=minute<720):
            memo[id(book["maintenance"])]=book["maintenance"]
        for row in book.get("realty",{}).get("events",[]):
            memo[id(row)]=row
        if "learning" in book:
            memo[id(book["learning"])] = book["learning"]
        for p in book.get("people", {}).values():
            for k in (
                "autobiography",
                "testimony",
                "memory",
                "landmarks",
                "last",
                "options",
                "episodes",
                "intention",
                "beliefs",
            ):
                if k in p:
                    memo[id(p[k])] = p[k]
        # Los renglones de los libros solo se agregan al final del minuto.
        if "libros" in self.state:
            memo[id(self.state["libros"])] = self.state["libros"]
        # La memoria y los acuerdos provisionales se publican al responder BESA.
        w = deepcopy(self.state, memo)
        if "lab" in w:
            lab.libros.open_books(w)
        w["tick"] += 1
        w["minute"] = (w["minute"] + 1) % 1440
        if w["minute"] == 0:
            if lab.preparacion.enabled(w):
                # Detener el crecimiento antes del primer balance de la nueva siembra.
                lab.preparacion.mark(w)
            for i, z in enumerate(w["plots"]):
                previous = z["pest"]
                self.agro.day(z, w["weather"])
                if z["pest"] and not previous:
                    w["log"] = [
                        dict(
                            tick=w["tick"],
                            minute=0,
                            day=w["day"] + 1,
                            text=f"Señal de plaga · P{i + 1}",
                        ),
                        *w["log"][:11],
                    ]
            if "lab" in w:
                lab.plagas.day(w)
            if "rural" in w:
                r = w["rural"]
                r["stored"] = min(
                    r["capacity"], r["stored"] + round(w["weather"]["rain"] * 0.8)
                )
            w["day"] += 1
            w["weather"] = self.climate(w["day"])
        if "lab" in w and w["minute"] == 0:
            families.schedule(w)
            if w["lab"]["flags"]["demography"]:
                lab.dynamics.population(w)
                lab.salud.day(w)
            lab.bonds.midnight(w)
        self.society.prepare(w)
        if "land" in w:
            if "lab" in w:
                lab.before(w)
            if "lab" not in w or w["minute"] != 0:
                families.schedule(w)
            land.hire(w)
            if "lab" in w:
                lab.households.negotiate(w, {a["id"]: a for a in w["farmers"]})
            rural.prepare(w)
            community.prepare(w)
            if "lab" in w:
                lab.schedule(w)
            accounts = {f["id"]: f for f in w["farmers"]}
        w["farmers"] = self.bridge.step(w)
        if "land" in w:
            for f in w["farmers"]:
                for key in (
                    "cash",
                    "labor",
                    "paidDay",
                    "titles",
                    "employer",
                    "home",
                    "homeX",
                    "homeY",
                    "earnings",
                    "role",
                    "age",
                    "careToday",
                    "careTotal",
                    "careDuty",
                    "domestic",
                    "domesticToday",
                    "familyTasks",
                ):
                    f[key] = accounts[f["id"]][key]
        self.state = w
        if "lab" in w:
            for f in w["farmers"]:
                old = accounts[f["id"]]
                for k in (
                    "uid",
                    "contract",
                    "sex",
                    "birthday",
                    "category",
                    "stage",
                    "parents",
                    "school",
                    "missed",
                    "path",
                ):
                    if k in old:
                        f[k] = old[k]
            if "libros" in w:
                lab.libros.open_books(w, only_people=True)
            lab.after(w, accounts)
            self.record_steps(w)
        if "care" in w:
            families.count(w)
            rural.account(w)
            community.account(w)
        for a in w["farmers"]:
            effect = a["effect"]
            if not effect:
                continue
            i = a["focus"]
            z = w["plots"][i]
            kg = 0.0
            z["checks"] += 1
            if effect == "water":
                z["water"] = min(100, z["water"] + 25)
                self.agro.stage(z)
            if effect == "harvest":
                kg = self.agro.harvest(z)
                if "lab" in w:
                    kg = lab.capacitacion.harvest(w, z, kg)
                    lab.finca.harvest(w, i, z["crop"], kg)
                if "lab" in w:
                    lab.indices.harvest(w, z, kg)
                w["yieldKg"] += kg
                gathered = (z["crop"], kg)
                yields = w["yieldByCrop"]
                yields[z["crop"]] = yields.get(z["crop"], 0) + kg
                w["harvests"] += 1
                if "lab" in w:
                    lab.fabricas.residues(w, z, kg)
                    # Sin magia: la semilla de la próxima siembra sale de esta cosecha.
                    kg = lab.semillas.after_harvest(w, z, kg, self.agro)
            if "lab" in w:
                lab.emociones.effect(w, a, z, effect, pest=bool(z["pest"]))
            if effect == "inspect":
                z.update(alert=False, urgent=False)
                if z["pest"] and ("lab" not in w or lab.semillas.control(w, z, a)):
                    z.update(pest=False, protection=lab.capacitacion.protection(w, z, 30) if "lab" in w else 30)
                    if lab.ebdi.enabled(w):
                        lab.event(
                            w,
                            "control fitosanitario",
                            "Plaga eliminada",
                            a["id"],
                            a["home"],
                            a["focus"],
                        )
                w["inspections"] += 1
            communal = trading.harvest(w, z, kg) if kg and "shop" in w else kg
            self.society.work(w, a, z, communal)
            if "land" in w:
                land.work(w, a, z)
            if effect == "harvest" and "lab" in w:
                lab.siembra.decide(w, i, *gathered)
            msg = dict(
                harvest="cosechó",
                water="regó",
                inspect="inspeccionó la alerta en",
                visit="revisó",
            )[effect]
            self.note(f"C{a['id']} {msg} P{i + 1}")
        if w["minute"] == 360 and "lab" in w:
            lab.circulacion.capital(w)
            lab.ferreteria.restock(w)
            lab.semillas.morning(w, self.agro)
        if w["minute"] == 355 and "land" in w:
            estates.settle(w, self.history)
        if w["minute"] == 960 and "lab" in w:
            lab.fabricas.day(w)
        if w["minute"] == 1080 and "lab" in w:
            # Al cerrar la ventana de las gallinas (faenas.HENS): ya se sabe quién les dio de comer.
            lab.granja.day(w)
        if w["minute"] == 1020:
            before = [g["cash"] for g in w["society"]["groups"]]
            if "rural" in w:
                if "lab" in w:
                    lab.livelihoods.share(w)
                demand = rural.pantry(w, own_food=trading.own_food)
                if "lab" in w:
                    lab.livelihoods.prepare_market(w)
                self.society.close_market(w, demand)
                rural.settle(w, demand, before)
                if "lab" in w:
                    lab.livelihoods.exchange(w)
                ledger = trading.Exchange(w).close(demand)
                if "lab" in w:
                    lab.banco.attend(w)
                if self.history:
                    self.history.market(w, ledger)
            else:
                self.society.close_market(w)
            if "land" in w:
                land.distribute(w, before)
            if "lab" in w:
                lab.circulacion.distribute(w)
        if "homes" in w and w["minute"] == 1080:
            families.share(w)
            if "lab" in w:
                lab.dynamics.ledger(w)
        if "lab" in w:
            if w["lab"]["flags"]["lifePlans"]:
                lab.lifecourse.observe(w)
            lab.bonds.finish(w, self.bridge)
            lab.gobierno.cycle(w, self.bridge)
            lab.ebdi.observe(w)
            lab.emociones.observe(w)
            lab.indices.day(w)
            lab.perturbaciones.day(w)
            if w["minute"] == 0:
                lab.capacitacion.morning(w)
            lab.memoria.update(w)
            lab.memoria.observe(w)
            lab.cementerio.past(w, self.history)
            lab.civil.observe(w, self.history)
            lab.energia.observe(w, self.history)
            lab.libros.observe(w, self.history)
            if self.history:
                self.history.journal.record(w, accounts)
                self.history.archive.record(w)
                self.history.replay.record(w)
            w["lab"].pop("meetings", None)
            lab.flush(w, self.history)
        if self.history and w["minute"] % 60 == 0:
            self.history.save(w)
        if checkpoint and w["tick"] % max(20, round(w["speed"] * 2)) == 0:
            self.save()

        self.samples.append(
            dict(
                ms=1000 * (perf_counter() - started),
                pythonMs=1000 * (process_time() - cpu),
                **getattr(self.bridge, "measurement", {}),
            )
        )

    def run(self):
        while not self.stop.is_set():
            with self.lock:
                self.clock.changed.clear()
                if self.stop.is_set():
                    return
                try:
                    self.clock.accrue(self.state)
                    if "jumpTo" in self.state:
                        for _ in range(2):
                            self.advance()
                            if self.state["minute"] == self.state["jumpTo"]:
                                del self.state["jumpTo"]
                                self.save()
                                break
                        self.clock.at = self.clock.now()
                        self.clock.pending = 0
                    elif not self.state["paused"]:
                        # Lotes cortos para responder al editor incluso a un día por segundo.
                        self.clock.pending = min(
                            self.clock.pending, max(2, self.state["speed"] * 0.25)
                        )
                        for _ in range(
                            min(
                                2 if "regions" in self.state else 16,
                                int(self.clock.pending),
                            )
                        ):
                            self.advance()
                            self.clock.pending -= 1
                        self.clock.accrue(self.state)
                    self.error = None
                    delay = (
                        0.002
                        if "jumpTo" in self.state
                        else self.clock.delay(self.state)
                    )
                except (OSError, RuntimeError, ValueError) as e:
                    self.error = str(e)
                    self.bridge.close()
                    self.bridge = Bridge()
                    self.clock.pending = 0
                    self.clock.at = self.clock.now() + 2
                    delay = 2
            self.clock.changed.wait(delay)

    def request(self, command=None, user=None):
        with self.lock:
            if command is not None:
                self.edit(command)
                self.revision += 1
                if self.history:
                    self.history.save(self.state, "edicion", dict(command, usuario=user) if user else command)
            return dict(deepcopy(self.state), error=self.error, capacity=self.capacity)

    def close(self):
        self.stop.set()
        self.clock.changed.set()
        with self.lock:
            self.save()
            if self.history:
                self.history.save(self.state, "fin")
                self.history.db.close()
            self.bridge.close()
