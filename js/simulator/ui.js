import * as THREE from 'three';
import { categories } from '../classifier.js';
import { formatProbability } from '../statistics.js';
import { classifySimulation } from './classification.js';
import { disposeTree } from './geometry.js';
import { bindInteraction, centerPosition } from './interaction.js';
import { detectionCenter, detectionSize, dropHeight, trayY } from './prototype.js';
import { createResidue, inventory } from './residues.js';
import { createScene } from './scene.js';
import { Sequence, smooth, stages } from './sequence.js';

const get = id => document.getElementById(`sim-${id}`);
const zoneBounds = new THREE.Box3().setFromCenterAndSize(detectionCenter, detectionSize);
const materialLabels = { ...categories, empty: 'Sin residuo' };
const technicalNote = 'Representación conceptual. Selecciona un componente para consultar su función.';

export function mountSimulator({ vision, buzzer, record, onError }) {
  const listeners = new AbortController();
  const bind = (target, event, handler) => target.addEventListener(event, handler, { signal: listeners.signal });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const view = createScene(get('stage'), get('preview'), () => onError('WebGL perdió la conexión con la tarjeta gráfica.'));
  const { scene, prototype } = view;
  const bounds = new THREE.Box3();
  const inventoryButtons = new Map();
  const operationalButtons = ['rotate', 'center', 'deposit', 'remove'];
  let selected;
  let motion;
  let fallStart;
  let dragging = false;
  let present = false;
  let encounter = false;
  let epoch = 0;
  let raf;
  let previewTime = -Infinity;
  let disposed = false;
  let lastFrame = performance.now();
  let lastPaint = -Infinity;
  let exploded = false;
  let spread = 0;
  let withdrawn = false;

  const status = text => { get('status').textContent = text; };
  const setLid = (category, amount) => { prototype.bins[category].hinge.rotation.x = -1.23 * amount; };

  function showResult(result) {
    get('object').textContent = result?.object ?? '—';
    get('category').textContent = result ? materialLabels[result.category] ?? 'Desconocida' : '—';
    get('score').textContent = formatProbability(result?.confidence);
  }

  function updateControls() {
    const ready = sequence.state === stages.ready;
    const moving = sequence.state === stages.drop || sequence.state === stages.close;
    const separated = exploded || spread > 0;
    for (const action of operationalButtons) {
      const allowed = { rotate: !sequence.busy, center: !sequence.busy, deposit: ready, remove: !moving };
      get(action).disabled = !selected || !allowed[action];
    }
    get('mode').disabled = sequence.busy || separated;
    get('engine').disabled = sequence.busy || separated;
    get('reset').disabled = moving;
    get('explode').disabled = Boolean(selected) || sequence.busy;
    get('quick-deposit').hidden = !ready;
    for (const [id, button] of inventoryButtons) {
      button.disabled = sequence.busy || separated;
      button.setAttribute('aria-pressed', String(selected?.spec.id === id));
    }
  }

  function setIdle() {
    prototype.display('En espera');
    if (exploded || spread > 0) status('Vista explosionada. Vuelve a ensamblar el prototipo para simular.');
    else if (!selected) status('Selecciona un residuo del inventario.');
    else if (selected.sorted) status('Retira el residuo para iniciar otra clasificación.');
    else status('Arrastra el residuo hasta el marco o pulsa Acercar a la cámara.');
  }

  function clearLids() {
    for (const bin of Object.values(prototype.bins)) {
      setLid(bin.key, 0);
      bin.indicator.emissiveIntensity = .10;
    }
  }

  function addEvent(text) {
    const item = document.createElement('li');
    item.textContent = text;
    get('events').prepend(item);
    if (get('events').children.length > 5) get('events').lastElementChild.remove();
  }

  function clearResidue() {
    interaction.end();
    if (selected) {
      selected.root.removeFromParent();
      disposeTree(selected.root);
    }
    selected = null;
    motion = null;
    encounter = false;
    showResult();
  }

  function reset() {
    epoch++;
    withdrawn = false;
    clearLids();
    clearResidue();
    sequence.reset(lastFrame);
  }

  async function classify() {
    const id = epoch;
    const mode = get('mode').value;
    const item = selected;
    try {
      let frame;
      if (mode === 'ai') {
        frame = document.createElement('canvas');
        const preview = view.virtual.capture();
        frame.width = preview.width;
        frame.height = preview.height;
        frame.getContext('2d', { willReadFrequently: true }).drawImage(preview, 0, 0);
      }
      const isCurrent = () => id === epoch && !disposed;
      const result = await classifySimulation(mode, item.spec, frame, get('engine').value, vision, message => {
        if (isCurrent()) status(message);
      }, isCurrent);
      if (id !== epoch || disposed) return;
      showResult(result);
      if (result.accepted === false) {
        sequence.reset(lastFrame);
        prototype.display('Sin clasificación');
        status(`${result.reason} Mueve el objeto fuera del marco y vuelve a acercarlo para reintentar.`);
        return;
      }
      item.sorted = true;
      sequence.confirm(result, lastFrame);
    } catch (error) {
      if (id !== epoch || disposed) return;
      sequence.reset(lastFrame);
      prototype.display('Sin clasificación');
      status(`${error.message} Puedes cambiar de motor o usar Simulación virtual.`);
    }
  }

  function changed(state, result) {
    if (state === stages.idle) setIdle();
    if (state === stages.scan) {
      showResult();
      prototype.display('Escaneando');
      status('Escaneando el residuo dentro del marco…');
    }
    if (state === stages.classify) status('Procesando la lectura…');
    if (state === stages.open) {
      prototype.display(materialLabels[result.category]);
      prototype.bins[result.category].indicator.emissiveIntensity = 2.8;
      void buzzer.play();
      status(`Abriendo el contenedor de ${materialLabels[result.category].toLowerCase()}…`);
    }
    if (state === stages.ready) status('Tapa abierta. Pulsa Depositar antes de que termine la espera.');
    if (state === stages.drop) {
      fallStart = selected.root.position.clone();
      status('Depositando el residuo…');
    }
    if (state === stages.close) status('Cerrando la tapa…');
    updateControls();
  }

  function fall(category, t) {
    const root = selected.root;
    const target = prototype.bins[category].target;
    if (t < .68) {
      const approach = smooth(t / .68);
      root.position.lerpVectors(fallStart, target, approach);
      root.position.y = fallStart.y + (dropHeight - fallStart.y) * Math.sin(approach * Math.PI / 2) +
        .17 * Math.sin(approach * Math.PI);
    } else {
      const descent = (t - .68) / .32;
      root.position.set(target.x, THREE.MathUtils.lerp(dropHeight, target.y, descent ** 2), target.z);
      root.rotation.x = descent * .72;
      root.visible = descent < .91;
    }
  }

  function complete(result, deposited) {
    clearLids();
    if (!deposited) {
      addEvent(withdrawn ? 'Objeto retirado sin depósito' : 'Tiempo de depósito agotado');
      withdrawn = false;
      return;
    }
    record(result);
    addEvent(`${materialLabels[result.category]} · ${result.origin === '3d-ai' ? 'IA sobre imagen 3D' : 'Simulación 3D'}`);
    clearResidue();
    showResult(result);
  }

  const sequence = new Sequence({ changed, lid: setLid, fall, complete, classify });
  const interaction = bindInteraction(view, {
    draggable: () => !sequence.busy && selected?.root,
    onDrag: value => {
      dragging = value;
      if (value) motion = null;
    },
    onComponent: ({ name, description }) => { get('tech-info').textContent = `${name}. ${description}`; }
  });

  function loadResidue(spec) {
    if (sequence.busy || exploded || spread > 0) return;
    reset();
    const root = createResidue(spec);
    root.position.set(-.250, trayY, .594);
    root.rotation.y = .22;
    scene.add(root);
    selected = { spec, root, sorted: false };
    setIdle();
    updateControls();
    void buzzer.unlock();
  }

  get('inventory').replaceChildren();
  for (const [category, label] of Object.entries(categories)) {
    const group = document.createElement('section');
    group.className = category;
    const title = document.createElement('h3');
    title.textContent = label;
    group.append(title);
    for (const spec of inventory.filter(item => item.category === category)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = spec.name;
      bind(button, 'click', () => loadResidue(spec));
      inventoryButtons.set(spec.id, button);
      group.append(button);
    }
    get('inventory').append(group);
  }

  function modeHelp() {
    const isAI = get('mode').value === 'ai';
    get('engine-label').hidden = get('engine').hidden = !isAI;
    get('mode-help').textContent = isAI
      ? 'Prueba experimental. La puntuación procede del modelo que analiza el render.'
      : 'La simulación utiliza la categoría del objeto del inventario.';
  }

  function technical() {
    const visible = !prototype.technical.visible;
    prototype.technical.visible = visible;
    get('technical').setAttribute('aria-pressed', String(visible));
    get('tech-labels').hidden = !visible;
    get('tech-info').hidden = !visible;
    get('explode').hidden = !visible;
    get('tech-info').textContent = technicalNote;
    if (!visible && exploded) setExplosion(false);
  }

  function setExplosion(value) {
    exploded = value;
    get('explode').setAttribute('aria-pressed', String(value));
    setIdle();
    updateControls();
  }

  const parts = new Map();
  prototype.root.traverse(node => {
    const part = node.userData.component;
    if (part && !parts.has(part.name)) parts.set(part.name, part);
  });
  const labels = [];
  for (const part of parts.values()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button neutral';
    button.textContent = part.name;
    bind(button, 'click', () => { get('tech-info').textContent = `${part.name}. ${part.description}`; });
    labels.push(button);
  }
  get('tech-labels').replaceChildren(...labels);

  bind(get('view'), 'change', event => view.view(event.currentTarget.value));
  bind(get('reset-view'), 'click', () => {
    get('view').value = 'perspective';
    view.view('perspective');
  });
  bind(get('fullscreen'), 'click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await get('viewer').requestFullscreen();
    } catch {
      status('El navegador no pudo activar la pantalla completa.');
    }
  });
  bind(document, 'fullscreenchange', () => {
    get('fullscreen').textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa';
  });
  bind(get('technical'), 'click', technical);
  bind(get('explode'), 'click', () => setExplosion(!exploded));
  function onModeChange() {
    modeHelp();
    showResult();
    encounter = false;
    if (selected?.sorted) status('Retira el residuo clasificado y selecciona otro.');
    else setIdle();
  }
  bind(get('mode'), 'change', onModeChange);
  bind(get('engine'), 'change', onModeChange);
  bind(get('rotate'), 'click', () => { if (selected && !sequence.busy) selected.root.rotation.y += Math.PI / 4; });
  bind(get('center'), 'click', () => {
    if (!selected || sequence.busy) return;
    motion = { start: lastFrame, from: selected.root.position.clone(), to: centerPosition() };
    void buzzer.unlock();
  });
  bind(get('deposit'), 'click', () => sequence.deposit(lastFrame));
  bind(get('quick-deposit'), 'click', () => sequence.deposit(lastFrame));
  bind(get('remove'), 'click', () => {
    if (sequence.state === stages.ready) {
      clearResidue();
      withdrawn = true;
      sequence.close(lastFrame);
    } else {
      reset();
    }
  });
  bind(get('reset'), 'click', () => {
    if (exploded) setExplosion(false);
    reset();
    get('events').replaceChildren();
    get('reset-view').click();
  });

  function tick(now) {
    if (disposed) return;
    raf = requestAnimationFrame(tick);
    if (now - lastPaint < 25) return;
    lastPaint = now;
    if (spread !== Number(exploded)) {
      const delta = reduced.matches ? 1 : (now - lastFrame) / 520;
      spread = THREE.MathUtils.clamp(spread + (exploded ? delta : -delta), 0, 1);
      prototype.explode(smooth(spread));
      if (!spread) {
        setIdle();
        updateControls();
      }
    }
    lastFrame = now;
    if (motion && selected) {
      const t = reduced.matches ? 1 : Math.min(1, (now - motion.start) / 480);
      selected.root.position.lerpVectors(motion.from, motion.to, smooth(t));
      if (t === 1) motion = null;
    }
    const inside = Boolean(selected && selected.root.visible && sequence.state !== stages.drop &&
      Math.abs(selected.root.position.x - detectionCenter.x) <= detectionSize.x / 2 &&
      bounds.setFromObject(selected.root).intersectsBox(zoneBounds));
    if (inside !== present) {
      present = inside;
      get('presence').dataset.present = String(inside);
      get('presence').textContent = inside ? 'Objeto presente' : 'Zona libre';
    }
    if (!inside) encounter = false;
    if (inside && !dragging && !motion && !sequence.busy && !encounter && !selected.sorted) {
      encounter = true;
      sequence.start(now);
    }
    sequence.tick(now, reduced.matches);
    view.paint(now, inside, sequence.state === stages.scan || sequence.state === stages.classify);
    if (now - previewTime > (inside ? 220 : 500)) {
      view.virtual.capture();
      previewTime = now;
    }
  }

  get('view').value = 'perspective';
  get('mode').value = 'metadata';
  get('engine').value = vision.defaultEngine;
  get('technical').setAttribute('aria-pressed', 'false');
  get('explode').setAttribute('aria-pressed', 'false');
  get('explode').hidden = true;
  get('tech-labels').hidden = get('tech-info').hidden = true;
  get('presence').dataset.present = 'false';
  get('presence').textContent = 'Zona libre';
  get('events').replaceChildren();
  get('fullscreen').textContent = 'Pantalla completa';
  modeHelp();
  showResult();
  setIdle();
  updateControls();
  raf = requestAnimationFrame(tick);

  return () => {
    disposed = true;
    epoch++;
    cancelAnimationFrame(raf);
    listeners.abort();
    if (document.fullscreenElement === get('viewer')) void document.exitFullscreen().catch(() => {});
    interaction.dispose();
    view.dispose();
  };
}
