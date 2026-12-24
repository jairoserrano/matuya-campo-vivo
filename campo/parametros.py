"""Parámetros ajustables del modelo y su fundamento.

El registro se arma leyendo el código: toda constante de módulo en MAYÚSCULAS cuyo valor
es un número o un sí/no literal (o una operación entre literales, como 56 * 60) entra
al panel con el comentario de su línea como explicación. Así una constante nueva aparece
sola, y su fuente queda donde se decide: en el comentario.

Fuente, según el comentario:
- tesis: viene de WellProdSim (clase, tarea o clave de wpsConfig.properties);
- norma: viene de una ley o sentencia;
- especificación: sale de una sección de docs/ (especificación del modelo);
- modelador (M): la decidió el modelador;
- delegación (D): la propuso el asistente; espera fuente del modelador;
- pendiente: decisión que el modelador aún no ha tomado;
- sin anotar: el código no dice de dónde sale.

Los cambios viajan con el mundo (w["lab"]["params"]) y se aplican al módulo al
cargar la partida y al empezar cada minuto. Solo se guardan los valores distintos del
código; quitar uno devuelve el valor del código.
"""

import ast
import importlib
import math
import re
from pathlib import Path

from .evidence import event

# Módulos del modelo. Fuera quedan cuentas, servidor, historial y visor.
MODULES = (
    "agro", "clima", "plagas", "credito", "choques", "preparacion", "adjudicacion", "baldios",
    "via", "selva", "peligros", "livelihoods", "land", "estates", "society", "granja",
    "semillas", "ferreteria", "fabricas", "abasto", "circulacion", "externo", "banco", "faenas",
    "gobierno", "auxilio", "vivienda", "empresas", "emociones", "indices", "poblacion",
    "recursos", "plaza", "tendero", "viajes", "salud", "siembra", "respuesta", "paradero", "metasbdi", "perturbaciones", "capacitacion",
    "cementerio", "madera", "energia", "piramide", "cultivos", "hato", "linderos", "aperos", "amplio", "finca", "escala", "civil", "allegados",
)
SKIP = {"EPS"}  # tolerancias numéricas, no son del modelo
SKIP_PREFIX = ("KEEP_",)  # cuánto historial se guarda: no cambia la simulación

_registry = None
_applied = {}


def _literal(node):
    if isinstance(node, ast.Constant):
        return type(node.value) in (int, float, bool)
    if isinstance(node, ast.UnaryOp):
        return _literal(node.operand)
    if isinstance(node, ast.BinOp):
        return _literal(node.left) and _literal(node.right)
    return False


def origin(note):
    n = note.lower()
    if "pendiente" in n:
        return "pendiente"
    if re.search(r"(^|[(\s,])M([):,]|$)", note):
        return "modelador"
    if re.search(r"(^|[(\s,])D([):,]|$)", note):
        return "delegación"
    if "ley " in n or "sentencia" in n or "decreto" in n:
        return "norma"
    if any(s in n for s in ("tesis", "wellprodsim", "wpsconfig", "task", "pfagent")):
        return "tesis"
    if "sección" in n:
        return "especificación"
    return "sin anotar"


def registry():
    global _registry
    if _registry is not None:
        return _registry
    out = {}
    base = Path(__file__).parent
    for name in MODULES:
        path = base / f"{name}.py"
        if not path.exists():
            continue
        lines = path.read_text().splitlines()
        tree = ast.parse("\n".join(lines))
        doc = (ast.get_docstring(tree) or "").split("\n")[0]
        module = importlib.import_module(f"campo.{name}")
        for node in tree.body:
            if not (isinstance(node, ast.Assign) and len(node.targets) == 1
                    and isinstance(node.targets[0], ast.Name) and _literal(node.value)):
                continue
            attr = node.targets[0].id
            if not attr.isupper() or attr in SKIP or attr.startswith(SKIP_PREFIX):
                continue
            line = lines[node.lineno - 1]
            note = line.split("#", 1)[1].strip() if "#" in line else ""
            default = getattr(module, attr)
            out[f"{name}.{attr}"] = dict(
                key=f"{name}.{attr}", module=name, attr=attr, default=default,
                kind="bool" if type(default) is bool else type(default).__name__,
                note=note, origin=origin(note), about=doc,
            )
    _registry = out
    return out


def overrides(w):
    return w.get("lab", {}).get("params", {})


def value(w, key):
    r = registry()[key]
    return overrides(w).get(key, r["default"])


def apply(w):
    """Pone en cada módulo el valor de esta partida; devuelve al código lo que ya no cambia."""
    global _applied
    ov = overrides(w)
    if not ov and not _applied:
        return
    reg = registry()
    for key in set(ov) | set(_applied):
        r = reg.get(key)
        if r is None:
            continue
        module = importlib.import_module(f"campo.{r['module']}")
        target = ov.get(key, r["default"])
        if getattr(module, r["attr"]) != target:
            setattr(module, r["attr"], target)
    _applied = dict(ov)


def check(r, v):
    if r["kind"] == "bool":
        if type(v) is not bool:
            raise ValueError("Se espera sí o no")
        return v
    if type(v) not in (int, float) or isinstance(v, bool) or not math.isfinite(v):
        raise ValueError("Se espera un número")
    if r["kind"] == "int":
        if v != int(v):
            raise ValueError("Se espera un entero")
        v = int(v)
    else:
        v = float(v)
    if r["default"] >= 0 and v < 0:
        raise ValueError("No puede ser negativo")
    return v


def configure(w, key, v):
    reg = registry()
    if not isinstance(key, str) or key not in reg:
        raise ValueError("Parámetro desconocido")
    r = reg[key]
    ov = w["lab"].setdefault("params", {})
    if v is None or v == r["default"] and type(v) is type(r["default"]):
        ov.pop(key, None)
        text = f"{key} vuelve al valor del código ({r['default']})"
    else:
        ov[key] = check(r, v)
        text = f"{key} → {ov[key]} (código: {r['default']})"
    apply(w)
    event(w, "parámetro", text)


def spec(w):
    ov = overrides(w)
    flags = w.get("lab", {}).get("flags", {})
    return dict(
        params=[dict(r, value=ov.get(k, r["default"]), changed=k in ov) for k, r in registry().items()],
        flags=flags,
    )
