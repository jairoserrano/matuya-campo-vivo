# Arquitectura, mobiliario y comercio de Matuya

Una casa puede recibir un mostrador, pasar por una obra o perder la luz sin cambiar de predio. El visor conserva la planta de la vivienda y dibuja los cambios que constan en el estado recibido. Los acabados, los utensilios y los productos de muestra son ilustrativos. Las decisiones sobre contratación, precios, ventas, producción y construcción siguen a cargo del motor.

## Referencias para mirar la vereda

- El [informe municipal de agosto de 2024, página 21](https://marialabaja-bolivar.gov.co/Transparencia/PlaneacionGestionyControl/SEGUIMIENTO%20AL%20PLAN%20ANTICORRUPCION%20Y%20ATENCION%20AL%20CIUDADANO%20MAYO%20-%20AGOSTO%202024.pdf#page=21) identifica una vivienda de Matuya con fachada clara y patio de tierra. La casa de tablas rosadas de la foto superior es de Chumbún. Ambas ayudan a leer la relación entre alero, calle y umbral.
- El [plan de ordenamiento de María La Baja, página 110](https://www.marialabaja-bolivar.gov.co/Transparencia/PlaneacionGestionyControl/Plan%20de%20Ordenamiento%20Territorial%20%202001%20-%202009.pdf#page=110) documenta la convivencia de caña, bahareque y bloque, con cubiertas de zinc, teja o palma. Es una referencia histórica de materiales. La frecuencia de cada modelo del visor responde a decisiones de diseño.
- Para la carpintería se consultó el [estudio de la Universidad del Norte sobre casas de tabla en Sucre](https://www.uninorte.edu.co/web/intellecta/casas-de-tabla-que-resisten-el-paso-del-tiempo). La [escuela rural El Hobo, en Bolívar](https://baq2022.arquitecturapanamericana.com/proyectos/escuela-rural-el-hobo/) orientó la ventilación pasiva, los cerramientos calados y las zonas de sombra en la escuela.

Son referencias de contexto. Las geometrías y los dibujos del atlas se generan en el repositorio. El conjunto representa una vereda posible, sin pretender reproducir direcciones reales ni deducir condiciones personales de sus habitantes.

## Qué cambia al recorrer el pueblo

| Lugar | Qué se puede comprobar |
| --- | --- |
| Viviendas | Cinco familias de fachada con cubierta a dos aguas, corredor, balcón, azotea o tablas. La pintura y la cubierta dependen del identificador del predio. La condición registrada matiza el zócalo en intervalos de cinco puntos. Hay celosías, herrajes, remates, canaletas y depósitos según la variante. |
| Fincas | Cercas laterales con el centro libre, bases bajo los postes y cinco canteros apoyados en el suelo. La cobertura vegetal de los canteros es ambiental. |
| Plaza y edificios públicos | Baldosas, gradas y accesos se apoyan en la misma superficie que los pies. Hay bancos con anclajes, faroles, señalización, campanario y un reloj de alcaldía que lee el minuto simulado. Si falta la hora, conserva la anterior. |
| [Banderas](../web/astas.js) | El eje del asta de la Alcaldía queda 80 cm más allá del extremo lateral del alero. En la escuela, el arbolado deja espacio para el movimiento de la tela. Cada pedestal comparte la posición de su obstáculo en la vista a pie. |
| Cancha | Losa verde con líneas pintadas, áreas y porterías. El bisel perimetral guía el descenso de los pies. Su contorno también recorta los senderos de tierra. |
| Obras | El solar reservado, la cimentación, los paños de bloque, la cubierta y los remates se distinguen según el avance. El andamio de una ampliación acompaña el plan de obra de la vivienda. |
| Talleres | Bloquera, compostera, quesera, molino y trapiche conservan libre el vano de entrada. Carretillas con rueda, eje, empuñaduras y carga diferenciada para bloques, harina, aceite, compost y abono. |
| Noche | Las ventanas siguen la presencia de campesinos despiertos en casa y respetan un corte de suministro conocido. Los reflejos y guirnaldas se agrupan sin añadir un foco dinámico por bombilla. |

### Banderas de la Alcaldía y la escuela

En la escala de calle, el asta de la Alcaldía mide 10 m y el tricolor mide 3 × 2 m. La franja amarilla ocupa la mitad de la altura. La azul y la roja ocupan un cuarto cada una. La escuela conserva su bandera amarilla de 2,25 × 1,20 m sobre un asta de 8,5 m.

La brisa es una animación del visor que sigue la dirección de la vegetación. Los amarres se mantienen fijos y cada hilera conserva su longitud cuando la tela se pliega. Al mirar hacia el sol, la luz atraviesa más el centro que los dobladillos. La pausa y la preferencia de movimiento reducido detienen la animación.

Ambas telas comparten una llamada de dibujo. Se omite la que queda fuera del encuadre. En dos rondas de 120 intervalos por vista en Chromium a 1920 × 1257, la Alcaldía, la escuela y la vista general mantuvieron unos 60 FPS antes y después de mover las astas. El mayor intervalo con la animación fue de 16,8 ms. Esta comprobación usa como referencia la revisión inmediatamente anterior al ajuste, `cb534bf`. La [comparación de la segunda entrega](../CAMBIOS_PR.md#rendimiento) usa la base del profesor.

## Cómo leer los mostradores

**Mercado.** El surtido de [la plaza](../web/bodega.js) usa los kilogramos de `shop.stock`. Cada tramo iniciado de 5 kg ocupa una caja, hasta nueve para maíz, arroz, plátano o fríjol y doce para ñame. Con cero se ve el cajón vacío. Si falta el dato o el comercio está deshabilitado, se cubre con un lienzo. Las cantidades exactas se consultan en el panel.

**Panadería.** Cuando el lugar `horno` tiene personal, el horno y las bandejas sustituyen las 18 cajas de plátano y maíz del primer toldo. Los otros dos puestos conservan su surtido. El arco de ladrillo, la pala, el rodillo y las bandejas permanecen aunque falte materia prima. Al terminar el turno vuelven las cajas con el inventario vigente.

Si el [motor](../campo/ritmos.py) envía `service.oven` en el lugar `horno`, el mostrador exhibe exactamente el saldo `ready` de pan frío tras las ventas del minuto. Puede haber de cero a quince unidades, incluso si una nueva tanda ya está en marcha. Si el personal se ausenta y vuelve, las bandejas se actualizan con el saldo vigente. Cada pieza mide aproximadamente 13,8 × 8,2 cm, igual que las de la pala.

| Fase recibida | Qué se ve en el horno y las bandejas |
| --- | --- |
| Sin tanda, `empty` | El cartel «Sin insumos» solo aparece cuando también quedan cero raciones de harina. Puede faltar demanda o estar terminando la jornada. |
| Amasado, `preparing` | La solera está libre. El mostrador conserva los panes de tandas anteriores que siguen disponibles. |
| Cocción, `baking` | Se iluminan las brasas. Entre los minutos 6 y 15 de la tanda, ambos incluidos, se ven las piezas de `count` dorándose dentro, hasta cuatro. En la carga y la retirada queda libre el recorrido de la pala. |
| Enfriamiento, `cooling` | El horno queda libre. La tanda aún se está enfriando y el mostrador sigue mostrando solo el saldo frío. |
| Pan listo, `ready` | El saldo se reparte entre las dos bandejas y disminuye al vender cada unidad. |

La posición y el tono de cada pieza dentro del horno son ilustrativos. La cantidad y la fase proceden del último estado recibido. Un recuento incompleto o fuera de rango muestra «Sin datos».

**Cortes sin recuento del horno.** Si falta `service.oven`, se conserva el [criterio histórico de disponibilidad](../web/existencias.js). Ilustrar una ración exige comercio activo, al menos 0,08 kg de uno de los cinco cultivos y precio positivo. Los 0,45 kg corresponden a la compra de mercado. Las muestras de estos cortes no permiten deducir una receta ni el número de panes.

| Estado | Lectura visual |
| --- | --- |
| Hay insumos | Pan de muestra y brasas. La escena no acredita ventas, producción ni unidades disponibles. |
| Insuficientes | Bandejas vacías, horno frío y placa «Sin insumos». |
| Información incompleta | Bandejas vacías, horno frío y placa «Sin datos». Los fotogramas históricos pueden carecer del inventario. |
| Comercio deshabilitado | Sin pan, brasas ni placa de escasez. |
| Sin personal | Se retira el conjunto del horno y se conserva el puesto de mercado. |

**Tiendas domésticas.** La vivienda con `h.store` conserva su puerta. El mostrador ocupa el hueco de la ventana. Los huevos, la leche o el aceite identifican el producto de la [empresa familiar](../campo/empresas.py). Su inventario es independiente del de la plaza y el visor no recibe las existencias de cada local. El postigo deja a la vista las muestras y la cartela. Un corte de luz afecta a la lámpara y conserva la posición del postigo.

El [vínculo entre empleado y local](../web/turno-tienda.js) exige la acción y la asignación «Atendiendo tienda». El empleado puede vivir en otra vivienda. En las pruebas, `destX` y `destY` volvieron a cero o conservaron un destino antiguo. El visor comprueba que la posición del empleado coincida con el centro de la vivienda o su primera celda exterior según [Paths.open](../campo/Paths.java) y [road_walls](../campo/lab.py).

Con el censo completo, el postigo calado baja en las tiendas sin atención y se retira cuando llega quien atiende. Si falta información, dos locales coinciden o un obstáculo desvía el acceso, se conserva la presentación original de las tiendas sin postigos. El visor no presume horarios.

## Escala, apoyo y coste

La [escala de calle](../web/medidas.js) es de 3,2 m por unidad gráfica. Las magnitudes regionales, el tiempo y el cálculo de viajes de BESA son independientes.

| Elemento | Medida de diseño |
| --- | --- |
| Puerta y manija | Luz de 1 × 2,12 m y manija a 1,02 m |
| Mostrador doméstico | 94,7 cm sobre el piso terminado |
| Boca del horno | 73,6 cm de ancho, umbral a 1,20 m sobre la terraza y 85,8 cm de fondo útil hasta las brasas |
| Cancha recreativa | Losa de 18,4 × 10,4 m, 14,7 cm sobre el terreno central y bisel de 89,6 cm |
| Taller y bloque | Vano de 1,12 × 2,12 m y bloque de 40 × 15 × 20 cm |

El hastial solapa el muro 2,9 cm para que las dos caras dejen de competir por el mismo píxel al caminar. La rampa del puesto de salud permite el paso. Los [perfiles de las aceras](../web/accesos.js) registran las cotas del pavimento. Las hojas, bisagras y dibujos del suelo no añaden obstáculos.

La [referencia de la boca del horno](../web/panaderia.js), `bakeryMouth`, sitúa el centro del umbral en `(−7.998, 8.944, 0.470)`. La solera de ladrillo refractario avanza 0,268 unidades hacia el fondo. Los laterales rectos dejan 0,115 unidades a cada lado del eje central hasta la altura de arranque del arco.

El atlas de carpintería mide 1024 × 512 píxeles. Las dos agujas del reloj actualizan ocho vértices al cambiar el minuto. Los postigos cercanos se incluyen o excluyen por índices en la malla de la tienda.

Los productos y los lienzos de la plaza comparten una llamada de dibujo con un máximo de 28 980 triángulos. Las cajas del primer toldo usan un lote propio para retirarlas al entrar en turno. Así se omiten 1728 triángulos de madera, además de los frutos o lienzos que cubren las cajas.

Las piezas comparten geometría y al vender se ajusta el número de instancias visibles. La prueba cuenta las luces decorativas del puesto y excluye el mobiliario permanente del mercado y los personajes.

| Configuración del puesto | Llamadas de dibujo | Triángulos |
| --- | ---: | ---: |
| Sin tanda, con el aviso de escasez | 6 | 2531 |
| Último pan en el mostrador | 6 | 2785 |
| Quince panes en las bandejas | 6 | 6369 |
| Cuatro en cocción y once disponibles | 8 | 6371 |
| Muestra de un corte sin recuento | 7 | 4579 |

El [inventario procedimental](../web/assets/arquitectura/inventario.json) contiene 66 muestras de geometría y 11 recetas de textura. Las dimensiones incluyen aleros, bases y, en el mostrador doméstico, el recorte del muro. La muestra de las banderas abarca los dos paños y la distancia que los separa al iniciar la escena. Los bytes cuentan los búferes de cada muestra. Las piezas compartidas hacen que la suma de filas sobrestime el coste de la escena. Las recetas locales se distribuyen bajo la [licencia MIT del proyecto](../LICENSE).

## Repetir la comprobación

Desde la raíz del repositorio, con las dependencias de pruebas de Matuya y Chromium de Playwright instalados, se puede usar un escenario temporal en memoria.

```sh
node --test tests/visor/astas.test.mjs tests/visor/turno-tienda.test.mjs tests/visor/existencias.test.mjs tests/visor/turnos.test.mjs
python tests/visor/fachadas.py
python tests/visor/arquitectura.py
python tests/visor/hastiales.py
python tests/visor/panaderia.py
python ops/arquitectura/inventario.py --check
```

Las tres pruebas de arquitectura, hastiales y panadería admiten `--webkit` y `--corte archivo.gz`. La de panadería recorre los saldos de cero a quince panes y los cambios de fase. Comprueba con rayos el espacio de la pala, el apoyo de los panes, las paredes, la continuidad del ladrillo y la visibilidad de las placas. Admite varios `--fotograma archivo.json.gz` y `--imagenes directorio` para aislar el frente, ambos lados, la trasera, el umbral y las bandejas. La ejecución de `python ops/arquitectura/inventario.py` actualiza el inventario después de un cambio de geometría o de textura.

En el control local del día 1021, los fotogramas de la 01:48 y las 02:57 contenían los turnos sin el inventario. El corte de las 05:30 sí mostraba los cinco cultivos a cero. Al avanzar una copia aislada desde ese último corte, las 228 observaciones de atención en seis locales coincidieron con la asociación interna de empleado y negocio. Son observaciones repetidas de los turnos de esa prueba. El resultado puede cambiar con otra partida.
