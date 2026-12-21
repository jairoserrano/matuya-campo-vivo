# /// script
# dependencies = ["Markdown==3.8.2"]
# ///
"""Regenerar con uv run ops/build_sources.py desde la raíz."""

from pathlib import Path
from markdown import markdown

body = markdown(Path("campo/FUENTES.md").read_text(), extensions=["tables"])
Path("web/fuentes.html").write_text(
    """<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Fuentes · Matuya</title>
<style>main{max-width:900px;margin:auto;padding:clamp(16px,4vw,52px)}body{margin:0;font:17px/1.6 system-ui;color:#233b33;background:#faf9f1;overflow-wrap:anywhere}
h1,h2{font-family:Georgia;color:#174c39;line-height:1.2}h2{margin-top:2em;border-top:1px solid #acbbad;padding-top:1em}a{color:#126349}
table{border-collapse:collapse;font-size:.88em}td,th{border:1px solid #b8c8be;padding:8px;text-align:left;vertical-align:top}th{background:#e3ecdf}code{font-size:.86em}</style>
<link rel="stylesheet" href="cabecera.css?v=1">
<header data-page="fuentes"><a href="campo.html">Matuya</a></header>
<script src="cabecera.js?v=2"></script>
<main>"""
    + body
    + '</main>\n<script src="sesion.js?v=3" defer></script></html>'
)
