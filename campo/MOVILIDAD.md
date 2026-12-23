# Movimiento y convivencia en el espacio público

[Seguir una carrera en vivo](https://wps.jairoserrano.dev/campo.html?seguir=carrera) · [Reproducción de una prueba diurna](https://wps.jairoserrano.dev/paseo.html)

En el mapa, **Seguir a…** permite elegir niños corriendo, niñas, niños, abuelos, mujeres u hombres. La cámara sigue una identidad exterior y se puede rotar y acercar. **Siguiente** busca otra persona. **Soltar** devuelve el control de la cámara. Cuando no hay carreras disponibles aparece un aviso y se vuelve a consultar en cada actualización. El reloj del mundo nunca cambia al seleccionar una vista. Las escenas archivadas son instantes fijos.

## Qué representa el paseo

[grabar_paseo.py](../ops/grabar_paseo.py) toma una copia de la partida en un contenedor sin red, ajusta su reloj al minuto 809 y deja transcurrir 60 pasos de preparación antes de guardar 76 instantes. La muestra incluida en [paseo.json](../web/paseo.json) contiene posiciones externas de la prueba del día 193, de 14:30 a 15:45. [paseo.js](../web/paseo.js) muestra seis fragmentos seleccionados por movimiento visible en distintos momentos. Se pueden pausar, reiniciar y explorar con la cámara. No es una muestra aleatoria ni una grabación de la partida principal. Los controles de lectura no envían órdenes al servidor.

## Qué decide BESA

La opción **Evasión peatonal** requiere **Caminos**. Cuando se activan ambas, el movimiento está en el motor aunque no haya un navegador conectado. [Live.java](Live.java) conserva un agente por persona. Domestic evalúa el sueño, las comidas, el estudio, el cuidado, la actividad y la energía. Al explorar o jugar puede escoger recorridos alternos por el entorno del hogar. Entre cuatro y catorce años, con energía superior a 43, puede correr durante tres de cada cuatro intervalos de nueve minutos. Los bebés no caminan. Los mayores que buscan compañía o comparten saberes pueden pasear. Ciertos residentes de hogares a menos de 18 unidades del centro orientan su recorrido hacia la plaza entre 07:45 y 10:50 o entre 14:15 y 16:50.

Una carrera intenta un paso cada minuto, la marcha doméstica ordinaria cada dos y los paseos de mayores cada tres. Un paso de carrera consume 0,035 de energía adicional y uno de marcha 0,012. Los agentes laborales mantienen su ritmo de trabajo y ruta según React. El cuidado solicitado por un familiar con posición conocida requiere proximidad al hogar. Los horarios y las puntuaciones son hipótesis experimentales. El estado escolar sigue describiendo el horario asignado y no certifica por sí solo presencia física en el edificio.

## Reserva espacial

[Paths.java](Paths.java) usa la malla de A* con una distancia de media unidad entre celdas. En cada paso se reservan las posiciones exteriores, se ubican los familiares y se procesan trayectos. Se conserva el origen hasta terminar el turno y se verifica la celda siguiente y los lados de los movimientos diagonales. Si el paso está ocupado, se calcula un desvío con las reservas cercanas. Para servicios compartidos se admiten puestos contiguos a la entrada a través de una ruta transitable. Las labores de parcela conservan su destino. En pasos estrechos se puede esperar o ceder una celda. Cada hora cambia la prioridad del registro laboral cuando comparte parcelas. El orden de resolución y el ancho de las calles pueden afectar las esperas. No se garantiza ausencia de atascos para cualquier densidad.

Las personas dentro de casa no ocupan la calle. Al salir, al crear un agente o al migrar un mundo con posiciones superpuestas, se busca una celda libre próxima. Los familiares mantienen mapX y mapY en la partida mientras están en el exterior. El plano de rutas contiene viviendas, servicios, cierres y cercas. Las decoraciones, los árboles y el mobiliario que limitan al visitante en el navegador no están todos en esta malla. Los cuerpos pueden tocarse visualmente aunque sus centros sean distintos. Las entradas a edificios son abstractas en el motor; el visor dibuja el tramo hasta la puerta ([GESTOS.md](../docs/GESTOS.md)).

## Auditoría y visualización

En Laboratorio se muestran las personas exteriores, cuántas corren y cuántas esperan paso en el minuto actual. Los desvíos, esperas y cesiones son conteos acumulados de respuestas, no personas únicas. El censo expone gait, passage, yieldTo y waiting cuando corresponda. El registro individual de actividad laboral conserva el tipo de maniobra y el identificador del otro participante. En [marchas.js](../web/marchas.js) se interpolan hasta ocho pasos enviados en /live. Cuando el navegador pierde más pasos, actualiza la posición sin inventar un trayecto largo. El movimiento de extremidades es una interpretación visual. Las formas son estilizadas, con curvas suavizadas, animación articulada, ropa y accesorios, sin escaneo corporal.

Las pruebas [test_pasos.py](../test_pasos.py) verifican cruces de frente y perpendiculares, un destino compartido, desactivación y desplazamientos familiares con agentes BESA. Para reproducirlas en el contenedor con el repositorio montado, ejecutar python -m unittest -v test_pasos. Una prueba adicional con una copia del pueblo comprobó la unicidad de coordenadas exteriores al final de cada paso durante intervalos seleccionados de mañana y tarde. Los saltos de reloj de esa prueba impiden interpretar sus frecuencias como tasas diarias.
