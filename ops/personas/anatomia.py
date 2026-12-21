"""Generador offline de MakeHuman. Sólo se exportan rostros y manos en metros."""

import gzip
import hashlib
import json
from pathlib import Path
import struct
import sys

import addon_utils
import bpy
from mathutils.bvhtree import BVHTree
import numpy as np

tmp, url, digest = sys.argv[sys.argv.index("--") + 1:]
directory = Path(tmp)
mpfb = addon_utils.enable("bl_ext.user_default.mpfb", default_set=True, persistent=False)
if not mpfb or mpfb.VERSION != (2, 0, 18):
    raise RuntimeError("No se pudo activar MPFB 2.0.18 en el perfil temporal")
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

data = Path(mpfb.__file__).parent / "data"
sources = {}
credits = "MakeHuman Community, Data Collection AB, Joel Palmius, Jonas Hauquier"
license_url = "https://github.com/makehumancommunity/mpfb2/blob/d0a32e57a7f915cb2f2b95410e2117648c7bbb7e/LICENSE.md"
manifest = []


def record(source):
    sources[source] = hashlib.sha256((data / source).read_bytes()).hexdigest()


def sample(gender=.5, age=.5, *, topology=False):
    macros = TargetService.get_default_macro_info_dict()
    macros.update(gender=gender, age=age)
    human = HumanService.create_human(mask_helpers=False, extra_vertex_groups=True,
                                      feet_on_ground=False, scale=.1, macro_detail_dict=macros)
    for target_name in TargetService.get_current_macro_targets(human):
        name = target_name.removeprefix("macrodetail-")
        record(f"targets/macrodetails/{name}.target.gz")
    evaluated = human.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.data
    xyz = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get('co', xyz)
    xyz = xyz.reshape((-1, 3)).astype(float)
    if topology:
        for group in human.vertex_groups:
            name = group.name
            if name in ("body", "lips", "ears", "fingernails") or name.startswith("joint-l-"):
                groups[name] = np.array([v.index for v in human.data.vertices
                                         if any(item.group == group.index for item in v.groups)])
        mesh.calc_loop_triangles()
        triangles.extend(tuple(t.vertices) for t in mesh.loop_triangles)
    bpy.data.objects.remove(human, do_unlink=True)
    return xyz


def target(name):
    source = "targets/" + name + ".target.gz"
    record(source)
    with gzip.open(data / source) as f:
        rows = np.loadtxt(f)
    delta = np.zeros_like(base)
    # Los targets de MakeHuman usan decímetros y el eje vertical Y.
    delta[rows[:, 0].astype(int)] = rows[:, (1, 3, 2)] * [.1, -.1, .1]
    return delta


def expression(name):
    # Mismo peso para las tres bases de MPFB, igual que en los macros.
    return sum(target(f"expression/units/{group}/{name}")
               for group in ("african", "asian", "caucasian")) / 3


def landmark(points, name):
    return points[groups["joint-l-" + name]].mean(0)


def selection(mask):
    keep = np.zeros(len(base), bool)
    keep[groups["body"]] = True
    keep &= mask
    faces = all_faces[keep[all_faces].all(1)]
    used, indices = np.unique(faces.reshape(-1), return_inverse=True)
    return used, indices.reshape(-1, 3)


def simplify(points, faces, ratio, preserve=None):
    """Decimar una sola vez y proyectar las mismas coordenadas en cada expresión."""
    mesh = bpy.data.meshes.new("superficie")
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    mesh.update()
    obj = bpy.data.objects.new("muestra", mesh)
    bpy.context.collection.objects.link(obj)
    modifier = obj.modifiers.new("proyectar", 'DECIMATE')
    modifier.ratio = ratio
    modifier.use_collapse_triangulate = True
    if preserve is not None:
        # Evitar que una reducción agresiva cierre los párpados y labios.
        group = obj.vertex_groups.new(name="detalle")
        group.add(np.flatnonzero(preserve).tolist(), 1, "REPLACE")
        modifier.vertex_group = group.name
        modifier.invert_vertex_group = True
        modifier.vertex_group_factor = 1.25
    reduced = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    reduced.calc_loop_triangles()
    result = np.array([t.vertices[:] for t in reduced.loop_triangles], int)
    vertices = [tuple(v.co) for v in reduced.vertices]
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    return result, projection(points, faces, vertices)


def projection(points, faces, vertices):
    tree = BVHTree.FromPolygons(points.tolist(), faces.tolist(), all_triangles=True)
    projected, closest = [], []
    for v in vertices:
        p, _, index, _ = tree.find_nearest(v)
        closest.append(faces[index])
        projected.append(tuple(p))
    ids = np.array(closest)
    a, b, c = points[ids].transpose(1, 0, 2)
    d, u, v = np.array(projected) - a, b - a, c - a
    cross = np.cross(u, v)
    normal = cross / np.maximum((cross * cross).sum(1, keepdims=True), 1e-22)
    wb = (np.cross(d, v) * normal).sum(1)
    wc = (np.cross(u, d) * normal).sum(1)
    weights = np.stack([1 - wb - wc, wb, wc], axis=1)[:, :, None]
    return lambda values: (values[ids] * weights).sum(1)


# GLB 2.0. No extensiones, atlas externos, nodos de Blender ni recursos auxiliares.
# Los vértices y sus desplazamientos se cuantizan a 10 µm para facilitar gzip.
glb = {
    "asset": {"version": "2.0", "generator": "Matuya | Blender " + bpy.app.version_string + " + MPFB 2.0.18",
              "copyright": credits + " | CC0-1.0"},
    "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [],
    "bufferViews": [], "accessors": [],
}
binary = bytearray()


def accessor(values, kind="VEC3", *, color=False):
    while len(binary) % 4:
        binary.append(0)
    if color:
        array = np.round(np.clip(values, 0, 1) * 255).astype("u1")
    elif kind == "SCALAR":
        array = values.flatten().astype("<u2")
    else:
        array = np.round(values[:, (0, 2, 1)] * [1, 1, -1], 5).astype("<f4")
    acc = dict(type=kind, componentType=5121 if color else 5123 if kind == "SCALAR" else 5126,
               bufferView=len(glb["bufferViews"]), count=len(array))
    if color:
        acc["normalized"] = True
    elif kind == "VEC3":
        acc.update(min=array.min(0).tolist(), max=array.max(0).tolist())
    glb["bufferViews"].append(dict(buffer=0, byteOffset=len(binary), byteLength=array.nbytes,
                                   target=34963 if kind == "SCALAR" else 34962))
    binary.extend(array.tobytes())
    glb["accessors"].append(acc)
    return len(glb["accessors"]) - 1


def neckline(vertices, faces, colors, targets):
    # Cerrar el contorno del corte hacia dentro del cuello. Conserva el
    # mentón original y evita que se vea el fondo al inclinar la cabeza.
    edges = {(t[i], t[(i+1) % 3]) for t in faces for i in range(3)}
    border = sorted((a, b) for a, b in edges if (b, a) not in edges and vertices[a, 2] < -.073)
    ring = sorted({i for edge in border for i in edge})
    first = len(vertices)
    ref = {old: first+i for i, old in enumerate(ring)}
    positions = vertices[ring] * [.63, .5, .33] + [0, .012, -.081]
    triangles = []
    for a, b in border:
        triangles.extend(((b, a, ref[a]), (b, ref[a], ref[b])))
    colors = np.vstack([colors, colors[ring] * [.89, .89, .89, 1]])
    shapes = [np.vstack([d, d[ring] * .37]) for d in targets]
    return np.vstack([vertices, positions]), np.vstack([faces, triangles]), colors, shapes


def brows(vertices, faces, colors, targets):
    # Las cejas nacen sobre la frente y se afinan en la sien. Los mismos
    # pesos baricéntricos las unen al rostro durante un gesto.
    tree = BVHTree.FromPolygons(vertices.tolist(), faces.tolist(), all_triangles=True)
    strands, tris, tint = [], [], []
    for side in (-1, 1):
        for i, t in enumerate(np.linspace(0, 1, 14)):
            arc = np.sin(t * np.pi)
            width = .00023 + .0026 * (np.sin(t ** .58 * np.pi) ** .66)
            for edge in (-1, 1):
                x = side * (.011 + t * .039)
                z = .015 + .0062 * arc - .0016 * t + width * edge
                hit, _, _, _ = tree.ray_cast((x, -.18, z), (0, 1, 0))
                strands.append(tuple(hit))
                tint.append([.14 + .14*t, .18 + .18*t, .21 + .19*t, 1])
            if i:
                start = len(vertices) + len(strands) - 4
                for tri in ((0, 2, 1), (1, 2, 3)):
                    tris.append([start + j for j in (tri if side > 0 else tri[::-1])])
    interpolate = projection(vertices, faces, strands)
    shapes = [np.vstack([d, interpolate(d)]) for d in targets]
    strand_vertices = np.array(strands) - [0, .00072, 0]
    return (np.vstack([vertices, strand_vertices]), np.vstack([faces, tris]),
            np.vstack([colors, tint]), shapes)


def export(name, points, faces, colors, shapes, ratio, preserve=None):
    ids, interpolate = simplify(points, faces, ratio, preserve)
    vertices = interpolate(points)
    colors = interpolate(colors)
    targets = [interpolate(delta) for delta in shapes.values()]
    if name.startswith("Rostro"):
        vertices, ids, colors, targets = neckline(vertices, ids, colors, targets)
        vertices, ids, colors, targets = brows(vertices, ids, colors, targets)
    attributes = {"POSITION": accessor(vertices), "COLOR_0": accessor(colors, "VEC4", color=True)}
    targets = [{"POSITION": accessor(delta)} for delta in targets]
    primitive = dict(attributes=attributes, indices=accessor(ids, "SCALAR"), targets=targets)
    glb["scenes"][0]["nodes"].append(len(glb["nodes"]))
    glb["nodes"].append(dict(name=name, mesh=len(glb["meshes"])))
    glb["meshes"].append(dict(name=name, primitives=[primitive], extras=dict(targetNames=list(shapes))))
    manifest.append(dict(mesh=name, triangles=len(ids), vertices=len(vertices),
                         dimensionsM=np.ptp(vertices, axis=0).round(5).tolist(), targets=list(shapes)))


def head():
    x, y, z = base.T
    # Conservar el mentón. El corte de la nuca se solapa con el cuello del esqueleto.
    use, faces = selection(z > .623 + .31 * np.maximum(0, y + .08))

    def aligned(points):
        eye = landmark(points, "eye")
        result = points[use] - [0, eye[1], eye[2]]
        # El centro de las órbitas coincide entre variantes. El tamaño por edad
        # lo dan el esqueleto y la estatura del visor, no los metros de MPFB.
        result *= [.029 / eye[0], .166 / result[:, 1].max(), .106 / result[:, 2].max()]
        result[:, 1] -= .07
        return result

    points = aligned(base)
    # Los motores que no leen morphs pueden consumir la superficie neutra.
    shapes = {key: aligned(sample(g, a)) - points for key, g, a in (
        ("femenino", .04, .47), ("masculino", .96, .47),
        ("infancia", .5, .055), ("escolar", .5, .22),
        ("madurez", .5, .94))}
    detail = (target("head/head-square") * .39 + target("chin/chin-width-incr") * .30
              + target("nose/nose-scale-horiz-incr") * .48 + target("mouth/mouth-scale-horiz-incr") * .34
              + target("nose/nose-point-down") * .23 + target("head/head-fat-incr") * .29)
    shapes["rasgos"] = detail[use]
    shapes["parpadeo"] = (expression("eye-left-closure") + expression("eye-right-closure"))[use]
    shapes["sonrisa"] = (.54 * expression("mouth-corner-puller") + .24 * target("mouth/mouth-angles-up")
                         + .18 * (expression("eyebrows-left-up") + expression("eyebrows-right-up")))[use]
    shapes["habla"] = (.38 * expression("mouth-open") + .32 * expression("mouth-parling"))[use]

    x, y, z = points.T
    lip = np.isin(use, groups["lips"])
    ear = np.isin(use, groups["ears"])
    # Tintes de oclusión y rubor multiplicados por el tono de piel individual.
    eye = np.hypot(np.abs(x) - .029, z * 1.55)
    cheek = np.exp(-((np.abs(x) - .04) / .025) ** 2 - ((z + .027) / .021) ** 2)
    socket = np.clip(1 - eye / .026, 0, 1) * (y < -.062)
    shadow = (1 - .57 * socket) * (1 - .17 * ear)
    vermilion = lip * np.clip(2 * (1 - (x/.022) ** 2 - ((z+.0665)/.011) ** 2), 0, 1)
    seam = np.exp(-((z + .0665) / .0025) ** 2)
    recess = np.clip((.099 - .010 * (x / .022) ** 2 + y) / .004, 0, 1)
    shadow *= 1 - vermilion * (.08 + .28 * seam + .54 * recess)
    nostril = (np.abs(x) < .013) & (z > -.05) & (z < -.028)
    shadow *= np.where(nostril, np.clip((-.084 - y) / .021, .16, 1), 1)
    colors = np.stack([shadow, shadow * (1 - .12 * cheek - .34 * vermilion),
                       shadow * (1 - .09 * cheek - .18 * vermilion), np.ones(len(points))], axis=1)
    preserve = (y < -.073) & ((eye < .018) | lip)
    export("Rostro", points, faces, colors, shapes, .44, preserve)
    export("RostroMedio", points, faces, colors, shapes, .086)


def hand():
    # Marco local de la muñeca izquierda. Pulgar hacia delante, dorso hacia +X.
    origin = landmark(base, "hand")
    z = origin - landmark(base, "finger-3-1")
    z /= np.linalg.norm(z)
    y = landmark(base, "finger-5-1") - landmark(base, "finger-2-1")
    x = np.cross(y, z)
    x /= np.linalg.norm(x)
    p = (base - origin) @ np.array([x, np.cross(z, x), z]).T
    use, faces = selection((p[:, 2] < .019) & (np.linalg.norm(p[:, :2], axis=1) < .103))
    points = p[use]
    x, y, z = points.T

    # Cierre progresivo alrededor de una empuñadura. La falange proximal
    # comienza la flexión. La punta se acerca a la palma sin estirar el brazo.
    thumb = (x < -.023) & (y < -.04) & (z > -.104)
    reach = np.maximum(0, -.086 - z)
    theta = np.clip(reach / .089, 0, 1) * 2.96
    curl = np.minimum(1, reach / .025)
    radius = .031
    pinch = np.clip((-z - .03) / .065, 0, 1)
    grip = points.copy()
    radial = x + .002 + reach * .365
    grip[:, 0] += np.where(thumb, .012 * pinch,
                           curl * (-.004 - radius * (1 - np.cos(theta)) + radial * np.cos(theta) - x))
    grip[:, 1] += np.where(thumb, .045 * pinch, -.19 * curl * y)
    grip[:, 2] += np.where(thumb, .005 * pinch, curl * (reach - (radius + radial) * np.sin(theta)))
    nails = np.isin(use, groups["fingernails"])
    colors = np.stack([np.ones(len(x)), .88 + .1 * nails, .85 + .15 * nails, np.ones(len(x))], axis=1)
    export("Mano", points, faces, colors, {"agarre": grip - points}, .31)
    export("ManoMedia", points, faces, colors, {"agarre": grip - points}, .082)


def write():
    while len(binary) % 4:
        binary.append(0)
    glb["buffers"] = [{"byteLength": len(binary)}]
    description = json.dumps(glb, separators=(",", ":")).encode()
    description += b" " * (-len(description) % 4)
    result = (struct.pack("<4sII", b"glTF", 2, 28 + len(description) + len(binary))
              + struct.pack("<I4s", len(description), b"JSON") + description
              + struct.pack("<I4s", len(binary), b"BIN\0") + binary)
    (directory / "rostros.glb").write_bytes(result)
    entry = dict(id="personas/rostros", path="assets/personas/rostros.glb", type="glb",
                 sha256=hashlib.sha256(result).hexdigest(), bytes=len(result), date="2026-12-21",
                 source="MakeHuman basemesh + macros y targets de MPFB 2.0.18", author=credits,
                 url=url, sourceSha256=digest, license="CC0-1.0", licenseUrl=license_url,
                 redistribution="Datos básicos de MPFB bajo CC0, apartados C y D. No se redistribuye la extensión.",
                 generator=glb["asset"]["generator"], inputs=sources,
                 dimensionsM=manifest[0]["dimensionsM"], triangles=sum(row["triangles"] for row in manifest),
                 materials=[], textures=[], lod=manifest,
                 transforms=["Recorte de rostro y mano", "Retopología por colapso y proyección baricéntrica",
                             "Anclaje ocular y de muñeca", "Color de vértice y flexión de dedos",
                             "GLB 2.0 Y arriba en metros. El visor vuelve a Z arriba"])
    (directory / "catalogo.json").write_text(json.dumps(dict(version=1, assets=[entry]),
                                                       ensure_ascii=False, indent=2) + "\n")
    print(entry["sha256"], entry["bytes"], manifest)


record("3dobjs/base.obj")
record("mesh_metadata/basemesh_vertex_groups.json")
groups, triangles = {}, []
base = sample(topology=True)
all_faces = np.array(triangles, int)
head()
hand()
write()
