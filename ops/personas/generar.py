"""Compila las partes anatómicas con MPFB en un perfil de Blender temporal."""

import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from urllib.request import urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
DIGEST = "c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad"
URL = f"https://extensions.blender.org/download/sha256:{DIGEST}/add-on-mpfb-v2.0.18.zip"


def compile_models(blender, archive, output):
    with tempfile.TemporaryDirectory(prefix="matuya-mpfb-") as tmp:
        temp = Path(tmp)
        if not archive:
            archive = temp / "mpfb.zip"
            with urlopen(URL, timeout=90) as data, archive.open("wb") as dst:
                shutil.copyfileobj(data, dst)
        if hashlib.sha256(archive.read_bytes()).hexdigest() != DIGEST:
            raise ValueError("La extensión no corresponde a MPFB 2.0.18")
        with ZipFile(archive) as files:
            files.extractall(temp / "extensions" / "user_default" / "mpfb")
        env = dict(os.environ, HOME=tmp, BLENDER_USER_RESOURCES=tmp,
                   BLENDER_USER_CONFIG=str(temp / "config"), BLENDER_USER_EXTENSIONS=str(temp / "extensions"))
        subprocess.run([blender, "-b", "--factory-startup", "--offline-mode", "--python-exit-code", "1",
                        "--python", str(Path(__file__).with_name("anatomia.py")), "--", tmp, URL, DIGEST],
                       env=env, check=True)
        output.mkdir(exist_ok=True, parents=True)
        for name in ("rostros.glb", "catalogo.json"):
            shutil.copyfile(temp / name, output / name)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--blender", default=shutil.which("blender") or "/Applications/Blender.app/Contents/MacOS/Blender")
    cli.add_argument("--zip", type=Path, help="Paquete oficial de MPFB para compilar sin red")
    cli.add_argument("--output", type=Path, default=ROOT / "web/assets/personas")
    args = cli.parse_args()
    compile_models(args.blender, args.zip, args.output)
