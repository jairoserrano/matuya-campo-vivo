"""Yuca, cultivo de raíz de la región (opción `yuca`).

Fuentes:
- Precio de las raíces (yuca) 1.000 COP/kg frente a 1.100 del arroz (tesis, wpsConfig
  market.roots.price y market.rice.price). Matuya fija sus precios en UM por kg: la yuca queda
  en la misma razón respecto al arroz.
- Ciclo de 7 meses (210 días) y rendimiento de unos 10.000 kg/ha en la Costa Caribe
  (D, por verificar con el modelador: Agronet/EVA reportan 8–12 t/ha en Bolívar).
- Kc 0,30/0,80/0,30 y p 0,35 (FAO-56, tablas 12 y 22), en agro.FAO.
- Se siembra con estacas de la cosecha anterior: no pide semilla comprada (D, como el plátano).

Con la opción apagada el cultivo no existe: no entra a precios, tiendas ni despensas, y nada
cambia. Al encenderla se agrega a las tablas de cultivos del proceso y a cada inventario del
mundo que aún no lo tenga (una despensa sin la clave detendría la simulación).
"""

CROP = "cassava"
PROFILE = {"days": 210, "yieldKg": 10000, "kc": 0.6, "source": "tesis/FAO-56 (D: rendimiento)"}
PRICE_TO_RICE = 1000 / 1100  # razón de precios yuca/arroz (tesis, market.roots y market.rice)
DECAY = 0.01  # fracción diaria que se daña: raíz fresca, más perecedera que el ñame (D)
LABEL = "Yuca"


def register():
    """Agrega la yuca a las tablas de cultivos del proceso. Idempotente."""
    from .agro import PROFILES
    from .society import BASE
    from . import trading, rural
    if CROP in PROFILES:
        return
    PROFILES[CROP] = dict(PROFILE)
    BASE[CROP] = round(BASE["rice"] * PRICE_TO_RICE, 2)
    trading.DECAY[CROP] = DECAY
    rural.DECAY[CROP] = DECAY


def ensure(w):
    """Cada inventario del mundo tiene la clave de la yuca."""
    register()
    stock(w, CROP)


def stock(w, crop):
    """La clave de un cultivo en cada inventario y en cada lista de precios (también cultivos.py)."""
    from .society import BASE
    stores = [h.get("pantry") for h in w.get("homes", [])]
    stores += [g.get("stock") for g in w.get("society", {}).get("groups", [])]
    market = w.get("society", {}).get("market", {})
    gov = w.get("society", {}).get("state") or {}
    stores += [gov.get("stock"), w.get("shop", {}).get("stock")]
    for s in stores:
        if isinstance(s, dict):
            s.setdefault(crop, 0.0)
    for prices in (market.get("prices"), w.get("shop", {}).get("prices")):
        if isinstance(prices, dict):
            prices.setdefault(crop, BASE[crop])


def unregister():
    """Quita la yuca de las tablas del proceso (pruebas: cada mundo nuevo empieza sin ella)."""
    from .agro import PROFILES
    from .society import BASE
    from . import trading, rural
    for table in (PROFILES, BASE, trading.DECAY, rural.DECAY):
        table.pop(CROP, None)
