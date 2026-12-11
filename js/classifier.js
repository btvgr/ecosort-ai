export const categories = Object.freeze({
  paper: 'Papel',
  plastic: 'Plástico',
  other: 'Otros residuos'
});

// Etiquetas completas de ImageNet devueltas por MobileNet. Las asociaciones
// describen materiales habituales. Una etiqueta ausente deja la estación cerrada.
const associations = new Map([
  ['envelope', ['paper', 'Sobre']],
  ['carton', ['paper', 'Caja de cartón']],
  ['comic book', ['paper', 'Cómic']],
  ['crossword puzzle, crossword', ['paper', 'Crucigrama']],
  ['book jacket, dust cover, dust jacket, dust wrapper', ['paper', 'Sobrecubierta de libro']],
  ['plastic bag', ['plastic', 'Bolsa de plástico']],
  ['water bottle', ['plastic', 'Botella de agua']],
  ['pill bottle', ['plastic', 'Frasco de pastillas']],
  ['beer bottle', ['other', 'Botella de cerveza']],
  ['beer glass', ['other', 'Vaso de cerveza']],
  ['wine bottle', ['other', 'Botella de vino']],
  ['coffee mug', ['other', 'Taza']],
  ['paper towel', ['other', 'Toalla de papel']],
  ['toilet tissue, toilet paper, bathroom tissue', ['other', 'Papel higiénico']],
  ['banana', ['other', 'Plátano']],
  ['orange', ['other', 'Naranja']],
  ['lemon', ['other', 'Limón']],
  ['pineapple, ananas', ['other', 'Piña']]
]);

const vendor = new URL('../vendor/', import.meta.url);
const modelUrl = new URL('../model/model.json', import.meta.url);

export function associate(result) {
  if (!result || typeof result.className !== 'string' ||
      !Number.isFinite(result.probability) || result.probability < 0 || result.probability > 1) {
    throw new Error('MobileNet devolvió una lectura inválida.');
  }
  const label = result.className.trim();
  const [category, object] = associations.get(label.toLowerCase()) ?? [null, label];
  return { category, object, label, confidence: result.probability };
}

function loadScript(filename) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(filename, vendor).href;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error(`No se pudo leer vendor/${filename}.`));
    };
    document.head.append(script);
  });
}

export class Classifier {
  #model = null;

  get ready() { return this.#model !== null; }

  async load() {
    if (!globalThis.tf) await loadScript('tf.min.js');
    if (!globalThis.mobilenet) await loadScript('mobilenet.min.js');
    try {
      this.#model = await globalThis.mobilenet.load({
        version: 2, alpha: 1, inputRange: [0, 1], modelUrl: modelUrl.href
      });
    } catch {
      throw new Error('No se pudo cargar MobileNet. Verifica model/model.json y todos los archivos de pesos.');
    }
  }

  async predict(image) {
    const [top] = await this.#model.classify(image, 1);
    return associate(top);
  }
}

export class Recognition {
  #candidate = null;
  #since = 0;
  #last = 0;

  reset() {
    this.#candidate = null;
  }

  observe({ category, confidence, margin }, threshold, now, maxGap = 1200) {
    const isEmpty = category === 'empty';
    if (margin != null && margin < 0.14) {
      this.reset();
      return isEmpty ? 'empty' : 'ambiguous';
    }
    if (!category || confidence < threshold) {
      this.reset();
      return isEmpty ? 'empty' : category ? 'uncertain' : 'unknown';
    }
    if (category !== this.#candidate || now - this.#last > maxGap) {
      this.#candidate = category;
      this.#since = now;
    }
    this.#last = now;
    const stable = now - this.#since >= 1000;
    if (isEmpty) return stable ? 'empty-confirmed' : 'empty';
    return stable ? 'confirmed' : 'stabilizing';
  }
}
