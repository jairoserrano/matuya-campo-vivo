# Componentes y atribuciones

La [licencia MIT](LICENSE) cubre las contribuciones propias. Los componentes de terceros conservan sus términos originales.

- [Three.js y OrbitControls r160](https://github.com/mrdoob/three/tree/r160) se distribuyen en web/vendor bajo su [licencia MIT](web/vendor/LICENSE).
- Del [mismo paquete 0.160.0](https://www.npmjs.com/package/three/v/0.160.0) se incluyen GLTFLoader y BufferGeometryUtils bajo la misma licencia. El lector de [Meshoptimizer](https://github.com/zeux/meshoptimizer/tree/v0.20) incluido en esa distribución conserva su [aviso MIT](web/vendor/libs/LICENSE-meshoptimizer.md). Solo se importa si el GLB usa la extensión EXT_meshopt_compression.
- El instalador descarga [KernelBESA](https://github.com/SIDRePUJ/KernelBESA/tree/1ea50462ae39d14b201aefcefb336f1f2491435b) y [LocalBESA](https://github.com/SIDRePUJ/LocalBESA/tree/0c89177fe7203a9bc6ee81de9673826b30e09ede) de SIDRePUJ. El repositorio de Matuya no incluye sus fuentes ni sus binarios. Consulta los términos de sus autores antes de redistribuirlos.
- [Gson 2.13.2](https://github.com/google/gson) y [JSON-java 20250517](https://github.com/stleary/JSON-java) se descargan de Maven Central. Los paquetes Python se instalan por separado desde [requirements.txt](requirements.txt).
- Los contornos locales de Matuya y las ecuaciones agrícolas proceden del proyecto TensioSim de Jairo Serrano. Los polígonos son aproximaciones visuales sin coordenadas geográficas ni delimitación catastral. No se incluye la imagen de origen. Los focos, el clima y los recorridos son simulados.

## Recursos del visor de Matuya

KTX2Loader y WorkerPool provienen de Three.js 0.160.0, bajo su licencia MIT. Para transcodificar las texturas se distribuye la copia de [Basis Universal](https://github.com/BinomialLLC/basis_universal) de esa misma versión, con [licencia Apache 2.0](web/vendor/libs/LICENSE-basis_universal.txt). Los módulos auxiliares son [ktx-parse](web/vendor/libs/LICENSE-KTX-Parse.txt) y [zstddec](web/vendor/libs/LICENSE-zstddec-wasm.txt), de Don McCurdy (MIT), con [Zstandard](web/vendor/libs/LICENSE-zstd.txt) (BSD de tres cláusulas). Estos archivos mantienen sus términos de distribución.

Cada superficie se comprobó en su propia ficha. El [inventario de fuentes](tools/superficies/fuentes.json) registra medidas aproximadas de la muestra, formato, procedencia, autor, licencias, URL de adquisición y SHA-256. El [catálogo servido](web/assets/terreno/catalogo.json) identifica los tres archivos procesados. Los mapas de color, normal y rugosidad de cada fila se comparten entre los tres niveles.

| Origen y autor | Superficies | Licencia |
|---|---|---|
| ambientCG, Lennart Demes | [Ground037](https://ambientcg.com/view?id=Ground037), [Grass001](https://ambientcg.com/view?id=Grass001), [Ground054](https://ambientcg.com/view?id=Ground054), [Bricks051](https://ambientcg.com/view?id=Bricks051), [Wood049](https://ambientcg.com/view?id=Wood049) | [CC0 1.0](https://docs.ambientcg.com/license/) |
| Poly Haven, Rob Tuytel | [Grass Path 2](https://polyhaven.com/a/grass_path_2) y [White Plaster 02](https://polyhaven.com/a/white_plaster_02) | [CC0 1.0](https://polyhaven.com/license) |
| Poly Haven, Charlotte Baglioni | [Sandy Gravel](https://polyhaven.com/a/sandy_gravel) | [CC0 1.0](https://polyhaven.com/license) |

Los archivos derivados se pueden copiar, modificar y redistribuir. No se redistribuyen las páginas, las previsualizaciones ni los ZIP originales. Los acabados son referencias de superficie, sin atribuir su captura al corregimiento de Matuya.
