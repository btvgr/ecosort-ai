export const clipPrompts = {
  paper: [
    ['a crumpled sheet of white paper', 'Hoja de papel arrugada'],
    ['a sheet of printed office paper', 'Hoja de papel impresa'],
    ['a folded paper envelope', 'Sobre de papel'],
    ['a torn piece of brown corrugated cardboard', 'Trozo de cartón corrugado'],
    ['a used cardboard box', 'Caja de cartón usada']
  ],
  plastic: [
    ['a clear disposable plastic water bottle', 'Botella de plástico transparente'],
    ['a crumpled translucent plastic shopping bag', 'Bolsa de plástico arrugada'],
    ['an empty plastic food container or tray', 'Envase de comida de plástico'],
    ['a discarded plastic wrapper or pouch', 'Envoltura de plástico'],
    ['an empty disposable plastic cup', 'Vaso de plástico desechable']
  ],
  other: [
    ['an empty aluminum soda can', 'Lata de aluminio'],
    ['an empty metal food tin', 'Lata metálica de alimentos'],
    ['an empty glass bottle or glass jar', 'Botella o frasco de vidrio'],
    ['a banana peel or fruit scraps', 'Cáscara o restos de fruta'],
    ['discarded food scraps or vegetable peels', 'Restos de comida o verduras']
  ],
  empty: [
    ['an empty tabletop with no object on it', 'Mesa despejada'],
    ['a bare desk surface with nothing on it', 'Escritorio vacío'],
    ['a blank smooth background without any object', 'Fondo sin objetos'],
    ['an empty camera view of a floor or wall', 'Vista vacía del suelo o la pared'],
    ['an empty human hand holding nothing', 'Mano vacía']
  ]
};

const descriptions = new Map(Object.entries(clipPrompts).flatMap(([category, prompts]) =>
  prompts.map(([label, object]) => [label, { category, object }])));

export function groupClipScores(results) {
  const scores = { paper: 0, plastic: 0, other: 0, empty: 0 };
  const best = {};
  const seen = new Set();
  for (const { label, score } of results) {
    const description = descriptions.get(label);
    if (!description || seen.has(label) || !Number.isFinite(score) || score < 0 || score > 1) {
      throw new Error('CLIP devolvió una puntuación inválida.');
    }
    seen.add(label);
    const { category, object } = description;
    scores[category] += score;
    if (!best[category] || best[category].score < score) best[category] = { label, object, score };
  }
  const sum = Object.values(scores).reduce((total, score) => total + score, 0);
  if (seen.size !== descriptions.size || Math.abs(sum - 1) > 0.001) {
    throw new Error('CLIP devolvió una distribución incompleta.');
  }
  const [[category, score], [, runnerUp]] = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const { object, label } = best[category];
  return {
    category, object, label, confidence: Math.min(1, score), scores,
    margin: score - runnerUp
  };
}

export class ClipClassifier {
  #worker;
  #pending;
  #ready = false;

  get ready() { return this.#ready; }

  async load(onProgress) {
    if (this.ready) return;
    if (!globalThis.Worker || !globalThis.WebAssembly) {
      throw new Error('Este navegador no admite el procesamiento de CLIP.');
    }
    const worker = new Worker(new URL('./clip-worker.js', import.meta.url), { type: 'module' });
    this.#worker = worker;
    worker.onmessage = ({ data }) => {
      if (this.#worker !== worker) return;
      if (data.type === 'progress') {
        if (!this.#pending) return;
        this.#pending.refresh();
        onProgress(data.progress);
      } else {
        const pending = this.#release();
        if (data.type === 'error') pending?.reject(new Error(data.message));
        else pending?.resolve(data.result);
      }
    };
    worker.onerror = () => {
      if (this.#worker === worker) this.dispose('El proceso de CLIP se cerró. Puede faltar memoria o compatibilidad con WebAssembly.');
    };
    worker.onmessageerror = () => {
      if (this.#worker === worker) this.dispose('El navegador no pudo leer la respuesta de CLIP.');
    };
    try {
      await this.#request({ type: 'load', labels: [...descriptions.keys()] }, [], 90000);
      this.#ready = true;
    } catch (error) {
      if (this.#worker === worker) this.dispose();
      throw error;
    }
  }

  async predict(canvas) {
    if (!this.ready) throw new Error('CLIP necesita volver a cargarse.');
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
    const results = await this.#request({ type: 'predict', pixels: data, width, height }, [data.buffer], 22000);
    return groupClipScores(results);
  }

  dispose(message = 'Se canceló la operación de CLIP.') {
    this.#worker?.terminate();
    this.#worker = null;
    this.#ready = false;
    this.#release()?.reject(new Error(message));
  }

  #release() {
    const pending = this.#pending;
    clearTimeout(pending?.timer);
    this.#pending = null;
    return pending;
  }

  #request(message, transfer, timeout) {
    if (this.#pending) throw new Error('CLIP ya está procesando una solicitud.');
    return new Promise((resolve, reject) => {
      const pending = {
        resolve, reject,
        refresh: () => {
          clearTimeout(pending.timer);
          pending.timer = setTimeout(() => this.dispose(message.type === 'load'
            ? 'CLIP dejó de responder durante la carga. Revisa la conexión.'
            : 'CLIP tardó demasiado en procesar la imagen en este equipo.'), timeout);
        }
      };
      this.#pending = pending;
      pending.refresh();
      try {
        this.#worker.postMessage(message, transfer);
      } catch (error) {
        this.#release();
        reject(error);
      }
    });
  }
}
