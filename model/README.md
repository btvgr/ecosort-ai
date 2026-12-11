# Modelo preentrenado de EcoSort AI

El proyecto ya incluye MobileNet V2 1.0, entrada de 224 × 224, variante de clasificación de ImageNet para TensorFlow.js. Carga `model.json` y los cuatro archivos `group1-shard*of4.bin` por rutas relativas con Live Server o GitHub Pages.

La variante incluida corresponde a la versión 2 de [MobileNet V2 100 224 Classification, publicado por Google](https://www.kaggle.com/models/google/mobilenet-v2/tfJs/100-224-classification/2). Fue obtenida a través de la ruta de distribución [TF Hub para TensorFlow.js](https://tfhub.dev/google/imagenet/mobilenet_v2_100_224/classification/2/model.json?tfjs-format=file). Conserva la estructura, los nombres y todos los pesos de la misma versión al copiar la carpeta. Consulta [Apache 2.0](../vendor/LICENSE).

EcoSort reconoce etiquetas de ImageNet y asocia algunas con un contenedor mediante reglas. Las asociaciones se editan en `js/classifier.js`.
