"""Bienestar con educación y soberanía alimentaria (opción `bienestarAmplio`).

El bienestar de la tesis es W = ½[Norm(balance emocional) + Norm(salud)] (indices.py). Aquí se mide además:

- **Educación** (0 a 1): de los menores, la parte de los días de clase a los que fueron; de los adultos, su destreza,
  que crece con la formación y el trabajo.
- **Soberanía alimentaria** (0 a 1): la parte de lo que comió la casa que no vino de fuera del pueblo ni faltó: patio,
  parcela, plaza y trueque. Se promedia en unas cuatro semanas.

W ampliado = ¼[Norm(balance) + Norm(salud) + educación + soberanía]. El W de la tesis no cambia: los dos se guardan
juntos para compararlos. Solo mide; nadie decide con estas cifras.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

MEMORY = 0.965  # memoria diaria de la soberanía: unas cuatro semanas (D)


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("bienestarAmplio", False)


def education(w, h):
    marks = []
    for r in h.get("relatives", ()):
        days = r.get("school", 0) + r.get("missed", 0)
        if 5 <= r.get("age", 0) < 18 and days:
            marks.append(r["school"] / days)
    for a in w["farmers"]:
        if a["home"] == h["id"]:
            marks.append(w["lab"].get("people", {}).get(str(a["id"]), {}).get("skill", 0.5))
    return sum(marks) / len(marks) if marks else 0.0


def sovereignty(h):
    """Lo del pueblo sobre lo que se necesitaba hoy; lo comprado en la tienda y lo que faltó no cuentan."""
    f, r = h.get("food") or {}, h.get("receipt") or {}
    need = f.get("need", 0)
    if need <= 0:
        return h.get("soberania", 0.0)
    away = r.get("purchased", 0.0) + f.get("missing", 0.0) + f.get("bank", 0.0)
    today = min(1.0, max(0.0, 1 - away / need))
    old = h.get("soberania")
    return today if old is None else MEMORY * old + (1 - MEMORY) * today


def day(w, rows, balance, health):
    """Lo llama indices.day con las filas del día y los dos componentes ya normalizados."""
    if not enabled(w):
        return
    for r, b, s in zip(rows, balance, health):
        h = w["homes"][r["home"] - 1]
        h["soberania"] = round(sovereignty(h), 4)
        r["educacion"] = round(education(w, h), 4)
        r["soberania"] = h["soberania"]
        r["W4"] = round((b + s + r["educacion"] + r["soberania"]) / 4, 4)
    n = len(rows)
    w["tesis"].update(educacion=round(sum(r["educacion"] for r in rows) / n, 4),
                      soberania=round(sum(r["soberania"] for r in rows) / n, 4),
                      W4=sorted(r["W4"] for r in rows)[n // 2])
