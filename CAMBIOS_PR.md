# Matuya · Segunda entrega del visor y la simulación

**En el turno de prueba, el molino entregó harina para 15 panes. Se vendieron 14 y se registró uno como merma.** Ahora se puede seguir cada tanda desde el molino hasta el mostrador. En el campo también se puede comprobar qué semilla queda en cada parcela, cómo crece el cultivo y qué hace cada persona entre los surcos.

| Base del 20 de diciembre | Segunda entrega |
| --- | --- |
| [`dd2c71f`](https://github.com/jairoserrano/matuya-campo-vivo/tree/dd2c71f2754bf28d284aa31e2149ae884d0c57f1) ya incluía la [primera PR](https://github.com/jairoserrano/matuya-campo-vivo/pull/1) y los [diez cambios siguientes del profesor](https://github.com/jairoserrano/matuya-campo-vivo/compare/7b43e6de405d29b4b4e642c7dcf0af56b3ece896...dd2c71f2754bf28d284aa31e2149ae884d0c57f1). | Esta propuesta reúne las mejoras del visor y el motor con los [once cambios posteriores del profesor](https://github.com/jairoserrano/matuya-campo-vivo/compare/dd2c71f2754bf28d284aa31e2149ae884d0c57f1...3bf107dbc8ef5be507b360d19149414cc9c28e34), hasta `3bf107d`. |
| ![Panadería de madrugada antes](docs/comparacion/caribe/pan-horno-antes.jpg) | ![Panadería de madrugada después](docs/comparacion/caribe/pan-horno-despues.jpg) |

*Panadería del mercado, día 1028 a la 01:31. Ambos visores muestran el mismo estado. En la segunda entrega se distinguen el horno y el lugar donde trabaja el panadero.*

[33 comparaciones visuales](#comparaciones-visuales) · [Motor](#cambios-en-el-motor) · [Visor](#cambios-en-el-visor) · [Integración](#integración-con-el-trabajo-del-profesor) · [Rendimiento](#rendimiento) · [Pruebas](#cómo-verificar-la-entrega)

## Qué se puede comprobar

- **En una parcela**, cambiar de maíz a arroz conserva por separado la semilla recibida. Al volver al maíz, se puede aprovechar la reserva que quedó en esa parcela.
- **En el mercado**, la hora de llegada, las existencias, el saldo y la presencia de ambas partes determinan si hay venta. El recibo permite verificar el cobro.
- **A pie**, se ven las manos sobre las herramientas, las plantas en distintas fases y los apoyos de las ruedas. El visitante puede agacharse y acelerar sin cambiar el ritmo de los habitantes.
- **Al abrir el campo**, la mayor pausa bajó de **283,4 a 33,3 ms** en la prueba de Chromium. El primer dibujo completo tardó **172,7 ms más**. El navegador puede responder entre etapas de carga.

## Cambios en el motor

Estas reglas pueden modificar una partida. Para estudiar su efecto conviene conservar el mismo estado inicial y las mismas opciones del laboratorio.

| Caso | En la base | En la segunda entrega | Qué mejora o puede cambiar |
| --- | --- | --- | --- |
| [Semillas y editor](campo/semillas.py) | Una reserva podía pasar al cultivo siguiente o perder parte de lo ya recibido. | Cada entrega parcial se suma una vez. La reserva identifica la especie y la versión de siembra. El editor descuenta semilla disponible y separa las reservas antiguas de origen incierto. | Se puede conciliar el inventario por especie. Pueden cambiar el gasto, la fecha de siembra y la cosecha. |
| [Preparación del terreno](campo/preparacion.py) | Una tarea pendiente podía sobrevivir a la sustitución del cultivo. | El trabajo solo completa la siembra vigente. Se marca la preparación antes del balance diario. Convertir el lote en potrero cancela la orden y conserva los insumos aprovechables. | Se evita que el trabajo de un ciclo adelante otro. |
| [Drenaje](campo/agro.py) | El cálculo podía conservar datos de drenaje del día anterior. | El balance usa los datos del día y limpia el estado del ciclo al cambiar de uso. | El riesgo de pérdida por anegamiento refleja el balance pertinente. |
| [Vía de salida](campo/via.py) | Los controles manuales y los cierres por lluvia podían discrepar. | Ambos consultan el mismo estado de la vía. El fin del temporal respeta el cierre manual. | Un vehículo puede tener que esperar hasta que se reabra la salida. |
| [Fábricas y recorridos](campo/talleres.py) | El destino podía quedar dentro de la fábrica o en una zona ocupada. | Se reserva espacio para la fachada y el acceso, y se fija el punto de trabajo en la cuadrícula de rutas. Se comprueban la carga y la llegada antes de registrar la entrega. | Se reducen los destinos inaccesibles y las entregas a distancia. Pueden variar los trayectos y los tiempos. |
| [Horno y existencias](campo/panaderia.py) | La ración podía descontarse de un producto disponible en tienda sin que hubiera pan preparado. | El horno emplea harina entregada o su equivalente en maíz. Registra amasado, cocción, enfriamiento, venta y merma. Si el molino deja harina en consignación, la venta liquida el pago al productor. | Se puede seguir cada tanda y distinguir la falta de producto de la falta de dinero. |
| [Fila, caja y entrega](campo/ritmos.py) | La visita y el tiempo de actividad podían bastar para descontar dinero y producto. | La fila se ordena por llegada. Con `sinMagia`, cada caja comprueba que el mismo cliente y quien atiende permanezcan a su alcance durante tres minutos simulados. La compra deja un recibo. | Retirarse puede interrumpir la operación. La entrega conserva su lugar en la fila y evita un segundo cobro. |

**Supuestos de la panadería.** Con `sinMagia`, comercio y ritmos activos, una tanda admite hasta cuatro panes. Se asignan 4 minutos al amasado, 14 a la cocción y 2 al enfriamiento. Cada pan usa 80 g equivalentes de maíz. Son parámetros del modelo que el profesor puede revisar. Los tres minutos de caja son independientes del tiempo de horno.

**Origen de los residuos.** En **Vida → Aseo del pueblo → Origen de los residuos** se separan la afluencia y el azar. Se conserva la [regla de la base](campo/municipal.py) que evalúa cinco lugares cada quince minutos entre las 06:00 y las 19:45. La probabilidad aleatoria es del 50 % en el mercado y del 20 % en los demás lugares. Por eso pueden aparecer residuos en una calle vacía. En el día 1032, entre las 05:30 y las 15:40, se registraron 142 unidades por afluencia y 60 por azar. Se retiraron 140. El registro es agregado y evita atribuir la basura a una persona concreta.

## Cambios en el visor

La escala de calle se mantiene en **3,2 m por unidad gráfica**. Esta [medida del visor](web/medidas.js) es independiente de la escala regional del motor. El movimiento entre surcos, los gestos y la cámara se calculan en el navegador. Estas animaciones conservan la posición lógica, el reloj y el consumo de energía que comunica BESA.

### Personas y desplazamientos

| Área | En la base | En la segunda entrega y ventaja |
| --- | --- | --- |
| [Habitantes](docs/HABITANTES_DIGITALES.md) | Las articulaciones, las manos y la ropa resultaban rígidas de cerca. | Rostros y manos por edades, rasgos estables por habitante, cabello, prendas y calzado articulados. Es más fácil reconocer a una persona al cambiar de vista o actividad. |
| [Oficios y cuidados](docs/GESTOS.md) | Varias labores parecían una conversación. | El gesto sigue la acción efectiva. Se distinguen los útiles, la dirección de la mirada, el agarre y la espera. El traslado de un herido coordina al paciente y a dos auxiliares cuando están presentes. |
| [Trabajo en parcela](web/faena.js) | El trabajador podía repetir la labor en un punto fijo. | Avanza por tramos entre hileras, hace pausas y recoge el útil al desplazarse. Se comprueba el espacio de la herramienta junto a otros cuerpos y objetos. |
| [Vehículos](docs/VEHICULOS_CARIBE.md) | Podían verse ruedas, conductores, pasajeros y apoyos desalineados. | Bicicletas, motos y mototaxis ajustan ruedas, pedales, manillares, estribos, luces y estacionamiento. Se distingue quién conduce, quién viaja y dónde se apoya el vehículo. |
| [A pie](web/caminata.js) | El visitante observaba desde una sola altura. | **C** alterna agacharse y levantarse. **Mayús** permite acelerar en ambas posturas. De pie se recorren 2,4 o 5,6 m/s y agachado 1,18 o 2,12 m/s. **E** permite consultar la obra señalada. |
| [Cancha y balón](web/dominadas.js) | Los senderos manchaban la losa y las dominadas interrumpían la marcha. | El piso tiene transiciones continuas. El balón de doce pentágonos y veinte hexágonos gira, alterna de pie durante la marcha y conserva el ritmo al detenerse. Los jugadores comparten el balón de la cancha. |

### Campo, animales y pueblo

| Área | En la base | En la segunda entrega y ventaja |
| --- | --- | --- |
| [Cultivos y terreno](docs/AGRICULTURA_CARIBE.md) | Costaba distinguir fases de crecimiento y estados del suelo. | Maíz, arroz, plátano, fríjol y ñame se distinguen por porte, hojas y frutos. Los surcos, el agua, la sequedad, la maduración y la plaga cambian la imagen. Se ve tierra en preparación mientras se espera la siembra. |
| [Bosque y ribera](web/arbolado.js) | Las copas y el fondo repetían siluetas. | Ramas, hojas, palmas, laderas, claros de tala y orillas comparten el trazado del mapa. Al colocar árboles se reserva paso junto a vías, aleros y talleres. |
| [Granja](web/granja.js) | Era difícil relacionar el animal con su hogar y la faena. | Gallinas y reses reflejan los datos de patios y potreros. El picoteo, el pastoreo, el ordeño y la alimentación se coordinan con el cuidador y los apoyos del suelo. |
| [Casas, obras y servicios](docs/ARQUITECTURA_CARIBE.md) | Paredes y remates se superponían al mover la cámara. | Se ajustan techos, fachadas, rejas, puertas y escalones. Las obras reflejan su avance, la luz doméstica sigue al suministro y el reloj usa la hora del campo. Se despejan accesos al puesto de salud y la escuela. |
| [Banderas](web/astas.js) | El asta de la Alcaldía atravesaba el alero y tres bloques rígidos formaban la bandera. | Las astas de la Alcaldía y la escuela tienen bases propias y dejan paso. La brisa del visor mueve la tela desde los amarres hasta la punta. A contraluz, el sol ilumina los pliegues por ambas caras. |
| [Puestos y talleres](web/turnos.js) | Los personajes podían quedar lejos del horno o del mostrador. | El panadero se acerca al horno, a las bandejas y al despacho. Se separan caja, fila y entrega. Los rótulos y el surtido ayudan a distinguir un local atendido, uno sin existencias y una repetición sin datos. |
| [Plaza y aseo](web/plaza.js) | Agua uniforme, flores geométricas y recogida poco visible. | La fuente tiene piedra, mosaicos, chorros, gotas, espuma y ondas. Ocho jardineras con cayenas y bordes de 22 cm dejan libres los bancos. Papeleras, escoba y bolsas permiten seguir la limpieza. Se dibujan hasta 32 residuos por lugar. |

### Navegación, carga y continuidad

| Área | En la base | En la segunda entrega y ventaja |
| --- | --- | --- |
| [Cabecera común](web/cabecera.js) | Los controles cambiaban de lugar según la página. | Las 13 páginas comparten navegación y conservan las acciones del contexto, los permisos por rol, la cuenta, el laboratorio y las descargas. En anchos reducidos, **Más** y **Acciones** reúnen los accesos. |
| [Calidad y distancia](web/calidad.js) | El detalle cambiaba bruscamente al acercarse. | Ajuste automático y perfiles Bajo, Medio, Alto y Ultra. Se pueden afinar resolución, sombras, texturas, vegetación, alcance y detalle humano. El navegador recuerda la preferencia para el campo y las repeticiones. |
| [Recargas](web/actualizacion.js) | Era posible perder la posición al cambiar el trazado. | El aviso conserva el último mapa compatible. Si se aplaza, se detienen sus consultas y ediciones mientras el servidor continúa. **Actualizar mapa** recupera cámara, orientación, postura y parcela. |
| [Recursos gráficos](web/recursos.js) | La preparación del escenario concentraba trabajo al abrir. | La carga se reparte en etapas. Se comparten mallas, texturas y modelos locales. Las descargas pueden cancelarse y una figura simplificada mantiene la vista si falla la anatomía. El [identificador de versión](deploy.py) también detecta cambios de estilos y datos del modelo. |

## Integración con el trabajo del profesor

La base ya traía las mejoras de movilidad, auxilio y escala de la primera PR, además de los primeros circuitos de recursos, las faenas, la selva, los potreros, el clima regional y el seguimiento térmico de los cultivos.

Los once cambios posteriores del repositorio del profesor incluyen baldíos y adjudicación, reserva comunal, corrección de despensas, parámetros, consulta del historial, emociones, productividad, índices, recursos, metas, perturbaciones, formación, población, clima, biomasa, yuca y abasto. La propuesta conserva esas reglas y sus opciones del laboratorio.

| Función incorporada por el profesor | Adaptación de esta entrega |
| --- | --- |
| Parámetros y permisos | El panel se mantiene en la cuenta y también se abre desde Investigación en una partida local sin inicio de sesión. El lector puede consultar y el administrador conserva la edición. |
| Metas de BESA y semillas | La decisión de compra y la búsqueda diaria comparten una sola reserva de la siembra vigente. La solicitud de apoyo a un vecino se distingue del auxilio médico. |
| Yuca | Con la opción habilitada, el editor permite sembrarla. El visor representa tallos y hojas palmeadas. A distancia reutiliza la textura del ñame. |
| Abasto, consignación y fábricas | Se ve la lista del pedido, el vale de retiro y la carretilla de regreso con bloques, bultos o herramientas. El taller representa cinco niveles de existencias. El rótulo da la cifra y **Explorar** sigue la fábrica si cambia de sitio. |

Las opciones `abasto`, `metasTesis` y `yuca` se comprobaron en casos de prueba separados. Permanecieron desactivadas en la partida local de referencia. Las fuentes del modelo se detallan en [La tesis dentro de Matuya](campo/TESIS.md), [Abastecimiento](campo/SIN_MAGIA.md) y [Lector del historial](docs/LECTOR.md).

## Rendimiento

**Ambas versiones mantuvieron unos 60 FPS en los ocho recorridos.** La segunda entrega redujo el tiempo de CPU en todos y aumentó el de GPU en seis. En la vista general se pasó de 4.491 a 65 órdenes de dibujo por cuadro. La agrupación de objetos permite representar más detalle con menos trabajo de preparación.

### Apertura y entrada a pie

| Medida | Base | Segunda entrega | Lectura |
| --- | ---: | ---: | --- |
| Mayor pausa al abrir | 283,4 ms | 33,3 ms | Un 88 % menos de bloqueo entre cuadros. |
| Tiempo hasta completar el primer dibujo | 295,6 ms | 468,3 ms | Se esperan 172,7 ms más antes de ver la escena completa. |
| Tiempo de la primera llamada de dibujo | 125,5 ms | 10,5 ms | El navegador prepara los materiales antes de dibujar. |
| Mayor pausa al entrar a pie | 16,8 ms | 16,7 ms | Ambas versiones se mantienen cerca de un cuadro a 60 Hz. |
| Programas gráficos nuevos al entrar a pie | 5 | 0 | Los materiales de calle ya están preparados. |

La carga por etapas permite que el navegador atienda la interfaz mientras prepara el pueblo. Si se dispone de `KHR_parallel_shader_compile`, el visor adelanta la compilación de los materiales. También evita repetir la actualización de habitantes al recuperar el panel de sociedad.

[Datos de apertura](docs/comparacion/caribe/apertura.csv) · Se alternaron cinco rondas por versión con el mismo estado del paso 1.499.616. La tabla muestra la mediana de cada medida. El reloj empieza al leer el estado, con los módulos cargados. La ventana fue de 1440 × 900 con densidad 2. La altura del lienzo varió dos píxeles por la cabecera.

### Recorridos con la escena cargada

Cada celda sigue el orden **base → segunda entrega**. CPU p95 indica el tiempo que cubre el 95 % de los cuadros al preparar y enviar el dibujo. GPU p50 indica el tiempo mediano de dibujo en la tarjeta gráfica. Ambos trabajos pueden solaparse.

| Lugar | CPU p95, ms | GPU p50, ms | Órdenes por cuadro | Triángulos por cuadro | FPS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vista general | 7 → 2,1 | 2,59 → 2,36 | 4.491 → 65 | 330.486 → 332.750 | 60,02 → 60 |
| Camino | 6,9 → 2,7 | 1,81 → 1,65 | 3.855 → 82 | 509.260 → 561.406 | 60 → 59,99 |
| Mercado | 4 → 2,9 | 1,2 → 1,61 | 1.091 → 101 | 384.116 → 378.987 | 60 → 60 |
| Plaza | 4,3 → 2,8 | 1,13 → 1,66 | 1.247 → 108 | 394.882 → 388.099 | 60 → 60,01 |
| Cancha | 5 → 3 | 1,2 → 1,57 | 2.093 → 114 | 417.202 → 458.454 | 60,01 → 60,01 |
| Jardines | 4,4 → 2,8 | 1,17 → 1,67 | 1.544 → 106 | 357.646 → 383.799 | 59,99 → 60 |
| Fuente | 4,1 → 2,6 | 1,13 → 1,53 | 1.382 → 103 | 380.548 → 392.701 | 60 → 59,99 |
| Pradera | 6,6 → 3 | 1,46 → 1,86 | 3.768 → 84 | 492.346 → 561.203 | 60 → 59,99 |

**Distancia de detalle.** En la plaza, el cuerpo articulado más lejano observado pasó de 15,59 a 32,93 m. En la cancha pasó de 21,57 a 29,36 m. Son medianas del máximo observado en cada ronda. La cantidad de personas visibles, su distribución y el perfil gráfico influyen en el alcance.

[Datos de los ocho recorridos](docs/comparacion/caribe/recorridos.csv) · Se usó el mismo corte del día 1015 a las 07:00 con 309 campesinos y 139 familiares. Se verificaron las cámaras y el tamaño del lienzo de 1920 × 1257 píxeles. Para las vistas a pie se fijó la altura en 1,84 m. Cada recorrido tuvo tres rondas de 120 intervalos, tras 900 ms de preparación. Se tomó la mediana de las tres rondas. El mayor intervalo de los 2.880 por versión fue de 16,8 ms.

**Alcance de las cifras.** Las dos pruebas comparan el visor de `dd2c71f` con el código de la segunda entrega en `fdc0693`, en un Mac M5 Pro de 24 GB con Chromium 160.0.8195.19 a 60 Hz. Los estados se leyeron de archivos locales sin consultar al servidor durante la medición. La red, la carga del equipo y otros navegadores pueden cambiar los resultados. Los indicadores de CPU y memoria de la cabecera corresponden al equipo que aloja la simulación.

## Comparaciones visuales

[Parcelas y bosque](#el-trabajo-de-la-tierra) · [Animales y talleres](#animales-casas-rurales-y-producción) · [Personas, mercado y plaza](#personas-y-vida-en-el-pueblo)

La primera de las **33 comparaciones** muestra la panadería al inicio del documento. En cada pareja se mantienen el mismo estado de la simulación y la misma cámara en ambas columnas. El comparador pausa el reloj, oculta los controles y verifica el encuadre y la proyección. Se puede ampliar cada foto pulsando sobre ella. Tras descargar el repositorio, se puede abrir [la galería interactiva](docs/comparacion/caribe/index.html) sin arrancar el servidor.

El día 1015 se tomaron las vistas de animales y talleres a las 07:00, las diurnas a las 13:00 y las nocturnas a las 19:00. Las tres fases del maíz corresponden a parcelas distintas del mismo día. El número de plantas dibujadas es una muestra visual y la cosecha se registra en el motor.

La panadería corresponde al día 1028 a la 01:31. Ambos visores muestran el mismo estado generado por el motor actualizado. Las fotos permiten comparar la representación. La comprobación de cobros y entregas se hizo por separado.

### El trabajo de la tierra

| Qué observar | Base · dd2c71f | Segunda entrega |
| --- | --- | --- |
| **Preparación con azadón**<br>El terreno sigue en preparación. Se distinguen la tierra removida y el apoyo de la herramienta. | ![Preparación con azadón antes](docs/comparacion/caribe/personas-tierra-antes.jpg) | ![Preparación con azadón después](docs/comparacion/caribe/personas-tierra-despues.jpg) |
| **Maíz en germinación · P37**<br>2,5 % de desarrollo. Los brotes todavía son pequeños a esta distancia. | ![Maíz en germinación · P37 antes](docs/comparacion/caribe/campo-maiz-inicio-antes.jpg) | ![Maíz en germinación · P37 después](docs/comparacion/caribe/campo-maiz-inicio-despues.jpg) |
| **Maíz en desarrollo · P42**<br>40,8 %. Cambian el porte, la altura y la separación entre hileras. | ![Maíz en desarrollo · P42 antes](docs/comparacion/caribe/campo-maiz-medio-antes.jpg) | ![Maíz en desarrollo · P42 después](docs/comparacion/caribe/campo-maiz-medio-despues.jpg) |
| **Maíz en maduración · P76**<br>99,2 %. La parcela conserva el mismo contorno y deja ver la densidad de los surcos. | ![Maíz en maduración · P76 antes](docs/comparacion/caribe/campo-maiz-alto-antes.jpg) | ![Maíz en maduración · P76 después](docs/comparacion/caribe/campo-maiz-alto-despues.jpg) |
| **Maíz a pie · P76**<br>Hojas curvadas, mazorcas y espigas. El estado de cada planta representa la fase de la parcela. | ![Maíz a pie · P76 antes](docs/comparacion/caribe/personas-espigas-antes.jpg) | ![Maíz a pie · P76 después](docs/comparacion/caribe/personas-espigas-despues.jpg) |
| **Arroz · P124**<br>Tallos finos y panículas que cambian de color en maduración. | ![Arroz · P124 antes](docs/comparacion/caribe/campo-arroz-pie-antes.jpg) | ![Arroz · P124 después](docs/comparacion/caribe/campo-arroz-pie-despues.jpg) |
| **Plátano · P211**<br>Pseudotallos, hojas anchas, pliegues y racimos. | ![Plátano · P211 antes](docs/comparacion/caribe/campo-platano-pie-antes.jpg) | ![Plátano · P211 después](docs/comparacion/caribe/campo-platano-pie-despues.jpg) |
| **Fríjol · P170**<br>Hojas y altura de mata acordes con un cultivo bajo. | ![Fríjol · P170 antes](docs/comparacion/caribe/campo-frijol-pie-antes.jpg) | ![Fríjol · P170 después](docs/comparacion/caribe/campo-frijol-pie-despues.jpg) |
| **Ñame · P10**<br>Guías verticales, enredaderas y hojas distribuidas a lo largo del tutor. | ![Ñame · P10 antes](docs/comparacion/caribe/campo-name-pie-antes.jpg) | ![Ñame · P10 después](docs/comparacion/caribe/campo-name-pie-despues.jpg) |
| **Suelo y caminos**<br>Humedad, huellas de los surcos y cambios de textura entre el camino y la parcela. | ![Suelo y caminos antes](docs/comparacion/caribe/campo-terreno-antes.jpg) | ![Suelo y caminos después](docs/comparacion/caribe/campo-terreno-despues.jpg) |
| **Borde de la selva**<br>Troncos, ramas, hojas y madera en el suelo. Se conserva el límite del bosque. | ![Borde de la selva antes](docs/comparacion/caribe/personas-selva-antes.jpg) | ![Borde de la selva después](docs/comparacion/caribe/personas-selva-despues.jpg) |

### Animales, casas rurales y producción

| Qué observar | Base · dd2c71f | Segunda entrega |
| --- | --- | --- |
| **Gallinas en el patio**<br>Crestas, picos, plumajes y patas articuladas. La distribución evita el tronco y la vivienda. | ![Gallinas en el patio antes](docs/comparacion/caribe/patio-gallinero-antes.jpg) | ![Gallinas en el patio después](docs/comparacion/caribe/patio-gallinero-despues.jpg) |
| **Vacas de cerca**<br>El cuello, el lomo, las patas y la ubre tienen formas propias. Se distinguen las capas del pelaje. | ![Vacas de cerca antes](docs/comparacion/caribe/patio-vacas-pie-antes.jpg) | ![Vacas de cerca después](docs/comparacion/caribe/patio-vacas-pie-despues.jpg) |
| **Potrero desde arriba**<br>Las dos reses se mantienen dentro del cerco. Se ve el pasto y el espacio para el ordeño. | ![Potrero desde arriba antes](docs/comparacion/caribe/ganado-ganado-antes.jpg) | ![Potrero desde arriba después](docs/comparacion/caribe/ganado-ganado-despues.jpg) |
| **Molino**<br>Entrada despejada, placa, tolva y sacos del lado del mostrador. | ![Molino antes](docs/comparacion/caribe/ganado-molino-antes.jpg) | ![Molino después](docs/comparacion/caribe/ganado-molino-despues.jpg) |
| **Quesera**<br>Los surcos dejan libre el taller y el acceso al puesto de trabajo. | ![Quesera antes](docs/comparacion/caribe/ganado-quesera-antes.jpg) | ![Quesera después](docs/comparacion/caribe/ganado-quesera-despues.jpg) |
| **Trapiche y ganado**<br>El taller comparte el predio con las reses. El equipo y el acceso se ajustan a la fachada. | ![Trapiche y ganado antes](docs/comparacion/caribe/ganado-trapiche-antes.jpg) | ![Trapiche y ganado después](docs/comparacion/caribe/ganado-trapiche-despues.jpg) |

### Personas y vida en el pueblo

| Qué observar | Base · dd2c71f | Segunda entrega |
| --- | --- | --- |
| **Habitantes**<br>Proporciones, cara, vestuario, calzado y apoyos para distintas edades. | ![Habitantes antes](docs/comparacion/caribe/personas-cara-antes.jpg) | ![Habitantes después](docs/comparacion/caribe/personas-cara-despues.jpg) |
| **Moto y conductor**<br>Postura, casco, manillar y ruedas. La posición del viaje procede del mismo estado del motor. | ![Moto y conductor antes](docs/comparacion/caribe/personas-moto-pie-antes.jpg) | ![Moto y conductor después](docs/comparacion/caribe/personas-moto-pie-despues.jpg) |
| **Calle a pie**<br>Fachadas, rejas, aleros, piso, cielo y vegetación al fondo. | ![Calle a pie antes](docs/comparacion/caribe/pueblo-calle-antes.jpg) | ![Calle a pie después](docs/comparacion/caribe/pueblo-calle-despues.jpg) |
| **Bandera de la Alcaldía**<br>El asta queda separada del alero. La tela conserva las tres franjas y los pliegues cambian con la brisa y la luz del sol. | ![Asta junto al alero en la base](docs/comparacion/caribe/pueblo-bandera-antes.jpg) | ![Asta separada del techo y tricolor con pliegues](docs/comparacion/caribe/pueblo-bandera-despues.jpg) |
| **Cancha**<br>La demarcación y el terreno siguen la superficie de juego. El desgaste de los caminos no atraviesa la cancha. | ![Cancha antes](docs/comparacion/caribe/pueblo-cancha-antes.jpg) | ![Cancha después](docs/comparacion/caribe/pueblo-cancha-despues.jpg) |
| **Mercado y aseo**<br>Puestos, rótulos, balanza y papelera. El producto disponible depende del inventario. | ![Mercado y aseo antes](docs/comparacion/caribe/pueblo-mesa-antes.jpg) | ![Mercado y aseo después](docs/comparacion/caribe/pueblo-mesa-despues.jpg) |
| **Entrega de pan**<br>El mostrador separa a quienes esperan de quien despacha el pan. | ![Entrega de pan antes](docs/comparacion/caribe/pan-pan-antes.jpg) | ![Entrega de pan después](docs/comparacion/caribe/pan-pan-despues.jpg) |
| **Fuente de día**<br>Piedra, borde de mosaico, chorros y ondulaciones del agua. | ![Fuente de día antes](docs/comparacion/caribe/pueblo-fuente-antes.jpg) | ![Fuente de día después](docs/comparacion/caribe/pueblo-fuente-despues.jpg) |
| **Flores a ras del jardín**<br>Cayenas rojas y coral, flores pequeñas de cinco pétalos y hojas arqueadas al mirar en cuclillas. | ![Flores a ras del jardín antes](docs/comparacion/caribe/pueblo-flores-antes.jpg) | ![Flores a ras del jardín después](docs/comparacion/caribe/pueblo-flores-despues.jpg) |
| **Bancos y jardines**<br>Las ocho jardineras ocupan los espacios de los macizos anteriores y dejan paso a los bancos. | ![Bancos y jardines antes](docs/comparacion/caribe/pueblo-jardin-antes.jpg) | ![Bancos y jardines después](docs/comparacion/caribe/pueblo-jardin-despues.jpg) |
| **Jardineras y fuente**<br>El borde de piedra de 22 cm repite la cenefa de la fuente. Los tallos parten del lecho de tierra. | ![Jardineras y fuente antes](docs/comparacion/caribe/pueblo-jardineras-antes.jpg) | ![Jardineras y fuente después](docs/comparacion/caribe/pueblo-jardineras-despues.jpg) |
| **Jardineras al anochecer**<br>Se observa el mismo ángulo hacia la fuente bajo los faroles. El mosaico conserva su tono bajo la luz cálida. | ![Jardineras al anochecer antes](docs/comparacion/caribe/noche-jardineras-antes.jpg) | ![Jardineras al anochecer después](docs/comparacion/caribe/noche-jardineras-despues.jpg) |
| **Fuente al anochecer**<br>Se distinguen el agua y las luces de la plaza. | ![Fuente al anochecer antes](docs/comparacion/caribe/noche-fuente-antes.jpg) | ![Fuente al anochecer después](docs/comparacion/caribe/noche-fuente-despues.jpg) |
| **Plaza al anochecer**<br>Luz cálida en los puestos y el pavimento. | ![Plaza al anochecer antes](docs/comparacion/caribe/noche-plaza-antes.jpg) | ![Plaza al anochecer después](docs/comparacion/caribe/noche-plaza-despues.jpg) |
| **Vista general**<br>Cobertura vegetal, cultivos, asentamiento y textura del terreno a distancia. | ![Vista general antes](docs/comparacion/caribe/pueblo-vereda-antes.jpg) | ![Vista general después](docs/comparacion/caribe/pueblo-vereda-despues.jpg) |

## Cómo verificar la entrega

Se aprobaron **523 pruebas de Python y 190 del visor**. Las siguientes comprobaciones complementan esas dos suites.

| Comprobación | Resultado y alcance |
| --- | --- |
| [Acciones](tests/visor/acciones.py) | 163 rótulos de código clasificados en 64 grupos, incluidas las opciones de abasto y metas. El historial de prueba aportó 101 rótulos distintos en 4.335 minutos. Todos encontraron representación. Varias acciones comparten gesto. |
| [Cuerpos y herramientas](tests/visor/contactos.js) | Se comprobaron 60.000 posturas en Chromium y otras 60.000 en WebKit, con dos niveles de detalle. Se midieron la posición de las manos y la separación respecto de la ropa. El ensayo cubre las posturas muestreadas. |
| [Mercado y horno](test_panaderia.py) | En el turno ensayado se entregaron 15 raciones equivalentes de harina, se vendieron 14 panes y quedó una merma. Se comprobaron también la falta de saldo, la retirada del comprador, el reinicio con una tanda pendiente y el cobro único. |
| [Semillas y ciclos](test_ciclos.py) | Se probaron el cambio de especie, las entregas parciales, las reservas antiguas, el paso a potrero, la preparación pendiente, el drenaje diario y el cierre manual de la vía. |
| [Aseo](test_municipal.py) | En 610 minutos de prueba, 169 estados coincidieron al excluir los campos de diagnóstico. Se conservaron los sorteos y las reglas de limpieza. |
| [Navegación](tests/visor/cabecera.py) | Se verificaron los accesos de lector y administrador, el uso del teclado y las ventanas entre 320 y 1920 píxeles. |
| [Banderas](tests/visor/astas.test.mjs) | Se comprobaron los amarres, el largo de la tela, la pausa y la iluminación. En [la prueba de paso](tests/visor/arquitectura.py), solo cambiaron 144 de 1.343.712 puntos frente a la versión previa al ajuste de las astas. Todos corresponden a las posiciones anteriores y nuevas de las dos bases. |

### Recorrido breve para la revisión

1. En **Parcelas**, comparar la especie, la fase y el suelo con lo que se ve en el mapa. En **A pie**, acercarse al trabajo entre surcos y probar **C** y **Mayús**.
2. Seguir el turno de panadería desde el horno hasta la caja. En una copia de prueba, interrumpir la atención antes de completar el cobro y comprobar el saldo, las existencias y el recibo.
3. Mirar desde la plaza el espacio entre el asta y el techo de la Alcaldía. Rodear la bandera para verla a contraluz y seguir hasta la cancha. Observar el apoyo de los pies, la continuidad de las dominadas y el paso entre bancos y jardineras. Repetir la vista de noche.
4. Probar **Actualizar mapa** y comprobar que se recuperan la cámara y la parcela. Abrir Parámetros, el laboratorio, las descargas y la repetición con los permisos de cada rol.

<details>
<summary><strong>Reproducir las mediciones y las pruebas</strong></summary>

Usar el entorno de pruebas del proyecto desde la raíz del repositorio con el historial de Git disponible. Para evaluar el motor, conservar un respaldo y usar copias independientes. Las respuestas comprimidas de `/live` sirven para comparar el visor. Este repositorio excluye las partidas, las cuentas y los historiales privados.

```sh
python -m unittest discover
node --test tests/visor/*.test.mjs
python tests/visor/arquitectura.py
python ops/arquitectura/inventario.py --check
python tests/visor/acciones.py --detalle
python tests/visor/personas.py --poses --contacts
python tests/visor/personas.py --webkit --poses --contacts
python tests/visor/cabecera.py --roles admin lector --anchos 320 390 800 1024 1440 1920
python tests/visor/actualizacion.py
python tests/visor/actualizacion.py --webkit
```

Para la apertura se usó `apertura.gz` del paso 1.499.616. Para el recorrido se usó `manana.gz` del paso 1.460.100. Son nombres de ejemplo para dos cortes autorizados de `/live` en formato gzip.

```sh
python tests/visor/arranque.py apertura.gz --base dd2c71f --rondas 5 --salida arranque.json
python tests/visor/recorrido.py manana.gz --base dd2c71f --rondas 3 --cuadros 120 --calentar 900 --altura 1.84 --rutas mercado plaza global camino cancha jardines fuente pradera --salida recorrido.json
```

</details>

<details>
<summary><strong>Regenerar las 33 parejas de imágenes</strong></summary>

[El comparador](tests/visor/comparacion.py) carga la base `dd2c71f` desde Git y la segunda entrega desde el directorio de trabajo. Se usa un corte local para cada hora indicada en la galería.

```sh
python tests/visor/comparacion.py manana.gz --salida fotos --escenas gallinero vacas-pie ganado molino quesera trapiche
python tests/visor/comparacion.py tarde.gz --salida fotos --escenas tierra maiz-inicio maiz-medio maiz-alto espigas arroz-pie platano-pie frijol-pie name-pie terreno selva
python tests/visor/comparacion.py tarde.gz --salida fotos --escenas cara moto-pie calle bandera cancha mesa fuente flores jardin jardineras vereda
python tests/visor/comparacion.py noche.gz --salida fotos-noche --escenas fuente jardineras plaza
python tests/visor/comparacion.py pan.gz --salida fotos --escenas horno pan
```

</details>

## Documentación técnica

[Habitantes](docs/HABITANTES_DIGITALES.md) · [Gestos](docs/GESTOS.md) · [Agricultura y animales](docs/AGRICULTURA_CARIBE.md) · [Arquitectura](docs/ARQUITECTURA_CARIBE.md) · [Vehículos](docs/VEHICULOS_CARIBE.md) · [Recursos y licencias](THIRD_PARTY.md)
