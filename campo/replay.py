"""Registro de observaciones, independiente de la ejecución y del archivo de mundos."""

import hashlib
import json
import sqlite3
import zlib
from itertools import groupby

RETENTION = 4320
VERSION = 1
FIELDS = (
    "uid",
    "age",
    "sex",
    "home",
    "x",
    "y",
    "action",
    "reason",
    "energy",
    "rule",
    "gait",
    "focus",
    "effect",
)
SITES = {
    "plaza": (5, 0),
    "cafe": (-5, 0),
    "mercado": (-5, 8),
    "horno": (-8, 8),
    "escuela": (17, 8.5),
}
LABEL = {
    "plaza": "Plaza",
    "cafe": "Café",
    "mercado": "Mercado",
    "horno": "Panadería",
    "escuela": "Escuela",
}


def encode(obj):
    return json.dumps(
        obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode()


def person(a, home, x, y):
    return [
        a["uid"],
        a["age"],
        a.get("sex"),
        home,
        round(x, 3) if x is not None else None,
        round(y, 3) if y is not None else None,
        a.get("action"),
        a.get("reason"),
        round(a.get("energy", 0), 2),
        a.get("rule"),
        a.get("gait"),
        a.get("focus", -1),
        a.get("effect"),
    ]


def terrain(w):
    return {
        "town": {k: w["town"][k] for k in ("half", "pitch", "core", "rings", "borde") if k in w["town"]},
        "homes": [
            {k: h.get(k) for k in ("id", "x", "y", "rural", "level")}
            for h in w["homes"]
        ],
        "plots": [{"x": z["x"], "y": z["y"]} for z in w["plots"]],
    }


def frame(w):
    rows = [
        person(
            a,
            a["home"],
            None if a.get("indoors") else a["x"],
            None if a.get("indoors") else a["y"],
        )
        for a in w["farmers"]
    ]
    rows.extend(
        person(a, h["id"], a.get("mapX"), a.get("mapY"))
        for h in w["homes"]
        for a in h["relatives"]
    )
    places = w.get("night", {}).get("places", [])
    counts = {k: 0 for k in SITES}
    for site in places:
        if site["key"] in counts:
            counts[site["key"]] = site["staff"] + site["visitors"]
    counts["escuela"] = sum(a[6] == "En la escuela" for a in rows)
    b = w["lab"]["socialBook"].get("pueblo", {})
    events = [
        e
        for e in b.get("events", [])
        if (e["day"], e["minute"]) == (w["day"], w["minute"])
    ]
    return {
        "tick": w["tick"],
        "day": w["day"],
        "minute": w["minute"],
        "actors": rows,
        "crops": [
            [z["crop"], round(z["growth"], 2), bool(z["dry"])] for z in w["plots"]
        ],
        "places": places,
        "events": events,
        "counts": counts,
    }


class Recorder:
    def __init__(self, db):
        self.db = db
        self.error = None
        self.layout = None
        self.key = None
        self.activities = {}
        self.previous = {}
        self.last = None
        db.execute(
            "CREATE TABLE IF NOT EXISTS rep_mapa(id TEXT PRIMARY KEY,datos BLOB)"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS rep_minuto(paso INTEGER PRIMARY KEY,dia INTEGER,minuto INTEGER,mapa TEXT,marcas TEXT,datos BLOB)"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS rep_dia(dia INTEGER,lugar TEXT,pico INTEGER,paso INTEGER,personas_min INTEGER,PRIMARY KEY(dia,lugar))"
        )

    def record(self, w):
        if not w.get("town") or not w.get("lab", {}).get("flags", {}).get(
            "observatorio"
        ):
            return
        try:
            f = frame(w)
            k, d, t = f["tick"], f["day"], f["minute"]
            key = (
                w.get("townRevision", 0),
                len(w["homes"]),
                len(w["plots"]),
                w["lab"]["seed"],
            )
            raw = None
            layout = self.layout
            if key != self.key:
                raw = encode(dict(**terrain(w), seed=key[-1]))
                layout = hashlib.sha256(raw).hexdigest()
            if self.last is None:
                row = self.db.execute(
                    "SELECT datos FROM rep_minuto WHERE paso=?", (k - 1,)
                ).fetchone()
                if row:
                    self.previous = json.loads(zlib.decompress(row[0]))["counts"]
                    self.last = k - 1
            prev = self.previous if self.last == k - 1 else {}
            labels = []
            for place, count in f["counts"].items():
                threshold = 10 if place == "escuela" else 5
                old = prev.get(place, 0)
                if count >= threshold > old or count and not old:
                    labels.append([LABEL[place] + " · " + str(count), place])
                elif old and not count:
                    labels.append([LABEL[place] + " · fin de actividad", place])
            # Un ejemplo por actividad y bloque de quince minutos.
            examples = {}
            for a in f["actors"]:
                if a[4] is None and a[6] != "En la huerta":
                    continue
                action = a[6]
                if a[12] == "harvest":
                    action = "Resiembra"
                if action in (
                    "Resiembra",
                    "Cosechando",
                    "Regando",
                    "Inspeccionando",
                    "Revisando",
                    "Juego compartido",
                    "Explorando",
                    "En la cancha",
                    "En la huerta",
                ):
                    examples.setdefault(action, []).append(a[0])
            for action, candidates in examples.items():
                uid = candidates[(k // 15) % len(candidates)]
                if self.activities.get(action) != k // 15:
                    labels.append([action + " · " + uid, "@" + uid])
                    self.activities[action] = k // 15
            for kind, g in groupby(
                sorted(f["events"], key=lambda e: e["kind"]), key=lambda e: e["kind"]
            ):
                labels.append([kind + " · " + str(len(list(g))), ""])
            if t in (330, 420, 720, 960, 1080, 1260, 0):
                labels.append(
                    [
                        {
                            330: "Amanecer",
                            420: "Inicio escolar",
                            720: "Mediodía",
                            960: "Planes de tarde",
                            1080: "Asamblea",
                            1260: "Noche",
                            0: "Cambio de día",
                        }[t],
                        "",
                    ]
                )
            data = zlib.compress(encode(f), 1)
            with self.db:
                if (
                    self.key is None
                    and self.db.execute(
                        "SELECT 1 FROM rep_minuto WHERE paso>=? LIMIT 1", (k,)
                    ).fetchone()
                ):
                    # Si el último guardado del mundo quedó detrás del registro, descartar la rama incompleta.
                    self.db.execute("DELETE FROM rep_minuto WHERE paso>=?", (k,))
                    self.db.execute("DELETE FROM rep_dia WHERE dia>=?", (d,))
                    for tick, body in self.db.execute(
                        "SELECT paso,datos FROM rep_minuto WHERE dia=? ORDER BY paso",
                        (d,),
                    ):
                        self.aggregate(
                            d, tick, json.loads(zlib.decompress(body))["counts"]
                        )
                if raw:
                    self.db.execute(
                        "INSERT OR IGNORE INTO rep_mapa VALUES(?,?)",
                        (layout, zlib.compress(raw)),
                    )
                inserted = self.db.execute(
                    "INSERT OR IGNORE INTO rep_minuto VALUES(?,?,?,?,?,?)",
                    (
                        k,
                        d,
                        t,
                        layout,
                        encode(labels).decode() if labels else None,
                        data,
                    ),
                )
                if inserted.rowcount:
                    self.aggregate(d, k, f["counts"])
                if t % 60 == 0:
                    self.db.execute(
                        "DELETE FROM rep_minuto WHERE paso<=?", (k - RETENTION,)
                    )
                    self.db.execute(
                        "DELETE FROM rep_mapa WHERE id NOT IN (SELECT DISTINCT mapa FROM rep_minuto)"
                    )
                    self.db.execute("DELETE FROM rep_dia WHERE dia<=?", (d - 90,))
            self.key, self.layout, self.previous, self.last = (
                key,
                layout,
                f["counts"],
                k,
            )
            self.error = None
        except (sqlite3.Error, KeyError, ValueError, TypeError) as exc:
            self.error = str(exc)

    def aggregate(self, d, k, counts):
        self.db.executemany(
            """INSERT INTO rep_dia VALUES(?,?,?,?,?)
                    ON CONFLICT(dia,lugar) DO UPDATE SET personas_min=personas_min+excluded.personas_min,
                    paso=CASE WHEN excluded.pico>pico THEN excluded.paso ELSE paso END,
                    pico=max(pico,excluded.pico)""",
            [(d, site, n, k, n) for site, n in counts.items() if n],
        )

    def index(self, now):
        first, last = self.db.execute(
            "SELECT min(paso),max(paso) FROM rep_minuto WHERE paso<=?", (now,)
        ).fetchone()
        marks = [
            [k, d, t, label, place]
            for k, d, t, entries in self.db.execute(
                "SELECT paso,dia,minuto,marcas FROM rep_minuto WHERE paso<=? AND marcas IS NOT NULL ORDER BY paso DESC",
                (now,),
            )
            for label, place in json.loads(entries)
        ]
        days = list(
            self.db.execute(
                "SELECT dia,lugar,pico,paso,personas_min FROM rep_dia WHERE paso<=? ORDER BY dia DESC,lugar",
                (now,),
            )
        )
        return {
            "first": first,
            "last": last,
            "marks": marks,
            "days": days,
            "error": bool(self.error),
        }

    def read(self, start, end):
        rows = list(
            self.db.execute(
                "SELECT paso,mapa,datos FROM rep_minuto WHERE paso BETWEEN ? AND ? ORDER BY paso",
                (start, end),
            )
        )
        if len(rows) != end - start + 1:
            return None
        maps = {
            key: self.db.execute(
                "SELECT datos FROM rep_mapa WHERE id=?", (key,)
            ).fetchone()[0]
            for key in {r[1] for r in rows}
        }
        return rows, maps


def clip(recording):
    rows, maps = recording
    data = {
        "version": VERSION,
        "fields": FIELDS,
        "sites": SITES,
        "layouts": {
            key: json.loads(zlib.decompress(maps[key])) for key in sorted(maps)
        },
        "frames": [
            dict(layout=key, **json.loads(zlib.decompress(blob)))
            for _, key, blob in rows
        ],
    }
    raw = encode(data)
    return (
        b'{"sha256":"'
        + hashlib.sha256(raw).hexdigest().encode()
        + b'","data":'
        + raw
        + b"}"
    )
