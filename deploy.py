"""Un proceso por mundo y varias conexiones HTTP concurrentes."""

import gzip, json
from pathlib import Path
import os
import signal
import tempfile
import uuid
import time
from campo.metrics import monitor_for
from campo import chronicle
import threading

from flask import Flask, g, jsonify, redirect, request, Response
from waitress import create_server
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.wsgi import wrap_file

from campo.live import World
from campo.history import History, TABLES


COOKIE = "matuya_sesion"
# Sin sesión solo se sirve la página de entrada y lo que necesita para dibujarse.
OPEN = {"/login.html", "/login", "/favicon.ico"}
ADMIN_PAGES = {"/admin.html"}
CLOCK_STOPPED = "Reloj detenido"


def code_build():
    """Huella del código publicado: el visor avisa cuando cambia tras un despliegue."""
    import hashlib
    root = Path(__file__).resolve().parent
    digest = hashlib.sha1()
    # No incluir partidas, historiales ni otros datos variables del servidor.
    paths = [Path(__file__).resolve()]
    for pattern in ("web/*.html", "web/*.js", "web/*.css", "web/*.json", "web/vendor/*.js",
                    "campo/*.py", "campo/*.java", "campo/crops.json", "campo/ecv.json", "campo/series.json"):
        paths.extend(root.glob(pattern))
    for path in sorted(paths):
        digest.update(path.relative_to(root).as_posix().encode())
        digest.update(path.read_bytes())
    return digest.hexdigest()[:12]


def live_lab(lab, viewer=False):
    """Solo el campo 3D pide la versión breve. No modificar el laboratorio."""
    data = {k: v for k, v in lab.items() if k != "socialBook"}
    if viewer:
        # El análisis de vínculos usa la respuesta completa. El panel del
        # campo solo consulta el viaje, las horas, los contactos y la salud.
        data.pop("trust", None)
        data.pop("favors", None)
        if "people" in data:
            fields = ("travel", "hours", "contacts", "ill")
            data["people"] = {
                uid: {k: p[k] for k in fields if k in p}
                for uid, p in data["people"].items()
            }
    return data


def application(world, clock, monitor=None, cuentas=None):
    app = Flask(__name__, static_folder="web", static_url_path="")

    @app.after_request
    def revalidate_code(response):
        # Tras un despliegue el visor recarga: los módulos deben pedirse de nuevo
        # (con ETag la respuesta es un 304 corto si no cambiaron).
        if request.path.endswith((".js", ".css")) and "Cache-Control" not in response.headers:
            response.headers["Cache-Control"] = "no-cache"
        return response
    app.config["MAX_CONTENT_LENGTH"] = 4096
    secure = os.environ.get("CAMPO_COOKIE_SECURE", "1") != "0"

    if cuentas is not None:
        from campo.cuentas import Rechazo, SESSION_SECONDS

        # Apache añade la IP real al final de X-Forwarded-For y el dominio en X-Forwarded-Host.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

        def internal():
            """Petición directa desde el servidor o Docker: lo que pasa por Apache trae X-Forwarded-For."""
            import ipaddress

            try:
                ip = ipaddress.ip_address(request.remote_addr or "")
            except ValueError:
                return False
            return "X-Forwarded-For" not in request.headers and (ip.is_loopback or ip.is_private)

        def wants_page():
            p = request.path
            return request.method == "GET" and (p == "/" or p.endswith(".html"))

        @app.before_request
        def guard():
            p = request.path
            g.usuario = None
            if p == "/healthz" and internal():
                return None
            if request.method not in ("GET", "HEAD"):
                # Defensa contra peticiones entre sitios: encabezado propio y mismo origen.
                origin = request.headers.get("Origin")
                if request.headers.get("X-Campo") != "1" or (
                    origin and origin.split("://", 1)[-1] != request.host
                ):
                    return jsonify(error="Petición rechazada"), 403
            if p in OPEN:
                return None
            s = cuentas.sesion(request.cookies.get(COOKIE))
            if s is None:
                if wants_page():
                    return redirect("/login.html?next=" + request.full_path.rstrip("?")[:300])
                return jsonify(error="Inicia sesión", login=True), 401
            g.usuario = s
            if p in ADMIN_PAGES and s["rol"] != "admin":
                return Response("Solo para administradores", 403, mimetype="text/plain")
            if wants_page() or p.startswith("/history/"):
                cuentas.registrar(s["usuario"], "ver", request.full_path.rstrip("?")[:200], request.remote_addr)
            return None

        def admin_only():
            if g.usuario is None or g.usuario["rol"] != "admin":
                return jsonify(error="Solo un administrador puede cambiar el pueblo"), 403
            return None

        @app.post("/login")
        def login():
            data = request.get_json(silent=True) or {}
            try:
                token = cuentas.entrar(data.get("usuario"), data.get("clave"), request.remote_addr)
            except Rechazo as exc:
                return jsonify(error=str(exc)), 401
            response = jsonify(ok=True)
            response.set_cookie(
                COOKIE, token, max_age=SESSION_SECONDS, secure=secure,
                httponly=True, samesite="Lax", path="/",
            )
            return response

        @app.post("/logout")
        def logout():
            cuentas.salir(request.cookies.get(COOKIE), request.remote_addr)
            response = jsonify(ok=True)
            response.delete_cookie(COOKIE, path="/", secure=secure, httponly=True, samesite="Lax")
            return response

        @app.get("/sesion")
        def sesion():
            return jsonify(g.usuario), 200, {"Cache-Control": "private, no-store"}

        @app.post("/cuenta/visita")
        def tour_seen():
            cuentas.visita_vista(g.usuario["usuario"])
            return jsonify(ok=True)

        @app.after_request
        def no_stale_pages(response):
            # Las páginas dependen de la sesión: el navegador debe revalidarlas.
            if request.path == "/" or request.path.endswith((".html", "sesion.js")):
                response.headers["Cache-Control"] = "no-cache, private"
            return response

        @app.post("/cuenta/clave")
        def password():
            data = request.get_json(silent=True) or {}
            try:
                cuentas.cambiar_clave(g.usuario["usuario"], data.get("actual"), data.get("nueva"), request.remote_addr)
            except Rechazo as exc:
                return jsonify(error=str(exc)), 400
            return jsonify(ok=True)

        @app.get("/admin/usuarios")
        def users():
            return admin_only() or (jsonify(cuentas.usuarios()), 200, {"Cache-Control": "private, no-store"})

        @app.get("/admin/registro")
        def audit():
            return admin_only() or (
                jsonify(cuentas.registro(request.args.get("limite", 200, type=int))),
                200,
                {"Cache-Control": "private, no-store"},
            )

        @app.post("/admin/usuarios")
        def manage():
            denied = admin_only()
            if denied:
                return denied
            data = request.get_json(silent=True) or {}
            por, ip, nombre = g.usuario["usuario"], request.remote_addr, data.get("usuario")
            try:
                match data.get("accion"):
                    case "crear":
                        cuentas.crear(nombre, data.get("clave"), data.get("rol"), por, ip)
                    case "rol":
                        cuentas.cambiar_rol(nombre, data.get("rol"), por, ip)
                    case "activar" | "desactivar":
                        cuentas.activar(nombre, data["accion"] == "activar", por, ip)
                    case "clave":
                        cuentas.fijar_clave(nombre, data.get("clave"), por, ip)
                    case _:
                        raise Rechazo("Acción desconocida")
            except Rechazo as exc:
                return jsonify(error=str(exc)), 400
            return jsonify(cuentas.usuarios())

    @app.get("/")
    def index():
        return redirect("/campo.html")

    @app.get("/policy")
    def policy():
        path = Path("/results/care.jsonl")
        rows = []
        if path.is_file():
            for line in path.read_text().splitlines():
                try:
                    record = json.loads(line)
                except json.JSONDecodeError:
                    continue
                rows.append(
                    dict(
                        seed=record["seed"],
                        steps=record["steps"],
                        effects=record["effects"],
                        spent=record["treatment"]["spent"],
                        start=record["control"]["start"],
                    )
                )
        return jsonify(rows), 200, {"Cache-Control": "private, no-store"}

    @app.get("/metrics")
    def metrics():
        sample = monitor.latest if monitor else None
        if not sample or time.monotonic() - sample["sampled"] > 15:
            return (
                jsonify(error="Sin muestra reciente"),
                503,
                {"Cache-Control": "no-store"},
            )
        return (
            jsonify({k: v for k, v in sample.items() if k != "sampled"}),
            200,
            {"Cache-Control": "private, no-store"},
        )

    @app.get("/parametros")
    def parameters():
        from campo import parametros
        with world.lock:
            w = world.state
            if "lab" not in w:
                return jsonify(error="Este mundo no tiene laboratorio"), 404
            data = parametros.spec(w)
        data["admin"] = cuentas is None or (g.usuario or {}).get("rol") == "admin"
        return jsonify(data), 200, {"Cache-Control": "private, no-store"}

    def live_error():
        # Las pruebas y las reproducciones pueden servir un mundo sin hilo.
        if not world.error and clock is not None and not clock.is_alive():
            return CLOCK_STOPPED
        return world.error

    @app.get("/healthz")
    def health():
        w = world.state
        error = live_error()
        ok = clock is not None and world.bridge.proc.poll() is None and not error
        return jsonify(
            ok=ok,
            farmers=len(w["farmers"]),
            registry=w.get("humanRegistry"),
            tick=w["tick"],
            paused=w["paused"],
            historyError=(
                world.history.error
                or world.history.journal.error
                or world.history.archive.error
            )
            if world.history
            else None,
            error=error,
        ), 200 if ok else 503

    instance = uuid.uuid4().hex
    build = code_build()
    # Una sola versión por representación, compartida por todos los lectores.
    # Solo se construye la que se solicita y nunca se indexa por usuario.
    live_cache = {False: {}, True: {}}

    @app.get("/history/<table>.csv")
    def history(table):
        if table not in TABLES or world.history is None:
            return jsonify(error="Serie no disponible"), 404
        end = request.args.get("hasta", world.state["day"], type=int)
        start = request.args.get("desde", max(1, end - 29), type=int)
        if not 1 <= start <= end <= world.state["day"] or end - start >= 366:
            return jsonify(error="Elige un intervalo de hasta 366 días simulados"), 400
        return Response(
            world.history.export(table, start, end),
            content_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="{table}-{start}-{end}.csv"',
                "Cache-Control": "private, no-store",
            },
        )

    @app.get("/history/<table>.parquet")
    def history_parquet(table):
        # Copia analítica de días cerrados, leída con DuckDB; el intervalo puede abarcar todo el historial.
        from campo import analitica

        if table not in TABLES or world.history is None:
            return jsonify(error="Serie no disponible"), 404
        base = analitica.carpeta(world.history.path)
        last = analitica.cobertura(base).get(table)
        if last is None:
            return jsonify(error="La copia analítica aún no tiene esta tabla"), 404
        end = request.args.get("hasta", last, type=int)
        start = request.args.get("desde", 1, type=int)
        if not 1 <= start <= end:
            return jsonify(error="Intervalo inválido"), 400
        end = min(end, last)
        fd, tmp = tempfile.mkstemp(suffix=".parquet")
        os.close(fd)
        try:
            con = analitica.conectar(base, memoria="512MB", hilos=1)
            con.execute(
                f"COPY (SELECT * FROM {table} WHERE dia BETWEEN ? AND ?) TO '{tmp}' (FORMAT parquet, COMPRESSION zstd)",
                (start, end),
            )
            con.close()
            data = open(tmp, "rb")
        finally:
            os.unlink(tmp)
        return Response(
            wrap_file(request.environ, data),
            content_type="application/vnd.apache.parquet",
            direct_passthrough=True,
            headers={
                "Content-Disposition": f'attachment; filename="{table}-{start}-{end}.parquet"',
                "Cache-Control": "private, no-store",
                "X-Hasta-Dia": str(last),
            },
        )

    @app.get("/biography")
    def biography():
        with world.lock:
            w = world.state
            if not world.history or "lab" not in w:
                return jsonify(error="Diario no disponible"), 404
            try:
                d = int(request.args.get("day", w["day"]))
                t = int(request.args.get("minute", 1439))
                u = int(request.args.get("id", 0))
                h = int(request.args.get("home", 0))
                if not (
                    1 <= d <= w["day"]
                    and 0 <= t < 1440
                    and 0 <= u <= 10000000
                    and 0 <= h <= 10000000
                ):
                    raise ValueError()
            except ValueError:
                return jsonify(error="Consulta inválida"), 400
            data = world.history.journal.report(
                w, d, min(t, w["minute"]) if d == w["day"] else t, u, h
            )
        body = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        headers = {"Cache-Control": "private, no-store", "Vary": "Accept-Encoding"}
        if request.accept_encodings["gzip"]:
            headers["Content-Encoding"] = "gzip"
            body = gzip.compress(body, compresslevel=3)
        return Response(body, mimetype="application/json", headers=headers)

    @app.get("/census")
    @app.get("/frozen")
    def census():
        frozen = request.path == "/frozen"
        try:
            k = int(request.args["tick"]) if "tick" in request.args else None
            if k is not None and not 0 <= k < 2**62 or frozen and k is None:
                raise ValueError
        except ValueError:
            return jsonify(error="Paso inválido"), 400
        with world.lock:
            if not world.history or "lab" not in world.state:
                return jsonify(error="Archivo no disponible"), 404
            archive = world.history.archive
            if k is not None:
                blob = archive.lookup(k)
                if not blob:
                    return jsonify(error="Corte fuera del archivo"), 404
            else:
                data = chronicle.census(world.state)
            if not frozen:
                frames = archive.index()
        if not frozen:
            if k is not None:
                data = chronicle.census(json.loads(gzip.decompress(blob)))
            data["frames"] = frames
            blob = chronicle.pack(data)
        headers = {"Cache-Control": "private, no-store", "Vary": "Accept-Encoding"}
        if request.accept_encodings["gzip"]:
            headers["Content-Encoding"] = "gzip"
        else:
            blob = gzip.decompress(blob)
        return Response(blob, mimetype="application/json", headers=headers)

    @app.get("/replay/example")
    def replay_example():
        example = world.path.with_name("plaza-385.json.gz")
        if not example.is_file():
            return jsonify(error="Ejemplo no instalado"), 404
        data = example.read_bytes()
        headers = {"Cache-Control": "private, no-store", "Vary": "Accept-Encoding"}
        if request.accept_encodings["gzip"]:
            headers["Content-Encoding"] = "gzip"
        else:
            data = gzip.decompress(data)
        return Response(data, mimetype="application/json", headers=headers)

    @app.get("/replay")
    def replay():
        from campo.replay import clip

        headers = {"Cache-Control": "private, no-store", "Vary": "Accept-Encoding"}
        with world.lock:
            store = getattr(world.history, "replay", None)
            if not store:
                return jsonify(error="Registro no disponible"), 404
            now = world.state["tick"]
            if not request.args:
                catalog = store.index(now)
                catalog["example"] = hasattr(world,"path") and world.path.with_name("plaza-385.json.gz").is_file()
                return jsonify(catalog), 200, headers
            try:
                start, end = (int(request.args[k]) for k in ("start", "end"))
                if not 0 <= start <= end <= now or end-start > 120:
                    raise ValueError
            except (ValueError, KeyError):
                return jsonify(error="Intervalo inválido, máximo 121 minutos"), 400
            recording = store.read(start, end)
        if not recording:
            return jsonify(error="Hay minutos sin registro en este intervalo"), 404
        raw = clip(recording)
        if request.accept_encodings["gzip"]:
            raw = gzip.compress(raw, compresslevel=2, mtime=0)
            headers["Content-Encoding"] = "gzip"
        return Response(raw, mimetype="application/json", headers=headers)

    @app.get("/study")
    def study():
        from campo.estudio import study as report
        uid = request.args.get("uid","")
        k = request.args.get("tick", "")
        if k and (not k.isascii() or not k.isdigit() or len(k)>16):
            return jsonify(error="Paso inválido"),400
        with world.lock:
            if not world.history or "lab" not in world.state:
                return jsonify(error="Archivo no disponible"),404
            archive = world.history.archive
            blob = archive.lookup(int(k)) if k else None
            if k and not blob:
                return jsonify(error="Corte no disponible"),404
        old = json.loads(gzip.decompress(blob)) if blob else None
        with world.lock:
            try:
                data = report(old or world.state,uid,world.history)
            except KeyError as exc:
                if exc.args != (uid,):
                    raise
                return jsonify(error="Persona ausente en este corte"),404
            data["frames"]=archive.index()
            data["coldDays"]=[r[0] for r in archive.db.execute("SELECT DISTINCT dia FROM cortes")]
            if not k and hasattr(world,"performance"):data["performance"]=world.performance()
            raw=json.dumps(data,ensure_ascii=False,separators=(",",":")).encode()
        headers={"Cache-Control":"private, no-store","Vary":"Accept-Encoding"}
        if request.accept_encodings["gzip"]:
            raw=gzip.compress(raw,compresslevel=2)
            headers["Content-Encoding"]="gzip"
        return Response(raw,mimetype="application/json",headers=headers)

    @app.get("/porque")
    def porque():
        from campo.porque import explain
        with world.lock:
            if "lab" not in world.state:
                return jsonify(error="Sin datos"), 404
            try:
                data = explain(world.state, request.args.get("uid", ""))
            except KeyError:
                return jsonify(error="Persona ausente"), 404
            return jsonify(data), 200, {"Cache-Control": "private, no-store"}

    @app.get("/libros")
    def libros():
        from campo.libros import report
        with world.lock:
            try:
                data = report(world.state, request.args.get("libro"))
            except KeyError:
                return jsonify(error="Ese libro no existe"), 404
            return jsonify(data), 200, {"Cache-Control": "private, no-store"}

    @app.get("/civil")
    def civil():
        from campo.civil import brief, report
        with world.lock:
            return jsonify((brief if request.args.get("breve") else report)(world.state)), 200, {"Cache-Control": "private, no-store"}

    @app.get("/dialogues")
    @app.get("/milestones")
    def milestones():
        uid = request.args.get("uid", "")
        k = request.args.get("tick", type=int)
        if (
            not uid
            or len(uid) > 20
            or uid[0] not in "RC"
            or not uid[1:].isdigit()
            or k is None
            or not 0 <= k < 2**62
        ):
            return jsonify(error="Consulta inválida"), 400
        with world.lock:
            if not world.history:
                return jsonify(error="Sin archivo"), 404
            return (
                jsonify(
                    (
                        world.history.archive.dialogues
                        if request.path == "/dialogues"
                        else world.history.archive.milestones
                    )(uid, min(k, world.state["tick"]))
                ),
                200,
                {"Cache-Control": "private, no-store"},
            )

    @app.route("/live", methods=["GET", "POST"])
    def live():
        command = None
        if request.method == "POST":
            if request.headers.get("X-Campo") != "1":
                return jsonify(error="Falta X-Campo"), 403
            if cuentas is not None:
                denied = admin_only()
                if denied:
                    return denied
            command = request.get_json(silent=True)
            if not isinstance(command, dict):
                return jsonify(error="Comando inválido"), 400
            if cuentas is not None:
                cuentas.registrar(g.usuario["usuario"], "cambio", json.dumps(command, ensure_ascii=False)[:300], request.remote_addr)
        try:
            with world.lock:
                if command is not None:
                    world.request(command, user=g.usuario["usuario"] if cuentas is not None else None)
                # Si termina el reloj, el último paso no cambia. Invalidar el
                # 204 para que el visor pueda mostrar el fallo de inmediato.
                error = live_error()
                status = 2 if error == CLOCK_STOPPED else int(bool(error))
                tag = f"{instance}-{world.state['tick']}-{world.revision}-{status}"
                viewer = request.headers.get("X-Matuya-Visor") == "campo-v1"
                cache = live_cache[viewer]
                if viewer:
                    tag += "-campo-v1"
                if command is None and request.headers.get("X-Matuya-Version") == tag:
                    return Response(
                        status=204,
                        headers={"Cache-Control": "private, no-store", "X-Matuya-Build": build},
                    )
                if cache.get("tag") != tag:
                    # La memoria individual se consulta bajo demanda en /census.
                    # Los libros y las actas también: /libros y /civil.
                    state = {k: v for k, v in world.state.items() if k not in ("libros", "civil")}
                    if viewer and "lab" in state:
                        # Lo que no se dibuja viaja resumido.
                        from campo import finca, hato, linderos, madera
                        brief = dict(madera=madera.summary(state)) if "madera" in state else {}
                        if "finca" in state:
                            brief["finca"] = finca.report(state)
                        if hato.enabled(state):
                            brief["hato"] = hato.summary(state)
                        if "linderos" in state:
                            brief["linderos"] = dict(linderos.summary(state), inside=state["linderos"]["inside"])
                        state = dict(state, **brief)
                    if "lab" in state:
                        steps = getattr(world, "walks" if viewer else "steps", [])
                        state = dict(
                            state,
                            steps=steps,
                            lab=live_lab(state["lab"], viewer),
                        )
                        if viewer and steps:
                            rides = getattr(world, "mounts", [])
                            if len(rides) > 1 or (rides and any(rides[0][1:])):
                                state["mounts"] = rides
                    data = jsonify(
                        dict(
                            state,
                            error=error,
                            capacity=world.capacity,
                            farmers=[
                                {
                                    k: v
                                    for k, v in f.items()
                                    if k not in ("last", "seen", "winner", "alternate")
                                }
                                for f in world.state["farmers"]
                            ],
                        )
                    ).data
                    cache.update(
                        tag=tag, raw=data, gz=gzip.compress(data, compresslevel=1)
                    )
                compressed = bool(request.accept_encodings["gzip"])
                response = Response(
                    cache["gz" if compressed else "raw"], mimetype="application/json"
                )
            response.headers["X-Matuya-Version"] = tag
            response.headers["X-Matuya-Build"] = build
            response.vary.add("X-Matuya-Visor")
            response.headers["Cache-Control"] = "private, no-store"
            response.vary.add("Accept-Encoding")
            if compressed:
                response.headers["Content-Encoding"] = "gzip"
        except (ValueError, KeyError, TypeError) as exc:
            return jsonify(error=str(exc)), 400
        return response

    return app


def main():
    world = World(
        realism=os.getenv("CAMPO_REALISM", "0") == "1",
        expand=os.getenv("CAMPO_EXPAND") == "300",
        regional=os.getenv("CAMPO_REGION", "1") == "1",
        population=int(os.environ.get("CAMPO_POPULATION", "50")),
    )
    if "rural" in world.state:
        world.history = History(world.path.with_name("history.sqlite"))
        world.history.save(world.state, "inicio", world.state)
    clock = threading.Thread(target=world.run, daemon=True)
    monitor = monitor_for(world)
    cuentas = None
    if os.getenv("CAMPO_AUTH") == "1":
        from campo.cuentas import Cuentas

        cuentas = Cuentas()
        if not cuentas.hay_usuarios():
            print("Sin cuentas: crea un administrador con python -m campo.cuentas crear <usuario> admin", flush=True)
    server = create_server(
        application(world, clock, monitor, cuentas),
        host="0.0.0.0",
        port=8080,
        threads=4,
        max_request_body_size=8192,
        # El puerto solo escucha en 127.0.0.1 y lo usa Apache: conservar X-Forwarded-* para ProxyFix.
        clear_untrusted_proxy_headers=False,
    )

    def terminate(*_):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, terminate)

    def supervise():
        clock.join()
        if not world.stop.is_set():
            os.kill(os.getpid(), signal.SIGTERM)

    try:
        world.save()
        clock.start()
        if monitor is not None:
            monitor.start()
        threading.Thread(target=supervise, daemon=True).start()
        server.run()
    finally:
        world.close()


if __name__ == "__main__":
    main()
