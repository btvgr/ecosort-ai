const distribution = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/';
const model = 'Xenova/clip-vit-base-patch32';
const revision = '6b7c523703ae26e39be4b03774966f8571c7f523';
let classifier;
let RawImage;
let labels;

async function load(candidateLabels) {
  self.postMessage({ type: 'progress', progress: { phase: 'runtime' } });
  const transformers = await import(`${distribution}transformers.min.js`);
  const { env, pipeline } = transformers;
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  env.backends.onnx.wasm.wasmPaths = distribution;
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.proxy = false;
  RawImage = transformers.RawImage;
  labels = candidateLabels;
  self.postMessage({ type: 'progress', progress: { phase: 'files' } });
  classifier = await pipeline('zero-shot-image-classification', model, {
    device: 'wasm', dtype: 'q8', revision,
    progress_callback: ({ status, file, loaded, total }) => {
      if (!file?.endsWith('.onnx')) return;
      if (status === 'done') {
        self.postMessage({ type: 'progress', progress: { phase: 'initializing' } });
      } else if (status === 'progress') {
        self.postMessage({ type: 'progress', progress: { phase: 'download', loaded, total } });
      }
    }
  });
}

function explainError(error, loading) {
  const detail = String(error?.message ?? error);
  if (/out of memory|bad[_ ]alloc|allocat|memory access|array buffer|invalid typed array length/i.test(detail)) {
    return 'No hay memoria suficiente para CLIP. Cierra otras pestañas o usa MobileNet.';
  }
  if (/fetch|network|http|download|failed to load|could not locate|load module|connection/i.test(detail)) {
    return 'No se pudieron descargar los archivos de CLIP. Revisa la conexión e inténtalo de nuevo.';
  }
  if (/wasm|webassembly|backend|not supported|not implemented|compileerror/i.test(detail)) {
    return 'El navegador no pudo ejecutar CLIP con WebAssembly. Prueba con MobileNet.';
  }
  return loading ? 'El modelo CLIP no pudo inicializarse en este equipo.'
    : 'CLIP no pudo analizar la imagen en este equipo.';
}

self.onmessage = async ({ data }) => {
  const loading = data.type === 'load';
  try {
    if (loading) {
      await load(data.labels);
      self.postMessage({ type: 'ready' });
      return;
    }
    const image = new RawImage(data.pixels, data.width, data.height, 4);
    const result = await classifier(image, labels, { hypothesis_template: 'A photo of {}.' });
    self.postMessage({ type: 'result', result });
  } catch (error) {
    self.postMessage({ type: 'error', message: explainError(error, loading) });
  }
};
