# La tesis dentro de Matuya

Matuya desciende de WellProdSim (WPS), el simulador de la tesis doctoral de Jairo Serrano. Este documento
reúne lo que se trajo de la tesis y de sus artículos en diciembre de 2026: qué hace cada pieza, de dónde
sale cada valor y qué señales dejó en la simulación. Las fuentes cotejadas son el texto de la tesis, el
artículo de IEEE SMCS 2026 (la especificación más reciente: donde difiere del código, manda el artículo),
los artículos de PAAMS, CCC y Hapres, el código de wpsSimulator (rama main, junio de 2025) y eBDIBESA.

Cada valor lleva su origen: **tesis** (fuente citada), **D** (propuesta delegada, funcional mientras el
modelador no la revise) o **M** (decisión del modelador). Todo está detrás de opciones del laboratorio
que vienen apagadas en el código. En el servidor de producción están encendidas, salvo `biomasaTesis`.

## Qué se agregó

| # | Pieza | Opción | Módulo | En producción |
|---|---|---|---|---|
| 1 | Salud 0–100, productividad P y bienestar W por hogar | `indicesTesis` | [indices.py](indices.py) | encendida |
| 2 | Factor de productividad 1,12 / 1,06 / 1,00 / 0,90 | `productividad` | [emociones.py](emociones.py), [Live.java](Live.java), [preparacion.py](preparacion.py) | encendida |
| 3 | Emociones por eventos (OCC) con olvido lineal | `apreciacion` | [emociones.py](emociones.py) | encendida |
| 4 | Operador difuso ϕ de 13 reglas y mezcla λ en la elección | `difuso` | [emociones.py](emociones.py), [Ebdi.java](Ebdi.java) | encendida |
| 5 | Herramientas y agua de riego comprada | `recursos` | [recursos.py](recursos.py) | encendida |
| 6 | Las 16 metas que faltaban pasan por la deliberación BESA | `metasTesis` | [metasbdi.py](metasbdi.py) | encendida |
| 7 | Criminalidad del 3 %, orden público y noticias | `perturbaciones` | [perturbaciones.py](perturbaciones.py) | encendida |
| 8 | La capacitación cambia la cosecha, el riego y el control de plagas | `capacitacion` | [capacitacion.py](capacitacion.py) | encendida |
| 9 | Hogares heterogéneos (±40 %), afinidades, mínimo vital y gasto en ocio | `poblacionTesis` | [poblacion.py](poblacion.py) | encendida |
| 10 | Lluvia generada, Ångström a 10° N, p ajustada, biomasa absoluta, yuca | `lluviaTesis`, `angstrom`, `pAjustada`, `biomasaTesis`, `yuca` | [clima.py](clima.py), [agro.py](agro.py), [yuca.py](yuca.py) | encendidas, menos `biomasaTesis` |

Las tablas nuevas del historial son `tesis` (un renglón por hogar y día) y `ejes` (uno por persona y
día); ver [DICCIONARIO_DATOS.md](../docs/DICCIONARIO_DATOS.md).

## 1–4. Afecto, deliberación y productividad

- **Ejes** felicidad–tristeza, seguridad–inseguridad y esperanza–incertidumbre en [−1, 1], base 0 (tesis).
- **Apreciación**: δ = w·s(ε), con s = 0,3|persona| + 0,4|evento| + 0,3|objeto| y el signo de la regla
  de valencia de eBDIBESA. Influencias por evento de EmotionalComponent (tesis). Cada persona aprecia un
  tipo de evento una vez al día (D). Lo que vive el hogar (cosecha, hambre, robo) llega a todos sus
  integrantes; lo que vive una persona (jornal, siembra, venta) solo a ella. Nadie aprecia lo que no vivió
  ni le contaron.
- **Olvido** lineal hacia la base: γ = 0,24 por día en felicidad y 0,06 en seguridad y esperanza, en días
  simulados (tesis, SMCS corregido).
- **ϕ**: 13 reglas mín–máx con centroide sobre los tres ejes; ϕ(0,5; 0,1; 0,3) = 0,84 como el ejemplo del
  artículo. **Mezcla**: c̃ = (1 − λ)·c + λ·ϕ, con λ = 0,5 y λ = 0 para nueve metas (tesis). Convocar
  minga usa la segunda base de reglas con la afinidad social. Con peso emocional 0, λ = 0 y la temperatura
  no depende de la emoción: la ablación es limpia (D).
- **Factor de productividad** según ϕ: acorta o alarga cada tarea en Java, el avance de la preparación del
  terreno y la recuperación de salud (tesis).
- **Salud**: −5 el día en que al hogar le faltó comida y, si no, + U(0, 20) × factor (tesis). El mínimo
  vital se cuenta como la comida que faltó, para no cobrarlo dos veces (D).
- **P y W**: P = ½[Norm(dinero) + Norm(cosecha por parcela)], W = ½[Norm(balance emocional) + Norm(salud)],
  normalizados entre los hogares del mismo día (D: la tesis normaliza entre corridas).

## 5–6. Recursos y metas

- **Herramientas**: 10 por familia al empezar, con la variación de ±40 % (tesis). Cada persona que prepara
  terreno usa una; con menos herramientas que personas, las que sobran no avanzan. Una herramienta dura
  120 jornadas de trabajo (D). Se compran en la ferretería a 4 UM (= 50.000 COP, tesis).
- **Agua**: 30 unidades por hectárea en cada riego a 3 COP la unidad (tesis). El turno del reservorio de la
  vereda solo se usa si el hogar compró el agua. Se empieza sin agua comprada: el nivel «comprada» del
  experimento 5 (D). El pago va a la partida de obras del gobierno local, o al fondo de la vereda.
- **Metas**: detección y contribución de base de cada una según el código de la tesis (conseguir
  herramientas, agua, semilla, insumos, abono o animales 1,0; sembrar 0,98; preparar 0,95; pedir auxilio
  0,9; derroche 0,1). Con `metasTesis`, comprar semilla, insumo, abono y animales deja de ser una regla del
  mundo y pasa a ser una decisión de la tarde. Quien pidió ayuda se atiende primero al compartir comida.
  Ordeño, tala, fábricas y planes de vida cuentan como evidencia de sus metas. El catálogo queda con 20
  elecciones, 11 actividades, 10 eventos y ninguna pendiente.

## 7–8. Perturbaciones y capacitación

- **Criminalidad**: 3 % de las familias (tesis). Cuando una de ellas está en necesidad roba en vez de pedir
  ayuda: 65.000 COP con probabilidad 0,4 o 130.000 COP, y con probabilidad 0,6 sale herida (tesis). En
  Matuya lo robado sale del dinero de un hogar real que el ladrón conoce; en la tesis aparecía de la nada.
  La víctima sabe que la robaron, no quién.
- **Orden público y noticias**: una perturbación al día con probabilidad 0,01 (tesis). La conocen quienes
  oyeron noticias ese día y, al día siguiente, sus contactos (D). Su efecto emocional lo propone Matuya (D):
  la tesis no lo fija.
- **Las fuentes no traen** perturbaciones de robo de tierras ni del banco: no se inventaron.
- **Capacitación**: nivel = 0,1 + 0,3 × destreza del titular (D, sobre los niveles 0,1–0,4 de la tesis).
  La cosecha se escala por el nivel relativo al de un campesino promedio, así que la cosecha de referencia
  de Matuya no cambia para quien tiene destreza 0,5. Quien está capacitado riega cuando el estrés empieza
  un 15 % antes y su control de plagas dura un 10 % más (tesis).

## 9–10. Población y cultivo

- **Población**: variación 1 + U(−0,4; 0,4) por hogar en dinero, herramientas, salud, afinidades y mínimo
  vital; afinidades 0,6 / 0,7 / 0,4 / 0,6; mínimo vital 12.000 COP; ocio que cuesta con probabilidad 0,5,
  hasta min(30.000 COP, 5 % del dinero), con tope de 60.000 COP al mes, pagado a la tienda (tesis).
- **No se trajo** un puntaje de solvencia: la especificación revisada (SMCS) no lo tiene en la línea base.
- **Lluvia**: generador de dos partes; probabilidad de día húmedo proporcional al total del mes entre 0,07 y
  0,55, y montos exponenciales que conservan la media mensual de la tesis.
- **Radiación**: Rs = (0,25 + 0,5·n/N)·Ra con Ra y N astronómicos a 10° N (FAO-56). Se usa Rs, no la
  radiación neta, como corrige el artículo.
- **p ajustada**: p = p_tabla + 0,04 (5 − ETc), entre 0,1 y 0,8.
- **Biomasa absoluta**: ε·c·Kc·Ks·Rs con ε = 3,5 y c = 0,864, y cosecha = biomasa × nivel de capacitación.
  Implementada y **apagada en producción** (ver señales).
- **Yuca**: Kc 0,30/0,80/0,30 y p 0,35 (FAO-56); 210 días; precio en la razón yuca/arroz de la tesis
  (1.000 / 1.100 COP). Rendimiento de 10.000 kg/ha: D, por verificar. Solo existe con la opción encendida;
  un mundo que ya la tuvo la conserva.

## El trabajo futuro de la tesis

La sección 8.2 de la tesis deja una lista de mejoras. Estas opciones la desarrollan. Vienen apagadas en el código y
casi todos sus valores son D.

| Lo que pide la tesis | Opción | Módulo | Qué hace |
|---|---|---|---|
| Pirámide de prioridades dinámica | `piramide` | [piramide.py](piramide.py) | El nivel de una meta cambia con la escasez, el cansancio, la holgura y el duelo |
| BDI sin niveles excluyentes | `bdiIntegral` | [Ebdi.java](Ebdi.java) | Todas las metas compiten a la vez; el nivel pasa a ser un peso |
| Crecimiento vegetal parametrizado y calibrado | `cultivosBolivar` | [cultivos.py](cultivos.py), [cultivos.json](cultivos.json) | Rendimiento de Bolívar (EVA 2022), curva en S y cultivos nuevos como un renglón de datos. El primero es la ahuyama |
| Crecimiento animal | `hato` | [hato.py](hato.py) | Cada res tiene edad, preñez, leche y enfermedad; las gallinas van por camadas |
| Monocultivos y otros vecinos invasores | `linderos` | [linderos.py](linderos.py) | Ganado y búfalos entran por donde se tumbó el monte; reclamos, cercas y arriendo para palma |
| Más herramientas agrícolas | `aperos` | [aperos.py](aperos.py) | Fumigadora y guadaña: se compran, se prestan y se gastan |
| Bienestar con más dimensiones | `bienestarAmplio` | [amplio.py](amplio.py) | Educación y soberanía alimentaria junto a la W de la tesis, que no cambia |
| Análisis tecnoeconómico | `cuentasFinca` | [finca.py](finca.py) | Costo, margen y precio de equilibrio por cosecha |
| Análisis dentro de la interfaz | — | [finca.js](../web/finca.js) | Pestaña **Vida**: cuentas por cultivo y prueba de una inversión (valor presente y años para recuperarla) |

**Falta una pieza: más comunidades parametrizadas.** Matuya solo tiene el perfil de la tesis. Para otra comunidad
hacen falta datos de campo que aquí no existen: afinidades, cultivos, herramientas, salud y dinero inicial de sus
hogares. Inventarlos daría una comunidad falsa.

Tres advertencias al leer resultados:

- Lo que ya estaba sembrado al encender `cuentasFinca` se guarda con `completa = 0`: su costo no se conoce y no entra
  en los promedios.
- `cultivosBolivar` cambia el rendimiento de referencia. Las cosechas de antes y de después no se comparan.
- La edad y el estado de los animales que ya había se reparten una sola vez al encender `hato` (condición inicial).

## Señales para el modelador

Se reportan como salieron. No se ajustó ningún valor para que desaparezcan.

1. **Afecto saturado**: en tres días los tres ejes llegaron a cerca de +0,9 y casi todos tienen factor
   1,12. Los eventos positivos diarios (comer, trabajar, cosechar) suman más de lo que el olvido de la tesis
   (0,06 por día en seguridad y esperanza) quita. Es el mecanismo de la tesis, no un defecto.
2. **Desirable = 0,1 en eBDIBESA**, menor que SomewhatDesirable = 0,4. Se conservó tal cual.
3. **Biomasa absoluta**: con agua ideal da unos 3.200 kg de arroz por parcela con el nivel 0,4, frente a
   los 5.000 de Matuya, y unos 800 con el nivel 0,1 de la configuración de la tesis. Encenderla bajaría las
   cosechas de golpe en un mundo que lleva tres años: queda para decisión del modelador.
4. **Capacitación**: tras tres años la destreza media de los titulares es 0,77 (mediana 1,0), así que la
   cosecha media sube cerca de 33 %. Es la mejora que viene de la conducta (se capacitaron); la referencia
   `capacitacion.REFERENCE` se puede mover desde el panel de parámetros.
5. **Ferretería sin abono**: en los tres primeros días, 57 decisiones de comprar abono no encontraron
   existencias. La ferretería repone según lo pedido la semana anterior.
6. **Banco de alimentos**: las recogidas pasaron de 323 a 481 en cuatro días al encender las metas y los
   recursos. Hay que seguirlo: puede venir de la semilla que ahora se compra por decisión, del gasto en ocio
   o del agua que ya no es gratis.
7. **El estado «healthy» del contenedor no detecta que el hilo de la simulación murió** (pasó el 21 de
   diciembre con una despensa sin la clave `milk`; ya corregido). El chequeo mira la web, no el reloj.

## Cuánto más que la tesis

**Cobertura de la tesis.** Las fuentes especifican 42 mecanismos (agentes, metas, afecto, agroecosistema,
mercado, banco, autoridad civil, perturbaciones e indicadores). Antes de este trabajo Matuya tenía 16
completos, 5 parciales y 21 ausentes: un 44 % contando los parciales como medio. Ahora tiene los 42
(100 %); uno, la biomasa absoluta, está apagado en producción. El trabajo futuro (sección 8.2) se cuenta aparte.

**Lo que Matuya tiene y la tesis no.** El laboratorio tiene 86 opciones; 24 vienen de la tesis y 62 son
propias de Matuya (tres de ellas son escenarios: sequía, vía cerrada y crisis de precios). Contando
solo los 59 mecanismos propios frente a los 42 de la tesis, Matuya tiene **un 140 % más**: 2,4 veces lo
especificado. Además hay piezas que no son opciones: un agente BESA por persona (la tesis tiene uno por
familia), el mundo 3D, la vida diaria por horas, el historial completo y su lector para modelos de
lenguaje.

*Cuenta al 23 de diciembre de 2026, con el trabajo futuro incluido:* el laboratorio tiene 106 opciones. De ellas 32
vienen de la tesis (24 de lo que especifica y 8 de su sección 8.2) y 74 son propias, tres de ellas escenarios. Son 71
mecanismos propios frente a 50 de la tesis: un 142 % más.

**Tamaño del código** (líneas sin blancos ni comentarios): WPS tiene unas 13.000 (11.800 de Java, 700 de
eBDIBESA y 500 del visor web). Matuya tiene unas 34.000 (20.500 de Python, 1.900 de Java, 10.400 de
JavaScript y 1.200 de HTML), más 7.800 de pruebas: un **160 % más**, 2,6 veces. Python escribe en menos
líneas lo que Java escribe en más, así que esta cifra se queda corta.

Las dos medidas tienen límites: una opción puede ser pequeña o grande y las líneas dependen del lenguaje.
Las dos coinciden en el orden de magnitud: Matuya es unas dos veces y media lo que describían la tesis y
sus artículos, y ya contiene todo lo que ellos especificaban.
