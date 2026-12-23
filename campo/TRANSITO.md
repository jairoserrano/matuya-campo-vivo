# Entrega 19 · Tráfico, transporte público y emergencias

![Modelos de bus, mototaxi y ambulancia en una escena de prueba del visor](Transito19.png)

La imagen reúne los modelos del visor en una escena de prueba. En [Campo](https://wps.jairoserrano.dev/campo.html), abre **Sociedad → Mercado → Movilidad** durante un viaje. Cada botón centra la cámara en un vehículo o incidente activo. Las tres zonas de estacionamiento se señalan con una P azul. El bus verde es el servicio público, independiente del [colectivo escolar amarillo](MOVILIDAD_PERSONAL.md).

En [Contratos y obras](https://wps.jairoserrano.dev/estudio.html?view=work), **Tráfico y emergencias** muestra vehículos en servicio, estacionamiento, espera acumulada, personas involucradas y atención efectiva. Los identificadores llevan a **Mi actividad vial**. La sección de cada persona incluye su participación como conductor, pasajero, paciente o integrante del personal sanitario. El historial vial conserva 120 eventos por corte. La espera acumulada se expresa en minutos por vehículo desde la activación. No se deben sumar esos totales entre escenas.

## Decisiones, turnos y tarifas

[transito.py](transito.py) ofrece servicios a los agentes laborales adultos dentro de siete unidades de la parada más cercana. Las paradas están en la calle y = 6,5, en el occidente (x = −22), la plaza (−6) y el oriente (17). No se ofrecen viajes a quien está ausente, tiene una asignación, presta cuidados, tiene una salida programada o ya está ocupado por otro servicio vial. Un cierre de vía impide despachos nuevos. Apagar **Tráfico y emergencias viales** o **Movilidad personal y escolar** en el laboratorio deja terminar los servicios pendientes y detiene las nuevas ofertas.

[La guarda React de BESA](Live.java) evalúa la oferta en cada agente. Para conducir se requiere energía de al menos 28, estrés menor de 80, ausencia de cuidados y disponibilidad doméstica o sentido del deber de al menos 0,35. Se admiten personas sin contrato y titulares de Transporte. Entre voluntarios se prefiere a los de Transporte, luego a quienes no solicitaron pasaje y por último al identificador menor.

Se ofrece pasaje a personas sin moto disponible cuando la parada final las acerca a su zona residencial o para una visita diaria a la plaza. BESA considera la vuelta a casa, la energía inferior a 80 o la curiosidad superior a 0,45. Exige conservar 8 UM después del pago. Si hay una labor doméstica en curso, solo se acepta un pasaje de retorno. Se priorizan solicitantes con menos energía. No hay viaje sin pasajeros y conductor. La asignación separa a estos agentes de los peatones mientras permanecen en el vehículo.

| Servicio | Condiciones | Liquidación al salir |
| --- | --- | --- |
| Bus | Hasta diez pasajeros. Gobierno activo con 0,84 UM disponibles. | Cada pasajero paga 0,12 UM. El municipio recibe los pasajes, paga 0,60 UM al conductor y 0,24 UM por combustible externo. |
| Mototaxi | Un pasajero. El conductor debe disponer de moto a siete unidades o menos de la parada, con al menos 0,5 unidades de combustible y estado de 35 o más. | El pasajero transfiere 0,38 UM al conductor. Se consumen 0,02 unidades de combustible y 0,012 puntos de estado por unidad recorrida. |

| Horas simuladas de oferta del bus | Recorrido |
| --- | --- |
| 08:00 y 14:30 | Occidente a plaza |
| 09:00 y 16:30 | Oriente a plaza |
| 10:30 y 19:00 | Plaza a oriente |
| 13:00 y 18:00 | Plaza a occidente |

El mototaxi se ofrece cada quince minutos entre las 07:30 y las 19:30, excepto durante las ofertas del bus y a las 12:00 y 12:15. Las ofertas desde los extremos van a la plaza. Desde la plaza se agrupan personas que coinciden con la dirección residencial del conductor. Son encuentros por zona. No se simula el acceso individual desde la puerta del hogar hasta la parada.

## Dónde queda el bus entre viajes

Con la opción `busReal` (**Buses que se quedan donde llegaron**, apagada de fábrica, [paradero.py](paradero.py)) el bus público y el colectivo escolar siempre están en algún lugar. Al terminar quedan estacionados a un lado de la vía, cerca de la parada, y los peatones los rodean.

- **Solo sale un viaje de donde está el bus.** Si está en otra parada, ese viaje no se ofrece y queda anotado «Sin bus».
- **Alguien lo lleva vacío.** El horario es público. Cada cinco minutos, entre las 06:00 y las 21:00, se pregunta a quienes estén a siete unidades del bus si pueden llevarlo a la parada del próximo viaje que se alcance a cumplir. Rigen las mismas condiciones, el mismo pago (0,60 UM) y el mismo combustible (0,24 UM) de cualquier viaje. Queda anotado «Traslado vacío».
- **Si nadie puede, no hay plata o no da el tiempo, el bus se queda donde está** y ese viaje se pierde.
- **El colectivo escolar** espera en la escuela a los niños que llevó. Si nadie necesita el regreso, un conductor lo devuelve vacío al occidente.

Los minutos de reserva, la ventana horaria y los sitios de estacionamiento son valores (D), en espera de revisión del modelador. Las series de viajes en bus, presupuesto y combustible tienen un corte el día en que se enciende la opción. Sin ella, el bus existe solo durante el viaje, como antes.

En el mapa, el bus maniobra para salir de su sitio y para orillarse ([paraderos.js](../web/paraderos.js)). El camión de abasto entra y sale por la carretera, más allá de la última finca visible.

## Circulación y estacionamiento

El bus recorre como máximo 1,2 unidades por minuto y el mototaxi 1,55. Con lluvia mayor de 10 se multiplica la velocidad por 0,7. Hay tres cruces en x = −9,5, 0 y 9,5. La fase roja comprende los tres primeros minutos de cada ciclo de ocho pasos del mundo. El servicio cede ante otro vehículo que lo precede a menos de 2,5 unidades de la próxima posición o ante un incidente cercano al corredor. No se despachan servicios enfrentados al mismo tiempo. La espera también se conserva en el evento de llegada. La línea pública y los mototaxis comparten un corredor fijo. No hay planificación de rutas alternativas para esos servicios.

[Paths.java](Paths.java) ocupa las celdas de los vehículos públicos, escolares y camiones en circulación antes de resolver los desplazamientos individuales con evasión activa. Las motos y bicicletas particulares siguen la red A*. Al terminar el desplazamiento conservan su última posición. Si hay un espacio libre a una distancia de hasta 1,3 unidades se asigna una de cuatro plazas en cada parada. Fuera de esas doce plazas se puede estacionar en el punto de llegada. El agente puede volver a recoger el vehículo si el desvío es menor del 60 % de la distancia al destino. Si está a más de 1,4 unidades y el desvío no compensa, continúa a pie. La recogida para servicio de mototaxi se abstrae dentro de la zona de la parada.

[El visor 3D](../web/transito.js) agrupa piezas de los vehículos estacionados, las señales y la ambulancia. Recorre los giros de la ruta de carga y del despacho sin cortar por la diagonal entre dos lecturas. Comprueba las dimensiones orientadas del vehículo, los obstáculos y el espacio libre para aparcar. El ajuste en pantalla de una moto o bicicleta estacionada se limita al entorno de 1,3 unidades de su registro y deja la propiedad y la asignación de plaza en el estado del motor.

En el fork, la [escala de calle](../ESCALA_VISOR.md) fija los anchos de vía y las dimensiones de los vehículos en pantalla. Las ruedas se orientan y ruedan según el desplazamiento dibujado. La posición original de la ruta, los horarios del transporte y la duración de los viajes se consultan en el motor.

En la respuesta de Campo vivo se incluyen los cambios de medio de transporte y el estacionamiento de cada bajada. Estas marcas efímeras permiten sincronizar la aparición de la moto aparcada con el final de la conducción. Las repeticiones antiguas pueden carecer de estas marcas. El visor no modifica las decisiones sobre propiedad, combustible o reserva de las plazas.

El dibujo y la evasión por celdas aproximan el espacio que necesita cada cuerpo. Las rutas fijas del transporte público, escolar y de carga no forman un sistema general de prioridades en los cruces. La densidad de peatones, las obras nuevas, los horarios simultáneos o una lectura muy tardía todavía pueden producir discrepancias.

## Accidentes y atención

En cada minuto con recorrido individual en moto o bicicleta se obtiene un sorteo reproducible por semilla, identidad y paso. Para distancia recorrida d y estado mecánico e, la probabilidad experimental es el mínimo entre 0,05 y el siguiente producto.

    0,00008 × d × (1 + (100 − e) / 100)
    × (1,8 si lluvia > 10, en otro caso 1)
    × (1 + máximo(0, 80 − estado de vía norte) / 80)
    × (1,4 para moto, 1 para bicicleta)

La vía norte es una aproximación común al estado vial. Esta versión modela incidentes individuales. No sortea accidentes de pasajeros del bus o del mototaxi. Se guardan probabilidad, sorteo, posición e identidad. Un accidente reduce 12 puntos el estado del vehículo y 10 la energía, y aumenta 12 el estrés dentro de sus límites.

### Despacho clásico en el fork

Se solicita al titular disponible más cercano entre Medicina, Enfermería y Auxiliar de cuidado. La emergencia tiene prioridad sobre su agenda ordinaria. El protocolo experimental de [auxilio](auxilio.py) conserva sus propias reglas de aviso, asistencia y traslado.

[Rescue.java](Rescue.java) planifica al despachar. Compara el recorrido íntegro a pie con el acceso a una calzada cercana, el viaje en vehículo y la aproximación final a pie. Solo permite que la ambulancia avance sobre los ejes habilitados de las vías primarias y terciarias, con espacio para el chasis, el giro y las obras. Si se camina todo el trayecto, no aparece un vehículo. La opción de red por medio de transporte del resto de la población no cambia.

En la calzada se permiten hasta tres avances de media unidad por minuto, sin diagonales. Se reserva la posición y se comprueba el espacio delantero con evasión activa. Se mantienen al menos 1,5 unidades entre el centro del vehículo y la marca del incidente. Ante una obstrucción de la vía o al acumular tres esperas, el personal puede dejar el vehículo y seguir a pie. La ruta y su índice se conservan en la alerta. La interfaz muestra al paciente solo si la espera en la vía coincide con el lugar y el identificador de una alerta activa. Las grabaciones sin ruta confirmada no se completan con un recorrido ficticio.

El personal debe completar cinco minutos de atención a 1,5 unidades o menos. La persona atendida recupera cinco puntos de energía. Si pasan 90 minutos sin completar la atención, se registra el fallo y se extiende la indisponibilidad por enfermedad al menos hasta el día del incidente más dos. Cambiar el tiempo de llegada puede modificar ese resultado. No se simula una base permanente de ambulancias, la vuelta a ella, hospitalización ni costos adicionales del despacho clásico. Los umbrales son hipótesis del simulador, sin calibración epidemiológica ni vial para Colombia.

## Evidencia y reproducción

[test_rescate.py](../test_rescate.py) comprueba la calzada, los tramos a pie, las obstrucciones y la interrupción de una ruta al cambiar el mapa. [El ensayo del navegador](../tests/visor/auxilio.py) verifica que se pueda abrir la ficha de la persona atendida. [El barrido](../tests/visor/trafico.py) contrasta la red de Java con los obstáculos y los cuerpos del visor. La [guía del visor](../MEJORAS_VISOR.md) detalla las condiciones y los límites de los ensayos.

Ejecuta `bash ops/pruebas.sh` en un servidor Docker de pruebas. [test_transito.py](../test_transito.py) verifica tarifas, cierre de vía, semáforo, estacionamiento, descarga de combustible, atención y falta de personal. [verificar_recorrido.py](../ops/verificar_recorrido.py) comprueba en Chrome la presencia y retirada de las colisiones. Para los ensayos usa BESA y una copia privada de la mañana del día 366 anterior a las 05:48.

    python -m ops.ensayo_transito /ruta/copia.json
    python -m ops.ensayo_transito /ruta/copia.json --exercise

El [registro agregado](resultados/transito-366.jsonl) distingue ambas condiciones con el campo controlled. La primera adelanta la hora a las 05:48 y avanza hasta las 15:04. Hubo dos servicios de bus, dos llegadas y dos minutos de espera, sin mototaxis ni incidentes. La segunda empieza a las 12:29, prepara dos adultos junto a una parada, una moto para ofrecer el viaje y un incidente independiente cerca del personal sanitario. Se completaron el servicio de mototaxi y la atención. Este segundo escenario comprueba el funcionamiento de los mecanismos. No permite estimar la frecuencia espontánea de accidentes.

En la partida de producción del día 376 se registraron un bus a las 16:30 y dos mototaxis a las 17:15 y 17:30. El primero de esos mototaxis llegó a las 17:35 tras cinco minutos de espera. La intervención de prueba nunca se aplicó al mundo activo.
