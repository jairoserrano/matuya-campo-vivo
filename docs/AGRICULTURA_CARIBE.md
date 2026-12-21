# Agricultura y animales de Matuya

Este experimento actualiza la representación de las cinco especies de [campo/crops.json](../campo/crops.json) y de las dos especies de [campo/granja.py](../campo/granja.py). BESA conserva la semilla, la parcela, los inventarios, los propietarios, las cosechas y los resultados de cada oficio. El visor no escribe en la partida.

## Del dato al dibujo

| Estado que llega al visor | Respuesta visual | Alcance |
| --- | --- | --- |
| Cultivo, ciclo y porcentaje de crecimiento | Plántula, desarrollo vegetativo, formación de rendimiento y maduración | Los cortes del 15 %, 50 % y 85 % siguen [Agronomy.stage](../campo/agro.py). La última etapa se mantiene al llegar al 100 %. |
| Preparación, espera de semilla, ciclo inactivo o crecimiento en cero | Tierra sin plantas ni tutor nuevo | La cosecha retira el follaje al reiniciarse el ciclo. El dibujo nunca estima cuántos kg se cosecharon. |
| Porcentaje de agua y lluvia diaria | Tono del suelo, microrelieve y rugosidad | La humedad visual interpola la cantidad de agua disponible. La lluvia diaria tiene una aportación acotada. El contador acumulado de anegamientos queda fuera del cálculo. |
| Indicadores de sequedad y plaga | Cambio de tono del follaje y variación localizada en algunos ejemplares | El visor espera la señal de sequedad del motor. La distribución del daño es ilustrativa. |
| Potrero y cantidades por hogar | Una res o una gallina por unidad en el inventario disponible, ubicada en el potrero o el patio | Se conservan la posición de ordeño, la envolvente de cada res y el espacio del cuidador. |
| Oficio activo y minuto | Durante el ordeño se modera la flexión de la primera res. Al alimentar se acentúa el picoteo. De noche se atenúan ambos gestos. | El trayecto hacia el animal aún no activa el gesto. El gesto no consume alimento ni genera productos. |

**Apoyos.** La comprobación de las patas dejaba pasar casos en los que el pico terminaba sobre un escalón. En el corte de prueba se encontraron 15 desniveles ascendentes y 14 descendentes bajo el pico de 1212 gallinas. Al comprobar también el recorrido de la cabeza se conservaron las 1212 y se evitaron los 29 desniveles. El chequeo se realiza al ubicar el grupo. Los gestos posteriores reutilizan estos apoyos.

**Interpolación visual.** El porte crece con el porcentaje de desarrollo. El pliegue de una hoja, la aparición de un racimo, el llenado de una panícula y los cambios de tono ilustran la etapa del motor. La pérdida acumulada no indica cuántas hojas quedan. Los modelos conservan esa incertidumbre. Los cambios de pose y el viento se congelan al pausar.

**Decoración ambiental.** Las matas bajas del lindero, la hojarasca, las manchas de pelo, los gestos en reposo y la brisa son ilustrativos. Se generan de forma reproducible. Las matas se recortan por el polígono de la parcela, los muros y el acceso al taller. No crean agentes, destinos ni obstáculos en la simulación.

**Repetición.** [El archivo](../campo/replay.py) solo conserva especie, crecimiento y sequedad. La vista anterior descartaba las plantas al faltar el ciclo y consultaba la distancia 3D con un centro de dos coordenadas. Ahora se usa un centro a nivel de la tierra y se muestra la etapa cuando hay crecimiento positivo. La humedad ausente se representa con un tono intermedio. El registro original se mantiene intacto.

**Talleres.** Desde la calle se lee el nombre en una placa de madera anclada al dintel. Desde el plano se recupera la etiqueta flotante sobre la cubierta. El cambio conserva el espacio de la puerta, respeta la opción de nombres y reutiliza la misma textura en ambas vistas.

Si el punto de trabajo se ubica dentro de la parcela, la siembra y la vegetación baja dejan libre el paso desde el centro del primer lindero, donde [se abre el portón](../web/estates.js). También se despeja el frente del taller. Es un ajuste de la distribución visible de las plantas, independiente del trazado de rutas, la superficie productiva y la geometría de la cerca.

## Patios, potreros y cuidados

El [destino de la faena](../campo/faenas.py) de alimentación queda a 0,9 y 1,1 unidades del hogar. [Paths](../campo/Paths.java) ajusta ese punto a una cuadrícula de media unidad. En dos cortes locales con 135 patios, la vista anterior al ajuste situaba el centro de 550 de las 1212 aves dentro de los límites de las vías, incluidos los callejones. En 67 patios había un ave demasiado cerca del punto redondeado de atención. En seis, el pico podía entrar en el espacio de los pies. Estas cifras describen geometría de la escena.

El [visor](../web/granja.js) reserva el radio del trabajador y el alcance de pico, cola y dedos al distribuir las aves por los laterales y el fondo del patio. Primero prueba orientaciones hacia la faena. Para elegir un apoyo comprueba también suelo, muros, vías y estacionamiento. Si llega una moto conserva las posiciones que siguen libres. En ambos cortes permanecieron las 1212 aves y las 124 reses. Ninguna de las aves ocupó una vía o el espacio reservado al cuidador. Si se agotaran los lugares seguros, el visor dejaría sin dibujar los ejemplares que no quepan y conservaría el inventario recibido.

Los [gestos](../web/corral.js) dependen de la hora y de la faena presente en ese lugar. Las aves próximas al cuidador que tienen paso directo aumentan el picoteo. También alternan las patas al rascar y mantienen un apoyo en el suelo. La vaca del puesto de ordeño mantiene fijas las cuatro pezuñas y reduce la inclinación del cuello. La mandíbula mueve el labio inferior al masticar y la cola se agita por momentos. Las referencias de comportamiento son [Poultry Extension sobre búsqueda de alimento](https://poultry.extension.org/articles/poultry-behavior/normal-behaviors-of-chickens-in-small-and-backyard-poultry-flocks/) y el [estudio de pastoreo y rumia de AGROSAVIA](https://revistacta.agrosavia.co/index.php/revista/article/download/257/261/738#page=3). Los ritmos y la respuesta de proximidad son decisiones visuales.

El [modelo de granja](../campo/granja.py) registra cantidades por hogar. Carece de rutas y estados individuales para cada animal. El visor limita los gestos al lugar asignado, sin deducir de ellos entregas de leche, huevos ni consumo de alimento. Las aves siguen fuera del cálculo de rutas de los peatones, por lo que un transeúnte aún puede coincidir con un ave. Las comprobaciones de espacio se refieren a los objetos y al punto de trabajo, sin introducir obstáculos en BESA.

## Escala y referencias

El visor de calle usa [3,2 m por unidad](../web/medidas.js). La escala regional de percepción y el área productiva de BESA se mantienen independientes. Las medidas de esta tabla describen modelos nominales al final del ciclo. La talla varía por instancia. Una mata de arroz representa un grupo de tallos. Las separaciones de las filas son una muestra visual y no sirven para estimar rendimiento por hectárea.

| Especie | Diseño adoptado | Dimensiones nominales y fuentes |
| --- | --- | --- |
| Plátano | Pseudotallo con vainas, copa espiral, hojas anchas con desgarros, raquis curvo, manos de frutos y bellota violácea. | Pseudotallo de 2,44 m y altura total de 4,11 m. [Catálogo de AUNAP](https://aunap.gov.co/documentos/OGCI/CATALOGO-MATERIAS-PRIMAS-3.pdf#page=4) y [Universidad de Florida](https://edis.ifas.ufl.edu/publication/MG040/pdf#page=2). |
| Maíz | Caña, hojas alternas, mazorca lateral con envoltura y sedas, espiga terminal. | Altura de 1,87 m. Base de la mazorca a 0,89 m. [AGROSAVIA, V-115 del Caribe húmedo](https://www.agrosavia.co/media/mkkhnlwb/2-ficha_ma%C3%ADz-v-115.pdf#page=1) y [Universidad de Minnesota](https://extension.umn.edu/agriculture/crop-production/corn/growth-and-development). |
| Arroz | Macollos, hojas estrechas, hoja bandera, panícula sostenida por la caña e inclinada al madurar. | Altura de 1,05 m. [Fedearroz](https://thinker.fedearroz.com.co/wp-content/uploads/2024/12/CARTILLAVARIEDADES_-1-1.pdf#page=22) y [PhilRice](https://www.philrice.gov.ph/wp-content/uploads/2023/05/Rice-Breeding-Manual_May-2023.pdf#page=42). |
| Ñame | Enredadera con pecíolos, hojas acorazonadas y guía vertical. El tubérculo permanece bajo tierra. La espaldera se interrumpe al encontrar un taller. | Altura de guía de 1,60 m. Filas a 1 m, plantas a 0,50 m, postes hasta cada 8 m. [AGROSAVIA, Caribe húmedo](https://www.agrosavia.co/productos-y-servicios/oferta-tecnol%C3%B3gica/l%C3%ADnea-agr%C3%ADcola/ra%C3%ADces-y-tub%C3%A9rculos/recomendaciones-protocolos-y-metodolog%C3%ADas/657-recomendaciones-de-siembra-tutorado-y-control-de-malezas-en-%C3%B1ame-espino) y [Universidad de Puerto Rico](https://www.uprm.edu/sea/wp-content/uploads/sites/351/2025/10/YAM-IPM-GUIDE-.pdf#page=5). |
| Fríjol | Porte arbustivo, primeras hojas simples, folíolos ovados en grupos de tres, flor axilar y vainas. | Altura de 0,62 m. [NC State Extension](https://plants.ces.ncsu.edu/plants/phaseolus-vulgaris/). |
| Vaca | Cuello articulado, cruz, papada, corvejones, pezuñas hendidas y ubre alineada con el balde y las manos. | Altura máxima del lomo en la malla de 1,37 m. [Anatomía de Purdue](https://www.extension.purdue.edu/county/hancock/_docs/mini-dairy.pdf#page=7) y [ganado del Caribe colombiano en FAO](https://www.fao.org/4/i2200t/i2200t12.pdf#page=3). |
| Gallina | Cuello flexible, pico, cresta, barbillas, rémiges, cola, tarsos y dedos con tres apoyos delanteros y uno posterior. | Hasta 0,58 m con el cuello extendido. [Poultry Extension](https://poultry.extension.org/articles/poultry-anatomy/external-anatomy-of-chickens/) y [diversidad morfológica de las gallinas en Sucre](https://doi.org/10.21897/rmvz.2599). |

Las referencias orientan la anatomía y el contexto regional. El estado recibido carece de datos de cultivar y raza. Todos los modelos se construyeron localmente a partir del código. Las fuentes se consultaron sin incorporar sus fotografías ni sus mallas.

## Monte, claros y ribera

El [perfil BL-131 del IGAC](https://biblioteca.igac.gov.co/janium/Documentos/BOLIVAR%20WEB.pdf#page=219) registra campano y palma de vino en María La Baja. El [samán de copa abierta](https://www.biovirtual.unal.edu.co/nombrescomunes/es/detalle/ncientifico/16905/) y la [palma de vino](https://publicaciones.fedepalma.org/index.php/palmicultor/article/view/13491) orientan dos siluetas del [arbolado](../web/arbolado.js). La distribución y abundancia de especies son ilustrativas. El motor comunica los lotes y el avance del desmonte sin identificar cada especie.

- Las copas anchas tienen horquetas y follaje por estratos. Las palmas conservan doce hojas arqueadas al cambiar de distancia. En el terreno llano el arranque de las frondas está entre 9,6 y 15,4 m del suelo. Las cicatrices del tallo, las vetas y el corte de la madera comparten un mapa de 256 × 256 píxeles generado en el navegador.
- En el [horizonte](../web/horizonte.js) cada raíz exterior se ajusta a la altura del triángulo visible. Los arbustos bajos respetan los claros, los pasos y la salida del oeste. Al alejar la cámara se descartan los detalles del suelo bajo las copas y los troncos del fondo. Los árboles del mapa y los restos de tala siguen visibles.
- [El trazado de la tala](../web/claros.js) sigue fijando trozas y tocones. Las astillas y las sombras de contacto acompañan esas posiciones. Un lote abierto queda libre. Los anillos de la madera son una textura y carecen de valor para inferir edad o inventario.
- La [ribera](../web/ribera.js) usa el mismo eje en el campo y su prolongación exterior. Los bancos de arena, las piedras, la enea y el gramalote toman como referencia la [vegetación de aguas dulces de la región](https://www.invemar.org.co/redcostera1/invemar/docs/zcatlantico.pdf#page=186). El ancho aparente varía dentro del margen reservado de 1,65 unidades por lado. Las ondas y el brillo se calculan en la superficie con el reloj del visor. Esta técnica no simula caudal, inundaciones ni reflejos de los objetos vecinos.

### Cómo comparar el mismo paisaje

[La prueba en navegador](../tests/visor/bosque.py) abre un corte local de 124 unidades de ancho en Chromium y WebKit. Conserva la hora y fija once encuadres. Con una revisión de comparación produce 44 imágenes y un índice HTML. Verifica también las coordenadas de árboles, copas y calles, los lotes y las matrices de las piezas de tala. Para repetirla se necesita el corte de lectura en gzip y la revisión indicada en el historial local de Git.

```sh
node --test tests/visor/bosque.test.mjs tests/visor/arbolado.test.mjs tests/visor/claros.test.mjs
python tests/visor/bosque.py "$CORTE" --base a361a60 --salida /tmp/bosque
```

En la comparación con `a361a60` se conservaron 208 árboles urbanos, 1501 troncos del perímetro, 69 lotes y 372 piezas de tala. En la vista global fija de la lámina, ambos navegadores registraron 314 107 triángulos y 56 llamadas en la base, frente a 314 465 y 58 con los cambios. Los números dependen del corte y la cámara.

En una medición separada con animación, se usó [el cronómetro gráfico](../tests/visor/rendimiento_agricola.py) con Chromium en un Mac M5 Pro, a 1800 × 1332 píxeles. En la vista general, tres rondas alternas de 100 intervalos por versión dieron una mediana de 2,66 ms de GPU en la base y 2,86 ms en el ensayo. El percentil 95 entre dibujos pasó de 17,4 a 17,5 ms. Las dos series se mantuvieron cerca de 60 dibujos por segundo. La muestra cubre una cámara estable con el corte servido desde memoria y sin carga de red. El coste adicional puede ser mayor en otros dispositivos.

## Coste y reproducción

- [Botánica](../web/botanica.js) genera una geometría indexada por especie, fase y detalle cuando se necesita. Los niveles de distancia conservan la misma semilla y raíces compartidas. El visor recorta tramos de filas antes de enviarlos a la GPU. La vista global utiliza un atlas.
- [Parcelas](../web/parcelas.js) separa las guías rígidas y los matojos. El terreno usa un mapa periódico de relieve, gradiente y terrones. La brisa y el nervio de cada hoja se calculan en el shader. La caché descarta parcelas ocultas cuando sobrepasa 64 entradas.
- [Anatomía](../web/anatomia-rural.js) comparte mallas con tres niveles y el mismo mecanismo de articulación del cuerpo humano. La señal de [granja](../web/granja.js) actualiza los animales cercanos como máximo 30 veces por segundo en una vista estable. El observador conserva sus colisiones originales.
- El césped del potrero reutiliza los mapas del terreno. En primer plano se descartan los animales fuera de cámara antes de calcular sus gestos. Las patas de todas las gallinas cercanas se dibujan juntas con una sola llamada adicional. La mandíbula utiliza los mismos atributos articulares que el cuello.
- El [inventario](../web/assets/agricultura/inventario.json) registra las mallas, los mapas y la receta del atlas. El hash y los bytes corresponden a la representación en memoria antes de instanciarla. Las texturas no requieren descargas de servicios externos. El informe tampoco se carga durante el recorrido.

Con Node 22.15 o posterior, desde la raíz del repositorio, se puede reconstruir el inventario y verificar las dimensiones y los apoyos.

```sh
node ops/agricultura/inventario.mjs
node ops/agricultura/inventario.mjs --check
node --test tests/visor/*.test.mjs
```

Las pruebas de navegador emplean las dependencias habituales del repositorio. Sin una muestra, la primera prueba crea un mundo temporal con BESA. Para comprobar también los animales se usa un corte local de lectura en gzip con la granja activa y sin pausa, nombrado con el número del paso. El corte permanece fuera de Git. [La prueba de granja](../tests/visor/granja.py) añade en memoria un patio aislado para comparar el trayecto y la atención, la presencia de un muro, el estacionamiento, la noche y el encuadre parcial. El panel de datos y las partidas guardadas quedan intactos.

```sh
python tests/visor/agricultura.py
python tests/visor/agricultura.py "$CORTE" --webkit
python tests/visor/granja.py "$CORTE"
python tests/visor/granja.py "$CORTE" --webkit
```

## Medición aislada del frente agrícola

El ensayo compara la base `aa05df9` y `00f9256` en un Mac con M5 Pro, 24 GB y Chromium 160.0.8195.19 con aceleración gráfica. Se usó el mismo corte local en memoria, la misma cámara por escena y un lienzo de 1800 × 1332 píxeles. Las siete escenas cubren una vista general, el campo a media distancia y cinco visitas A pie. Las columnas presentan la mediana de tres rondas por versión en orden alterno. Cada ronda tomó 150 intervalos entre dibujos y 25 consultas asíncronas de GPU por escena.

| Escena | GPU en ms, base → ensayo | p95 entre dibujos en ms | Llamadas por cuadro | Triángulos por cuadro |
| --- | ---: | ---: | ---: | ---: |
| General | 2,15 → 2,55 | 34,3 → 34,1 | 42 → 43 | 307 912 → 346 052 |
| Campo | 3,21 → 2,90 | 34,1 → 34,2 | 43 → 55 | 277 252 → 383 154 |
| Arroz | 2,10 → 3,51 | 34,1 → 34,2 | 63 → 66 | 376 466 → 444 388 |
| Plátano | 1,47 → 3,43 | 34,0 → 34,1 | 53 → 58 | 305 786 → 406 833 |
| Maíz | 2,69 → 3,09 | 34,2 → 34,1 | 93 → 96 | 526 002 → 678 764 |
| Reses | 1,75 → 1,53 | 34,3 → 34,1 | 71 → 73 | 248 634 → 301 835 |
| Gallinas | 1,81 → 2,25 | 34,2 → 34,1 | 85 → 84 | 489 118 → 498 238 |

El mayor coste adicional de GPU se registró en el platanal, con 1,96 ms más por dibujo. Las dos series se mantuvieron cerca de 30 dibujos por segundo. Ninguno de los 6300 intervalos superó 50 ms. Esta muestra cubre cámaras estables, una vez que la escena ha cargado. La cadencia del navegador, la variación entre pasadas y la falta de conexión a un servidor durante el ensayo limitan las conclusiones. La medición precede al ajuste del dintel de los talleres y a la integración de los demás frentes. Para valorar el conjunto conviene repetirla en la rama integrada.

```sh
python tests/visor/rendimiento_agricola.py "$CORTE" --base aa05df9 --vueltas 3 --cuadros 150
```

El comando imprime una línea JSON por ronda y versión. Si el navegador no ofrece `EXT_disjoint_timer_query_webgl2`, los tiempos de GPU quedan vacíos. El programa omite las visitas sin animales o sin cultivos activos en el corte elegido.
