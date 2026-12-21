# Producción local del atlas

El visor ya contiene los archivos KTX2. Para regenerarlos se necesita Node 22 o superior, npm, curl, unzip y el ejecutable `toktx` de [KTX-Software 4.4.2](https://github.com/KhronosGroup/KTX-Software/releases/tag/v4.4.2). El proceso de producción no forma parte de Flask. La prueba de referencia se hizo en macOS ARM64 con Node 24, Sharp 0.35.6 y el binario oficial de Khronos para ARM64.

```sh
cd tools/superficies
npm ci --ignore-scripts
npm run preparar
npm run preparar -- --offline --verificar
```

Si el binario está fuera del PATH se indica con `TOKTX`. Para colocar las fuentes fuera de `~/.cache/matuya/escaneos` se define `MATUYA_ORIGENES`. El primer paso descarga solo los archivos enumerados en [fuentes.json](fuentes.json). Ante una huella distinta el proceso se detiene antes de usar la imagen. Hay que revisar su nueva ficha, licencia y escala antes de actualizar esa huella. La opción `--verificar` compara la salida sin sustituirla y `--offline` prohíbe las descargas.

El orden de las ocho muestras coincide con `web/paisaje.js`. Las capas 0 a 7 almacenan dos canales de normal GL, luminancia relativa y rugosidad. Las capas 8 a 12 conservan el color de los cinco suelos, que se pasa a lineal al muestrearlo. Un mipmap agrupa texeles de una misma capa. Esta separación evita que aparezcan colores de un material en el borde de otro. La textura no altera las alturas del terreno.

La transformación reserva al codificador como máximo la mitad de los núcleos disponibles y un hilo por cada 2 GiB de memoria. El procesamiento secuencial de las resoluciones limita el pico de memoria. Tras regenerar, ejecutar desde la raíz `python tests/visor/materiales.py` y repetir con `--webkit`. Es posible pasar un corte gzip de `/live` como argumento posicional.
