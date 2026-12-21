"""Ensayo controlado de accesos. Recibe un corte privado. No modifica el original."""
import gzip
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from campo import lab, fabricas, faenas, talleres


def run(w):
    plants = w["fabricas"]["plants"]
    people = {a["id"]: a for a in w["farmers"]}
    trips = []
    for p in plants.values():
        talleres.locate(w, p)
        home = w["homes"][people[p["owner"]]["home"]-1]
        trips.append([home["x"], home["y"], p["x"], p["y"], p["workX"], p["workY"],
                      faenas.SHOP[0]+(2*p["side"]-1)*.8, faenas.SHOP[1]])
    walls = lab.road_walls(w, [i for i,z in enumerate(w["plots"]) if z["fenced"]])
    base = Path(os.environ.get("BESA_HOME", ROOT/".deps"))
    with tempfile.TemporaryDirectory() as tmp:
        cp = os.pathsep.join([str(base/"bin/besa.jar"), str(base/"lib/*"), tmp])
        sources = [ROOT/"campo"/(s+".java") for s in ("Live", "Paths", "Rescue", "Ebdi")]
        subprocess.run(["javac", "-encoding", "UTF-8", "-cp", cp, "-d", tmp,
                        *sources, Path(__file__).with_name("Puertas.java")], check=True)
        paths = json.loads(subprocess.check_output(["java","-cp",cp,"Puertas"],
            input=json.dumps(dict(trips=trips, half=w["town"]["half"], walls=walls)).encode()))
    # Con los dueños libres y una unidad para entrega por planta que usa la tienda,
    # llegar a la puerta registra trabajo. En ruta no se acredita la entrega.
    w["faenas"] = dict(compost=[], done={})
    for a in people.values():
        a.pop("assignment", None)
    w["shop"].update(cash=100000.0, hardware={})
    w["shop"]["stock"].update(corn=0.0, oil=0.0)
    results = {}
    for (name,p), (out, back, x, y) in zip(plants.items(),paths,strict=True):
        a = people[p["owner"]]
        w["minute"] = faenas.FACTORY[0] + int(out)
        a.update(x=p["workX"],y=p["workY"],assignment=faenas.LABEL[p["kind"]])
        a["action"] = a["assignment"]
        worked = fabricas.worked(w,p)
        faenas.observe(w)
        assert fabricas.worked(w,p) == worked+1
        results[name] = dict(ida=out, tienda=back)
        if p["kind"] in faenas.CARGO:
            w["minute"] = faenas.DELIVERY[0]+int(back)
            assert w["minute"] < faenas.DELIVERY[1], name
            p.update(ready=1.,stock=1.)
            a.update(action="En camino",assignment=f"Llevando {faenas.CARGO[p['kind']]} a la tienda")
            faenas.observe(w)
            assert p["stock"] == 1
            a.update(x=x,y=y,action=a["assignment"])
            sold=p["sold"]
            faenas.observe(w)
            faenas.observe(w)
            results[name]["entregado"] = p["sold"]-sold
            assert abs(p["sold"]-sold-1)<1e-6, name
        a.pop("assignment")
    return results


if __name__ == "__main__":
    with gzip.open(sys.argv[1]) as f:
        print(json.dumps(run(json.load(f)), indent=2))
