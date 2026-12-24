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

## Ajustes después de verlos funcionar

Al seguir los viajes uno por uno aparecieron fallas de conducta. Se corrigió lo que hacía la gente, no las
cantidades.

- **Tiendas de barrio.** Quien tenía tienda hacía dos viajes, uno para la casa y otro para el negocio, y casi
  nunca alcanzaba al segundo. Ahora la familia toma de sus estantes lo de pocos días y le paga a la caja el
  precio de plaza; eso no cuenta como venta. Si quien atiende está cuidando a un niño, sale otra persona
  adulta de la casa. El viaje sigue de puerta en puerta hasta completar la carga.
- **A quién se le pregunta.** Los tenderos iban a surtirse a otras tiendas, también vacías. Ahora buscan a
  quien cosecha. Y nadie vuelve durante tres días a una puerta donde no encontró comida.
- **Botiquín de la junta.** Si el puesto se arregló con un convite, su junta de usuarios compra dosis cuando
  sus hogares le cuentan que no había. Usa hasta la mitad de su fondo. Quien recibe la dosis la paga y el
  fondo se recupera; a un hogar de la junta sin plata se le da. Las dosis públicas se gastan primero.

El fiado y el trueque no se tocaron. Aparecen solo cuando la familia no puede pagar de contado, y hoy todas
pueden.

## Qué ver en el mapa

- Puestos con toldo en la plaza. El montón de cada producto baja a medida que se vende.
- «Tienda de barrio» sobre la casa que abrió una, y «Tienda cerrada» si la principal quebró.
- Carrotanque, obras con porcentaje de avance y bloques que se gastan, y gente protestando en la alcaldía.
- Fila en el puesto de salud. El rótulo de cada casa dice quién está enfermo y cuántos días lleva sin agua.
- Al tocar a una persona la cámara la acompaña y se abre **¿Por qué hizo esto?**: qué quería, qué sabía y qué descartó.
  En una pantalla angosta queda en el botón **¿Por qué?** para no taparla
  (`campo/porque.py`, ruta `/porque?uid=`). Solo usa lo que esa persona sabe.

## Servicios, madera y despedida

Tres opciones más, pedidas el 2026-12-23. También vienen apagadas de fábrica.

| Opción | Módulo | Qué cambia |
|---|---|---|
| `cementerio` | `campo/cementerio.py` | Velorio, ataúd, tumba, cortejo y visitas. Quienes ya habían muerto reciben su tumba |
| `madera` | `campo/madera.py` | Lo que se tumba deja troncos y ramas: aserradero, tablas, madera para la propia casa, leña y postes |
| `energia` | `campo/energia.py` | Zona no interconectada: planta diésel, cupo fijo, contador en cada casa, facturas y paneles |

**La madera** se pudre si nadie la saca. El aserradero lo monta alguien que vio los troncos, tiene la plata y
consigue el permiso de venta. Sin aserradero, un hogar puede sacar hasta 20 m³ al año para su propia casa y no los
puede vender (Decreto 1791 de 1996). Por la tarde alguien de la casa la arregla con lo que haya guardado, madera o
bloques.

**La energía** tiene un cupo que sale de la norma y del número de usuarios (Resolución MinMinas 40239 de 2022). Con
164 casas son 10 horas al día y 525 kWh. La planta se apaga cuando se gasta el cupo, cuando falta ACPM, cuando se daña
o cuando nadie fue a encenderla. Cada cuarto de hora se cumple planta + paneles = casas + públicos + talleres + pérdidas.
Los contadores están en la pestaña **Vida**, y en el historial en las tablas `energia` y `medidores`.

**El agua** también lleva contador. Un caudal en cero dice por qué: acueducto dañado o embalse vacío.

Límites: los talleres trabajan aunque no haya luz, porque son rudimentarios, y la luz no decide a qué casas llega el
agua. Las pérdidas de la red, el costo del servicio y la tarifa están marcados «por verificar».

## Comida y ahorros en pesos de verdad

La opción `escalaReal` (`campo/escala.py`) viene apagada de fábrica.

**El problema.** El jornal, los materiales, la luz, las motos, las casas y el crédito están a 12.500 pesos por UM. La
comida quedó a 440: el arroz vale 2,5 UM y en la tesis 1.100 pesos el kilo. Con las dos escalas mezcladas, un jornal
compraba kilo y medio de arroz, y una cosecha dejaba la plata de años de jornales.

**Lo que hace.** La UM sigue valiendo 12.500 pesos y el jornal sigue en 4 UM. Cambia la comida:

- **Cada cultivo tiene su precio en finca**, con su fuente al lado del valor en `campo/escala.py`. Donde hay ficha de
  costos se conserva cuántos kilos paga un jornal. Donde no, se parte del precio mayorista y se le quita lo que se
  queda en la intermediación (40 %).
- **La comida que llega de fuera cuesta el precio mayorista**, más el flete de siempre.
- **Un pan o un plato servido** valen 2.000 pesos: sobre todo pagan el trabajo de quien los hace.
- **Quien atiende la tienda decide cuántos turnos de noche ofrece.** Cada semana mira lo que vendió cada puesto de noche
  menos la mercancía, y ofrece solo los turnos que eso paga. Si quedó gente sin atender, prueba con uno más. Un puesto
  que cierra se vuelve a probar a las cuatro semanas. En producción la noche costaba 60 UM y vendía 17.

**El canje.** Al encenderla, la plata que creció vendiendo comida y lo que ya se debía se cambian una sola vez. La tasa
sale del pueblo: lo que valen a precios reales las cosechas anotadas, entre lo que valían antes (unos 5 centavos por UM
en el día 1366).

| Se cambia | Se queda igual |
|---|---|
| Plata de cada persona y de las veredas | Alcaldía y empresa de energía |
| Tiendas de barrio, compradores y la caja de la tienda para comida | Fondo común, colectas para obras y lo que la tienda necesita para surtir materiales y abono |
| Fiado, préstamos y ventas por cobrar | Ahorro para la casa |
| Precios que cada quien recuerda | Caja de las empresas pequeñas y capital del banco |

La regla es de dónde salió la plata: se cambia la que creció vendiendo comida y se queda la que entró en cantidades
fijas de pesos. Un préstamo nuevo ya vale 160 UM, los 2.000.000 de pesos de la tesis. Al apagar la opción el canje se
deshace.

Límites: las fichas de plátano y maíz no son del Caribe. El arroz lleva el precio en cáscara, porque el modelo no tiene
molino de arroz. El precio de una porción servida es una propuesta sin fuente. Las series de dinero tienen un corte el
día en que se encienda.

## Casarse y vivir con la familia

Opción `casaFamiliar` (`campo/allegados.py`), apagada de fábrica; necesita `demography` y `socialLife`.

**El problema.** Cada pareja que se casa estrena casa, y los 44 sitios para casas se acabaron el día 470. Desde entonces
nadie se casa. El día 1387 había 111 parejas de novios esperando.

**Lo que hace.** Cuando no queda sitio, la pareja puede irse a vivir con una de las dos familias:

1. Miran las dos casas. Prefieren la casa donde ya están sus hijos menores y, después, la que tiene menos gente.
2. No se van a una casa donde vive la expareja de alguien de la pareja, ni a una donde ya hay seis personas. Quien se muda no
   deja a un hijo menor sin su padre ni su madre, ni una casa sola. Quien vive solo sí puede recibir a su pareja.
3. Quien va a llegar le pide permiso a cada persona adulta de la casa, una por noche. Es una conversación entre dos
   agentes BESA. Entre más gente vive en la casa, más vínculo hace falta para que digan que sí.
4. Si alguien dice que no, intentan en la otra casa, y vuelven a preguntar a las cuatro semanas. Si mientras tanto llega
   otra persona a la casa, también hay que pedirle permiso.
5. Con todos los permisos deciden casarse el día de la semana en que siempre lo han hecho. Se muda una persona, con su
   plata y sus cosas.

En una casa puede haber dos parejas, y cada una lleva su propia cuenta de los partos. Con la opción, un viaje tampoco
acaba un noviazgo; antes sí. Quien no consigue casa sigue de
novio o novia; el motivo queda en el historial.

Límites: el modelo no sabe cuántos cuartos tiene cada casa. Se suponen dos, con el tope de tres personas por cuarto que
usa el DANE para el hacinamiento crítico. En una casa solo puede haber un embarazo a la vez. Después de una separación,
las dos personas siguen en la misma casa, como antes.

## Monte que se abre franja por franja

Opción `fronteraAgricola`, apagada por defecto; necesita `selva` (`campo/selva.py`). Antes solo se podía tumbar la
franja de 84 lotes pegada al último camino. Con la opción:

- Detrás de un lote **ya abierto** se puede tumbar el siguiente, hasta la franja 15 (cinco más allá de los caminos).
  Es el límite de la red por la que caminan los agentes (`campo/Paths.java`), no una medida del territorio.
- Un hogar solo cuenta con los lotes abiertos que conoce: los suyos, los que vio abrir y los que alguien de la casa
  ha visto al pasar.
- El arroyo es el límite al sur. No se cruza ni se mueve.
- El borde del mapa (`town.borde`) crece cuando alguien empieza una franja nueva. `town.half` no cambia, porque de él
  dependen el arroyo y la salida.
- El miedo a la selva, los jornales, el secado y el suelo son los mismos de siempre. Encender la opción no hace que
  nadie tumbe más: solo quita el tope.

Al abrir una parcela, cada persona gana una casilla para recordarla. Antes faltaba, y el motor se detenía con la primera
parcela nueva.

## Mando de juego

El visor acepta un mando (`web/mando.js`). Al conectarlo aparece la lista de controles; se vuelve a ver con Vista o Share.
En el mapa y en 3D libre se elige lo que está en la mira del centro. El mando solo mueve la cámara y elige: no pausa, no
cambia el ritmo ni envía nada a la simulación. Los navegadores lo reconocen después de pulsar un botón y solo por HTTPS o
en `localhost`.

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
