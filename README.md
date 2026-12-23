# Matuya · Campo vivo

**[Segunda entrega · Qué cambia frente a la base con la primera PR y las actualizaciones del profesor](CAMBIOS_PR.md)**

[33 comparaciones visuales](CAMBIOS_PR.md#comparaciones-visuales) · [Cambios del motor](CAMBIOS_PR.md#cambios-en-el-motor) · [Resultados de rendimiento](CAMBIOS_PR.md#rendimiento)

**Instancia pública:** [wps.jairoserrano.dev](https://wps.jairoserrano.dev/campo.html), con [cuentas propias de lector y administrador](campo/CUENTAS.md) · [Dominio, HTTPS y Cloudflare](campo/DOCKER.md#dominio-wpsjairoserranodev)

[Qué aporta Matuya frente a BESA y WellProdSim](https://wps.jairoserrano.dev/novedades.html) ([fuente](web/novedades.html)) · [Historial completo para análisis con DuckDB y Parquet](campo/ALMACENAMIENTO.md#copia-analítica-con-duckdb)

[Histórico de la primera PR · 16 escenas](COMPARACION.md) · [Escala y animaciones](ESCALA_VISOR.md) · [Movilidad, efectos en el modelo y pruebas](MEJORAS_VISOR.md)

[Entrega 33 · redes, mingas, crédito y territorio](campo/EMERGENCIA.md)

[Entrega 32 · visita guiada en 3D y despensas vecinales](campo/VISITA.md)

[Entrega 31 · cámara lenta, animaciones y evolución de costumbres](campo/REPETICION.md)

[Entregas 21 a 30 · bienestar, comunidad, instituciones y validación](campo/SOCIEDAD_21_30.md)

[Entrega 20 · horarios individuales, vida nocturna y mercado de madrugada](campo/RITMOS.md)

[Entrega 19 · tráfico, mototaxis, estacionamiento y emergencias](campo/TRANSITO.md)

[Entrega 18 · movilidad personal, conductores y transporte escolar](campo/MOVILIDAD_PERSONAL.md)

[Entrega 17 · transporte, relevos y confianza laboral](campo/RUTAS_Y_CONFIANZA.md)

[Entrega 16 · tiendas familiares, empleo y competencia](campo/EMPRESAS.md)

[Entregas 13–15 · archivo Parquet, deliberación BESA y memoria social](campo/MEMORIA_Y_ARCHIVO.md)

[Almacenamiento, deduplicación y recuperación](campo/ALMACENAMIENTO.md)

[Sin magia: banco de alimentos, faltantes, cuenta externa, ferretería, granja y fábricas campesinas](campo/SIN_MAGIA.md)
[Seis cambios de realismo: plaza, tendero, viajes, salud, gobierno que responde y siembra aprendida](docs/VIDA.md)

[Diez frentes de la simulación · mantenimiento, empleo y decisiones públicas](campo/CIRCUITO.md)

[Motor adaptativo · implementación, controles y límites](campo/MOTOR_ADAPTATIVO.md)

[Observación de metas · cierres del pueblo y cuatro ensayos aislados](campo/OBSERVACION_METAS.md)

[Planes de vivienda · presupuesto, materiales y contratación](campo/OBRAS_FAMILIARES.md)

[Agenda de jornales · construcción, desgaste y patrimonio](campo/AGENDA_Y_VIVIENDA.md)
[Mercado de vivienda · escrituras, arriendo, hipotecas y autoconstrucción](campo/MERCADO_VIVIENDA.md)


[Motor BESA y rendimiento](campo/MOTOR.md) · [Diseño de aprendizaje individual y colectivo](campo/APRENDIZAJE.md)

[Metas eBDI, cobertura y auditoría por hogar](campo/EBDI.md)

[Incertidumbre, decisiones BESA y recuperación](campo/INCERTIDUMBRE.md)

[Estudio social](https://wps.jairoserrano.dev/estudio.html) · [Contratos, infraestructura, memoria y guía de auditoría](campo/ESTUDIO.md)

[Movilidad BESA y seguimiento de personas](campo/MOVILIDAD.md) · [Paseo diurno en 3D](https://wps.jairoserrano.dev/paseo.html)

[Habitantes 3D y recorrido en primera persona](campo/RECORRIDO_3D.md) · Modelos, controles, interacción y límites.

[Vínculos, memoria y acuerdos BESA](campo/VINCULOS.md) · Desarrollo infantil, círculos, vocaciones, especialidades y formación de hogares.

[Cómo funciona la sociedad de Matuya](campo/MODELO_SOCIAL.md) · Población, decisiones, instituciones y migración a un agente BESA por persona.

[Campo · simulación en vivo](https://wps.jairoserrano.dev/campo.html) · [Operación del servidor](campo/DINAMICA.md)

[Generaciones y archivo 3D](https://wps.jairoserrano.dev/generaciones.html) · [Ciclo de vida, aprendizaje y límites](campo/GENERACIONES.md)

[Red de vida](https://wps.jairoserrano.dev/vida-red.html) · [Guía de auditoría individual y familiar](campo/RED-DE-VIDA.md)

[Laboratorio social](campo/DINAMICA.md) · Demografía, redes, patrimonio, subsidios y calibración ECV 2025.

[Observatorio de comportamiento](https://wps.jairoserrano.dev/analisis.html) · [Indicadores, resultados de las tres semillas y límites](campo/OBSERVATORIO.md)

[Laboratorio de realismo](campo/REALISMO.md) · Acceso al ensayo aislado, módulos, fuentes, configuración y mediciones.

Simulación agrícola 3D con agentes BESA y reloj ajustable. Los campesinos inspeccionan parcelas, responden a alertas, riegan, cosechan y descansan. El mundo se guarda localmente y continúa mientras el servidor permanezca activo.

En la pestaña **Sociedad** puedes experimentar con el mercado, las compras públicas y la ayuda entre comunidades. Consulta el [modelo económico y los resultados de cuatro escenarios](campo/SOCIEDAD.md).

![Territorio de Matuya](campo/Territorio.png)

Consulta [fuentes de datos, artículos y supuestos](campo/FUENTES.md) o abre **Vereda → Fuentes y supuestos** dentro del simulador.

Consulta [tierras, dinero, emociones y cámaras](campo/PATRIMONIO.md).

## Docker con 300 campesinos

El escenario tiene [un pueblo, 270 parcelas y 120 hogares](campo/REGIONES.md). Consulta [familias, tenencia y economía del cuidado](campo/FAMILIAS.md).

Desde esta carpeta ejecuta `docker compose up -d --build --wait` y abre [Campo vivo](http://127.0.0.1:8770/). El reloj sigue activo al cerrar el navegador. Consulta la [guía de operación](campo/DOCKER.md) para conectar por SSH, configurar la población y recuperar una partida.

## Instalación local sin Docker

Usa macOS o Linux con Bash, curl, tar, shasum, un JDK 21 o posterior y Python 3.12. Configura JAVA_HOME o pon javac y java en el PATH. Para las pruebas completas y las verificaciones visuales también necesitas [uv](https://docs.astral.sh/uv/).

```sh
git clone https://github.com/jairoserrano/matuya-campo-vivo.git
cd matuya-campo-vivo
bash campo/install.sh
uv venv --python 3.12
uv pip install -r requirements.txt
.venv/bin/python serve.py
```

Abre [Campo vivo](http://127.0.0.1:8765/campo.html) y selecciona una parcela. Mueve el deslizador a la derecha para acelerar hasta un día simulado por segundo. En las velocidades más altas se usa luz fija. Pausa para observar los agentes. La [guía del campo](campo/README.md) explica la arquitectura, las rutinas, los supuestos del modelo y las pruebas.

Para usar solo Campo vivo puedes omitir los comandos de uv y ejecutar `python3 serve.py` después del instalador de BESA. El modo agrícola usa la biblioteca estándar de Python. El instalador descarga componentes externos con versiones fijas, comprueba SHA-256 y compila BESA localmente en .deps. También puedes indicar una distribución ya compilada con BESA_HOME. Consulta [componentes y atribuciones](THIRD_PARTY.md).

| Experimento | Cómo abrirlo con el servidor activo |
|---|---|
| Campo vivo | [Editor agrícola y simulación continua](http://127.0.0.1:8765/campo.html) |

Para probar el proyecto ejecuta `.venv/bin/python -m unittest -v`. Las pruebas visuales opcionales usan Chrome. Las partidas de trabajo se guardan fuera del control de versiones. Los resultados agrícolas son exploratorios y no están validados para uso en campo.

## Licencia

[MIT](LICENSE) para las contribuciones propias. Consulta las [atribuciones y dependencias](THIRD_PARTY.md).

Consulta la [guía de vida comunitaria, datos y mejoras futuras](campo/OBSERVACION.md).

El [mercado familiar y sus reglas](campo/FUENTES.md) se consulta en **Explorar → Mercado**. Las [pruebas de capacidad](campo/OBSERVACION.md) incluyen mundos experimentales de hasta 150 agentes.
