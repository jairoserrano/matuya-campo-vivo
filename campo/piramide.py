"""Pirámide de prioridades que cambia con la vida del hogar y BDI sin niveles excluyentes.

Trabajo futuro de la tesis (sección 8.2): «pirámide dinámica de prioridades» y «BDI integral». En WellProdSim
cada meta tiene un nivel fijo y gana siempre el nivel más alto que esté activo.

**Opción `piramide`.** El nivel de una meta depende de lo que la persona sabe de su propia casa y de su cuerpo:

- *Escasez*: con poca comida, buscarla o producirla sube a supervivencia, y lo que puede esperar baja.
  Cuántos días de comida son «poca» depende de las bocas por cada persona que trabaja: la misma despensa preocupa
  más donde hay muchos niños (balance trabajo-consumo de Chayanov).
- *Cansancio*: quien está agotado pone el descanso y la familia a la altura del trabajo.
- *Holgura*: el hogar cubierto no se esfuerza más. Baja el trabajo de la parcela, suben la familia y la comunidad.
- *Duelo*: durante la novena la familia va primero (opción `cementerio`).

**Opción `bdiIntegral`.** Todas las metas compiten a la vez. El nivel deja de ser una barrera y pasa a ser un peso:
una meta de ocio muy fuerte puede ganarle a una obligación débil. Se calcula en Ebdi.java.

Nadie recibe información que no tenga: despensa, caja y deudas de su casa, y su propio cuerpo.

Valores marcados (D): propuesta delegada, funcional mientras el modelador no la revise.
"""

SHORT_DAYS = 3.0  # días de comida bajo los que hay escasez con dos bocas por trabajador (D)
USUAL_MOUTHS = 2.0  # bocas por trabajador de un hogar corriente (D)
PLENTY_DAYS = 30.0  # días de comida desde los que el hogar está cubierto (D)
TIRED_STRESS = 70  # estrés desde el que la persona está agotada (D)
TIRED_ENERGY = 45  # energía bajo la que está agotada (D)
NOVENA = 9  # días de duelo en la casa (costumbre católica del Caribe)
WEIGHTS = (1.0, 0.85, 0.7)  # peso de cada nivel en el BDI integral (D)

FEEDS = {"PlantCropGoal", "PrepareLandGoal", "ObtainSeedsGoal", "ObtainWaterGoal", "SearchForHelpAndNecessityGoal",
         "WorkForOtherGoal", "AlternativeWorkGoal", "LookForCollaborationGoal"}
WAITS = {"GetTrainingGoal", "ObtainLivestockGoal", "ObtainToolsGoal", "GetPriceListGoal", "MaintainHouseGoal"}
FIELD = {"PlantCropGoal", "PrepareLandGoal", "ObtainSuppliesGoal"}
REST = {"LeisureActivitiesGoal", "SpendFamilyTimeGoal"}
TOGETHER = {"SpendFamilyTimeGoal", "LookForCollaborationGoal", "GetTrainingGoal"}


def enabled(w):
    return w.get("lab", {}).get("flags", {}).get("piramide", False)


def integral(w):
    return w.get("lab", {}).get("flags", {}).get("bdiIntegral", False)


def situation(w, a):
    """Lo que la persona ve de su casa y siente en su cuerpo."""
    h = w["homes"][a["home"] - 1]
    kin = h.get("relatives", ())
    workers = max(1, sum(b["home"] == a["home"] and not b.get("absent") for b in w["farmers"]))
    mouths = workers + sum(0.5 if r.get("age", 30) < 12 else 1 for r in kin)
    need = (h.get("food") or {}).get("need") or 3 * mouths
    days = sum(h.get("pantry", {}).values()) / max(0.1, need)
    limit = SHORT_DAYS * (mouths / workers) / USUAL_MOUTHS
    missing = (h.get("food") or {}).get("missing", 0) > 1e-6
    graves = (w.get("cementerio") or {}).get("graves", ())
    grief = any(g["home"] == a["home"] and 0 <= w["day"] - g["day"] < NOVENA for g in graves)
    return dict(days=round(days, 1), limit=round(limit, 1), short=missing or days < limit,
                tired=a.get("stress", 0) >= TIRED_STRESS or a.get("energy", 90) < TIRED_ENERGY,
                plenty=days >= PLENTY_DAYS and not h.get("overdue", 0) and not missing, grief=grief)


def level(key, tier, s):
    """Nivel de una meta en esta situación, con la razón en palabras de la persona."""
    if s["grief"] and key == "SpendFamilyTimeGoal":
        return 1, "la casa está de duelo"
    if s["short"]:
        if key in FEEDS:
            return 1, "falta comida en la casa"
        if key in WAITS:
            return 3, "puede esperar: falta comida en la casa"
    if s["tired"] and key in REST and tier > 2:
        return 2, "está agotada"
    if s["plenty"]:
        if key in FIELD:
            return 3, "la casa ya está cubierta"
        if key in TOGETHER:
            return min(tier, 2), "la casa ya está cubierta"
    return tier, None


def reorder(w, a, options):
    if not enabled(w):
        return
    s = situation(w, a)
    for o in options:
        new, why = level(o["id"], o["tier"], s)
        if new != o["tier"]:
            o.update(tierBase=o["tier"], tier=new, shift=why)
