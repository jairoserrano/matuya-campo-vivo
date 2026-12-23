# Especificación · Auxilio ante accidentes y ciclo de respuesta colectiva

**Estado:** borrador de la fase 3 para revisión del modelador, 18 de diciembre de 2026. No hay código implementado. Todo valor marcado `TBD` requiere una decisión con fuente o un supuesto explícito que después se varía en la fase 5.

**Decisiones ya tomadas por el modelador**

1. Se empieza por los accidentes de bicicleta y moto que ya existen en [transito.py](../campo/transito.py).
2. Los vecinos no reemplazan por completo la atención médica. La respuesta depende del nivel de gravedad.
3. El alcance de la percepción corresponde a la visión humana media.
4. Cada déficit se informa en su lugar. Por ejemplo, la cola en el puesto de salud y el riesgo vial en el tramo de vía.
5. El ciclo se cierra hasta la respuesta colectiva y de gobierno. Las mejoras deben emerger de percepción, decisión y aprendizaje, no de recalibrar indicadores.
6. **No hay un gran hermano.** Nadie sabe lo que no percibió ni le comunicaron. La ayuda médica no llega si nadie la avisa. Sin comunicación no hay auxilio. Los implicados pueden valerse de sus propios medios.

**Principio de información.** Todo conocimiento de un agente o de una institución proviene de una de dos vías:

- su propia percepción, dentro del alcance de la sección 3;
- un mensaje recibido por un canal de la sección 3.3.

Los registros institucionales y las señales de lugar se construyen solo con reportes. La vista del investigador puede mostrar la verdad del mundo. Los agentes y las instituciones no. La diferencia entre lo ocurrido y lo reportado es un resultado que se mide.

## 1. Situación actual

| Aspecto | Código actual | Limitación |
|---|---|---|
| Ocurrencia | `transito.incident` sortea por minuto de recorrido según distancia, lluvia, estado del vehículo y de la Vía norte ([transito.py:286](../campo/transito.py)) | Un único nivel de daño: −10 de energía, +12 de estrés |
| Percepción | Nadie percibe el accidente. `Perception` en [Live.java](../campo/Live.java) contiene estado propio y destinos calculados por Python | No hay sucesos del entorno en la percepción |
| Respuesta | Python asigna al titular de contrato médico más cercano ([transito.py:338](../campo/transito.py)). El agente obedece con prioridad ([Live.java:351](../campo/Live.java)) | **Despacho omnisciente:** el médico acude sin que nadie le avise. Contradice el principio de información y se retira. Los testigos siguen su camino |
| Comunicación | No existe un canal. No hay teléfonos ni mensajes entre personas salvo el protocolo de cuidado del hogar | Se define en la sección 3.3 |
| Resultado | Cinco minutos de atención a 1,5 unidades o menos. Sin atención en 90 minutos, enfermedad hasta día + 2 | Sin primeros auxilios, traslado ni capacidad del puesto |
| Aprendizaje | No existe | Nadie recuerda el lugar del accidente ni pide arreglar la vía |

## 2. Glosario de este módulo

- **Suceso**: hecho del entorno con lugar, momento, gravedad y visibilidad. El entorno lo emite. No delibera.
- **Testigo**: agente que percibe el suceso dentro de su alcance.
- **Auxiliador**: testigo que decide intervenir.
- **Personal médico**: titulares de los contratos Medicina, Enfermería y Auxiliar de cuidado.
- **Señal de lugar**: déficit asociado a un sitio, como un tramo de vía o el puesto de salud, que se puede percibir y reportar.

## 3. Escala y percepción (componente del entorno)

### 3.1 Escala del mapa · decisión previa

El mapa no tiene escala física declarada. Hay dos referencias incompatibles:

| Referencia | Valor en el código | Metros por unidad |
|---|---|---|
| Marcha: `STRIDE = 0,72` unidades por minuto ([Live.java:269](../campo/Live.java)) con marcha cómoda adulta de unos 80 m/min | 0,72 u/min | ≈ 111 m (`TBD`: confirmar la velocidad de marcha, por ejemplo con Bohannon 1997, *Age and Ageing*) |
| Altura de una figura adulta en 3D ([personajes.js](../web/personajes.js)) | ≈ 1,05 u | ≈ 1,6 m |

La figura 3D está agrandada para que se vea, como en cualquier mapa ilustrado. **Decidido el 18 de diciembre de 2026:** la escala física se fija por la marcha, que es la que gobierna tiempos y distancias. La figura se declara solo como representación visual. `SCALE_M_PER_U = 111`. Pendiente de confirmar con una fuente la velocidad de marcha que la sustenta.

Consecuencia: con 111 m por unidad, la visión humana alcanza una fracción de unidad. Solo verán un accidente quienes estén en la misma calle y cerca. Es el comportamiento esperado.

### 3.2 Alcance de la percepción

Se separan dos alcances, porque notar que algo pasa no equivale a reconocer quién es:

| Parámetro | Significado | Valor | Fuente candidata |
|---|---|---|---|
| `R_NOTICE_M` | Notar una caída o un pedido de ayuda (vista y oído) | `TBD` | Por definir con el modelador |
| `R_IDENTIFY_M` | Reconocer a la persona, útil para el vínculo | `TBD` (orden de 15–25 m) | Wagenaar y van der Schrier 1996; Lampinen et al. 2014, *Psychonomic Bulletin & Review* |
| `LIGHT_FACTOR` | Reducción de alcance de noche y en el crepúsculo | `TBD` | Wagenaar y van der Schrier 1996, iluminación |

**Reglas del componente de percepción** (Python, sin decisión):

- P1. Un agente que está bajo techo (`indoors`), ausente o dormido no percibe sucesos exteriores.
- P2. Un suceso es perceptible si la distancia es menor o igual a `R_NOTICE_M × LIGHT_FACTOR(hora)`. No se modela oclusión por edificios en esta versión. Queda registrado como límite.
- P3. La percepción entrega al agente BESA: identificador del suceso, tipo, gravedad aparente, distancia, si identifica a la víctima, vínculo con ella si la identifica, y número de otros testigos visibles.
- P4. La gravedad aparente puede diferir de la real con probabilidad `MISJUDGE_P = TBD`. La valoración de cerca la corrige.

### 3.3 Canales de comunicación

El aviso solo existe si viaja por un canal. Cada canal tiene alcance, demora y condición de uso.

| Canal | Alcance | Demora | Condición | Parámetros |
|---|---|---|---|---|
| Voz (grito o llamada a viva voz) | `R_SHOUT_M` alrededor de quien grita | Inmediata | Emisor consciente. Receptor despierto, sin importar si está bajo techo (`TBD` atenuación) | `R_SHOUT_M = TBD` |
| En persona | Ir hasta el receptor y decírselo | Tiempo de marcha con la escala de 111 m | Saber dónde está o dónde encontrarlo: casa, puesto de salud, lugar de trabajo conocido | Ninguno nuevo |
| Mensajero | Enviar a otra persona, por ejemplo un hijo | Tiempo de marcha del mensajero | El mensajero acepta y conoce el destino | Edad mínima `TBD` |
| Teléfono | Cualquier persona cuyo número conoce | `TBD` minutos | El emisor tiene celular con saldo o batería, hay cobertura en el lugar y el receptor contesta | `PHONE_OWNERSHIP` por edad y hogar, `COVERAGE` por zona, `ANSWER_P` |

- La agenda de contactos es la red de vínculos existente. Un número se conoce si hay vínculo con la persona o si es de una institución pública conocida, como el puesto de salud (`TBD`).
- El receptor decide en su propia guarda si atiende, igual que el cuidador en el protocolo `Care`. El personal médico dormido, ocupado o fuera de turno puede no contestar.
- Cada persona recuerda sus intentos fallidos del caso, y solo ella los conoce. Si no le contestan, prueba con otro contacto y no insiste con el mismo antes de `CALL_AGAIN` = 5 minutos (D). Si va al puesto y no hay nadie, vuelve con el herido y no regresa antes de `POST_AGAIN` = 30 minutos (D). Agregado el 2026-12-22: antes repetía el aviso cada minuto.
- Fuentes candidatas para tenencia de celular y cobertura rural: DANE, Encuesta de Tecnologías de la Información en Hogares y ECV, por zona rural (`TBD`).

### 3.4 Red de transporte por medio (componente del entorno)

**Indicación del modelador (M):** los medios de transporte tienen rutas y algunos lugares no son accesibles para ciertos medios.

**Hoy:**

- [Paths.java](../campo/Paths.java) tiene una sola grilla de costos para todos. La vía cuesta 10, el resto 15 y los muros 0.
- El bus y el mototaxi circulan solo por la Vía norte (`LANE = 6,5` en [transito.py](../campo/transito.py)).
- Bicicletas y motos particulares usan la misma red que los peatones.
- El personal médico "en ambulancia" avanza tres pasos por minuto por donde sea.

**Propuesta (D, para confirmar):** cada celda de la red tiene una clase y cada medio una lista de clases permitidas.

| Clase de vía | A pie | Bicicleta | Moto | Bus o vehículo de cuatro ruedas | Animal de carga |
|---|---|---|---|---|---|
| Vía principal pavimentada | Sí | Sí | Sí | Sí | Sí |
| Vía terciaria o carreteable | Sí | Sí | Sí | Solo sin lluvia fuerte (> 10 mm), `TBD` | Sí |
| Camino o trocha | Sí | Sí, a la mitad de velocidad | Sí, a la mitad de velocidad | No | Sí |
| Sendero o interior de parcela | Sí | No | No | No | Sí |
| Río sin puente | Solo por vado conocido | No | No | No | Por vado |

- La clase de cada tramo se fija en el mapa. La asignación concreta de tramos es una decisión del modelador, propuesta por mí sobre el trazado actual en la fase 4.
- La lluvia puede cerrar temporalmente un tramo terciario para vehículos.
- La red la percibe cada agente por su experiencia. Nadie sabe que un tramo está cerrado hasta verlo o que se lo digan. Así se cumple el principio de información.

**Consecuencias para el auxilio:**

1. Los accidentes de bicicleta y moto solo ocurren en tramos permitidos para ese medio.
2. El tiempo de llegada del personal médico se calcula sobre la red de su medio: a pie, en moto o, si existe, en un vehículo del puesto. Se retira el avance de tres pasos por minuto por cualquier lugar.
3. El traslado de un caso grave requiere llegar al punto más cercano accesible para un vehículo. Desde el lugar del accidente hasta ese punto, la víctima se lleva en camilla o en brazos por `n ≥ 2` personas (D). El tiempo de ese tramo cuenta.
4. Las veredas sin vía carreteable quedan más lejos de la atención en tiempo, no en distancia. Es otra fuente esperada de la diferencia rural de AC4.
5. Mejorar una vía, abrir un tramo o construir un puente es un uso posible de la partida de vías. Pasa a la lista de capacidades de la sección 8.4.

## 4. Accidente con niveles de gravedad

Se conserva la probabilidad actual de ocurrencia. Se añade un sorteo de gravedad con flujo aleatorio propio por semilla, identidad y paso.

| Nivel | Efecto inmediato | Quién puede resolverlo | Si nadie atiende |
|---|---|---|---|
| Leve (raspones, golpe) | Energía −`TBD`, estrés +`TBD` | Un vecino con primeros auxilios básicos. No requiere personal médico | Se recupera solo, más lento. Estrés y desconfianza |
| Moderado (esguince, herida) | Inmovilizado `TBD` min, energía −`TBD` | El vecino estabiliza. Personal médico debe completar la atención | Enfermedad `TBD` días, más que hoy |
| Grave (fractura, trauma) | Inmovilizado, deterioro por minuto sin atención `TBD` | Requiere personal médico y traslado al puesto de salud. El vecino solo acompaña, avisa y protege | Enfermedad prolongada o desenlace definido en la fase 3 (`TBD`) |

En un caso grave la víctima puede quedar inconsciente con probabilidad `P_UNCONSCIOUS = TBD`. Inconsciente no grita, no llama y no se mueve. Solo la puede auxiliar quien la vea.

`P_SEVERITY = {leve: TBD, moderado: TBD, grave: TBD}`. Fuente candidata: proporción de lesionados por gravedad en siniestros de ciclistas y motociclistas en Colombia (Agencia Nacional de Seguridad Vial, Medicina Legal Forensis). Factores como moto frente a bicicleta y lluvia pueden desplazar la distribución (`TBD`).

## 5. Conducta del testigo (decisión individual en BESA)

### 5.1 Registro de comportamiento B-Witness

```yaml
- id: B-Witness
  agent: Human (Live.java), registro laboral y familiares de 12 años o más (edad mínima TBD)
  trigger: la percepción contiene un suceso Accident no resuelto dentro del alcance
  conditions: despierto, al aire libre, no está atendiendo otra emergencia
  options: [seguir de largo, acercarse y valorar, primeros auxilios, avisar a personal médico, acompañar al puesto de salud]
  effect: ver 5.2 y el protocolo de la sección 6
  source: Darley y Latané 1968; Fischer et al. 2011 (metaanálisis, el efecto espectador se reduce en emergencias peligrosas); Philpot et al. 2020 (en espacios públicos intervenir es la norma); Burnstein, Crandall y Kitayama 1994 (parentesco)
  oracle: ver sección 9
```

### 5.2 Disposición a intervenir

La guarda React evalúa, antes de la agenda ordinaria y después de las obligaciones vitales, una puntuación:

```
ayudar = w_g · gravedad_aparente
       + w_b · vínculo(víctima)          (0 si no la identifica)
       + w_s · solidaridad
       − w_d · distancia / R_NOTICE_M
       − w_c · costo de la agenda actual  (cuidado a cargo, turno, cita, jornal)
       − w_e · fatiga
       − w_n · difusión(n_testigos)
```

- Interviene si `ayudar > θ_help`.
- `difusión(n)` crece con el número de otros testigos y es menor cuanto mayor la gravedad, siguiendo Fischer et al. 2011.
- Si alguien ya está atendiendo, los demás testigos evalúan una opción de menor costo: avisar al médico o ceder el paso.
- Todos los pesos y `θ_help` son `TBD` y se varían en la fase 5.
- **Prioridad declarada:** cuidar a un bebé a cargo y una emergencia propia preceden al auxilio. Un adulto con niño a cargo puede avisar sin acercarse.

### 5.3 Qué puede hacer según el nivel y su formación

| Opción | Requisito | Leve | Moderado | Grave |
|---|---|---|---|---|
| Valorar de cerca | Estar a ≤ `R_CONTACT` | Confirma el nivel | Confirma | Confirma |
| Primeros auxilios | Ninguno; mejor con formación (`firstAid`) | Resuelve en `TBD` min | Estabiliza: frena el deterioro | No resuelve. Protege y acompaña |
| Avisar a personal médico | Saber a quién (contacto o lugar) | Opcional | Necesario | Necesario |
| Acompañar al puesto | Víctima móvil | Opcional | Si el médico lo indica | Solo con personal médico |

`firstAid` es una habilidad nueva por persona, inicialmente `TBD`. Puede aumentar con una capacitación del programa público (sección 8).

### 5.4 Medios propios de la víctima (B-Victim)

```yaml
- id: B-Victim
  agent: Human accidentado
  trigger: accidente propio
  conditions: consciente
  options: [levantarse y seguir, gritar pidiendo ayuda, llamar por teléfono a un familiar o contacto, llamar al puesto de salud, ir por su cuenta al puesto, esperar]
  effect: según nivel y medios. Leve: puede seguir o ir al puesto. Moderado: no puede caminar lejos (TBD), puede gritar o llamar. Grave consciente: solo gritar o llamar si tiene celular y cobertura
  source: principio de información; decisión del modelador 2026-12-18
  oracle: sin celular, sin cobertura o inconsciente, la víctima no emite llamada; gritar solo alcanza a quienes están dentro de R_SHOUT_M
```

La víctima decide en su propia guarda con su vínculo, su dinero (el traslado puede costar) y su evaluación del daño. Puede subestimarlo con `MISJUDGE_P`.

## 6. Protocolo BESA de auxilio

Sigue el patrón del protocolo de cuidado existente (`Care` y `Contact` en [Live.java](../campo/Live.java)): mensajes `DataBESA` con emisor, receptor, paso y respuesta, entregados con `sendEvent`.

| Paso | De → A | Mensaje | Condición y cambio de estado |
|---|---|---|---|
| 1 | Entorno → Testigo | `AccidentSeen(evento, gravedad_aparente, distancia, n_testigos)` dentro de `Perception` | P1 a P3 |
| 2 | Testigo → Entorno | `Approach(evento)` | `ayudar > θ_help`. El testigo pasa a "Auxiliando" y camina al lugar |
| 3 | Entorno → Auxiliador | `Assessed(evento, gravedad_real)` | Llega a ≤ `R_CONTACT` |
| 4 | Auxiliador o víctima → Personal médico | `CallMedic(evento, gravedad, lugar, canal)` | Moderado o grave, o leve sin mejoría. Solo por un canal de 3.3: a quien conoce, al puesto de salud o yendo en persona. Sin canal disponible, no hay aviso |
| 5 | Personal médico → Emisor | `MedicAnswer(en camino \| ocupado \| sin respuesta)` | Decide el médico en su guarda según su estado. Si no contesta o está ocupado, el emisor puede intentar otro contacto o enviar un mensajero. Máximo `TBD` intentos |
| 6 | Auxiliador → Entorno | `FirstAid(evento, minutos)` | Leve: resuelve. Moderado: detiene el deterioro |
| 7 | Personal médico → Entorno | `Handover(evento)` | Llega. El auxiliador queda libre o acompaña |
| 8 | Entorno → todos los involucrados | `Outcome(evento, resultado, tiempos)` | Cierre. Alimenta la memoria y las señales de lugar |

**No hay despacho de respaldo.** El despacho omnisciente actual se retira. Si nadie ve el accidente y la víctima no puede comunicarse, nadie acude. El caso queda sin atención y el mundo aplica sus consecuencias. Solo se cuenta en la vista del investigador. El puesto de salud únicamente sabe de los casos que le avisaron o que llegaron por su cuenta.

## 7. Consecuencias individuales y sociales

| Id | Efecto | Implementación existente que se reutiliza |
|---|---|---|
| C1 | Víctima: gratitud hacia quien la auxilió. Aumenta el vínculo | `bonds.bond`, `emergencia.remember` |
| C2 | Auxiliador: reputación `+TBD`; costo de agenda registrado (jornal perdido, cuidado aplazado) | Reputación y contabilidad de jornales |
| C3 | Testigo que no ayudó y fue identificado por la víctima: vínculo `−TBD` | Memoria social |
| C4 | Relato: el testigo cuenta lo ocurrido a sus contactos. La noticia tiene vencimiento | Rumor en [tejido.py](../campo/tejido.py) |
| C5 | Memoria de lugar: quien sufrió o vio un accidente recuerda el tramo y puede evitarlo | Bandera `avoidance` y rutas por la red vial |

## 8. Cierre del ciclo: señales de lugar, petición, presupuesto y aprendizaje

### 8.1 Señales de lugar (déficit informado donde ocurre)

Las señales son registros hechos con reportes, no con la verdad del mundo.

- S1. **Tramo de vía**: accidentes **reportados** por tramo en una ventana de `TBD` días, con su gravedad. Un accidente queda reportado si el personal médico lo atendió, si alguien lo contó a la junta o al alcalde, o si llegó al puesto. Se muestra en el mapa sobre el tramo.
- S2. **Puesto de salud**: lo que el personal registra: llamadas recibidas, casos atendidos, casos que llegaron tarde y cola de citas. La cola pasa a depender de quienes se enferman o se accidentan y acuden o llaman, no de un turno fijo cada 21 días.
- **Subregistro observable**: el investigador compara accidentes ocurridos y reportados por tramo. Un tramo peligroso pero solitario puede no generar petición. Es un resultado emergente esperado.

### 8.2 Petición ciudadana generalizada

Se extiende la vía que hoy solo existe para el agua ([commons.py](../campo/commons.py)) a cualquier lugar con señal.

- Un hogar firma una petición si uno de sus miembros sufrió, auxilió o vio un accidente en el tramo, o si esperó atención en el puesto.
- Con `N_PETITION` firmas de hogares distintos, el tema entra en la agenda.
- La junta convoca y vota con el quórum vigente.
- Lo aprobado pasa al ciclo presupuestal.

### 8.3 Ciclo presupuestal por partidas

Hoy cada programa toma del presupuesto el primero que llega.

- Cada 28 días, coincidiendo con la votación existente, el gobierno reparte el presupuesto en partidas: salud, vías, cuidado, alimentación, suelo, obras y nómina.
- Cada programa gasta solo de su partida.
- El reparto combina tres entradas con pesos `TBD`:
  - la plataforma ganadora;
  - las peticiones aprobadas;
  - el cambio observado en las señales de lugar.
- **Decidido el 18 de diciembre de 2026: reparte un alcalde que es un habitante elegido y agente BESA** (sección 8.6). El dinero, las partidas y su contabilidad siguen en Python como institución. La decisión del reparto la toma el agente.

### 8.4 Capacidades que dependen de la partida

| Partida | Capacidad | Efecto sobre el ciclo de accidentes |
|---|---|---|
| Vías | Reparación del tramo con más accidentes | Reduce el factor de vía ya presente en la probabilidad de accidente |
| Vías | Mejorar la clase de un tramo, por ejemplo de trocha a carreteable, o construir un puente | Acerca la atención y el traslado a veredas aisladas (sección 3.4) |
| Salud | Horas de personal y citas diarias | Más rapidez y disponibilidad de despacho |
| Salud | Capacitación en primeros auxilios | Sube `firstAid` de los asistentes, que resuelven más casos leves y estabilizan mejor |

### 8.5 Aprendizaje institucional

Al cierre de cada ciclo, el gobierno compara el indicador objetivo de cada partida con el ciclo anterior. Ejemplos: accidentes por tramo, minutos hasta la primera ayuda, atenciones fallidas. Actualiza una estimación de efectividad con la regla de [aprendizaje.py](../campo/aprendizaje.py) (`p ← p + α(resultado − p)`, `α = TBD`), que pondera el reparto del ciclo siguiente.

La estimación de efectividad es memoria personal del alcalde (sección 8.6), no de la institución. **Decidido el 18 de diciembre de 2026: los alcaldes aprenden del anterior, pero el conocimiento no se transmite directamente.** No hay una mente maestra. El alcalde nuevo empieza sin la estimación de su antecesor y construye la suya por tres vías indirectas:

1. **Archivo público.** Partidas asignadas y gastadas por ciclo, actas de la junta y registros del puesto de salud y de obras. Es incompleto: solo contiene lo reportado (principio de información). El alcalde lo consulta al asumir y forma una estimación inicial con el cambio registrado de cada indicador, ponderada por `w_archive = TBD`.
2. **Conversación con el exalcalde.** Solo si existe vínculo y ambos aceptan conversar (protocolo `Converse`). El exalcalde comparte su estimación de una partida a la vez. El receptor la integra con su confianza en él, como en la transmisión de prácticas de [bonds.py](../campo/bonds.py). Puede llegar sesgada o no llegar.
3. **Experiencia propia y relatos.** Lo que vivió como habitante durante el período anterior y lo que le cuentan los vecinos.

Así pueden emerger continuidad de políticas entre alcaldes aliados, rupturas entre rivales y errores repetidos cuando el archivo es pobre.

### 8.6 Alcalde elegido (agente BESA)

Reemplaza la votación de plataforma actual ([tejido.py](../campo/tejido.py), cada 28 días) y reutiliza el mecanismo de candidatura y apoyo de la elección de líder ([initiatives.py:85](../campo/initiatives.py)). Las dos decisiones pasan de Python a la guarda del agente.

**Calendario.** Período de `TERM_DAYS = TBD` días simulados. En Colombia el período municipal es de cuatro años; trasladado a esta simulación sería del orden de 1.460 días. El modelador decide si se usa el período real o uno comprimido para que el ciclo se observe. El reparto de partidas sigue siendo cada 28 días dentro del período.

```yaml
- id: B-Candidate
  agent: Human adulto del registro laboral, residente, no ausente
  trigger: apertura de candidaturas TBD días antes de la elección
  conditions: edad >= TBD; no está a cargo exclusivo de un dependiente (TBD)
  options: [postularse, no postularse]
  effect: si se postula, publica una agenda = las 2 partidas que más le importan según lo que él mismo percibió y su memoria (accidentes vistos o sufridos, espera en el puesto, faltantes de su hogar, vía de su sector)
  source: reutiliza propensiones social y duty de profile(); TBD fuente de participación política
  oracle: nadie sin el requisito se postula; la agenda publicada coincide con sus dos mayores saliencias registradas
- id: B-Vote
  agent: Human adulto
  trigger: día de elección
  conditions: civismo + 0,4·reputación > 0,55 (regla vigente en Live.java)
  options: candidatos inscritos
  effect: vota por quien maximiza  a·coincidencia(agenda, sus problemas) + b·vínculo + c·misma comunidad + d·evaluación retrospectiva del alcalde saliente (si es candidato)
  source: elección de líder vigente (vínculo, comunidad, solidaridad); voto retrospectivo, Fiorina 1981 (por verificar)
  oracle: con todo igual, un problema propio que coincide con la agenda no reduce la probabilidad de apoyo; la evaluación retrospectiva usa solo hechos que el votante vivió o le contaron
- id: B-Mayor
  agent: Human elegido; conserva su identidad, hogar, vínculos y memoria
  trigger: cierre presupuestal cada 28 días; peticiones aprobadas por la junta
  conditions: en ejercicio
  options: reparto del presupuesto disponible entre partidas
  effect: reparto = f(agenda propia, peticiones aprobadas, señales de lugar que recibe en informe, su estimación de efectividad por partida, su vínculo y comunidad); la institución valida que la suma sea igual al disponible y ejecuta
  source: TBD (sesgo de saliencia personal y favoritismo territorial como hipótesis explícitas para variar)
  oracle: suma de partidas = disponible; una partida con petición aprobada no recibe cero (TBD si es regla dura); con efectividad observada mayor, la partida no baja en el ciclo siguiente salvo cambio de agenda declarado
```

**Información del alcalde.** No recibe un informe omnisciente. Sabe lo que:

- percibe él mismo;
- le cuentan en conversaciones, con las quejas y relatos del protocolo `Converse` existente;
- le llega en peticiones aprobadas por la junta;
- le reporta el personal del puesto de salud y de obras, si esos reportes existen (`TBD`: periodicidad y contenido).

Las fuentes se ponderan con `w_own`, `w_told` y `w_report` (`TBD`). Así puede emerger un alcalde que atiende más lo que vio en su barrio o lo que le cuentan sus contactos.

**Rendición de cuentas.** Al terminar el período, B-Vote incluye la evaluación retrospectiva. Si no hay límite de reelección (`TBD`), pueden emerger alcaldes que se mantienen o que pierden por desatender un problema visible.

**Emergencia esperada, sin programarla:** tramos peligrosos que los vecinos evitan, barrios con más auxilio mutuo, personas de referencia a quienes se acude, peticiones que surgen donde se acumulan accidentes, y un gobierno que mueve presupuesto hacia lo que funcionó.

## 9. Oráculos para la fase 4

| Prueba | Fila | Oráculo |
|---|---|---|
| Percepción | AX1 | Un agente bajo techo, dormido o fuera de alcance no recibe `AccidentSeen`. Uno dentro de alcance de día sí. De noche el alcance se reduce por `LIGHT_FACTOR` |
| Escala | AX1 | La conversión metros↔unidades es única y la usan percepción y desplazamiento |
| Gravedad | AX2 | Con la misma semilla e identidad, el nivel sorteado es reproducible. Las frecuencias en 10⁵ sorteos están dentro de ±1 % de `P_SEVERITY` |
| Decisión | AX3 | Con mayor gravedad o mayor vínculo, la disposición no disminuye. Con más testigos y la misma gravedad, no aumenta. Un adulto con bebé a cargo no se acerca |
| Protocolo | AX4 | Moderado: la secuencia es `Approach → Assessed → CallMedic → MedicAnswer → FirstAid → Handover → Outcome`. Ningún caso grave se cierra con `Outcome = resuelto` sin `Handover` |
| Sin gran hermano | AX4, AX9 | Sin un mensaje `CallMedic` recibido por un canal válido, ningún personal médico cambia su agenda por un accidente. Ninguna institución registra un suceso sin un reporte |
| Canales | AX9 | La voz llega solo dentro de `R_SHOUT_M`. Sin celular, sin cobertura o inconsciente no hay llamada. El aviso en persona tarda lo que tarda la marcha |
| Conservación | AX5 | La gratitud solo existe si hubo `FirstAid` o `CallMedic` por ese agente. Ningún vínculo cambia sin un `Outcome` |
| Petición | AX6 | Sin firmas suficientes no hay agenda. Con firmas y quórum se registra votación y resultado, incluido el rechazo |
| Presupuesto | AX7 | La suma de partidas es igual al presupuesto disponible. Ningún programa gasta fuera de su partida. El dinero se conserva |
| Aprendizaje | AX7 | Con el indicador sin cambio, la efectividad converge al valor observado. La regla no usa resultados futuros |

## 10. Experimento propuesto para la fase 5 (`TBD` del modelador)

Copias idénticas del pueblo, varias semillas, un mismo calendario de accidentes:

- **A**: comportamiento actual con despacho omnisciente. Solo como referencia de comparación; no forma parte del modelo nuevo.
- **B**: testigos que perciben y auxilian, víctimas con medios propios y canales de comunicación. Sin despacho de respaldo.
- **C**: B más señales de lugar, peticiones, presupuesto por partidas y aprendizaje institucional.

**Respuestas por medir:** minutos hasta la primera ayuda y hasta la atención médica, casos sin atención por nivel, quién ayuda (vínculo, distancia, número de testigos), carga y costo para los auxiliadores, accidentes por tramo a lo largo del tiempo, presupuesto por partida y cambios en la red.

**Respuestas adicionales:** accidentes ocurridos frente a reportados, canal usado en cada aviso, casos sin atención por falta de comunicación.

**Ablaciones:** sin efecto espectador; sin vínculo; sin teléfonos; cobertura total frente a cobertura rural. Los criterios de aceptación se fijan antes de correr.

## 11. Decisiones del 18 de diciembre de 2026

Origen de cada valor:

- **M**: decidido por el modelador.
- **D**: decidido por delegación del modelador, como supuesto explícito con justificación.

Todo valor D se varía en la fase 5 dentro del rango indicado. Las fuentes citadas de memoria se marcan "por verificar" hasta confirmarlas.

### 11.1 Percepción y comunicación

| Parámetro | Valor | Unidades del mapa (÷111) | Origen | Rango fase 5 | Justificación |
|---|---|---|---|---|---|
| Alcance | Humano | — | M | — | Decisión del modelador |
| `R_NOTICE_M` (notar una caída de día) | 100 m | 0,90 | D | 50–200 m | Una persona en el suelo y su movimiento se distinguen en espacio abierto mucho antes de reconocer el rostro. Supuesto |
| `R_IDENTIFY_M` (reconocer a la persona) | 20 m | 0,18 | D | 15–25 m | Wagenaar y van der Schrier 1996 (regla de unos 15 m); Lampinen et al. 2014. Por verificar |
| `LIGHT_FACTOR` | Día 1; crepúsculo 0,6; noche 0,25 | — | D | Noche 0,1–0,5 | Alumbrado rural limitado. Supuesto |
| `R_SHOUT_M` (alcance de un grito) | 60 m exterior; ×0,5 bajo techo | 0,54 | D | 30–120 m | Supuesto conservador para entorno rural con ruido bajo |
| `MISJUDGE_P` | 0,2 | — | D | 0–0,4 | Error de valoración a distancia. Supuesto |
| Teléfono | No todos lo tienen por ahora | — | M | — | Decisión del modelador |
| `PHONE_OWNERSHIP` | Adultos: 60 %, con mayor probabilidad a mayor saldo del hogar. 12–17 años: 30 %. Menores de 12: 0 % | — | D | Adultos 40–90 % | Supuesto. Contrastar con DANE ENTIC Hogares, zona rural. La adquisición futura queda abierta ("por ahora") |
| `COVERAGE` | Casco urbano 0,95; rural disperso 0,6 por intento | — | D | Rural 0,3–0,9 | Supuesto. Contrastar con datos de cobertura por municipio |
| `ANSWER_P` | 0,8 despierto y libre; 0,3 ocupado; 0,1 dormido | — | D | ±0,2 | Supuesto |
| Número del puesto de salud | Lo conocen los adultos que lo visitaron alguna vez o que tienen vínculo con su personal | — | D | Todos o nadie | Coherente con el principio de información |

### 11.2 Gravedad y desenlaces

| Nivel | Probabilidad base | Efecto | Atención | Sin atención |
|---|---|---|---|---|
| Leve | 0,75 | Energía −5, estrés +8 | Se resuelve con 5 min de primeros auxilios o sola en 15 min | Sin enfermedad. Estrés residual |
| Moderado | 0,20 | Energía −15, estrés +15. No puede caminar más de 1 unidad (≈ 111 m) durante 60 min | Primeros auxilios detienen el deterioro. Requiere personal médico antes de 120 min | Enfermedad 3 días |
| Grave | 0,05 | Energía −30, estrés +25. Inmovilizado. `P_UNCONSCIOUS = 0,3` | Requiere personal médico y traslado al puesto antes de 180 min | Enfermedad 21 días y capacidad laboral reducida 50 % durante 60 días. La muerte queda fuera de esta versión |

- **Modificadores de la probabilidad:** moto ×1,5 sobre moderado y grave, con lluvia >10 mm ×1,2. Se renormaliza.
- **Origen:** D. **Rango:** grave entre 0,02 y 0,10.
- **Justificación:** la mayoría de las caídas en bicicleta son leves. Supuesto por contrastar con la Agencia Nacional de Seguridad Vial y Medicina Legal Forensis.
- Excluir la muerte evita introducir un desenlace demográfico sin fuente. Queda como decisión futura del modelador.

### 11.3 Quién puede auxiliar y cómo

| Edad | Puede hacer | Origen |
|---|---|---|
| 8–11 años | Gritar, avisar en persona, servir de mensajero, acompañar | M (mínimo unos 8 años para ayudas sencillas) |
| 12–17 años | Lo anterior y primeros auxilios en casos leves | D |
| 18 años o más | Primeros auxilios en leves; estabilizar moderados si `firstAid ≥ 0,3` | D |

`firstAid` inicial depende del entorno (M: puede tener conocimientos si su familia está relacionada):

| Situación | Valor inicial | Origen |
|---|---|---|
| Adulto sin relación con salud | 0,2 | D |
| Miembro de un hogar con personal médico (contratos Medicina, Enfermería, Auxiliar de cuidado) | 0,6 adulto; 0,3 de 8 a 17 años | D, siguiendo la indicación del modelador |
| Menor de 8 a 17 años sin relación | 0,05 | D |
| Personal médico | 1 | D |

La capacitación pública sube `firstAid` hasta +0,3 por curso, con tope 0,8 para no profesionales (D).

### 11.4 Gobierno: impuestos, período y elección

**Impuestos (M: cobrar a las entidades y una vez al año a los campesinos; no todos pueden pagar).**

| Impuesto | Sujeto | Periodicidad | Base y tarifa | Origen y justificación |
|---|---|---|---|---|
| Industria y comercio | Entidades: tiendas, empresas, cooperativas con ventas, operadores de transporte | Cada 28 días | 5 por mil de ingresos brutos del período | D. Referencia: impuesto de industria y comercio municipal, tarifas del orden de 2–10 por mil (por verificar, Ley 14 de 1983). Reemplaza el impuesto empresarial fijo actual |
| Predial | Hogares con títulos de tierra o vivienda | Una vez al año, día 1 del año del alcalde | 8 por mil del avalúo de sus títulos | D. Referencia: predial colombiano, 5–16 por mil del avalúo catastral (por verificar). Reemplaza el impuesto diario al patrimonio actual |

- Se retiran las fuentes actuales que no corresponden a la decisión: el impuesto diario al patrimonio de [oficios.py](../campo/oficios.py) y el 5 % sobre ventas de [society.py](../campo/society.py).
- Pasan a la nueva estructura previa revisión del modelador en la fase 4.

**B-PayTax.** Al vencer el predial, la jefatura del hogar decide en BESA entre pagar todo, pagar una parte o no pagar.

- Considera su saldo después de la reserva de comida, la confianza en el alcalde y en la institución, su civismo y si vio obras o ayudas del gobierno.
- Quien no puede pagar acumula deuda con un interés de mora del 1 % mensual (D, supuesto) y puede pagarla en años siguientes.
- La deuda es visible solo para la institución y para el propio hogar.
- Pueden emerger ciclos de mala recaudación, menos obras, menos confianza y menos pago. Es el fenómeno de la moral tributaria. Fuente conceptual por verificar.

**Período y elección.**

| Parámetro | Valor | Origen |
|---|---|---|
| `TERM_DAYS` | 365 días simulados | M (gobiernan un año) |
| Reelección inmediata | No permitida. Puede volver a presentarse después de un período | D, siguiendo la regla colombiana para alcaldes (por verificar) |
| Edad mínima de candidatura | 18 años | D, ciudadanía |
| Voto retrospectivo | Se aplica al exalcalde que vuelve a presentarse y, a la mitad del peso, a candidatos con vínculo fuerte (> 0,6) con el saliente | D |
| Pesos del voto | Agenda 0,4; vínculo 0,25; comunidad 0,15; retrospectivo 0,2 | D, rango ±50 % |
| Pesos de información del alcalde | `w_own` 0,4; `w_told` 0,3; `w_report` 0,3 | D |
| `w_archive` | 0,5 al asumir; decae al 0 en 6 ciclos a medida que acumula experiencia propia | D |
| `α` del aprendizaje | 0,2, igual que el aprendizaje de los hogares | D |
| `N_PETITION` | 5 hogares distintos | D, rango 3–10 |

### 11.5 Criterio de aceptación de O-AUX

**Origen:** D, fijado el 18 de diciembre de 2026, antes de cualquier resultado. No se ajusta a los resultados. Si se refina, se registra como cambio.

**Diseño:**

- Brazos A, B y C de la sección 10.
- 10 semillas por brazo.
- Al menos 3 mandatos simulados (1.095 días) por réplica.
- Intervalos de confianza del 95 % por remuestreo de réplicas.

| Id | Criterio | Tipo |
|---|---|---|
| AC1 | En B y C, el 100 % de las atenciones médicas está precedida por un aviso que viajó por un canal válido, y ninguna institución registra un suceso sin reporte | Conformidad (sin gran hermano) |
| AC2 | Con al menos un testigo y gravedad moderada o grave, la proporción de casos con al menos un auxiliador está entre 0,6 y 1. Además, la probabilidad individual de intervenir disminuye con el número de testigos (pendiente negativa con IC que excluye 0) | Patrón emergente: efecto espectador sin abandono. Philpot et al. 2020 y Fischer et al. 2011, por verificar |
| AC3 | Con vínculo identificado, la probabilidad de ayudar es mayor que sin vínculo (razón de odds > 1 con IC que excluye 1) | Patrón: parentesco y cercanía. Burnstein et al. 1994, por verificar |
| AC4 | La proporción de casos moderados o graves sin atención médica es mayor en rural disperso que en el casco urbano (diferencia > 0 con IC que excluye 0) | Patrón: comunicación y territorio |
| AC5 | Existe subregistro: en B y C, accidentes reportados < ocurridos, con mayor brecha en rural disperso | Patrón: información imperfecta |
| AC6 | En C, los tramos con más accidentes reportados en un mandato tienen mayor probabilidad de recibir reparación en el siguiente que los tramos sin reportes. En los tramos reparados, la tasa de accidentes del mandato siguiente es menor que en B | Patrón: ciclo colectivo y de gobierno |
| AC7 | El tiempo hasta la atención médica en B no es menor que en A. A es la cota omnisciente, y B lo superaría solo por un defecto | Plausibilidad |
| AC8 | AC2 a AC6 se mantienen en al menos el 80 % de 50 configuraciones con variación conjunta de los parámetros D dentro de sus rangos | Robustez |

Veredictos: met, partially met o not met, con evidencia y propuesto antes de confirmar.

## 12. Decisiones pendientes del modelador

1. ~~Escala física~~ **Decidido:** 111 m por unidad, fijada por la marcha. La figura 3D es solo visual.
2. ~~Quién gobierna~~ **Decidido:** un alcalde que es un habitante elegido y agente BESA (sección 8.6). El sucesor aprende del anterior solo por vías indirectas: archivo, conversación y experiencia (sección 8.5). Quedan por decidir el período (`TERM_DAYS`), si hay reelección, la edad mínima de candidatura, los pesos del voto y del reparto, y `w_archive`.
3. Valores de `R_NOTICE_M`, `R_IDENTIFY_M` y `LIGHT_FACTOR`: ¿los fijamos con las fuentes citadas o como supuestos explícitos para variar?
4. Distribución de gravedad `P_SEVERITY` y desenlace del caso grave sin atención.
5. Edad mínima para auxiliar y valor inicial de `firstAid`.
6. Fuentes de dinero del gobierno: ¿solo impuestos locales o también transferencias con destino sectorial (tipo SGP)?
7. Comunicación: tenencia de celular por edad y hogar, cobertura por zona, probabilidad de contestar, alcance de la voz (`R_SHOUT_M`) y si el puesto de salud tiene un número conocido por todos.
8. Probabilidad de quedar inconsciente en un caso grave (`P_UNCONSCIOUS`) y cuánto puede caminar una víctima moderada.
