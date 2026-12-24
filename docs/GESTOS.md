# Gestos y acciones de Matuya

## Qué representa la escena

El punto de partida es `action`, la actividad efectiva del habitante. [Live.java](../campo/Live.java) y [Rescue.java](../campo/Rescue.java) seleccionan la respuesta de cada agente. Los módulos de Python aportan compromisos, motivos, turnos, lugares, necesidades y resultados. El visor conserva el identificador, la trayectoria y el reloj que recibió.

Hay tres niveles de información.

1. **El motor confirma los hechos.** Por ejemplo, «En camino» indica desplazamiento aunque el contrato sea de medicina. La acción «Atendiendo accidente» permite representar la atención.
2. **La animación interpreta la acción.** El cuerpo reparte el peso, ajusta la mirada y lleva las manos a los apoyos. Las fases y los ritmos varían por habitante. Nada de esto consume energía ni genera un paso adicional en BESA.
3. **Los objetos ilustran el oficio.** La carpeta, el tamiz o el radio ayudan a reconocer la tarea. Su presencia no acredita una compra, una cantidad de producto, un diagnóstico, un pago ni una mejora de un indicador.

[ocupaciones.js](../web/ocupaciones.js) reúne los nombres. `occupation(action)`, también exportada desde [oficios.js](../web/oficios.js), devuelve el grupo visual o `null` para una acción desconocida. El visor puede conservar una postura neutra en ese caso. `speaking`, `usesHands` y `openHands` distinguen hablar, usar los brazos y cerrar el agarre. El detalle de dedos y herramientas depende de la distancia y del cupo de cuerpos articulados.

## Campo, animales y talleres

| Acción efectiva | Representación cercana |
| --- | --- |
| Preparando terreno, Tumbando monte, Volteando compost, Manteniendo vía, En la huerta | Trabajo a dos manos con azada. El filo baja hacia el suelo y el mango pasa delante del cuerpo. Se recoge el útil al hacer un paso corto o si se agota el espacio de trabajo. |
| Revisando, Inspeccionando | Acercamiento, flexión y observación con lupa. |
| Regando | Regadera con giro y chorro durante el vertido. |
| Cosechando | Agacharse, recoger y llevar a la cesta. Una marca de cosecha o de resiembra en el archivo no cambia por sí sola el gesto. |
| Ordeñando | Cuclillas, manos alternas y balde. La referencia del flanco es la res que comunica el visor de la finca. |
| Alimentando gallinas | Una mano sostiene el recipiente y la otra reparte el alimento. |
| Trabajando en la bloquera | Alzar un bloque hueco de 40 × 15 × 20 cm por los cantos superiores. |
| Moliendo maíz | Mover lateralmente un tamiz de dos asas. |
| Prensando palma | Accionar un émbolo dentro de un recipiente de muestra. |
| Haciendo queso | Sostener el cuenco y remover en círculo con una cuchara de madera. |
| Taller, En taller vecinal | Una mano estabiliza una pieza y la otra desplaza un taco de lija. |
| Construyendo, Reparando vivienda, Autoconstrucción, Reparación concertada, Reparación por encargo, Conservando la vivienda | Caballete, mano de apoyo y martillo. |
| Reparando equipos, Reparando red | Llave giratoria sobre la unión metálica o destornillador sobre la caja de conexiones. |
| Barriendo, Recogiendo residuos, Clasificando residuos | Escoba articulada, bolsa al costado o clasificación con envase y bolsa. |
| Transportando mercancía, Abasteciendo tienda | Caja, manos en los extremos y paso con la carga. |
| Recogiendo bloques en la bloquera o en la tienda, compost en la compostera, herramientas o abono en la tienda | Revisar y extender un vale de 18 × 10 cm. La identificación del pedido es ilustrativa. |
| Llevando bloques, compost, herramientas o abono a la casa | En la vuelta se ve la carretilla con bloques huecos, un bulto o una caja de herramientas con asa y cierres según el encargo. |
| Llevando bloques, compost, harina o aceite a la tienda. Llevando abono o compost a una parcela | Carretilla de dos puños. Durante «En camino» solo se acepta esta variante si el compromiso de transporte consta expresamente y la persona va a pie. |

Las acciones de fábrica proceden de [faenas.py](../campo/faenas.py) y los encargos de [abasto.py](../campo/abasto.py). Los objetos portátiles carecen de inventario propio. La preparación del terreno y el trabajo agrícola proceden de [preparacion.py](../campo/preparacion.py) y del ciclo de parcela de BESA. Con las [metas opcionales](../campo/metasbdi.py) la etiqueta explícita «Sembrando» activa la siembra. El visor evita deducirla de `effect`.

## Servicios, turnos y vida comunitaria

| Acción efectiva | Representación cercana |
| --- | --- |
| Vigilando la plaza | Barrido pausado de cabeza y linterna de mano. No añade una luz dinámica por vigilante. |
| Escuchando el clima | Radio portátil y cabeza inclinada hacia el altavoz. |
| Enseñando, Asesorando cultivos, Aprendizaje agrícola | Señalar una lámina de trabajo, con una ilustración botánica cuando corresponde. |
| Estudios, En la escuela, Estudio campesino, En formación, Formación práctica, Oficio | Lectura con ambas manos. Una preferencia formativa de un familiar no implica un contrato de trabajo. |
| Coordinando clases, Gestionando solicitudes, Revisando cuentas del hogar, Consultando precios | Carpeta y lápiz. El lápiz se levanta al pasar al renglón siguiente. |
| Comprando herramienta, semilla, insumo fitosanitario o abono, Pagando agua de riego, Apartando animales para la feria, Gastando en la tienda | Revisar la lista, señalar el renglón y levantar la mirada para presentar el pedido. El gesto deja abierta la posibilidad de que falte dinero o producto. Apartar animales expresa la intención de ir a la feria. |
| Pidiendo ayuda a un vecino, Convocando minga | Diálogo con el vecino o gesto de convocatoria. La solicitud de apoyo vecinal se distingue del pedido de auxilio médico. |
| Transporte | Planilla de despacho y mirada a la vía. El turno genérico no acredita que exista un vehículo en ese instante. |
| Atendiendo consulta, Orientando en salud | Hoja de consulta y anotaciones. |
| En consulta | Escucha y atención al antebrazo. |
| Feria de semillas, Organizando la despensa | Examinar la bandeja de muestras o acomodar un recipiente cerrado. |
| Horneando pan, Comprando pan | Grupos separados de elaboración y pedido. Hornear no activa la expresión de diálogo. |
| Vendiendo en la madrugada, Administrando mercado, Atendiendo tienda, Comercio, Mercando temprano | Distinguir el lado de atención del lado de compra. El turno y la visita no certifican una transacción. |
| Atendiendo el café, Sirviendo comidas | Jarra y pocillo o bandeja. En el visor integrado, el puesto y los datos de suministro condicionan lo que puede mostrarse. |
| En junta, Organizando comunidad, Minga de Agua, Minga de Energía, Minga de Semillas | Escuchar, asentir y levantar una mano de forma escalonada. No se infiere el sentido de un voto. |
| En encuentro religioso, Acompañando comunidad | Manos próximas en reposo y actitud atenta. |
| En familia, Compartiendo saberes, Visita vecinal, En encuentro vecinal, Encuentro de saberes, Compartiendo en la plaza | Diálogo con pausas, miradas y gestos de énfasis. |
| Buscando compañía | Mirar alrededor y saludar de vez en cuando. |
| Escuchando música, Fiesta del pueblo | Acompañar el ritmo con hombros, cabeza y brazos. Se conserva el apoyo del bastón cuando corresponde. |
| Torneo de fútbol | Público que observa, aplaude o anima, con variación por identidad. |
| Juego compartido, En la cancha, Explorando | Juego según edad y contexto. Los espectadores pueden usar la pose de público sin cambiar la acción que aparece en su ficha. |

Las categorías proceden de las tablas de [oficios](../campo/oficios.py), [turnos nocturnos](../campo/ritmos.py), [ocupaciones familiares](../campo/households.py), [programas comunitarios](../campo/community.py), [juntas](../campo/commons.py), [mingas](../campo/emergencia.py), [servicios](../campo/bonds.py), [agenda](../campo/ebdi.py) y [aprendizaje](../campo/aprendizaje.py). Los pliegues, colores y herramientas son decisiones escénicas.

## Desplazamiento, cuidados y excepciones

| Acción efectiva | Tratamiento |
| --- | --- |
| Caminando, En camino, Volviendo a casa, Camino a la escuela, Saliendo por la carretera, Acudiendo a un herido, En camino a un herido, Corriendo a avisar al puesto | La distancia y el modo de marcha confirmados gobiernan la zancada. Una bicicleta o moto sustituye la pisada por pies en pedales o estribos. |
| En ruta escolar, En colectivo, Conduciendo colectivo, En Bus, Conduciendo Bus, En Mototaxi, Conduciendo Mototaxi, Ambulancia en camino | El viaje se representa con el vehículo cuando hay datos de su recorrido. Las cabinas opacas ocultan a los ocupantes. En mototaxi se usan los dos identificadores reales, con casco, asientos, asideros y estribos propios. Evitar duplicar al ocupante como peatón. |
| Llamando por ayuda, Llamando al personal de salud | Teléfono junto a la oreja. |
| Pidiendo ayuda, Pidiendo ayuda a gritos, Avisando en el puesto de salud | Una mano junto a la boca y otra levantada. |
| Atendiendo accidente, Dando primeros auxilios, Ayudando a un herido, Asistiendo pacientes, Apoyando cuidados | Botiquín y material de atención, con flexión cuando el trabajo es a ras del suelo. |
| Acompañando a un herido, Esperando ayuda para cargar, Esperando al personal de salud | Postura atenta y manos libres. |
| Cargando a un herido al puesto, Trasladado al puesto de salud | El auxiliar adelanta ambos brazos. El paciente deja de caminar incluso cuando cambia de posición. Solo con asistencia cercana confirmada se eleva la pelvis a 0,90 m. Sin ese contexto, la pose permanece sentada. |
| Recuperándose de una caída, Esperando traslado, Esperando auxilio, Inconsciente | Reposo. En carretera se admite la posición del aviso. La inconsciencia usa los ojos cerrados. |
| Comiendo, Desayunando, Almorzando, Cenando, Bebiendo agua | Plato y cuchara o vaso si el cuerpo es visible. |
| Aseándose, Desvelo | Secarse las manos con una tela o cubrir un bostezo. |
| Descansando, En reposo, Recuperándose, Descanso voluntario, Pausa fisiológica, Siesta, Durmiendo | Descanso según el apoyo disponible. El sueño visible incluye cierre de ojos. Al aire libre se busca una banca, la orilla de un jardín o el pasto. |
| Pidiendo alimento, Buscando contacto | Movimiento leve de la cabeza del bebé, siempre vestido. |
| Libre, En espera, Tiempo libre | Postura neutra con respiración y mirada. |
| Cuidando, Cocinando, Despertando, Fuera del pueblo | Se conserva el estado de interior o ausencia. Los modelos de calle no deben fabricar otra ubicación. |

La visibilidad sigue los datos de la partida. [replay.py](../campo/replay.py) omite las coordenadas de campesinos en interiores y utiliza la posición de mapa de los familiares. Esto explica que pueda haber muchas personas durmiendo o en clase sin cuerpos visibles en la calle. «En la huerta» tiene una excepción de presentación junto al hogar. Para un episodio que carece de las coordenadas, apoyos, ocupantes o insumos pertinentes se conserva la información disponible. Una postura individual de ayuda no garantiza el contacto exacto de varios cuerpos separados por las posiciones discretas de la simulación.

## Dónde se sienta la gente

Quien descansa o almuerza afuera camina hasta dos pasos y medio para sentarse ([asientos.js](../web/asientos.js)). Prefiere una banca del parque o de la escuela, después la orilla de un jardín, de frente a la plaza, y después el pasto junto a la vía. Nadie se sienta en la calzada: si no hay dónde, espera de pie. Quien ya está en su patio o en su parcela se sienta allí mismo. Dos personas no comparten puesto. En tiempo libre se usa la plaza si está al lado.

Quien está herido conserva el lugar donde cayó. El cambio es solo del dibujo: el motor mantiene la posición y la hora de cada persona.

## Puertas

El motor marca a cada persona adentro o afuera, sin nada en medio. A velocidad acelerada se veía como si alguien se borrara en plena calle. El visor completa ese tramo ([umbral.js](../web/umbral.js)): quien entra termina de caminar hasta la puerta de esa casa, de la escuela o del bus antes de dejar de verse, y quien sale parte de esa puerta. Dura menos de dos segundos y no cambia la hora, el lugar ni la decisión de nadie. Si la distancia es de más de once unidades no se dibuja, porque es un salto del reloj.

## Carretillas

La rueda va por delante y marca el camino; el cuerpo la sigue ([empuje.js](../web/empuje.js)). El giro es continuo: mira por dónde va a pasar la rueda, busca el ángulo libre más cercano junto a un muro y conserva el lado que eligió. La carretilla aparece y se va cuando el cuerpo llega a ese minuto, no cuando cambia el rótulo. Si la persona para a almorzar, beber, asearse o descansar sin haber entregado, la deja parada a su lado y la retoma. El encargo pendiente es el del motor; el dibujo no lo crea ni lo cierra.

## Animales

Las crías usan la malla de la vaca adulta, reducida según su edad hasta el destete. El ganado y los búfalos de las
fincas vecinas aparecen dentro de la parcela que invadieron. «Espantando ganado ajeno» y «Cercando la parcela» llevan
herramienta en la mano; «Reclamando al vecino» es una conversación.

## Compás del dibujo

Las entregas del servidor llegan a destiempo. Con el reloj a una hora por día, el mismo minuto tarda entre 1,7 y 3,1 segundos. [compas.js](../web/compas.js) mide cuánto dura un paso y guarda una reserva de algo más de media entrega, así nadie se queda quieto esperando la siguiente. Personas y vehículos usan el mismo plazo. A cambio, lo que se ve va entre una y dos entregas por detrás del reloj.

Quien abre la página o vuelve a la pestaña llega a mitad de un minuto. Esa primera espera es un pedazo y no sirve para saber cuánto dura el minuto entero: el piso es la velocidad del reloj. El dibujo empieza por los últimos minutos que ya trae la respuesta, así el pueblo aparece andando y no espera quieto la segunda entrega.

## Acompañar a alguien

Al pulsar a una persona la cámara vuela hasta ella y la acompaña ([acompanar.js](../web/acompanar.js)). Si ya se estaba cerca, se respetan el ángulo y la distancia. Se puede girar y acercar sin perderla. Cuando entra a una casa, la cámara espera en la puerta y la retoma al salir. Cuando viaja en bus, colectivo o mototaxi, sigue el vehículo. Se deja de seguir con **Soltar**, con Escape o al ir a otro lugar del mapa. En un corte histórico se abre el retrato, como antes.

## Cómo se verificó

```sh
python tests/visor/acciones.py --detalle
node --test tests/visor/ocupaciones.test.mjs
python tests/visor/personas.py --poses --contacts
python tests/visor/personas.py --webkit --poses --contacts
```

El inventario extrae las asignaciones literales de Java y los catálogos de Python sin importar el servidor. Incluye los catálogos anidados de metas, los trayectos de abasto y ejemplos de transportes con nombres variables. Clasificó 163 rótulos de código en 64 grupos, incluidos los estados de marcha, interior, tránsito y reposo. Los grupos pueden compartir gestos. La prueba de ocupaciones también ejecuta el inventario y falla si quedan acciones sin clasificar.

Con un historial experimental accesible puede añadirse `--historial /ruta/history.sqlite` a la primera orden. Abre SQLite en modo de solo lectura y acumula observaciones por rótulo. En la copia del paso 1.500.015 se clasificaron 1.946.415 observaciones en 4.335 minutos, con 101 rótulos distintos. Cuatro rótulos añadían identificadores de parcela al transporte de compost. La unión con el inventario de código dio 167 rótulos en los mismos 64 grupos. Cada minuto vuelve a contar a cada habitante. El total varía con la ventana.

El barrido de 60.000 posturas en Chromium y otras tantas en WebKit incluye los gestos de pedido, retiro, solicitud vecinal y convocatoria. Comprueba los agarres y el espacio frente a la camisa en dos niveles de detalle. Las metas opcionales y el abasto se ejercitan con casos de prueba independientes de la configuración de la partida.

Se puede sustituir `--contacts` por `--censo /ruta/estado.gz` en la prueba de navegador. Con 448 habitantes, de los cuales seis eran bebés sin faenas, la prueba evaluó 1.341.936 posturas de adultos y menores en dos niveles articulados. El barrido recorre poses de prueba por edad, sin asignarlas a nadie en la partida. Comprueba los centros de agarre, la envolvente de la camisa y los vértices de antebrazos, manos y útiles, así como la distancia del mango de azada y escoba al rostro y sombrero. La prueba de traslado cubrió otras 2.304 posturas, alternando asistencia y espera. Los resultados se refieren a una muestra finita de poses y contactos. No constituyen una simulación de contacto físico continuo de todo el pueblo.
