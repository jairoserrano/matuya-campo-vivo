"""Contrasta acciones del motor con el índice de gestos, sin arrancar BESA.

La lectura opcional de rep_minuto sólo produce agregados por rótulo.
"""

import argparse
import ast
import json
import re
import sqlite3
import subprocess
import zlib
from collections import Counter
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ENGINE = ROOT / "campo"


def java():
    for name in ("Live.java", "Rescue.java"):
        text = (ENGINE / name).read_text(encoding="utf-8")
        # Las comparaciones de tarea ("Regar") no son acciones ("Regando").
        for expr in re.findall(r'\b[rm]\.action\s*=(?!=)([^;]+);', text):
            expr = re.sub(r'\.equals\("[^"]*"\)', "", expr)
            yield from re.findall(r'"([^"]+)"', expr)
        for expr in re.findall(r'\broutine\(m,([^,]+),', text):
            yield from re.findall(r'"([^"]+)"', expr)
        yield from re.findall(r'\bString task = "[^"]+", action = "([^"]+)"', text)


def task_labels(catalogs, name, parents=()):
    """Expande los catálogos de metas, incluidos los de opciones apagadas."""
    if name in parents or not isinstance(catalogs.get(name), ast.Dict):
        raise ValueError(f"Catálogo de acciones inválido o circular: {name}")
    tasks = catalogs[name]
    for key, action in zip(tasks.keys, tasks.values):
        if key is not None and isinstance(action, ast.Constant) and isinstance(action.value, str):
            yield action.value
        elif key is None and isinstance(action, ast.Attribute) and isinstance(action.value, ast.Name):
            yield from task_labels(catalogs, (action.value.id, action.attr), (*parents, name))
        else:
            raise ValueError(f"{name[0]}.py:{action.lineno}: acción desconocida {ast.dump(action)}")


def errands(catalogs):
    # abasto.schedule forma los rótulos a partir del artículo y el proveedor.
    local = ast.literal_eval(catalogs["abasto", "LOCAL"])
    products = catalogs["abasto", "WHAT"].keywords
    shop = {item.arg: item.value for item in catalogs["ferreteria", "ITEMS"].keywords}
    for product in products:
        item, label = product.arg, ast.literal_eval(product.value)
        for place in local.get(item, ()):
            # abasto.schedule: de un aserradero salen tablas, no bloques.
            yield ("Recogiendo tablas en el aserradero" if place == "aserradero" else
                   f"Recogiendo {label} en la {place}")
        if not any(k.arg == "local" and ast.literal_eval(k.value) for k in shop[item].keywords):
            yield f"Recogiendo {label} en la tienda"
        yield f"Llevando {label} a la casa"


def python():
    # Leer los catálogos como sintaxis. No importar el servidor ni ejecutar
    # sus módulos de instalación, pruebas, escritura o recuperación.
    fields = {("oficios", "JOBS"): (-1,), ("bonds", "JOBS"): (0,),
              ("municipal", "SANITATION"): (0,), ("community", "SITES"): (2,),
              ("ritmos", "SITES"): (7, 8)}
    catalogs = {}
    for path in ENGINE.glob("*.py"):
        src = ast.parse(path.read_bytes())
        mod = path.stem
        for entry in src.body:
            if isinstance(entry, ast.Assign) and len(entry.targets) == 1 and isinstance(entry.targets[0], ast.Name):
                catalogs[mod, entry.targets[0].id] = entry.value
                if mod in ("cementerio", "madera", "energia", "linderos") and isinstance(entry.value, ast.Constant):
                    if isinstance(entry.value.value, str) and " " in entry.value.value:
                        yield entry.value.value
        for node in ast.walk(src):
            if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
                key = node.targets[0].id
                value = node.value
                if key in ("ACTION", "SHIFT", "CLEARING", "TEACH") and isinstance(value, ast.Constant):
                    yield value.value
                elif (mod, key) in fields:
                    for group in value.values:
                        if isinstance(group, ast.Tuple):
                            for column in fields[mod, key]:
                                literal = group.elts[column]
                                if isinstance(literal, ast.Constant) and literal.value:
                                    yield literal.value
                elif mod == "households" and key == "JOBS":
                    yield from ast.literal_eval(value)
                elif mod == "households" and key == "FESTS":
                    for row in ast.literal_eval(value):
                        yield row[0]
                elif mod == "bonds" and key == "PATHS":
                    yield from ast.literal_eval(value)
                elif mod == "emergencia" and key == "PROJECTS":
                    for cause in ast.literal_eval(value):
                        yield "Minga de " + cause
                elif mod == "lifecourse" and key == "scores" and isinstance(value, ast.Dict):
                    for mode in value.keys:
                        if mode.value != "Faena habitual":
                            yield mode.value
                elif mod == "faenas" and key in ("LABEL", "CARGO"):
                    for entry in value.keywords:
                        label = ast.literal_eval(entry.value)
                        yield label if key == "LABEL" else f"Llevando {label} a la tienda"
            if isinstance(node, ast.keyword) and node.arg in ("assignment", "outing", "ride"):
                if isinstance(node.value, ast.Constant) and node.value.value not in ("", "Reposo"):
                    yield node.value.value
                if isinstance(node.value, ast.IfExp):
                    for term in [node.value.body, node.value.orelse]:
                        if isinstance(term, ast.Constant):
                            yield term.value
            if mod == "bienestar" and isinstance(node, ast.Return) and isinstance(node.value, ast.Constant):
                if isinstance(node.value.value, str):
                    yield node.value.value
            if mod == "faenas" and isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                if node.func.id == "assign" and isinstance(node.args[1], ast.Constant):
                    yield node.args[1].value
    yield from task_labels(catalogs, ("ebdi", "TASKS"))
    yield from task_labels(catalogs, ("aprendizaje", "ACTIONS"))
    yield from errands(catalogs)
    yield "Llevando tablas a la casa"
    # Rótulos generados desde dos variables en transito y ferreteria.
    for vehicle in ("Bus", "Mototaxi"):
        yield "Conduciendo " + vehicle
        yield "En " + vehicle
    for cargo in ("abono", "compost"):
        yield f"Llevando {cargo} a P1"


def sample(path):
    counts = Counter()
    coordinates = Counter()
    minutes = 0
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("PRAGMA query_only = ON")
        first, last = db.execute("SELECT min(paso), max(paso) FROM rep_minuto").fetchone()
        # Liberar el lector en cada tanda para no mantener el WAL abierto.
        while first is not None and first <= last:
            rows = db.execute("SELECT datos FROM rep_minuto WHERE paso BETWEEN ? AND ?",
                              (first, min(first + 59, last))).fetchall()
            first += 60
            minutes += len(rows)
            for encoded, in rows:
                for row in json.loads(zlib.decompress(encoded))["actors"]:
                    action = row[6]
                    if not action:
                        continue
                    counts[action] += 1
                    if row[4] is not None:
                        coordinates[action] += 1
    print(f"{minutes} minutos, {sum(counts.values())} observaciones, {len(counts)} rótulos")
    return counts, coordinates


def classify(labels):
    js = """
    import {occupation} from './web/ocupaciones.js'
    import {readFileSync} from 'node:fs'
    const labels=JSON.parse(readFileSync(0,'utf8'))
    console.log(JSON.stringify(Object.fromEntries(labels.map(a=>[a,occupation(a)]))))
    """
    result = subprocess.run(["node", "--input-type=module", "-e", js],
                            input=json.dumps(sorted(labels)), text=True,
                            capture_output=True, cwd=ROOT, check=True)
    return json.loads(result.stdout)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--historial", type=Path, help="Ruta local al history.sqlite experimental, de solo lectura")
    cli.add_argument("--detalle", action="store_true", help="Incluir nombres y conteos por rótulo")
    options = cli.parse_args()
    expected = set(java()) | set(python())
    counts, coordinates = sample(options.historial) if options.historial else (Counter(), Counter())
    result = classify(expected | set(counts))
    if options.detalle:
        for action, group in result.items():
            print(action, group, counts[action], coordinates[action], sep="\t")
    missed = [action for action in result if not result[action]]
    if missed:
        raise SystemExit("Acciones sin clasificar\n" + "\n".join(missed))
    print(f"{len(expected)} rótulos de código, {len(result)} en conjunto, {len(set(result.values()))} tratamientos")
