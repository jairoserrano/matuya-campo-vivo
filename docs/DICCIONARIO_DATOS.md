# Diccionario de datos del historial de Matuya

Generado con `python -m campo.lector diccionario`. Las descripciones están en campo/lector.py.

Identificadores: C<n> es una persona con agente BESA/eBDI propio (columna `agente` = n);
R<n> es un familiar sin agente propio (niños, mayores, otros); H<n> es un hogar (`hogar` = n);
P<n> es una parcela (`parcela` = n; 0 = ninguna). UM es la unidad monetaria del modelo
(parámetro credito.COP la convierte a pesos, por delegación).

Columnas comunes: `sesion`: identificador de la ejecución del servidor que escribió la fila; `utc_s`: hora real de escritura (segundos Unix); no es tiempo simulado; `paso`: minuto simulado absoluto desde el inicio (tick); `dia`: día simulado (1 = 1 de enero de 2025 en el calendario del modelo); `minuto`: minuto del día simulado, 0 a 1439 (540 = 9:00)

## actas

Registro civil (opción registroCivil): un renglón por acta. `dia` es cuándo se registró.

Filas: se llena desde que se enciende la opción.

| Columna | Significado |
|---|---|
| `acta` | libro y número: N nacimiento, M matrimonio, S separación, D defunción |
| `tipo` | clase de acta |
| `personas` | identificadores separados por espacio |
| `hogar` | casa del hecho |
| `ocurrio` | día en que pasó |
| `tarde` | 1 si se registró después del plazo del Decreto 1260 de 1970 |
| `declara` | quien lo declaró |
| `firma` | quien ocupaba el cargo de Administración |
| `testigos` | si no hubo certificado |
| `soporte` | con qué se probó |
| `origen` | declarada, o reconstruida del historial al encender la opción |

## asientos

Lo que entró y salió de cada libro por concepto y día (opción libros).

Filas: se llena desde que se enciende la opción.

| Columna | Significado |
|---|---|
| `libro` | igual que en libros |
| `concepto` | nombre del movimiento (libros.CONCEPTOS) |
| `entra_um` | entradas |
| `sale_um` | salidas |

## bienestar

Bienestar ampliado por hogar y día (opción bienestarAmplio). No cambia la W de la tesis.

Filas: se llena desde que se enciende la opción.

| Columna | Significado |
|---|---|
| `hogar` | número del hogar |
| `educacion` | 0-1: asistencia a clase de los menores y destreza de los adultos |
| `soberania` | 0-1: parte de la comida que no vino de fuera ni faltó, promedio de unas cuatro semanas |
| `bienestar_amplio` | W4 = ¼[Norm(balance)+Norm(salud)+educacion+soberania] |

## caja

Caja diaria de la tienda.

Filas (aprox.): 978

| Columna | Significado |
|---|---|
| `apertura_um` | apertura (UM) |
| `compras_familias_um` | compras familias (UM) |
| `compras_veredas_um` | compras veredas (UM) |
| `importaciones_um` | importaciones (UM) |
| `ventas_um` | ventas (UM) |
| `exportaciones_um` | exportaciones (UM) |
| `cierre_um` | cierre (UM) |
| `reserva_dias` | días de reserva |
| `margen` | margen |
| `camion_kg` | carga del camión |

## canastas

Comida de cada hogar por día: de dónde salió y qué faltó.

Filas (aprox.): 150.360

| Columna | Significado |
|---|---|
| `hogar` | hogar |
| `necesidad_kg` | lo que necesitaba |
| `propio_kg` | de sus parcelas |
| `huerta_kg` | huerta (kg) |
| `comunidad_kg` | de la vereda o vecinos |
| `comprado_kg` | comprado (kg) |
| `vendido_kg` | vendido (kg) |
| `ingreso_um` | ingreso (UM) |
| `gasto_um` | gasto (UM) |
| `sin_stock_kg` | faltó porque no había en la tienda |
| `sin_dinero_kg` | faltó por falta de dinero |
| `despensa_kg` | en la despensa al cierre |
| `merma_kg` | merma (kg) |

## cortes

Índice de escenas archivadas en `frio`.

Filas (aprox.): 1.522.860

| Columna | Significado |
|---|---|
| `posicion` | posicion |

## cosechas

Cuentas de cada cosecha (opción cuentasFinca): qué se recogió y qué costó.

Filas: se llena desde que se enciende la opción.

| Columna | Significado |
|---|---|
| `parcela` | P<n> |
| `cultivo` | cultivo |
| `kg` | kg |
| `valor_um` | kg por el precio del día. Al encender escalaReal cambian los precios de la comida: no comparar con filas anteriores |
| `jornales` | trabajo puesto en la parcela, pagado o no, en jornales de 8 horas |
| `semilla_um` | valor de la semilla |
| `insumos_um` | abono, fitosanitarios y combustible |
| `dias` | días entre siembra y cosecha |
| `completa` | 0 si ya estaba sembrada al encender la opción: faltan costos por anotar |

## decisiones

Bitácora del laboratorio: cada evento o decisión que los módulos registran con evidence.event (tierra, crédito, selva, plagas, cuidado BESA, diálogos, contratos, votos, faltantes, avisos...). Es la tabla principal para saber QUÉ pasó.

Filas (aprox.): 4.969.095

| Columna | Significado |
|---|---|
| `tipo` | clase de evento (p. ej. 'decisión', 'tierra', 'crédito', 'selva', 'cuidado BESA') |
| `agente` | persona C<n> que actúa (0 = ninguna) |
| `hogar` | hogar H<n> (0 = ninguno) |
| `parcela` | parcela P<n> (0 = ninguna) |
| `detalle` | texto del evento |
| `cantidad` | monto asociado (UM, kg o minutos según el tipo) |

## dialogos

Conversaciones y negociaciones entre personas con resultado y motivo. Días viejos en `frio`.

Filas (aprox.): 496.095

| Columna | Significado |
|---|---|
| `clave` | identificador |
| `emisor` | C<n>/R<n> |
| `receptor` | C<n>/R<n> |
| `datos` | JSON: kind, status, reason, oferta, precio, rasgos |

## ejes

Ejes emocionales de la tesis de cada persona al cierre del día (felicidad, seguridad, esperanza en [−1,1]), su ϕ difuso y su factor de productividad.

Filas (aprox.): 898

| Columna | Significado |
|---|---|
| `agente` | C<n> (0 si es familiar sin agente de trabajo) |
| `uid` | identificador BESA |
| `felicidad` | felicidad |
| `seguridad` | seguridad |
| `esperanza` | esperanza |
| `phi` | salida del operador difuso de 13 reglas, 0-1 |
| `factor` | 1,12 / 1,06 / 1,00 / 0,90 |

## emociones

Emoción dominante diaria de cada persona y su motivo (eBDI).

Filas (aprox.): 296.651

| Columna | Significado |
|---|---|
| `agente` | agente |
| `emocion` | nombre |
| `motivo` | evento que la disparó |
| `alegria` | 0-100 |
| `estres` | 0-100 |
| `conexion` | 0-100 |
| `motivacion` | 0-100 |

## energia

Contadores de la zona no interconectada al cierre de cada día (opción energia): lo que generó la planta diésel, a dónde fue y la caja de la empresa.

Filas: se llena desde que se enciende la opción.

| Columna | Significado |
|---|---|
| `diesel_kwh` | generado por la planta |
| `solar_kwh` | lo que las casas usaron de sus paneles y baterías |
| `casas_kwh` | consumo de las casas, de la red y de sus paneles |
| `publico_kwh` | alumbrado, bombeo del acueducto, puesto de salud y tienda |
| `talleres_kwh` | fábricas y aserradero |
| `perdidas_kwh` | perdido en las líneas |
| `pico_kw` | mayor potencia pedida a la planta |
| `servicio_min` | minutos con la planta encendida |
| `falla_min` | minutos de servicio sin planta y con cupo: daño, falta de combustible o nadie la encendió |
| `casas_sin_luz` | casas que pasaron cuatro horas o más sin luz en horario de servicio |
| `acpm_gal` | combustible gastado |
| `tanque_gal` | combustible al cierre |
| `caja_um` | caja de la empresa |
| `facturado_um` | facturado ese día |
| `pagado_um` | pagado ese día |
| `agua_m3` | agua entregada por el acueducto |
| `paneles` | casas con panel |

## escenas

Fotos del mundo para la reproducción visual (gzip). No sirven para análisis.

Filas (aprox.): 1.566.660

| Columna | Significado |
|---|---|
| `estado` | estado |

## eventos

Eventos del pueblo clásico (pocos).

Filas (aprox.): 196

| Columna | Significado |
|---|---|
| `tipo` | tipo |
| `detalle` | JSON |

## frio

Archivo de días viejos de escenas, diálogos y trazas BESA: un bloque Parquet (zstd) por día y tipo.

Filas (aprox.): 2.388

| Columna | Significado |
|---|---|
| `tipo` | escenas | dialogos | traza_besa |
| `filas` | filas del bloque |
| `sha` | SHA-256 del bloque |
| `bloque` | Parquet |

## hitos

Biografía: cada evento relevante repetido por persona involucrada (C<n> o R<n>).

Filas (aprox.): 8.690.831

| Columna | Significado |
|---|---|
| `persona` | 'C<n>' o 'R<n>' |
| `tipo` | clase de hito |
| `detalle` | texto |
| `hogar` | hogar |

## hogares

Estado diario de cada hogar: cuidado, cocina, huerta, comida.

Filas (aprox.): 150.688

| Columna | Significado |
|---|---|
| `hogar` | hogar |
| `adultos_besa` | adultos con agente |
| `otros` | familiares sin agente |
| `titulos` | parcelas con título |
| `saldo_um` | saldo (UM) |
| `cuidado_min` | cuidado (minutos) |
| `meta_min` | minutos de cuidado que necesita |
| `cocina_min` | cocina (minutos) |
| `huerta_min` | huerta (minutos) |
| `huerta_kg` | huerta (kg) |
| `entregado_kg` | entregado (kg) |
| `faltante_kg` | faltante (kg) |

## horas

Indicadores del pueblo cada hora.

Filas (aprox.): 23.584

| Columna | Significado |
|---|---|
| `agentes` | personas con agente |
| `hogares` | hogares |
| `poblacion` | personas totales |
| `kg_cosechados` | kg cosechados |
| `kg_vendidos` | kg vendidos |
| `kg_faltantes` | kg faltantes |
| `presupuesto_um` | presupuesto (UM) |
| `jornales_um` | jornales (UM) |
| `cuidado_min` | cuidado (minutos) |
| `domestico_min` | domestico (minutos) |
| `riego_restante` | turnos de riego que quedan |
| `lluvia_mm` | lluvia (mm) |
| `et_mm` | et (mm) |
| `plagas` | parcelas con plaga |
| `tareas_familiares` | tareas de familiares pendientes |
| `huerta_kg` | huerta (kg) |
| `costos_um` | costos (UM) |
| `merma_kg` | merma (kg) |
| `sin_tierra` | hogares sin tierra |
| `cuidado_pendiente_min` | cuidado pendiente (minutos) |

## interlocutores

Índice de quién habló en cada paso (para diálogos archivados).

Filas (aprox.): 877.170

| Columna | Significado |
|---|---|
| `uid` | uid |
| `pos` | pos |

## jornadas

Resumen del día de cada persona: minutos por acción, con quién estuvo, efectos, dinero al cierre.

Filas (aprox.): 7.379.580

| Columna | Significado |
|---|---|
| `agente` | C<n> |
| `detalle` | JSON: actions (minutos por acción), peers (minutos con cada C<n>), effects, first/last minuto, home, cash |

## laboratorio

Indicadores diarios del hogar en el laboratorio: tiempo, deudas, servicio de agua.

Filas (aprox.): 159.457

| Columna | Significado |
|---|---|
| `hogar` | hogar |
| `rural` | rural |
| `titulos` | titulos |
| `personas` | personas |
| `viaje_min` | minutos caminando |
| `trabajo_no_pago_min` | trabajo doméstico y de cuidado |
| `participantes` | participantes |
| `relevo_min` | minutos cubiertos por relevos |
| `deuda_um` | deuda (UM) |
| `vencida_um` | vencida (UM) |
| `por_cobrar_um` | por cobrar (UM) |
| `servicio` | tiene agua |
| `saldo_um` | saldo (UM) |
| `emision_total_um` | dinero emitido acumulado (control de magia) |
| `tramo` | tramo de canal |
| `canal` | canal |
| `reserva_dias` | reserva (días) |

## libros

Libros de cuentas (opción libros): un renglón por libro y día. No se compara entre días antes y después de encender escalaReal.

Filas: se llena desde que se enciende la opción.

| Columna | Significado |
|---|---|
| `libro` | de quién es: tienda, alcaldia, vereda:<0|1>, energia, banco, comprador:<n>, garantia (ventas a plazo por cobrar), anticipos y carrotanque (pagado por adelantado), fondo, negocio:<n>, barrio:<hogar>, junta:<nombre>, obra:<n> o casa:<hogar> (la plata de todas las personas de la casa y su ahorro para construir) |
| `abre_um` | saldo al empezar el día |
| `entra_um` | entradas del día |
| `sale_um` | salidas del día |
| `cierra_um` | saldo al cierre |
| `sin_anotar_um` | cambio de la caja que ningún renglón explica; debe ser 0 |

## medidores

Contador de cada casa por día (opción energia).

Filas: se llena desde que se enciende la opción.

| Columna | Significado |
|---|---|
| `hogar` | número del hogar |
| `kwh` | consumo de la red |
| `solar_kwh_total` | usado de su panel desde que lo tiene |
| `sin_luz_min` | minutos sin luz en horas de servicio |
| `deuda_um` | facturas sin pagar |
| `suspendido` | 1 si le cortaron el servicio |

## mercado

Balance diario de cada producto en la tienda.

Filas (aprox.): 7.824

| Columna | Significado |
|---|---|
| `producto` | producto |
| `inicial_kg` | inicial (kg) |
| `merma_kg` | merma (kg) |
| `familias_kg` | familias (kg) |
| `veredas_kg` | veredas (kg) |
| `importado_kg` | importado (kg) |
| `ventas_kg` | ventas (kg) |
| `exportado_kg` | exportado (kg) |
| `final_kg` | final (kg) |
| `precio_um_kg` | precio um (kg) |

## movilidad

Movilidad social diaria de cada hogar.

Filas (aprox.): 150.688

| Columna | Significado |
|---|---|
| `hogar` | hogar |
| `saldo_neto_persona` | saldo por persona |
| `quintil` | quintil actual |
| `anterior` | quintil anterior |
| `dias_bajos` | días por debajo del umbral |
| `umbral` | umbral de pobreza usado |
| `deuda` | deuda |
| `por_cobrar` | por cobrar |
| `rural` | vive en zona rural |
| `titulos` | titulos |

## patrimonio

Riqueza diaria de cada hogar.

Filas (aprox.): 150.688

| Columna | Significado |
|---|---|
| `hogar` | hogar |
| `capital_um` | capital productivo |
| `patrimonio_um` | patrimonio total |
| `racha_dias` | días seguidos en la misma situación |
| `concentracion` | índice de concentración del pueblo |

## personas

Estado diario de cada persona con agente.

Filas (aprox.): 296.651

| Columna | Significado |
|---|---|
| `agente` | agente |
| `hogar` | hogar |
| `edad` | edad |
| `titulos` | titulos |
| `saldo_um` | saldo (UM) |
| `energia` | 0-100 |
| `hambre` | 0-100 |
| `visitas` | visitas a parcelas |
| `cuidado_min` | cuidado (minutos) |
| `domestico_min` | domestico (minutos) |
| `sueno_min` | sueno (minutos) |
| `consultas` | consultas médicas |
| `formacion_min` | formacion (minutos) |
| `cancha_min` | cancha (minutos) |
| `encuentros_min` | minutos con otras personas |
| `contactos` | contactos sociales |

## rep_dia

Ocupación de lugares por día.

Filas (aprox.): 3.321

| Columna | Significado |
|---|---|
| `lugar` | lugar |
| `pico` | máximo simultáneo |
| `personas_min` | minutos-persona |

## rep_mapa

Reproducción visual: no sirve para análisis.

Filas (aprox.): 26

| Columna | Significado |
|---|---|
| `id` | id |
| `datos` | datos |

## rep_minuto

Reproducción visual: no sirve para análisis.

Filas (aprox.): 1.566.788

| Columna | Significado |
|---|---|
| `mapa` | mapa |
| `marcas` | marcas |
| `datos` | datos |

## tesis

Índices de la tesis por hogar al cierre de cada día (opción indicesTesis): salud, productividad P y bienestar W, normalizados entre los hogares del mismo día.

Filas (aprox.): 328

| Columna | Significado |
|---|---|
| `hogar` | H<n> |
| `salud` | 0-100: baja 5 por día sin comida, sube U(0,20)×factor si la hubo |
| `dinero_um` | suma del dinero de los adultos |
| `cosecha_kg` | kg cosechados desde que se encendió la opción |
| `parcelas` | tituladas o arrendadas por el hogar |
| `productividad` | P = ½[Norm(dinero)+Norm(cosecha/parcela)] |
| `bienestar` | W = ½[Norm(eP−eN)+Norm(salud)] |
| `balance` | suma de los tres ejes, promedio del hogar |
| `factor` | factor de productividad medio del hogar (1,12 a 0,90) |
| `sin_minimo` | 1 si ese día faltó comida |

## transacciones

Cada compra y venta de la economía.

Filas (aprox.): 255.227

| Columna | Significado |
|---|---|
| `flujo` | dirección (compra, venta, importación...) |
| `parte` | quién |
| `producto` | producto |
| `kg` | kg |
| `precio_um_kg` | precio um (kg) |
| `importe_um` | importe (UM) |

## traza_besa

Por QUÉ: transiciones del agente BESA en un día. `datos` es JSON comprimido con zlib: lista de estados con acción, regla, motivo, emoción, alternativas y puntajes de la meta ganadora y la siguiente (winner/alternate). Usa la herramienta por_que. Los días viejos están en `frio`.

Filas (aprox.): 7.427.309

| Columna | Significado |
|---|---|
| `agente` | C<n> |
| `hogar` | hogar |
| `inicio` | minuto del primer estado del bloque |
| `datos` | JSON zlib |

## veredas

Balance diario de cada vereda.

Filas (aprox.): 1.960

| Columna | Significado |
|---|---|
| `vereda` | vereda |
| `canal` | canal de venta |
| `votos` | votos en la junta |
| `costos_um` | costos (UM) |
| `neto_um` | neto (UM) |
| `merma_kg` | merma (kg) |
| `consumo_kg` | consumo (kg) |

## vida

Vida comunitaria diaria del pueblo.

Filas (aprox.): 980

| Columna | Significado |
|---|---|
| `asistencias` | asistencias |
| `ausencias` | ausencias |
| `consultas` | consultas |
| `esperando` | personas esperando atención |
| `cancha_min` | cancha (minutos) |
| `formacion_min` | formacion (minutos) |
| `religion_min` | religion (minutos) |
| `vecinal_min` | vecinal (minutos) |
