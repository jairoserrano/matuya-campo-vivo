# Vínculos, memoria y acuerdos en Matuya

En [Generaciones](https://wps.jairoserrano.dev/generaciones.html) elige una persona o un especialista, revisa **Vínculos y aprendizaje** y abre una fila de **Diálogos BESA**. Pulsa el identificador del interlocutor para consultar la otra trayectoria en el mismo corte. Anota el día, el minuto y el paso. Usa el selector de archivo para comparar instantes guardados. Los cortes anteriores a la instalación carecen de estos datos.

## Qué decide cada componente

Cada residente tiene un agente Human de BESA, también durante la infancia. El uid persiste aunque cambien las capacidades laborales o el hogar. Una especialidad es un turno de ese mismo agente. El módulo Desarrollo social se controla con socialLife en el laboratorio. Al desactivarlo se suspenden estos diálogos y el desarrollo social. Los saldos, aprendizajes y matrimonios previos persisten. Con demografía activa y desarrollo social apagado vuelve la regla anterior de emparejamiento.

- [bonds.py](bonds.py) conserva los perfiles en lab.socialBook, busca oportunidades, calcula disposiciones y valida efectos. Cada media hora simulada selecciona como máximo un intercambio de este protocolo por participante. El cuidado tiene su propio canal por minuto.
- [Live.java](Live.java) entrega un evento Dialogue a la guarda Converse del emisor. Si supera el umbral y tiene presupuesto, el receptor acepta, rechaza o contraoferta. El emisor comprueba el precio y el receptor recibe la confirmación. Las propuestas omitidas antes del envío quedan fuera del recuento. Los mensajes son estructurados. No se genera habla libre.
- [live.py](live.py) y [lab.py](lab.py) coordinan el paso. Python comprueba claves, participantes y términos devueltos por BESA antes de aplicar efectos. Para sustituir la política de decisión, conservar la interfaz exchange con dialogues, las claves y el orden. Para cambiar los efectos, revisar apply y midnight. El mercado, los contratos y las instituciones mantienen sus propios protocolos.
- [chronicle.py](chronicle.py) guarda escenas a las 00:00, 05:30, 07:00, 12:00, 16:00, 18:00 y 21:00. GET census expone staff, socialCounts, circles y residents[].socialLife. GET dialogues?uid=R4&tick=5000 devuelve hasta 80 intercambios en orden descendente por paso, como emisor o receptor y dentro de la retención del archivo. Los importes son centésimas de UM. GET milestones usa los mismos parámetros y devuelve hasta 120 hitos. La ficha muestra índices redondeados. Para reproducir el cálculo usar el JSON.

## De la experiencia a la decisión

Cada lado calcula su puntuación antes del intercambio. Es una puntuación de decisión y puede superar uno.

    0,16 + 0,45 × sociabilidad + 0,22 × seguridad + 0,35 × vínculo
         + 0,09 × curiosidad − 0,12 × indicador de rechazo reciente

La disposición se redondea a tres decimales. El rechazo reduce la iniciativa del proponente hacia la misma persona hasta el tercer día posterior incluido. En factors se guardan los valores previos de ambos. Los umbrales son 0,30 para clase y orientación, 0,40 para asesoría, 0,64 para noviazgo, 0,72 para hogar y 0,43 en los demás casos. Los rasgos sí se acotan entre cero y uno. Cada acuerdo aumenta la sociabilidad de ambos en 0,002 y un rechazo disminuye la del emisor en 0,001. A las 19:30 el perfil laboral incorpora un 5 % de los rasgos sociales.

Un encuentro aceptado suma 0,15 de vínculo una vez por día. Cada persona conserva hasta doce contactos activos, ocho recuerdos recientes y doce hitos destacados. Tras más de 60 días sin contacto se purga el enlace. Las conversaciones entre trabajadores parten de encuentros registrados. La escuela a las 10:00 y el juego a las 16:00 agrupan por actividad y franjas de cuatro años, con distrito común para el juego. Un círculo es un componente de al menos tres integrantes con enlaces recíprocos de tres días de contacto o más. Incluye relaciones de servicio. No implica amistad íntima ni que todos se conozcan entre sí.

## Infancia, escuela y vocación

El agente recuerda hasta ocho cuidadores por minutos de respuesta atendida. A las 19:00 la cobertura es el menor entre uno y minutos recibidos divididos por la meta de edad. Las metas son 300, 180, 90 y 45 minutos para menores de 2, de 2 a 5, de 6 a 11 y de 12 a 17 años, respectivamente. El cuidado posterior queda fuera de la evaluación de esa tarde.

La seguridad inicial es 0,5. Cada tarde conserva el 90 % del índice previo y agrega el 10 % de la cobertura. Por debajo de 0,4 busca apoyo y por encima de 0,6 muestra confianza. En bebés altera el umbral de conexión para pedir atención espontánea. Se aproxima el apego mediante seguridad y continuidad del cuidado, sin clasificación clínica.

En escolares se conserva el 96 % del aprendizaje y se añade el 4 % de una señal de asistencia. Esta vale cero si faltó y, si asistió, 0,5 más un cuarto de curiosidad y otro de seguridad. La curiosidad aumenta 0,004 al asistir y baja 0,001 al faltar. Una clase individual aceptada añade 0,012 al aprendizaje y 0,002 a la habilidad.

Desde los doce años se compara semanalmente la puntuación de tres trayectorias. El apoyo es la curiosidad media de los progenitores registrados, o cero sin datos. Esta convención puede perjudicar a quienes no tienen filiación registrada.

| Trayectoria | Componentes | Trabajo inicial al adquirir capacidades laborales |
| --- | --- | --- |
| Estudios | 55 % aprendizaje, 35 % curiosidad, 10 % apoyo | Comercio |
| Oficio | 45 % sociabilidad, 25 % seguridad, 30 % habilidad | Taller |
| Aprendizaje agrícola | 35 % apoyo, 35 % habilidad, 30 % complemento de sociabilidad | Transporte |

## Servicios y economía

A las 05:30 se asignan cinco especialidades por siete días. La selección combina rasgo principal, habilidad, seguridad, trayectoria, sociabilidad y distancia desde casa. Los turnos de salud y asistencia agrícola empiezan a las 06:30 y terminan al mediodía. El primer arranque de esta versión asigna la plantilla inicial de inmediato. Se respetan impedimentos como enfermedad, cuidado u otra asignación. Hay seis oportunidades de atención entre las 09:00 y las 11:30. Se exige que el especialista haya llegado. Cada cliente tiene como máximo un intento de servicio diario.

- Docencia prioriza escolares presentes con menos clases individuales. La salida del docente comienza desde las 06:15. La jornada escolar se describe en [Observación](OBSERVACION.md). La ficha del estudiante guarda el último docente que efectivamente impartió clase. Con Desarrollo social, la ganancia escolar de habilidad de 0,0004 por jornada se prorratea por minuto con docente sobre 300 minutos. El índice de asistencia y las tutorías individuales siguen siendo variables separadas. Sin Desarrollo social se conserva la regla simplificada de aprendizaje por asistencia.
- Barrido y recolección cubren de 06:30 a 12:00 y de 14:00 a 17:00. Cada trabajador empieza por la mayor acumulación de su etapa y conserva ese destino mientras haya material. Un minuto efectivo de barrido convierte una unidad suelta en una embolsada. La recolección retira una unidad embolsada por minuto. Se exige acción BESA confirmada y proximidad al punto. Los residuos pendientes se conservan entre días.
- Promoción de salud prioriza estrés entre personas en consulta. Un acuerdo suma 0,005 al índice simulado de resiliencia.
- Asistencia agrícola atiende a distancia a titulares de otras familias con más de cuatro UM y prioriza menor habilidad. En centésimas, la oferta es 30 más la parte entera de 35 por curiosidad. El presupuesto es 40 más la parte entera de 55 por curiosidad, limitado para reservar cuatro UM. El mínimo es 40 más la parte entera de 40 por habilidad del asesor. Se paga el mayor entre oferta y mínimo solo si cabe en el presupuesto. Se transfiere entre saldos y el cliente gana 0,004 de habilidad.

## De la relación al hogar

Con Demografía activa, a las 19:30 se consideran personas adultas del registro laboral en el mismo distrito, de distinto hogar y origen, sin pareja formal ni ausencia y con al menos dos trabajadores en cada hogar. Se comprueba filiación directa y progenitores compartidos conocidos. No se dispone de genealogías completas. Después de tres días de contacto se puede proponer noviazgo. Un encuentro de pareja rechazado termina el noviazgo. Tras 21 días, en la revisión semanal, pueden acordar formar hogar. A medianoche se vuelve a verificar la elegibilidad y se intenta ocupar uno de los 44 emplazamientos de [dynamics.py](dynamics.py). Un acuerdo puede quedar sin ejecutar por falta de cupo. Verificar el hito de matrimonio y el nuevo identificador de hogar.

## Evidencia y pruebas

Los pesos, horarios, umbrales, cupos y efectos anteriores son hipótesis de simulación diseñadas para este proyecto. No se ajustaron a microdatos de conducta colombiana. La calibración económica descrita en [Dinámica](DINAMICA.md) no valida estos mecanismos. Para evaluar sesgos, comparar por edad, distrito, distancia, acceso a tierra y presencia de progenitores conocidos. Registrar también omisiones de cobertura y rechazos. Los contadores acumulan desde la activación y las contraofertas son un subconjunto de los resultados.

En una copia del estado se ejercitaron ventanas seleccionadas del día 177 con saltos de reloj. Se observaron 191 aceptaciones, 28 rechazos, cuatro contraofertas y seis clases. Esta prueba verifica integración y no estima tasas diarias. Ejecutar python -m unittest -v test_bonds test_humans test_lifecourse test_dynamics dentro del entorno de pruebas con BESA y el repositorio montado. [test_bonds.py](../test_bonds.py) fuerza condiciones conocidas para comprobar pagos, rechazo, archivo bilateral, presencia, minoría de edad, plazos, aprendizaje y formación de hogar.

## Servicios municipales y aseo

En **Vida** se consulta quién tiene cada turno, su acción, cobertura escolar, pagos diarios y residuos. El identificador lleva al mapa. **Generaciones** muestra los titulares y el perfil de cada habitante. La plantilla tiene cinco plazas, con una sola de docencia para toda la escuela. El aula se representa de forma agregada. Se admite suplencia en docencia y aseo cuando el titular está ocupado, ausente o indispuesto. Se prioriza cercanía y habilidad entre adultos disponibles. Si el relevo está en camino, la asistencia continúa y se cuentan minutos sin docente. Un suplente disponible continúa en el turno. La docencia tiene prioridad de selección sobre los dos cargos de aseo. Los servicios se suspenden al desactivar Desarrollo social.

Cada quince minutos entre las 06:00 y las 19:45 se cuenta en cada zona a los campesinos del registro que están en el exterior a menos de cinco unidades. Por cada ocho se suma un residuo. El colegio agrega la asistencia del día a las 07:00 y a las 12:00. Además se sortea una unidad por zona con probabilidad 0,5 en el mercado y 0,2 en los demás sitios. La semilla depende de `waste`, el día, el minuto y la zona. Así puede aparecer un residuo incluso sin afluencia o con el servicio suspendido. La generación, el pago y las tasas de trabajo son supuestos de escenario sin calibración municipal.

En **Vida → Aseo del pueblo → Origen de los residuos**, el registro diario empieza en el minuto indicado. En una partida anterior puede cubrir solo parte del día. `municipal.wasteFlow` en `/live` conserva los totales por afluencia y por azar, cuántos sorteos aportaron residuos con aforo cero y el último aporte de cada zona. No permite identificar a quien tiró un papel. `wasteSample` conserva como máximo 32 marcas por zona para el visor. A corresponde a afluencia, F al sorteo de fondo y ? a procedencia desconocida. Las hojas son una convención gráfica para el sorteo.

Se cumple **generados = sueltos + embolsados + retirados**. Cada minuto de servicio confirmado por la acción y la proximidad a la zona, el barrido pasa una unidad suelta a bolsa o la recolección retira una bolsa. Los conteos del panel incluyen todo el inventario. No se simula el tratamiento posterior. Cada minuto efectivo de servicio transfiere 0,02 UM de la alcaldía a la persona si hay saldo. Los traslados no se pagan. No se acumula deuda por presupuesto insuficiente. A las 17:00 se registra el resumen individual de nómina. Las reglas viven en municipal.py, la selección en bonds.py y la representación en web/aseo.js.
