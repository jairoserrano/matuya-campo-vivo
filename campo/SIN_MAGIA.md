# Sin magia: todo lo que se usa viene de alguien

**Estado:** abierto el 19 de diciembre de 2026. Las etapas 1 (comida, banco de alimentos y lista de faltantes), 2 (dinero con pagador y cuenta externa) 3 (semillas e insumos), 4 (ferretería, materiales, herramientas y abono) y 5 (circulación, granja y fábricas campesinas) están implementadas detrás de la bandera `sinMagia`, que viene apagada en un mundo nuevo. En producción está encendida desde el día simulado 809 (19 de diciembre de 2026); las series que cruzan ese día deben cortarse ahí.

**Regla del modelador:** nada aparece por magia en la mano de nadie. La comida, el dinero, las semillas, los materiales, las herramientas y la atención en salud tienen que salir de alguien o de algo que los tenga: una cosecha, una compra a quien tiene existencias, un sueldo que paga quien tiene la plata, una transferencia del presupuesto, un regalo de quien lo tenía o el agua de una fuente.

Cuando nadie lo tiene, la persona se queda sin él. El faltante no se tapa: queda como señal, igual que en [los déficits](../docs/04_realismo_pendiente.md).

## Etapa 1: comida y banco de alimentos

**Lo que cambia con `sinMagia`:**
1. **Los niños comen de lo que hay en casa.** Antes su hambre bajaba en cada comida sin importar la despensa. Ahora reciben la cobertura de comida del hogar, igual que los adultos (`humans.perceptions` → `Resident.meal` en `Live.java`).
2. **Banco de alimentos** (`campo/banco.py`). Es el último recurso, después de la huerta, la despensa, la vereda y la tienda.
   - Cada día, al cierre del mercado, un adulto de cada hogar con faltante va al banco y recoge lo que falta.
   - Solo va quien puede: alguien presente, no enfermo y con energía de 20 o más.
   - Si en el hogar nadie puede ir, el banco no se entera y el faltante se queda en el hogar.
   - Por ahora el banco cubre todo lo que le piden, por decisión del modelador. Lo que no tiene lo pide fuera del pueblo, y cada kilo externo queda anotado.
3. **Lista de faltantes del gobierno.**
   - El banco informa al gobierno cada 7 días: qué entregó, cuántos kilos, a cuántos hogares y desde qué día.
   - El gobierno solo conoce lo que el banco le cuenta (`gobierno.faltantes`). No sabe de los hogares que no fueron.
4. **Registro para el análisis.**
   - Cada entrega y cada hogar que no pudo ir quedan como eventos `faltante` en la tabla `decisiones`. Se pueden descargar como Parquet y consultar con DuckDB.
   - El informe semanal queda como evento `informe`.
   - La serie diaria está en `w["banco"]["days"]`.

**Indicador de autosuficiencia alimentaria:**

> autosuficiencia = 1 − (kg del banco + kg que nadie fue a buscar) / necesidad del pueblo

Vale 1 cuando el pueblo se alimenta con su propia producción y su comercio. La meta es analizar por qué baja y qué cambia (producción, precios, empleo, gobierno) para que suba sin que el banco tenga que traer comida de fuera.

**Valores propuestos (D, funcionales mientras el modelador no los revise):**
- informe semanal;
- energía mínima de 20 para ir al banco;
- el banco atiende una vez al día, al cierre del mercado.

**Limitación conocida.** La ida al banco todavía no se camina en el visor: se cuenta la recogida, pero la persona no hace el recorrido hasta la plaza. Queda para una etapa siguiente, como una tarea BESA de ir a recoger.

## Etapa 2: dinero con pagador y cuenta externa

`campo/externo.py`. Hay dos casos:

**El dinero viene de fuera del pueblo.** Es la frontera del modelo: alguien de fuera paga. Ahora queda anotado en la cuenta externa (`w["externo"]`), con su concepto y una serie diaria:

| Concepto | Dónde |
|---|---|
| venta de cosecha fuera | `society.close_market`: la cosecha sale del pueblo y entra su valor |
| reventa de compradores | `livelihoods`: el comprador revende la carga fuera |
| remesa | `households`: trabajo temporal fuera del pueblo |
| oficio de familiar fuera | `households`: el familiar adulto con oficio trabaja fuera (D) |
| hospedaje | `pueblo`: visitantes de fuera |
| comercialización (salida) | `rural.settle`: comisiones pagadas a intermediarios de fuera |

**El trabajo se hace dentro del pueblo.** Ahora lo paga alguien con caja. Los turnos de Comercio, Transporte y Taller los paga la tienda (D). Si la caja no alcanza, la persona cobra lo que haya y el resto queda como evento `faltante` con el texto "sueldo impago".

**Indicador:** el saldo de la cuenta externa (entradas − salidas) dice cuánto depende el pueblo del dinero de fuera, y de cuál.

## Etapa 3: semillas e insumos

`campo/semillas.py`.

**Semilla.**
- Al cosechar se aparta la semilla de la siguiente siembra. La cosecha registrada (`yieldKg`) sigue siendo la bruta; lo que va a la despensa y a la vereda ya no incluye la semilla.
- Si la cosecha no alcanza, la semilla se busca en la despensa del hogar del titular, luego en las existencias de la vereda y por último se compra en la tienda con la caja del titular.
- Si no hay en ninguna parte, la parcela queda sin sembrar (`waitingSeed`), se anota un `faltante` y cada mañana a las 06:00 se vuelve a buscar.
- Semilla por parcela (D, por verificar), como fracción del rendimiento de referencia de `crops.json`:

  | Cultivo | Semilla de referencia | Por parcela |
  |---|---|---|
  | maíz | 20 kg/ha sobre 4,5 t | 20 kg |
  | fríjol | 60 kg/ha sobre 1,5 t | 60 kg |
  | arroz | 100 kg/ha sobre 5 t | 100 kg |
  | ñame | 1,5 t de semilla-tubérculo sobre 12 t | 1.500 kg |
  | plátano | colinos de la misma mata | 0 |

**Insumo contra plagas.** Controlar una plaga cuesta 0,5 UM, que el titular le paga a la tienda. La tienda compra el insumo en 0,4 UM a un proveedor de fuera, y esa salida queda en la cuenta externa. Sin plata, la plaga sigue y se anota el faltante.

**Pendiente en esta etapa:**
- La huerta casera todavía produce sin semilla ni agua del reservorio.
- La fertilidad del suelo cae hasta un piso de 20. En producción, 213 de las 270 parcelas están en ese piso: es una señal de suelos agotados. La etapa 4 agrega el abono.

## Etapa 4: ferretería, materiales, herramientas y abono

`campo/ferreteria.py`. La tienda tiene una sección de ferretería y agroinsumos con existencias propias (`w["shop"]["hardware"]`).

**Cómo se abastece.**
- Cada mañana a las 06:00 repone según lo que le pidieron en los últimos 7 días, vendido o no: guarda una vez y media lo pedido, con una existencia mínima por artículo (D). Lo compra a un proveedor de fuera con su propia caja, y esa compra queda en la cuenta externa.
- No gasta más del 15 % de su caja por día, para no dejar de comprar comida (D).
- Una primera versión llenaba metas fijas (300 unidades, 30 bultos) y dejó a la tienda con 512 UM inmovilizadas en 8 días, incluidos 30 bultos de abono que nadie compró. Con reposición según lo pedido gastó 146 UM.

| Artículo | Precio de venta | Costo de fuera | Existencia mínima | Uso |
|---|---|---|---|---|
| materiales | 0,40 UM la unidad | 0,32 | 30 unidades | Cada unidad repara 0,15 puntos de vivienda: la escala del kit de `obras.py` (3 unidades por 1,20 UM). |
| herramientas | 4 UM | 3,2 | 1 | Reposición de la herramienta de los talleres (`circuito.py`). |
| abono | 8 UM el bulto de 50 kg | 6,4 | 2 bultos | Cada bulto sube 10 puntos la fertilidad de una parcela (D, por verificar). |

**Quién compra.**
- **Mantenimiento y reparación de la vivienda**, de las metas BESA en `ebdi.py`: paga el hogar. Sin materiales o sin plata, la casa no mejora; el faltante se anota una vez por día y hogar.
- **Obras familiares** (`obras.py`): el kit sale de las existencias de la ferretería y lo cobra la tienda. Antes lo cobraba la vereda sin entregar nada.
- **Talleres de reparación** (`circuito.py`): el dueño del taller compra los materiales de cada reparación y la herramienta nueva.

**Abono y compost.**
- Al sembrar, si la parcela está por debajo de 60 de fertilidad (D), el titular abona.
- Primero usa compost propio: 100 kg suben 5 puntos (D). El compost se hace en casa con la comida que se daña en la despensa, a 0,5 kg de compost por kg dañado (D). Es el camino propio del pueblo para no depender del abono de fuera.
- Si no alcanza, compra bultos de abono con hasta el 30 % de su plata (D).

**Pendiente en esta etapa:**
- La construcción pública de viviendas (`inmuebles.deliver`), la ampliación por comando, el plan privado de construcción (`vivienda.py`), las mingas (`emergencia.py`) y la reparación del acueducto (`commons.py`) todavía no gastan materiales.
- La decisión de abonar es una regla en Python. Debería pasar a una decisión BESA del titular.
- El compost también podría salir de los residuos de cosecha.

## Etapa 5: circulación, granja y fábricas campesinas

Decisiones del modelador del 19 de diciembre de 2026, tomadas a partir de lo que mostró la copia de prueba:
- la tienda estaba quebrada, con caja cero;
- el presupuesto público estaba en cero;
- las dos veredas acumulaban 14.700 UM y 318 t de comida que no volvían a circular.

**Circulación** (`campo/circulacion.py`).
- **La cosecha es 100 % del productor (M).** Va a la despensa del hogar del titular o del arrendatario. Solo la cosecha de parcelas sin titular va a la vereda. El productor vende su excedente directamente a la tienda, a los compradores y al molino.
- **La vereda no se queda con todo.** Cada tarde reparte el 5 % de lo que tenga por encima de una reserva de trabajo de 150 UM, según el trabajo de cada persona en esa vereda (D). Así, lo acumulado vuelve poco a poco a las familias: en producción las veredas tenían 160.000 UM, y la mitad vuelve en unas dos semanas simuladas.
- **Capital inicial de la tienda (M).** Una sola vez, si su caja está por debajo de 1.200 UM (su capital de origen), recibe la diferencia, anotada en la cuenta externa como "capital inicial de tienda".
- **Reserva de la tienda.** Nunca compra mercancía con la caja por debajo de 300 UM, para poder seguir vendiendo (D).

**Granja** (`campo/granja.py`).

| Animal | Come de la despensa | Produce | Estiércol | Precio en feria |
|---|---|---|---|---|
| gallina | 0,1 kg/día | 0,7 huevos/día (≈ 0,04 kg) | 0,1 kg/día | 3 UM |
| vaca | 2 kg/día, además del potrero | 4 kg de leche/día | 10 kg/día | 80 UM |

Valores D, por verificar.
- Los animales comen maíz primero, luego ñame, plátano, arroz y fríjol. Si no hay comida, producen en proporción a lo que comieron.
- Los huevos y la leche van a la despensa. El hogar los consume antes de comprarlos en la tienda, y el excedente lo vende a la tienda o a la quesera.
- El estiércol se vuelve compost del hogar, a 0,5 kg de compost por kg de estiércol.
- **Dotación inicial declarada (M):** al encender la opción, cerca del 60 % de los hogares recibe 6 gallinas y el 20 % una vaca.
- **Feria ganadera semanal:**
  - Un hogar con 30 UM o más compra 4 gallinas, hasta tener 12.
  - Un hogar con 200 UM o más compra una vaca, hasta tener 2.
  - Los animales vienen de fuera, y la compra queda en la cuenta externa.

**Fábricas rudimentarias** (`campo/fabricas.py`).
- Hay una de cada tipo por vereda, y cada una tiene un dueño distinto: el campesino con más plata de esa vereda que aún no tenga fábrica.
- La maquinaria rudimentaria y el palmar son una dotación inicial declarada (M).
- Solo producen los días en que el dueño está presente, sano y con energía.

| Fábrica | Insumo y de quién | Producto y a quién |
|---|---|---|
| bloquera | tierra del lote y trabajo | 40 unidades de material por día. La ferretería le compra a 0,28 UM antes de importar a 0,32. |
| compostera | residuos de cosecha de su vereda (10 % de lo cosechado) | Compost, a 0,4 kg por kg de residuo, en bultos de 50 kg. La ferretería los vende a 2 UM, y cada bulto sube 2,5 puntos la fertilidad. |
| quesera | la leche que les sobra a los hogares, comprada a 1 UM/kg | Queso, 1 kg por cada 10 kg de leche, vendido fuera a 9 UM/kg. |
| molino | el maíz que les sobra a los hogares, comprado al precio del productor | Harina para la tienda, que paga el precio más un 8 % de molienda. |
| trapiche | fruto de 1 ha de palma propia (18 t/año) | Aceite con una extracción del 15 %. La tienda guarda hasta una semana de aceite del pueblo a 2,9 UM/kg, y lo demás se vende fuera. |

Al abonar, el orden es: compost propio, luego bultos de compost de la compostera, luego abono de fuera.

**Limitaciones conocidas:**
- El trabajo en las fábricas y en la granja todavía no se descuenta de la agenda BESA de cada persona.
- Las compras en la feria y el abono son reglas en Python. Deberían ser decisiones BESA.

## Etapa 5b: el trabajo y el transporte también los hace alguien

Antes, la granja y las fábricas producían solas y lo vendido aparecía en la tienda. Ahora cada
tarea es un **compromiso programado**, ofrecido desde el inicio de su ventana hasta que alguien
llega y la hace (caminar cuenta), que se ofrece al agente BESA (`assignment` con destino); el
agente decide en `Live.java` si va (una emergencia, el cansancio o una enfermedad mandan), camina
hasta el lugar, y `campo/faenas.py` solo anota lo que hizo. Nadie sabe lo que no percibió.

| Faena | Horario | Lugar | Si se hizo | Si no se hizo |
|---|---|---|---|---|
| Ordeño | 05:30–08:00 | potrero del hogar | hay leche ese día | sin leche; el estiércol queda |
| Gallinas | 15:00–18:00 | patio de la casa | comen de la despensa | buscan solas: 30 % de los huevos (D) |
| Fábrica | 14:00–16:00 | la fábrica | produce según minutos trabajados (90 en la fábrica = jornada; la ventana incluye el camino, D) | no produce |
| Entrega | 16:00–18:00 | la tienda | la tienda compra lo que puede recibir | el producto espera en la fábrica |
| Abono | 07:00–10:00 | la parcela | sube la fertilidad | el abono o compost espera en casa |

**Potreros (decisión del modelador: «solo parcelas convertidas»).** Una vaca necesita potrero:
2 vacas por parcela (cerca de 1 ha; M: entre 1 y 2 por ha en la costa). Si el hogar tiene más
vacas que cupo, convierte una parcela suya (primero las vacías o recién sembradas; el cultivo en pie
se pierde y queda anotado). Sin parcela que convertir, vende las vacas que sobran fuera
(60 UM, D) y queda anotado. La feria no compra vacas sin cupo. Un potrero no se siembra y recupera
fertilidad como el barbecho. Si el usuario siembra a mano una parcela de potrero, deja de serlo.

**Fábricas.** Cada una está en una esquina de una parcela de su dueño (o detrás de su casa si no
tiene). La ferretería ya no compra de la fábrica a distancia: descuenta lo que las fábricas tienen
hecho, porque llegará con la entrega de la tarde, y solo importa lo que falte además de eso. El
queso y el aceite que no caben en la tienda los recoge el camión de fuera (frontera del modelo).

**Visor.** Con la bandera encendida, el campo 3D muestra los potreros (pasto y cerca) con sus vacas,
las gallinas en el patio, las fábricas con su rótulo y una carretilla con la carga delante de quien
lleva algo («Llevando harina a la tienda», «Llevando abono a P12»). Además, el visor avisa cuando
el servidor publica una versión nueva y recarga tras una cuenta atrás, y avisa cuando cambia una
bandera del escenario en vivo.

## Selva cerrada: una sola salida (opción `selva`)

Alrededor del pueblo hay selva tropical densa que por ahora nadie cruza. La única
comunicación con el mundo exterior es la carretera del oeste (y = 0), la misma por
la que llegan los camiones.

- La rejilla de caminos de BESA ya no deja pasar más allá del anillo exterior; el
  visor dibuja la selva cerrada alrededor y el corte llano de la carretera.
- Con la opción encendida, quien sale a trabajar fuera o al aprendizaje regional
  camina hasta la boca de la carretera (`campo/selva.py`, compromiso
  «Saliendo por la carretera»). Los días fuera cuentan desde que llega. Al volver
  aparece en la carretera y camina a su casa. Nadie emprende el camino después de
  las 20:00; sigue al día siguiente.
- Apagada, los viajes se comportan como antes, y un viaje pendiente sale de inmediato.

### Tala de monte (misma opción) y peligros (opción `peligros`)

- La frontera son los 84 lotes del anillo justo afuera del último camino de fincas.
- Una vez por semana, cada hogar con falta de tierra lo piensa. Decide la familia con
  el temperamento promedio de sus adultos (primer sorteo de la personalidad, que no
  cambia), contra un respeto base a la selva y el miedo aprendido de quien iría.
- Cada lote sortea su trabajo: 20 jornales como mínimo (M) más un extra exponencial,
  media 30 y tope 60 jornales (D). Luego 15 días de secado.
- Cada lote sortea su textura de suelo entre las nueve de WellProdSim
  (`AgroEcosystem/Helper/Soil.java`). Nadie la conoce hasta abrir la tierra; la
  saben quien tumbó, su hogar y quien pasa cerca. Arena, arena franca, arcilla y
  arcillo-limoso no sirven para cultivo (rendimiento al 25 %); si el hogar tiene vacas,
  la vuelve potrero. La textura cambia cuánto de la lluvia retiene la parcela.
- Peligros por hora de exposición según la acción (tala, cosecha, riego, ordeño,
  fábricas); serpientes más frecuentes cerca del monte. El accidente entra a la cadena
  de auxilio y deja memoria y miedo en quien lo vivió, lo vio o se lo contaron.

### Si la tienda no tiene: buscar cómo conseguirlo (opción `abasto`)

Señal que la motivó (producción, día 1091): la caja de la tienda bajó de 9.000 UM (día 300) a
1.700 (día 700) y quedó en 0 desde el día 800. Por debajo de su reserva de 300 UM la tienda no
repone ni le recibe a las fábricas. Los hogares tenían 696.000 UM, la compostera 250 bultos
quietos y las bloqueras unos 420 bloques, y los hogares reportaban unos 19 faltantes de abono por
día. La caída de la caja queda como señal: no se ajustó ningún valor.

Con la opción, cuando la ferretería no tiene lo pedido:

1. Se usa lo que el hogar ya tiene en su bodega (`h["bodega"]`).
2. El hogar le compra directo a la fábrica del pueblo (bloques en la bloquera, compost en la
   compostera) y le paga al dueño el precio de fábrica.
3. El abono químico se sustituye por compost con la misma fertilidad (4 bultos por bulto de abono).
4. Lo que no se produce en el pueblo se encarga en la tienda con anticipo. El anticipo queda
   apartado, el camión lo trae al día siguiente y la tienda se queda con su margen.
5. Alguien del hogar camina a recogerlo («Recogiendo … en la compostera/bloquera/tienda», de 10:00
   a 15:00) y lo lleva a la casa. El abono o compost que llega se lleva a las parcelas del hogar que
   están bajo la meta de fertilidad.

Las fábricas dejan bloques y compost en consignación: la tienda los recibe aunque no tenga caja y
le paga al productor cuando los vende, también si los compra una obra familiar. Hasta el día 1242 de
producción esas obras no le pagaban a la bloquera (1.407 bloques, unas 394 UM): cada mañana lo vendido
sin pagar pasa a `shop["porPagar"]` y la tienda lo abona con la caja que tenga. Todo valor nuevo es (D).

## Lo que sigue: otras cosas que hoy aparecen sin que nadie las provea

Auditoría del 19 de diciembre de 2026, ordenada por impacto. Cada etapa entra detrás de la misma bandera.

| Etapa | Recurso | Hoy | Quién debería proveerlo |
|---|---|---|---|
| 2 ✔ | Dinero | El mercado privado diario no le descuenta a ningún comprador (`society.py`). Turnos de comercio, transporte y taller, remesas, ingresos de oficio y hospedaje se pagan sin pagador (`households.py`, `pueblo.py`). | Compradores con caja (`livelihoods`), empresas, la tienda, una cuenta externa registrada. |
| 3 ✔ | Semillas e insumos | Se siembra y resiembra sin semilla (`agro.py`). La revisión de plagas protege sin gastar insumos. La huerta produce sin semilla ni agua. | Semilla guardada de la cosecha o comprada en la tienda; insumos de empresas. |
| 4 ✔ | Materiales y herramientas | Casas, reparaciones, mingas y obras públicas se hacen sin materiales. Las herramientas se reponen sin existencias. | Un depósito de materiales con existencias, abastecido por compras. |
| 6 | Salud | La consulta en el puesto no necesita personal ni insumos. | Personal médico contratado (`oficios`) y la partida de salud. |
| 7 | Cuentas negativas | La empresa paga sueldos sin revisar su caja. Las citas pagadas con el presupuesto pueden dejarlo en negativo. | Revisar el saldo antes de pagar. |

Fronteras aceptadas por ahora: el camión mayorista, la venta de combustible y de vehículos vienen de fuera con existencias ilimitadas, y su dinero queda registrado como externo.

## Energía, madera y animales

Tres cosas que aparecían sin que nadie las proveyera. Cada una tiene su opción:

| Recurso | Antes | Ahora |
|---|---|---|
| Energía (`energia`) | Las casas tenían luz sin que nadie la generara | Una planta diésel con cupo fijo. El ACPM llega en camión y lo paga la empresa del pueblo con las facturas y el subsidio de la Nación |
| Madera (`madera`) | Los árboles tumbados se quedaban en el suelo; el fogón no gastaba leña | Los troncos y las ramas tienen existencias. Las tablas salen de un aserradero con dueño; la leña se recoge o se compra, y el gas se paga |
| Leche y huevos (`hato`) | Una vaca comprada daba leche para siempre y no moría | La leche necesita una cría reciente. Las gallinas envejecen y se reponen con pollos |

El ACPM, el gas, los paneles, la droga veterinaria y el pago de las fincas vecinas vienen de fuera del pueblo. Su
dinero queda en la cuenta externa.
