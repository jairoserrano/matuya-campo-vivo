# Seis cambios de realismo

Pedidos por el modelador el 2026-12-22. Cada uno tiene su propia opción, apagada de fábrica, y se puede
encender o apagar en el laboratorio sin reiniciar. Ninguno fija precios ni cantidades para llegar a un
resultado: si algo falta, sigue faltando, y se ve quién no lo consiguió.

Las reglas del proyecto valen en todos. Nadie sabe lo que no vio ni le contaron; nada aparece de la
nada; cada pago tiene quién paga y quién cobra; y para que algo pase, alguien tiene que ir.

| Opción | Módulo | Qué cambia |
|---|---|---|
| `plaza` | `campo/plaza.py` | Puestos en la plaza, regateo, trueque, fiado, jornal en comida y regalo |
| `tendero` | `campo/tendero.py` | Una persona responde por la tienda; tiendas de barrio |
| `viajes` | `campo/viajes.py` | Calcular el camino, juntar mandados, favores y días de mercado |
| `saludReal` | `campo/salud.py` | Diarrea, dengue, desnutrición, partos, secuelas y puesto con dosis limitadas |
| `respuesta` | `campo/respuesta.py` | Reclamos, promesas, convites, juntas de servicios y carrotanque |
| `aprendeSiembra` | `campo/siembra.py` | Escoger qué sembrar por experiencia, vecinos, precio y tradición |

## Por qué hacían falta

Lo que se midió en el pueblo antes de encenderlos (días 1242 a 1247):

- En las despensas había unas 137 toneladas, pero 74 de los 164 hogares tenían menos de 5 kg. Todos tenían
  dinero, desde 192 UM. No les faltaba plata: no tenían a quién comprarle.
- La caja de la tienda estaba en cero desde el día 800. Pagaba el turno de cualquiera que saliera a trabajar
  en «Comercio», «Taller» o «Transporte», lo necesitara o no.
- El acueducto, la red eléctrica, las vías, el colegio y el puesto de salud estaban en 0 %. El presupuesto
  era cero y se debían 25.734 UM de nómina. El puesto no atendía a nadie.
- Una persona avanza media cuadrícula por minuto. Desde una vereda alejada tarda más de una hora en llegar a
  la tienda, y a los 30 minutos cambiaba de plan.

## Qué ver en el mapa

- Puestos con toldo en la plaza. El montón de cada producto baja a medida que se vende.
- «Tienda de barrio» sobre la casa que abrió una, y «Tienda cerrada» si la principal quebró.
- Carrotanque, obras con porcentaje de avance y bloques que se gastan, y gente protestando en la alcaldía.
- Fila en el puesto de salud. El rótulo de cada casa dice quién está enfermo y cuántos días lleva sin agua.
- Al tocar a una persona se abre **¿Por qué hizo esto?**: qué quería, qué sabía y qué descartó
  (`campo/porque.py`, ruta `/porque?uid=`). Solo usa lo que esa persona sabe.

## Límites conocidos

- Los valores marcados (D) son una propuesta y esperan revisión del modelador. Se ven y se cambian en la
  página de parámetros.
- Las probabilidades de enfermar, de complicación en el parto y de muerte no están calibradas con datos de
  la región. Sirven para comparar situaciones dentro del modelo, no para estimar casos reales.
- Las series que dependen de comida, dinero, salud o servicios tienen un corte el día en que se encendió
  cada opción.
- El carrotanque atiende de 08:00 a 12:00. Una casa con un solo adulto que trabaja a esa hora puede pagar y no
  alcanzar a recoger; se le devuelve la plata y sigue sin agua.
- En el puesto y en la plaza cuenta la persona que llegó. Los familiares sin agente propio no venden ni
  atienden la puerta, así que a veces un vecino encuentra «nadie en casa» aunque haya un abuelo.
