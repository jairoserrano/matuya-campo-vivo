"""Lector del historial para un LLM: diccionario de datos y consultas de solo lectura.

Abre history.sqlite en modo de solo lectura. En el servidor se usa la copia horaria
(`/var/backups/matuya/campo/history.sqlite`), nunca la base en vivo. Ver
docs/LECTOR.md para conectarlo como servidor MCP.

Uso:
  python -m campo.lector [--db RUTA] mcp                  servidor MCP por stdio
  python -m campo.lector [--db RUTA] diccionario          diccionario en Markdown
  python -m campo.lector [--db RUTA] <herramienta> '{"arg": valor}'
"""

import json
import os
import re
import sqlite3
import sys
import time
import zlib

DB = os.getenv("MATUYA_HISTORIAL", "/lectura/history.sqlite")
MAX_ROWS = 500
MAX_CHARS = 60_000
TIMEOUT_S = 25

COMMON = dict(
    sesion="identificador de la ejecución del servidor que escribió la fila",
    utc_s="hora real de escritura (segundos Unix); no es tiempo simulado",
    paso="minuto simulado absoluto desde el inicio (tick)",
    dia="día simulado (1 = 1 de enero de 2025 en el calendario del modelo)",
    minuto="minuto del día simulado, 0 a 1439 (540 = 9:00)",
)

IDS = """Identificadores: C<n> es una persona con agente BESA/eBDI propio (columna `agente` = n);
R<n> es un familiar sin agente propio (niños, mayores, otros); H<n> es un hogar (`hogar` = n);
P<n> es una parcela (`parcela` = n; 0 = ninguna). UM es la unidad monetaria del modelo
(parámetro credito.COP la convierte a pesos, por delegación)."""

TABLES = {
    "decisiones": ("Bitácora del laboratorio: cada evento o decisión que los módulos registran con "
                   "evidence.event (tierra, crédito, selva, plagas, cuidado BESA, diálogos, contratos, "
                   "votos, faltantes, avisos...). Es la tabla principal para saber QUÉ pasó.",
                   dict(tipo="clase de evento (p. ej. 'decisión', 'tierra', 'crédito', 'selva', 'cuidado BESA')",
                        agente="persona C<n> que actúa (0 = ninguna)", hogar="hogar H<n> (0 = ninguno)",
                        parcela="parcela P<n> (0 = ninguna)", detalle="texto del evento",
                        cantidad="monto asociado (UM, kg o minutos según el tipo)")),
    "hitos": ("Biografía: cada evento relevante repetido por persona involucrada (C<n> o R<n>).",
              dict(persona="'C<n>' o 'R<n>'", tipo="clase de hito", detalle="texto", hogar="hogar")),
    "traza_besa": ("Por QUÉ: transiciones del agente BESA en un día. `datos` es JSON comprimido con zlib: "
                   "lista de estados con acción, regla, motivo, emoción, alternativas y puntajes de la meta "
                   "ganadora y la siguiente (winner/alternate). Usa la herramienta por_que. Los días viejos "
                   "están en `frio`.",
                   dict(agente="C<n>", hogar="hogar", inicio="minuto del primer estado del bloque",
                        datos="JSON zlib")),
    "jornadas": ("Resumen del día de cada persona: minutos por acción, con quién estuvo, efectos, dinero al cierre.",
                 dict(agente="C<n>", detalle="JSON: actions (minutos por acción), peers (minutos con cada C<n>), "
                                            "effects, first/last minuto, home, cash")),
    "dialogos": ("Conversaciones y negociaciones entre personas con resultado y motivo. Días viejos en `frio`.",
                 dict(clave="identificador", emisor="C<n>/R<n>", receptor="C<n>/R<n>",
                      datos="JSON: kind, status, reason, oferta, precio, rasgos")),
    "frio": ("Archivo de días viejos de escenas, diálogos y trazas BESA: un bloque Parquet (zstd) por día y tipo.",
             dict(tipo="escenas | dialogos | traza_besa", filas="filas del bloque", sha="SHA-256 del bloque",
                  bloque="Parquet")),
    "horas": ("Indicadores del pueblo cada hora.", dict(
        agentes="personas con agente", hogares="hogares", poblacion="personas totales",
        riego_restante="turnos de riego que quedan", plagas="parcelas con plaga",
        tareas_familiares="tareas de familiares pendientes", sin_tierra="hogares sin tierra")),
    "hogares": ("Estado diario de cada hogar: cuidado, cocina, huerta, comida.", dict(
        adultos_besa="adultos con agente", otros="familiares sin agente", titulos="parcelas con título",
        meta_min="minutos de cuidado que necesita")),
    "personas": ("Estado diario de cada persona con agente.", dict(
        energia="0-100", hambre="0-100", visitas="visitas a parcelas", consultas="consultas médicas",
        encuentros_min="minutos con otras personas", contactos="contactos sociales")),
    "emociones": ("Emoción dominante diaria de cada persona y su motivo (eBDI).", dict(
        emocion="nombre", motivo="evento que la disparó", alegria="0-100", estres="0-100",
        conexion="0-100", motivacion="0-100")),
    "tesis": ("Índices de la tesis por hogar al cierre de cada día (opción indicesTesis): salud, "
              "productividad P y bienestar W, normalizados entre los hogares del mismo día.", dict(
        hogar="H<n>", salud="0-100: baja 5 por día sin comida, sube U(0,20)×factor si la hubo",
        dinero_um="suma del dinero de los adultos", cosecha_kg="kg cosechados desde que se encendió la opción",
        parcelas="tituladas o arrendadas por el hogar", productividad="P = ½[Norm(dinero)+Norm(cosecha/parcela)]",
        bienestar="W = ½[Norm(eP−eN)+Norm(salud)]", balance="suma de los tres ejes, promedio del hogar",
        factor="factor de productividad medio del hogar (1,12 a 0,90)", sin_minimo="1 si ese día faltó comida")),
    "ejes": ("Ejes emocionales de la tesis de cada persona al cierre del día (felicidad, seguridad, "
             "esperanza en [−1,1]), su ϕ difuso y su factor de productividad.", dict(
        agente="C<n> (0 si es familiar sin agente de trabajo)", uid="identificador BESA",
        phi="salida del operador difuso de 13 reglas, 0-1", factor="1,12 / 1,06 / 1,00 / 0,90")),
    "energia": ("Contadores de la zona no interconectada al cierre de cada día (opción energia): lo que generó la "
                "planta diésel, a dónde fue y la caja de la empresa.", dict(
        diesel_kwh="generado por la planta", solar_kwh="lo que las casas usaron de sus paneles y baterías",
        casas_kwh="consumo de las casas, de la red y de sus paneles", publico_kwh="alumbrado, bombeo del acueducto, puesto de salud y tienda",
        talleres_kwh="fábricas y aserradero", perdidas_kwh="perdido en las líneas",
        pico_kw="mayor potencia pedida a la planta", servicio_min="minutos con la planta encendida",
        falla_min="minutos de servicio sin planta y con cupo: daño, falta de combustible o nadie la encendió",
        casas_sin_luz="casas que pasaron cuatro horas o más sin luz en horario de servicio", acpm_gal="combustible gastado",
        tanque_gal="combustible al cierre", caja_um="caja de la empresa", facturado_um="facturado ese día",
        pagado_um="pagado ese día", agua_m3="agua entregada por el acueducto", paneles="casas con panel")),
    "medidores": ("Contador de cada casa por día (opción energia).", dict(
        hogar="número del hogar", kwh="consumo de la red", solar_kwh_total="usado de su panel desde que lo tiene",
        sin_luz_min="minutos sin luz en horas de servicio", deuda_um="facturas sin pagar",
        suspendido="1 si le cortaron el servicio")),
    "bienestar": ("Bienestar ampliado por hogar y día (opción bienestarAmplio). No cambia la W de la tesis.", dict(
        hogar="número del hogar", educacion="0-1: asistencia a clase de los menores y destreza de los adultos",
        soberania="0-1: parte de la comida que no vino de fuera ni faltó, promedio de unas cuatro semanas",
        bienestar_amplio="W4 = ¼[Norm(balance)+Norm(salud)+educacion+soberania]")),
    "cosechas": ("Cuentas de cada cosecha (opción cuentasFinca): qué se recogió y qué costó.", dict(
        parcela="P<n>", valor_um="kg por el precio del día", jornales="trabajo puesto en la parcela, pagado o no, en jornales de 8 horas",
        semilla_um="valor de la semilla", insumos_um="abono, fitosanitarios y combustible",
        dias="días entre siembra y cosecha",
        completa="0 si ya estaba sembrada al encender la opción: faltan costos por anotar")),
    "libros": ("Libros de cuentas (opción libros): un renglón por libro y día. No se compara entre días antes y después "
               "de encender escalaReal.", dict(
        libro="de quién es: tienda, alcaldia, vereda:<0|1>, energia, banco, comprador:<n>, garantia (ventas a plazo por "
              "cobrar), anticipos y carrotanque (pagado por adelantado), fondo, negocio:<n>, barrio:<hogar>, junta:<nombre>, obra:<n> o casa:<hogar> (la plata de todas las "
              "personas de la casa y su ahorro para construir)",
        abre_um="saldo al empezar el día", entra_um="entradas del día", sale_um="salidas del día", cierra_um="saldo al cierre",
        sin_anotar_um="cambio de la caja que ningún renglón explica; debe ser 0")),
    "asientos": ("Lo que entró y salió de cada libro por concepto y día (opción libros).", dict(
        libro="igual que en libros", concepto="nombre del movimiento (libros.CONCEPTOS)", entra_um="entradas", sale_um="salidas")),
    "actas": ("Registro civil (opción registroCivil): un renglón por acta. `dia` es cuándo se registró.", dict(
        acta="libro y número: N nacimiento, M matrimonio, S separación, D defunción", tipo="clase de acta",
        personas="identificadores separados por espacio", hogar="casa del hecho", ocurrio="día en que pasó",
        tarde="1 si se registró después del plazo del Decreto 1260 de 1970", declara="quien lo declaró",
        firma="quien ocupaba el cargo de Administración", testigos="si no hubo certificado", soporte="con qué se probó",
        origen="declarada, o reconstruida del historial al encender la opción")),
    "canastas": ("Comida de cada hogar por día: de dónde salió y qué faltó.", dict(
        necesidad_kg="lo que necesitaba", propio_kg="de sus parcelas", comunidad_kg="de la vereda o vecinos",
        sin_stock_kg="faltó porque no había en la tienda", sin_dinero_kg="faltó por falta de dinero",
        despensa_kg="en la despensa al cierre")),
    "patrimonio": ("Riqueza diaria de cada hogar.", dict(
        capital_um="capital productivo", patrimonio_um="patrimonio total",
        racha_dias="días seguidos en la misma situación", concentracion="índice de concentración del pueblo")),
    "movilidad": ("Movilidad social diaria de cada hogar.", dict(
        saldo_neto_persona="saldo por persona", quintil="quintil actual", anterior="quintil anterior",
        dias_bajos="días por debajo del umbral", umbral="umbral de pobreza usado", rural="vive en zona rural")),
    "laboratorio": ("Indicadores diarios del hogar en el laboratorio: tiempo, deudas, servicio de agua.", dict(
        viaje_min="minutos caminando", trabajo_no_pago_min="trabajo doméstico y de cuidado",
        relevo_min="minutos cubiertos por relevos", servicio="tiene agua", tramo="tramo de canal",
        emision_total_um="dinero emitido acumulado (control de magia)")),
    "transacciones": ("Cada compra y venta de la economía.", dict(
        flujo="dirección (compra, venta, importación...)", parte="quién", producto="producto")),
    "mercado": ("Balance diario de cada producto en la tienda.", {}),
    "caja": ("Caja diaria de la tienda.", dict(reserva_dias="días de reserva", margen="margen",
                                                camion_kg="carga del camión")),
    "veredas": ("Balance diario de cada vereda.", dict(canal="canal de venta", votos="votos en la junta")),
    "vida": ("Vida comunitaria diaria del pueblo.", dict(esperando="personas esperando atención")),
    "eventos": ("Eventos del pueblo clásico (pocos).", dict(detalle="JSON")),
    "escenas": ("Fotos del mundo para la reproducción visual (gzip). No sirven para análisis.", {}),
    "cortes": ("Índice de escenas archivadas en `frio`.", {}),
    "interlocutores": ("Índice de quién habló en cada paso (para diálogos archivados).", {}),
    "rep_mapa": ("Reproducción visual: no sirve para análisis.", {}),
    "rep_minuto": ("Reproducción visual: no sirve para análisis.", {}),
    "rep_dia": ("Ocupación de lugares por día.", dict(lugar="lugar", pico="máximo simultáneo",
                                                       personas_min="minutos-persona")),
}

UNITS = {"_um": "UM", "_kg": "kg", "_min": "minutos", "_mm": "mm", "_dias": "días"}


def describe(table, col):
    notes = TABLES.get(table, ("", {}))[1]
    if col in notes:
        return notes[col]
    if col in COMMON:
        return COMMON[col]
    for suffix, unit in UNITS.items():
        if col.endswith(suffix):
            return f"{col[:-len(suffix)].replace('_', ' ')} ({unit})"
    return col.replace("_", " ")


class Reader:
    def __init__(self, path=DB, immutable=None):
        if not os.path.exists(path):
            raise FileNotFoundError(f"No existe el historial {path}")
        if immutable is None:
            immutable = os.getenv("MATUYA_INMUTABLE") == "1"
        self.path = path
        # Una copia que nadie escribe se abre inmutable: no necesita el -shm del WAL.
        flags = "mode=ro&immutable=1" if immutable else "mode=ro"
        self.db = sqlite3.connect(f"file:{path}?{flags}", uri=True, check_same_thread=False)
        self.db.execute("PRAGMA query_only=1")
        self.db.execute("PRAGMA temp_store=MEMORY")  # sin archivos temporales: el contenedor es de solo lectura
        self.db.set_authorizer(self._authorize)
        self._deadline = None
        self.db.set_progress_handler(self._progress, 20_000)

    @staticmethod
    def _authorize(action, *_):
        allowed = {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION, sqlite3.SQLITE_RECURSIVE,
                   sqlite3.SQLITE_PRAGMA}
        return sqlite3.SQLITE_OK if action in allowed else sqlite3.SQLITE_DENY

    def _progress(self):
        return 1 if self._deadline and time.monotonic() > self._deadline else 0

    def query(self, sql, args=(), limit=MAX_ROWS):
        self._deadline = time.monotonic() + TIMEOUT_S
        try:
            cur = self.db.execute(sql, args)
            cols = [c[0] for c in cur.description or []]
            rows = cur.fetchmany(limit + 1)
        except sqlite3.OperationalError as e:
            if "interrupted" in str(e):
                raise ValueError(f"Consulta cancelada: más de {TIMEOUT_S} s. Filtra por dia o usa un índice.")
            raise ValueError(str(e))
        finally:
            self._deadline = None
        out = [dict(zip(cols, r)) for r in rows[:limit]]
        for r in out:
            for k, v in r.items():
                if isinstance(v, bytes):
                    r[k] = f"<{len(v)} bytes>"
        return out, len(rows) > limit

    # --- estructura --------------------------------------------------------
    def tables(self):
        names = [r["name"] for r in self.query(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")[0]]
        out = []
        for n in names:
            cols = [r["name"] for r in self.query(f"PRAGMA table_info({n})")[0]]
            rows = self.query(f"SELECT max(rowid) AS n FROM {n}")[0][0]["n"] or 0
            out.append(dict(tabla=n, descripcion=TABLES.get(n, ("(sin descripción)",))[0], filas_aprox=rows,
                            columnas={c: describe(n, c) for c in cols}))
        return out

    def last_day(self):
        return self.query("SELECT max(dia) AS d FROM horas")[0][0]["d"] or 0

    # --- herramientas ------------------------------------------------------
    def sql(self, consulta, limite=200):
        if not re.match(r"^\s*(select|with)\b", consulta, re.I):
            raise ValueError("Solo SELECT o WITH")
        rows, more = self.query(consulta, limit=min(int(limite), MAX_ROWS))
        return dict(filas=rows, truncado=more)

    def dia(self, dia):
        d = int(dia)
        hora = self.query("SELECT * FROM horas WHERE dia=? ORDER BY minuto DESC LIMIT 1", (d,))[0]
        kinds = self.query("SELECT tipo, count(*) AS n FROM decisiones WHERE dia=? GROUP BY tipo ORDER BY n DESC",
                           (d,))[0]
        notable = self.query(
            "SELECT minuto, tipo, agente, hogar, parcela, detalle, cantidad FROM decisiones WHERE dia=? "
            "AND tipo NOT IN ('cuidado BESA','decisión','diálogo','acuerdo') ORDER BY rowid LIMIT 150", (d,))[0]
        food = self.query("SELECT count(*) AS hogares, sum(necesidad_kg) AS necesidad_kg, "
                          "sum(sin_stock_kg) AS sin_stock_kg, sum(sin_dinero_kg) AS sin_dinero_kg "
                          "FROM canastas WHERE dia=?", (d,))[0]
        return dict(dia=d, indicadores=hora[0] if hora else None, comida=food[0] if food else None,
                    eventos_por_tipo=kinds, eventos_notables=notable,
                    nota="eventos_notables omite cuidado BESA, decisión, diálogo y acuerdo; usa buscar para verlos")

    def persona(self, persona, desde=None, hasta=None, hitos=80):
        uid = str(persona).upper()
        if uid.isdigit():
            uid = "C" + uid
        hasta = int(hasta) if hasta is not None else self.last_day()
        desde = int(desde) if desde is not None else max(0, hasta - 6)
        out = dict(persona=uid, desde=desde, hasta=hasta)
        if uid.startswith("C"):
            n = int(uid[1:])
            out["estado_diario"] = self.query(
                "SELECT dia, hogar, edad, titulos, saldo_um, energia, hambre, cuidado_min, domestico_min, "
                "sueno_min, encuentros_min, max(minuto) AS minuto_cierre FROM personas WHERE agente=? AND dia BETWEEN ? AND ? "
                "GROUP BY dia ORDER BY dia", (n, desde, hasta))[0]
            out["emociones"] = self.query(
                "SELECT dia, emocion, motivo, alegria, estres, max(minuto) AS minuto_cierre FROM emociones WHERE agente=? AND dia BETWEEN ? AND ? "
                "GROUP BY dia ORDER BY dia", (n, desde, hasta))[0]
            days = self.query("SELECT dia, detalle FROM jornadas WHERE agente=? AND dia BETWEEN ? AND ? ORDER BY dia",
                              (n, desde, hasta))[0]
            out["jornadas"] = []
            for r in days:
                j = json.loads(r["detalle"])
                acts = sorted(j.get("actions", {}).items(), key=lambda x: -x[1])[:8]
                peers = sorted(j.get("peers", {}).items(), key=lambda x: -x[1])[:5]
                out["jornadas"].append(dict(dia=r["dia"], acciones_min=dict(acts),
                                            con_quien=dict(("C" + k, v) for k, v in peers),
                                            efectos=j.get("effects"), dinero=j.get("cash")))
            out["eventos"] = self.query(
                "SELECT dia, minuto, tipo, hogar, parcela, detalle, cantidad FROM decisiones WHERE dia BETWEEN ? AND ? "
                "AND agente=? AND tipo NOT IN ('decisión') ORDER BY rowid DESC LIMIT ?",
                (desde, hasta, n, int(hitos)))[0]
        out["hitos"] = self.query(
            "SELECT dia, minuto, tipo, detalle, hogar FROM hitos WHERE persona=? AND dia BETWEEN ? AND ? "
            "ORDER BY paso DESC LIMIT ?", (uid, desde, hasta, int(hitos)))[0]
        return out

    def hogar(self, hogar, desde=None, hasta=None, eventos=80):
        h = int(str(hogar).upper().lstrip("H"))
        hasta = int(hasta) if hasta is not None else self.last_day()
        desde = int(desde) if desde is not None else max(0, hasta - 6)
        last = "GROUP BY dia ORDER BY dia"
        return dict(
            hogar=h, desde=desde, hasta=hasta,
            estado=self.query(f"SELECT *, max(minuto) AS minuto_cierre FROM hogares WHERE hogar=? AND dia BETWEEN ? AND ? {last}", (h, desde, hasta))[0],
            comida=self.query(f"SELECT *, max(minuto) AS minuto_cierre FROM canastas WHERE hogar=? AND dia BETWEEN ? AND ? {last}", (h, desde, hasta))[0],
            patrimonio=self.query(f"SELECT dia, capital_um, patrimonio_um, max(minuto) AS minuto_cierre FROM patrimonio WHERE hogar=? AND dia BETWEEN ? AND ? {last}",
                                  (h, desde, hasta))[0],
            movilidad=self.query(f"SELECT dia, quintil, anterior, deuda, por_cobrar, max(minuto) AS minuto_cierre FROM movilidad WHERE hogar=? AND dia BETWEEN ? AND ? {last}",
                                 (h, desde, hasta))[0],
            miembros=self.query("SELECT DISTINCT agente FROM personas WHERE hogar=? AND dia=?", (h, hasta))[0],
            eventos=self.query(
                "SELECT dia, minuto, tipo, agente, parcela, detalle, cantidad FROM decisiones WHERE dia BETWEEN ? AND ? "
                "AND hogar=? AND tipo NOT IN ('decisión') ORDER BY rowid DESC LIMIT ?", (desde, hasta, h, int(eventos)))[0],
        )

    def buscar(self, texto, desde=None, hasta=None, tipo=None, limite=100):
        hasta = int(hasta) if hasta is not None else self.last_day()
        desde = int(desde) if desde is not None else max(0, hasta - 30)
        sql = ("SELECT dia, minuto, tipo, agente, hogar, parcela, detalle, cantidad FROM decisiones "
               "WHERE dia BETWEEN ? AND ? AND detalle LIKE ?")
        args = [desde, hasta, f"%{texto}%"]
        if tipo:
            sql += " AND tipo=?"
            args.append(tipo)
        rows, more = self.query(sql + " ORDER BY rowid LIMIT ?", (*args, min(int(limite), MAX_ROWS) + 1),
                                limit=min(int(limite), MAX_ROWS))
        return dict(desde=desde, hasta=hasta, filas=rows, truncado=more)

    def tipos(self, desde=None, hasta=None):
        hasta = int(hasta) if hasta is not None else self.last_day()
        desde = int(desde) if desde is not None else max(0, hasta - 6)
        return dict(desde=desde, hasta=hasta, tipos=self.query(
            "SELECT tipo, count(*) AS n, min(detalle) AS ejemplo FROM decisiones WHERE dia BETWEEN ? AND ? "
            "GROUP BY tipo ORDER BY n DESC", (desde, hasta))[0])

    def _traces(self, agente, dia, minuto):
        rows = []
        for (blob,) in self.db.execute(
                "SELECT datos FROM traza_besa WHERE dia=? AND agente=? AND inicio<=? ORDER BY rowid",
                (dia, agente, minuto)):
            rows += json.loads(zlib.decompress(blob))
        if not rows:
            from . import archivo
            for r in archivo.traces(self.db, dia, minuto, agent=agente):
                rows += json.loads(r["datos"])
        return sorted((r for r in rows if r.get("minute", 0) <= minuto), key=lambda r: r.get("tick", 0))

    def por_que(self, agente, dia, minuto=1439, previos=3):
        n = int(str(agente).upper().lstrip("C"))
        d, m = int(dia), int(minuto)
        rows = self._traces(n, d, m)
        if not rows:
            return dict(agente=f"C{n}", dia=d, minuto=m, error="Sin traza para ese agente y día")
        keep = ("minute action task reason rule focus effect emotion trigger choice alternatives runnerUp "
                "winner alternate pre events energy hunger stress joy cash assignment emergency").split()
        last = rows[-int(previos) - 1:]
        perfil = next((r.get("profile") for r in reversed(rows) if r.get("profile")), None)
        familia = next((r.get("family") for r in reversed(rows) if r.get("family")), None)
        return dict(
            agente=f"C{n}", dia=d, minuto=m,
            estados=[{k: r[k] for k in keep if k in r and r[k] not in (None, "", [], {})} for r in last],
            perfil=perfil, hogar=familia,
            opciones_activas=next((r.get("flags") for r in reversed(rows) if r.get("flags")), None),
            como_leer=("winner/alternate son los puntajes de la meta elegida y la siguiente "
                       "(total y sus términos: prioridad, urgencia, deber, vínculo, distancia...). "
                       "pre es el estado antes de decidir. reason y rule dicen qué regla ganó."),
        )

    def diccionario(self):
        parts = ["# Diccionario de datos del historial de Matuya", "",
                 "Generado con `python -m campo.lector diccionario`. Las descripciones están en campo/lector.py.", "",
                 IDS, "", "Columnas comunes: " + "; ".join(f"`{k}`: {v}" for k, v in COMMON.items()), ""]
        for t in self.tables():
            parts += [f"## {t['tabla']}", "", t["descripcion"], "", f"Filas (aprox.): {t['filas_aprox']:,}".replace(",", "."), "",
                      "| Columna | Significado |", "|---|---|"]
            parts += [f"| `{c}` | {d} |" for c, d in t["columnas"].items() if c not in COMMON]
            parts.append("")
        return "\n".join(parts)


TOOLS = [
    dict(name="tablas", description="Lista las tablas del historial con su descripción, columnas y filas aproximadas. "
         "Empieza aquí. " + IDS.replace("\n", " "), inputSchema=dict(type="object", properties={})),
    dict(name="dia", description="Resumen de un día simulado: indicadores, comida, eventos por tipo y eventos notables.",
         inputSchema=dict(type="object", properties=dict(dia=dict(type="integer")), required=["dia"])),
    dict(name="persona", description="Historia de una persona (C<n> o R<n>) en un rango de días (por defecto la última semana): "
         "estado diario, emociones, jornadas, eventos e hitos.",
         inputSchema=dict(type="object", properties=dict(persona=dict(type="string"), desde=dict(type="integer"),
                                                         hasta=dict(type="integer")), required=["persona"])),
    dict(name="hogar", description="Historia de un hogar (H<n> o n): estado, comida, patrimonio, movilidad, miembros y eventos.",
         inputSchema=dict(type="object", properties=dict(hogar=dict(type="string"), desde=dict(type="integer"),
                                                         hasta=dict(type="integer")), required=["hogar"])),
    dict(name="por_que", description="Por qué un agente hizo lo que hizo: últimos estados BESA hasta ese minuto con regla, "
         "motivo, emoción, alternativas y puntajes de la meta ganadora y la siguiente.",
         inputSchema=dict(type="object", properties=dict(agente=dict(type="string"), dia=dict(type="integer"),
                                                         minuto=dict(type="integer")), required=["agente", "dia"])),
    dict(name="buscar", description="Busca texto en la bitácora de eventos (tabla decisiones) en un rango de días "
         "(por defecto los últimos 30). Filtra por tipo si quieres.",
         inputSchema=dict(type="object", properties=dict(texto=dict(type="string"), desde=dict(type="integer"),
                                                         hasta=dict(type="integer"), tipo=dict(type="string"),
                                                         limite=dict(type="integer")), required=["texto"])),
    dict(name="tipos", description="Tipos de evento en un rango de días con su cantidad y un ejemplo.",
         inputSchema=dict(type="object", properties=dict(desde=dict(type="integer"), hasta=dict(type="integer")))),
    dict(name="sql", description="Consulta SQL de solo lectura (SELECT o WITH, SQLite). Filtra siempre por dia: hay tablas "
         "de millones de filas; se cancela a los 25 s y devuelve como máximo 500 filas.",
         inputSchema=dict(type="object", properties=dict(consulta=dict(type="string"), limite=dict(type="integer")),
                          required=["consulta"])),
]


def call(reader, name, args):
    if name == "tablas":
        return reader.tables()
    if name in ("dia", "persona", "hogar", "por_que", "buscar", "tipos", "sql"):
        return getattr(reader, name)(**args)
    raise ValueError(f"Herramienta desconocida: {name}")


def dump(value):
    text = json.dumps(value, ensure_ascii=False, default=str)
    if len(text) > MAX_CHARS:
        text = text[:MAX_CHARS] + f"… [recortado: {len(text)} caracteres; acota el rango o el límite]"
    return text


def serve(reader, stdin=sys.stdin, stdout=sys.stdout):
    """Servidor MCP mínimo por stdio (JSON-RPC 2.0, un mensaje por línea)."""
    def reply(i, result=None, error=None):
        msg = dict(jsonrpc="2.0", id=i)
        msg.update(error=error) if error else msg.update(result=result)
        stdout.write(json.dumps(msg, ensure_ascii=False) + "\n")
        stdout.flush()

    for line in stdin:
        if not line.strip():
            continue
        try:
            m = json.loads(line)
        except json.JSONDecodeError:
            reply(None, error=dict(code=-32700, message="JSON inválido"))
            continue
        i, method, params = m.get("id"), m.get("method"), m.get("params") or {}
        if i is None:
            continue  # notificación
        if method == "initialize":
            reply(i, dict(protocolVersion=params.get("protocolVersion", "2024-11-05"),
                          capabilities=dict(tools={}),
                          serverInfo=dict(name="matuya-historial", version="1"),
                          instructions="Historial de la simulación Matuya, solo lectura. Empieza con `tablas`; "
                                       "usa dia, persona, hogar, por_que y buscar antes que sql."))
        elif method == "tools/list":
            reply(i, dict(tools=TOOLS))
        elif method == "tools/call":
            try:
                out = call(reader, params.get("name"), params.get("arguments") or {})
                reply(i, dict(content=[dict(type="text", text=dump(out))]))
            except Exception as e:  # el error vuelve al modelo, el servidor sigue
                reply(i, dict(content=[dict(type="text", text=f"Error: {e}")], isError=True))
        elif method == "ping":
            reply(i, {})
        else:
            reply(i, error=dict(code=-32601, message=f"Método no soportado: {method}"))


def main(argv):
    path = DB
    if argv[:1] == ["--db"]:
        path, argv = argv[1], argv[2:]
    reader = Reader(path)
    cmd = argv[0] if argv else "mcp"
    if cmd == "mcp":
        serve(reader)
    elif cmd == "diccionario":
        print(reader.diccionario())
    else:
        print(dump(call(reader, cmd, json.loads(argv[1]) if len(argv) > 1 else {})))


if __name__ == "__main__":
    main(sys.argv[1:])
