"""Bitácora local de bajo volumen. Una conexión escritora protegida por World.lock."""

import csv
import io
import json
import sqlite3
import time
import uuid
from contextlib import closing

TABLES = {
    "horas": (
        "agentes",
        "hogares",
        "poblacion",
        "kg_cosechados",
        "kg_vendidos",
        "kg_faltantes",
        "presupuesto_um",
        "jornales_um",
        "cuidado_min",
        "domestico_min",
        "riego_restante",
        "lluvia_mm",
        "et_mm",
        "plagas",
        "tareas_familiares",
        "huerta_kg",
        "costos_um",
        "merma_kg",
        "sin_tierra",
        "cuidado_pendiente_min",
    ),
    "hogares": (
        "hogar",
        "adultos_besa",
        "otros",
        "titulos",
        "saldo_um",
        "cuidado_min",
        "meta_min",
        "cocina_min",
        "huerta_min",
        "huerta_kg",
        "entregado_kg",
        "faltante_kg",
    ),
    "personas": (
        "agente",
        "hogar",
        "edad",
        "titulos",
        "saldo_um",
        "energia",
        "hambre",
        "visitas",
        "cuidado_min",
        "domestico_min",
        "sueno_min",
        "consultas",
        "formacion_min",
        "cancha_min",
        "encuentros_min",
        "contactos",
    ),
    "veredas": (
        "vereda",
        "canal",
        "votos",
        "costos_um",
        "neto_um",
        "merma_kg",
        "consumo_kg",
    ),
    "vida": (
        "asistencias",
        "ausencias",
        "consultas",
        "esperando",
        "cancha_min",
        "formacion_min",
        "religion_min",
        "vecinal_min",
    ),
    "transacciones": ("flujo", "parte", "producto", "kg", "precio_um_kg", "importe_um"),
    "mercado": (
        "producto",
        "inicial_kg",
        "merma_kg",
        "familias_kg",
        "veredas_kg",
        "importado_kg",
        "ventas_kg",
        "exportado_kg",
        "final_kg",
        "precio_um_kg",
    ),
    "canastas": (
        "hogar",
        "necesidad_kg",
        "propio_kg",
        "huerta_kg",
        "comunidad_kg",
        "comprado_kg",
        "vendido_kg",
        "ingreso_um",
        "gasto_um",
        "sin_stock_kg",
        "sin_dinero_kg",
        "despensa_kg",
        "merma_kg",
    ),
    "caja": (
        "apertura_um",
        "compras_familias_um",
        "compras_veredas_um",
        "importaciones_um",
        "ventas_um",
        "exportaciones_um",
        "cierre_um",
        "reserva_dias",
        "margen",
        "camion_kg",
    ),
    "emociones": (
        "agente",
        "emocion",
        "motivo",
        "alegria",
        "estres",
        "conexion",
        "motivacion",
    ),
    "patrimonio": (
        "hogar",
        "capital_um",
        "patrimonio_um",
        "racha_dias",
        "concentracion",
    ),
    "movilidad": (
        "hogar",
        "saldo_neto_persona",
        "quintil",
        "anterior",
        "dias_bajos",
        "umbral",
        "deuda",
        "por_cobrar",
        "rural",
        "titulos",
    ),
    "laboratorio": (
        "hogar",
        "rural",
        "titulos",
        "personas",
        "viaje_min",
        "trabajo_no_pago_min",
        "participantes",
        "relevo_min",
        "deuda_um",
        "vencida_um",
        "por_cobrar_um",
        "servicio",
        "saldo_um",
        "emision_total_um",
        "tramo",
        "canal",
        "reserva_dias",
    ),
    "tesis": (
        "hogar",
        "salud",
        "dinero_um",
        "cosecha_kg",
        "parcelas",
        "productividad",
        "bienestar",
        "balance",
        "factor",
        "sin_minimo",
    ),
    "ejes": ("agente", "uid", "felicidad", "seguridad", "esperanza", "phi", "factor"),
    # Contadores de la red (campo/energia.py): un renglón por día y uno por casa y día.
    "energia": (
        "diesel_kwh",
        "solar_kwh",
        "casas_kwh",
        "publico_kwh",
        "talleres_kwh",
        "perdidas_kwh",
        "pico_kw",
        "servicio_min",
        "falla_min",
        "casas_sin_luz",
        "acpm_gal",
        "tanque_gal",
        "caja_um",
        "facturado_um",
        "pagado_um",
        "agua_m3",
        "paneles",
    ),
    "medidores": ("hogar", "kwh", "solar_kwh_total", "sin_luz_min", "deuda_um", "suspendido"),
    # Bienestar con educación y soberanía alimentaria (campo/amplio.py) y cuentas por cosecha (campo/finca.py).
    "bienestar": ("hogar", "educacion", "soberania", "bienestar_amplio"),
    "cosechas": ("parcela", "cultivo", "kg", "valor_um", "jornales", "semilla_um", "insumos_um", "dias", "completa"),
    # Libros de cuentas (campo/libros.py): un renglón por libro y día, y uno por concepto.
    "libros": ("libro", "abre_um", "entra_um", "sale_um", "cierra_um", "sin_anotar_um"),
    "asientos": ("libro", "concepto", "entra_um", "sale_um"),
    # Registro civil (campo/civil.py): `dia` es el día en que se registró y `ocurrio` el del hecho.
    "actas": ("acta", "tipo", "personas", "hogar", "ocurrio", "tarde", "declara", "firma", "testigos", "soporte", "origen"),
    "decisiones": ("tipo", "agente", "hogar", "parcela", "detalle", "cantidad"),
    "eventos": ("tipo", "detalle"),
}


class History:
    def __init__(self, path):
        self.error = None
        self.path = path
        self.run = uuid.uuid4().hex
        self.db = sqlite3.connect(path, check_same_thread=False, timeout=30)
        self.db.execute("pragma journal_mode=WAL")
        self.db.execute("pragma synchronous=NORMAL")
        for table, fields in TABLES.items():
            self.db.execute(
                f"CREATE TABLE IF NOT EXISTS {table}(sesion TEXT, utc_s INTEGER, paso INTEGER, dia INTEGER, minuto INTEGER, {','.join(fields)})"
            )
            self.db.execute(f"CREATE INDEX IF NOT EXISTS ix_{table} ON {table}(dia)")
        from .audit import Journal

        self.journal = Journal(self.db, self.run)
        from .chronicle import Archive

        from .replay import Recorder
        self.replay = Recorder(self.db)
        self.archive = Archive(self.db, self.journal.days)
        self.db.commit()

    def save(self, w, kind=None, command=None):
        try:
            self.journal.flush(w["day"])
            self._write(w, kind, command)
            self.error = None
        except sqlite3.Error as exc:
            self.error = str(exc)
            print("Error al guardar la bitácora", exc, flush=True)

    def _write(self, w, kind, command):
        base = (self.run, int(time.time()), w["tick"], w["day"], w["minute"])

        def insert(table, *values):
            row = base + values
            self.db.execute(
                f"INSERT INTO {table} VALUES ({','.join('?' * len(row))})", row
            )

        with self.db:
            if kind:
                detail = {
                    k: v
                    for k, v in (command or {}).items()
                    if k
                    in (
                        "op",
                        "amount",
                        "revision",
                        "plot",
                        "value",
                        "id",
                        "group",
                        "setting",
                        "key",
                        "owner",
                        "schema",
                        "speed",
                        "paused",
                    )
                }
                insert("eventos", kind, json.dumps(detail, ensure_ascii=False))
                if kind != "inicio":
                    return
            s, r = w["society"], w["rural"]
            fs = w["farmers"]
            homes = w["homes"]
            if "lab" in w and (kind or w["minute"] == 1380):
                people = {a["id"]: a for a in fs}
                for h in homes:
                    members = [people[i] for i in h["members"]]
                    unpaid = [a["careToday"] + a["domesticToday"] for a in members]
                    insert(
                        "laboratorio",
                        h["id"],
                        int(h["rural"]),
                        sum(a["titles"] for a in members),
                        len(members),
                        sum(
                            w["lab"]["people"][str(a["id"])]["travel"] for a in members
                        ),
                        sum(unpaid),
                        sum(n > 0 for n in unpaid),
                        h["relief"],
                        h["debt"],
                        h["overdue"],
                        h["receivable"],
                        int(h["waterOK"]),
                        sum(a["cash"] for a in members),
                        w["land"]["issued"],
                        h["segment"] + 1,
                        h["channel"],
                        h["reserveDays"],
                    )
            if kind or w["minute"] % 60 == 0:
                insert(
                    "horas",
                    len(fs),
                    len(homes),
                    len(fs) + sum(len(h["relatives"]) for h in homes),
                    w["yieldKg"],
                    s["market"]["sold"],
                    sum(g["missing"] for g in s["groups"]),
                    s["state"]["budget"],
                    w["land"]["wages"],
                    w["care"]["minutes"],
                    r["domestic"],
                    r["stored"],
                    w["weather"]["rain"],
                    w["weather"]["et"],
                    sum(z["pest"] for z in w["plots"]),
                    r["familyTasks"],
                    r["garden"],
                    sum(c["fees"] for c in r["channels"]),
                    sum(c["loss"] for c in r["channels"]),
                    sum(not f["titles"] for f in fs),
                    sum(max(0, h["target"] - h["provided"]) for h in homes),
                )
            if not kind and w["minute"] == 1080:
                for crop, rows in (w.get("finca") or {}).items():
                    for lot in rows:
                        # Lo cosechado desde el cierre de ayer.
                        if (lot["day"], lot["minuto"]) > (w["day"] - 1, 1080):
                            insert("cosechas", lot["plot"] + 1, crop, lot["kg"], lot["valor"], lot["jornales"],
                                   lot["semilla"], lot["insumos"], lot["dias"], int(lot["completa"]))
                t = w.get("tesis")
                if "lab" in w and t and t.get("day") == w["day"]:
                    for row in t["rows"]:
                        insert("tesis", row["home"], row["health"], row["money"], row["harvest"], row["plots"],
                               row["P"], row["W"], row["balance"], row["factor"], int(row["unmet"]))
                        if "W4" in row:
                            insert("bienestar", row["home"], row["educacion"], row["soberania"], row["W4"])
                    from .emociones import factor as _factor
                    book = w["lab"]["socialBook"]["people"]
                    ids = {a["uid"]: a["id"] for a in fs if "uid" in a}
                    for uid, p in book.items():
                        if "axes" in p and "phi" in p:
                            joy, safe, hope = p["axes"]
                            insert("ejes", ids.get(uid, 0), uid, joy, safe, hope, p["phi"], _factor(p["phi"]))
                if "lab" in w:
                    for h in homes:
                        insert(
                            "patrimonio",
                            h["id"],
                            h["capital"],
                            h["worth"],
                            h["streak"],
                            w["lab"]["dynamics"]["share"],
                        )
                        insert(
                            "movilidad",
                            h["id"],
                            h["net"],
                            h["quintile"],
                            h["lastQuintile"],
                            h["lowDays"],
                            w["lab"]["dynamics"]["line"],
                            h["debt"],
                            h["receivable"],
                            int(h["rural"]),
                            sum(a["titles"] for a in fs if a["home"] == h["id"]),
                        )
                life = w["life"]
                minutes = life["minutes"]
                insert(
                    "vida",
                    life["schoolDays"],
                    life["schoolMissed"],
                    life["consultations"],
                    sum(p["due"] <= w["day"] for p in life["people"].values()),
                    minutes["sport"],
                    minutes["school"],
                    minutes["faith"],
                    minutes["secular"],
                )
                for i, ch in enumerate(r["channels"]):
                    insert(
                        "veredas",
                        i,
                        ch["route"],
                        json.dumps(ch["votes"]),
                        ch["fees"],
                        ch["net"],
                        ch["loss"],
                        ch["householdKg"],
                    )
                for a in fs:
                    p = life["people"][str(a["id"])]
                    if "emotion" in a:
                        insert(
                            "emociones",
                            a["id"],
                            a["emotion"],
                            a["trigger"],
                            a["joy"],
                            a["stress"],
                            a["connection"],
                            a["motivation"],
                        )
                    insert(
                        "personas",
                        a["id"],
                        a["home"],
                        a["age"],
                        a["titles"],
                        a["cash"],
                        a["energy"],
                        a["hunger"],
                        a["visits"],
                        a["careToday"],
                        a["domesticToday"],
                        p["rest"],
                        p["visits"],
                        p["training"],
                        p["leisure"],
                        p["meetings"],
                        p["connections"],
                    )
                for h in homes:
                    group = [f for f in fs if f["home"] == h["id"]]
                    food = h["food"] or {}
                    insert(
                        "hogares",
                        h["id"],
                        len(group),
                        len(h["relatives"]),
                        sum(f["titles"] for f in group),
                        sum(f["cash"] for f in group),
                        h["provided"],
                        h["target"],
                        h["kitchen"],
                        h["garden"],
                        food.get("garden"),
                        food.get("received"),
                        food.get("missing"),
                    )

    def lab(self, rows):
        try:
            now = int(time.time())
            with self.db:
                self.db.executemany(
                    "INSERT INTO decisiones VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                    [
                        (
                            self.run,
                            now,
                            r["tick"],
                            r["day"],
                            r["minute"],
                            r["kind"],
                            r["agent"],
                            r["home"],
                            r["plot"] + 1,
                            r["text"],
                            r["amount"],
                        )
                        for r in rows
                    ],
                )
        except sqlite3.Error as exc:
            self.error = str(exc)

    def energy(self, w, row):
        """Cierre diario de los contadores: el pueblo y cada medidor."""
        base = (self.run, int(time.time()), w["tick"], row["day"], 1439)
        try:
            with self.db:
                self.db.execute(
                    f"INSERT INTO energia VALUES ({','.join('?' * 22)})",
                    (*base, *(row.get(k, 0) for k in (
                        "diesel", "solar", "casas", "publico", "talleres", "perdidas", "pico", "servicio", "falla",
                        "sinLuz", "galones", "tanque", "caja", "facturado", "pagado", "agua", "paneles"))),
                )
                self.db.executemany(
                    f"INSERT INTO medidores VALUES ({','.join('?' * 11)})",
                    [(*base, h["id"], round(m["hoy"], 3), round(m["solar"], 3), m["sinHoy"], round(m["deuda"], 3),
                      int(m["corte"])) for h in w["homes"] if (m := h.get("luz"))],
                )
        except sqlite3.Error as exc:
            self.error = str(exc)

    def daily(self, w, table, rows):
        """Renglones que un módulo entrega al cerrar el día."""
        base = (self.run, int(time.time()), w["tick"], w["day"], w["minute"])
        slots = ",".join("?" * (len(base) + len(TABLES[table])))
        try:
            with self.db:
                self.db.executemany(f"INSERT INTO {table} VALUES ({slots})", [base + tuple(row) for row in rows])
        except sqlite3.Error as exc:
            self.error = str(exc)

    def market(self, w, ledger):
        base = (self.run, int(time.time()), w["tick"], w["day"], w["minute"])

        def batch(table, values):
            slots = ",".join("?" * (len(base) + len(TABLES[table])))
            self.db.executemany(
                f"INSERT INTO {table} VALUES ({slots})",
                (base + tuple(row) for row in values),
            )

        try:
            with self.db:
                batch("transacciones", ledger)
                batch(
                    "mercado",
                    [
                        (
                            k,
                            *[
                                v[x]
                                for x in (
                                    "opening",
                                    "loss",
                                    "family",
                                    "village",
                                    "imports",
                                    "retail",
                                    "exports",
                                    "closing",
                                    "price",
                                )
                            ],
                        )
                        for k, v in w["shop"]["flows"].items()
                    ],
                )
                batch(
                    "caja",
                    [
                        [
                            w["shop"]["summary"][k]
                            for k in (
                                "opening",
                                "family",
                                "village",
                                "imports",
                                "retail",
                                "exports",
                                "closing",
                                "reserve",
                                "markup",
                                "truck",
                            )
                        ]
                    ],
                )
                baskets = []
                for h in w["homes"]:
                    f, r = h["food"], h["receipt"]
                    baskets.append(
                        (
                            h["id"],
                            f["need"],
                            f["own"],
                            f["garden"],
                            f["community"],
                            r["purchased"],
                            r["sold"],
                            r["earned"],
                            r["spent"],
                            r["unavailable"],
                            r["unaffordable"],
                            sum(h["pantry"].values()),
                            r["loss"],
                        )
                    )
                batch("canastas", baskets)
        except sqlite3.Error as exc:
            self.error = str(exc)
            print("Error al registrar el mercado", exc, flush=True)

    def export(self, table, start, end):
        if table not in TABLES:
            raise ValueError(table)
        with closing(sqlite3.connect(self.path, timeout=3)) as db:
            cur = db.execute(
                f"SELECT * FROM {table} WHERE dia BETWEEN ? AND ? ORDER BY rowid",
                (start, end),
            )
            buf = io.StringIO()
            writer = csv.writer(buf)
            writer.writerow([col[0] for col in cur.description])
            for row in cur:
                writer.writerow(row)
                if buf.tell() > 32768:
                    yield buf.getvalue()
                    buf.seek(0)
                    buf.truncate()
            yield buf.getvalue()
