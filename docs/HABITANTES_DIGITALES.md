# Habitantes digitales de Matuya

El campo, los retratos y las repeticiones comparten la identidad visual de cada persona. El motor conserva su edad, ubicación, actividad y decisiones. El navegador interpreta esos datos para vestirla, animarla y mostrar sus interacciones. Un gesto visible por sí solo no acredita que una tarea se haya completado.

## Qué observar en el campo

- **Al acercarse a una persona**, la cara gana volumen, los párpados se mueven y las manos se articulan. Al cambiar de cámara, el identificador conserva la combinación de rasgos y prendas. La edad interviene en la estatura, el rostro, el cabello y la marcha. Los bebés tienen su propia figura recostada y abrigada.
- **Al seguir un recorrido**, el paso responde al desplazamiento visible. El tobillo busca la superficie bajo el talón y la punta. La rodilla se flexiona dentro del alcance de la pierna. Caminar o correr en primera persona pertenece al visitante y se controla por separado.
- **Al ver una faena**, las manos buscan puntos de apoyo sobre el objeto. La azada tiene dos agarres, el pasajero de mototaxi tiene asideros y estribos y la falda se adapta a la flexión de los muslos. [Gestos y acciones](GESTOS.md) describe el origen de cada actividad y las excepciones.
- **Al alejarse**, las siluetas comparten geometría por instancias. El nombre, la selección y la trayectoria permanecen ligados al ancla de la persona. Una figura que ya no necesita el esqueleto cercano libera esa referencia.

La escala de calle en [medidas.js](../web/medidas.js) equivale a **3,2 metros por unidad**. La referencia vertical adulta es 1,71 m antes de aplicar variaciones de talla. Es un supuesto gráfico. La percepción regional y las distancias que intervienen en las decisiones del motor conservan sus unidades propias. Una textura, una expresión facial o un color de prenda tampoco añade una variable al censo.

## Cómo se construye una identidad

[personajes.js](../web/personajes.js) obtiene variaciones estables a partir del identificador y los datos de la ficha. [rostros.js](../web/rostros.js) combina formas de infancia, escolaridad, madurez y rasgos individuales. El parpadeo, la sonrisa, el habla y el agarre disponen de canales de deformación específicos. El movimiento de los labios se asocia a la actividad y no implica que exista una grabación de voz.

[cuerpo.js](../web/cuerpo.js), [vestuario.js](../web/vestuario.js), [peinados.js](../web/peinados.js) y [faldas.js](../web/faldas.js) aportan las superficies y prendas. Las mangas comparten la transición entre torso y brazo. Las rodillas y los codos deforman las extremidades con el mismo giro que usa el esqueleto. La [pisada](../web/pisada.js) conserva el apoyo al cambiar de postura. Los gestos de manos que sostienen algo tienen preferencia sobre el balanceo libre.

## Detalle de cerca

**Manos.** Cada muñeca comparte el perfil del antebrazo. Al sostener la azada, los dedos rodean las dos empuñaduras y el pulgar se opone a los demás. Si la persona recoge la herramienta para desplazarse, libera una mano. Las asas de canasto y regadera, el bastón, el mango de la lupa y los puños de bicicleta, moto y mototaxi tienen orientaciones y grosores distintos. La mano acompaña el eje de cada objeto sin mover los anclajes que resuelven el brazo.

**Cabello y rostro.** El peinado conserva sus mechones al cambiar el detalle. La trenza de tres cabos se sujeta a la nuca y compensa parte de la inclinación al mirar hacia abajo. El recogido y la trenza usan geometrías propias, incluso al volver a cargar el mismo peinado. La luz se suaviza en mandíbula y mejillas sin eliminar la expresión de los párpados y los labios.

**Ropa.** El patrón sigue las secciones y los triángulos de la camisa. Los tirantes escolares, los del delantal, la correa del bolso y el chaleco continúan por encima de los hombros hasta la espalda. La trama del tejido y los pespuntes se atenúan al alejar la cámara. Al montar, la pretina se ajusta a la flexión de la cadera, la falda se recoge sobre ambas piernas y el bolso queda delante del pecho. El casco cubre el pelo y reemplaza temporalmente el sombrero. Al bajar se recuperan las prendas originales.

**Calzado.** Las punteras, los talones y las suelas quedan cerrados en ambos niveles de malla. El empeine y la caña de la bota comparten la transición de luz en el tobillo. Las cotas de apoyo sobre piso, estribos y pedales permanecen iguales.

Las correcciones se aplican localmente a mallas compartidas. La mano usa una forma adicional de agarre calculada al preparar la plantilla y el mismo canal de cuatro componentes que ya se enviaba a la GPU. La caída de la tela y el peinado se aproximan a partir de la postura. Las interacciones no simulan cada fibra ni la presión de cada dedo.

## Un traslado entre dos auxiliares

En [Live.java](../campo/Live.java) un auxiliar puede recibir «Cargando a un herido al puesto» mientras todavía se aproxima. La distancia de contacto de 0,5 unidades equivale a 1,60 m en la vista de calle. A esa separación un brazo no basta. Además, [auxilio.py](../campo/auxilio.py) contabiliza a quienes están en el lugar y sus funciones pueden ser diferentes.

[rescate.js](../web/rescate.js) comprueba el episodio de `traffic.alerts`, la identidad del herido, el rol y la acción de dos auxiliares adultos distintos. Ambos deben figurar en la escena del mismo caso. La comprobación usa las posiciones visibles una vez resueltos el movimiento, la separación y el suelo.

1. Los dos auxiliares han de estar en lados opuestos. Se examinan distancias de 0,43 a 0,75 m desde el centro del herido y desniveles de hasta 7,5 cm. Estos límites son filtros de representación. También se comprueba el alcance real de las cuatro manos.
2. Cada auxiliar sostiene un muslo por debajo y apoya la otra mano detrás de la espalda. La muñeca permite que los dedos sigan el contorno de la ropa. Se ensaya el alcance en los extremos de la zancada para evitar que el paciente suba y baje al alternar los pies.
3. La talla y el nivel de apoyo de los auxiliares sitúan la pelvis del herido entre 0,90 y 1,035 m sobre su ancla. Los pies cuelgan y el paciente carece de zancada propia. Esta transformación afecta únicamente al esqueleto.
4. Si falta el episodio, una de las personas, un apoyo alcanzable o el detalle de manos de alguno de los tres, el herido permanece sentado en tierra. Los auxiliares caminan o esperan según el desplazamiento. El panel sigue mostrando la acción original. Esto también se aplica a repeticiones que solo contienen coordenadas y acciones.

La postura ilustra un estado del modelo. El programa no deduce un diagnóstico, la gravedad del accidente ni el desenlace a partir de la imagen.

## Coste gráfico

[multitud.js](../web/multitud.js) usa dos niveles de malla articulada y siluetas más sencillas. El tamaño proyectado, el seguimiento, la selección y el presupuesto gráfico determinan qué cuerpos se dibujan en detalle. Los perfiles limitan simultáneamente los esqueletos y las caras finas.

| Perfil | Cuerpos articulados como máximo | Caras finas como máximo | Umbral ordinario del cuerpo |
| --- | ---: | ---: | ---: |
| Bajo | 8 | 1 | 72 px |
| Medio | 18 | 4 | 54 px |
| Alto | 32 | 12 | 44 px |
| Ultra | 40 | 16 | 37 px |

La pantalla carga [una plantilla GLB compartida](../web/assets/personas/rostros.glb) de 354.696 bytes al necesitar detalle. El catálogo registra 3.737 y 796 triángulos para los dos rostros y 1.015 y 268 para las dos manos. Al faltar el archivo o fallar la verificación se conserva la figura local simplificada y se emite un aviso. El traslado utiliza los cuerpos ya admitidos en el cuadro. Ninguna de estas operaciones introduce otra consulta de simulación por habitante.

Una medición aislada de 32 personas en marcha, perfil alto y Chromium a 1216 × 768 comparó la base `aa05df9` con el primer conjunto de figuras y gestos de la rama experimental. La escena tenía un suelo de prueba y una luz direccional. Los resultados recogen el coste de esa muestra concreta.

| Altura proyectada | Triángulos de la base | Triángulos del experimento | Llamadas de dibujo de la base | Llamadas del experimento |
| ---: | ---: | ---: | ---: | ---: |
| 4 px | 1.280 | 1.280 | 3 | 3 |
| 15 px | 25.984 | 25.984 | 5 | 5 |
| 45 px | 319.232 | 179.326 | 27 | 50 |
| 180 px | 319.244 | 312.318 | 27 | 102 |

A 45 px la geometría descendió un 44 %. La variedad de superficies aumentó las llamadas de dibujo, sobre todo en primer plano. La mediana de preparación y envío en CPU pasó de 0,6 a 0,7 ms a 45 y 180 px. Esas mediciones excluyen el resto del pueblo y no permiten inferir los FPS de una partida completa.

### Coste de la revisión de manos y ropa

La segunda comparación parte de `8a1754f` con los mismos vehículos, luz, encuadre y reloj a 1350 × 640. Se contrastaron 30 vistas en Chromium y WebKit. Esta tabla recoge cuatro fotogramas de la escena de prueba. Los dos navegadores informaron los mismos recuentos.

| Encuadre | Triángulos anteriores | Triángulos revisados | Llamadas anteriores | Llamadas revisadas |
| --- | ---: | ---: | ---: | ---: |
| Cinco personas en marcha · cerca | 79.221 | 91.233 | 47 | 49 |
| Las mismas cinco · detalle medio | 25.842 | 28.948 | 34 | 36 |
| Azada y canasto | 34.726 | 37.790 | 37 | 38 |
| Moto y bicicleta con conductores | 40.430 | 42.906 | 46 | 50 |

Los paneles de tela y las superficies cerradas añaden geometría en los dos niveles. El detalle medio omite la vuelta del dobladillo y simplifica la cintura al caminar. Para los cinco peatones, el incremento fue del 15,2 % de cerca y del 12,0 % en detalle medio, con dos llamadas adicionales en cada caso. En la prueba habitual de identidad las personas de dos años en adelante utilizaron entre 15.369 y 20.865 triángulos de cerca y entre 4.606 y 7.254 en detalle medio. Los límites de personas por cuadro, las siluetas lejanas y el tamaño de descarga de la plantilla se mantienen. Estos recuentos no miden el tiempo total de renderizado.

## Procedencia y reproducción

La geometría anatómica se deriva de las bases y objetivos de MakeHuman incluidos en [MPFB 2.0.18](https://extensions.blender.org/add-ons/mpfb/). Los autores registrados son MakeHuman Community, Data Collection AB, Joel Palmius y Jonas Hauquier. Los [apartados C y D de su licencia](https://github.com/makehumancommunity/mpfb2/blob/d0a32e57a7f915cb2f2b95410e2117648c7bbb7e/LICENSE.md) identifican los datos básicos bajo CC0. El repositorio distribuye la geometría derivada de rostro y mano, con sus niveles y formas de expresión. El complemento de Blender se usa en la preparación local.

El [catálogo](../web/assets/personas/catalogo.json) conserva origen, autoría, licencia, dimensiones y huellas SHA-256 de las entradas y el resultado. La compilación registrada usó Blender 5.3.1 y produjo la huella `7b71a95666c5a54994d320c1c57ca9f52abe42b6afcfc98f2bb307dcee39ace7`. Para reproducirla en un directorio aparte con el paquete oficial ya descargado se puede ejecutar lo siguiente.

```sh
python ops/personas/generar.py --zip /ruta/add-on-mpfb-v2.0.18.zip --output /tmp/matuya-personas
cmp /tmp/matuya-personas/rostros.glb web/assets/personas/rostros.glb
```

Al omitir `--zip`, el [generador](../ops/personas/generar.py) descarga el paquete fijado y verifica su huella. Blender usa un perfil temporal y ejecuta [la preparación de geometría](../ops/personas/anatomia.py) sin red. No hace falta instalar MPFB en el perfil habitual de Blender para ver la escena.

## Verificación

Desde la raíz del repositorio, con Node y el entorno Python de Playwright del proyecto, se pueden repetir las comprobaciones sin conectar con la partida del profesor.

```sh
node --test tests/visor/*.test.mjs
python tests/visor/personas.py --poses --contacts --rescate
python tests/visor/personas.py --webkit --poses --contacts --rescate
```

[Las pruebas de las prendas y los agarres](../tests/visor/acabados.js) recorren 608 agarres de azada y 960 de manillar en los dos niveles. Miden la distancia de cada vértice de la mano al eje, comprueban que los dedos rodeen el puño y que la palma permanezca centrada. El radio mínimo medido fue 0,01833 frente a 0,018 en la azada y 0,01116 frente a 0,011 en el manillar, en las coordenadas locales de cada objeto. El ensayo comprueba vértices de una muestra de posturas. No constituye una garantía de colisión exacta en toda la superficie ni en todos los gestos.

También se verifica que el bolso no envuelva vértices del muslo, que se recuperen la ropa y el cabello al descender y que los bordes de cada zapato y suela tengan dos caras con orientaciones opuestas. En seis secciones laterales se mide el encuentro de cintura y muslo en bicicleta y moto. La diferencia de profundidad más alta fue de 3,1 mm y el producto escalar de las normales interpoladas se mantuvo por encima de 0,94, donde 1 indica la misma orientación.

[La prueba del traslado](../tests/visor/rescate.js) emplea casos sintéticos porque el tramo histórico consultado de 4.325 minutos carecía de estas dos acciones simultáneas. Con 52 tríos, dos niveles de detalle, cuatro distancias y 18 fases, Chromium y WebKit recorrieron 7.488 cuadros. Se resolvieron 18.720 apoyos en 4.680 cuadros y se conservó la espera en los otros 2.808. Se comprobaron otros 17 casos de rechazo, incluidos incidentes diferentes en el mismo lugar, ausencia de un auxiliar y trayectos obstruidos.

El error de posición de la muñeca respecto a su objetivo quedó por debajo de 1 mm. La distancia estimada entre los dedos deformados y las envolventes de camisa y muslo estuvo entre −8,1 y +6,6 mm. El signo negativo indica una pequeña penetración en la envolvente. El ensayo mide superficies aproximadas durante un conjunto finito de poses. Conviene revisar también una transferencia real cuando la simulación registre un episodio completo.
