# EcoSort AI

Estación virtual que reconoce residuos con la cámara y simula la separación de papel, plástico y otros residuos. El navegador ejecuta CLIP como motor principal y MobileNet como respaldo.

## Ejecutar

1. Abre la carpeta completa en Visual Studio Code. Haz clic derecho en `index.html` y selecciona **Open with Live Server**.
2. Abre la dirección local en Chrome o Edge. Para la cámara usa `localhost`, `127.0.0.1` o HTTPS. Abrir el HTML directamente mediante `file://` puede bloquear los módulos.
3. La página arranca en **Demo**. Pulsa **Papel**, **Plástico** u **Otros residuos** en la estación para probar el mecanismo.
4. Pulsa **IA** y espera a que aparezca **Modelo listo**. CLIP descarga aproximadamente 154 MB de pesos la primera vez, además del motor WebAssembly. Si la carga falla, pulsa **Usar MobileNet** o cambia de motor en **Configuración**.
5. Selecciona **Iniciar cámara**, concede permiso y centra un solo objeto dentro del marco. Pulsa **Escanear objeto**.
6. Mantén el objeto quieto hasta que se confirme la clasificación. Cuando la tapa termine de cerrar, retira el objeto y pulsa **Confirmar retiro** antes del siguiente escaneo.

En GitHub Pages, publica desde la raíz de la rama que contiene `index.html`. Mantén las carpetas `assets/`, `css/`, `js/`, `model/` y `vendor/` junto a él. Desde Live Server, Demo y MobileNet funcionan sin internet. CLIP requiere conexión para la descarga inicial y puede volver a descargar archivos si el navegador vacía la caché.

## Cómo funciona la IA

**CLIP.** EcoSort usa `Xenova/clip-vit-base-patch32` en formato ONNX cuantizado de 8 bits con Transformers.js 3.7.2. El motor se ejecuta en un Web Worker con WebAssembly. Solo recibe el recorte central delimitado por el marco. Compara el recorte con 20 descripciones en inglés y suma las puntuaciones de las cinco descripciones de cada grupo. Estas puntuaciones expresan afinidad relativa con las descripciones y no garantizan el material.

En CLIP, el grupo ganador debe alcanzar el umbral configurado (58 % al inicio), superar al segundo grupo por al menos 14 puntos porcentuales y mantenerse estable durante aproximadamente un segundo. Si gana **Sin residuo**, las tapas permanecen cerradas. El escaneo puede tardar hasta unos 20 segundos en equipos lentos.

**MobileNet.** EcoSort consulta la primera etiqueta de ImageNet en el diccionario de `js/classifier.js`. Por ejemplo, `envelope` se asocia con Papel, `plastic bag` con Plástico y `banana` con Otros residuos. La confianza corresponde al objeto reconocido, y el material se estima por asociación. El umbral inicial es 85 % y el escaneo dura hasta cinco segundos. MobileNet carece de una clase «Sin residuo».

Los fotogramas se procesan en el navegador. Al detener la cámara se borra la lectura en pantalla. LocalStorage conserva el motor elegido, los umbrales y el historial, que se puede exportar a CSV. Los registros de CLIP llevan el origen **IA · CLIP**. Los de demostración llevan **Simulación** y una puntuación vacía. Las animaciones respetan la preferencia del sistema para reducir el movimiento.

## Simulador 3D

1. Abre **Simulador 3D** desde el menú. El navegador carga Three.js al entrar en la sección. Se requiere WebGL 2. Three.js y OrbitControls se sirven desde `vendor/three/`.
2. Elige un residuo del inventario. Arrástralo al marco de la bandeja o pulsa **Acercar a la cámara**. Puedes girarlo y usar el selector **Vista** para inspeccionar el prototipo desde siete ángulos.
3. Cuando se abra la tapa, pulsa **Depositar**. Solo un depósito completado crea un registro. Si se acaba el tiempo de espera, la tapa se cierra y puedes retirar el objeto.
4. **Simulación virtual** usa la categoría del inventario y funciona sin internet ni webcam. **IA sobre imagen 3D** usa el fotograma de la cámara virtual y permite escoger CLIP o MobileNet local. Una lectura insuficiente, desconocida o ambigua mantiene las tapas cerradas. Si se acepta una lectura, la tapa corresponde a la categoría predicha, que puede diferir de la categoría del inventario.
5. Activa **Vista técnica** para seleccionar componentes y consultar su función. **Vista explosionada** separa las piezas conceptualmente mientras el área de simulación está vacía.

La estructura de referencia mide 90 × 80 × 50 cm. La bandeja de detección sobresale de la carcasa. El modelo, el cableado y las dimensiones son conceptuales. El historial y el CSV distinguen la webcam (IA), Demo (Simulación), Simulación 3D e IA 3D.

## Pruebas manuales

| Prueba | Resultado esperado |
| --- | --- |
| En Demo, pulsa los tres botones uno por uno. Intenta pulsar otro durante una secuencia. | Solo se abre el contenedor elegido. El LED permanece encendido durante la secuencia. La tapa se mantiene abierta cuatro segundos. Al cerrar se añade un registro. |
| Silencia el sonido y repite una clasificación. Activa el sonido y repite. | La secuencia funciona en silencio y el buzzer suena cuando está activado. |
| Selecciona IA, concede el permiso e inicia la cámara. Cambia de cámara si tienes dos y después pulsa Detener. | Se muestra el vídeo de la cámara elegida y se libera al detenerla. Al denegar el permiso aparece un mensaje con cómo recuperarlo. |
| Con CLIP, escanea el marco vacío y luego un sobre, una botella de plástico o una lata, con luz uniforme y fondo despejado. | Aparecen las cuatro puntuaciones. Un marco vacío no abre tapas. Una lectura de residuo solo abre el contenedor si es clara y estable. |
| Detén la cámara después de obtener una lectura. Cambia a MobileNet desde Configuración y vuelve a escanear. | La lectura anterior desaparece. MobileNet carga el modelo local y vuelve a mostrar la confianza del objeto. |
| Clasifica un objeto y déjalo frente a la cámara. | El escaneo queda bloqueado hasta confirmar el retiro. |
| Recarga, descarga el CSV, cancela un reinicio y confirma el siguiente. | Se conservan los registros al recargar y se distinguen IA y Simulación en la tabla y el CSV. Los contadores vuelven a cero solo al confirmar el reinicio. |
| Con caché vacía, corta la conexión a internet y selecciona IA con CLIP. | Aparece un error de conexión y se puede elegir **Usar MobileNet**. Demo sigue disponible. |
| Abre Simulador 3D con Live Server y sin internet. Arrastra papel, plástico y otros residuos al marco y deposita cada uno. | El visor y el inventario cargan, se abre una sola tapa, el residuo cae dentro y el historial indica **Simulación 3D**. |
| Espera con la tapa abierta hasta que se agote el tiempo. Cambia de vista, activa la pantalla completa y vuelve a Estación. | La tapa se cierra sin registro si no hubo depósito. La sección de la webcam sigue disponible al salir. |
| Cambia el simulador a IA sobre imagen 3D. Escanea un objeto renderizado con cada motor y prueba la Vista técnica. | La vista de cámara y la puntuación reflejan la lectura real. Las lecturas inciertas conservan las tapas cerradas. Los componentes seleccionables muestran su función. |

## Archivos principales

- `index.html`, `css/styles.css` y `assets/` contienen la interfaz y los gráficos SVG.
- `js/app.js` coordina la cámara, el escaneo y la vista. `js/camera.js` administra la captura.
- `js/classifier.js` carga MobileNet, aplica las asociaciones y verifica la estabilidad.
- `js/clip.js` contiene las descripciones, agrupa las puntuaciones y coordina `js/clip-worker.js`, que ejecuta Transformers.js.
- `js/simulator/` contiene la escena, las geometrías, la interacción, la cámara virtual, la máquina de estados y los controles del simulador.
- `js/bins.js`, `js/audio.js` y `js/statistics.js` controlan la estación, el buzzer y el historial.
- `model/` guarda la estructura y los pesos. `vendor/` incluye TensorFlow.js 4.22.0 y `@tensorflow-models/mobilenet` 2.1.1 y su licencia.

Consulta la [ficha del modelo CLIP para Transformers.js](https://huggingface.co/Xenova/clip-vit-base-patch32) y la [documentación de MobileNet para TensorFlow.js](https://github.com/tensorflow/tfjs-models/tree/master/mobilenet).
