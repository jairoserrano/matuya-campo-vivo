# Bicicletas, motos y mototaxis de Matuya

Al acercarse al mercado en **A pie** se distinguen el motor y los resortes de una moto, la cadena y el portaequipajes de una bici, y la pata que las sostiene sobre el andén. En marcha, los radios giran con las ruedas. El esmalte se conserva al aparcar y al cambiar la distancia de observación.

La simulación determina quién va en cada vehículo y dónde se encuentra. El visor interpreta esos datos sin alterar los trayectos, la duración de los viajes, los gastos, la propiedad ni las decisiones de BESA. Los colores, acabados y luces son recursos de representación.

## Referencias y medidas

El [informe de World Bicycle Relief sobre Colombia, 2021, págs. 2 y 3](https://worldbicyclerelief.org/wp-content/uploads/2022/07/FY21-COLOMBIA-Impact-Report_0622-spread.pdf#page=2) describe el uso de bicicletas para acceder a educación y trabajo, con programas en Bolívar y Atlántico. Para esos recorridos elegimos un cuadro de tubos, guardabarros, parrilla de carga, sillín regulable y frenos de zapata.

La [ficha colombiana de la Boxer CT 100 KS](https://www.bajajauto.com/es-co/bikes/boxer-ct-100-ks) orientó la horquilla telescópica, el faro redondo y los tambores de freno. [Grupo UMA](https://grupouma.com/colombia/motos/boxer/boxer-ct100-ks/) muestra el asiento ancho y la suspensión trasera. El modelo del visor combina estas referencias con las medidas del proyecto. Por ejemplo, el diámetro visual del tambor es de unos 111 mm frente a los 110 mm de la ficha, mientras que la distancia entre ejes supera los 1,235 m de esa referencia.

La [escala de calle](../web/medidas.js) equivale a 3,2 m por unidad gráfica. Las tres primeras columnas de medidas indican los límites del espacio reservado a cada vehículo sobre suelo plano. La geometría se comprueba dentro de esos límites.

| Vehículo | Ancho máximo | Largo máximo | Altura máxima | Entre ejes | Diámetro exterior de rueda |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bicicleta | 0,710 m | 1,871 m | 1,161 m | 1,226 m | 0,613 m |
| Moto | 0,788 m | 2,079 m | 1,290 m | 1,362 m | 0,681 m |
| Mototaxi con cubierta | 1,088 m | 2,176 m | 2,368 m | 1,362 m | 0,681 m |

Se conservaron el manillar, los estribos, los ejes y los pedales en sus posiciones de referencia. En la [mototaxi](../web/mototaxi.js) el conductor y el acompañante ocupan un asiento corrido, con apoyos independientes. La lona sigue un arco en ambas direcciones. Los soportes se fijan a la parrilla y a la parte delantera del bastidor, con espacio para codos y cascos. En un corte incompleto solo aparecen los ocupantes identificados.

## Qué se comprueba al rodar y al aparcar

- El ángulo de giro se obtiene dividiendo la distancia de dibujo por el radio exterior. Cada rueda agrupa la cubierta, el rin, el buje y los radios cruzados. El plato y las bielas siguen el pedaleo de [pisada.js](../web/pisada.js), con relación 2,35 y el límite de cadencia existente. La cadena y los amortiguadores son detalles fijos.
- El tirante trasero de la bici rodea la cubierta antes de converger en la tija. Las zapatas y la horquilla dejan espacio al neumático. Se comprueban también las superficies de contacto de los puños, los pedales y los estribos.
- La altura del terreno en los dos ejes determina la inclinación. Las dos sombras de contacto siguen la proyección de los ejes inclinados. La pata apoya su base en el suelo de su propio costado. Se corrigió además el tramo de memoria gráfica que actualiza las sombras móviles de camiones y buses cuando los vehículos aparcados permanecen quietos.
- El estacionamiento sigue respetando las bolsas de aseo. Si falta espacio para algún vehículo, los que sí caben conservan su identificador aunque se omitan filas anteriores. Se evita así asignarles el color de otra persona.
- Los faros y luces traseras emiten luz en su superficie al montar y se apagan al aparcar. Se ha evitado crear un foco por vehículo. La iluminación de la calle sigue a cargo del entorno. El brillo de la óptica no acredita una maniobra de frenado ni el accionamiento de un interruptor.

## Coste de dibujo

Los [perfiles](../web/perfiles-ciclos.js) y [ensamblajes](../web/ciclos-rurales.js) se generan en el navegador y se reutilizan entre vehículos. Las mallas guardan pintura, rugosidad y emisión por vértice. Los surcos de las cubiertas se atenúan al alejarse para evitar el parpadeo. Los reflejos utilizan el ajuste de calidad de la carrocería. Todo se ha modelado en código, sin descargar fotografías, texturas ni modelos de las fuentes citadas.

| Modelo en uso, sin personas | Piezas antes → cerca | Triángulos antes → cerca | Triángulos en detalle medio |
| --- | ---: | ---: | ---: |
| Bicicleta | 33 → 7 | 1320 → 3326 | 1312 |
| Moto | 54 → 4 | 1600 → 5082 | 1492 |
| Mototaxi | 94 → 46 | 2836 → 7042 | Pasa directamente a una silueta |

Una pieza puede compartir la misma llamada de dibujo con muchas otras. En una fila de bicicletas y motos cercanas se dibuja un lote por tipo y otro para todas las patas. La pata se ajusta por separado porque el suelo puede inclinarse de lado. Un aparcamiento que combina distancias puede necesitar más lotes. La geometría de mayor detalle entra por encima de 284 píxeles por unidad y se conserva hasta 248. La mototaxi lejana reúne cubierta y pasajeros en un solo lote. Las sombras de los ciclistas se omiten por debajo del umbral de 14 píxeles de tamaño proyectado del personaje.

La comparación con `a361a60` se hizo en Chromium 160 y WebKit 27.2 con **16 pares de vistas por navegador**. Se comprobó la misma posición, orientación y zoom, con un lienzo interno de 1664 × 1100 píxeles. Doce vistas usan las posiciones del corte privado 1460117 y cuatro añaden en memoria un viaje de prueba para dos personas, ausente en ese corte. La hora de iluminación varía en el visor y la lluvia permanece desactivada.

| Escena completa | Llamadas antes → después | Triángulos antes → después |
| --- | ---: | ---: |
| Moto aparcada junto al mercado | 62 → 63 | 268 204 → 274 684 |
| Bicicleta aparcada | 61 → 62 | 267 047 → 269 433 |
| Moto en uso | 131 → 131 | 317 293 → 321 447 |
| Bicicleta de noche | 138 → 145 | 450 626 → 453 356 |
| Mototaxi de noche | 68 → 68 | 387 001 → 391 883 |

La mediana del incremento por vista fue de **una llamada y 4398 triángulos**. Las llamadas adicionales variaron entre cero y siete. La media de los aumentos porcentuales de triángulos fue del **1,47 %**, con un máximo del **3,78 %**. Son recuentos de trabajo enviado al dibujar esas escenas. Para evaluar fluidez, consumo de memoria o autonomía de batería hacen falta mediciones temporales en el equipo de destino.

## Reproducción

Desde la raíz del proyecto, con las dependencias locales y los navegadores de Playwright disponibles, se pueden ejecutar las pruebas sin una partida personal ni un servidor abierto.

```sh
python tests/visor/dos_ruedas.py
python tests/visor/dos_ruedas.py --webkit
python tests/visor/animacion.py
python tests/visor/animacion.py --webkit
node --test tests/visor/{escala,marchas,ruta-vial,paso-libre,residuos}.test.mjs
```

Las [pruebas de los dos niveles de detalle](../tests/visor/dos-ruedas.js) lanzan 3840 rayos para detectar cruces del bastidor con los neumáticos y revisan 64 orientaciones por modelo. Las [pruebas de mototaxi](../tests/visor/mototaxi.js) verifican 99 puntos de la cubierta y 144 posturas, además de la liberación de recursos al terminar el viaje.

Para repetir los encuadres originales se requiere acceso autorizado al mismo corte y a la revisión Git indicada. Las capturas y la partida quedan fuera del repositorio.

```sh
python tests/visor/dos_ruedas.py --corte /ruta/1460117.gz --comparar a361a60 --imagenes /tmp/ciclos-chromium
python tests/visor/dos_ruedas.py --corte /ruta/1460117.gz --comparar a361a60 --imagenes /tmp/ciclos-webkit --webkit
```
